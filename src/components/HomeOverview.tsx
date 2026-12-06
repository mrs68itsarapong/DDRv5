import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Phone,
  Search,
  ShieldCheck,
  Smile,
} from 'lucide-react';
import { HOME_TEXT } from '../shared/i18n';
import {
  DOWNLOAD_FORMS,
  PHICHIT_HOSPITAL_INFO,
  REQUEST_CASE_TYPES,
  REQUEST_REASONS,
} from '../shared/medicalRules';
import type { AppLanguage, RequestCaseType } from '../shared/types';
import type { AppView } from './HeaderBar';
import { QrCodePanel } from './QrCodePanel';

interface HomeOverviewProps {
  language: AppLanguage;
  onNavigate: (view: AppView) => void;
  onSelectCaseAndStart: (caseType: RequestCaseType) => void;
  lineOaId?: string;
}

const HOSPITAL_LOGO_SRC = '/assets/aistudio/________________fc113435.jpg';

export const HomeOverview: React.FC<HomeOverviewProps> = ({
  language,
  onNavigate,
  onSelectCaseAndStart,
  lineOaId,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const t = HOME_TEXT[language];
  const isEn = language === 'en';

  return (
    <div className="space-y-10">
      {/* Official Phichit Hospital Portal Hero (2-Column Balanced Grid) */}
      <section className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between overflow-hidden rounded-2xl border border-blue-200/90 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          {/* Official MOPH Hospital Banner Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#0f346b] to-[#1b4b91] px-6 py-3.5 text-white">
            <div className="flex items-center gap-3">
              <img
                src={logoImgFailed ? '/icon.svg' : HOSPITAL_LOGO_SRC}
                alt={isEn ? 'Phichit Hospital Logo' : 'ตราสัญลักษณ์ โรงพยาบาลพิจิตร'}
                referrerPolicy="no-referrer"
                onError={() => setLogoImgFailed(true)}
                className="h-11 w-11 rounded-lg border border-blue-200 bg-white p-0.5 object-contain shrink-0"
              />
              <div>
                <p className="text-sm font-bold leading-tight">
                  {isEn ? PHICHIT_HOSPITAL_INFO.nameEn : PHICHIT_HOSPITAL_INFO.name}
                </p>
                <p className="text-xs text-blue-100">
                  {isEn ? PHICHIT_HOSPITAL_INFO.subDepartmentEn : PHICHIT_HOSPITAL_INFO.subDepartment}
                </p>
              </div>
            </div>
            <a
              href={PHICHIT_HOSPITAL_INFO.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 whitespace-nowrap shrink-0"
            >
              <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>pch.moph.go.th</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>

          <div className="flex flex-1 flex-col justify-between p-6 sm:p-8">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1b4b91] dark:text-blue-300">
                <span>{isEn ? 'Ministry of Public Health' : 'สังกัดกระทรวงสาธารณสุข'}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isEn ? 'Online Medical Record Portal' : 'ศูนย์บริการขอสำเนาเวชระเบียนออนไลน์'}
                </span>
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-[#0f346b] dark:text-white sm:text-4xl [text-wrap:balance] leading-tight">
                {t.heroTitle}
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
                {t.heroDesc}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                <span>
                  {t.serviceLocationPrefix}{' '}
                  {isEn ? PHICHIT_HOSPITAL_INFO.addressEn : PHICHIT_HOSPITAL_INFO.address}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {isEn ? PHICHIT_HOSPITAL_INFO.serviceHoursEn : PHICHIT_HOSPITAL_INFO.serviceHours}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#1b4b91] dark:text-blue-300">
                  <Phone className="h-3 w-3" aria-hidden="true" />
                  {PHICHIT_HOSPITAL_INFO.phone}
                </span>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('request')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#1b4b91] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#143970] dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
              >
                <span>{t.ctaRequest}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#1b4b91]/30 bg-blue-50 px-5 py-2.5 text-sm font-semibold text-[#0f346b] transition-colors hover:bg-blue-100 dark:border-blue-700 dark:bg-slate-800 dark:text-blue-200 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
                <span>{t.ctaTrack}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('satisfaction')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200 whitespace-nowrap shrink-0"
              >
                <Smile className="h-4 w-4" aria-hidden="true" />
                <span>{t.ctaSatisfaction}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-blue-200/90 bg-slate-100 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/hero_medical_records_1796199182106.jpg"
              alt={
                isEn
                  ? 'Phichit Hospital Medical Records Service Counter'
                  : 'ศูนย์บริการเวชระเบียน โรงพยาบาลพิจิตร'
              }
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="h-64 w-full object-cover lg:h-full"
            />
          ) : (
            <div className="flex h-64 w-full flex-col items-center justify-center bg-gradient-to-br from-[#1b4b91] to-[#0f346b] p-6 text-center text-white lg:h-full">
              <FileText className="h-12 w-12 text-[#d49b27]" aria-hidden="true" />
              <p className="mt-3 text-base font-semibold">
                {isEn ? PHICHIT_HOSPITAL_INFO.nameEn : PHICHIT_HOSPITAL_INFO.name}
              </p>
              <p className="mt-1 text-sm text-blue-100">
                {isEn ? PHICHIT_HOSPITAL_INFO.subDepartmentEn : PHICHIT_HOSPITAL_INFO.subDepartment}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Full-Width 4-Column Service Highlights Strip */}
      <section
        aria-label={isEn ? 'Service highlights' : 'จุดเด่นบริการ'}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-blue-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.kpiFeeTitle}</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#1b4b91] dark:text-blue-400">
            {t.kpiFeeValue}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t.kpiFeeDesc}</p>
        </div>
        <div className="rounded-xl border border-blue-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.kpiTimeTitle}</p>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-[#0f346b] dark:text-white">
            {t.kpiTimeValue}
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t.kpiTimeDesc}</p>
        </div>
        <div className="rounded-xl border border-blue-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.kpiMemberTitle}</p>
          <p className="mt-2 flex items-center gap-2 text-lg font-bold text-[#0f346b] dark:text-white">
            <ShieldCheck className="h-5 w-5 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
            <span>{t.kpiMemberValue}</span>
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t.kpiMemberDesc}</p>
        </div>
        <div className="rounded-xl border border-blue-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.kpiSheetsTitle}</p>
          <p className="mt-2 flex items-center gap-2 font-mono text-lg font-bold tabular-nums text-[#0f346b] dark:text-white">
            <FileSpreadsheet className="h-5 w-5 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
            <span>{t.kpiSheetsValue}</span>
          </p>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{t.kpiSheetsDesc}</p>
        </div>
      </section>

      {/* 4-Step Medical Record Request Process Guide (Phichit Hospital Portal Directory) */}
      <section className="overflow-hidden rounded-2xl border border-blue-200/90 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-blue-100 bg-blue-50/70 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/60">
          <h2 className="text-xl font-bold text-[#0f346b] dark:text-white">{t.stepsSectionTitle}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.stepsSectionSubtitle}</p>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {t.steps.map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-blue-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <p className="font-mono text-xs font-bold text-[#1b4b91] dark:text-blue-300">
                  {step.num}
                </p>
                <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-white">{step.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>

          {/* 3-Column Case Category PDF Checklist Cards */}
          <div className="mt-8 border-t border-slate-200 pt-6 dark:border-slate-800">
            <div className="mb-4">
              <h3 className="text-lg font-bold text-[#0f346b] dark:text-white">{t.caseDocsTitle}</h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{t.caseDocsSubtitle}</p>
            </div>
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {REQUEST_CASE_TYPES.map((caseItem) => {
                const docs = isEn ? caseItem.requiredDocsEn : caseItem.requiredDocsTh;
                return (
                  <div
                    key={caseItem.id}
                    className="flex flex-col justify-between rounded-xl border border-blue-200/80 bg-blue-50/40 p-5 dark:border-slate-800 dark:bg-slate-800/30"
                  >
                    <div>
                      <h4 className="text-base font-bold text-[#0f346b] dark:text-blue-200">
                        {isEn ? caseItem.labelEn : caseItem.label}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {isEn ? caseItem.descriptionEn : caseItem.description}
                      </p>
                      <ul className="mt-4 space-y-2 text-xs text-slate-800 dark:text-slate-200">
                        {docs.map((docLabel) => (
                          <li key={docLabel} className="flex items-start gap-2">
                            <CheckCircle2
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1b4b91] dark:text-blue-400"
                              aria-hidden="true"
                            />
                            <span>{docLabel}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectCaseAndStart(caseItem.id)}
                      className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg bg-[#1b4b91] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#143970] dark:bg-blue-600 dark:hover:bg-blue-500"
                    >
                      <span>{t.startWithCaseBtn}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* QR Code Panel for Web App & LINE OA */}
      <QrCodePanel lineOaId={lineOaId} language={language} />

      {/* Official PDF Forms & Fee Schedule */}
      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="rounded-2xl border border-blue-200/80 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
          <h2 className="text-lg font-bold text-[#0f346b] dark:text-white">{t.formsTitle}</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.formsDesc}</p>
          <div className="mt-5 space-y-3">
            <a
              href={DOWNLOAD_FORMS.requestFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 transition-colors hover:border-[#1b4b91] hover:bg-blue-50/70 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:hover:border-blue-500 dark:hover:bg-blue-950/40"
            >
              <div>
                <p className="font-semibold">{t.form1Title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.form1Desc}</p>
              </div>
              <Download className="h-4 w-4 shrink-0 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
            </a>

            <a
              href={DOWNLOAD_FORMS.consentFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[52px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-900 transition-colors hover:border-[#1b4b91] hover:bg-blue-50/70 dark:border-slate-700 dark:bg-slate-800/70 dark:text-white dark:hover:border-blue-500 dark:hover:bg-blue-950/40"
            >
              <div>
                <p className="font-semibold">{t.form2Title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.form2Desc}</p>
              </div>
              <Download className="h-4 w-4 shrink-0 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="overflow-hidden rounded-2xl border border-blue-200/80 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-blue-50/70 px-6 py-4 dark:border-slate-800 dark:bg-slate-800/60">
            <h2 className="text-lg font-bold text-[#0f346b] dark:text-white">{t.feesTitle}</h2>
            <button
              type="button"
              onClick={() => onNavigate('request')}
              className="text-sm font-semibold text-[#1b4b91] hover:underline dark:text-blue-400"
            >
              {t.startNowLink}
            </button>
          </div>
          <div className="overflow-x-auto p-6">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-blue-100 text-xs text-[#0f346b] dark:border-slate-800 dark:text-blue-300">
                  <th className="py-2.5 pr-4 font-semibold">{t.colReason}</th>
                  <th className="py-2.5 px-4 text-right font-semibold">{t.colFee}</th>
                  <th className="py-2.5 pl-4 text-right font-semibold">{t.colDays}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {REQUEST_REASONS.map((reason) => (
                  <tr key={reason.id} className="hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {isEn ? reason.labelEn : reason.label}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {isEn ? reason.descriptionEn : reason.description}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-[#1b4b91] dark:text-blue-300 whitespace-nowrap">
                      {reason.feeBaht} {t.bahtUnit}
                    </td>
                    <td className="py-3 pl-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {reason.businessDays} {t.daysUnit}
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
