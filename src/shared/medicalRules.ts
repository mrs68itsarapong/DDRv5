import type {
  AppLanguage,
  DailySummaryReport,
  DeliveryMethod,
  MedicalRecordRequest,
  MemberProfile,
  MemberStatus,
  RequestAttachmentsMap,
  RequestCaseType,
  RequestCaseTypeOption,
  RequestReasonId,
  RequestReasonOption,
  RequestStatus,
  SatisfactionDashboardStats,
  SatisfactionRecord,
  UploadedAttachment,
} from './types';

export const TARGET_SPREADSHEET_ID = '1SRQXaKWjCBAOktrv75P7Re7LzCov9ttCzDi0wkXLmFc';

export const PHICHIT_HOSPITAL_INFO = {
  name: 'โรงพยาบาลพิจิตร (Phichit Hospital)',
  nameEn: 'Phichit Hospital',
  shortName: 'โรงพยาบาลพิจิตร',
  shortNameEn: 'Phichit Hospital',
  subDepartment: 'กลุ่มงานเวชระเบียนและสถิติ',
  subDepartmentEn: 'Medical Records and Statistics Department',
  address: 'เลขที่ 136 ถนนบึงสีไฟ ตำบลในเมือง อำเภอเมืองพิจิตร จังหวัดพิจิตร 66000',
  addressEn: '136 Bueng Si Fai Rd, Nai Mueang, Mueang Phichit, Phichit 66000, Thailand',
  serviceHours: 'วันจันทร์ – วันศุกร์ เวลา 08.30 – 16.30 น.',
  serviceHoursEn: 'Mon – Fri 08:30 – 16:30',
  phone: '056-611355',
  websiteUrl: 'https://pch.moph.go.th',
  defaultLineOaId: '@pch_medrecords',
  defaultLinkedEmail: 'mrs68itsarapong.kee@kmpht.ac.th',
};

export const DOWNLOAD_FORMS = {
  requestFormUrl:
    'https://pch.moph.go.th/images/2.other%20services/6.treatment%20history/%E0%B9%83%E0%B8%9A%E0%B8%84%E0%B8%B3%E0%B8%A3%E0%B9%89%E0%B8%AD%E0%B8%87%E0%B8%82%E0%B8%AD%E0%B8%9B%E0%B8%A3%E0%B8%B0%E0%B8%A7%E0%B8%B1%E0%B8%95%E0%B8%B4%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A3%E0%B8%B1%E0%B8%81%E0%B8%A9%E0%B8%B2.pdf',
  consentFormUrl:
    'https://pch.moph.go.th/images/2.other%20services/6.treatment%20history/%E0%B8%AB%E0%B8%99%E0%B8%B1%E0%B8%87%E0%B8%A2%E0%B8%B4%E0%B8%99%E0%B8%A2%E0%B8%AD%E0%B8%A1%E0%B9%83%E0%B8%AB%E0%B9%89%E0%B9%80%E0%B8%9B%E0%B8%B4%E0%B8%94%E0%B9%80%E0%B8%9C%E0%B8%A2%E0%B8%9B%E0%B8%A3%E0%B8%B0%E0%B8%A7%E0%B8%B1%E0%B8%95%E0%B8%B4%E0%B8%81%E0%B8%B2%E0%B8%A3%E0%B8%A3%E0%B8%B1%E0%B8%81%E0%B8%A9%E0%B8%B2.pdf',
};

