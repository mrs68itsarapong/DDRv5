import type {
  DailySummaryReport,
  DeliveryMethod,
  EvaluationLevel,
  HealthEvaluationResult,
  MedicalRecordRequest,
  RequestReasonId,
  RequestReasonOption,
  RequestStatus,
  SatisfactionDashboardStats,
  SatisfactionRecord,
  UploadedAttachment,
} from './types';

export const TARGET_SPREADSHEET_ID = '10ogmhHgrQAKdnSQL7lC6NnEIjgRrtdfSkyuePvMSsb4';

export const DOWNLOAD_FORMS = {
  requestFormUrl:
    'https://pch.moph.go.th/images/2.other%20services/6.treatment%20history/%E0%B9%83%E0%B8%9A%E0%B8%84%E0%B8%B3%E0%B8%A3%E0%B9%89%E0%B8%AD%E0%B8%87%E0%B8%82%E0%B8%AD%E0%B8%9B%E0%B8%A3%E0%B8%B0%E0%B8%A7%E0%B8%B1%E0%B8%95%E0%B8%B4%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A3%E0%B8%B1%E0%B8%81%E0%B8%A9%E0%B8%B2.pdf',
  consentFormUrl:
    'https://pch.moph.go.th/images/2.other%20services/6.treatment%20history/%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%A2%E0%B8%B4%E0%B8%99%E0%B8%A2%E0%B8%AD%E0%B8%A1%E0%B9%83%E0%B8%AB%E0%B9%89%E0%B9%80%E0%B8%9B%E0%B8%B4%E0%B8%94%E0%B9%80%E0%B8%9C%E0%B8%A2%E0%B8%9B%E0%B8%A3%E0%B8%B0%E0%B8%A7%E0%B8%B1%E0%B8%95%E0%B8%B4%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A3%E0%B8%B1%E0%B8%81%E0%B8%A9%E0%B8%B2.pdf',
};

export const REQUEST_REASONS: RequestReasonOption[] = [
  {
    id: 'treatment',
    label: 'เพื่อการรักษาต่อ',
    feeBaht: 50,
    businessDays: 3,
    description: 'ใช้ส่งต่อสถานพยาบาลหรือพบแพทย์เฉพาะทางต่อเนื่อง',
  },
  {
    id: 'claim',
    label: 'เพื่อประกอบการเรียกร้องเงิน',
    feeBaht: 50,
    businessDays: 3,
    description: 'ใช้ประกอบการเบิกจ่ายสิทธิประโยชน์ กองทุน หรือสวัสดิการ',
  },
  {
    id: 'certificate',
    label: 'ใบรับรองแพทย์',
    feeBaht: 50,
    businessDays: 3,
    description: 'ขอสำเนาหรือออกเอกสารรับรองทางการแพทย์เพิ่มเติม',
  },
  {
    id: 'life_insurance',
    label: 'เพื่อประกอบการทำประกันชีวิต',
    feeBaht: 300,
    businessDays: 3,
    description: 'ใช้ประกอบการพิจารณารับประกันชีวิตฉบับใหม่',
  },
  {
    id: 'insurance_submit',
    label: 'ยื่นบริษัทประกัน',
    feeBaht: 300,
    businessDays: 15,
    description: 'ใช้ประกอบการเคลมสินไหมทดแทนกับบริษัทประกันภัย',
  },
];

export const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  submitted: 'ยื่นคำขอแล้ว',
  verifying: 'กำลังตรวจสอบเอกสาร',
  preparing: 'กำลังจัดทำสำเนาเวชระเบียน',
  ready: 'พร้อมรับเอกสาร',
  shipped: 'จัดส่งทางไปรษณีย์แล้ว',
  completed: 'รับเอกสารเสร็จสิ้น',
  rejected: 'เอกสารไม่ครบ / ต้องแก้ไข',
};

