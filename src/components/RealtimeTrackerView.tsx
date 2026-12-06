import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileSearch,
  PackageCheck,
  RefreshCw,
  Search,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import { getCaseTypeOption, getRequestStatusLabel } from '../shared/medicalRules';
import type {
  AppLanguage,
  DeliveryMethod,
  RequestCaseType,
  RequestStatus,
  RequestStatusHistoryEntry,
} from '../shared/types';
import { cacheTrackingResults, getCachedTrackingResults } from '../utils/offlineQueue';

interface TrackedRequestSummary {
  requestCode: string;
  caseType?: RequestCaseType;
  applicantName: string;
  maskedNationalId: string;
  reasonLabel: string;
  feeBaht: number;
  businessDays: number;
  estimatedReadyDate: string;
  deliveryMethod: DeliveryMethod;
  isProxy: boolean;
  attachmentsDeletedAt?: string;
  deletedAttachmentCount?: number;
  status: RequestStatus;
  trackingNumber?: string;
  adminNote?: string;
  history: RequestStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

interface RealtimeTrackerViewProps {
  language: AppLanguage;
  initialQuery?: string;
  isOnline: boolean;
}

const ORDERED_STEPS: RequestStatus[] = [
  'submitted',
  'verifying',
  'preparing',
  'ready',
  'completed',
];

function getStepIndex(status: RequestStatus): number {
  if (status === 'shipped') return 3;
  if (status === 'rejected') return 1;
  const idx = ORDERED_STEPS.indexOf(status);
  return idx >= 0 ? idx : 0;
}

export const RealtimeTrackerView: React.FC<RealtimeTrackerViewProps> = ({
  language,
  initialQuery = '',
  isOnline,
}) => {
  const isEn = language === 'en';
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<TrackedRequestSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [lastLiveUpdate, setLastLiveUpdate] = useState<string | null>(null);

  const fetchResults = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/requests/track?query=${encodeURIComponent(q.trim())}`);
      if (res.ok) {
        const data = (await res.json()) as { results: TrackedRequestSummary[] };
        setResults(data.results || []);
        if (!q.trim()) {
          cacheTrackingResults(data.results || []);
        }
      }
    } catch {
      const cached = getCachedTrackingResults<TrackedRequestSummary>();
      if (cached.length > 0) {
        setResults(cached);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setQuery(initialQuery);
    void fetchResults(initialQuery);
  }, [initialQuery, fetchResults]);

  // Connect to SSE real-time stream
  useEffect(() => {
    if (!isOnline) {
      setSseConnected(false);
      return;
    }

    const es = new EventSource('/api/requests/stream');
    es.addEventListener('connected', () => setSseConnected(true));
    es.addEventListener('request_updated', (ev) => {
      try {
        const payload = JSON.parse((ev as MessageEvent).data) as {
          requestCode: string;
          status: RequestStatus;
          trackingNumber?: string;
          adminNote?: string;
          attachmentsDeletedAt?: string;
          deletedAttachmentCount?: number;
          history: RequestStatusHistoryEntry[];
          updatedAt: string;
        };
        setLastLiveUpdate(
          isEn
            ? `${payload.requestCode} updated to "${getRequestStatusLabel(payload.status, 'en')}"`
            : `${payload.requestCode} อัปเดตเป็น "${getRequestStatusLabel(payload.status, 'th')}"`
        );
        setResults((prev) =>
          prev.map((item) =>
            item.requestCode === payload.requestCode
              ? {
                  ...item,
                  status: payload.status,
                  trackingNumber: payload.trackingNumber,
                  adminNote: payload.adminNote,
                  attachmentsDeletedAt: payload.attachmentsDeletedAt ?? item.attachmentsDeletedAt,
                  deletedAttachmentCount:
                    payload.deletedAttachmentCount ?? item.deletedAttachmentCount,
                  history: payload.history,
                  updatedAt: payload.updatedAt,
                }
              : item
          )
        );
      } catch {
        // Ignore malformed SSE frame
      }
    });
    es.addEventListener('request_created', () => {
      void fetchResults(query);
    });
    es.onerror = () => {
      setSseConnected(false);
    };

    return () => {
      es.close();
    };
  }, [isOnline, fetchResults, query, isEn]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchResults(query);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {isEn
              ? 'Real-Time Medical Record Request Status Tracker'
              : 'ตรวจสอบสถานะคำขอประวัติการรักษาแบบเรียลไทม์'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {isEn
              ? 'Search by request code (e.g., MR-2026-0001), 13-digit National ID, or applicant name'
              : 'ค้นหาด้วยเลขที่คำขอ (เช่น MR-2026-0001) เลขบัตรประชาชน หรือชื่อผู้ยื่นคำขอ'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          {sseConnected ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
              {isEn ? 'Live Real-Time Updates Connected' : 'เชื่อมต่ออัปเดตสถานะสดแบบเรียลไทม์แล้ว'}
            </span>
          ) : (
            <span>{isEn ? 'Showing latest synced records' : 'แสดงข้อมูลล่าสุดที่ซิงค์ไว้'}</span>
          )}
        </div>
      </div>

      {lastLiveUpdate && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200"
        >
          {isEn ? 'Latest live update:' : 'อัปเดตเรียลไทม์ล่าสุด:'} {lastLiveUpdate}
        </div>
      )}

      {/* Search Form */}
      <form onSubmit={handleSearch} className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={isEn ? 'Search by request code or National ID' : 'ค้นหาด้วยรหัสคำขอหรือเลขบัตรประชาชน'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEn
                ? 'Enter request code (MR-2026-0001) or 13-digit ID'
                : 'กรอกรหัสคำขอ (MR-2026-0001) หรือเลขบัตรประชาชน 13 หลัก'
            }
            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-[#006837] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#006837] px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>{isEn ? 'Track Status' : 'ค้นหาสถานะ'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setQuery('');
            void fetchResults('');
          }}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          <span>{isEn ? 'Show Latest' : 'แสดงรายการล่าสุด'}</span>
        </button>
      </form>

      {/* Results List */}
      {loading && results.length === 0 ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : results.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <FileSearch className="mx-auto h-10 w-10 text-slate-400" aria-hidden="true" />
          <p className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            {isEn ? 'No matching requests found' : 'ไม่พบคำขอที่ตรงกับคำค้นหา'}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isEn
              ? 'Please double-check your request code or 13-digit National ID.'
              : 'กรุณาตรวจสอบเลขที่คำขอหรือเลขบัตรประชาชนอีกครั้ง'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {results.map((item) => {
            const activeStep = getStepIndex(item.status);
            const isRejected = item.status === 'rejected';
            const caseOption = getCaseTypeOption(item.caseType);
            return (
              <article
                key={item.requestCode}
                className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-bold text-[#006837] dark:text-emerald-300">
                        {item.requestCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{isEn ? caseOption.labelEn : caseOption.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.maskedNationalId}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.deliveryMethod === 'self'
                          ? isEn
                            ? 'In-Person Pickup'
                            : 'ติดต่อรับด้วยตัวเอง'
                          : isEn
                            ? 'Postal EMS'
                            : 'ส่งทางไปรษณีย์'}
                      </span>
                      {item.isProxy && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{isEn ? 'Proxy Pickup' : 'มอบอำนาจผู้มารับแทน'}</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                      {item.applicantName} — {item.reasonLabel}
                    </h2>
                    {item.attachmentsDeletedAt && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isEn
                            ? `Uploaded files auto-deleted (PDPA${item.deletedAttachmentCount ? ` · ${item.deletedAttachmentCount} file(s)` : ''})`
                            : `ลบไฟล์ที่อัปโหลดอัตโนมัติแล้ว (PDPA${item.deletedAttachmentCount ? ` · ${item.deletedAttachmentCount} ไฟล์` : ''})`}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="text-right">
                    <div
                      className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                        isRejected
                          ? 'text-red-700 dark:text-red-400'
                          : item.status === 'ready' || item.status === 'shipped' || item.status === 'completed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {isRejected ? (
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                      ) : item.status === 'shipped' ? (
                        <Truck className="h-4 w-4" aria-hidden="true" />
                      ) : item.status === 'ready' || item.status === 'completed' ? (
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Clock className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{getRequestStatusLabel(item.status, language)}</span>
                    </div>
                    <p className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      {isEn ? 'Fee' : 'ค่าธรรมเนียม'} {item.feeBaht} {isEn ? 'THB' : 'บาท'} ·{' '}
                      {isEn ? 'Est. ready' : 'กำหนดแล้วเสร็จ'} {item.estimatedReadyDate}
                    </p>
                  </div>
                </div>

                {/* Progress Steps */}
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {ORDERED_STEPS.map((stepKey, idx) => {
                    const reached = !isRejected && idx <= activeStep;
                    const label =
                      stepKey === 'ready' && item.deliveryMethod === 'mail' && item.status === 'shipped'
                        ? isEn
                          ? 'Shipped via EMS'
                          : 'จัดส่งไปรษณีย์แล้ว'
                        : getRequestStatusLabel(stepKey, language);
                    return (
                      <div
                        key={stepKey}
                        className={`rounded-lg border px-3 py-2.5 text-xs ${
                          reached
                            ? 'border-emerald-600/40 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-200'
                            : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              reached ? 'text-[#006837] dark:text-emerald-400' : 'text-slate-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{label}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {(item.trackingNumber || item.adminNote) && (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm dark:border-slate-800 dark:bg-slate-800/50">
                    {item.trackingNumber && (
                      <p className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-white">
                        {isEn ? 'EMS Tracking:' : 'เลขพัสดุไปรษณีย์:'} {item.trackingNumber}
                      </p>
                    )}
                    {item.adminNote && (
                      <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                        {isEn ? 'Staff Note:' : 'หมายเหตุเจ้าหน้าที่:'} {item.adminNote}
                      </p>
                    )}
                  </div>
                )}

                {/* History Timeline */}
                {item.history.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {isEn ? 'Status Update History' : 'ประวัติการอัปเดตสถานะ'}
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      {item.history
                        .slice()
                        .reverse()
                        .map((h, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-2">
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {new Date(h.timestamp).toLocaleString(isEn ? 'en-US' : 'th-TH')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {getRequestStatusLabel(h.status, language)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{h.note}</span>
                            <span className="text-slate-400">({h.updatedBy})</span>
                          </li>
                        ))}
                    </ul>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