export const REQUEST_CASE_TYPES: RequestCaseTypeOption[] = [
  {
    id: 'self',
    label: 'ผู้ป่วย / เจ้าของประวัติยื่นขอเอง',
    labelEn: 'Adult Patient (Self Request)',
    description: 'สำหรับเจ้าของประวัติการรักษาที่มีอายุ 15 ปีขึ้นไป (สามารถมอบอำนาจผู้มารับแทนเพิ่มเติมได้)',
    descriptionEn: 'For patients aged 15+ requesting their own records (optional proxy pickup supported)',
    requiredDocsTh: [
      'ใบคำร้องขอประวัติการรักษา (ไฟล์ PDF)',
      'หนังสือยินยอมให้เปิดเผยประวัติการรักษา (ไฟล์ PDF)',
      'สำเนาบัตรประชาชนของเจ้าของประวัติ (ไฟล์ PDF / ภาพ)',
    ],
    requiredDocsEn: [
      'Medical Record Request Form (PDF)',
      'Medical Record Release Consent Form (PDF)',
      'Copy of Patient National ID Card (PDF / Image)',
    ],
  },
  {
    id: 'minor_under_15',
    label: 'กรณีเด็กอายุต่ำกว่า 15 ปี',
    labelEn: 'Minor Patient (Under 15 Years Old)',
    description: 'สำหรับบิดา มารดา หรือผู้ปกครองโดยชอบธรรมยื่นขอประวัติการรักษาของบุตร/ผู้เยาว์',
    descriptionEn: 'For parents or legal guardians requesting medical records of a child under 15',
    requiredDocsTh: [
      'ใบคำร้องขอประวัติการรักษา (ไฟล์ PDF)',
      'หนังสือยินยอมขอเปิดเผยประวัติการรักษา (ไฟล์ PDF)',
      'สูติบัตร บัตรประชาชน หรือทะเบียนบ้าน (ไฟล์ PDF)',
      'สำเนาบัตรประชาชนของบิดา/มารดา (ไฟล์ PDF)',
    ],
    requiredDocsEn: [
      'Medical Record Request Form (PDF)',
      'Consent Form for Minor Medical Record Release (PDF)',
      'Birth Certificate, National ID, or House Registration (PDF)',
      'Copy of Father / Mother National ID Card (PDF)',
    ],
  },
  {
    id: 'deceased',
    label: 'กรณีผู้ป่วยเสียชีวิต',
    labelEn: 'Deceased Patient (Next of Kin / Heir)',
    description: 'สำหรับทายาทหรือผู้มีสิทธิยื่นขอประวัติการรักษาของผู้ป่วยที่เสียชีวิต',
    descriptionEn: 'For lawful heirs or relatives requesting records of a deceased patient',
    requiredDocsTh: [
      'ใบคำร้องการขอประวัติการรักษา (ไฟล์ PDF)',
      'หนังสือยินยอมขอเปิดเผยประวัติผู้เสียชีวิต (ไฟล์ PDF)',
      'สำเนาใบมรณะบัตร (ไฟล์ PDF)',
      'สำเนาบัตรประชาชนผู้เสียชีวิต (ไฟล์ PDF)',
    ],
    requiredDocsEn: [
      'Medical Record Request Form (PDF)',
      'Deceased Patient Record Release Consent Form (PDF)',
      'Copy of Death Certificate (PDF)',
      'Copy of Deceased Patient National ID Card (PDF)',
    ],
  },
];

export function getCaseTypeOption(caseType?: RequestCaseType): RequestCaseTypeOption {
  return REQUEST_CASE_TYPES.find((c) => c.id === caseType) || REQUEST_CASE_TYPES[0];
}

