import crypto from 'node:crypto';
import {
  computeDailySummary,
  computeSatisfactionStats,
  countRequestAttachments,
  getCaseTypeOption,
  getSatisfactionEmoji,
  maskNationalId,
  MEMBER_STATUS_LABELS,
  PHICHIT_HOSPITAL_INFO,
  REQUEST_STATUS_LABELS,
  TARGET_SPREADSHEET_ID,
} from '../src/shared/medicalRules';
import type {
  AdminProfile,
  LineNotificationLog,
  MedicalRecordRequest,
  MemberProfile,
  SatisfactionRecord,
  SecurityAlert,
  SystemActivityLog,
} from '../src/shared/types';

export interface SheetsSyncResult {
  success: boolean;
  mode: 'service_account' | 'oauth_bearer' | 'apps_script' | 'offline_queued';
  spreadsheetId: string;
  spreadsheetUrl?: string;
  title?: string;
  message: string;
  syncedCounts?: Record<string, number>;
  syncedAt?: string;
}

export interface LiveSpreadsheetInspection {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: Array<{
    sheetId: number;
    title: string;
    rowCount: number;
    columnCount: number;
  }>;
}

export const REQUIRED_TABS = [
  'Members',
  'Requests',
  'Satisfaction',
  'AuthAndSystemLogs',
  'Notifications',
  'AdminAccounts',
  'SecurityAlerts',
  'SummaryOverview',
] as const;

let dynamicAppsScriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL || '';

export function setAppsScriptUrl(url: string) {
  dynamicAppsScriptUrl = url.trim();
}

export function getSheetsConfigStatus(params?: {
  spreadsheetId?: string;
  linkedOwnerEmail?: string;
  lineOaId?: string;
  lastSheetsSyncAt?: string;
  lastSheetsSyncMode?: string;
}) {
  const spreadsheetId =
    params?.spreadsheetId || process.env.GOOGLE_SHEETS_SPREADSHEET_ID || TARGET_SPREADSHEET_ID;
  const hasServiceAccount = Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const activeAppsScriptUrl = dynamicAppsScriptUrl || process.env.GOOGLE_APPS_SCRIPT_URL || '';
  const hasAppsScript = Boolean(activeAppsScriptUrl);
  return {
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    linkedOwnerEmail: params?.linkedOwnerEmail || PHICHIT_HOSPITAL_INFO.defaultLinkedEmail,
    lineOaId: params?.lineOaId || PHICHIT_HOSPITAL_INFO.defaultLineOaId,
    hasServiceAccount,
    hasAppsScript,
    appsScriptConfigured: hasAppsScript,
    appsScriptUrl: activeAppsScriptUrl,
    lastSheetsSyncAt: params?.lastSheetsSyncAt || null,
    lastSheetsSyncMode: params?.lastSheetsSyncMode || null,
    tabs: [...REQUIRED_TABS],
  };
}

