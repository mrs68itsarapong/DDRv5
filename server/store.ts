import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './cryptoAuth';
import { setAppsScriptUrl } from './sheetsSync';
import {
  calculateRequestFeeAndEta,
  maskNationalId,
  PHICHIT_HOSPITAL_INFO,
  TARGET_SPREADSHEET_ID,
} from '../src/shared/medicalRules';
import type {
  AdminProfile,
  LineNotificationLog,
  MedicalRecordRequest,
  MemberProfile,
  SatisfactionRecord,
  SecurityAlert,
  SystemActivityCategory,
  SystemActivityLog,
  UploadedAttachment,
} from '../src/shared/types';

export interface StoredMember extends MemberProfile {
  passwordHash: string;
}

export interface StoredAdmin extends AdminProfile {
  passwordHash: string;
}

export interface AppStoreState {
  members: StoredMember[];
  admins: StoredAdmin[];
  requests: MedicalRecordRequest[];
  satisfaction: SatisfactionRecord[];
  lineLogs: LineNotificationLog[];
  securityAlerts: SecurityAlert[];
  activityLogs: SystemActivityLog[];
  linkedOwnerEmail: string;
  lineOaId: string;
  spreadsheetId?: string;
  appsScriptUrl?: string;
  lastFirebaseSyncAt?: string;
  lastSheetsSyncAt?: string;
  lastSheetsSyncMode?: string;
}

const DATA_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'pch-medrecords-data')
  : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

const SAMPLE_ATTACHMENT: UploadedAttachment = {
  name: 'sample-document.pdf',
  size: 24576,
  mimeType: 'application/pdf',
  dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
};

function createSeedAdmins(): StoredAdmin[] {
  const customSeed = process.env.ADMIN_SEED_PASSCODE;
  const roles = [
    {
      id: 'admin01',
      username: 'admin01',
      fullName: 'พว.กัญญา พนม (หัวหน้างานเวชระเบียน)',
      roleTitle: 'หัวหน้าผู้ดูแลระบบ (Super Admin)',
      department: 'กลุ่มงานเวชระเบียนและสถิติ โรงพยาบาลพิจิตร',
    },
    {
      id: 'admin02',
      username: 'admin02',
      fullName: 'นายธนากร ศรีสุข',
      roleTitle: 'เจ้าหน้าที่ตรวจสอบคำร้อง 1',
      department: 'หน่วยบริการขอประวัติผู้ป่วยนอก รพ.พิจิตร',
    },
    {
      id: 'admin03',
      username: 'admin03',
      fullName: 'นางสาวณัฐธิดา วงศ์คำ',
      roleTitle: 'เจ้าหน้าที่ตรวจสอบคำร้อง 2',
      department: 'หน่วยบริการขอประวัติผู้ป่วยใน รพ.พิจิตร',
    },
    {
      id: 'admin04',
      username: 'admin04',
      fullName: 'นายพิชัย รัตนมณี',
      roleTitle: 'เจ้าหน้าที่จัดทำสำเนาเวชระเบียน',
      department: 'งานจัดเก็บและสแกนเวชระเบียน รพ.พิจิตร',
    },
    {
      id: 'admin05',
      username: 'admin05',
      fullName: 'นางสาวสุภาวดี แก้วใส',
      roleTitle: 'เจ้าหน้าที่การเงินและไปรษณีย์',
      department: 'งานจัดส่งเอกสารและค่าธรรมเนียม รพ.พิจิตร',
    },
    {
      id: 'admin06',
      username: 'admin06',
      fullName: 'นายวรพล อินทร์ทอง',
      roleTitle: 'เจ้าหน้าที่คุณภาพและความปลอดภัยข้อมูล',
      department: 'ศูนย์คุณภาพและคุ้มครองข้อมูลส่วนบุคคล รพ.พิจิตร',
    },
  ];

  const now = new Date().toISOString();
  return roles.map((r, index) => {
    const slotNum = String(index + 1).padStart(2, '0');
    const initialPass = customSeed || `PchMed${slotNum}!2026`;
    return {
      id: r.id,
      username: r.username,
      fullName: r.fullName,
      roleTitle: r.roleTitle,
      department: r.department,
      email: `${r.username}@pch.moph.local`,
      phone: `0566112${slotNum}`,
      lineId: PHICHIT_HOSPITAL_INFO.defaultLineOaId,
      avatarUrl: '/src/assets/images/officer_avatar_portrait_1796199182323.jpg',
      twoFactorEnabled: false,
      knownDevices: [],
      updatedAt: now,
      passwordHash: hashPassword(initialPass),
    };
  });
}

