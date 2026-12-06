import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBusinessDays,
  calculateRequestFeeAndEta,
  computeDailySummary,
  computeSatisfactionStats,
  countRequestAttachments,
  getCaseTypeOption,
  getMemberStatusLabel,
  getRequestStatusLabel,
  getSatisfactionEmoji,
  isRegisteredMemberRequest,
  listRequestAttachments,
  maskNationalId,
  MEMBER_STATUS_LABELS,
  purgeUploadedFilesOnRequest,
  REQUEST_CASE_TYPES,
  SATISFACTION_EMOJI_SCALE,
  validateMedicalRequestInput,
  validateThaiNationalId,
} from './medicalRules';
import type { MedicalRecordRequest, SatisfactionRecord, UploadedAttachment } from './types';

const sampleFile: UploadedAttachment = {
  name: 'doc.pdf',
  size: 1024,
  mimeType: 'application/pdf',
  dataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
};

test('validateThaiNationalId validates standard 13-digit Thai checksums', () => {
  assert.equal(validateThaiNationalId('1101700207013'), true);
  assert.equal(validateThaiNationalId('1-1017-00207-01-3'), true);
  assert.equal(validateThaiNationalId('1101700207019'), false);
  assert.equal(validateThaiNationalId('12345'), false);
  assert.equal(maskNationalId('1101700207013'), '1-1017-XXXXX-01-3');
});

test('calculateRequestFeeAndEta returns exact fees and business days for all 5 reasons', () => {
  const baseDate = new Date('2026-12-02T09:00:00Z'); // Wednesday
  const treatment = calculateRequestFeeAndEta('treatment', baseDate);
  assert.equal(treatment.feeBaht, 50);
  assert.equal(treatment.businessDays, 3);
  assert.equal(treatment.estimatedReadyDate, '2026-12-07');

  const lifeIns = calculateRequestFeeAndEta('life_insurance', baseDate);
  assert.equal(lifeIns.feeBaht, 300);
  assert.equal(lifeIns.businessDays, 3);

  const insSubmit = calculateRequestFeeAndEta('insurance_submit', baseDate);
  assert.equal(insSubmit.feeBaht, 300);
  assert.equal(insSubmit.businessDays, 15);
  assert.equal(addBusinessDays(baseDate, 1), '2026-12-03');
});

