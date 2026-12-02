import crypto from 'node:crypto';
import { TARGET_SPREADSHEET_ID } from '../src/shared/medicalRules';
import type {
  HealthEvaluationResult,
  MedicalRecordRequest,
  MemberProfile,
  SatisfactionRecord,
} from '../src/shared/types';

export interface SheetsSyncResult {
  success: boolean;
  mode: 'service_account' | 'oauth_bearer' | 'apps_script' | 'offline_queued';
  spreadsheetId: string;
  spreadsheetUrl?: string;
  title?: string;
  message: string;
  syncedCounts?: Record<string, number>;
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

const REQUIRED_TABS = ['Members', 'Evaluations', 'Requests', 'Satisfaction'] as const;

let dynamicAppsScriptUrl = process.env.GOOGLE_APPS_SCRIPT_URL || '';

export function setAppsScriptUrl(url: string) {
  dynamicAppsScriptUrl = url.trim();
}

export function getSheetsConfigStatus(spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID || TARGET_SPREADSHEET_ID) {
  const hasServiceAccount = Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const hasAppsScript = Boolean(dynamicAppsScriptUrl || process.env.GOOGLE_APPS_SCRIPT_URL);
  return {
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    hasServiceAccount,
    hasAppsScript,
    appsScriptConfigured: hasAppsScript,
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
    throw new Error(`Google Sheets API error (${metaRes.status}): ${errText.slice(0, 200)}`);
  }
  const meta = (await metaRes.json()) as {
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
    const clearRange = encodeURIComponent(`${tabName}!A:Z`);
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

  // Format header rows as bold
  const boldRequests = Object.keys(sheetsPayload)
    .map((tabName) => {
      const sheetId = sheetIdMap.get(tabName);
      if (typeof sheetId !== 'number') return null;
      return {
        repeatCell: {
          range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
          cell: { userEnteredFormat: { textFormat: { bold: true } } },
          fields: 'userEnteredFormat.textFormat.bold',
        },
      };
    })
    .filter(Boolean);

  if (boldRequests.length > 0) {
    await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: boldRequests }),
      }
    ).catch(() => {});
  }

  return {
    success: true,
    mode: 'service_account',
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    message: `บันทึกข้อมูลและสร้างแท็บลง Google Sheets ID ${spreadsheetId} สำเร็จ`,
    syncedCounts,
  };
}

