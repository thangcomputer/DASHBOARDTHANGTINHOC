import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flame, Gift, Sparkles, Target, Trophy, Video, Zap } from 'lucide-react';
import { playDewNotificationSound } from '../../utils/dewNotificationSounds';
import { dewSound } from '../../utils/dewSound';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import { vnTodayKey } from '../../utils/dailyPractice';

const QUEST_CHEST_PREFIX = 'dew_daily_quest_chests:';

function readClaimedQuestIds(todayKey) {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(`${QUEST_CHEST_PREFIX}${todayKey}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function writeClaimedQuestIds(todayKey, ids) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(`${QUEST_CHEST_PREFIX}${todayKey}`, JSON.stringify(ids));
  } catch { /* ignore */ }
}

function QuestIcon({ quest, isDone }) {
  if (isDone) return <Check size={16} color="#FFFFFF" strokeWidth={3} aria-hidden="true" />;
  if (quest.icon === 'lightning') return <Zap size={16} className="text-amber-600" fill="#F59E0B" aria-hidden="true" />;
  if (quest.icon === 'video') return <Video size={16} className="text-blue-600" aria-hidden="true" />;
  return <Flame size={16} className="text-orange-600" fill="#FB923C" aria-hidden="true" />;
}

export function DuoDailyQuestsCard({
  quests,
  todayAnswers = 0,
  todayVideos = 0,
  todayXp = 0,
  onOpenPractice,
  dewdropStyle,
}) {
  const isDewdrop = dewdropStyle ?? (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student'));
  const resolvedQuests = useMemo(() => quests || [
    {
      id: 'quiz',
      icon: 'lightning',
      title: 'Luyện 10 câu trắc nghiệm',
      current: todayAnswers,
      target: 10,
      unit: 'câu',
      rewardXp: 20,
    },
    {
      id: 'video',
      icon: 'video',
      title: 'Xem 1 video bài học',
      current: todayVideos,
      target: 1,
      unit: 'video',
      rewardXp: 15,
    },
    {
      id: 'xp',
      icon: 'flame',
      title: 'Kiếm 50 XP trong ngày',
      current: Math.min(50, todayXp),
      target: 50,
      unit: 'XP',
      rewardXp: 25,
    },
  ], [quests, todayAnswers, todayVideos, todayXp]);

  const completedCount = resolvedQuests.filter((q) => q.current >= q.target).length;
  const prevCompletedRef = useRef(null);
  const todayKey = vnTodayKey();
  const [claimedIds, setClaimedIds] = useState(() => readClaimedQuestIds(todayKey));
  const [recentClaim, setRecentClaim] = useState(null);

  useEffect(() => {
    setClaimedIds(readClaimedQuestIds(todayKey));
  }, [todayKey]);

  useEffect(() => {
    if (!recentClaim) return undefined;
    const t = window.setTimeout(() => setRecentClaim(null), 2800);
    return () => window.clearTimeout(t);
  }, [recentClaim]);

  const claimQuestChest = (quest) => {
    if (!quest || claimedIds.includes(quest.id)) return;
    const next = [...new Set([...claimedIds, quest.id])];
    setClaimedIds(next);
    writeClaimedQuestIds(todayKey, next);
    setRecentClaim({ id: quest.id, xp: quest.rewardXp || 0 });
    dewSound.victory();
    triggerDewHaptic('complete');
  };

  const allQuestsClaimed = resolvedQuests.length > 0
    && resolvedQuests.every((q) => q.current >= q.target && claimedIds.includes(q.id));

  useEffect(() => {
    if (!isDewdrop) {
      prevCompletedRef.current = completedCount;
      return;
    }
    if (prevCompletedRef.current !== null && completedCount > prevCompletedRef.current) {
      playDewNotificationSound();
    }
    prevCompletedRef.current = completedCount;
  }, [completedCount, isDewdrop]);

  if (isDewdrop) {
    return (
      <section className="dew-app-card dew-app-card--emerald flex min-w-0 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target size={18} className="shrink-0 text-emerald-600" aria-hidden="true" />
            <h3 className="text-[15px] font-extrabold text-slate-900">Nhiệm vụ hôm nay</h3>
          </div>
          <span className="rounded-full bg-slate-100/90 border border-white px-3 py-1 text-xs font-extrabold text-slate-700 shadow-2xs">
            {completedCount}/{resolvedQuests.length} xong
          </span>
        </div>
        {recentClaim ? (
          <div className="dp-pop flex items-center justify-center gap-1.5 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-[#FEF9C3] to-emerald-50 px-3 py-2 text-xs font-extrabold text-amber-900 shadow-xs">
            <Sparkles size={14} className="text-amber-500" aria-hidden="true" />
            <span>Đã mở rương thưởng +{recentClaim.xp} XP!</span>
          </div>
        ) : null}
        <ul className="space-y-2.5">
          {resolvedQuests.map((quest) => {
            const isDone = quest.current >= quest.target;
            const isClaimed = isDone && claimedIds.includes(quest.id);
            const canClaim = isDone && !isClaimed;
            const pct = Math.min(100, Math.round((quest.current / quest.target) * 100));
            return (
              <li key={quest.id}>
                <button
                  type="button"
                  onClick={() => {
                    if (canClaim) {
                      claimQuestChest(quest);
                    } else {
                      onOpenPractice?.();
                    }
                  }}
                  className={`w-full rounded-2xl backdrop-blur-md border px-4 py-2.5 flex items-center justify-between gap-3 text-left shadow-[0_4px_12px_-6px_rgba(15,23,42,0.08),inset_0_1px_0_#fff] transition hover:border-emerald-200 cursor-pointer ${
                    canClaim
                      ? 'bg-gradient-to-r from-amber-50/90 to-emerald-50/85 border-amber-300/90 ring-1 ring-amber-200'
                      : isDone
                        ? 'bg-emerald-50/85 border-emerald-200/80'
                        : 'bg-white/80 border-slate-100 hover:bg-white'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                        isDone ? 'bg-emerald-500 shadow-xs' : 'bg-slate-100/90 border border-white shadow-2xs'
                      }`}
                    >
                      <QuestIcon quest={quest} isDone={isDone} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className={`block truncate text-[13px] font-bold ${isDone ? 'text-emerald-800' : 'text-slate-800'}`}>
                        {quest.title}
                      </span>
                      {quest.current > 0 && !isDone ? (
                        <div className="mt-1 flex items-center gap-2">
                          <span className="block h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/80">
                            <span className="block h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                          </span>
                          <span className="shrink-0 text-[10px] font-extrabold text-slate-500 tabular-nums">
                            {Math.min(quest.current, quest.target)}/{quest.target}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </div>
                  {quest.rewardXp ? (
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black border ${
                        canClaim
                          ? 'animate-bounce bg-gradient-to-b from-[#FEF08A] via-[#FBBF24] to-[#F59E0B] text-amber-950 border-amber-300 shadow-[0_6px_14px_-3px_rgba(245,158,11,0.5)]'
                          : isClaimed
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            : 'bg-gradient-to-b from-[#FEF08A] via-[#FBBF24] to-[#F59E0B] text-amber-950 border-amber-200/80 shadow-[0_4px_10px_-3px_rgba(217,119,6,0.35),inset_0_1.5px_1px_rgba(255,255,255,0.75)]'
                      }`}
                    >
                      <Gift size={12} aria-hidden="true" />
                      <span>
                        {canClaim
                          ? `Mở rương +${quest.rewardXp}`
                          : isClaimed
                            ? `Đã nhận +${quest.rewardXp}`
                            : `+${quest.rewardXp}`}
                      </span>
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
        {allQuestsClaimed ? (
          <div className="flex items-center justify-center gap-1.5 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 text-xs font-black text-emerald-800">
            <Trophy size={14} className="text-amber-500" aria-hidden="true" />
            <span>Hoàn thành 3/3 Nhiệm vụ hôm nay!</span>
          </div>
        ) : null}
      </section>
    );
  }

  return (
    <section className="duo-card flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-emerald-50">
            <Target size={18} className="text-emerald-600" aria-hidden="true" />
          </span>
          <h3 className="text-base font-black text-slate-900">Nhiệm vụ hôm nay</h3>
        </div>
        <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-600">
          {completedCount}/{resolvedQuests.length} xong
        </span>
      </div>
      <ul className="space-y-2.5">
        {resolvedQuests.map((quest) => {
          const isDone = quest.current >= quest.target;
          const isClaimed = isDone && claimedIds.includes(quest.id);
          const canClaim = isDone && !isClaimed;
          const pct = Math.min(100, Math.round((quest.current / quest.target) * 100));
          return (
            <li key={quest.id}>
              <button
                type="button"
                onClick={() => {
                  if (canClaim) claimQuestChest(quest);
                  else onOpenPractice?.();
                }}
                className={`duo-pressable flex w-full items-center gap-2.5 rounded-2xl p-2.5 text-left transition hover:brightness-[0.99] cursor-pointer ${
                  canClaim
                    ? 'border-amber-300 bg-amber-50'
                    : isDone
                      ? 'border-emerald-200 bg-emerald-50'
                      : 'border-slate-100 bg-slate-50'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    isDone ? 'bg-emerald-500' : 'border border-slate-200 bg-white'
                  }`}
                >
                  <QuestIcon quest={quest} isDone={isDone} />
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-[13px] font-bold ${isDone ? 'text-emerald-800' : 'text-slate-800'}`}>
                      {quest.title}
                    </span>
                    <span className="shrink-0 text-xs font-extrabold text-slate-500">
                      {Math.min(quest.current, quest.target)}/{quest.target}
                    </span>
                  </span>
                  <span className="block h-[7px] overflow-hidden rounded-full bg-slate-200">
                    <span
                      className={`block h-full rounded-full ${isDone ? 'bg-emerald-500' : 'bg-amber-400'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </span>
                {quest.rewardXp ? (
                  <span
                    className={`inline-flex shrink-0 items-center gap-0.5 rounded-[10px] px-2 py-1 text-[11px] font-black ${
                      canClaim
                        ? 'animate-bounce bg-amber-200 text-amber-950'
                        : isClaimed
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                    }`}
                  >
                    <Gift size={13} aria-hidden="true" />
                    <span>{canClaim ? `Mở rương +${quest.rewardXp}` : isClaimed ? `Đã nhận +${quest.rewardXp}` : `+${quest.rewardXp}`}</span>
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      {allQuestsClaimed ? (
        <div className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-black text-emerald-800">
          <Trophy size={14} className="text-amber-500" aria-hidden="true" />
          <span>Hoàn thành 3/3 Nhiệm vụ hôm nay!</span>
        </div>
      ) : null}
    </section>
  );
}