async function getServiceAccountAccessToken(): Promise<string | null> {
  const rawJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!rawJson) return null;
  try {
    const creds = JSON.parse(rawJson) as { client_email: string; private_key: string };
    if (!creds.client_email || !creds.private_key) return null;

    const now = Math.floor(Date.now() / 1000);
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
    const claim = Buffer.from(
      JSON.stringify({
        iss: creds.client_email,
        scope: 'https://www.googleapis.com/auth/spreadsheets',
        aud: 'https://oauth2.googleapis.com/token',
        exp: now + 3600,
        iat: now,
      })
    ).toString('base64url');

    const signInput = `${header}.${claim}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signInput);
    const signature = signer.sign(creds.private_key, 'base64url');
    const jwt = `${signInput}.${signature}`;

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: jwt,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return data.access_token || null;
  } catch {
    return null;
  }
}

async function ensureTabsAndWriteGoogleApi(
  accessToken: string,
  spreadsheetId: string,
  sheetsPayload: Record<string, (string | number | boolean)[][]>
): Promise<SheetsSyncResult> {
  const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!metaRes.ok) {
    const errText = await metaRes.text();
    if (metaRes.status === 403 || metaRes.status === 404) {
      throw new Error(
        `บัญชี Google ที่ลงชื่อเข้าใช้ยังไม่มีสิทธิ์แก้ไขไฟล์สเปรดชีต ID ${spreadsheetId} (HTTP ${metaRes.status}) — กรุณาแชร์สิทธิ์แก้ไขให้บัญชี Google นี้ หรือวางโค้ด Apps Script ลงในสเปรดชีตเป้าหมายแล้วบันทึก Web App URL`
      );
    }
    throw new Error(`Google Sheets API error (${metaRes.status}): ${errText.slice(0, 200)}`);
  }
  const meta = (await metaRes.json()) as {
    properties?: { title?: string };
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };
  const sheetIdMap = new Map<string, number>();
  for (const s of meta.sheets || []) {
    if (s.properties?.title && typeof s.properties.sheetId === 'number') {
      sheetIdMap.set(s.properties.title, s.properties.sheetId);
    }
  }
  const missingTabs = REQUIRED_TABS.filter((t) => !sheetIdMap.has(t));

  if (missingTabs.length > 0) {
    const batchRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
    if (!batchRes.ok) {
      throw new Error(`ไม่สามารถสร้างแท็บใน Google Sheets ได้ (${batchRes.status})`);
    }
    const batchData = (await batchRes.json()) as {
      replies?: Array<{ addSheet?: { properties?: { sheetId?: number; title?: string } } }>;
    };
    for (const reply of batchData.replies || []) {
      const p = reply.addSheet?.properties;
      if (p?.title && typeof p.sheetId === 'number') {
        sheetIdMap.set(p.title, p.sheetId);
      }
    }
  }

  const syncedCounts: Record<string, number> = {};
  for (const [tabName, rows] of Object.entries(sheetsPayload)) {
    const clearRange = encodeURIComponent(`${tabName}!A:AZ`);
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${clearRange}:clear`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    const range = encodeURIComponent(`${tabName}!A1`);
    const updateRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: rows }),
      }
    );
    if (!updateRes.ok) {
      throw new Error(`อัปเดตแท็บ ${tabName} ไม่สำเร็จ (${updateRes.status})`);
    }
    syncedCounts[tabName] = Math.max(0, rows.length - 1);
  }

  const formatRequests = Object.keys(sheetsPayload).flatMap((tabName) => {
    const sheetId = sheetIdMap.get(tabName);
    if (typeof sheetId !== 'number') return [];
    return [
      {
        repeatCell: {
          range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.106, green: 0.294, blue: 0.569 },
              textFormat: {
                bold: true,
                foregroundColor: { red: 1, green: 1, blue: 1 },
              },
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat)',
        },
      },
      {
        updateSheetProperties: {
          properties: {
            sheetId,
            gridProperties: { frozenRowCount: 1 },
          },
          fields: 'gridProperties.frozenRowCount',
        },
      },
    ];
  });

  if (formatRequests.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: formatRequests }),
      }
    ).catch(() => {});
  }

  return {
    success: true,
    mode: 'service_account',
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    title: meta.properties?.title,
    message: `บันทึกข้อมูลทั้งหมดครบ ${REQUIRED_TABS.length} แท็บลง Google Sheets ID ${spreadsheetId} สำเร็จ`,
    syncedCounts,
    syncedAt: new Date().toISOString(),
  };
}

export interface SheetsExportDataset {
  members: MemberProfile[];
  requests: MedicalRecordRequest[];
  satisfaction: SatisfactionRecord[];
  activityLogs: SystemActivityLog[];
  lineLogs: LineNotificationLog[];
  admins?: AdminProfile[];
  securityAlerts?: SecurityAlert[];
  spreadsheetId?: string;
}

