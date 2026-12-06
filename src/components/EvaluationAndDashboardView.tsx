import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Smile, WifiOff } from 'lucide-react';
import {
  getSatisfactionEmoji,
  PHICHIT_HOSPITAL_INFO,
  SATISFACTION_EMOJI_SCALE,
} from '../shared/medicalRules';
import type { AppLanguage, MemberProfile, SatisfactionDashboardStats } from '../shared/types';
import { enqueueOfflineItem } from '../utils/offlineQueue';

interface EvaluationAndDashboardViewProps {
  language: AppLanguage;
  currentMember: MemberProfile | null;
  authToken: string | null;
  isOnline: boolean;
  onOfflineQueueChange: () => void;
}

const RATING_DIMENSIONS = [
  {
    key: 'easeOfUse',
    label: '1. ความสะดวกในการใช้งานเว็บไซต์',
    labelEn: '1. Website Ease of Use',
  },
  {
    key: 'speed',
    label: '2. ความรวดเร็วในการยื่นคำร้องและติดตามผล',
    labelEn: '2. Submission & Tracking Speed',
  },
  {
    key: 'clarity',
    label: '3. ความชัดเจนของแบบฟอร์มและคำแนะนำ',
    labelEn: '3. Form & Guide Clarity',
  },
  {
    key: 'securityTrust',
    label: '4. ความเชื่อมั่นด้านความปลอดภัยข้อมูล (PDPA)',
    labelEn: '4. Data Security & PDPA Trust',
  },
  {
    key: 'overall',
    label: '5. ความพึงพอใจโดยรวมต่อบริการ รพ.พิจิตร',
    labelEn: '5. Overall Service Satisfaction',
  },
] as const;

