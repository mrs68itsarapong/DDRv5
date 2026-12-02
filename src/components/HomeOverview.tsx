import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { DOWNLOAD_FORMS, REQUEST_REASONS } from '../shared/medicalRules';
import type { AppView } from './HeaderBar';

interface HomeOverviewProps {
  onNavigate: (view: AppView) => void;
}

export const HomeOverview: React.FC<HomeOverviewProps> = ({ onNavigate }) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  return (
    <div className="space-y-10">
      {/* 2-Column Stretched Hero */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="space-y-5">
            <p className="text-sm font-medium text-teal-800 dark:text-teal-300">
              บริการเวชระเบียนดิจิทัล · มาตรฐานคุ้มครองข้อมูลส่วนบุคคล PDPA
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl [text-wrap:balance] leading-tight">
              ยื่นคำร้องขอประวัติการรักษา ประเมินความพร้อม และติดตามสถานะแบบเรียลไทม์
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              ลดเวลารอคอยที่จุดบริการด้วยระบบคำนวณค่าธรรมเนียมและระยะเวลาทำการอัตโนมัติ
              แนบเอกสารและหนังสือมอบอำนาจออนไลน์ พร้อมแจ้งเตือนผ่าน LINE ทันทีเมื่อสถานะเปลี่ยน
              และบันทึกข้อมูลอย่างต่อเนื่องแม้ใช้งานในโหมดออฟไลน์
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('request')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 whitespace-nowrap shrink-0"
            >
              <span>ยื่นคำร้องขอประวัติการรักษา</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>ติดตามสถานะคำขอ</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('evaluate')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-teal-800 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950/60 whitespace-nowrap shrink-0"
            >
              <Activity className="h-4 w-4" aria-hidden="true" />
              <span>ประเมินความเร่งด่วนอัตโนมัติ</span>
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_medical_records_1796199182106.jpg"
              alt="ศูนย์บริการเวชระเบียนดิจิทัลและจุดต้อนรับผู้รับบริการ"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-64 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-64 w-full flex-col items-center justify-center bg-gradient-to-br from-teal-800 to-slate-900 p-6 text-center text-white lg:h-full">
              <FileText className="h-12 w-12 text-teal-200" aria-hidden="true" />
              <p className="mt-3 text-base font-semibold">ศูนย์บริการขอประวัติการรักษาออนไลน์</p>
              <p className="mt-1 text-sm text-teal-100">ระบบจัดการเวชระเบียนดิจิทัลครบวงจร</p>
            </div>
          )}
        </div>
      </section>

      {/* Full-Width 4-Column KPI / Service Strip */}
      <section aria-label="จุดเด่นบริการ" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">ค่าธรรมเนียมมาตรฐาน</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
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
            ติดตามความคืบหน้าได้แบบเรียลไทม์
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">ความปลอดภัย 2FA & PDPA</p>
          <p className="mt-2 flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
            <ShieldCheck className="h-5 w-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span>ยืนยันตัวตน 2 ชั้น</span>
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            แจ้งเตือนทันทีเมื่อเข้าสู่ระบบจากอุปกรณ์ใหม่
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">บันทึกลง Google Sheets</p>
          <p className="mt-2 flex items-center gap-2 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-white">
            <FileSpreadsheet className="h-5 w-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            <span>ซิงค์ข้อมูล 4 แท็บ</span>
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            บันทึกสมาชิก ผลประเมิน คำขอ และความพึงพอใจลงชีต
          </p>
        </div>
      </section>

      {/* Official PDF Forms & Fee Schedule */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            ดาวน์โหลดแบบฟอร์มราชการก่อนยื่นคำร้อง
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            กรุณาดาวน์โหลดเอกสาร กรอกข้อมูลและลงลายมือชื่อให้ครบถ้วน จากนั้นแนบไฟล์ในหน้ายื่นคำร้อง
          </p>
          <div className="mt-5 space-y-3">
            <a
              href={DOWNLOAD_FORMS.requestFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 transition-colors hover:border-teal-600 hover:bg-teal-50/60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:hover:border-teal-500 dark:hover:bg-teal-950/40"
            >
              <div>
                <p className="font-semibold">1. ใบคำร้องขอประวัติการรักษา (PDF)</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  แบบฟอร์มหลักสำหรับผู้ป่วยหรือผู้ยื่นคำร้อง
                </p>
              </div>
              <Download className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" aria-hidden="true" />
            </a>

            <a
              href={DOWNLOAD_FORMS.consentFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 transition-colors hover:border-teal-600 hover:bg-teal-50/60 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:hover:border-teal-500 dark:hover:bg-teal-950/40"
            >
              <div>
                <p className="font-semibold">2. หนังสือยินยอมให้เปิดเผยประวัติการรักษา (PDF)</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  เอกสารแสดงความยินยอมของเจ้าของประวัติ
                </p>
              </div>
              <Download className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" aria-hidden="true" />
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
              className="text-sm font-semibold text-teal-700 hover:underline dark:text-teal-400"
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
