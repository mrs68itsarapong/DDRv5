import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import {
  getCaseTypeOption,
  getMemberStatusLabel,
  getRequestStatusLabel,
  validateThaiNationalId,
} from '../shared/medicalRules';
import type {
  AppLanguage,
  MedicalRecordRequest,
  MemberProfile,
  SecurityAlert,
} from '../shared/types';
import { getDeviceSignature } from '../utils/deviceFingerprint';
import { QrCodePanel } from './QrCodePanel';

interface MemberPortalViewProps {
  language: AppLanguage;
  currentMember: MemberProfile | null;
  authToken: string | null;
  securityAlerts: SecurityAlert[];
  lineOaId?: string;
  onAuthenticated: (token: string, member: MemberProfile, alerts: SecurityAlert[]) => void;
  onLogout: () => void;
  onTrackRequest: (requestCode: string) => void;
}

export const MemberPortalView: React.FC<MemberPortalViewProps> = ({
  language,
  currentMember,
  authToken,
  securityAlerts,
  lineOaId,
  onAuthenticated,
  onLogout,
  onTrackRequest,
}) => {
  const isEn = language === 'en';
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register state
  const [regName, setRegName] = useState('');
  const [regNationalId, setRegNationalId] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regLineId, setRegLineId] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPdpa, setRegPdpa] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [myRequests, setMyRequests] = useState<MedicalRecordRequest[]>([]);

  useEffect(() => {
    if (!currentMember || !authToken) return;
    fetch('/api/requests/my', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { requests?: MedicalRecordRequest[] } | null) => {
        if (d?.requests) setMyRequests(d.requests);
      })
      .catch(() => {});
  }, [currentMember, authToken]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!validateThaiNationalId(regNationalId)) {
      setErrorMsg(
        isEn
          ? '13-digit Thai National ID checksum is invalid'
          : 'เลขบัตรประชาชน 13 หลักไม่ถูกต้องตามหลักการคำนวณ'
      );
      return;
    }
    if (!regPdpa) {
      setErrorMsg(
        isEn
          ? 'Please accept the PDPA privacy policy before registering'
          : 'กรุณายอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนสมัครสมาชิก'
      );
      return;
    }

    setLoading(true);
    try {
      const dev = getDeviceSignature();
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: regName,
          nationalId: regNationalId,
          phone: regPhone,
          email: regEmail,
          lineUserId: regLineId,
          password: regPassword,
          pdpaAccepted: regPdpa,
          deviceFingerprint: dev.fingerprint,
          deviceLabel: dev.label,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: MemberProfile;
        alerts?: SecurityAlert[];
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setErrorMsg(data.error || (isEn ? 'Registration failed' : 'ไม่สามารถสมัครสมาชิกได้'));
        return;
      }
      onAuthenticated(data.token, data.user, data.alerts || []);
    } catch {
      setErrorMsg(
        isEn ? 'Unable to reach server at this time' : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ในขณะนี้'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const dev = getDeviceSignature();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: loginIdentifier,
          password: loginPassword,
          roleType: 'member',
          deviceFingerprint: dev.fingerprint,
          deviceLabel: dev.label,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: MemberProfile;
        alerts?: SecurityAlert[];
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setErrorMsg(
          data.error ||
            (isEn
              ? 'Invalid email/National ID or password'
              : 'อีเมล/เลขบัตรประชาชน หรือรหัสผ่านไม่ถูกต้อง')
        );
        return;
      }
      setLoginPassword('');
      onAuthenticated(data.token, data.user, data.alerts || []);
    } catch {
      setErrorMsg(isEn ? 'Unable to connect to server' : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setLoading(false);
    }
  };

  if (currentMember) {
    const memberStatus = currentMember.memberStatus || 'active';
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {isEn ? 'Phichit Hospital Member Account' : 'บัญชีสมาชิกโรงพยาบาลพิจิตร'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {isEn
                ? 'Syncs registration, login/logout activity, LINE status alerts, and PDPA file cleanup with Google Sheets.'
                : 'บันทึกข้อมูลลงทะเบียน การเข้า-ออกระบบ และแจ้งเตือนสถานะคำขอผ่าน LINE เชื่อมต่อ Google Sheets อัตโนมัติ'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Logout' : 'ออกจากระบบ (Logout)'}</span>
          </button>
        </div>

        {/* New Device Security Alerts */}
        {securityAlerts.length > 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-700 dark:bg-amber-950/30">
            <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isEn ? 'Sign-In Security Log' : 'บันทึกความปลอดภัยการเข้าสู่ระบบ'}</span>
            </h2>
            <ul className="mt-2 space-y-1.5 text-xs text-amber-900 dark:text-amber-100">
              {securityAlerts.slice(0, 4).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-mono tabular-nums">
                    {new Date(a.timestamp).toLocaleString(isEn ? 'en-US' : 'th-TH')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{a.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {isEn ? 'Member Profile' : 'ข้อมูลสมาชิก'}
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'Full Name' : 'ชื่อ-นามสกุล'}
                </dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{currentMember.fullName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'National ID' : 'เลขบัตรประชาชน'}
                </dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {currentMember.maskedNationalId}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'Email' : 'อีเมล'}
                </dt>
                <dd className="text-slate-900 dark:text-white">{currentMember.email}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'Phone' : 'เบอร์โทรศัพท์'}
                </dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-white">{currentMember.phone}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'LINE ID for Alerts' : 'LINE ID รับแจ้งเตือน'}
                </dt>
                <dd className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {currentMember.lineUserId || (isEn ? 'Not specified' : 'ยังไม่ได้ระบุ LINE ID')}
                  </span>
                </dd>
              </div>
              <div className="flex justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                <dt className="text-slate-500 dark:text-slate-400">
                  {isEn ? 'Account Status' : 'สถานะบัญชีสมาชิก'}
                </dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{getMemberStatusLabel(memberStatus, language)}</span>
                </dd>
              </div>
              {currentMember.statusNote && (
                <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                  {isEn ? 'Staff note:' : 'หมายเหตุเจ้าหน้าที่:'} {currentMember.statusNote}
                </div>
              )}
            </dl>

            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isEn
                    ? `Recent Devices (${currentMember.knownDevices.length})`
                    : `อุปกรณ์ที่เข้าสู่ระบบล่าสุด (${currentMember.knownDevices.length})`}
                </span>
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                {currentMember.knownDevices.map((d) => (
                  <li key={d.fingerprint} className="flex justify-between gap-2">
                    <span className="truncate">{d.label}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      {new Date(d.lastSeenAt).toLocaleDateString(isEn ? 'en-US' : 'th-TH')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEn ? 'My Medical Record Requests' : 'คำขอประวัติการรักษาของฉัน'}
              </h2>
              {myRequests.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'No requests linked to this member account yet.'
                    : 'ยังไม่มีประวัติคำขอที่ผูกกับบัญชีนี้'}
                </p>
              ) : (
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {myRequests.map((req) => {
                    const caseOpt = getCaseTypeOption(req.caseType);
                    return (
                      <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300">
                              {req.requestCode}
                            </p>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              · {isEn ? caseOpt.labelEn : caseOpt.label}
                            </span>
                          </div>
                          <p className="font-medium text-slate-900 dark:text-white">{req.reasonLabel}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {isEn ? 'Status:' : 'สถานะ:'} {getRequestStatusLabel(req.status, language)}
                          </p>
                          {req.attachmentsDeletedAt && (
                            <p className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                              <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>
                                {isEn
                                  ? 'Uploaded files auto-deleted (PDPA)'
                                  : 'ลบไฟล์ที่อัปโหลดอัตโนมัติแล้ว (PDPA)'}
                              </span>
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onTrackRequest(req.requestCode)}
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                        >
                          {isEn ? 'Track Live' : 'ดูสถานะเรียลไทม์'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <QrCodePanel lineOaId={lineOaId} compact language={language} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          {isEn
            ? 'Phichit Hospital Member Portal'
            : 'ระบบสมาชิกโรงพยาบาลพิจิตร (เข้า-ออกระบบได้ตลอดเวลา)'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {isEn
            ? 'Register or sign in to save requests to Google Sheets, track live updates, and receive LINE alerts.'
            : 'ลงทะเบียนหรือเข้าสู่ระบบเพื่อบันทึกข้อมูลลง Google Sheets ติดตามสถานะคำขอ และรับแจ้งเตือนตอบกลับทาง LINE'}
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setErrorMsg(null);
          }}
          className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors ${
            mode === 'login'
              ? 'bg-white text-[#006837] shadow-xs dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {isEn ? 'Sign In' : 'เข้าสู่ระบบ (Login)'}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setErrorMsg(null);
          }}
          className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors ${
            mode === 'register'
              ? 'bg-white text-[#006837] shadow-xs dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {isEn ? 'Create Account' : 'สมัครสมาชิกใหม่'}
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {mode === 'login' ? (
        <form
          onSubmit={handleLogin}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <label htmlFor="login-id" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              {isEn ? 'Email or 13-Digit National ID' : 'อีเมล หรือ เลขบัตรประชาชน 13 หลัก'}
            </label>
            <input
              id="login-id"
              type="text"
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              placeholder={isEn ? 'name@example.com or 13-digit ID' : 'name@example.com หรือเลขบัตร 13 หลัก'}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="login-pass" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              {isEn ? 'Password' : 'รหัสผ่าน'}
            </label>
            <input
              id="login-pass"
              type="password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder={isEn ? 'Enter password' : 'กรอกรหัสผ่าน'}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-lg bg-[#006837] py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
          >
            {loading
              ? isEn
                ? 'Signing in...'
                : 'กำลังตรวจสอบ...'
              : isEn
                ? 'Sign In Now'
                : 'เข้าสู่ระบบทันที'}
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleRegister}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              {isEn ? 'Full Name' : 'ชื่อ-นามสกุล'} <span className="text-red-600">*</span>
            </label>
            <input
              id="reg-name"
              type="text"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-nid" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'National ID (13 digits)' : 'เลขบัตรประชาชน (13 หลัก)'} <span className="text-red-600">*</span>
              </label>
              <input
                id="reg-nid"
                type="text"
                inputMode="numeric"
                maxLength={13}
                value={regNationalId}
                onChange={(e) => setRegNationalId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'Phone Number' : 'เบอร์โทรศัพท์'} <span className="text-red-600">*</span>
              </label>
              <input
                id="reg-phone"
                type="tel"
                value={regPhone}
                onChange={(e) => setRegPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'Email Address' : 'อีเมล'} <span className="text-red-600">*</span>
              </label>
              <input
                id="reg-email"
                type="email"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="reg-line" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'LINE User ID / LINE ID' : 'LINE User ID / LINE ID (สำหรับแจ้งเตือนตอบกลับ)'}
              </label>
              <input
                id="reg-line"
                type="text"
                value={regLineId}
                onChange={(e) => setRegLineId(e.target.value)}
                placeholder={isEn ? 'e.g., U1234... or LINE ID' : 'เช่น U1234... หรือ LINE ID'}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-pass" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              {isEn ? 'Password (min 6 characters)' : 'ตั้งรหัสผ่าน (อย่างน้อย 6 ตัวอักษร)'}{' '}
              <span className="text-red-600">*</span>
            </label>
            <input
              id="reg-pass"
              type="password"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300">
            <input
              type="checkbox"
              checked={regPdpa}
              onChange={(e) => setRegPdpa(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#006837]"
            />
            <span>
              {isEn
                ? 'I consent to the processing of my personal data under Thailand PDPA and storage in Phichit Hospital Google Sheets.'
                : 'ข้าพเจ้ายินยอมให้จัดเก็บและประมวลผลข้อมูลส่วนบุคคลตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA) และบันทึกลงฐานข้อมูล Google Sheets ของโรงพยาบาลพิจิตร'}
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#006837] py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>
              {loading
                ? isEn
                  ? 'Registering...'
                  : 'กำลังสมัครสมาชิก...'
                : isEn
                  ? 'Register & Save'
                  : 'สมัครสมาชิกและบันทึกข้อมูล'}
            </span>
          </button>
        </form>
      )}

      <QrCodePanel lineOaId={lineOaId} language={language} />
    </div>
  );
};