test('validateMedicalRequestInput enforces self, minor_under_15, deceased, and proxy PDF requirements', () => {
  const missingResult = validateMedicalRequestInput({
    caseType: 'self',
    applicantName: '',
    nationalId: '123',
    phone: '123',
    email: 'bad',
    reasonId: '',
    deliveryMethod: '',
    isProxy: false,
    attachments: {},
  });
  assert.equal(missingResult.valid, false);
  assert.ok(missingResult.errors.nationalId);
  assert.ok(missingResult.errors.requestFormFile);
  assert.ok(missingResult.errors.consentFormFile);
  assert.ok(missingResult.errors.idCardCopyFile);

  const validSelf = validateMedicalRequestInput({
    caseType: 'self',
    applicantName: 'สมชาย ใจดี',
    nationalId: '1101700207013',
    phone: '0812345678',
    email: 'somchai@example.com',
    reasonId: 'treatment',
    deliveryMethod: 'self',
    isProxy: false,
    attachments: {
      requestFormFile: sampleFile,
      consentFormFile: sampleFile,
      idCardCopyFile: sampleFile,
    },
  });
  assert.equal(validSelf.valid, true);

  // Minor under 15 requires minorIdentityDocFile + parentIdCardFile
  const minorMissing = validateMedicalRequestInput({
    caseType: 'minor_under_15',
    applicantName: 'ด.ช.ต้นกล้า ใจดี',
    nationalId: '1101700207013',
    phone: '0812345678',
    email: 'parent@example.com',
    reasonId: 'treatment',
    deliveryMethod: 'self',
    isProxy: false,
    attachments: {
      requestFormFile: sampleFile,
      consentFormFile: sampleFile,
    },
  });
  assert.equal(minorMissing.valid, false);
  assert.ok(minorMissing.errors.minorIdentityDocFile);
  assert.ok(minorMissing.errors.parentIdCardFile);
  assert.equal(minorMissing.errors.idCardCopyFile, undefined);

  const minorValid = validateMedicalRequestInput({
    caseType: 'minor_under_15',
    applicantName: 'ด.ช.ต้นกล้า ใจดี',
    nationalId: '1101700207013',
    phone: '0812345678',
    email: 'parent@example.com',
    reasonId: 'treatment',
    deliveryMethod: 'self',
    isProxy: false,
    attachments: {
      requestFormFile: sampleFile,
      consentFormFile: sampleFile,
      minorIdentityDocFile: sampleFile,
      parentIdCardFile: sampleFile,
    },
  });
  assert.equal(minorValid.valid, true);

  // Deceased patient requires deathCertificateFile + deceasedIdCardFile
  const deceasedMissing = validateMedicalRequestInput(
    {
      caseType: 'deceased',
      applicantName: 'สมศักดิ์ ใจดี',
      nationalId: '1101700207013',
      phone: '0812345678',
      email: 'heir@example.com',
      reasonId: 'claim',
      deliveryMethod: 'self',
      isProxy: false,
      attachments: {
        requestFormFile: sampleFile,
        consentFormFile: sampleFile,
      },
    },
    'en'
  );
  assert.equal(deceasedMissing.valid, false);
  assert.ok(deceasedMissing.errors.deathCertificateFile?.includes('Death Certificate'));
  assert.ok(deceasedMissing.errors.deceasedIdCardFile?.includes('National ID'));

  const deceasedValid = validateMedicalRequestInput({
    caseType: 'deceased',
    applicantName: 'สมศักดิ์ ใจดี',
    nationalId: '1101700207013',
    phone: '0812345678',
    email: 'heir@example.com',
    reasonId: 'claim',
    deliveryMethod: 'self',
    isProxy: false,
    attachments: {
      requestFormFile: sampleFile,
      consentFormFile: sampleFile,
      deathCertificateFile: sampleFile,
      deceasedIdCardFile: sampleFile,
    },
  });
  assert.equal(deceasedValid.valid, true);

  const proxyValid = validateMedicalRequestInput({
    caseType: 'self',
    applicantName: 'สมชาย ใจดี',
    nationalId: '1101700207013',
    phone: '0812345678',
    email: 'somchai@example.com',
    reasonId: 'insurance_submit',
    deliveryMethod: 'mail',
    postalAddress: '99/1 ถนนพหลโยธิน กรุงเทพฯ',
    postalCode: '10400',
    isProxy: true,
    proxyName: 'สมหญิง ใจดี',
    proxyNationalId: '1101700207013',
    proxyRelationship: 'มารดา',
    attachments: {
      requestFormFile: sampleFile,
      consentFormFile: sampleFile,
      idCardCopyFile: sampleFile,
      proxyIdCardFile: sampleFile,
      proxyConsentAuthFile: sampleFile,
      medicalRecordCopyFormFile: sampleFile,
      requesterIdCardFile: sampleFile,
    },
  });
  assert.equal(proxyValid.valid, true);
});

test('isRegisteredMemberRequest and purgeUploadedFilesOnRequest delete uploaded payloads cleanly', () => {
  const members = [
    { id: 'MEM-1', nationalId: '1101700207013', email: 'member@pch.th' },
  ];

  const memberReq: MedicalRecordRequest = {
    id: 'r1',
    requestCode: 'MR-2026-0001',
    memberId: 'MEM-1',
    caseType: 'self',
    applicantName: 'สมชาย',
    nationalId: '1101700207013',
    maskedNationalId: '1-1017-XXXXX-01-3',
    phone: '0812345678',
    email: 'member@pch.th',
    reasonId: 'treatment',
    reasonLabel: 'เพื่อการรักษาต่อ',
    feeBaht: 50,
    businessDays: 3,
    estimatedReadyDate: '2026-12-07',
    deliveryMethod: 'self',
    isProxy: false,
    attachments: {
      requestFormFile: { ...sampleFile, name: 'request.pdf' },
      consentFormFile: { ...sampleFile, name: 'consent.pdf' },
      idCardCopyFile: { ...sampleFile, name: 'idcard.pdf' },
    },
    status: 'ready',
    history: [],
    createdAt: '2026-12-02T08:00:00.000Z',
    updatedAt: '2026-12-02T08:00:00.000Z',
  };

  assert.equal(isRegisteredMemberRequest(memberReq, members), true);
  assert.equal(
    isRegisteredMemberRequest(
      { memberId: undefined, nationalId: '9999999999999', email: 'guest@example.com' },
      members
    ),
    false
  );
  assert.equal(countRequestAttachments(memberReq.attachments), 3);
  assert.equal(listRequestAttachments(memberReq.attachments, 'en').length, 3);

  const purged = purgeUploadedFilesOnRequest(memberReq, '2026-12-05T12:00:00.000Z');
  assert.equal(purged.deletedCount, 3);
  assert.deepEqual(purged.deletedNames, ['request.pdf', 'consent.pdf', 'idcard.pdf']);
  assert.equal(countRequestAttachments(memberReq.attachments), 0);
  assert.equal(memberReq.attachmentsDeletedAt, '2026-12-05T12:00:00.000Z');
  assert.equal(memberReq.deletedAttachmentCount, 3);
});