export function buildSpreadsheetRows(
  data: SheetsExportDataset
): Record<string, (string | number | boolean)[][]> {
  const admins = data.admins || [];
  const securityAlerts = data.securityAlerts || [];
  const dailySummary = computeDailySummary(data.requests);
  const satStats = computeSatisfactionStats(data.satisfaction);
  const syncTimestamp = new Date().toISOString();

  return {
    Members: [
      [
        'MemberID',
        'ชื่อ-นามสกุล',
        'เลขบัตรประชาชน (ปกปิด)',
        'เบอร์โทร',
        'อีเมล',
        'LINE User ID',
        'สถานะสมาชิก',
        'หมายเหตุสถานะ',
        'PDPA',
        'จำนวนอุปกรณ์ที่จดจำ',
        'วันที่สมัคร',
      ],
      ...data.members.map((m) => [
        m.id,
        m.fullName,
        m.maskedNationalId,
        m.phone,
        m.email,
        m.lineUserId || '-',
        MEMBER_STATUS_LABELS[m.memberStatus || 'active'] || 'ยืนยันสมาชิกแล้ว',
        m.statusNote || '-',
        m.pdpaAccepted ? 'ยินยอม' : 'ไม่ยินยอม',
        Array.isArray(m.knownDevices) ? m.knownDevices.length : 0,
        m.createdAt,
      ]),
    ],
    Requests: [
      [
        'RequestID',
        'รหัสคำขอ',
        'MemberID',
        'ประเภทกรณี',
        'ผู้ยื่นคำขอ',
        'เลขบัตร (ปกปิด)',
        'เบอร์โทร',
        'อีเมล',
        'LINE User ID',
        'เหตุผล',
        'ค่าธรรมเนียม (บาท)',
        'ระยะเวลา (วันทำการ)',
        'กำหนดแล้วเสร็จ',
        'ช่องทางรับเอกสาร',
        'ที่อยู่จัดส่งไปรษณีย์',
        'รหัสไปรษณีย์',
        'รับแทน/มอบอำนาจ',
        'สถานะปัจจุบัน',
        'รายการไฟล์แนบ & PDPA',
        'วัน-เวลาลบไฟล์อัตโนมัติ (PDPA)',
        'เลขพัสดุ / หมายเหตุเจ้าหน้าที่',
        'วันที่ยื่นคำขอ',
        'อัปเดตล่าสุด',
      ],
      ...data.requests.map((r) => {
        const remainingEntries = Object.entries(r.attachments || {}).filter(
          ([, att]) => Boolean(att && att.name)
        );
        const attachmentNames = remainingEntries.map(([, att]) => att!.name).join(', ');
        const fileStatus = r.attachmentsDeletedAt
          ? `ลบไฟล์อัตโนมัติแล้ว (${r.deletedAttachmentCount || 0} ไฟล์${
              r.deletedAttachmentNames?.length
                ? `: ${r.deletedAttachmentNames.join(', ')}`
                : ''
            })`
          : `คงเหลือ ${countRequestAttachments(r.attachments)} ไฟล์${
              attachmentNames ? `: ${attachmentNames}` : ''
            }`;
        const proxySummary = r.isProxy
          ? `มอบอำนาจ: ${r.proxyName || '-'}${
              r.proxyRelationship ? ` (${r.proxyRelationship})` : ''
            }${r.proxyNationalId ? ` [${maskNationalId(r.proxyNationalId)}]` : ''}`
          : 'รับด้วยตัวเอง';
        return [
          r.id,
          r.requestCode,
          r.memberId || '-',
          getCaseTypeOption(r.caseType).label,
          r.applicantName,
          r.maskedNationalId,
          r.phone,
          r.email,
          r.lineUserId || '-',
          r.reasonLabel,
          r.feeBaht,
          r.businessDays,
          r.estimatedReadyDate,
          r.deliveryMethod === 'self' ? 'ติดต่อรับด้วยตัวเอง' : 'ส่งทางไปรษณีย์',
          r.postalAddress || '-',
          r.postalCode || '-',
          proxySummary,
          REQUEST_STATUS_LABELS[r.status] || r.status,
          fileStatus,
          r.attachmentsDeletedAt || '-',
          r.trackingNumber
            ? `${r.trackingNumber}${r.adminNote ? ` (${r.adminNote})` : ''}`
            : r.adminNote || '-',
          r.createdAt,
          r.updatedAt,
        ];
      }),
    ],
    Satisfaction: [
      [
        'ID',
        'MemberID',
        'ผู้ประเมิน',
        'ความง่าย',
        'ความรวดเร็ว',
        'ความชัดเจน',
        'ความปลอดภัย PDPA',
        'คะแนนรวม (1-5)',
        'Emoji ความพึงพอใจ',
        'ข้อเสนอแนะ',
        'วันที่ประเมิน',
      ],
      ...data.satisfaction.map((s) => {
        const em = getSatisfactionEmoji(s.overall);
        return [
          s.id,
          s.memberId || '-',
          s.respondentName,
          s.easeOfUse,
          s.speed,
          s.clarity,
          s.securityTrust,
          s.overall,
          `${em.emoji} ${em.label}`,
          s.comment || '-',
          s.createdAt,
        ];
      }),
    ],
    AuthAndSystemLogs: [
      ['LogID', 'วัน-เวลา', 'ประเภทกิจกรรม', 'บทบาท', 'ผู้ดำเนินการ', 'อีเมลที่ผูก/ใช้งาน', 'สรุปเหตุการณ์', 'อุปกรณ์'],
      ...data.activityLogs.map((a) => [
        a.id,
        a.timestamp,
        a.category,
        a.actorRole,
        a.actorIdentifier,
        a.email || '-',
        a.summary,
        a.deviceLabel || '-',
      ]),
    ],
    Notifications: [
      ['NotifyID', 'วัน-เวลา', 'ผู้รับแจ้งเตือน', 'LINE User ID', 'รหัสคำขอ', 'หมวดหมู่', 'ข้อความแจ้งเตือน', 'โหมดการส่ง'],
      ...data.lineLogs.map((n) => [
        n.id,
        n.timestamp,
        n.recipient,
        n.recipientLineId || '-',
        n.requestCode || '-',
        n.category,
        n.message,
        n.deliveryMode,
      ]),
    ],
    AdminAccounts: [
      ['AdminID', 'Username', 'ชื่อ-นามสกุล', 'ตำแหน่ง', 'หน่วยงาน', 'อีเมล', 'เบอร์โทร', 'LINE ID', 'อัปเดตล่าสุด'],
      ...admins.map((adm) => [
        adm.id,
        adm.username,
        adm.fullName,
        adm.roleTitle,
        adm.department,
        adm.email,
        adm.phone,
        adm.lineId,
        adm.updatedAt,
      ]),
    ],
    SecurityAlerts: [
      ['AlertID', 'วัน-เวลา', 'UserID', 'บทบาท', 'ชื่อผู้ใช้/อีเมล', 'ประเภทแจ้งเตือน', 'อุปกรณ์', 'รายละเอียด', 'สถานะอ่าน'],
      ...securityAlerts.map((al) => [
        al.id,
        al.timestamp,
        al.userId,
        al.roleType,
        al.usernameOrEmail,
        al.alertType,
        al.deviceLabel,
        al.message,
        al.read ? 'อ่านแล้ว' : 'ยังไม่อ่าน',
      ]),
    ],
    SummaryOverview: [
      ['ตัวชี้วัดระบบ (Metric)', 'ค่าข้อมูล (Value)', 'รายละเอียดเพิ่มเติม', 'ซิงค์ล่าสุด'],
      ['Target Spreadsheet ID', data.spreadsheetId || TARGET_SPREADSHEET_ID, 'Google Sheet เป้าหมายหลักของระบบ', syncTimestamp],
      ['วันที่สรุปรายงาน (Asia/Bangkok)', dailySummary.date, 'สรุปรอบวันปัจจุบัน', syncTimestamp],
      ['คำขอประวัติการรักษาทั้งหมด (All Time)', dailySummary.totalAllTime, `วันนี้ ${dailySummary.totalToday} คำขอ`, syncTimestamp],
      ['ค่าธรรมเนียมรวมทั้งหมด (บาท)', dailySummary.revenueAllTimeBaht, `วันนี้ ${dailySummary.revenueTodayBaht} บาท`, syncTimestamp],
      ['ช่องทางรับด้วยตัวเอง / ไปรษณีย์', `${dailySummary.byDelivery.self} / ${dailySummary.byDelivery.mail}`, 'Self Pickup vs Mail Delivery', syncTimestamp],
      ['สมาชิกที่ลงทะเบียนทั้งหมด', data.members.length, 'ข้อมูลจากแท็บ Members', syncTimestamp],
      ['คะแนนความพึงพอใจเฉลี่ย (1-5)', satStats.averageOverall, `จากผู้ประเมินทั้งหมด ${satStats.totalResponses} ราย`, syncTimestamp],
      ['ผู้ดูแลระบบทั้งหมด', admins.length, 'ข้อมูลจากแท็บ AdminAccounts', syncTimestamp],
      ['บันทึกกิจกรรมระบบ (Auth & Audit)', data.activityLogs.length, 'ข้อมูลจากแท็บ AuthAndSystemLogs', syncTimestamp],
      ['ประวัติแจ้งเตือน LINE', data.lineLogs.length, 'ข้อมูลจากแท็บ Notifications', syncTimestamp],
      ['แจ้งเตือนความปลอดภัย/อุปกรณ์', securityAlerts.length, 'ข้อมูลจากแท็บ SecurityAlerts', syncTimestamp],
    ],
  };
}

