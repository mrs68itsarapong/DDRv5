import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from './cryptoAuth';
import { calculateRequestFeeAndEta, maskNationalId } from '../src/shared/medicalRules';
import type {
  AdminProfile,
  HealthEvaluationResult,
  LineNotificationLog,
  MedicalRecordRequest,
  MemberProfile,
  SatisfactionRecord,
  SecurityAlert,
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
  evaluations: HealthEvaluationResult[];
  satisfaction: SatisfactionRecord[];
  lineLogs: LineNotificationLog[];
  securityAlerts: SecurityAlert[];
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
      department: 'กลุ่มงานเวชระเบียนและสถิติ',
    },
    {
      id: 'admin02',
      username: 'admin02',
      fullName: 'นายธนากร ศรีสุข',
      roleTitle: 'เจ้าหน้าที่ตรวจสอบคำร้อง 1',
      department: 'หน่วยบริการขอประวัติผู้ป่วยนอก',
    },
    {
      id: 'admin03',
      username: 'admin03',
      fullName: 'นางสาวณัฐธิดา วงศ์คำ',
      roleTitle: 'เจ้าหน้าที่ตรวจสอบคำร้อง 2',
      department: 'หน่วยบริการขอประวัติผู้ป่วยใน',
    },
    {
      id: 'admin04',
      username: 'admin04',
      fullName: 'นายพิชัย รัตนมณี',
      roleTitle: 'เจ้าหน้าที่จัดทำสำเนาเวชระเบียน',
      department: 'งานจัดเก็บและสแกนเวชระเบียน',
    },
    {
      id: 'admin05',
      username: 'admin05',
      fullName: 'นางสาวสุภาวดี แก้วใส',
      roleTitle: 'เจ้าหน้าที่การเงินและไปรษณีย์',
      department: 'งานจัดส่งเอกสารและค่าธรรมเนียม',
    },
    {
      id: 'admin06',
      username: 'admin06',
      fullName: 'นายวรพล อินทร์ทอง',
      roleTitle: 'เจ้าหน้าที่คุณภาพและความปลอดภัย PDCA',
      department: 'ศูนย์คุณภาพและคุ้มครองข้อมูลส่วนบุคคล',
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
      email: `${r.username}@pch-records.local`,
      phone: `08900000${slotNum}`,
      lineId: `@pch_${r.username}`,
      avatarUrl: '/src/assets/images/officer_avatar_portrait_1796199182323.jpg',
      twoFactorEnabled: true,
      knownDevices: [],
      updatedAt: now,
      passwordHash: hashPassword(initialPass),
    };
  });
}

