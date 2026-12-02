import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Star,
  WifiOff,
} from 'lucide-react';
import {
  EVALUATION_QUESTIONS,
  evaluateHealthAssessment,
} from '../shared/medicalRules';
import type {
  HealthEvaluationResult,
  MemberProfile,
  RequestReasonId,
  SatisfactionDashboardStats,
} from '../shared/types';
import { enqueueOfflineItem } from '../utils/offlineQueue';

interface EvaluationAndDashboardViewProps {
  currentMember: MemberProfile | null;
  authToken: string | null;
  isOnline: boolean;
  onOfflineQueueChange: () => void;
  onStartRequestWithReason: (reasonId: RequestReasonId) => void;
}

const RATING_LABELS = [
  { key: 'easeOfUse', label: 'ความสะดวกในการใช้งาน' },
  { key: 'speed', label: 'ความรวดเร็วของระบบ' },
  { key: 'clarity', label: 'ความชัดเจนของคำแนะนำและแบบฟอร์ม' },
  { key: 'securityTrust', label: 'ความมั่นใจด้านความปลอดภัย PDPA / 2FA' },
  { key: 'overall', label: 'ความพึงพอใจโดยรวม' },
] as const;

export const EvaluationAndDashboardView: React.FC<EvaluationAndDashboardViewProps> = ({
  currentMember,
  authToken,
  isOnline,
  onOfflineQueueChange,
  onStartRequestWithReason,
}) => {
  const [respondentName, setRespondentName] = useState(currentMember?.fullName || '');
  const [answers, setAnswers] = useState<Record<string, number>>({
    q1_symptom_urgency: 0,
    q2_chronic_risk: 0,
    q3_referral_schedule: 0,
    q4_document_complexity: 0,
    q5_mobility_proxy: 0,
    q6_doc_readiness: 0,
  });
  const [evalResult, setEvalResult] = useState<HealthEvaluationResult | null>(null);
  const [evalHistory, setEvalHistory] = useState<HealthEvaluationResult[]>([]);
  const [evalMessage, setEvalMessage] = useState<string | null>(null);
  const [submittingEval, setSubmittingEval] = useState(false);

  // Satisfaction state
  const [satName, setSatName] = useState(currentMember?.fullName || '');
  const [satScores, setSatScores] = useState({
    easeOfUse: 5,
    speed: 5,
    clarity: 5,
    securityTrust: 5,
    overall: 5,
  });
  const [satComment, setSatComment] = useState('');
  const [satStats, setSatStats] = useState<SatisfactionDashboardStats | null>(null);
  const [satBanner, setSatBanner] = useState<string | null>(null);
  const [submittingSat, setSubmittingSat] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [evRes, satRes] = await Promise.all([
        fetch('/api/evaluations'),
        fetch('/api/satisfaction/stats'),
      ]);
      if (evRes.ok) {
        const evData = (await evRes.json()) as { evaluations: HealthEvaluationResult[] };
        setEvalHistory(evData.evaluations || []);
      }
      if (satRes.ok) {
        const satData = (await satRes.json()) as { stats: SatisfactionDashboardStats };
        setSatStats(satData.stats);
      }
    } catch {
      // Offline resilient: keep current state
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (currentMember) {
      setRespondentName((p) => p || currentMember.fullName);
      setSatName((p) => p || currentMember.fullName);
    }
  }, [currentMember]);

  const handleEvalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEvalMessage(null);
    const nameToUse = respondentName.trim() || 'ผู้รับบริการ';
    const localComputed = evaluateHealthAssessment(answers, nameToUse);

    if (!isOnline) {
      enqueueOfflineItem({
        type: 'evaluation',
        endpoint: '/api/evaluations',
        payload: { respondentName: nameToUse, answers },
        label: `แบบประเมินของ ${nameToUse}`,
      });
      onOfflineQueueChange();
      setEvalResult({
        id: `OFF-${Date.now()}`,
        createdAt: new Date().toISOString(),
        ...localComputed,
      });
      setEvalMessage('ประเมินผลอัตโนมัติสำเร็จ (บันทึกแบบออฟไลน์และจะซิงค์ลง Google Sheets เมื่อออนไลน์)');
      return;
    }

    setSubmittingEval(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/evaluations', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          respondentName: nameToUse,
          nationalId: currentMember?.nationalId,
          answers,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { evaluation: HealthEvaluationResult };
        setEvalResult(data.evaluation);
        setEvalHistory((prev) => [data.evaluation, ...prev]);
        setEvalMessage('บันทึกประวัติการประเมินลงระบบและ Google Sheets เรียบร้อยแล้ว');
      }
    } catch {
      setEvalResult({
        id: `LOCAL-${Date.now()}`,
        createdAt: new Date().toISOString(),
        ...localComputed,
      });
      setEvalMessage('แสดงผลลัพธ์อัตโนมัติ (กรุณาซิงค์อีกครั้งเมื่อเครือข่ายเสถียร)');
    } finally {
      setSubmittingEval(false);
    }
  };

  const handleSatisfactionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSatBanner(null);
    const payload = {
      respondentName: satName.trim() || 'ผู้รับบริการ',
      ...satScores,
      comment: satComment.trim(),
    };

    if (!isOnline) {
      enqueueOfflineItem({
        type: 'satisfaction',
        endpoint: '/api/satisfaction',
        payload,
        label: `แบบประเมินความพึงพอใจของ ${payload.respondentName}`,
      });
      onOfflineQueueChange();
      setSatBanner('บันทึกความพึงพอใจในคิวออฟไลน์แล้ว ข้อมูลจะถูกส่งอัตโนมัติเมื่อเชื่อมต่ออินเทอร์เน็ต');
      return;
    }

    setSubmittingSat(true);
    try {
      const res = await fetch('/api/satisfaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { stats: SatisfactionDashboardStats };
        setSatStats(data.stats);
        setSatComment('');
        setSatBanner('ขอบคุณสำหรับคะแนนความพึงพอใจ ข้อมูลถูกอัปเดตบน Dashboard และซิงค์แล้ว');
      }
    } finally {
      setSubmittingSat(false);
    }
  };

  return (
    <div className="space-y-10">
      {/* Part 1: Auto Health & Urgency Evaluation */}
      <section className="space-y-6">
        <div className="border-b border-slate-200 pb-4 dark:border-slate-800">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            ระบบประเมินความพร้อมและความเร่งด่วนอัตโนมัติ
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            ตอบคำถาม 6 ข้อ เพื่อแปลผลความเร่งด่วน แสดงผลลัพธ์ภาพสัญลักษณ์ (Emoji) พร้อมคำแนะนำเฉพาะบุคคล และบันทึกลง Google Sheets
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleEvalSubmit}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7"
          >
            <div>
              <label htmlFor="eval-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                ชื่อผู้รับบริการ / ผู้ประเมิน
              </label>
              <input
                id="eval-name"
                type="text"
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
                placeholder="ระบุชื่อ-นามสกุล (หรือใช้ชื่อผู้รับบริการ)"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="space-y-4">
              {EVALUATION_QUESTIONS.map((q) => (
                <fieldset
                  key={q.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <legend className="px-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {q.prompt}
                  </legend>
                  <div className="mt-2.5 space-y-2">
                    {q.options.map((opt) => {
                      const checked = answers[q.id] === opt.score;
                      return (
                        <label
                          key={opt.label}
                          className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                            checked
                              ? 'border-teal-700 bg-teal-50/80 text-teal-950 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-100'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                          }`}
                        >
                          <input
                            type="radio"
                            name={q.id}
                            checked={checked}
                            onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.score }))}
                            className="h-4 w-4 accent-teal-700"
                          />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              ))}
            </div>

            <button
              type="submit"
              disabled={submittingEval}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600"
            >
              <Activity className="h-4 w-4" aria-hidden="true" />
              <span>{submittingEval ? 'กำลังแปลผลและบันทึก...' : 'แปลผลอัตโนมัติและบันทึกข้อมูล'}</span>
            </button>
          </form>

          {/* Visual Result & Recommendations */}
          <div className="space-y-5 lg:col-span-5">
            {evalResult ? (
              <div
                aria-live="polite"
                className={`rounded-2xl border p-6 ${
                  evalResult.level === 'urgent'
                    ? 'border-red-300 bg-red-50/80 dark:border-red-800 dark:bg-red-950/30'
                    : evalResult.level === 'moderate'
                    ? 'border-amber-300 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30'
                    : 'border-emerald-300 bg-emerald-50/80 dark:border-emerald-800 dark:bg-emerald-950/30'
                }`}
              >
                <div className="flex items-center gap-4">
                  <span className="text-5xl" role="img" aria-label={`ผลระดับ ${evalResult.level}`}>
                    {evalResult.emoji}
                  </span>
                  <div>
                    <p className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                      คะแนนประเมิน: {evalResult.totalScore} / {evalResult.maxScore} คะแนน
                    </p>
                    <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                      {evalResult.title}
                    </h2>
                  </div>
                </div>

                {/* Visual Gauge Bar */}
                <div className="mt-4">
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
                    <div
                      className={`h-full transition-all duration-300 ${
                        evalResult.level === 'urgent'
                          ? 'bg-red-600'
                          : evalResult.level === 'moderate'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                      }`}
                      style={{
                        width: `${Math.max(8, Math.round((evalResult.totalScore / evalResult.maxScore) * 100))}%`,
                      }}
                    />
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {evalResult.summary}
                </p>

                <div className="mt-4 border-t border-slate-200/70 pt-4 dark:border-slate-700/70">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">คำแนะนำตามผลการประเมิน</p>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                    {evalResult.recommendations.map((rec, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400" />
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {evalMessage && (
                  <p className="mt-4 flex items-center gap-1.5 text-xs font-medium text-teal-900 dark:text-teal-200">
                    {!isOnline && <WifiOff className="h-3.5 w-3.5" />}
                    <span>{evalMessage}</span>
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => onStartRequestWithReason(evalResult.suggestedReasonId)}
                  className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  <span>ดำเนินการยื่นคำร้องตามคำแนะนำนี้</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center dark:border-slate-800 dark:bg-slate-900">
                <ClipboardCheck className="mx-auto h-10 w-10 text-teal-700 dark:text-teal-400" />
                <h2 className="mt-3 text-base font-bold text-slate-900 dark:text-white">
                  ผลลัพธ์การแปลผลอัตโนมัติ
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  เลือกคำตอบทางด้านซ้ายและกด "แปลผลอัตโนมัติ" เพื่อดูระดับความเร่งด่วน (🟢 / 🟡 / 🔴) พร้อมคำแนะนำ
                </p>
              </div>
            )}

            {/* Recent Evaluations List */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                ประวัติการประเมินล่าสุด (ซิงค์ Google Sheets)
              </h3>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {evalHistory.slice(0, 4).map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-lg shrink-0">{ev.emoji}</span>
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900 dark:text-white">
                          {ev.respondentName}
                        </p>
                        <p className="truncate text-slate-500 dark:text-slate-400">{ev.title}</p>
                      </div>
                    </div>
                    <span className="font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300 shrink-0">
                      {ev.totalScore}/{ev.maxScore}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Part 2: Satisfaction Dashboard & Survey */}
      <section className="space-y-6 border-t border-slate-200 pt-8 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900 dark:text-white">
              <BarChart3 className="h-5 w-5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
              <span>Dashboard สถิติความพึงพอใจในการใช้งาน</span>
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              ประเมินความพึงพอใจของระบบขอประวัติการรักษา พร้อมแสดงสถิติรวมแบบเรียลไทม์
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Analytics Dashboard */}
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
            {satStats ? (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                    <p className="text-xs text-slate-500 dark:text-slate-400">คะแนนเฉลี่ยรวม</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-teal-800 dark:text-teal-300">
                      {satStats.averageOverall.toFixed(2)} / 5.00
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                    <p className="text-xs text-slate-500 dark:text-slate-400">ผู้ตอบแบบประเมิน</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {satStats.totalResponses} คน
                    </p>
                  </div>
                  <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:col-span-1">
                    <p className="text-xs text-slate-500 dark:text-slate-400">ความเชื่อมั่น PDPA</p>
                    <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                      {satStats.averageSecurityTrust.toFixed(2)} / 5
                    </p>
                  </div>
                </div>

                {/* Star Distribution Bars */}
                <div className="space-y-2.5 pt-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    สัดส่วนคะแนนความพึงพอใจ (1–5 ดาว)
                  </h3>
                  {([5, 4, 3, 2, 1] as const).map((star) => {
                    const count = satStats.ratingDistribution[star] || 0;
                    const pct =
                      satStats.totalResponses > 0
                        ? Math.round((count / satStats.totalResponses) * 100)
                        : 0;
                    return (
                      <div key={star} className="flex items-center gap-3 text-xs">
                        <span className="w-12 font-mono font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                          {star} ดาว
                        </span>
                        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-teal-700 dark:bg-teal-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-16 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                          {count} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Dimension Averages */}
                <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs dark:border-slate-800 sm:grid-cols-4">
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">ความสะดวก</p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {satStats.averageEaseOfUse.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">ความรวดเร็ว</p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {satStats.averageSpeed.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">ความชัดเจน</p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {satStats.averageClarity.toFixed(2)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500 dark:text-slate-400">ความปลอดภัย</p>
                    <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {satStats.averageSecurityTrust.toFixed(2)}
                    </p>
                  </div>
                </div>

                {/* Recent Feedback */}
                <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">ความคิดเห็นล่าสุด</p>
                  <div className="mt-2 space-y-2">
                    {satStats.recentComments.slice(0, 3).map((c) => (
                      <div
                        key={c.id}
                        className="rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/50"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                          <span>{c.respondentName}</span>
                          <span className="font-mono tabular-nums text-amber-600 dark:text-amber-400">
                            ★ {c.overall}/5
                          </span>
                        </div>
                        {c.comment && (
                          <p className="mt-1 text-slate-600 dark:text-slate-300">{c.comment}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">กำลังโหลดสถิติความพึงพอใจ...</p>
            )}
          </div>

          {/* Satisfaction Submission Form */}
          <form
            onSubmit={handleSatisfactionSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              ส่งแบบประเมินความพึงพอใจ
            </h3>

            <div>
              <label htmlFor="sat-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                ชื่อผู้ประเมิน
              </label>
              <input
                id="sat-name"
                type="text"
                value={satName}
                onChange={(e) => setSatName(e.target.value)}
                placeholder="ชื่อ-นามสกุล หรือ นามแฝง"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="space-y-3">
              {RATING_LABELS.map((item) => (
                <div key={item.key} className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    {item.label}
                  </span>
                  <div className="flex items-center gap-1" role="group" aria-label={item.label}>
                    {[1, 2, 3, 4, 5].map((score) => {
                      const active = satScores[item.key] >= score;
                      return (
                        <button
                          key={score}
                          type="button"
                          onClick={() =>
                            setSatScores((prev) => ({ ...prev, [item.key]: score }))
                          }
                          aria-label={`${item.label} ${score} คะแนน`}
                          className="p-1 focus-visible:outline-2 focus-visible:outline-teal-600"
                        >
                          <Star
                            className={`h-5 w-5 ${
                              active
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="sat-comment" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                ข้อเสนอแนะเพิ่มเติม
              </label>
              <textarea
                id="sat-comment"
                rows={3}
                value={satComment}
                onChange={(e) => setSatComment(e.target.value)}
                placeholder="ข้อเสนอแนะเพื่อพัฒนาบริการ..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            {satBanner && (
              <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                {satBanner}
              </p>
            )}

            <button
              type="submit"
              disabled={submittingSat}
              className="inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-600"
            >
              {submittingSat ? 'กำลังบันทึก...' : 'ส่งคะแนนความพึงพอใจ'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};