export const EvaluationAndDashboardView: React.FC<EvaluationAndDashboardViewProps> = ({
  language,
  currentMember,
  authToken,
  isOnline,
  onOfflineQueueChange,
}) => {
  const isEn = language === 'en';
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

  const loadStats = useCallback(async () => {
    try {
      const satRes = await fetch('/api/satisfaction/stats');
      if (satRes.ok) {
        const satData = (await satRes.json()) as { stats: SatisfactionDashboardStats };
        setSatStats(satData.stats);
      }
    } catch {
      // Offline resilient: keep current state
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (currentMember) {
      setSatName((p) => p || currentMember.fullName);
    }
  }, [currentMember]);

  const handleSatisfactionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSatBanner(null);
    const payload = {
      respondentName: satName.trim() || (isEn ? 'Service User' : 'ผู้รับบริการ'),
      ...satScores,
      comment: satComment.trim(),
    };

    if (!isOnline) {
      enqueueOfflineItem({
        type: 'satisfaction',
        endpoint: '/api/satisfaction',
        payload,
        label: isEn
          ? `Satisfaction rating by ${payload.respondentName}`
          : `แบบประเมินความพึงพอใจของ ${payload.respondentName}`,
      });
      onOfflineQueueChange();
      setSatBanner(
        isEn
          ? 'Saved satisfaction score to offline queue. It will sync to Google Sheets once online.'
          : 'บันทึกคะแนนความพึงพอใจในคิวออฟไลน์แล้ว ระบบจะบันทึกลง Google Sheets ทันทีเมื่อออนไลน์'
      );
      return;
    }

    setSubmittingSat(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/satisfaction', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { stats: SatisfactionDashboardStats };
        setSatStats(data.stats);
        setSatComment('');
        setSatBanner(
          isEn
            ? 'Thank you for your feedback! Your score has been saved and synced to Google Sheets.'
            : 'ขอบคุณสำหรับคะแนนความพึงพอใจ ข้อมูลถูกบันทึกในระบบและซิงค์ลง Google Sheets แล้ว'
        );
      }
    } finally {
      setSubmittingSat(false);
    }
  };

  const overallEmoji = getSatisfactionEmoji(satScores.overall);
  const avgEmoji = satStats ? getSatisfactionEmoji(satStats.averageOverall) : null;

  return (
    <div className="space-y-8">
      <div className="border-b border-emerald-200 pb-4 dark:border-slate-800">
        <h1 className="flex items-center gap-2.5 text-2xl font-bold text-slate-900 dark:text-white">
          <Smile className="h-6 w-6 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
          <span>
            {isEn
              ? '1–5 Emoji Service Satisfaction Rating'
              : 'ระบบประเมินความพึงพอใจ 1–5 ระดับ พร้อม Emoji'}
          </span>
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {isEn ? PHICHIT_HOSPITAL_INFO.nameEn : PHICHIT_HOSPITAL_INFO.name} ·{' '}
          {isEn
            ? 'Select an Emoji score (1–5) for each aspect to update the live dashboard and Google Sheets.'
            : 'เลือก Emoji ให้คะแนนความพึงพอใจ 1–5 ในแต่ละด้าน พร้อมอัปเดต Dashboard และบันทึกลง Google Sheets อัตโนมัติ'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: 1-5 Emoji Satisfaction Form */}
        <form
          onSubmit={handleSatisfactionSubmit}
          className="space-y-5 rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900 lg:col-span-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
            <div className="flex items-center gap-3">
              <span
                className="text-4xl"
                role="img"
                aria-label={isEn ? overallEmoji.labelEn : overallEmoji.label}
              >
                {overallEmoji.emoji}
              </span>
              <div>
                <p className="text-xs font-medium text-emerald-900 dark:text-emerald-300">
                  {isEn ? 'Selected Overall Rating' : 'ระดับความพึงพอใจโดยรวมที่เลือก'}
                </p>
                <p className="text-base font-bold text-emerald-950 dark:text-white">
                  {overallEmoji.score}/5 — {isEn ? overallEmoji.labelEn : overallEmoji.label}
                </p>
              </div>
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-300">
              {isEn ? overallEmoji.descriptionEn : overallEmoji.description}
            </span>
          </div>

          <div>
            <label htmlFor="sat-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              {isEn ? 'Respondent Name' : 'ชื่อผู้ประเมิน'}
            </label>
            <input
              id="sat-name"
              type="text"
              value={satName}
              onChange={(e) => setSatName(e.target.value)}
              placeholder={isEn ? 'Enter your name or alias' : 'ระบุชื่อ-นามสกุล หรือ นามแฝง'}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {/* Emoji Rating Matrix 1-5 */}
          <div className="space-y-4">
            {RATING_DIMENSIONS.map((dim) => {
              const selectedScore = satScores[dim.key];
              const dimLabel = isEn ? dim.labelEn : dim.label;
              return (
                <fieldset
                  key={dim.key}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <legend className="px-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                    {dimLabel}
                  </legend>
                  <div className="mt-2 grid grid-cols-5 gap-2" role="radiogroup" aria-label={dimLabel}>
                    {SATISFACTION_EMOJI_SCALE.map((item) => {
                      const active = selectedScore === item.score;
                      const scoreLabel = isEn ? item.labelEn : item.label;
                      return (
                        <button
                          key={item.score}
                          type="button"
                          onClick={() =>
                            setSatScores((prev) => ({ ...prev, [dim.key]: item.score }))
                          }
                          aria-label={`${dimLabel} ${item.score} ${scoreLabel}`}
                          aria-pressed={active}
                          className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border p-1.5 text-center transition-all ${
                            active
                              ? 'border-[#006837] bg-emerald-50 ring-2 ring-[#006837]/20 dark:border-emerald-400 dark:bg-emerald-950/60'
                              : 'border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 dark:border-slate-700 dark:bg-slate-900'
                          }`}
                        >
                          <span className="text-2xl leading-none" role="img" aria-hidden="true">
                            {item.emoji}
                          </span>
                          <span className="font-mono text-[11px] font-bold tabular-nums text-slate-900 dark:text-white">
                            {item.score}
                          </span>
                          <span className="hidden text-[10px] leading-tight text-slate-600 dark:text-slate-300 sm:block">
                            {scoreLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>

          <div>
            <label htmlFor="sat-comment" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              {isEn
                ? 'Additional Suggestions for Phichit Hospital'
                : 'ข้อเสนอแนะเพิ่มเติมเพื่อพัฒนาบริการ โรงพยาบาลพิจิตร'}
            </label>
            <textarea
              id="sat-comment"
              rows={3}
              value={satComment}
              onChange={(e) => setSatComment(e.target.value)}
              placeholder={isEn ? 'Share your feedback or suggestions...' : 'พิมพ์ความคิดเห็นหรือข้อเสนอแนะ...'}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {satBanner && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
            >
              {!isOnline ? (
                <WifiOff className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{satBanner}</span>
            </p>
          )}

          <button
            type="submit"
            disabled={submittingSat}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#006837] px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600"
          >
            <span>
              {submittingSat
                ? isEn
                  ? 'Saving Score...'
                  : 'กำลังบันทึกคะแนน...'
                : isEn
                  ? 'Submit Satisfaction Score (1–5 Emoji)'
                  : 'ส่งคะแนนความพึงพอใจ (1–5 Emoji)'}
            </span>
          </button>
        </form>

        {/* Right: Live Emoji Satisfaction Analytics Dashboard */}
        <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-white">
              <BarChart3 className="h-5 w-5 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
              <span>
                {isEn ? 'Service Satisfaction Dashboard' : 'Dashboard สถิติความพึงพอใจผู้รับบริการ'}
              </span>
            </h2>
            {avgEmoji && (
              <span
                className="text-2xl"
                role="img"
                aria-label={isEn ? avgEmoji.labelEn : avgEmoji.label}
              >
                {avgEmoji.emoji}
              </span>
            )}
          </div>

          {satStats ? (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <p className="text-xs text-emerald-900 dark:text-emerald-300">
                    {isEn ? 'Overall Average' : 'คะแนนเฉลี่ยรวม'}
                  </p>
                  <p className="mt-1 whitespace-nowrap font-mono text-2xl font-bold tabular-nums text-[#006837] dark:text-emerald-300">
                    {satStats.averageOverall.toFixed(2)}{' '}
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">/ 5.00</span>
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? 'Total Responses' : 'ผู้ตอบแบบประเมิน'}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {satStats.totalResponses} {isEn ? '' : 'คน'}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50 sm:col-span-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? 'Average Mood' : 'ผลประเมินเฉลี่ย'}
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {avgEmoji ? `${avgEmoji.emoji} ${isEn ? avgEmoji.labelEn : avgEmoji.label}` : '-'}
                  </p>
                </div>
              </div>

              {/* 1-5 Emoji Distribution Bars */}
              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {isEn ? 'Rating Distribution by Emoji (1–5)' : 'สัดส่วนคะแนนความพึงพอใจตาม Emoji (1–5)'}
                </h3>
                {([5, 4, 3, 2, 1] as const).map((score) => {
                  const emojiItem = getSatisfactionEmoji(score);
                  const count = satStats.ratingDistribution[score] || 0;
                  const pct =
                    satStats.totalResponses > 0
                      ? Math.round((count / satStats.totalResponses) * 100)
                      : 0;
                  return (
                    <div key={score} className="flex items-center gap-3 text-xs">
                      <span className="flex w-28 items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 shrink-0">
                        <span className="text-base" role="img" aria-hidden="true">
                          {emojiItem.emoji}
                        </span>
                        <span className="font-mono font-bold tabular-nums">{score}</span>
                        <span className="truncate">{isEn ? emojiItem.labelEn : emojiItem.label}</span>
                      </span>
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-[#006837] transition-all duration-300 dark:bg-emerald-500"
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
                  <p className="text-slate-500 dark:text-slate-400">{isEn ? 'Ease' : 'ความสะดวก'}</p>
                  <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {getSatisfactionEmoji(satStats.averageEaseOfUse).emoji} {satStats.averageEaseOfUse.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">{isEn ? 'Speed' : 'ความรวดเร็ว'}</p>
                  <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {getSatisfactionEmoji(satStats.averageSpeed).emoji} {satStats.averageSpeed.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">{isEn ? 'Clarity' : 'ความชัดเจน'}</p>
                  <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {getSatisfactionEmoji(satStats.averageClarity).emoji} {satStats.averageClarity.toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500 dark:text-slate-400">{isEn ? 'Security' : 'ความปลอดภัย'}</p>
                  <p className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                    {getSatisfactionEmoji(satStats.averageSecurityTrust).emoji} {satStats.averageSecurityTrust.toFixed(2)}
                  </p>
                </div>
              </div>

              {/* Recent Feedback */}
              <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  {isEn ? 'Recent User Feedback' : 'ความคิดเห็นผู้รับบริการล่าสุด'}
                </p>
                <div className="mt-2.5 space-y-2">
                  {satStats.recentComments.slice(0, 5).map((c) => {
                    const cEmoji = getSatisfactionEmoji(c.overall);
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                          <span>{c.respondentName}</span>
                          <span className="font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
                            {cEmoji.emoji} {c.overall}/5 ({isEn ? cEmoji.labelEn : cEmoji.label})
                          </span>
                        </div>
                        {c.comment && (
                          <p className="mt-1 text-slate-600 dark:text-slate-300">{c.comment}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">
              {isEn ? 'Loading satisfaction statistics...' : 'กำลังโหลดสถิติความพึงพอใจ...'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