function createInitialState(): AppStoreState {
  const today = new Date();
  const todayIso = today.toISOString();

  const etaTreatment = calculateRequestFeeAndEta('treatment', today);
  const etaLife = calculateRequestFeeAndEta('life_insurance', today);
  const etaInsurance = calculateRequestFeeAndEta('insurance_submit', today);

  const requests: MedicalRecordRequest[] = [
    {
      id: 'req-seed-1',
      requestCode: 'MR-2026-0001',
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
      adminNote: 'จัดทำสำเนาเรียบร้อย ติดต่อรับได้ที่ช่องบริการเวชระเบียน 2',
      history: [
        { status: 'submitted', timestamp: todayIso, note: 'ผู้ยื่นส่งคำร้องผ่านระบบออนไลน์', updatedBy: 'ระบบอัตโนมัติ' },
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
      applicantName: 'สุดารัตน์ มณีโชติ',
      nationalId: '1101700207013',
      maskedNationalId: maskNationalId('1101700207013'),
      phone: '0898765432',
      email: 'sudarat.m@example.com',
      reasonId: 'life_insurance',
      reasonLabel: etaLife.reasonLabel,
      feeBaht: etaLife.feeBaht,
      businessDays: etaLife.businessDays,
      estimatedReadyDate: etaLife.estimatedReadyDate,
      deliveryMethod: 'mail',
      postalAddress: '142/8 หมู่ 4 ตำบลในเมือง อำเภอเมือง จังหวัดเพชรบูรณ์',
      postalCode: '67000',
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
      postalAddress: '88 ถนนสระบุรี-หล่มสัก อำเภอเมือง จังหวัดเพชรบูรณ์',
      postalCode: '67000',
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

  const evaluations: HealthEvaluationResult[] = [
    {
      id: 'eval-seed-1',
      respondentName: 'สมชาย วัฒนากูล',
      nationalIdMasked: maskNationalId('1101700207013'),
      answers: {
        q1_symptom_urgency: 0,
        q2_chronic_risk: 1,
        q3_referral_schedule: 2,
        q4_document_complexity: 0,
        q5_mobility_proxy: 0,
        q6_doc_readiness: 0,
      },
      totalScore: 3,
      maxScore: 18,
      level: 'normal',
      emoji: '🟢',
      title: 'พร้อมยื่นคำร้องระดับมาตรฐาน (ความเร่งด่วนปกติ)',
      summary: 'สภาพอาการและเอกสารเบื้องต้นอยู่ในเกณฑ์ปกติ สามารถยื่นคำขอประวัติการรักษาตามรอบระยะเวลาทำการมาตรฐาน 3 วันทำการได้อย่างราบรื่น',
      recommendations: [
        'ดาวน์โหลดและกรอกใบคำร้องขอประวัติการรักษา + หนังสือยินยอมให้ครบถ้วนก่อนแนบไฟล์',
        'บันทึกเลขที่คำขอเพื่อติดตามสถานะแบบเรียลไทม์',
      ],
      suggestedReasonId: 'treatment',
      createdAt: todayIso,
      syncedToSheets: true,
    },
    {
      id: 'eval-seed-2',
      respondentName: 'สุดารัตน์ มณีโชติ',
      nationalIdMasked: maskNationalId('1101700207013'),
      answers: {
        q1_symptom_urgency: 2,
        q2_chronic_risk: 1,
        q3_referral_schedule: 2,
        q4_document_complexity: 2,
        q5_mobility_proxy: 3,
        q6_doc_readiness: 1,
      },
      totalScore: 11,
      maxScore: 18,
      level: 'moderate',
      emoji: '🟡',
      title: 'ความเร่งด่วนปานกลาง — ควรเตรียมเอกสารล่วงหน้าและติดตามสถานะ',
      summary: 'มีนัดหมายสำคัญและต้องมอบอำนาจผู้มารับแทน แนะนำให้เตรียมเอกสารมอบอำนาจให้ครบทั้ง 4 รายการ',
      recommendations: [
        'แนบเอกสารประกอบการมอบอำนาจครบ 4 รายการ',
        'เปิดรับแจ้งเตือนผ่าน LINE เพื่อทราบความคืบหน้าทันที',
      ],
      suggestedReasonId: 'life_insurance',
      createdAt: todayIso,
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
      comment: 'ขั้นตอนชัดเจนมาก มีลิงก์ให้ดาวน์โหลดแบบฟอร์มครบในหน้าเดียว',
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
      comment: 'ระบบแจ้งเตือนผ่าน LINE และติดตามสถานะเรียลไทม์สะดวก ไม่ต้องโทรถามซ้ำ',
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
      comment: 'มีระบบยืนยันตัวตน 2 ชั้นและแจ้งเตือนอุปกรณ์ใหม่ รู้สึกมั่นใจเรื่อง PDPA',
      createdAt: todayIso,
      syncedToSheets: true,
    },
  ];

  const lineLogs: LineNotificationLog[] = [
    {
      id: 'LINE-SEED-01',
      recipient: 'สมชาย วัฒนากูล',
      requestCode: 'MR-2026-0001',
      category: 'status_change',
      message: '[แจ้งเตือนสถานะคำขอ MR-2026-0001] สถานะเปลี่ยนเป็น: พร้อมรับเอกสาร — ติดต่อรับได้ที่ช่องบริการเวชระเบียน 2',
      deliveryMode: 'simulated_gateway',
      timestamp: todayIso,
    },
  ];

  return {
    members: [],
    admins: createSeedAdmins(),
    requests,
    evaluations,
    satisfaction,
    lineLogs,
    securityAlerts: [],
  };
}

let cachedState: AppStoreState | null = null;

function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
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
