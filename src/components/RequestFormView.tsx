import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  Mail,
  MapPin,
  ShieldAlert,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import { REQUEST_FORM_TEXT } from '../shared/i18n';
import {
  calculateRequestFeeAndEta,
  DOWNLOAD_FORMS,
  getCaseTypeOption,
  normalizeNationalId,
  REQUEST_CASE_TYPES,
  REQUEST_REASONS,
  validateMedicalRequestInput,
  validateThaiNationalId,
} from '../shared/medicalRules';
import type {
  AppLanguage,
  DeliveryMethod,
  MedicalRecordRequest,
  MemberProfile,
  RequestCaseType,
  RequestReasonId,
  UploadedAttachment,
} from '../shared/types';
import { enqueueOfflineItem } from '../utils/offlineQueue';

interface RequestFormViewProps {
  language: AppLanguage;
  initialCaseType?: RequestCaseType;
  currentMember: MemberProfile | null;
  authToken: string | null;
  initialReasonId?: RequestReasonId;
  isOnline: boolean;
  lineOaId?: string;
  onOfflineQueueChange: () => void;
  onSubmittedSuccess: (requestCode: string) => void;
}

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

function readFileAsAttachment(
  file: File,
  language: AppLanguage,
  pdfOnly = false
): Promise<UploadedAttachment> {
  const isEn = language === 'en';
  const isPdfName = file.name.toLowerCase().endsWith('.pdf');
  const effectiveMime =
    file.type && ALLOWED_TYPES.includes(file.type)
      ? file.type
      : isPdfName
        ? 'application/pdf'
        : file.type;

  return new Promise((resolve, reject) => {
    if (pdfOnly && effectiveMime !== 'application/pdf' && !isPdfName) {
      reject(
        new Error(
          isEn ? 'Please attach a PDF (.pdf) file for this document' : 'กรุณาแนบเอกสารเป็นไฟล์ PDF (.pdf) เท่านั้น'
        )
      );
      return;
    }
    if (!ALLOWED_TYPES.includes(effectiveMime)) {
      reject(
        new Error(
          isEn
            ? 'Only PDF, JPG, PNG, or WEBP files are supported'
            : 'รองรับเฉพาะไฟล์ PDF, JPG, PNG หรือ WEBP เท่านั้น'
        )
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error(isEn ? 'File size must not exceed 5 MB' : 'ขนาดไฟล์ต้องไม่เกิน 5 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        name: file.name,
        size: file.size,
        mimeType: effectiveMime,
        dataUrl: String(reader.result || ''),
      });
    };
    reader.onerror = () =>
      reject(new Error(isEn ? 'Unable to read selected file' : 'ไม่สามารถอ่านไฟล์ที่เลือกได้'));
    reader.readAsDataURL(file);
  });
}

interface FileFieldProps {
  id: string;
  language: AppLanguage;
  label: string;
  hint?: string;
  pdfOnly?: boolean;
  downloadUrl?: string;
  downloadLabel?: string;
  value: UploadedAttachment | null;
  error?: string;
  onChange: (file: UploadedAttachment | null, errorMsg?: string) => void;
}