function createSeedMembers(nowIso: string): StoredMember[] {
  return [
    {
      id: 'MEM-SEED-01',
      fullName: 'สมชาย วัฒนากูล',
      nationalId: '1101700207013',
      maskedNationalId: maskNationalId('1101700207013'),
      phone: '0812345678',
      email: 'somchai.w@example.com',
      lineUserId: 'U_somchai_01',
      memberStatus: 'active',
      statusNote: 'ยืนยันตัวตนเรียบร้อย พร้อมรับแจ้งเตือนทาง LINE',
      pdpaAccepted: true,
      twoFactorEnabled: false,
      knownDevices: [],
      createdAt: nowIso,
      passwordHash: hashPassword('Member01!2026'),
    },
    {
      id: 'MEM-SEED-02',
      fullName: 'สุดารัตน์ มณีโชติ',
      nationalId: '3660100123451',
      maskedNationalId: maskNationalId('3660100123451'),
      phone: '0898765432',
      email: 'sudarat.m@example.com',
      lineUserId: 'U_sudarat_02',
      memberStatus: 'pending_verify',
      statusNote: 'ลงทะเบียนใหม่ รอเจ้าหน้าที่ตรวจสอบเลขบัตรประชาชน',
      pdpaAccepted: true,
      twoFactorEnabled: false,
      knownDevices: [],
      createdAt: nowIso,
      passwordHash: hashPassword('Member02!2026'),
    },
  ];
}