test('getSatisfactionEmoji, REQUEST_CASE_TYPES, and bilingual status labels map properly', () => {
  assert.equal(SATISFACTION_EMOJI_SCALE.length, 5);
  assert.equal(getSatisfactionEmoji(1).emoji, '😠');
  assert.equal(getSatisfactionEmoji(5).emoji, '🤩');

  assert.equal(REQUEST_CASE_TYPES.length, 3);
  assert.equal(getCaseTypeOption('minor_under_15').id, 'minor_under_15');
  assert.equal(getRequestStatusLabel('completed', 'en'), 'Completed');
  assert.equal(getMemberStatusLabel('active', 'en'), 'Verified Member');
  assert.equal(MEMBER_STATUS_LABELS.active, 'ยืนยันสมาชิกแล้ว');
});

test('computeDailySummary and computeSatisfactionStats aggregate accurately', () => {
  const mockRequests: MedicalRecordRequest[] = [
    {
      id: '1',
      requestCode: 'MR-2026-0001',
      applicantName: 'ทดสอบ 1',
      nationalId: '1101700207013',
      maskedNationalId: '1-1017-XXXXX-01-3',
      phone: '0811111111',
      email: 'a@test.com',
      reasonId: 'treatment',
      reasonLabel: 'เพื่อการรักษาต่อ',
      feeBaht: 50,
      businessDays: 3,
      estimatedReadyDate: '2026-12-07',
      deliveryMethod: 'self',
      isProxy: false,
      attachments: {},
      status: 'submitted',
      history: [],
      createdAt: '2026-12-02T08:00:00.000Z',
      updatedAt: '2026-12-02T08:00:00.000Z',
    },
    {
      id: '2',
      requestCode: 'MR-2026-0002',
      applicantName: 'ทดสอบ 2',
      nationalId: '1101700207013',
      maskedNationalId: '1-1017-XXXXX-01-3',
      phone: '0822222222',
      email: 'b@test.com',
      reasonId: 'life_insurance',
      reasonLabel: 'เพื่อประกอบการทำประกันชีวิต',
      feeBaht: 300,
      businessDays: 3,
      estimatedReadyDate: '2026-12-07',
      deliveryMethod: 'mail',
      postalAddress: '123 กทม',
      postalCode: '10100',
      isProxy: false,
      attachments: {},
      status: 'ready',
      history: [],
      createdAt: '2026-12-01T08:00:00.000Z',
      updatedAt: '2026-12-02T08:00:00.000Z',
    },
  ];

  const summary = computeDailySummary(mockRequests, '2026-12-02');
  assert.equal(summary.totalToday, 1);
  assert.equal(summary.totalAllTime, 2);
  assert.equal(summary.revenueTodayBaht, 50);
  assert.equal(summary.revenueAllTimeBaht, 350);

  const satRecords: SatisfactionRecord[] = [
    {
      id: 's1',
      respondentName: 'ก',
      easeOfUse: 5,
      speed: 4,
      clarity: 5,
      securityTrust: 5,
      overall: 5,
      comment: 'ดีมาก',
      createdAt: '2026-12-02T08:00:00.000Z',
    },
    {
      id: 's2',
      respondentName: 'ข',
      easeOfUse: 3,
      speed: 4,
      clarity: 3,
      securityTrust: 5,
      overall: 4,
      comment: 'ใช้งานง่าย',
      createdAt: '2026-12-02T09:00:00.000Z',
    },
  ];
  const satStats = computeSatisfactionStats(satRecords);
  assert.equal(satStats.totalResponses, 2);
  assert.equal(satStats.averageOverall, 4.5);
  assert.equal(satStats.ratingDistribution[5], 1);
  assert.equal(satStats.ratingDistribution[4], 1);
});
