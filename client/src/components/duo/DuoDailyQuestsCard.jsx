import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Flame, Gift, Sparkles, Target, Trophy, Video, Zap } from 'lucide-react';
import { playDewNotificationSound } from '../../utils/dewNotificationSounds';
import { dewSound } from '../../utils/dewSound';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import { vnTodayKey } from '../../utils/dailyPractice';
import dailyPracticeApi from '../../services/dailyPracticeApi';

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
  claimedQuestIds,
  onQuestClaimed,
  onOpenPractice,
  dewdropStyle,
  compact = false,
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
  const hasServerClaimed = Array.isArray(claimedQuestIds);
  const [claimedIds, setClaimedIds] = useState(() => (hasServerClaimed ? claimedQuestIds.map(String) : readClaimedQuestIds(todayKey)));
  const [claimingId, setClaimingId] = useState('');
  const [claimError, setClaimError] = useState('');
  const [recentClaim, setRecentClaim] = useState(null);

  useEffect(() => {
    if (Array.isArray(claimedQuestIds)) {
      const next = claimedQuestIds.map(String);
      setClaimedIds(next);
      writeClaimedQuestIds(todayKey, next);
    } else {
      setClaimedIds(readClaimedQuestIds(todayKey));
    }
  }, [claimedQuestIds, todayKey]);

  useEffect(() => {
    if (!recentClaim) return undefined;
    const t = window.setTimeout(() => setRecentClaim(null), 2800);
    return () => window.clearTimeout(t);
  }, [recentClaim]);

  const claimQuestChest = async (quest) => {
    if (!quest || claimingId || claimedIds.includes(quest.id)) return;
    setClaimError('');
    setClaimingId(quest.id);
    try {
      const res = await dailyPracticeApi.student.claimDailyQuest(quest.id);
      const next = Array.isArray(res?.claimedDailyQuestIds)
        ? res.claimedDailyQuestIds.map(String)
        : [...new Set([...claimedIds, quest.id])];
      setClaimedIds(next);
      writeClaimedQuestIds(todayKey, next);
      const grantedXp = Number(res?.xp) || 0;
      if (grantedXp > 0) {
        setRecentClaim({ id: quest.id, xp: grantedXp });
        dewSound.victory();
        triggerDewHaptic('complete');
      }
      onQuestClaimed?.(res);
    } catch (err) {
      setClaimError(err?.message || 'Chưa thể mở rương lúc này. Vui lòng thử lại.');
    } finally {
      setClaimingId('');
    }
  };

  const allQuestsClaimed = resolvedQuests.length > 0
    && resolvedQuests.every((q) => q.current >= q.target && claimedIds.includes(q.id));
  const unclaimedQuests = resolvedQuests.filter((q) => q.current >= q.target && !claimedIds.includes(q.id));
  const unclaimedXp = unclaimedQuests.reduce((sum, q) => sum + (Number(q.rewardXp) || 0), 0);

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

  if (compact) {
    const stripToneCls = unclaimedQuests.length > 0
      ? 'border-amber-200/85 bg-gradient-to-r from-amber-50/90 via-[#FEF9C3]/65 to-emerald-50/75'
      : allQuestsClaimed
        ? 'border-emerald-200/80 bg-emerald-50/80'
        : 'border-slate-100 bg-slate-50/85';
    return (
      <section className={isDewdrop
        ? 'dew-app-card dew-app-card--emerald flex min-w-0 flex-col gap-3 p-4'
        : 'flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm'}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Target size={17} className="shrink-0 text-slate-700" aria-hidden="true" />
            <h3 className={isDewdrop ? 'text-[15px] font-extrabold leading-tight text-slate-900' : 'text-base font-black leading-tight text-slate-900'}>
              Nhiệm vụ hôm nay
            </h3>
          </div>
          <span
            className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
              completedCount >= resolvedQuests.length
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200/80 bg-slate-100 text-slate-700'
            }`}
          >
            {completedCount}/{resolvedQuests.length} xong
          </span>
        </div>

        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 ${stripToneCls}`}>
          <div className="min-w-[8rem] flex-1">
            <p className={`text-[12.5px] font-extrabold leading-snug ${unclaimedQuests.length > 0 ? 'text-amber-950' : 'text-slate-900'}`}>
              {unclaimedQuests.length > 0
                ? `${unclaimedQuests.length} rương thưởng (+${unclaimedXp} XP)`
                : allQuestsClaimed
                  ? 'Đã nhận toàn bộ thưởng hôm nay'
                  : 'Nhận thêm XP từ nhiệm vụ ngày'}
            </p>
            <p className="mt-0.5 text-[11px] font-medium leading-snug text-slate-500">
              {unclaimedQuests.length > 0
                ? 'Chờ mở tại trang Luyện tập'
                : allQuestsClaimed
                  ? 'Hoàn thành 3/3 nhiệm vụ hôm nay'
                  : 'Luyện tập & xem video để mở rương'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenPractice?.()}
            className={isDewdrop
              ? (unclaimedQuests.length > 0
                ? 'dew-btn-gold inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold cursor-pointer'
                : 'dew-btn-white inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 px-3.5 py-1.5 text-xs font-extrabold cursor-pointer')
              : (unclaimedQuests.length > 0
                ? 'inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-extrabold text-amber-900 transition hover:bg-amber-100 cursor-pointer'
                : 'inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-extrabold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 cursor-pointer')}
          >
            {unclaimedQuests.length > 0 ? (
              <>
                <Gift size={13} aria-hidden="true" />
                <span>Mở ngay</span>
              </>
            ) : (
              <>
                <span>Luyện tập</span>
                <ArrowRight size={13} aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </section>
    );
  }

  if (isDewdrop) {
    return (
      <section className="dew-app-card dew-app-card--emerald flex min-w-0 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target size={18} className="shrink-0 text-slate-700" aria-hidden="true" />
            <h3 className="text-[15px] font-extrabold text-slate-900">Nhiệm vụ hôm nay</h3>
          </div>
          <span className="rounded-full bg-slate-100/90 border border-white px-3 py-1 text-xs font-extrabold text-slate-700 shadow-2xs">
            {completedCount}/{resolvedQuests.length} xong
          </span>
        </div>
        {recentClaim ? (
          <div className="dp-pop flex items-center justify-center gap-1.5 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 via-[#FEF9C3] to-emerald-50 px-3 py-2 text-xs font-extrabold text-amber-900 shadow-xs">
            <Sparkles size={14} className="text-amber-500" aria-hidden="true" />
            <span>Đã cộng +{recentClaim.xp} XP học tập!</span>
          </div>
        ) : null}
        {claimError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
            {claimError}
          </div>
        ) : null}
        <ul className="space-y-2.5">
          {resolvedQuests.map((quest) => {
            const isDone = quest.current >= quest.target;
            const isClaimed = isDone && claimedIds.includes(quest.id);
            const isClaiming = claimingId === quest.id;
            const canClaim = isDone && !isClaimed;
            const pct = Math.min(100, Math.round((quest.current / quest.target) * 100));
            return (
              <li key={quest.id}>
                <button
                  type="button"
                  disabled={Boolean(claimingId)}
                  onClick={() => {
                    if (canClaim) {
                      void claimQuestChest(quest);
                    } else {
                      onOpenPractice?.();
                    }
                  }}
                  className={`w-full rounded-2xl backdrop-blur-md border px-4 py-2.5 flex items-center justify-between gap-3 text-left shadow-[0_4px_12px_-6px_rgba(15,23,42,0.08),inset_0_1px_0_#fff] transition hover:border-slate-300 cursor-pointer disabled:opacity-70 ${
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
                        {isClaiming
                          ? 'Đang nhận...'
                          : canClaim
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
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-slate-100">
            <Target size={18} className="text-slate-700" aria-hidden="true" />
          </span>
          <h3 className="text-base font-black text-slate-900">Nhiệm vụ hôm nay</h3>
        </div>
        <span className="rounded-xl bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-600">
          {completedCount}/{resolvedQuests.length} xong
        </span>
      </div>
      {recentClaim ? (
        <div className="dp-pop flex items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900">
          <Sparkles size={14} className="text-amber-500" aria-hidden="true" />
          <span>Đã cộng +{recentClaim.xp} XP học tập!</span>
        </div>
      ) : null}
      {claimError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
          {claimError}
        </div>
      ) : null}
      <ul className="space-y-2.5">
        {resolvedQuests.map((quest) => {
          const isDone = quest.current >= quest.target;
          const isClaimed = isDone && claimedIds.includes(quest.id);
          const isClaiming = claimingId === quest.id;
          const canClaim = isDone && !isClaimed;
          const pct = Math.min(100, Math.round((quest.current / quest.target) * 100));
          return (
            <li key={quest.id}>
              <button
                type="button"
                disabled={Boolean(claimingId)}
                onClick={() => {
                  if (canClaim) void claimQuestChest(quest);
                  else onOpenPractice?.();
                }}
                className={`duo-pressable flex w-full items-center gap-2.5 rounded-2xl p-2.5 text-left transition hover:brightness-[0.99] cursor-pointer disabled:opacity-70 ${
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
                    <span>{isClaiming ? 'Đang nhận...' : canClaim ? `Mở rương +${quest.rewardXp}` : isClaimed ? `Đã nhận +${quest.rewardXp}` : `+${quest.rewardXp}`}</span>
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