export async function inspectGoogleSpreadsheet(
  accessToken: string,
  spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || TARGET_SPREADSHEET_ID
): Promise<LiveSpreadsheetInspection> {
  const fields = encodeURIComponent(
    'spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,gridProperties.rowCount,gridProperties.columnCount)'
  );
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=${fields}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    if (res.status === 403 || res.status === 404) {
      throw new Error(
        `ยังไม่มีสิทธิ์เข้าถึงสเปรดชีต ID ${spreadsheetId} (HTTP ${res.status}) กรุณาตรวจสอบว่าแชร์สิทธิ์ให้บัญชี Google นี้แล้ว หรือใช้ Google Apps Script บนไฟล์เป้าหมาย`
      );
    }
    throw new Error(`ไม่สามารถอ่านข้อมูลสเปรดชีต (${res.status}): ${errText.slice(0, 200)}`);
  }
  const meta = (await res.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  };
  return {
    spreadsheetId: meta.spreadsheetId || spreadsheetId,
    title: meta.properties?.title || 'สเปรดชีตไม่มีชื่อ',
    spreadsheetUrl:
      meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    sheets: (meta.sheets || []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title || 'Untitled',
      rowCount: s.properties?.gridProperties?.rowCount ?? 0,
      columnCount: s.properties?.gridProperties?.columnCount ?? 0,
    })),
  };
}

