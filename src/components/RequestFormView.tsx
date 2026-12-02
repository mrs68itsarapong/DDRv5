import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileUp,
  Mail,
  MapPin,
  ShieldAlert,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import {
  calculateRequestFeeAndEta,
  DOWNLOAD_FORMS,
  normalizeNationalId,
  REQUEST_REASONS,
  validateMedicalRequestInput,
  validateThaiNationalId,
} from '../shared/medicalRules';
import type {
  DeliveryMethod,
  MedicalRecordRequest,
  MemberProfile,
  RequestReasonId,
  UploadedAttachment,
} from '../shared/types';
import { enqueueOfflineItem } from '../utils/offlineQueue';

interface RequestFormViewProps {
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

function readFileAsAttachment(file: File): Promise<UploadedAttachment> {
  return new Promise((resolve, reject) => {
    if (!ALLOWED_TYPES.includes(file.type)) {
      reject(new Error('รองรับเฉพาะไฟล์ PDF, JPG, PNG หรือ WEBP เท่านั้น'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      reject(new Error('ขนาดไฟล์ต้องไม่เกิน 5 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        name: file.name,
        size: file.size,
        mimeType: file.type,
        dataUrl: String(reader.result || ''),
      });
    };
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ที่เลือกได้'));
    reader.readAsDataURL(file);
  });
}

interface FileFieldProps {
  id: string;
  label: string;
  hint?: string;
  downloadUrl?: string;
  downloadLabel?: string;
  value: UploadedAttachment | null;
  error?: string;
  onChange: (file: UploadedAttachment | null, errorMsg?: string) => void;
}

const FileUploadField: React.FC<FileFieldProps> = ({
  id,
  label,
  hint,
  downloadUrl,
  downloadLabel,
  value,
  error,
  onChange,
}) => {
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const att = await readFileAsAttachment(file);
      onChange(att);
    } catch (err) {
      onChange(null, err instanceof Error ? err.message : 'ไฟล์ไม่ถูกต้อง');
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
          <label htmlFor={id} className="block text-sm font-semibold text-slate-900 dark:text-white">
            {label} <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          {hint && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
        </div>
        {downloadUrl && (
          <a
            href={downloadUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-teal-700/30 bg-white px-3 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-50 dark:border-teal-600/40 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-950/60 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{downloadLabel || 'ดาวน์โหลดแบบฟอร์ม'}</span>
          </a>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label
          htmlFor={id}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FileUp className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
          <span>{value ? 'เปลี่ยนไฟล์แนบ' : 'เลือกไฟล์ (PDF / ภาพ)'}</span>
        </label>
        <input
          id={id}
          type="file"
          accept=".pdf,image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="sr-only"
        />
        {value ? (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="max-w-[240px] truncate font-medium">{value.name}</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ({Math.round(value.size / 1024)} KB)
            </span>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="text-red-600 hover:underline dark:text-red-400"
            >
              ลบ
            </button>
          </div>
        ) : (
          <span className="text-xs text-slate-500 dark:text-slate-400">ยังไม่ได้แนบไฟล์</span>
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
  currentMember,
  authToken,
  initialReasonId,
  isOnline,
  lineOaId,
  onOfflineQueueChange,
  onSubmittedSuccess,
}) => {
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

  const [requestFormFile, setRequestFormFile] = useState<UploadedAttachment | null>(null);
  const [consentFormFile, setConsentFormFile] = useState<UploadedAttachment | null>(null);
  const [idCardCopyFile, setIdCardCopyFile] = useState<UploadedAttachment | null>(null);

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

  const feePreview = calculateRequestFeeAndEta(reasonId);
  const normId = normalizeNationalId(nationalId);
  const isIdCheckValid = normId.length === 13 && validateThaiNationalId(normId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitBanner(null);

    const validation = validateMedicalRequestInput({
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
      attachments: {
        requestFormFile,
        consentFormFile,
        idCardCopyFile,
        proxyIdCardFile,
        proxyConsentAuthFile,
        medicalRecordCopyFormFile,
        requesterIdCardFile,
      },
    });

    if (!validation.valid) {
      setErrors(validation.errors);
      setSubmitBanner({
        type: 'error',
        message: `กรุณาตรวจสอบข้อมูลให้ครบถ้วนและถูกต้อง (พบข้อผิดพลาด ${Object.keys(validation.errors).length} รายการ)`,
      });
      return;
    }

    setErrors({});
    const payload = {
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
      attachments: {
        requestFormFile,
        consentFormFile,
        idCardCopyFile,
        proxyIdCardFile: isProxy ? proxyIdCardFile : undefined,
        proxyConsentAuthFile: isProxy ? proxyConsentAuthFile : undefined,
        medicalRecordCopyFormFile: isProxy ? medicalRecordCopyFormFile : undefined,
        requesterIdCardFile: isProxy ? requesterIdCardFile : undefined,
      },
    };

    if (!isOnline) {
      enqueueOfflineItem({
        type: 'request',
        endpoint: '/api/requests',
        payload,
        label: `คำขอของ ${payload.applicantName} (${feePreview.reasonLabel})`,
      });
      onOfflineQueueChange();
      setSubmitBanner({
        type: 'offline',
        message:
          'ขณะนี้คุณอยู่ในโหมดออฟไลน์ ระบบได้บันทึกคำขอและไฟล์แนบทั้งหมดไว้ในเครื่องอย่างปลอดภัยแล้ว และจะซิงค์ส่งไปยังเซิร์ฟเวอร์และ Google Sheets อัตโนมัติทันทีเมื่อกลับมาออนไลน์',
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
          message: data.error || 'ไม่สามารถส่งคำร้องได้ กรุณาตรวจสอบข้อมูลอีกครั้ง',
        });
        return;
      }

      if (data.request) {
        setSubmitBanner({
          type: 'success',
          message: `ยื่นคำร้องขอประวัติการรักษาสำเร็จ เลขที่คำขอของคุณคือ ${data.request.requestCode}`,
          requestCode: data.request.requestCode,
        });
      }
    } catch {
      enqueueOfflineItem({
        type: 'request',
        endpoint: '/api/requests',
        payload,
        label: `คำขอของ ${payload.applicantName} (${feePreview.reasonLabel})`,
      });
      onOfflineQueueChange();
      setSubmitBanner({
        type: 'offline',
        message:
          'ไม่สามารถเชื่อมต่อเครือข่ายชั่วคราว ระบบได้สำรองคำร้องไว้ในคิวออฟไลน์แล้ว ข้อมูลจะไม่สูญหายและจะซิงค์ทันทีที่เชื่อมต่อได้',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            แบบฟอร์มยื่นคำร้องขอประวัติการรักษาออนไลน์
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            กรอกข้อมูลเลขบัตรประชาชน 13 หลัก แนบเอกสารประกอบ เลือกเหตุผลและช่องทางการรับเอกสาร
          </p>
        </div>
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-sm dark:border-teal-800 dark:bg-teal-950/40">
          <p className="text-xs text-teal-800 dark:text-teal-300">สรุปค่าธรรมเนียมและระยะเวลา</p>
          <p className="font-mono font-bold tabular-nums text-teal-900 dark:text-teal-100">
            {feePreview.feeBaht} บาท · {feePreview.businessDays} วันทำการ (ประมาณ {feePreview.estimatedReadyDate})
          </p>
        </div>
      </div>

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
                    รหัสอ้างอิง: {submitBanner.requestCode}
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
                ติดตามสถานะคำขอนี้ทันที
              </button>
            )}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-8">
        {/* Section 1: Applicant Identity */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            01. ข้อมูลผู้ยื่นคำร้องและเลขบัตรประชาชน
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="req-fullname" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                ชื่อ-นามสกุล ผู้ป่วย / ผู้ยื่นคำขอ <span className="text-red-600">*</span>
              </label>
              <input
                id="req-fullname"
                type="text"
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
                placeholder="เช่น นายสมชาย ใจดี"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.applicantName && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.applicantName}</p>
              )}
            </div>

            <div>
              <label htmlFor="req-national-id" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                เลขบัตรประชาชน (13 หลัก) <span className="text-red-600">*</span>
              </label>
              <input
                id="req-national-id"
                type="text"
                inputMode="numeric"
                maxLength={17}
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                placeholder="กรอกตัวเลข 13 หลัก"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <div className="mt-1 flex items-center justify-between text-xs">
                {errors.nationalId ? (
                  <span className="text-red-600 dark:text-red-400">{errors.nationalId}</span>
                ) : normId.length === 13 ? (
                  <span className={isIdCheckValid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}>
                    {isIdCheckValid ? 'เลขบัตรประชาชนถูกต้องตามหลักการคำนวณ' : 'เลขหลักตรวจสอบไม่ถูกต้อง กรุณาตรวจสอบ'}
                  </span>
                ) : (
                  <span className="text-slate-500 dark:text-slate-400">
                    กรอกครบ 13 หลัก ({normId.length}/13)
                  </span>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="req-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                เบอร์โทรศัพท์ติดต่อ <span className="text-red-600">*</span>
              </label>
              <input
                id="req-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08XXXXXXXX"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.phone && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.phone}</p>}
            </div>

            <div>
              <label htmlFor="req-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                อีเมล <span className="text-red-600">*</span>
              </label>
              <input
                id="req-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.email && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.email}</p>}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="req-line-id" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                LINE User ID / LINE ID (สำหรับรับข้อความแจ้งเตือนตอบกลับจากเจ้าหน้าที่ รพ.พิจิตร)
              </label>
              <input
                id="req-line-id"
                type="text"
                value={lineUserId}
                onChange={(e) => setLineUserId(e.target.value)}
                placeholder="ระบุ LINE ID หรือ LINE User ID (หากเข้าสู่ระบบสมาชิกจะดึงให้อัตโนมัติ)"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#006837] focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-300">
                กรุณาแอด LINE รพ.พิจิตร ({lineOaId || '@pch_medrecords'}) เพื่อรับข้อความแจ้งเตือนเมื่อเจ้าหน้าที่อัปเดตสถานะคำขอ
              </p>
            </div>
          </div>
        </section>

        {/* Section 2: Standard Attachments with Download Links */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            02. เอกสารหลักประกอบการขอประวัติการรักษา
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            สามารถกดดาวน์โหลดแบบฟอร์ม PDF ทางการเพื่อกรอกและลงนาม แล้วแนบไฟล์กลับเข้ามาได้ทันที
          </p>

          <div className="mt-4 space-y-4">
            <FileUploadField
              id="file-request-form"
              label="ใบคำร้องขอประวัติการรักษา"
              hint="ดาวน์โหลดแบบฟอร์ม กรอกให้ครบถ้วนแล้วแนบไฟล์ PDF หรือภาพถ่ายที่ชัดเจน"
              downloadUrl={DOWNLOAD_FORMS.requestFormUrl}
              downloadLabel="ดาวน์โหลดใบคำร้องขอประวัติการรักษา (PDF)"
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
              label="หนังสือยินยอมให้เปิดเผยประวัติการรักษา"
              hint="ดาวน์โหลดหนังสือยินยอมให้เจ้าของประวัติลงลายมือชื่อก่อนแนบไฟล์"
              downloadUrl={DOWNLOAD_FORMS.consentFormUrl}
              downloadLabel="ดาวน์โหลดหนังสือยินยอมให้เปิดเผยประวัติฯ (PDF)"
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

            <FileUploadField
              id="file-id-card-copy"
              label="สำเนาบัตรประชาชน"
              hint="แนบภาพถ่ายหรือ PDF สำเนาบัตรประชาชนของเจ้าของประวัติ พร้อมรับรองสำเนาถูกต้อง"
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
          </div>
        </section>

        {/* Section 3: Proxy Authorization (4 specific documents) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                03. การมอบอำนาจให้ผู้มารับแทน
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                หากเจ้าของประวัติไม่สามารถมารับด้วยตนเองได้ กรุณาเปิดใช้ช่องมอบอำนาจและแนบเอกสาร 4 รายการ
              </p>
            </div>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
              <input
                type="checkbox"
                checked={isProxy}
                onChange={(e) => setIsProxy(e.target.checked)}
                className="h-4 w-4 accent-teal-700"
              />
              <span>มอบอำนาจให้ผู้มารับแทน</span>
            </label>
          </div>

          {isProxy && (
            <div className="mt-5 space-y-5 border-t border-slate-200 pt-5 dark:border-slate-800">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label htmlFor="proxy-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    ชื่อ-นามสกุล ผู้มารับแทน <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="proxy-name"
                    type="text"
                    value={proxyName}
                    onChange={(e) => setProxyName(e.target.value)}
                    placeholder="ชื่อ-นามสกุลผู้รับมอบอำนาจ"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.proxyName && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.proxyName}</p>}
                </div>

                <div>
                  <label htmlFor="proxy-id" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    เลขบัตรประชาชนผู้มารับแทน (13 หลัก) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="proxy-id"
                    type="text"
                    inputMode="numeric"
                    maxLength={17}
                    value={proxyNationalId}
                    onChange={(e) => setProxyNationalId(e.target.value)}
                    placeholder="เลขบัตร 13 หลัก"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.proxyNationalId && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.proxyNationalId}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="proxy-rel" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    ความสัมพันธ์กับผู้ป่วย <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="proxy-rel"
                    type="text"
                    value={proxyRelationship}
                    onChange={(e) => setProxyRelationship(e.target.value)}
                    placeholder="เช่น บุตร / คู่สมรส / บิดามารดา"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.proxyRelationship && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.proxyRelationship}</p>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  เอกสารประกอบการมอบอำนาจทั้ง 4 รายการ (จำเป็น)
                </p>

                <FileUploadField
                  id="file-proxy-id-card"
                  label="1. เอกสารประกอบ ฟอร์มสำเนาบัตรประชาชนผู้มารับแทน"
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
                  label="2. หนังสือยินยอมและหนังสือมอบอำนาจ"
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
                  label="3. แบบฟอร์มขอสำเนาเวชระเบียน"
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
                  label="4. สำเนาบัตรประชาชน ของผู้ยื่นขอ"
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

        {/* Section 4: Reason for Request & Delivery Channel */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              04. เหตุผลการขอประวัติการรักษา <span className="text-red-600">*</span>
            </h2>
            <div className="mt-4 space-y-2.5" role="radiogroup" aria-label="เหตุผลการขอประวัติการรักษา">
              {REQUEST_REASONS.map((option) => {
                const selected = reasonId === option.id;
                return (
                  <label
                    key={option.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      selected
                        ? 'border-teal-700 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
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
                        className="mt-1 h-4 w-4 accent-teal-700"
                      />
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {option.label}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{option.description}</p>
                      </div>
                    </div>
                    <div className="text-right font-mono text-xs tabular-nums whitespace-nowrap shrink-0">
                      <p className="font-bold text-teal-800 dark:text-teal-300">{option.feeBaht} บาท</p>
                      <p className="text-slate-500 dark:text-slate-400">{option.businessDays} วันทำการ</p>
                    </div>
                  </label>
                );
              })}
            </div>
            {errors.reasonId && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{errors.reasonId}</p>}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              05. ช่องทางการรับเอกสาร <span className="text-red-600">*</span>
            </h2>
            <div className="mt-4 space-y-3" role="radiogroup" aria-label="ช่องทางการรับเอกสาร">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  deliveryMethod === 'self'
                    ? 'border-teal-700 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryMethod"
                  value="self"
                  checked={deliveryMethod === 'self'}
                  onChange={() => setDeliveryMethod('self')}
                  className="mt-1 h-4 w-4 accent-teal-700"
                />
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <MapPin className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    <span>ติดต่อรับด้วยตัวเอง</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    รับเอกสารที่เคาน์เตอร์งานเวชระเบียนในวัน-เวลาราชการ (แสดงบัตรประชาชนตัวจริง)
                  </p>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                  deliveryMethod === 'mail'
                    ? 'border-teal-700 bg-teal-50/70 dark:border-teal-500 dark:bg-teal-950/40'
                    : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                }`}
              >
                <input
                  type="radio"
                  name="deliveryMethod"
                  value="mail"
                  checked={deliveryMethod === 'mail'}
                  onChange={() => setDeliveryMethod('mail')}
                  className="mt-1 h-4 w-4 accent-teal-700"
                />
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                    <Mail className="h-4 w-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                    <span>ส่งเอกสารทางไปรษณีย์</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    จัดส่ง EMS ลงทะเบียนตามที่อยู่ที่ระบุ พร้อมแจ้งเลขพัสดุผ่านระบบติดตามและ LINE
                  </p>
                </div>
              </label>
            </div>

            {deliveryMethod === 'mail' && (
              <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                <div>
                  <label htmlFor="postal-address" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    ที่อยู่สำหรับจัดส่งเอกสารทางไปรษณีย์ <span className="text-red-600">*</span>
                  </label>
                  <textarea
                    id="postal-address"
                    rows={3}
                    value={postalAddress}
                    onChange={(e) => setPostalAddress(e.target.value)}
                    placeholder="บ้านเลขที่ หมู่ ถนน ตำบล อำเภอ จังหวัด"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {errors.postalAddress && (
                    <p className="mt-1 text-xs text-red-600 dark:text-red-400">{errors.postalAddress}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="postal-code" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                    รหัสไปรษณีย์ (5 หลัก) <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="postal-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={5}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="เช่น 67000"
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
            <p className="font-semibold text-slate-900 dark:text-white">
              ตรวจสอบความถูกต้องก่อนส่งคำร้อง
            </p>
            <p className="text-xs">
              ค่าธรรมเนียม <span className="font-mono font-bold tabular-nums">{feePreview.feeBaht}</span> บาท ·
              ระยะเวลา <span className="font-mono font-bold tabular-nums">{feePreview.businessDays}</span> วันทำการ ·
              รองรับการบันทึกออฟไลน์เมื่อไม่มีอินเทอร์เน็ต
            </p>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg bg-teal-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            <UserCheck className="h-4 w-4" aria-hidden="true" />
            <span>{submitting ? 'กำลังส่งคำร้อง...' : 'ยืนยันส่งคำร้องขอประวัติการรักษา'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