function createInitialState(): AppStoreState {
  const today = new Date();
  const todayIso = today.toISOString();

  const etaTreatment = calculateRequestFeeAndEta('treatment', today);
  const etaLife = calculateRequestFeeAndEta('life_insurance', today);
  const etaInsurance = calculateRequestFeeAndEta('insurance_submit', today);

  const members = createSeedMembers(todayIso);

  const requests: MedicalRecordRequest[] = [
    {
      id: 'req-seed-1',
      requestCode: 'MR-2026-0001',
      memberId: 'MEM-SEED-01',
      applicantName: 'สมชาย วัฒนากูล',
      nationalId: '1101700207013',
      maskedNationalId: maskNationalId('1101700207013'),
      phone: '0812345678',
      email: 'somchai.w@example.com',
      lineUserId: 'U_somchai_01',
      reasonId: 'treatment',
      reasonLabel: etaTreatment.reasonLabel,
      feeBaht: etaTreatment.feeBaht,
      businessDays: etaTreatment.businessDays,
      estimatedReadyDate: etaTreatment.estimatedReadyDate,
      deliveryMethod: 'self',
      isProxy: false,
      attachments: {
        requestFormFile: SAMPLE_ATTACHMENT,
        consentFormFile: SAMPLE_ATTACHMENT,
        idCardCopyFile: SAMPLE_ATTACHMENT,
      },
      status: 'ready',
      adminNote: 'จัดทำสำเนาเรียบร้อย ติดต่อรับได้ที่ช่องบริการเวชระเบียน อาคารผู้ป่วยนอก รพ.พิจิตร',
      history: [
        { status: 'submitted', timestamp: todayIso, note: 'ผู้ยื่นส่งคำร้องผ่านระบบออนไลน์ รพ.พิจิตร', updatedBy: 'ระบบอัตโนมัติ' },
        { status: 'verifying', timestamp: todayIso, note: 'ตรวจสอบเอกสารครบถ้วน', updatedBy: 'admin02' },
        { status: 'preparing', timestamp: todayIso, note: 'กำลังจัดทำสำเนาเวชระเบียน', updatedBy: 'admin04' },
        { status: 'ready', timestamp: todayIso, note: 'เอกสารพร้อมให้ติดต่อรับแล้ว', updatedBy: 'admin01' },
      ],
      createdAt: todayIso,
      updatedAt: todayIso,
      syncedToSheets: true,
    },
    {
      id: 'req-seed-2',
      requestCode: 'MR-2026-0002',
      memberId: 'MEM-SEED-02',
      applicantName: 'สุดารัตน์ มณีโชติ',
      nationalId: '3660100123451',
      maskedNationalId: maskNationalId('3660100123451'),
      phone: '0898765432',
      email: 'sudarat.m@example.com',
      lineUserId: 'U_sudarat_02',
      reasonId: 'life_insurance',
      reasonLabel: etaLife.reasonLabel,
      feeBaht: etaLife.feeBaht,
      businessDays: etaLife.businessDays,
      estimatedReadyDate: etaLife.estimatedReadyDate,
      deliveryMethod: 'mail',
      postalAddress: '142/8 หมู่ 4 ตำบลในเมือง อำเภอเมืองพิจิตร จังหวัดพิจิตร',
      postalCode: '66000',
      isProxy: true,
      proxyName: 'กิตติพงษ์ มณีโชติ',
      proxyNationalId: '1101700207013',
      proxyRelationship: 'บิดา',
      attachments: {
        requestFormFile: SAMPLE_ATTACHMENT,
        consentFormFile: SAMPLE_ATTACHMENT,
        idCardCopyFile: SAMPLE_ATTACHMENT,
        proxyIdCardFile: SAMPLE_ATTACHMENT,
        proxyConsentAuthFile: SAMPLE_ATTACHMENT,
        medicalRecordCopyFormFile: SAMPLE_ATTACHMENT,
        requesterIdCardFile: SAMPLE_ATTACHMENT,
      },
      status: 'preparing',
      adminNote: 'กำลังคัดลอกประวัติผู้ป่วยในและตรวจสอบลายเซ็นมอบอำนาจ',
      history: [
        { status: 'submitted', timestamp: todayIso, note: 'ยื่นคำขอพร้อมเอกสารมอบอำนาจ 4 รายการ', updatedBy: 'ระบบอัตโนมัติ' },
        { status: 'verifying', timestamp: todayIso, note: 'เอกสารถูกต้องครบถ้วน', updatedBy: 'admin03' },
        { status: 'preparing', timestamp: todayIso, note: 'อยู่ระหว่างจัดทำสำเนาเวชระเบียน', updatedBy: 'admin04' },
      ],
      createdAt: todayIso,
      updatedAt: todayIso,
      syncedToSheets: true,
    },
    {
      id: 'req-seed-3',
      requestCode: 'MR-2026-0003',
      applicantName: 'ประเสริฐ ทองคำ',
      nationalId: '1101700207013',
      maskedNationalId: maskNationalId('1101700207013'),
      phone: '0865554433',
      email: 'prasert.t@example.com',
      reasonId: 'insurance_submit',
      reasonLabel: etaInsurance.reasonLabel,
      feeBaht: etaInsurance.feeBaht,
      businessDays: etaInsurance.businessDays,
      estimatedReadyDate: etaInsurance.estimatedReadyDate,
      deliveryMethod: 'mail',
      postalAddress: '88 ถนนบุษบา ตำบลในเมือง อำเภอเมืองพิจิตร จังหวัดพิจิตร',
      postalCode: '66000',
      isProxy: false,
      attachments: {
        requestFormFile: SAMPLE_ATTACHMENT,
        consentFormFile: SAMPLE_ATTACHMENT,
        idCardCopyFile: SAMPLE_ATTACHMENT,
      },
      status: 'verifying',
      adminNote: 'อยู่ระหว่างตรวจสอบรายละเอียดกรมธรรม์และแบบฟอร์ม',
      history: [
        { status: 'submitted', timestamp: todayIso, note: 'ยื่นคำร้องผ่านระบบออนไลน์', updatedBy: 'ระบบอัตโนมัติ' },
        { status: 'verifying', timestamp: todayIso, note: 'เจ้าหน้าที่กำลังตรวจสอบไฟล์แนบ', updatedBy: 'admin02' },
      ],
      createdAt: todayIso,
      updatedAt: todayIso,
      syncedToSheets: true,
    },
  ];

  const satisfaction: SatisfactionRecord[] = [
    {
      id: 'sat-1',
      respondentName: 'สมชาย วัฒนากูล',
      easeOfUse: 5,
      speed: 5,
      clarity: 5,
      securityTrust: 5,
      overall: 5,
      comment: 'ขั้นตอนชัดเจนมาก มีลิงก์ให้ดาวน์โหลดแบบฟอร์ม รพ.พิจิตร ครบในหน้าเดียว',
      createdAt: todayIso,
      syncedToSheets: true,
    },
    {
      id: 'sat-2',
      respondentName: 'สุดารัตน์ มณีโชติ',
      easeOfUse: 5,
      speed: 4,
      clarity: 5,
      securityTrust: 5,
      overall: 5,
      comment: 'ระบบแจ้งเตือนตอบกลับทาง LINE และติดตามสถานะเรียลไทม์สะดวก ไม่ต้องโทรถามซ้ำ',
      createdAt: todayIso,
      syncedToSheets: true,
    },
    {
      id: 'sat-3',
      respondentName: 'นภาวรรณ จันทร์เพ็ญ',
      easeOfUse: 4,
      speed: 4,
      clarity: 5,
      securityTrust: 5,
      overall: 4,
      comment: 'ปรับขนาดตัวอักษรใหญ่ได้ อ่านง่ายมากสำหรับผู้สูงอายุ',
      createdAt: todayIso,
      syncedToSheets: true,
    },
    {
      id: 'sat-4',
      respondentName: 'วิชัย สุขเกษม',
      easeOfUse: 5,
      speed: 5,
      clarity: 4,
      securityTrust: 5,
      overall: 5,
      comment: 'สแกน QR Code แอด LINE รพ.พิจิตร แล้วเช็กสถานะได้ทันที รู้สึกมั่นใจเรื่อง PDPA',
      createdAt: todayIso,
      syncedToSheets: true,
    },
  ];

  const lineLogs: LineNotificationLog[] = [
    {
      id: 'LINE-SEED-01',
      recipient: 'สมชาย วัฒนากูล',
      recipientLineId: 'U_somchai_01',
      requestCode: 'MR-2026-0001',
      category: 'status_change',
      message: '[แจ้งเตือนสถานะคำขอ MR-2026-0001] สถานะเปลี่ยนเป็น: พร้อมรับเอกสาร — ติดต่อรับได้ที่ช่องบริการเวชระเบียน รพ.พิจิตร',
      deliveryMode: 'simulated_gateway',
      timestamp: todayIso,
    },
  ];

  const activityLogs: SystemActivityLog[] = [
    {
      id: 'ACT-SEED-01',
      timestamp: todayIso,
      category: 'notification',
      actorRole: 'admin',
      actorIdentifier: 'admin01',
      email: PHICHIT_HOSPITAL_INFO.defaultLinkedEmail,
      summary: 'แจ้งเตือนสถานะคำขอ MR-2026-0001 ทาง LINE ไปยัง สมชาย วัฒนากูล (พร้อมรับเอกสาร)',
      deviceLabel: 'ระบบงานเวชระเบียน รพ.พิจิตร',
    },
    {
      id: 'ACT-SEED-02',
      timestamp: todayIso,
      category: 'auth_register',
      actorRole: 'member',
      actorIdentifier: 'MEM-SEED-01',
      email: 'somchai.w@example.com',
      summary: 'สมัครสมาชิกใหม่: สมชาย วัฒนากูล (ผูก LINE: U_somchai_01)',
      deviceLabel: 'ระบบลงทะเบียนสมาชิก',
    },
  ];

  return {
    members,
    admins: createSeedAdmins(),
    requests,
    satisfaction,
    lineLogs,
    securityAlerts: [],
    activityLogs,
    linkedOwnerEmail: PHICHIT_HOSPITAL_INFO.defaultLinkedEmail,
    lineOaId: PHICHIT_HOSPITAL_INFO.defaultLineOaId,
    spreadsheetId: TARGET_SPREADSHEET_ID,
    appsScriptUrl: '',
  };
}