export async function createNewGoogleSpreadsheet(
  accessToken: string,
  data: SheetsExportDataset,
  customTitle?: string,
  linkedOwnerEmail?: string
): Promise<SheetsSyncResult> {
  const title =
    customTitle && customTitle.trim()
      ? customTitle.trim().slice(0, 120)
      : `รพ_พิจิตร_ระบบขอประวัติการรักษา_${new Date().toISOString().slice(0, 10)}`;

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: REQUIRED_TABS.map((tabTitle) => ({
        properties: { title: tabTitle },
      })),
    }),
  });
  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`ไม่สามารถสร้างสเปรดชีตใหม่ได้ (${createRes.status}): ${errText.slice(0, 200)}`);
  }

  const created = (await createRes.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
  };
  if (!created.spreadsheetId) {
    throw new Error('Google Sheets API ไม่ได้ส่งกลับ Spreadsheet ID');
  }

  const payload = buildSpreadsheetRows({ ...data, spreadsheetId: created.spreadsheetId });
  const writeResult = await ensureTabsAndWriteGoogleApi(
    accessToken,
    created.spreadsheetId,
    payload
  );

  let sharedNote = '';
  if (linkedOwnerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(linkedOwnerEmail.trim())) {
    try {
      const shareRes = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(created.spreadsheetId)}/permissions?sendNotificationEmail=false`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            role: 'writer',
            type: 'user',
            emailAddress: linkedOwnerEmail.trim(),
          }),
        }
      );
      if (shareRes.ok) {
        sharedNote = ` และแชร์สิทธิ์ให้ ${linkedOwnerEmail.trim()} แล้ว`;
      }
    } catch {
      // Non-fatal if caller is already owner
    }
  }

  return {
    ...writeResult,
    mode: 'oauth_bearer',
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    title: created.properties?.title || title,
    message: `สร้างไฟล์ Google Sheet "${created.properties?.title || title}" (${created.spreadsheetId}) และบันทึกข้อมูลทั้งหมด ${REQUIRED_TABS.length} แท็บสำเร็จ${sharedNote}`,
  };
}

export async function syncAllToGoogleSheets(
  data: SheetsExportDataset,
  options?: { clientBearerToken?: string; spreadsheetId?: string }
): Promise<SheetsSyncResult> {
  const spreadsheetId =
    options?.spreadsheetId || process.env.GOOGLE_SHEETS_SPREADSHEET_ID || TARGET_SPREADSHEET_ID;
  const payload = buildSpreadsheetRows({ ...data, spreadsheetId });
  const counts: Record<string, number> = {};
  for (const [tab, rows] of Object.entries(payload)) {
    counts[tab] = Math.max(0, rows.length - 1);
  }

  if (options?.clientBearerToken) {
    const result = await ensureTabsAndWriteGoogleApi(
      options.clientBearerToken,
      spreadsheetId,
      payload
    );
    return { ...result, mode: 'oauth_bearer' };
  }

  const saToken = await getServiceAccountAccessToken();
  if (saToken) {
    return ensureTabsAndWriteGoogleApi(saToken, spreadsheetId, payload);
  }

  const scriptUrl = dynamicAppsScriptUrl || process.env.GOOGLE_APPS_SCRIPT_URL;
  if (scriptUrl) {
    const parsedUrl = new URL(scriptUrl);
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'script.google.com') {
      throw new Error('Apps Script URL ต้องเป็น https://script.google.com/... เท่านั้น');
    }
    const res = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        spreadsheetId,
        syncedAt: new Date().toISOString(),
        tabs: [...REQUIRED_TABS],
        sheets: payload,
      }),
    });
    if (!res.ok) {
      throw new Error(`Apps Script webhook error (${res.status})`);
    }
    return {
      success: true,
      mode: 'apps_script',
      spreadsheetId,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      message: `บันทึกข้อมูลทั้งหมดครบ ${REQUIRED_TABS.length} แท็บผ่าน Google Apps Script ไปยัง Google Sheets ID ${spreadsheetId} สำเร็จ`,
      syncedCounts: counts,
      syncedAt: new Date().toISOString(),
    };
  }

  return {
    success: false,
    mode: 'offline_queued',
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    message:
      'กรุณากด "Sign in with Google" (บัญชีที่มีสิทธิ์แก้ไขสเปรดชีต) หรือติดตั้งสคริปต์ Code.gs แล้ววาง Web App URL เพื่อบันทึกข้อมูลทั้งหมดลง Google Sheets ID ' +
      spreadsheetId,
    syncedCounts: counts,
  };
}

export function getAppsScriptTemplate(spreadsheetId = TARGET_SPREADSHEET_ID): string {
  return `// Google Apps Script Web App สำหรับซิงค์ข้อมูลทั้งหมดลง Google Sheet โรงพยาบาลพิจิตร
// Spreadsheet เป้าหมาย: https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit
var DEFAULT_SPREADSHEET_ID = "${spreadsheetId}";

function doGet() {
  var ss = SpreadsheetApp.openById(DEFAULT_SPREADSHEET_ID);
  return ContentService
    .createTextOutput(JSON.stringify({
      ok: true,
      spreadsheetId: ss.getId(),
      title: ss.getName(),
      sheets: ss.getSheets().map(function(s) { return s.getName(); })
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var ss = SpreadsheetApp.openById(body.spreadsheetId || DEFAULT_SPREADSHEET_ID);
    var sheetsData = body.sheets || {};
    var tabNames = Object.keys(sheetsData);

    tabNames.forEach(function(tabName) {
      var rows = sheetsData[tabName];
      if (!rows || !rows.length) return;
      var sheet = ss.getSheetByName(tabName) || ss.insertSheet(tabName);
      sheet.clearContents();
      var colCount = rows[0].length;
      sheet.getRange(1, 1, rows.length, colCount).setValues(rows);
      var headerRange = sheet.getRange(1, 1, 1, colCount);
      headerRange.setFontWeight("bold");
      headerRange.setBackground("#1b4b91");
      headerRange.setFontColor("#ffffff");
      sheet.setFrozenRows(1);
      sheet.autoResizeColumns(1, colCount);
    });

    return ContentService
      .createTextOutput(JSON.stringify({
        ok: true,
        spreadsheetId: ss.getId(),
        spreadsheetUrl: ss.getUrl(),
        syncedTabs: tabNames,
        syncedAt: new Date().toISOString()
      }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}`;
}
