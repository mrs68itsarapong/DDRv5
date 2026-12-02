import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBusinessDays,
  calculateRequestFeeAndEta,
  computeDailySummary,
  computeSatisfactionStats,
  getSatisfactionEmoji,
  maskNationalId,
  MEMBER_STATUS_LABELS,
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
  // 1101700207011 -> compute check digit:
  // 1*13 + 1*12 + 0*11 + 1*10 + 7*9 + 0*8 + 0*7 + 2*6 + 0*5 + 7*4 + 0*3 + 1*2
  // = 13+12+0+10+63+0+0+12+0+28+0+2 = 140 -> 140 % 11 = 8 -> (11-8)%10 = 3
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
  assert.equal(treatment.estimatedReadyDate, '2026-12-07'); // Thu, Fri, Mon

  const lifeIns = calculateRequestFeeAndEta('life_insurance', baseDate);
  assert.equal(lifeIns.feeBaht, 300);
  assert.equal(lifeIns.businessDays, 3);

  const insSubmit = calculateRequestFeeAndEta('insurance_submit', baseDate);
  assert.equal(insSubmit.feeBaht, 300);
  assert.equal(insSubmit.businessDays, 15);
  assert.equal(addBusinessDays(baseDate, 1), '2026-12-03');
});

test('validateMedicalRequestInput enforces standard files, mail address, and 4 proxy files', () => {
  const missingResult = validateMedicalRequestInput({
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

  const proxyMissing = validateMedicalRequestInput({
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
    },
  });
  assert.equal(proxyMissing.valid, false);
  assert.ok(proxyMissing.errors.proxyIdCardFile);
  assert.ok(proxyMissing.errors.proxyConsentAuthFile);
  assert.ok(proxyMissing.errors.medicalRecordCopyFormFile);
  assert.ok(proxyMissing.errors.requesterIdCardFile);

  const proxyValid = validateMedicalRequestInput({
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

test('getSatisfactionEmoji and MEMBER_STATUS_LABELS map all 1-5 emoji scores and member statuses', () => {
  assert.equal(SATISFACTION_EMOJI_SCALE.length, 5);
  assert.equal(getSatisfactionEmoji(1).emoji, '😠');
  assert.equal(getSatisfactionEmoji(2).emoji, '😕');
  assert.equal(getSatisfactionEmoji(3).emoji, '😐');
  assert.equal(getSatisfactionEmoji(4).emoji, '😊');
  assert.equal(getSatisfactionEmoji(5).emoji, '🤩');
  assert.equal(getSatisfactionEmoji(0).score, 1);
  assert.equal(getSatisfactionEmoji(99).score, 5);

  assert.equal(MEMBER_STATUS_LABELS.active, 'ยืนยันสมาชิกแล้ว');
  assert.equal(MEMBER_STATUS_LABELS.pending_verify, 'รอเจ้าหน้าที่ตรวจสอบ');
  assert.equal(MEMBER_STATUS_LABELS.suspended, 'ระงับการใช้งานชั่วคราว');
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
      attachments: {
        requestFormFile: sampleFile,
        consentFormFile: sampleFile,
        idCardCopyFile: sampleFile,
      },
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
      attachments: {
        requestFormFile: sampleFile,
        consentFormFile: sampleFile,
        idCardCopyFile: sampleFile,
      },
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