export const REQUEST_REASONS: RequestReasonOption[] = [
  {
    id: 'treatment',
    label: 'เพื่อการรักษาต่อ',
    labelEn: 'Continued Medical Treatment',
    feeBaht: 50,
    businessDays: 3,
    description: 'ใช้ส่งต่อสถานพยาบาลหรือพบแพทย์เฉพาะทางต่อเนื่อง',
    descriptionEn: 'For referral to another hospital or specialist follow-up',
  },
  {
    id: 'claim',
    label: 'เพื่อประกอบการเรียกร้องเงิน',
    labelEn: 'Financial / Benefit Claim',
    feeBaht: 50,
    businessDays: 3,
    description: 'ใช้ประกอบการเบิกจ่ายสิทธิประโยชน์ กองทุน หรือสวัสดิการ',
    descriptionEn: 'For government welfare, fund reimbursement, or social security claims',
  },
  {
    id: 'certificate',
    label: 'ใบรับรองแพทย์',
    labelEn: 'Medical Certificate Copy',
    feeBaht: 50,
    businessDays: 3,
    description: 'ขอสำเนาหรือออกเอกสารรับรองทางการแพทย์เพิ่มเติม',
    descriptionEn: 'Request certified medical copy or supporting clinical certificate',
  },
  {
    id: 'life_insurance',
    label: 'เพื่อประกอบการทำประกันชีวิต',
    labelEn: 'Life Insurance Application',
    feeBaht: 300,
    businessDays: 3,
    description: 'ใช้ประกอบการพิจารณารับประกันชีวิตฉบับใหม่',
    descriptionEn: 'For underwriting a new life insurance policy',
  },
  {
    id: 'insurance_submit',
    label: 'ยื่นบริษัทประกัน',
    labelEn: 'Insurance Company Claim',
    feeBaht: 300,
    businessDays: 15,
    description: 'ใช้ประกอบการเคลมสินไหมทดแทนกับบริษัทประกันภัย',
    descriptionEn: 'For submitting formal insurance claim compensation',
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

export const REQUEST_STATUS_LABELS_EN: Record<RequestStatus, string> = {
  submitted: 'Submitted',
  verifying: 'Verifying Documents',
  preparing: 'Preparing Records',
  ready: 'Ready for Pickup',
  shipped: 'Shipped via EMS',
  completed: 'Completed',
  rejected: 'Incomplete / Revision Needed',
};

export function getRequestStatusLabel(status: RequestStatus, lang: AppLanguage = 'th'): string {
  return lang === 'en' ? REQUEST_STATUS_LABELS_EN[status] : REQUEST_STATUS_LABELS[status];
}

export const MEMBER_STATUS_LABELS: Record<MemberStatus, string> = {
  active: 'ยืนยันสมาชิกแล้ว',
  pending_verify: 'รอเจ้าหน้าที่ตรวจสอบ',
  suspended: 'ระงับการใช้งานชั่วคราว',
};

export const MEMBER_STATUS_LABELS_EN: Record<MemberStatus, string> = {
  active: 'Verified Member',
  pending_verify: 'Pending Verification',
  suspended: 'Temporarily Suspended',
};

export function getMemberStatusLabel(status: MemberStatus, lang: AppLanguage = 'th'): string {
  return lang === 'en' ? MEMBER_STATUS_LABELS_EN[status] : MEMBER_STATUS_LABELS[status];
}

export interface SatisfactionEmojiItem {
  score: 1 | 2 | 3 | 4 | 5;
  emoji: string;
  label: string;
  labelEn: string;
  description: string;
  descriptionEn: string;
}

export const SATISFACTION_EMOJI_SCALE: SatisfactionEmojiItem[] = [
  {
    score: 1,
    emoji: '😠',
    label: 'ต้องปรับปรุง',
    labelEn: 'Poor',
    description: 'ไม่พึงพอใจมาก ต้องปรับปรุงเร่งด่วน',
    descriptionEn: 'Very dissatisfied, requires urgent improvement',
  },
  {
    score: 2,
    emoji: '😕',
    label: 'พอใช้',
    labelEn: 'Fair',
    description: 'พึงพอใจน้อย พบอุปสรรคในการใช้งาน',
    descriptionEn: 'Below expectations, experienced difficulties',
  },
  {
    score: 3,
    emoji: '😐',
    label: 'ปานกลาง',
    labelEn: 'Average',
    description: 'ใช้งานได้ตามมาตรฐานทั่วไป',
    descriptionEn: 'Acceptable standard service',
  },
  {
    score: 4,
    emoji: '😊',
    label: 'พึงพอใจมาก',
    labelEn: 'Good',
    description: 'สะดวก รวดเร็ว ชัดเจนดีมาก',
    descriptionEn: 'Convenient, fast, and very clear',
  },
  {
    score: 5,
    emoji: '🤩',
    label: 'ยอดเยี่ยมมาก',
    labelEn: 'Excellent',
    description: 'ประทับใจมากที่สุด แนะนำบริการนี้',
    descriptionEn: 'Outstanding service, highly recommended',
  },
];

export function getSatisfactionEmoji(score: number): SatisfactionEmojiItem {
  const safe = Number.isFinite(score) ? Math.max(1, Math.min(5, Math.round(score))) : 3;
  return SATISFACTION_EMOJI_SCALE.find((item) => item.score === safe) || SATISFACTION_EMOJI_SCALE[2];
}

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
  caseType?: RequestCaseType;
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
    minorIdentityDocFile?: UploadedAttachment | null;
    parentIdCardFile?: UploadedAttachment | null;
    deathCertificateFile?: UploadedAttachment | null;
    deceasedIdCardFile?: UploadedAttachment | null;
    proxyIdCardFile?: UploadedAttachment | null;
    proxyConsentAuthFile?: UploadedAttachment | null;
    medicalRecordCopyFormFile?: UploadedAttachment | null;
    requesterIdCardFile?: UploadedAttachment | null;
  };
}

