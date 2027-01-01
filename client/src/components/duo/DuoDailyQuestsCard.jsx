import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Flame, Gift, Sparkles, Target, Trophy, Video, Zap } from 'lucide-react';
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

function QuestIcon({ quest }) {
  if (quest.icon === 'lightning') return <Zap size={16} color="#D97706" fill="#F59E0B" aria-hidden="true" />;
  if (quest.icon === 'video') return <Video size={16} color="#2563EB" aria-hidden="true" />;
  return <Flame size={16} color="#EA580C" fill="#FB923C" aria-hidden="true" />;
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
                  className={`w-full rounded-[18px] backdrop-blur-md border px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition hover:border-slate-300 cursor-pointer disabled:opacity-70 ${
                    canClaim
                      ? 'bg-[#FFFBEB] border-[#FCD34D] ring-1 ring-amber-200'
                      : isDone
                        ? 'bg-[#F0FDF4] border-[#BBF7D0]'
                        : 'bg-[#FFFFFF]/90 border-[#E2E8F0]'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                        isDone ? 'border-[#86EFAC] bg-[#DCFCE7]' : 'border-[#E2E8F0] bg-white'
                      }`}
                    >
                      <QuestIcon quest={quest} />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`line-clamp-2 text-[13px] font-bold leading-snug ${isDone ? 'text-[#166534] dark:text-emerald-200' : 'text-[#1E293B]'}`}>
                          {quest.title}
                        </span>
                        <span className={`shrink-0 text-xs font-extrabold tabular-nums ${isDone ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
                          {Math.min(quest.current, quest.target)}/{quest.target}
                        </span>
                      </div>
                      <span className="block h-[7px] w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                        <span
                          className={`block h-full rounded-full transition-all duration-300 ${isDone ? 'bg-[#16A34A]' : 'bg-red-600'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                    </div>
                  </div>
                  {quest.rewardXp ? (
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-[10px] px-2 py-1 text-[11px] font-black border ${
                        canClaim
                          ? 'animate-bounce bg-[#FDE047] text-[#78350F] border-[#F59E0B]'
                          : isClaimed
                            ? 'bg-[#DCFCE7] text-[#15803D] border-[#DCFCE7] dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/40'
                            : 'bg-[#FEF3C7] text-[#92400E] border-[#FEF3C7] dark:bg-amber-500/15'
                      }`}
                    >
                      <Gift size={12} color={canClaim ? '#78350F' : isClaimed ? '#16A34A' : '#D97706'} aria-hidden="true" />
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
          <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-[#F1F5F9]">
            <Target size={18} className="text-[#334155]" aria-hidden="true" />
          </span>
          <h3 className="text-base font-black text-slate-900">Nhiệm vụ hôm nay</h3>
        </div>
        <span className="rounded-xl bg-[#F1F5F9] px-2.5 py-1 text-xs font-extrabold text-[#334155]">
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
                className={`duo-pressable flex w-full items-center gap-2.5 rounded-2xl border p-2.5 text-left transition hover:brightness-[0.99] cursor-pointer disabled:opacity-70 ${
                  canClaim
                    ? '!border-[#FCD34D] bg-[#FFFBEB]'
                    : isDone
                      ? '!border-[#BBF7D0] bg-[#F0FDF4]'
                      : '!border-[#F1F5F9] bg-[#F8FAFC]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                    isDone ? 'border-[#86EFAC] bg-[#DCFCE7]' : 'border-[#E2E8F0] bg-white'
                  }`}
                >
                  <QuestIcon quest={quest} />
                </span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className={`line-clamp-2 text-[13px] font-bold leading-snug ${isDone ? 'text-[#166534] dark:text-emerald-200' : 'text-[#1E293B]'}`}>
                      {quest.title}
                    </span>
                    <span className={`shrink-0 text-xs font-extrabold tabular-nums ${isDone ? 'text-[#15803D]' : 'text-[#64748B]'}`}>
                      {Math.min(quest.current, quest.target)}/{quest.target}
                    </span>
                  </span>
                  <span className="block h-[7px] overflow-hidden rounded-full bg-[#E2E8F0]">
                    <span
                      className={`block h-full rounded-full transition-all duration-300 ${isDone ? 'bg-[#16A34A]' : 'bg-red-600'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </span>
                {quest.rewardXp ? (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-[10px] px-2 py-1 text-[11px] font-black ${
                      canClaim
                        ? 'animate-bounce border border-[#F59E0B] bg-[#FDE047] text-[#78350F]'
                        : isClaimed
                          ? 'bg-[#DCFCE7] text-[#15803D] dark:bg-emerald-500/20 dark:text-emerald-200'
                          : 'bg-[#FEF3C7] text-[#92400E] dark:bg-amber-500/15'
                    }`}
                  >
                    <Gift size={13} color={canClaim ? '#78350F' : isClaimed ? '#16A34A' : '#D97706'} aria-hidden="true" />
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