export const EVALUATION_QUESTIONS = [
  {
    id: 'q1_symptom_urgency',
    prompt: '1. อาการเจ็บป่วยปัจจุบันหรือความจำเป็นในการพบแพทย์ต่อเนื่อง',
    options: [
      { label: 'อาการคงที่ ไม่มีอาการผิดปกติเฉียบพลัน', score: 0 },
      { label: 'มีอาการปานกลาง ต้องนัดติดตามอาการภายใน 1-2 สัปดาห์', score: 2 },
      { label: 'มีอาการรุนแรง/เร่งด่วน ต้องพบแพทย์เฉพาะทางทันที', score: 3 },
    ],
  },
  {
    id: 'q2_chronic_risk',
    prompt: '2. ประวัติโรคประจำตัวและการใช้ยาต่อเนื่อง',
    options: [
      { label: 'ไม่มีโรคประจำตัว / ไม่มียาต่อเนื่อง', score: 0 },
      { label: 'มีโรคประจำตัว 1-2 โรค ควบคุมอาการได้ดี', score: 1 },
      { label: 'มีหลายโรคประจำตัวซับซ้อน หรือเปลี่ยนยาบ่อย', score: 3 },
    ],
  },
  {
    id: 'q3_referral_schedule',
    prompt: '3. กำหนดนัดหมายสถานพยาบาลปลายทางหรือยื่นเอกสาร',
    options: [
      { label: 'ยังไม่มีนัดเร่งด่วน (มากกว่า 15 วัน)', score: 0 },
      { label: 'มีนัดหมายภายใน 4-14 วัน', score: 2 },
      { label: 'มีนัดหมายเร่งด่วนภายใน 1-3 วันทำการ', score: 3 },
    ],
  },
  {
    id: 'q4_document_complexity',
    prompt: '4. ขอบเขตประวัติการรักษาที่ต้องการขอสำเนา',
    options: [
      { label: 'ประวัติผู้ป่วยนอก (OPD) ล่าสุด 1-2 ครั้ง', score: 0 },
      { label: 'ผลตรวจทางห้องปฏิบัติการ / รังสีวินิจฉัยร่วมด้วย', score: 2 },
      { label: 'ประวัติผู้ป่วยใน (IPD) ผ่าตัด หรือสรุปการรักษาย้อนหลังหลายปี', score: 3 },
    ],
  },
  {
    id: 'q5_mobility_proxy',
    prompt: '5. ความสะดวกในการเดินทางมารับเอกสารด้วยตนเอง',
    options: [
      { label: 'ผู้ป่วยสามารถติดต่อรับเอกสารด้วยตนเองได้', score: 0 },
      { label: 'สะดวกให้จัดส่งทางไปรษณีย์', score: 1 },
      { label: 'ผู้ป่วยไม่สามารถเดินทางได้ ต้องมอบอำนาจผู้มารับแทน', score: 3 },
    ],
  },
  {
    id: 'q6_doc_readiness',
    prompt: '6. ความพร้อมของเอกสารประกอบคำร้อง (บัตรประชาชน / ใบคำร้อง / หนังสือยินยอม)',
    options: [
      { label: 'เตรียมไฟล์ PDF/ภาพถ่ายเอกสารครบถ้วนแล้ว', score: 0 },
      { label: 'มีเอกสารบางส่วน รอดาวน์โหลดแบบฟอร์มเพิ่มเติม', score: 1 },
      { label: 'ยังไม่แน่ใจเรื่องเอกสารและขั้นตอนการมอบอำนาจ', score: 3 },
    ],
  },
];

export function normalizeNationalId(raw: string): string {
  return String(raw || '').replace(/\D/g, '');
}

export function validateThaiNationalId(raw: string): boolean {
  const digits = normalizeNationalId(raw);
  if (!/^\d{13}$/.test(digits)) {
    return false;
  }
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(digits[i]) * (13 - i);
  }
  const checkDigit = (11 - (sum % 11)) % 10;
  return checkDigit === Number(digits[12]);
}

export function maskNationalId(raw: string): string {
  const digits = normalizeNationalId(raw);
  if (digits.length !== 13) return 'ไม่ระบุ';
  return `${digits[0]}-${digits.slice(1, 5)}-XXXXX-${digits.slice(10, 12)}-${digits[12]}`;
}

export function getReasonOption(reasonId: RequestReasonId): RequestReasonOption {
  const found = REQUEST_REASONS.find((r) => r.id === reasonId);
  if (!found) {
    throw new Error(`Invalid request reason: ${reasonId}`);
  }
  return found;
}

export function addBusinessDays(startDate: Date, businessDays: number): string {
  const date = new Date(startDate.getTime());
  let remaining = Math.max(0, Math.floor(businessDays));
  while (remaining > 0) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day !== 0 && day !== 6) {
      remaining -= 1;
    }
  }
  return date.toISOString().split('T')[0];
}

