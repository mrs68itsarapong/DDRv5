import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, MessageCircle, QrCode } from 'lucide-react';
import { PHICHIT_HOSPITAL_INFO } from '../shared/medicalRules';
import type { AppLanguage } from '../shared/types';

interface QrCodePanelProps {
  lineOaId?: string;
  compact?: boolean;
  language?: AppLanguage;
}

function buildLineAddUrl(rawOaId?: string): { oaId: string; url: string } {
  const trimmed = (rawOaId || PHICHIT_HOSPITAL_INFO.defaultLineOaId).trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return { oaId: trimmed, url: trimmed };
  }
  const normalized = trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
  return {
    oaId: normalized,
    url: `https://line.me/R/ti/p/${encodeURIComponent(normalized)}`,
  };
}

export const QrCodePanel: React.FC<QrCodePanelProps> = ({
  lineOaId,
  compact = false,
  language = 'th',
}) => {
  const [appUrl, setAppUrl] = useState('https://pch-medrecords.app');
  const [appQrDataUrl, setAppQrDataUrl] = useState<string>('');
  const [lineQrDataUrl, setLineQrDataUrl] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'app' | 'line' | null>(null);

  const isEn = language === 'en';
  const hospitalName = isEn ? PHICHIT_HOSPITAL_INFO.shortNameEn : PHICHIT_HOSPITAL_INFO.shortName;
  const { oaId, url: lineAddUrl } = buildLineAddUrl(lineOaId);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      setAppUrl(window.location.origin);
    }
  }, []);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(appUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#064e3b', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setAppQrDataUrl(url);
      })
      .catch(() => {});

    QRCode.toDataURL(lineAddUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#065f46', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setLineQrDataUrl(url);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [appUrl, lineAddUrl]);

  const shareViaLineUrl = `https://line.me/R/msg/text/?${encodeURIComponent(
    isEn
      ? `Online Medical Record Request Service · ${PHICHIT_HOSPITAL_INFO.shortNameEn}\nOpen Web App: ${appUrl}`
      : `บริการขอประวัติการรักษาออนไลน์ ${PHICHIT_HOSPITAL_INFO.shortName}\nเข้าใช้งานผ่านเว็บแอป: ${appUrl}`
  )}`;

  const handleCopy = (type: 'app' | 'line', value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 2200);
  };

  return (
    <section
      aria-label={
        isEn
          ? 'QR Code for Web App Access and LINE OA Connection'
          : 'QR Code เข้าถึงเว็บแอปและเชื่อมต่อ LINE โรงพยาบาลพิจิตร'
      }
      className="rounded-2xl border border-emerald-200 bg-white p-5 sm:p-6 dark:border-emerald-900/60 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3.5 dark:border-slate-800">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-emerald-950 dark:text-white">
            <QrCode className="h-5 w-5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
            <span>
              {isEn
                ? `QR Code for Web App & LINE Official (${hospitalName})`
                : `QR Code เข้าถึงเว็บแอปและเพิ่มเพื่อน LINE (${hospitalName})`}
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            {isEn
              ? 'Scan to open the Medical Record Request Web App or add LINE to receive automated staff updates.'
              : 'สแกนเพื่อเปิดเว็บแอปขอประวัติการรักษา หรือแอด LINE เพื่อรับข้อความแจ้งเตือนตอบกลับจากเจ้าหน้าที่'}
          </p>
        </div>
      </div>

      <div className={`mt-5 grid grid-cols-1 gap-5 ${compact ? '' : 'md:grid-cols-2'}`}>
        {/* Card 1: Web App QR */}
        <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:flex-row dark:border-slate-800 dark:bg-slate-800/40">
          <div className="shrink-0 rounded-xl border border-emerald-200 bg-white p-2 shadow-xs">
            {appQrDataUrl ? (
              <img
                src={appQrDataUrl}
                alt={
                  isEn
                    ? 'QR Code to access Phichit Hospital Medical Records Web App'
                    : 'QR Code เข้าใช้งานเว็บแอปขอประวัติการรักษา โรงพยาบาลพิจิตร'
                }
                className="h-32 w-32 object-contain"
              />
            ) : (
              <div className="flex h-32 w-32 items-center justify-center text-xs text-slate-400">
                {isEn ? 'Generating QR...' : 'กำลังสร้าง QR...'}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {isEn ? '1. Scan to Open Web App' : '1. สแกนเข้าใช้งานเว็บแอป'}
            </p>
            <p className="truncate font-mono text-xs text-emerald-800 dark:text-emerald-300">
              {appUrl}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isEn
                ? 'Submit requests, track status in real time, and rate service satisfaction from mobile.'
                : 'ใช้เปิดหน้ายื่นคำร้อง ติดตามสถานะ และประเมินความพึงพอใจได้จากมือถือทันที'}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1 sm:justify-start">
              <button
                type="button"
                onClick={() => handleCopy('app', appUrl)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {copiedType === 'app' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>
                  {copiedType === 'app'
                    ? isEn
                      ? 'Copied Link'
                      : 'คัดลอกลิงก์แล้ว'
                    : isEn
                      ? 'Copy Web Link'
                      : 'คัดลอกลิงก์เว็บ'}
                </span>
              </button>
              {appQrDataUrl && (
                <a
                  href={appQrDataUrl}
                  download="phichit-hospital-medrecords-webapp-qr.png"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isEn ? 'Save QR' : 'บันทึก QR'}</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: LINE OA Add & Open Web App inside LINE */}
        <div className="flex flex-col items-center gap-4 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 sm:flex-row dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <div className="shrink-0 rounded-xl border border-emerald-300 bg-white p-2 shadow-xs">
            {lineQrDataUrl ? (
              <img
                src={lineQrDataUrl}
                alt={
                  isEn
                    ? `QR Code to add LINE ${oaId} Phichit Hospital`
                    : `QR Code เพิ่มเพื่อน LINE ${oaId} โรงพยาบาลพิจิตร`
                }
                className="h-32 w-32 object-contain"
              />
            ) : (
              <div className="flex h-32 w-32 items-center justify-center text-xs text-slate-400">
                {isEn ? 'Generating QR...' : 'กำลังสร้าง QR...'}
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
            <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-emerald-950 dark:text-emerald-200 sm:justify-start">
              <MessageCircle className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              <span>{isEn ? '2. Add LINE & Receive Alerts' : '2. แอด LINE รับแจ้งเตือน & เปิดใน LINE'}</span>
            </p>
            <p className="font-mono text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              LINE ID: {oaId}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isEn
                ? 'Scan to add Phichit Hospital Medical Records LINE for automatic reply alerts.'
                : 'สแกนเพื่อแอด LINE งานเวชระเบียน รพ.พิจิตร สำหรับรับข้อความแจ้งเตือนตอบกลับอัตโนมัติ'}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1 sm:justify-start">
              <a
                href={shareViaLineUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#06C755] px-3 py-1 text-xs font-semibold text-white hover:bg-[#05b34c]"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isEn ? 'Share via LINE' : 'ส่งเข้า LINE'}</span>
              </a>
              <button
                type="button"
                onClick={() => handleCopy('line', oaId)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-200"
              >
                {copiedType === 'line' ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>
                  {copiedType === 'line'
                    ? isEn
                      ? 'Copied ID'
                      : 'คัดลอก ID แล้ว'
                    : isEn
                      ? 'Copy LINE ID'
                      : 'คัดลอก LINE ID'}
                </span>
              </button>
              {lineQrDataUrl && (
                <a
                  href={lineQrDataUrl}
                  download="phichit-hospital-line-oa-qr.png"
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{isEn ? 'Save QR' : 'บันทึก QR'}</span>
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