export function buildSpreadsheetRows(data: {
  members: MemberProfile[];
  evaluations: HealthEvaluationResult[];
  requests: MedicalRecordRequest[];
  satisfaction: SatisfactionRecord[];
}): Record<string, (string | number | boolean)[][]> {
  return {
    Members: [
      ['MemberID', 'ชื่อ-นามสกุล', 'เลขบัตรประชาชน (ปกปิด)', 'เบอร์โทร', 'อีเมล', 'LINE ID', 'ยืนยัน 2FA', 'PDPA', 'วันที่สมัคร'],
      ...data.members.map((m) => [
        m.id,
        m.fullName,
        m.maskedNationalId,
        m.phone,
        m.email,
        m.lineUserId || '-',
        m.twoFactorEnabled ? 'เปิดใช้งาน' : 'ปิด',
        m.pdpaAccepted ? 'ยินยอม' : 'ไม่ยินยอม',
        m.createdAt,
      ]),
    ],
    Evaluations: [
      ['EvalID', 'ชื่อผู้ประเมิน', 'คะแนนรวม', 'คะแนนเต็ม', 'ระดับผลลัพธ์', 'ผลลัพธ์', 'คำแนะนำหลัก', 'วันที่ประเมิน'],
      ...data.evaluations.map((e) => [
        e.id,
        e.respondentName,
        e.totalScore,
        e.maxScore,
        `${e.emoji} ${e.level}`,
        e.title,
        e.recommendations[0] || '',
        e.createdAt,
      ]),
    ],
    Requests: [
      [
        'รหัสคำขอ',
        'ผู้ยื่นคำขอ',
        'เลขบัตร (ปกปิด)',
        'เบอร์โทร',
        'เหตุผล',
        'ค่าธรรมเนียม (บาท)',
        'ระยะเวลา (วันทำการ)',
        'กำหนดแล้วเสร็จ',
        'ช่องทางรับเอกสาร',
        'รับแทน/มอบอำนาจ',
        'สถานะปัจจุบัน',
        'เลขพัสดุ/หมายเหตุ',
        'วันที่ยื่น',
      ],
      ...data.requests.map((r) => [
        r.requestCode,
        r.applicantName,
        r.maskedNationalId,
        r.phone,
        r.reasonLabel,
        r.feeBaht,
        r.businessDays,
        r.estimatedReadyDate,
        r.deliveryMethod === 'self' ? 'ติดต่อรับด้วยตัวเอง' : 'ส่งทางไปรษณีย์',
        r.isProxy ? `มอบอำนาจ: ${r.proxyName || '-'}` : 'รับด้วยตัวเอง',
        r.status,
        r.trackingNumber || r.adminNote || '-',
        r.createdAt,
      ]),
    ],
    Satisfaction: [
      ['ID', 'ผู้ประเมิน', 'ความง่าย', 'ความรวดเร็ว', 'ความชัดเจน', 'ความปลอดภัย PDPA', 'ภาพรวม', 'ข้อเสนอแนะ', 'วันที่'],
      ...data.satisfaction.map((s) => [
        s.id,
        s.respondentName,
        s.easeOfUse,
        s.speed,
        s.clarity,
        s.securityTrust,
        s.overall,
        s.comment,
        s.createdAt,
      ]),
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
  data: {
    members: MemberProfile[];
    evaluations: HealthEvaluationResult[];
    requests: MedicalRecordRequest[];
    satisfaction: SatisfactionRecord[];
  },
  customTitle?: string
): Promise<SheetsSyncResult> {
  const title =
    customTitle && customTitle.trim()
      ? customTitle.trim().slice(0, 120)
      : `ระบบขอประวัติการรักษา_${new Date().toISOString().slice(0, 10)}`;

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

  const payload = buildSpreadsheetRows(data);
  const writeResult = await ensureTabsAndWriteGoogleApi(
    accessToken,
    created.spreadsheetId,
    payload
  );

  return {
    ...writeResult,
    mode: 'oauth_bearer',
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    title: created.properties?.title || title,
    message: `สร้างไฟล์ Google Sheet "${created.properties?.title || title}" (${created.spreadsheetId}) และบันทึกข้อมูลทั้ง 4 แท็บสำเร็จ`,
  };
}

export async function syncAllToGoogleSheets(
  data: {
    members: MemberProfile[];
    evaluations: HealthEvaluationResult[];
    requests: MedicalRecordRequest[];
    satisfaction: SatisfactionRecord[];
  },
  options?: { clientBearerToken?: string; spreadsheetId?: string }
): Promise<SheetsSyncResult> {
  const spreadsheetId =
    options?.spreadsheetId || process.env.GOOGLE_SHEETS_SPREADSHEET_ID || TARGET_SPREADSHEET_ID;
  const payload = buildSpreadsheetRows(data);

  // 1. Client OAuth Bearer Token (if provided)
  if (options?.clientBearerToken) {
    const result = await ensureTabsAndWriteGoogleApi(
      options.clientBearerToken,
      spreadsheetId,
      payload
    );
    return { ...result, mode: 'oauth_bearer' };
  }

  // 2. Server-side Service Account JWT
  const saToken = await getServiceAccountAccessToken();
  if (saToken) {
    return ensureTabsAndWriteGoogleApi(saToken, spreadsheetId, payload);
  }

  // 3. Google Apps Script Bridge URL (if configured)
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
      message: `บันทึกข้อมูลผ่าน Google Apps Script ไปยัง Google Sheets ID ${spreadsheetId} สำเร็จ`,
      syncedCounts: {
        Members: data.members.length,
        Evaluations: data.evaluations.length,
        Requests: data.requests.length,
        Satisfaction: data.satisfaction.length,
      },
    };
  }

  // 4. Local staging ready (no external credentials configured yet)
  return {
    success: false,
    mode: 'offline_queued',
    spreadsheetId,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    message:
      'กรุณากด "Sign in with Google" เพื่อรับสิทธิ์บันทึกข้อมูลลง Google Sheets ID ' +
      spreadsheetId +
      ' หรือดาวน์โหลดไฟล์ .xlsx เพื่อนำไปเปิดใน Google Sheets ได้ทันที',
    syncedCounts: {
      Members: data.members.length,
      Evaluations: data.evaluations.length,
      Requests: data.requests.length,
      Satisfaction: data.satisfaction.length,
    },
  };
}

export function getAppsScriptTemplate(spreadsheetId = TARGET_SPREADSHEET_ID): string {
  return `function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.openById(body.spreadsheetId || "${spreadsheetId}");
  var sheetsData = body.sheets || {};
  Object.keys(sheetsData).forEach(function(tabName) {
    var sheet = ss.getSheetByName(tabName) || ss.insertSheet(tabName);
    var rows = sheetsData[tabName];
    sheet.clearContents();
    if (rows && rows.length > 0) {
      sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
      sheet.getRange(1, 1, 1, rows[0].length).setFontWeight("bold");
    }
  });
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, spreadsheetId: ss.getId() }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
}