export function calculateRequestFeeAndEta(reasonId: RequestReasonId, fromDate = new Date()) {
  const option = getReasonOption(reasonId);
  return {
    reasonId: option.id,
    reasonLabel: option.label,
    feeBaht: option.feeBaht,
    businessDays: option.businessDays,
    estimatedReadyDate: addBusinessDays(fromDate, option.businessDays),
  };
}

export interface RequestValidationInput {
  applicantName: string;
  nationalId: string;
  phone: string;
  email: string;
  reasonId: RequestReasonId | '';
  deliveryMethod: DeliveryMethod | '';
  postalAddress?: string;
  postalCode?: string;
  isProxy: boolean;
  proxyName?: string;
  proxyNationalId?: string;
  proxyRelationship?: string;
  attachments: {
    requestFormFile?: UploadedAttachment | null;
    consentFormFile?: UploadedAttachment | null;
    idCardCopyFile?: UploadedAttachment | null;
    proxyIdCardFile?: UploadedAttachment | null;
    proxyConsentAuthFile?: UploadedAttachment | null;
    medicalRecordCopyFormFile?: UploadedAttachment | null;
    requesterIdCardFile?: UploadedAttachment | null;
  };
}

export interface ValidationErrors {
  [field: string]: string;
}

export function validateMedicalRequestInput(input: RequestValidationInput): {
  valid: boolean;
  errors: ValidationErrors;
} {
  const errors: ValidationErrors = {};

  if (!input.applicantName || input.applicantName.trim().length < 2) {
    errors.applicantName = 'กรุณากรอกชื่อ-นามสกุลผู้ยื่นคำร้อง';
  }
  if (!validateThaiNationalId(input.nationalId)) {
    errors.nationalId = 'เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลักและถูกต้องตามหลักการคำนวณ';
  }
  const phoneDigits = String(input.phone || '').replace(/\D/g, '');
  if (!/^0\d{8,9}$/.test(phoneDigits)) {
    errors.phone = 'กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (9-10 หลัก ขึ้นต้นด้วย 0)';
  }
  if (!input.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = 'กรุณากรอกอีเมลให้ถูกต้อง';
  }
  if (!input.reasonId || !REQUEST_REASONS.some((r) => r.id === input.reasonId)) {
    errors.reasonId = 'กรุณาเลือกเหตุผลการขอประวัติการรักษา';
  }
  if (input.deliveryMethod !== 'self' && input.deliveryMethod !== 'mail') {
    errors.deliveryMethod = 'กรุณาเลือกช่องทางการรับเอกสาร';
  }
  if (input.deliveryMethod === 'mail') {
    if (!input.postalAddress || input.postalAddress.trim().length < 10) {
      errors.postalAddress = 'กรุณากรอกที่อยู่สำหรับจัดส่งทางไปรษณีย์ให้ครบถ้วน';
    }
    if (!input.postalCode || !/^\d{5}$/.test(input.postalCode.trim())) {
      errors.postalCode = 'กรุณากรอกรหัสไปรษณีย์ 5 หลัก';
    }
  }

  if (!input.attachments.requestFormFile) {
    errors.requestFormFile = 'กรุณาแนบไฟล์ใบคำร้องขอประวัติการรักษา';
  }
  if (!input.attachments.consentFormFile) {
    errors.consentFormFile = 'กรุณาแนบไฟล์หนังสือยินยอมให้เปิดเผยประวัติการรักษา';
  }
  if (!input.attachments.idCardCopyFile) {
    errors.idCardCopyFile = 'กรุณาแนบไฟล์สำเนาบัตรประชาชน';
  }

  if (input.isProxy) {
    if (!input.proxyName || input.proxyName.trim().length < 2) {
      errors.proxyName = 'กรุณากรอกชื่อ-นามสกุลผู้มารับแทน';
    }
    if (!validateThaiNationalId(input.proxyNationalId || '')) {
      errors.proxyNationalId = 'เลขบัตรประชาชนผู้มารับแทนต้องครบ 13 หลักและถูกต้อง';
    }
    if (!input.proxyRelationship || input.proxyRelationship.trim().length < 2) {
      errors.proxyRelationship = 'กรุณาระบุความสัมพันธ์กับเจ้าของประวัติ';
    }
    if (!input.attachments.proxyIdCardFile) {
      errors.proxyIdCardFile = 'กรุณาแนบเอกสารประกอบ ฟอร์มสำเนาบัตรประชาชนผู้มารับแทน';
    }
    if (!input.attachments.proxyConsentAuthFile) {
      errors.proxyConsentAuthFile = 'กรุณาแนบหนังสือยินยอมและหนังสือมอบอำนาจ';
    }
    if (!input.attachments.medicalRecordCopyFormFile) {
      errors.medicalRecordCopyFormFile = 'กรุณาแนบแบบฟอร์มขอสำเนาเวชระเบียน';
    }
    if (!input.attachments.requesterIdCardFile) {
      errors.requesterIdCardFile = 'กรุณาแนบสำเนาบัตรประชาชนของผู้ยื่นขอ';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function evaluateHealthAssessment(
  answers: Record<string, number>,
  respondentName = 'ผู้รับบริการ'
): Omit<HealthEvaluationResult, 'id' | 'createdAt'> {
  let totalScore = 0;
  let maxScore = 0;
  for (const q of EVALUATION_QUESTIONS) {
    const qMax = Math.max(...q.options.map((o) => o.score));
    maxScore += qMax;
    const val = Number(answers[q.id] ?? 0);
    totalScore += Number.isFinite(val) ? Math.max(0, Math.min(qMax, val)) : 0;
  }

  let level: EvaluationLevel = 'normal';
  let emoji = '🟢';
  let title = 'พร้อมยื่นคำร้องระดับมาตรฐาน (ความเร่งด่วนปกติ)';
  let summary =
    'สภาพอาการและเอกสารเบื้องต้นอยู่ในเกณฑ์ปกติ สามารถยื่นคำขอประวัติการรักษาตามรอบระยะเวลาทำการมาตรฐาน 3 วันทำการได้อย่างราบรื่น';
  let recommendations = [
    'ดาวน์โหลดและกรอกใบคำร้องขอประวัติการรักษา + หนังสือยินยอมให้ครบถ้วนก่อนแนบไฟล์',
    'สามารถเลือกช่องทางรับเอกสารทางไปรษณีย์หรือติดต่อรับด้วยตนเองตามวันนัด',
    'บันทึกเลขที่คำขอเพื่อติดตามสถานะแบบเรียลไทม์และรับแจ้งเตือนผ่าน LINE',
  ];
  let suggestedReasonId: RequestReasonId = 'treatment';

  if (totalScore >= 12) {
    level = 'urgent';
    emoji = '🔴';
    title = 'ความเร่งด่วนสูง — แนะนำติดต่อประสานงานเวชระเบียนทันที';
    summary =
      'พบปัจจัยด้านอาการเร่งด่วน นัดหมายแพทย์ใกล้ถึง หรือขอบเขตเวชระเบียนซับซ้อน ควรยื่นคำร้องพร้อมแจ้งเจ้าหน้าที่ตรวจสอบเป็นกรณีเร่งด่วน';
    recommendations = [
      'เลือกเหตุผล "เพื่อการรักษาต่อ" (ค่าธรรมเนียม 50 บาท · 3 วันทำการ) และแนบใบนัดแพทย์ถ้ามี',
      'หากผู้ป่วยเดินทางไม่สะดวก ให้เปิดใช้ตัวเลือก "มอบอำนาจให้ผู้มารับแทน" และแนบเอกสารประกอบให้ครบ 4 รายการ',
      'หลังยื่นคำขอ กรุณาติดตามสถานะเรียลไทม์หรือติดต่อเคาน์เตอร์เวชระเบียนเพื่อแจ้งรหัสคำขอเร่งด่วน',
    ];
    suggestedReasonId = 'treatment';
  } else if (totalScore >= 6) {
    level = 'moderate';
    emoji = '🟡';
    title = 'ความเร่งด่วนปานกลาง — ควรเตรียมเอกสารล่วงหน้าและติดตามสถานะ';
    summary =
      'มีนัดหมายสำคัญหรือต้องใช้ประวัติหลายส่วนรวมถึงเอกสารรับรอง/ประกันภัย แนะนำให้ยื่นคำร้องล่วงหน้าและตรวจสอบเอกสารให้ครบก่อนส่ง';
    recommendations = [
      'ตรวจสอบไฟล์สำเนาบัตรประชาชนและหนังสือยินยอมให้ชัดเจน ไม่มีรอยตัดขอบ',
      'หากใช้ยื่นบริษัทประกัน (ระยะเวลา 15 วันทำการ ค่าธรรมเนียม 300 บาท) ควรยื่นล่วงหน้าอย่างน้อย 2 สัปดาห์',
      'เปิดการแจ้งเตือนผ่าน LINE เพื่อรับข้อความทันทีที่สถานะเปลี่ยนเป็น "พร้อมรับเอกสาร"',
    ];
    suggestedReasonId = (answers.q3_referral_schedule ?? 0) >= 2 ? 'treatment' : 'insurance_submit';
  }

  return {
    respondentName: respondentName.trim() || 'ผู้รับบริการ',
    answers,
    totalScore,
    maxScore,
    level,
    emoji,
    title,
    summary,
    recommendations,
    suggestedReasonId,
  };
}

export function computeDailySummary(
  requests: MedicalRecordRequest[],
  targetDate = new Date().toISOString().split('T')[0]
): DailySummaryReport {
  const byStatus: Record<RequestStatus, number> = {
    submitted: 0,
    verifying: 0,
    preparing: 0,
    ready: 0,
    shipped: 0,
    completed: 0,
    rejected: 0,
  };
  const byReason: Record<RequestReasonId, number> = {
    treatment: 0,
    claim: 0,
    certificate: 0,
    life_insurance: 0,
    insurance_submit: 0,
  };
  const byDelivery: Record<DeliveryMethod, number> = {
    self: 0,
    mail: 0,
  };

  let totalToday = 0;
  let revenueTodayBaht = 0;
  let revenueAllTimeBaht = 0;

  for (const req of requests) {
    const reqDate = req.createdAt.split('T')[0];
    if (req.status !== 'rejected') {
      revenueAllTimeBaht += req.feeBaht;
    }
    if (reqDate === targetDate) {
      totalToday += 1;
      if (req.status !== 'rejected') {
        revenueTodayBaht += req.feeBaht;
      }
    }
    if (byStatus[req.status] !== undefined) byStatus[req.status] += 1;
    if (byReason[req.reasonId] !== undefined) byReason[req.reasonId] += 1;
    if (byDelivery[req.deliveryMethod] !== undefined) byDelivery[req.deliveryMethod] += 1;
  }

  return {
    date: targetDate,
    totalToday,
    totalAllTime: requests.length,
    revenueTodayBaht,
    revenueAllTimeBaht,
    byStatus,
    byReason,
    byDelivery,
  };
}

export function computeSatisfactionStats(records: SatisfactionRecord[]): SatisfactionDashboardStats {
  const dist: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  if (records.length === 0) {
    return {
      totalResponses: 0,
      averageOverall: 0,
      averageEaseOfUse: 0,
      averageSpeed: 0,
      averageClarity: 0,
      averageSecurityTrust: 0,
      ratingDistribution: dist,
      recentComments: [],
    };
  }

  let sumOverall = 0;
  let sumEase = 0;
  let sumSpeed = 0;
  let sumClarity = 0;
  let sumSecurity = 0;

  for (const r of records) {
    sumOverall += r.overall;
    sumEase += r.easeOfUse;
    sumSpeed += r.speed;
    sumClarity += r.clarity;
    sumSecurity += r.securityTrust;
    const rounded = Math.max(1, Math.min(5, Math.round(r.overall))) as 1 | 2 | 3 | 4 | 5;
    dist[rounded] += 1;
  }

  const n = records.length;
  const round2 = (v: number) => Math.round((v / n) * 100) / 100;

  return {
    totalResponses: n,
    averageOverall: round2(sumOverall),
    averageEaseOfUse: round2(sumEase),
    averageSpeed: round2(sumSpeed),
    averageClarity: round2(sumClarity),
    averageSecurityTrust: round2(sumSecurity),
    ratingDistribution: dist,
    recentComments: records
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6)
      .map((r) => ({
        id: r.id,
        respondentName: r.respondentName,
        overall: r.overall,
        comment: r.comment,
        createdAt: r.createdAt,
      })),
  };
}
