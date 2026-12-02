import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  LogOut,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import { REQUEST_STATUS_LABELS, validateThaiNationalId } from '../shared/medicalRules';
import type { MedicalRecordRequest, MemberProfile, SecurityAlert } from '../shared/types';
import { getDeviceSignature } from '../utils/deviceFingerprint';

interface MemberPortalViewProps {
  currentMember: MemberProfile | null;
  authToken: string | null;
  securityAlerts: SecurityAlert[];
  onAuthenticated: (token: string, member: MemberProfile, alerts: SecurityAlert[]) => void;
  onLogout: () => void;
  onTrackRequest: (requestCode: string) => void;
}

export const MemberPortalView: React.FC<MemberPortalViewProps> = ({
  currentMember,
  authToken,
  securityAlerts,
  onAuthenticated,
  onLogout,
  onTrackRequest,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login state
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // 2FA state
  const [challenge, setChallenge] = useState<{
    challengeId: string;
    isNewDevice: boolean;
    deviceAlertMessage?: string;
    otpPreview?: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');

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
      setErrorMsg('เลขบัตรประชาชน 13 หลักไม่ถูกต้องตามหลักการคำนวณ');
      return;
    }
    if (!regPdpa) {
      setErrorMsg('กรุณายอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA) ก่อนสมัครสมาชิก');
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
        setErrorMsg(data.error || 'ไม่สามารถสมัครสมาชิกได้');
        return;
      }
      onAuthenticated(data.token, data.user, data.alerts || []);
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ในขณะนี้');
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
        requires2FA?: boolean;
        challengeId?: string;
        isNewDevice?: boolean;
        deviceAlertMessage?: string;
        otpDeliveryPreview?: string;
        error?: string;
      };
      if (!res.ok || !data.challengeId) {
        setErrorMsg(data.error || 'เข้าสู่ระบบไม่สำเร็จ');
        return;
      }
      setChallenge({
        challengeId: data.challengeId,
        isNewDevice: Boolean(data.isNewDevice),
        deviceAlertMessage: data.deviceAlertMessage,
        otpPreview: data.otpDeliveryPreview,
      });
    } catch {
      setErrorMsg('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: challenge.challengeId,
          code: otpCode,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: MemberProfile;
        alerts?: SecurityAlert[];
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setErrorMsg(data.error || 'รหัส OTP ไม่ถูกต้อง');
        return;
      }
      setChallenge(null);
      setOtpCode('');
      onAuthenticated(data.token, data.user, data.alerts || []);
    } catch {
      setErrorMsg('ยืนยันตัวตนสองชั้นไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  if (currentMember) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              บัญชีสมาชิกและการรักษาความปลอดภัย PDCA
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              ยืนยันตัวตนผู้ใช้งานเรียบร้อย · ข้อมูลสมาชิกซิงค์กับฐานข้อมูลและ Google Sheets
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>ออกจากระบบ (Logout)</span>
          </button>
        </div>

        {/* New Device Security Alerts */}
        {securityAlerts.length > 0 && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 dark:border-amber-700 dark:bg-amber-950/30">
            <h2 className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>การแจ้งเตือนความปลอดภัยแบบเรียลไทม์ (PDCA & อุปกรณ์ใหม่)</span>
            </h2>
            <ul className="mt-2 space-y-1.5 text-xs text-amber-900 dark:text-amber-100">
              {securityAlerts.slice(0, 4).map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-2">
                  <span className="font-mono tabular-nums">{new Date(a.timestamp).toLocaleString('th-TH')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{a.message}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">ข้อมูลสมาชิก</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">ชื่อ-นามสกุล</dt>
                <dd className="font-semibold text-slate-900 dark:text-white">{currentMember.fullName}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">เลขบัตรประชาชน</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {currentMember.maskedNationalId}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">อีเมล</dt>
                <dd className="text-slate-900 dark:text-white">{currentMember.email}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">เบอร์โทรศัพท์</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-white">{currentMember.phone}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">ยืนยันตัวตนสองชั้น (2FA)</dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>เปิดใช้งาน</span>
                </dd>
              </div>
            </dl>

            <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <h3 className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>อุปกรณ์ที่ลงทะเบียนเข้าสู่ระบบแล้ว ({currentMember.knownDevices.length})</span>
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                {currentMember.knownDevices.map((d) => (
                  <li key={d.fingerprint} className="flex justify-between gap-2">
                    <span className="truncate">{d.label}</span>
                    <span className="font-mono tabular-nums shrink-0">
                      {new Date(d.lastSeenAt).toLocaleDateString('th-TH')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              คำขอประวัติการรักษาของฉัน
            </h2>
            {myRequests.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
                ยังไม่มีประวัติคำขอที่ผูกกับบัญชีนี้
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {myRequests.map((req) => (
                  <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-mono text-xs font-bold text-teal-800 dark:text-teal-300">
                        {req.requestCode}
                      </p>
                      <p className="font-medium text-slate-900 dark:text-white">{req.reasonLabel}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        สถานะ: {REQUEST_STATUS_LABELS[req.status]}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTrackRequest(req.requestCode)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      ดูสถานะเรียลไทม์
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          ระบบสมาชิกและการยืนยันตัวตน 2 ชั้น (PDPA & 2FA)
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          สมัครสมาชิกเพื่อบันทึกข้อมูลลง Google Sheets ติดตามประวัติคำขอ และรับแจ้งเตือนเมื่อเข้าสู่ระบบจากอุปกรณ์ใหม่
        </p>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setChallenge(null);
            setErrorMsg(null);
          }}
          className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors ${
            mode === 'login'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          เข้าสู่ระบบ (Login)
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setChallenge(null);
            setErrorMsg(null);
          }}
          className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors ${
            mode === 'register'
              ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          สมัครสมาชิกใหม่
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
          {errorMsg}
        </div>
      )}

      {challenge ? (
        <form
          onSubmit={handleVerify2FA}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex items-center gap-2 text-teal-800 dark:text-teal-300">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-lg font-bold">ยืนยันตัวตนสองชั้น (2FA OTP)</h2>
          </div>

          {challenge.isNewDevice && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
              <p className="font-bold">แจ้งเตือนความปลอดภัย: ตรวจพบการเข้าสู่ระบบจากอุปกรณ์ใหม่</p>
              <p className="mt-1">{challenge.deviceAlertMessage}</p>
            </div>
          )}

          {challenge.otpPreview && (
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
              รหัส OTP ยืนยันตัวตน 2 ชั้นของคุณ (ส่งผ่านช่องทางแจ้งเตือน):{' '}
              <span className="font-mono text-sm font-bold tabular-nums">{challenge.otpPreview}</span>
            </div>
          )}

          <div>
            <label htmlFor="member-otp" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              กรอกรหัสยืนยัน 6 หลัก
            </label>
            <input
              id="member-otp"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="000000"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-center font-mono text-lg tracking-widest tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
          >
            {loading ? 'กำลังตรวจสอบ...' : 'ยืนยันรหัส 2FA และเข้าสู่ระบบ'}
          </button>
        </form>
      ) : mode === 'login' ? (
        <form
          onSubmit={handleLogin}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <label htmlFor="login-id" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              อีเมล หรือ เลขบัตรประชาชน 13 หลัก
            </label>
            <input
              id="login-id"
              type="text"
              value={loginIdentifier}
              onChange={(e) => setLoginIdentifier(e.target.value)}
              placeholder="name@example.com หรือเลขบัตร 13 หลัก"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label htmlFor="login-pass" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              รหัสผ่าน
            </label>
            <input
              id="login-pass"
              type="password"
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="กรอกรหัสผ่าน"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
          >
            {loading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>
      ) : (
        <form
          onSubmit={handleRegister}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <label htmlFor="reg-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              ชื่อ-นามสกุล <span className="text-red-600">*</span>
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
                เลขบัตรประชาชน (13 หลัก) <span className="text-red-600">*</span>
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
                เบอร์โทรศัพท์ <span className="text-red-600">*</span>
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
                อีเมล <span className="text-red-600">*</span>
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
                LINE User ID (รับแจ้งเตือน)
              </label>
              <input
                id="reg-line"
                type="text"
                value={regLineId}
                onChange={(e) => setRegLineId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-pass" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              ตั้งรหัสผ่าน (อย่างน้อย 6 ตัวอักษร) <span className="text-red-600">*</span>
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
              className="mt-0.5 h-4 w-4 accent-teal-700"
            />
            <span>
              ข้าพเจ้ายินยอมให้จัดเก็บและประมวลผลข้อมูลส่วนบุคคลตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA)
              และบันทึกลงฐานข้อมูล Google Sheets ของหน่วยบริการเวชระเบียน
            </span>
          </label>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>{loading ? 'กำลังสมัครสมาชิก...' : 'สมัครสมาชิกและบันทึกข้อมูล'}</span>
          </button>
        </form>
      )}
    </div>
  );
};