let cachedState: AppStoreState | null = null;

function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export function appendActivityLog(
  state: AppStoreState,
  entry: {
    category: SystemActivityCategory;
    actorRole: 'member' | 'admin' | 'system';
    actorIdentifier: string;
    email?: string;
    summary: string;
    deviceLabel?: string;
  }
): SystemActivityLog {
  const item: SystemActivityLog = {
    id: `ACT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  if (!Array.isArray(state.activityLogs)) {
    state.activityLogs = [];
  }
  state.activityLogs.unshift(item);
  if (state.activityLogs.length > 500) {
    state.activityLogs = state.activityLogs.slice(0, 500);
  }
  return item;
}

export function loadStore(): AppStoreState {
  if (cachedState) return cachedState;
  ensureDirectories();
  if (fs.existsSync(STORE_PATH)) {
    try {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as AppStoreState;
      if (!parsed.admins || parsed.admins.length !== 6) {
        parsed.admins = createSeedAdmins();
      } else {
        // Ensure admin 2FA stays disabled per current specification
        parsed.admins.forEach((a) => {
          a.twoFactorEnabled = false;
        });
      }
      if (!Array.isArray(parsed.members)) {
        parsed.members = createSeedMembers(new Date().toISOString());
      } else {
        parsed.members.forEach((m) => {
          if (!m.memberStatus) m.memberStatus = 'active';
        });
      }
      if (!Array.isArray(parsed.activityLogs)) parsed.activityLogs = [];
      if (!Array.isArray(parsed.lineLogs)) parsed.lineLogs = [];
      if (!Array.isArray(parsed.securityAlerts)) parsed.securityAlerts = [];
      if (!Array.isArray(parsed.satisfaction)) parsed.satisfaction = [];
      if (!Array.isArray(parsed.requests)) parsed.requests = [];
      if (!parsed.linkedOwnerEmail) {
        parsed.linkedOwnerEmail = PHICHIT_HOSPITAL_INFO.defaultLinkedEmail;
      }
      if (!parsed.lineOaId) {
        parsed.lineOaId = PHICHIT_HOSPITAL_INFO.defaultLineOaId;
      }
      if (
        !parsed.spreadsheetId ||
        parsed.spreadsheetId === '10ogmhHgrQAKdnSQL7lC6NnEIjgRrtdfSkyuePvMSsb4' ||
        parsed.spreadsheetId === '1SRQXaKWjCBAOktrv75P7Re7LzCov9ttCzDi0wkXLmFc'
      ) {
        parsed.spreadsheetId = TARGET_SPREADSHEET_ID;
        saveStore(parsed);
      }
      if (parsed.appsScriptUrl) {
        setAppsScriptUrl(parsed.appsScriptUrl);
      }
      cachedState = parsed;
      return cachedState;
    } catch {
      // Fall back to fresh initial store if corrupted
    }
  }
  cachedState = createInitialState();
  saveStore(cachedState);
  return cachedState;
}

export function saveStore(state: AppStoreState): void {
  ensureDirectories();
  cachedState = state;
  const tempPath = `${STORE_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

export function getBangkokDateString(date = new Date()): string {
  const bkk = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return bkk.toISOString().split('T')[0];
}

export function sanitizeAdmin(admin: StoredAdmin): AdminProfile {
  const { passwordHash: _ph, ...rest } = admin;
  return rest;
}

export function sanitizeMember(member: StoredMember): MemberProfile {
  const { passwordHash: _ph, ...rest } = member;
  return rest;
}
