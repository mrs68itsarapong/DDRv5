import React, { useState } from 'react';
import {
  ArrowRight,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  Smile,
  UserCheck,
} from 'lucide-react';
import {
  DOWNLOAD_FORMS,
  PHICHIT_HOSPITAL_INFO,
  REQUEST_REASONS,
} from '../shared/medicalRules';
import type { AppView } from './HeaderBar';
import { QrCodePanel } from './QrCodePanel';

interface HomeOverviewProps {
  onNavigate: (view: AppView) => void;
  lineOaId?: string;
}

export const HomeOverview: React.FC<HomeOverviewProps> = ({ onNavigate, lineOaId }) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="space-y-10">
      {/* 2-Column Phichit Hospital Hero */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs sm:p-8 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#006837] dark:text-emerald-300">
              <span>{PHICHIT_HOSPITAL_INFO.name}</span>
              <span aria-hidden="true">·</span>
              <span>{PHICHIT_HOSPITAL_INFO.subDepartment}</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance] leading-tight">
              บริการขอประวัติการรักษาออนไลน์ โรงพยาบาลพิจิตร
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              ยื่นคำร้องขอสำเนาเวชระเบียน ดาวน์โหลดแบบฟอร์มราชการ กรอกเลขบัตรประชาชน 13 หลัก
              ติดตามสถานะคำขอแบบเรียลไทม์ พร้อมรับการแจ้งเตือนตอบกลับทาง LINE ที่ลงทะเบียนไว้
              และบันทึกข้อมูลครบถ้วนลง Google Sheets
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ที่ตั้งบริการ: {PHICHIT_HOSPITAL_INFO.address} · {PHICHIT_HOSPITAL_INFO.serviceHours}
            </p>
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('request')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#006837] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 whitespace-nowrap shrink-0"
            >
              <span>ยื่นคำร้องขอประวัติการรักษา</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-700/30 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-900 transition-colors hover:bg-emerald-100 dark:border-emerald-700 dark:bg-slate-800 dark:text-emerald-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>ติดตามสถานะคำขอ</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('satisfaction')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 whitespace-nowrap shrink-0"
            >
              <Smile className="h-4 w-4" aria-hidden="true" />
              <span>ให้คะแนนความพึงพอใจ (1–5 Emoji)</span>
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_medical_records_1796199182106.jpg"
              alt="ศูนย์บริการเวชระเบียน โรงพยาบาลพิจิตร"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-64 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-64 w-full flex-col items-center justify-center bg-gradient-to-br from-[#006837] to-emerald-950 p-6 text-center text-white lg:h-full">
              <FileText className="h-12 w-12 text-amber-300" aria-hidden="true" />
              <p className="mt-3 text-base font-semibold">{PHICHIT_HOSPITAL_INFO.name}</p>
              <p className="mt-1 text-sm text-emerald-100">{PHICHIT_HOSPITAL_INFO.subDepartment}</p>
            </div>
          )}
        </div>
      </section>

      {/* Full-Width 4-Column KPI / Service Strip */}
      <section aria-label="จุดเด่นบริการ" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">ค่าธรรมเนียมมาตรฐาน</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#006837] dark:text-emerald-400">
            50 – 300 บาท
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            คำนวณอัตโนมัติตามเหตุผลการขอ
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">ระยะเวลาดำเนินการ</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            3 – 15 วันทำการ
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            แจ้งผลสถานะตอบกลับทาง LINE ทันที
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">บัญชีสมาชิกและสถานะ</p>
          <p className="mt-2 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <UserCheck className="h-5 w-5 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
            <span>เข้า-ออกระบบได้ตลอดเวลา</span>
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            เจ้าหน้าที่ตรวจสอบและอัปเดตสถานะสมาชิก
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">บันทึกลง Google Sheets</p>
          <p className="mt-2 flex items-center gap-2 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            <FileSpreadsheet className="h-5 w-5 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
            <span>ซิงค์ครบ 5 แท็บระบบ</span>
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            สมาชิก คำร้อง ความพึงพอใจ ล็อก และ LINE
          </p>
        </div>
      </section>

      {/* QR Code Panel for Web App & LINE OA */}
      <QrCodePanel lineOaId={lineOaId} />

      {/* Official PDF Forms & Fee Schedule */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            ดาวน์โหลดแบบฟอร์มราชการ (รพ.พิจิตร)
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            กรุณาดาวน์โหลดเอกสาร กรอกข้อมูลและลงลายมือชื่อให้ครบถ้วน จากนั้นแนบไฟล์ในหน้ายื่นคำร้อง
          </p>
          <div className="mt-5 space-y-3">
            <a
              href={DOWNLOAD_FORMS.requestFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 transition-colors hover:border-[#006837] hover:bg-emerald-50/60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40"
            >
              <div>
                <p className="font-semibold">1. ใบคำร้องขอประวัติการรักษา (PDF)</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  แบบฟอร์มหลักของกลุ่มงานเวชระเบียน รพ.พิจิตร
                </p>
              </div>
              <Download className="h-4 w-4 shrink-0 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
            </a>

            <a
              href={DOWNLOAD_FORMS.consentFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 transition-colors hover:border-[#006837] hover:bg-emerald-50/60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40"
            >
              <div>
                <p className="font-semibold">2. หนังสือยินยอมให้เปิดเผยประวัติการรักษา (PDF)</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  เอกสารแสดงความยินยอมของเจ้าของประวัติ
                </p>
              </div>
              <Download className="h-4 w-4 shrink-0 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              อัตราค่าธรรมเนียมและระยะเวลาทำการตามเหตุผล
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('request')}
              className="text-sm font-semibold text-[#006837] hover:underline dark:text-emerald-400"
            >
              เริ่มกรอกคำร้องทันที
            </button>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">เหตุผลการขอประวัติ</th>
                  <th className="py-2.5 px-4 text-right font-medium">ค่าธรรมเนียม</th>
                  <th className="py-2.5 pl-4 text-right font-medium">ระยะเวลาทำการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {REQUEST_REASONS.map((reason) => (
                  <tr key={reason.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900 dark:text-white">{reason.label}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{reason.description}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {reason.feeBaht} บาท
                    </td>
                    <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {reason.businessDays} วันทำการ
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
