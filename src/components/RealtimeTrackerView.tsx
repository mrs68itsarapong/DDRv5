import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileSearch,
  PackageCheck,
  RefreshCw,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import { REQUEST_STATUS_LABELS } from '../shared/medicalRules';
import type { DeliveryMethod, RequestStatus, RequestStatusHistoryEntry } from '../shared/types';
import { cacheTrackingResults, getCachedTrackingResults } from '../utils/offlineQueue';

interface TrackedRequestSummary {
  requestCode: string;
  applicantName: string;
  maskedNationalId: string;
  reasonLabel: string;
  feeBaht: number;
  businessDays: number;
  estimatedReadyDate: string;
  deliveryMethod: DeliveryMethod;
  isProxy: boolean;
  status: RequestStatus;
  trackingNumber?: string;
  adminNote?: string;
  history: RequestStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

interface RealtimeTrackerViewProps {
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
  initialQuery = '',
  isOnline,
}) => {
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
          history: RequestStatusHistoryEntry[];
          updatedAt: string;
        };
        setLastLiveUpdate(`${payload.requestCode} อัปเดตเป็น "${REQUEST_STATUS_LABELS[payload.status]}"`);
        setResults((prev) =>
          prev.map((item) =>
            item.requestCode === payload.requestCode
              ? {
                  ...item,
                  status: payload.status,
                  trackingNumber: payload.trackingNumber,
                  adminNote: payload.adminNote,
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
  }, [isOnline, fetchResults, query]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void fetchResults(query);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            ตรวจสอบสถานะคำขอประวัติการรักษาแบบเรียลไทม์
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            ค้นหาด้วยเลขที่คำขอ (เช่น MR-2026-0001) เลขบัตรประชาชน หรือชื่อผู้ยื่นคำขอ
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          {sseConnected ? (
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden="true" />
              เชื่อมต่ออัปเดตสถานะสดแบบเรียลไทม์แล้ว
            </span>
          ) : (
            <span>แสดงข้อมูลล่าสุดที่ซิงค์ไว้</span>
          )}
        </div>
      </div>

      {lastLiveUpdate && (
        <div
          role="status"
          className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900 dark:border-teal-700 dark:bg-teal-950/50 dark:text-teal-200"
        >
          อัปเดตเรียลไทม์ล่าสุด: {lastLiveUpdate}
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
            aria-label="ค้นหาด้วยรหัสคำขอหรือเลขบัตรประชาชน"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="กรอกรหัสคำขอ (MR-2026-0001) หรือเลขบัตรประชาชน 13 หลัก"
            className="min-h-[44px] w-full rounded-lg border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 dark:bg-teal-600"
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>ค้นหาสถานะ</span>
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
          <span>แสดงรายการล่าสุด</span>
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
            ไม่พบคำขอที่ตรงกับคำค้นหา
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            กรุณาตรวจสอบเลขที่คำขอหรือเลขบัตรประชาชนอีกครั้ง
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {results.map((item) => {
            const activeStep = getStepIndex(item.status);
            const isRejected = item.status === 'rejected';
            return (
              <article
                key={item.requestCode}
                className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-bold text-teal-800 dark:text-teal-300">
                        {item.requestCode}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{item.maskedNationalId}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {item.deliveryMethod === 'self' ? 'ติดต่อรับด้วยตัวเอง' : 'ส่งทางไปรษณีย์'}
                      </span>
                      {item.isProxy && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>มอบอำนาจผู้มารับแทน</span>
                        </>
                      )}
                    </div>
                    <h2 className="mt-1.5 text-lg font-bold text-slate-900 dark:text-white">
                      {item.applicantName} — {item.reasonLabel}
                    </h2>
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
                      <span>{REQUEST_STATUS_LABELS[item.status]}</span>
                    </div>
                    <p className="mt-1 font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                      ค่าธรรมเนียม {item.feeBaht} บาท · กำหนดแล้วเสร็จ {item.estimatedReadyDate}
                    </p>
                  </div>
                </div>

                {/* Progress Steps */}
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {ORDERED_STEPS.map((stepKey, idx) => {
                    const reached = !isRejected && idx <= activeStep;
                    const label =
                      stepKey === 'ready' && item.deliveryMethod === 'mail' && item.status === 'shipped'
                        ? 'จัดส่งไปรษณีย์แล้ว'
                        : REQUEST_STATUS_LABELS[stepKey];
                    return (
                      <div
                        key={stepKey}
                        className={`rounded-lg border px-3 py-2.5 text-xs ${
                          reached
                            ? 'border-teal-600/40 bg-teal-50/70 text-teal-900 dark:border-teal-500/40 dark:bg-teal-950/40 dark:text-teal-200'
                            : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold">
                          <CheckCircle2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              reached ? 'text-teal-700 dark:text-teal-400' : 'text-slate-400'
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
                        เลขพัสดุไปรษณีย์: {item.trackingNumber}
                      </p>
                    )}
                    {item.adminNote && (
                      <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">
                        หมายเหตุเจ้าหน้าที่: {item.adminNote}
                      </p>
                    )}
                  </div>
                )}

                {/* History Timeline */}
                {item.history.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      ประวัติการอัปเดตสถานะ
                    </p>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                      {item.history
                        .slice()
                        .reverse()
                        .map((h, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-2">
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {new Date(h.timestamp).toLocaleString('th-TH')}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {REQUEST_STATUS_LABELS[h.status]}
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