const FileUploadField: React.FC<FileFieldProps> = ({
  id,
  language,
  label,
  hint,
  pdfOnly = false,
  downloadUrl,
  downloadLabel,
  value,
  error,
  onChange,
}) => {
  const t = REQUEST_FORM_TEXT[language];
  const isEn = language === 'en';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const att = await readFileAsAttachment(file, language, pdfOnly);
      onChange(att);
    } catch (err) {
      onChange(null, err instanceof Error ? err.message : isEn ? 'Invalid file' : 'ไฟล์ไม่ถูกต้อง');
    }
  };

  return (
    <div
      className={`rounded-xl border p-4 transition-colors ${
        error
          ? 'border-red-400 bg-red-50/50 dark:border-red-700 dark:bg-red-950/20'
          : 'border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <label htmlFor={id} className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <span>
              {label} <span className="text-red-600 dark:text-red-400">*</span>
            </span>
            {pdfOnly && (
              <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#006837] dark:bg-emerald-950/70 dark:text-emerald-300">
                <FileText className="h-3 w-3" aria-hidden="true" />
                <span>{t.pdfHintBadge}</span>
              </span>
            )}
          </label>
          {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
        </div>
        {downloadUrl && (
          <a
            href={downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-white px-3 py-1 text-xs font-semibold text-[#006837] hover:bg-emerald-50 dark:border-emerald-600/40 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/60 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{downloadLabel || t.downloadFormDefault}</span>
          </a>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label
          htmlFor={id}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FileUp className="h-4 w-4 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
          <span>
            {value
              ? pdfOnly
                ? t.changeFileBtn
                : isEn
                  ? 'Replace File'
                  : 'เปลี่ยนไฟล์แนบ'
              : pdfOnly
                ? t.chooseFileBtn
                : isEn
                  ? 'Select File (PDF / Image)'
                  : 'เลือกไฟล์ (PDF / ภาพ)'}
          </span>
        </label>
        <input
          id={id}
          type="file"
          accept={pdfOnly ? '.pdf,application/pdf' : '.pdf,application/pdf,image/jpeg,image/png,image/webp'}
          onChange={handleFileChange}
          className="sr-only"
        />
        {value ? (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-[240px] truncate font-medium">{value.name}</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ({Math.max(1, Math.round(value.size / 1024))} KB)
            </span>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="text-red-600 hover:underline dark:text-red-400"
            >
              {t.removeFileBtn}
            </button>
          </div>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {pdfOnly ? t.noFileText : isEn ? 'No file attached yet' : 'ยังไม่ได้แนบไฟล์'}
          </span>
        )}
      </div>

      {error && (
        <p role="alert" className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-700 dark:text-red-300">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
};

export const RequestFormView: React.FC<RequestFormViewProps> = ({
  language,
  initialCaseType,
  currentMember,
  authToken,
  initialReasonId,
  isOnline,
  lineOaId,
  onOfflineQueueChange,
  onSubmittedSuccess,
}) => {
  const t = REQUEST_FORM_TEXT[language];
  const isEn = language === 'en';

  const [caseType, setCaseType] = useState<RequestCaseType>(initialCaseType || 'self');

  const [applicantName, setApplicantName] = useState(currentMember?.fullName || '');
  const [nationalId, setNationalId] = useState(currentMember?.nationalId || '');
  const [phone, setPhone] = useState(currentMember?.phone || '');
  const [email, setEmail] = useState(currentMember?.email || '');
  const [lineUserId, setLineUserId] = useState(currentMember?.lineUserId || '');

  const [reasonId, setReasonId] = useState<RequestReasonId>(initialReasonId || 'treatment');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('self');
  const [postalAddress, setPostalAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');

  const [isProxy, setIsProxy] = useState(false);
  const [proxyName, setProxyName] = useState('');
  const [proxyNationalId, setProxyNationalId] = useState('');
  const [proxyRelationship, setProxyRelationship] = useState('');

  // Common PDF forms
  const [requestFormFile, setRequestFormFile] = useState<UploadedAttachment | null>(null);
  const [consentFormFile, setConsentFormFile] = useState<UploadedAttachment | null>(null);
  // Case: self
  const [idCardCopyFile, setIdCardCopyFile] = useState<UploadedAttachment | null>(null);
  // Case: minor_under_15
  const [minorIdentityDocFile, setMinorIdentityDocFile] = useState<UploadedAttachment | null>(null);
  const [parentIdCardFile, setParentIdCardFile] = useState<UploadedAttachment | null>(null);
  // Case: deceased
  const [deathCertificateFile, setDeathCertificateFile] = useState<UploadedAttachment | null>(null);
  const [deceasedIdCardFile, setDeceasedIdCardFile] = useState<UploadedAttachment | null>(null);

  // 4 proxy attachments
  const [proxyIdCardFile, setProxyIdCardFile] = useState<UploadedAttachment | null>(null);
  const [proxyConsentAuthFile, setProxyConsentAuthFile] = useState<UploadedAttachment | null>(null);
  const [medicalRecordCopyFormFile, setMedicalRecordCopyFormFile] =
    useState<UploadedAttachment | null>(null);
  const [requesterIdCardFile, setRequesterIdCardFile] = useState<UploadedAttachment | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitBanner, setSubmitBanner] = useState<{
    type: 'success' | 'offline' | 'error';
    message: string;
    requestCode?: string;
  } | null>(null);

  useEffect(() => {
    if (initialCaseType) {
      setCaseType(initialCaseType);
    }
  }, [initialCaseType]);

  useEffect(() => {
    if (currentMember) {
      setApplicantName((prev) => prev || currentMember.fullName);
      setNationalId((prev) => prev || currentMember.nationalId);
      setPhone((prev) => prev || currentMember.phone);
      setEmail((prev) => prev || currentMember.email);
      setLineUserId((prev) => prev || currentMember.lineUserId || '');
    }
  }, [currentMember]);

  useEffect(() => {
    if (initialReasonId) {
      setReasonId(initialReasonId);
    }
  }, [initialReasonId]);

  const handleSelectCaseType = (nextCase: RequestCaseType) => {
    setCaseType(nextCase);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.idCardCopyFile;
      delete next.minorIdentityDocFile;
      delete next.parentIdCardFile;
      delete next.deathCertificateFile;
      delete next.deceasedIdCardFile;
      return next;
    });
  };

  const feePreview = calculateRequestFeeAndEta(reasonId);
  const selectedCaseOption = getCaseTypeOption(caseType);
  const normId = normalizeNationalId(nationalId);
  const isIdCheckValid = normId.length === 13 && validateThaiNationalId(normId);

  const buildCaseAttachmentsPayload = () => ({
    requestFormFile: requestFormFile || undefined,
    consentFormFile: consentFormFile || undefined,
    idCardCopyFile: caseType === 'self' ? idCardCopyFile || undefined : undefined,
    minorIdentityDocFile:
      caseType === 'minor_under_15' ? minorIdentityDocFile || undefined : undefined,
    parentIdCardFile: caseType === 'minor_under_15' ? parentIdCardFile || undefined : undefined,
    deathCertificateFile: caseType === 'deceased' ? deathCertificateFile || undefined : undefined,
    deceasedIdCardFile: caseType === 'deceased' ? deceasedIdCardFile || undefined : undefined,
    proxyIdCardFile: isProxy ? proxyIdCardFile || undefined : undefined,
    proxyConsentAuthFile: isProxy ? proxyConsentAuthFile || undefined : undefined,
    medicalRecordCopyFormFile: isProxy ? medicalRecordCopyFormFile || undefined : undefined,
    requesterIdCardFile: isProxy ? requesterIdCardFile || undefined : undefined,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitBanner(null);

    const attachmentsInput = buildCaseAttachmentsPayload();

    const validation = validateMedicalRequestInput(
      {
        caseType,
        applicantName,
        nationalId,
        phone,
        email,
        reasonId,
        deliveryMethod,
        postalAddress,
        postalCode,
        isProxy,
        proxyName,
        proxyNationalId,
        proxyRelationship,
        attachments: attachmentsInput,
      },
      language
    );

    if (!validation.valid) {
      setErrors(validation.errors);
      setSubmitBanner({
        type: 'error',
        message: isEn
          ? `Please complete all required fields (${Object.keys(validation.errors).length} issue(s) found)`
          : `กรุณาตรวจสอบข้อมูลให้ครบถ้วนและถูกต้อง (พบข้อผิดพลาด ${Object.keys(validation.errors).length} รายการ)`,
      });
      return;
    }

    setErrors({});
    const payload = {
      caseType,
      applicantName: applicantName.trim(),
      nationalId: normId,
      phone: phone.replace(/\D/g, ''),
      email: email.trim(),
      lineUserId: lineUserId.trim(),
      reasonId,
      deliveryMethod,
      postalAddress: deliveryMethod === 'mail' ? postalAddress.trim() : undefined,
      postalCode: deliveryMethod === 'mail' ? postalCode.trim() : undefined,
      isProxy,
      proxyName: isProxy ? proxyName.trim() : undefined,
      proxyNationalId: isProxy ? normalizeNationalId(proxyNationalId) : undefined,
      proxyRelationship: isProxy ? proxyRelationship.trim() : undefined,
      attachments: attachmentsInput,
    };

    if (!isOnline) {
      enqueueOfflineItem({
        type: 'request',
        endpoint: '/api/requests',
        payload,
        label: isEn
          ? `Request by ${payload.applicantName}`
          : `คำขอของ ${payload.applicantName} (${feePreview.reasonLabel})`,
      });
      onOfflineQueueChange();
      setSubmitBanner({
        type: 'offline',
        message: isEn
          ? 'You are currently offline. Your request and PDF files are safely queued locally and will sync automatically when online.'
          : 'ขณะนี้คุณอยู่ในโหมดออฟไลน์ ระบบได้บันทึกคำขอและไฟล์แนบทั้งหมดไว้ในเครื่องอย่างปลอดภัยแล้ว และจะซิงค์ส่งไปยังเซิร์ฟเวอร์และ Google Sheets อัตโนมัติทันทีเมื่อกลับมาออนไลน์',
      });
      return;
    }

    setSubmitting(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/requests', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        request?: MedicalRecordRequest;
        error?: string;
        errors?: Record<string, string>;
      };

      if (!res.ok) {
        if (data.errors) setErrors(data.errors);
        setSubmitBanner({
          type: 'error',
          message:
            data.error ||
            (isEn
              ? 'Unable to submit request. Please review the highlighted fields.'
              : 'ไม่สามารถส่งคำร้องได้ กรุณาตรวจสอบข้อมูลอีกครั้ง'),
        });
        return;
      }

      if (data.request) {
        setSubmitBanner({
          type: 'success',
          message: isEn
            ? `Medical record request submitted! Reference code: ${data.request.requestCode}`
            : `ยื่นคำร้องขอประวัติการรักษาสำเร็จ เลขที่คำขอของคุณคือ ${data.request.requestCode}`,
          requestCode: data.request.requestCode,
        });
      }
    } catch {
      enqueueOfflineItem({
        type: 'request',
        endpoint: '/api/requests',
        payload,
        label: isEn
          ? `Request by ${payload.applicantName}`
          : `คำขอของ ${payload.applicantName} (${feePreview.reasonLabel})`,
      });
      onOfflineQueueChange();
      setSubmitBanner({
        type: 'offline',
        message: isEn
          ? 'Network unavailable. Your request has been saved to the offline queue and will sync automatically.'
          : 'ไม่สามารถเชื่อมต่อเครือข่ายชั่วคราว ระบบได้สำรองคำร้องไว้ในคิวออฟไลน์แล้ว ข้อมูลจะไม่สูญหายและจะซิงค์ทันทีที่เชื่อมต่อได้',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t.pageTitle}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.pageSubtitle}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 text-sm dark:border-emerald-800 dark:bg-emerald-950/40">
          <p className="text-xs text-[#006837] dark:text-emerald-300">{t.summaryTitle}</p>
          <p className="font-mono font-bold tabular-nums text-emerald-950 dark:text-emerald-100">
            {feePreview.feeBaht} {isEn ? 'THB' : 'บาท'} · {feePreview.businessDays}{' '}
            {isEn ? 'business days' : 'วันทำการ'} ({isEn ? 'Est.' : 'ประมาณ'}{' '}
            {feePreview.estimatedReadyDate})
          </p>
        </div>
      </div>

      {/* Visual 5-Step Progress Indicator Bar */}
      <nav aria-label={isEn ? 'Request submission steps' : 'ลำดับขั้นตอนการยื่นคำร้อง'}>
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {t.stepHeaders.map((stepLabel) => (
            <li
              key={stepLabel}
              className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-slate-800 dark:bg-slate-900 dark:text-emerald-300"
            >
              {stepLabel}
            </li>
          ))}
        </ol>
      </nav>

      {submitBanner && (
        <div
          role={submitBanner.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border p-4 ${
            submitBanner.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100'
              : submitBanner.type === 'offline'
              ? 'border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100'
              : 'border-red-300 bg-red-50 text-red-950 dark:border-red-700 dark:bg-red-950/40 dark:text-red-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              {submitBanner.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-400" />
              ) : submitBanner.type === 'offline' ? (
                <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-amber-400" />
              ) : (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" />
              )}
              <div>
                <p className="text-sm font-semibold">{submitBanner.message}</p>
                {submitBanner.requestCode && (
                  <p className="mt-1 font-mono text-xs tabular-nums">
                    {isEn ? 'Reference:' : 'รหัสอ้างอิง:'} {submitBanner.requestCode}
                  </p>
                )}
              </div>
            </div>
            {submitBanner.requestCode && (
              <button
                type="button"
                onClick={() => onSubmittedSuccess(submitBanner.requestCode!)}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
              >
                {t.trackNowBtn}
              </button>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        {/* Step 1: Request Case Category Selector */}
        <section className="rounded-2xl border border-emerald-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.sec1Title}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.sec1Desc}</p>

          <div
            className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3"
            role="radiogroup"
            aria-label={t.sec1Title}
          >
            {REQUEST_CASE_TYPES.map((option) => {
              const selected = caseType === option.id;
              const docs = isEn ? option.requiredDocsEn : option.requiredDocsTh;
              return (
                <label
                  key={option.id}
                  className={`flex cursor-pointer flex-col justify-between rounded-xl border p-4 transition-colors ${
                    selected
                      ? 'border-[#006837] bg-emerald-50/70 ring-1 ring-[#006837]/30 dark:border-emerald-500 dark:bg-emerald-950/40'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div>
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="caseType"
                        value={option.id}
                        checked={selected}
                        onChange={() => handleSelectCaseType(option.id)}
                        className="mt-1 h-4 w-4 accent-[#006837]"
                      />
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {isEn ? option.labelEn : option.label}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                          {isEn ? option.descriptionEn : option.description}
                        </p>
                      </div>
                    </div>
                    <ul className="mt-3 space-y-1 border-t border-slate-200/80 pt-2.5 text-[11px] text-slate-700 dark:border-slate-700 dark:text-slate-300">
                      {docs.map((d) => (
                        <li key={d} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#006837] dark:text-emerald-400" />
                          <span>{d}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* Step 2: Applicant Identity */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.sec2Title}</h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="req-fullname" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {t.fullnameLabel} <span className="text-red-600">*</span>
              </label>
              <input
                id="req-fullname"
                type="text"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                placeholder={t.fullnamePlaceholder}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#006837] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.applicantName && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.applicantName}</p>
              )}
            </div>

            <div>
              <label htmlFor="req-national-id" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {t.nidLabel} <span className="text-red-600">*</span>
              </label>
              <input
                id="req-national-id"
                type="text"
                inputMode="numeric"
                maxLength={17}
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder={t.nidPlaceholder}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#006837] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <div className="mt-1 flex items-center justify-between text-xs">
                {errors.nationalId ? (
                  <span className="text-red-600 dark:text-red-400">{errors.nationalId}</span>
                ) : normId.length === 13 ? (
                  <span className={isIdCheckValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                    {isIdCheckValid ? t.nidValid : t.nidInvalid}
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    {t.nidCounter} ({normId.length}/13)
                  </span>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="req-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {t.phoneLabel} <span className="text-red-600">*</span>
              </label>
              <input
                id="req-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08XXXXXXXX"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-[#006837] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.phone}</p>}
            </div>

            <div>
              <label htmlFor="req-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {t.emailLabel} <span className="text-red-600">*</span>
              </label>
              <input
                id="req-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#006837] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.email && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.email}</p>}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="req-line-id" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {t.lineLabel}
              </label>
              <input
                id="req-line-id"
                type="text"
                value={lineUserId}
                onChange={(e) => setLineUserId(e.target.value)}
                placeholder={t.linePlaceholder}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#006837] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                {t.lineHintPrefix} ({lineOaId || '@pch_medrecords'})
              </p>
            </div>
          </div>
        </section>

        {/* Step 3: Topic-Specific PDF Attachments */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.sec3Title}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.sec3Desc}</p>
            </div>
            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-[#006837] dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
              {isEn ? selectedCaseOption.labelEn : selectedCaseOption.label}
            </span>
          </div>

          <div className="mt-4 space-y-4">
            <FileUploadField
              id="file-request-form"
              language={language}
              pdfOnly
              label={
                caseType === 'deceased'
                  ? isEn
                    ? '1. Medical Record Request Form (PDF)'
                    : '1. ใบคำร้องการขอประวัติการรักษา (ไฟล์ PDF)'
                  : isEn
                    ? '1. Medical Record Request Form (PDF)'
                    : '1. ใบคำร้องขอประวัติการรักษา (ไฟล์ PDF)'
              }
              hint={
                isEn
                  ? 'Download, fill in details, sign, and upload as a PDF file.'
                  : 'ดาวน์โหลดแบบฟอร์ม กรอกให้ครบถ้วนแล้วแนบเป็นไฟล์ PDF'
              }
              downloadUrl={DOWNLOAD_FORMS.requestFormUrl}
              downloadLabel={isEn ? 'Download Request Form (PDF)' : 'ดาวน์โหลดใบคำร้อง (PDF)'}
              value={requestFormFile}
              error={errors.requestFormFile}
              onChange={(file, errMsg) => {
                setRequestFormFile(file);
                setErrors((prev) => {
                  const next = { ...prev };
                  if (errMsg) next.requestFormFile = errMsg;
                  else delete next.requestFormFile;
                  return next;
                });
              }}
            />

            <FileUploadField
              id="file-consent-form"
              language={language}
              pdfOnly
              label={
                caseType === 'deceased'
                  ? isEn
                    ? '2. Consent Form for Deceased Patient Record Release (PDF)'
                    : '2. หนังสือยินยอมขอเปิดเผยประวัติผู้เสียชีวิต (ไฟล์ PDF)'
                  : caseType === 'minor_under_15'
                    ? isEn
                      ? '2. Consent Form for Minor Medical Record Release (PDF)'
                      : '2. หนังสือยินยอมขอเปิดเผยประวัติการรักษา (ไฟล์ PDF)'
                    : isEn
                      ? '2. Medical Record Release Consent Form (PDF)'
                      : '2. หนังสือยินยอมให้เปิดเผยประวัติการรักษา (ไฟล์ PDF)'
              }
              hint={
                isEn
                  ? 'Download and sign the consent form, then upload as PDF.'
                  : 'ดาวน์โหลดหนังสือยินยอม ลงนามให้เรียบร้อยแล้วแนบเป็นไฟล์ PDF'
              }
              downloadUrl={DOWNLOAD_FORMS.consentFormUrl}
              downloadLabel={isEn ? 'Download Consent Form (PDF)' : 'ดาวน์โหลดหนังสือยินยอม (PDF)'}
              value={consentFormFile}
              error={errors.consentFormFile}
              onChange={(file, errMsg) => {
                setConsentFormFile(file);
                setErrors((prev) => {
                  const next = { ...prev };
                  if (errMsg) next.consentFormFile = errMsg;
                  else delete next.consentFormFile;
                  return next;
                });
              }}
            />

            {caseType === 'self' && (
              <FileUploadField
                id="file-id-card-copy"
                language={language}
                label={
                  isEn
                    ? '3. Copy of Patient National ID Card'
                    : '3. สำเนาบัตรประชาชนของเจ้าของประวัติ'
                }
                hint={
                  isEn
                    ? 'Attach certified PDF or clear photo of the patient National ID card.'
                    : 'แนบไฟล์ PDF หรือภาพถ่ายสำเนาบัตรประชาชน พร้อมรับรองสำเนาถูกต้อง'
                }
                value={idCardCopyFile}
                error={errors.idCardCopyFile}
                onChange={(file, errMsg) => {
                  setIdCardCopyFile(file);
                  setErrors((prev) => {
                    const next = { ...prev };
                    if (errMsg) next.idCardCopyFile = errMsg;
                    else delete next.idCardCopyFile;
                    return next;
                  });
                }}
              />
            )}

            {caseType === 'minor_under_15' && (
              <>
                <FileUploadField
                  id="file-minor-identity-doc"
                  language={language}
                  pdfOnly
                  label={
                    isEn
                      ? '3. Birth Certificate, National ID, or House Registration (PDF)'
                      : '3. สูติบัตร บัตรประชาชน หรือทะเบียนบ้าน (ไฟล์ PDF)'
                  }
                  hint={
                    isEn
                      ? 'Upload a PDF copy of the child birth certificate, ID card, or house registration.'
                      : 'แนบเอกสารแสดงตัวตนของเด็กอายุต่ำกว่า 15 ปี เป็นไฟล์ PDF'
                  }
                  value={minorIdentityDocFile}
                  error={errors.minorIdentityDocFile}
                  onChange={(file, errMsg) => {
                    setMinorIdentityDocFile(file);
                    setErrors((prev) => {
                      const next = { ...prev };
                      if (errMsg) next.minorIdentityDocFile = errMsg;
                      else delete next.minorIdentityDocFile;
                      return next;
                    });
                  }}
                />
                <FileUploadField
                  id="file-parent-id-card"
                  language={language}
                  pdfOnly
                  label={
                    isEn
                      ? '4. Copy of Father / Mother National ID Card (PDF)'
                      : '4. สำเนาบัตรประชาชนของบิดา/มารดา (ไฟล์ PDF)'
                  }
                  hint={
                    isEn
                      ? 'Upload a certified PDF copy of the parent or legal guardian National ID card.'
                      : 'แนบสำเนาบัตรประชาชนของบิดาหรือมารดาผู้ยื่นคำขอ เป็นไฟล์ PDF'
                  }
                  value={parentIdCardFile}
                  error={errors.parentIdCardFile}
                  onChange={(file, errMsg) => {
                    setParentIdCardFile(file);
                    setErrors((prev) => {
                      const next = { ...prev };
                      if (errMsg) next.parentIdCardFile = errMsg;
                      else delete next.parentIdCardFile;
                      return next;
                    });
                  }}
                />
              </>
            )}

            {caseType === 'deceased' && (
              <>
                <FileUploadField
                  id="file-death-certificate"
                  language={language}
                  pdfOnly
                  label={
                    isEn
                      ? '3. Copy of Death Certificate (PDF)'
                      : '3. สำเนาใบมรณะบัตร (ไฟล์ PDF)'
                  }
                  hint={
                    isEn
                      ? 'Upload a certified PDF copy of the official death certificate.'
                      : 'แนบสำเนาใบมรณะบัตรของผู้ป่วยที่เสียชีวิต เป็นไฟล์ PDF'
                  }
                  value={deathCertificateFile}
                  error={errors.deathCertificateFile}
                  onChange={(file, errMsg) => {
                    setDeathCertificateFile(file);
                    setErrors((prev) => {
                      const next = { ...prev };
                      if (errMsg) next.deathCertificateFile = errMsg;
                      else delete next.deathCertificateFile;
                      return next;
                    });
                  }}
                />
                <FileUploadField
                  id="file-deceased-id-card"
                  language={language}
                  pdfOnly
                  label={
                    isEn
                      ? '4. Copy of Deceased Patient National ID Card (PDF)'
                      : '4. สำเนาบัตรประชาชนผู้เสียชีวิต (ไฟล์ PDF)'
                  }
                  hint={
                    isEn
                      ? 'Upload a PDF copy of the deceased patient National ID card.'
                      : 'แนบสำเนาบัตรประชาชนของผู้เสียชีวิต เป็นไฟล์ PDF'
                  }
                  value={deceasedIdCardFile}
                  error={errors.deceasedIdCardFile}
                  onChange={(file, errMsg) => {
                    setDeceasedIdCardFile(file);
                    setErrors((prev) => {
                      const next = { ...prev };
                      if (errMsg) next.deceasedIdCardFile = errMsg;
                      else delete next.deceasedIdCardFile;
                      return next;
                    });
                  }}
                />
              </>
            )}
          </div>
        </section>

        {/* Step 4: Proxy Authorization (4 specific documents) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.sec4Title}</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.sec4Desc}</p>
            </div>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
              <input
                type="checkbox"
                checked={isProxy}
                onChange={(e) => setIsProxy(e.target.checked)}
                className="h-4 w-4 accent-[#006837]"
              />
              <span>{t.proxyToggleLabel}</span>
            </label>
          </div>

          {isProxy && (
            <div className="mt-5 space-y-5 border-t border-slate-200 pt-5 dark:border-slate-800">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label htmlFor="proxy-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t.proxyNameLabel} <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="proxy-name"
                    type="text"
                    value={proxyName}
                    onChange={(e) => setProxyName(e.target.value)}
                    placeholder={isEn ? 'Proxy Full Name' : 'ชื่อ-นามสกุลผู้รับมอบอำนาจ'}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.proxyName && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.proxyName}</p>}
                </div>

                <div>
                  <label htmlFor="proxy-id" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t.proxyNidLabel} <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="proxy-id"
                    type="text"
                    inputMode="numeric"
                    maxLength={17}
                    value={proxyNationalId}
                    onChange={(e) => setProxyNationalId(e.target.value)}
                    placeholder={isEn ? '13-digit ID' : 'เลขบัตร 13 หลัก'}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.proxyNationalId && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.proxyNationalId}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="proxy-rel" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t.proxyRelLabel} <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="proxy-rel"
                    type="text"
                    value={proxyRelationship}
                    onChange={(e) => setProxyRelationship(e.target.value)}
                    placeholder={isEn ? 'e.g., Child / Spouse / Parent' : 'เช่น บุตร / คู่สมรส / บิดามารดา'}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.proxyRelationship && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.proxyRelationship}</p>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{t.proxyDocsTitle}</p>

                <FileUploadField
                  id="file-proxy-id-card"
                  language={language}
                  label={
                    isEn
                      ? '1. Proxy Representative National ID Card Copy'
                      : '1. เอกสารประกอบ ฟอร์มสำเนาบัตรประชาชนผู้มารับแทน'
                  }
                  value={proxyIdCardFile}
                  error={errors.proxyIdCardFile}
                  onChange={(file, errMsg) => {
                    setProxyIdCardFile(file);
                    setErrors((p) => {
                      const n = { ...p };
                      if (errMsg) n.proxyIdCardFile = errMsg;
                      else delete n.proxyIdCardFile;
                      return n;
                    });
                  }}
                />

                <FileUploadField
                  id="file-proxy-consent-auth"
                  language={language}
                  label={
                    isEn
                      ? '2. Consent & Power of Attorney Letter'
                      : '2. หนังสือยินยอมและหนังสือมอบอำนาจ'
                  }
                  value={proxyConsentAuthFile}
                  error={errors.proxyConsentAuthFile}
                  onChange={(file, errMsg) => {
                    setProxyConsentAuthFile(file);
                    setErrors((p) => {
                      const n = { ...p };
                      if (errMsg) n.proxyConsentAuthFile = errMsg;
                      else delete n.proxyConsentAuthFile;
                      return n;
                    });
                  }}
                />

                <FileUploadField
                  id="file-proxy-copy-form"
                  language={language}
                  label={
                    isEn
                      ? '3. Medical Record Copy Request Form'
                      : '3. แบบฟอร์มขอสำเนาเวชระเบียน'
                  }
                  value={medicalRecordCopyFormFile}
                  error={errors.medicalRecordCopyFormFile}
                  onChange={(file, errMsg) => {
                    setMedicalRecordCopyFormFile(file);
                    setErrors((p) => {
                      const n = { ...p };
                      if (errMsg) n.medicalRecordCopyFormFile = errMsg;
                      else delete n.medicalRecordCopyFormFile;
                      return n;
                    });
                  }}
                />

                <FileUploadField
                  id="file-proxy-requester-id"
                  language={language}
                  label={
                    isEn
                      ? '4. Requester National ID Card Copy'
                      : '4. สำเนาบัตรประชาชน ของผู้ยื่นขอ'
                  }
                  value={requesterIdCardFile}
                  error={errors.requesterIdCardFile}
                  onChange={(file, errMsg) => {
                    setRequesterIdCardFile(file);
                    setErrors((p) => {
                      const n = { ...p };
                      if (errMsg) n.requesterIdCardFile = errMsg;
                      else delete n.requesterIdCardFile;
                      return n;
                    });
                  }}
                />
              </div>
            </div>
          )}
        </section>

        {/* Step 5: Reason for Request & Delivery Channel */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t.sec5ReasonTitle} <span className="text-red-600">*</span>
            </h2>
            <div className="mt-4 space-y-2.5" role="radiogroup" aria-label={t.sec5ReasonTitle}>
              {REQUEST_REASONS.map((option) => {
                const selected = reasonId === option.id;
                return (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      selected
                        ? 'border-[#006837] bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="radio"
                        name="reasonId"
                        value={option.id}
                        checked={selected}
                        onChange={() => setReasonId(option.id)}
                        className="mt-1 h-4 w-4 accent-[#006837]"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {isEn ? option.labelEn : option.label}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {isEn ? option.descriptionEn : option.description}
                        </p>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums whitespace-nowrap shrink-0">
                      <p className="font-bold text-[#006837] dark:text-emerald-300">
                        {option.feeBaht} {isEn ? 'THB' : 'บาท'}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {option.businessDays} {isEn ? 'days' : 'วันทำการ'}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
            {errors.reasonId && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{errors.reasonId}</p>}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {t.sec5DeliveryTitle} <span className="text-red-600">*</span>
            </h2>
            <div className="mt-4 space-y-3" role="radiogroup" aria-label={t.sec5DeliveryTitle}>
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  deliveryMethod === 'self'
                    ? 'border-[#006837] bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryMethod"
                  value="self"
                  checked={deliveryMethod === 'self'}
                  onChange={() => setDeliveryMethod('self')}
                  className="mt-1 h-4 w-4 accent-[#006837]"
                />
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <MapPin className="h-4 w-4 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
                    <span>{t.selfPickupTitle}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.selfPickupDesc}</p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  deliveryMethod === 'mail'
                    ? 'border-[#006837] bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryMethod"
                  value="mail"
                  checked={deliveryMethod === 'mail'}
                  onChange={() => setDeliveryMethod('mail')}
                  className="mt-1 h-4 w-4 accent-[#006837]"
                />
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <Mail className="h-4 w-4 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
                    <span>{t.mailTitle}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t.mailDesc}</p>
                </div>
              </label>
            </div>

            {deliveryMethod === 'mail' && (
              <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div>
                  <label htmlFor="postal-address" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t.postalAddrLabel} <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="postal-address"
                    rows={3}
                    value={postalAddress}
                    onChange={(e) => setPostalAddress(e.target.value)}
                    placeholder={t.postalAddrPlaceholder}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.postalAddress && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.postalAddress}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="postal-code" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    {t.postalCodeLabel} <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="postal-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="66000"
                    className="mt-1.5 w-40 rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.postalCode && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.postalCode}</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Submit Footer */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-sm text-slate-600 dark:text-slate-300">
            <p className="font-semibold text-slate-900 dark:text-white">{t.submitCheckTitle}</p>
            <p className="text-xs">
              {isEn ? 'Fee' : 'ค่าธรรมเนียม'}{' '}
              <span className="font-mono font-bold tabular-nums">{feePreview.feeBaht}</span>{' '}
              {isEn ? 'THB' : 'บาท'} · {isEn ? 'Turnaround' : 'ระยะเวลา'}{' '}
              <span className="font-mono font-bold tabular-nums">{feePreview.businessDays}</span>{' '}
              {isEn ? 'business days' : 'วันทำการ'} · {t.submitCheckSub}
            </p>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-[#006837] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? t.submittingBtn : t.submitBtn}</span>
          </button>
        </div>
      </form>
    </div>
  );
};