export interface ValidationErrors {
  [field: string]: string;
}

export function validateMedicalRequestInput(
  input: RequestValidationInput,
  lang: AppLanguage = 'th'
): {
  valid: boolean;
  errors: ValidationErrors;
} {
  const errors: ValidationErrors = {};
  const caseType: RequestCaseType = input.caseType || 'self';
  const isEn = lang === 'en';

  if (!input.applicantName || input.applicantName.trim().length < 2) {
    errors.applicantName = isEn
      ? 'Please enter the applicant / patient full name'
      : 'กรุณากรอกชื่อ-นามสกุลผู้ยื่นคำร้อง';
  }
  if (!validateThaiNationalId(input.nationalId)) {
    errors.nationalId = isEn
      ? 'Thai National ID must be 13 digits with valid checksum'
      : 'เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลักและถูกต้องตามหลักการคำนวณ';
  }
  const phoneDigits = String(input.phone || '').replace(/\D/g, '');
  if (!/^0\d{8,9}$/.test(phoneDigits)) {
    errors.phone = isEn
      ? 'Please enter a valid 9-10 digit phone number starting with 0'
      : 'กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (9-10 หลัก ขึ้นต้นด้วย 0)';
  }
  if (!input.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = isEn
      ? 'Please enter a valid email address'
      : 'กรุณากรอกอีเมลให้ถูกต้อง';
  }
  if (!input.reasonId || !REQUEST_REASONS.some((r) => r.id === input.reasonId)) {
    errors.reasonId = isEn
      ? 'Please select a reason for requesting medical records'
      : 'กรุณาเลือกเหตุผลการขอประวัติการรักษา';
  }
  if (input.deliveryMethod !== 'self' && input.deliveryMethod !== 'mail') {
    errors.deliveryMethod = isEn
      ? 'Please select a delivery method'
      : 'กรุณาเลือกช่องทางการรับเอกสาร';
  }
  if (input.deliveryMethod === 'mail') {
    if (!input.postalAddress || input.postalAddress.trim().length < 10) {
      errors.postalAddress = isEn
        ? 'Please enter a complete postal mailing address'
        : 'กรุณากรอกที่อยู่สำหรับจัดส่งทางไปรษณีย์ให้ครบถ้วน';
    }
    if (!input.postalCode || !/^\d{5}$/.test(input.postalCode.trim())) {
      errors.postalCode = isEn
        ? 'Please enter a 5-digit postal code'
        : 'กรุณากรอกรหัสไปรษณีย์ 5 หลัก';
    }
  }

  // Common PDF forms required across all 3 case types
  if (!input.attachments.requestFormFile) {
    errors.requestFormFile = isEn
      ? 'Please attach the Medical Record Request Form (PDF)'
      : 'กรุณาแนบไฟล์ใบคำร้องขอประวัติการรักษา (PDF)';
  }
  if (!input.attachments.consentFormFile) {
    errors.consentFormFile =
      caseType === 'deceased'
        ? isEn
          ? 'Please attach the Deceased Record Release Consent Form (PDF)'
          : 'กรุณาแนบหนังสือยินยอมขอเปิดเผยประวัติผู้เสียชีวิต (PDF)'
        : isEn
          ? 'Please attach the Medical Record Release Consent Form (PDF)'
          : 'กรุณาแนบไฟล์หนังสือยินยอมให้เปิดเผยประวัติการรักษา (PDF)';
  }

  if (caseType === 'self') {
    if (!input.attachments.idCardCopyFile) {
      errors.idCardCopyFile = isEn
        ? 'Please attach a copy of the National ID card'
        : 'กรุณาแนบไฟล์สำเนาบัตรประชาชน';
    }
  } else if (caseType === 'minor_under_15') {
    if (!input.attachments.minorIdentityDocFile) {
      errors.minorIdentityDocFile = isEn
        ? 'Please attach Birth Certificate, National ID, or House Registration (PDF)'
        : 'กรุณาแนบไฟล์สูติบัตร บัตรประชาชน หรือทะเบียนบ้าน (PDF)';
    }
    if (!input.attachments.parentIdCardFile) {
      errors.parentIdCardFile = isEn
        ? 'Please attach a copy of Father/Mother National ID card (PDF)'
        : 'กรุณาแนบสำเนาบัตรประชาชนของบิดา/มารดา (PDF)';
    }
  } else if (caseType === 'deceased') {
    if (!input.attachments.deathCertificateFile) {
      errors.deathCertificateFile = isEn
        ? 'Please attach a copy of the Death Certificate (PDF)'
        : 'กรุณาแนบสำเนาใบมรณะบัตร (PDF)';
    }
    if (!input.attachments.deceasedIdCardFile) {
      errors.deceasedIdCardFile = isEn
        ? 'Please attach a copy of the deceased patient National ID card (PDF)'
        : 'กรุณาแนบสำเนาบัตรประชาชนผู้เสียชีวิต (PDF)';
    }
  }

  if (input.isProxy) {
    if (!input.proxyName || input.proxyName.trim().length < 2) {
      errors.proxyName = isEn
        ? 'Please enter the authorized representative full name'
        : 'กรุณากรอกชื่อ-นามสกุลผู้มารับแทน';
    }
    if (!validateThaiNationalId(input.proxyNationalId || '')) {
      errors.proxyNationalId = isEn
        ? 'Proxy Thai National ID must be 13 digits and valid'
        : 'เลขบัตรประชาชนผู้มารับแทนต้องครบ 13 หลักและถูกต้อง';
    }
    if (!input.proxyRelationship || input.proxyRelationship.trim().length < 2) {
      errors.proxyRelationship = isEn
        ? 'Please specify the relationship with the patient'
        : 'กรุณาระบุความสัมพันธ์กับเจ้าของประวัติ';
    }
    if (!input.attachments.proxyIdCardFile) {
      errors.proxyIdCardFile = isEn
        ? 'Please attach the proxy representative National ID copy'
        : 'กรุณาแนบเอกสารประกอบ ฟอร์มสำเนาบัตรประชาชนผู้มารับแทน';
    }
    if (!input.attachments.proxyConsentAuthFile) {
      errors.proxyConsentAuthFile = isEn
        ? 'Please attach the consent and power of attorney letter'
        : 'กรุณาแนบหนังสือยินยอมและหนังสือมอบอำนาจ';
    }
    if (!input.attachments.medicalRecordCopyFormFile) {
      errors.medicalRecordCopyFormFile = isEn
        ? 'Please attach the medical record copy request form'
        : 'กรุณาแนบแบบฟอร์มขอสำเนาเวชระเบียน';
    }
    if (!input.attachments.requesterIdCardFile) {
      errors.requesterIdCardFile = isEn
        ? 'Please attach a copy of the requester National ID card'
        : 'กรุณาแนบสำเนาบัตรประชาชนของผู้ยื่นขอ';
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function isRegisteredMemberRequest(
  req: Pick<MedicalRecordRequest, 'memberId' | 'nationalId' | 'email'>,
  members: Array<Pick<MemberProfile, 'id' | 'nationalId' | 'email'>>
): boolean {
  if (req.memberId && req.memberId.trim().length > 0) {
    return true;
  }
  const normReqId = normalizeNationalId(req.nationalId);
  const normReqEmail = (req.email || '').trim().toLowerCase();
  return members.some(
    (m) =>
      (normReqId.length === 13 && normalizeNationalId(m.nationalId) === normReqId) ||
      (normReqEmail.length > 0 && (m.email || '').trim().toLowerCase() === normReqEmail)
  );
}

export function countRequestAttachments(attachments?: RequestAttachmentsMap | null): number {
  if (!attachments) return 0;
  return Object.values(attachments).filter(
    (item): item is UploadedAttachment => Boolean(item && typeof item === 'object' && item.name)
  ).length;
}

export function listRequestAttachments(
  attachments?: RequestAttachmentsMap | null,
  lang: AppLanguage = 'th'
): Array<{ key: keyof RequestAttachmentsMap; label: string; file: UploadedAttachment }> {
  if (!attachments) return [];
  const defs: Array<{ key: keyof RequestAttachmentsMap; th: string; en: string }> = [
    { key: 'requestFormFile', th: 'ใบคำร้องขอประวัติการรักษา', en: 'Request Form (PDF)' },
    { key: 'consentFormFile', th: 'หนังสือยินยอมเปิดเผยประวัติฯ', en: 'Consent Form (PDF)' },
    { key: 'idCardCopyFile', th: 'สำเนาบัตรประชาชน', en: 'National ID Copy' },
    { key: 'minorIdentityDocFile', th: 'สูติบัตร / บัตร ปชช. / ทะเบียนบ้าน', en: 'Birth Cert / ID / House Reg' },
    { key: 'parentIdCardFile', th: 'สำเนาบัตรประชาชนบิดา/มารดา', en: 'Parent National ID' },
    { key: 'deathCertificateFile', th: 'สำเนาใบมรณะบัตร', en: 'Death Certificate Copy' },
    { key: 'deceasedIdCardFile', th: 'สำเนาบัตรประชาชนผู้เสียชีวิต', en: 'Deceased National ID' },
    { key: 'proxyIdCardFile', th: '1. สำเนาบัตรฯ ผู้มารับแทน', en: '1. Proxy ID Card' },
    { key: 'proxyConsentAuthFile', th: '2. หนังสือยินยอมและมอบอำนาจ', en: '2. Proxy Consent & Auth' },
    { key: 'medicalRecordCopyFormFile', th: '3. แบบฟอร์มขอสำเนาเวชระเบียน', en: '3. Record Copy Form' },
    { key: 'requesterIdCardFile', th: '4. สำเนาบัตรฯ ผู้ยื่นขอ', en: '4. Requester ID Card' },
  ];
  const result: Array<{ key: keyof RequestAttachmentsMap; label: string; file: UploadedAttachment }> = [];
  for (const d of defs) {
    const file = attachments[d.key];
    if (file && typeof file === 'object' && file.name) {
      result.push({ key: d.key, label: lang === 'en' ? d.en : d.th, file });
    }
  }
  return result;
}

export function purgeUploadedFilesOnRequest(
  req: MedicalRecordRequest,
  nowIso = new Date().toISOString()
): {
  updatedRequest: MedicalRecordRequest;
  deletedCount: number;
  deletedNames: string[];
} {
  const existingFiles = Object.values(req.attachments || {}).filter(
    (item): item is UploadedAttachment => Boolean(item && typeof item === 'object' && item.name)
  );
  const deletedNames = existingFiles.map((f) => f.name);
  const deletedCount = existingFiles.length;

  req.attachments = {};
  if (deletedCount > 0) {
    req.attachmentsDeletedAt = nowIso;
    req.deletedAttachmentCount = (req.deletedAttachmentCount || 0) + deletedCount;
    req.deletedAttachmentNames = [
      ...(req.deletedAttachmentNames || []),
      ...deletedNames,
    ];
  } else if (!req.attachmentsDeletedAt) {
    req.attachmentsDeletedAt = nowIso;
    req.deletedAttachmentCount = req.deletedAttachmentCount || 0;
  }

  return {
    updatedRequest: req,
    deletedCount,
    deletedNames,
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
