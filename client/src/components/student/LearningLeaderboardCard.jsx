import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Crown, Trophy } from 'lucide-react';
import lessonPracticeApi from '../../services/lessonPracticeApi';
import { DAILY_PRACTICE_STATS_EVENT } from '../../services/dailyPracticeApi';
import { resolveMediaUrl } from '../../services/api';
import { LEARNING_GOAL_CHANGED_EVENT, formatStudyMinutes } from '../../utils/learningGoal';
import RankBadgeIcon from '../dewskill/RankBadgeIcon';

const LEAGUE_TIERS = [
  { key: 'bronze', name: 'Đồng', minMinutes: 0 },
  { key: 'silver', name: 'Bạc', minMinutes: 60 },
  { key: 'gold', name: 'Vàng', minMinutes: 120 },
  { key: 'platinum', name: 'Bạch kim', minMinutes: 210 },
  { key: 'diamond', name: 'Kim cương', minMinutes: 300 },
];

const AVATAR_TONES = [
  'bg-gradient-to-br from-amber-400 to-orange-500 text-white',
  'bg-gradient-to-br from-blue-500 to-indigo-600 text-white',
  'bg-gradient-to-br from-emerald-500 to-teal-600 text-white',
  'bg-gradient-to-br from-violet-500 to-purple-600 text-white',
];

function PodiumOneIcon({ size = 30, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M12 11.5L14.5 15L18 10L21.5 15L24 11.5L22.8 17H13.2L12 11.5Z"
        fill="#FBBF24"
        stroke="#D97706"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="13" y="19" width="10" height="11" rx="2" fill="#FEF3C7" stroke="#D97706" strokeWidth="1.5" />
      <rect x="4" y="24" width="9" height="6" rx="1.5" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" />
      <rect x="23" y="22" width="9" height="8" rx="1.5" fill="#FDE68A" stroke="#D97706" strokeWidth="1.5" />
      <text x="18" y="27.2" textAnchor="middle" fill="#B45309" fontSize="8" fontWeight="800">1</text>
    </svg>
  );
}

function leagueForRow(row) {
  const mins = Number(row?.minutes) || 0;
  const days = Number(row?.goalDays) || 0;
  if (row?.rank === 1 && mins >= 60) return LEAGUE_TIERS[4];
  if (mins >= 300 || days >= 6) return LEAGUE_TIERS[4];
  if (mins >= 210 || days >= 5) return LEAGUE_TIERS[3];
  if (mins >= 120 || days >= 3) return LEAGUE_TIERS[2];
  if (mins >= 60 || days >= 2) return LEAGUE_TIERS[1];
  return LEAGUE_TIERS[0];
}

function formatWeekDay(key) {
  const [, month, day] = String(key || '').split('-');
  return day && month ? `${day}/${month}` : '';
}

function RankBadge({ rank }) {
  if (rank === 1) {
    return (
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-amber-950 shadow-xs text-[11px] font-black">
        <Crown size={13} aria-hidden="true" />
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-slate-200 to-slate-400 text-slate-800 shadow-xs text-[11px] font-black">
        #2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-orange-300 to-orange-500 text-orange-950 shadow-xs text-[11px] font-black">
        #3
      </span>
    );
  }
  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold">
      #{rank}
    </span>
  );
}

function Avatar({ name, avatar, index = 0 }) {
  const [failed, setFailed] = useState(false);
  const initial = String(name || '?').trim().split(/\s+/).pop()?.[0]?.toUpperCase() || '?';
  if (avatar && !failed) {
    return (
      <img
        src={resolveMediaUrl(avatar)}
        alt=""
        onError={() => setFailed(true)}
        className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-white shadow-xs"
      />
    );
  }
  return (
    <span
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-extrabold shadow-xs ${AVATAR_TONES[index % AVATAR_TONES.length]}`}
    >
      {initial}
    </span>
  );
}

function gapMessage(me) {
  if (!me?.rank) return '';
  if (me.rank === 1) return 'Bạn đang dẫn đầu tuần này - giữ vững phong độ nhé!';
  const ahead = me.ahead;
  if (!ahead) return '';
  if (ahead.goalDays > me.goalDays) {
    return `Đạt thêm ${ahead.goalDays - me.goalDays} ngày mục tiêu để vượt #${ahead.rank}.`;
  }
  return `Học thêm ${formatStudyMinutes(ahead.minutes - me.minutes + 1)} để vượt #${ahead.rank}.`;
}

/** Bảng xếp hạng tuần - đồng bộ bố cục & huy hiệu cúp Đồng/Bạc/Vàng/Bạch kim/Kim cương cho cả DewSkill và Học viên Trung tâm. */
export default function LearningLeaderboardCard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    lessonPracticeApi.student.learningLeaderboard()
      .then((res) => { setData(res?.data || null); setError(''); })
      .catch((err) => setError(err.message || 'Không tải được bảng xếp hạng'));
  }, []);

  useEffect(() => {
    load();
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    window.addEventListener(LEARNING_GOAL_CHANGED_EVENT, load);
    window.addEventListener(DAILY_PRACTICE_STATS_EVENT, load);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener(LEARNING_GOAL_CHANGED_EVENT, load);
      window.removeEventListener(DAILY_PRACTICE_STATS_EVENT, load);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  const me = data?.me;
  const top = data?.top || [];
  const meInTop = top.some((row) => row.isMe);
  const myLeague = leagueForRow(me);
  const myTierIdx = Math.max(0, LEAGUE_TIERS.findIndex((t) => t.key === myLeague.key));
  const nextTierIdx = Math.min(LEAGUE_TIERS.length - 1, myTierIdx + 1);
  const nextLeague = LEAGUE_TIERS[nextTierIdx];
  const myMinutes = Number(me?.minutes) || 0;
  const nextTargetMinutes = nextLeague.minMinutes || 60;
  const progressPct = myLeague.key === 'diamond'
    ? 100
    : Math.min(100, Math.round((myMinutes / Math.max(1, nextTargetMinutes)) * 100));

  const subtitle = data
    ? `${formatWeekDay(data.weekStart)} – ${formatWeekDay(data.weekEnd)} · ${data.participants > 0 ? `${data.participants} học viên` : 'Tuần mới'}`
    : 'Đang tải…';

  const progressLabel = myLeague.key === 'diamond'
    ? 'Hạng tối đa'
    : `Lên ${nextLeague.name}: ${myMinutes}/${nextTargetMinutes}p`;

  const footerNotice = (() => {
    if (!data || !top.length || !me) return '';
    if (!me.hasGoal) return 'Đặt mục tiêu học tập để ghi nhận thứ hạng tuần này.';
    if (!me.rank) return 'Hoàn thành 1 bài học để góp mặt trên bảng xếp hạng tuần này.';
    if (meInTop) return gapMessage(me);
    return `Hạng của bạn: #${me.rank} (${me.goalDays} ngày đạt · ${formatStudyMinutes(me.minutes)})${gapMessage(me) ? ` - ${gapMessage(me)}` : ''}`;
  })();

  const handleStartLearning = () => {
    navigate('/student/daily-practice');
  };

  return (
    <section className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 lg:p-5 min-w-0 overflow-hidden">
      {/* ═══════════════════════════════════════════════════════════════════
          1. DESKTOP (>= 1024px) - BỐ CỤC GỌN GÀNG ĐỒNG BỘ DEWSKILL & TRUNG TÂM
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="hidden lg:block">
        <div className="flex items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
          {/* Trái: Cúp + Tiêu đề */}
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-11 h-11 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Trophy size={20} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-900 leading-tight truncate">Bảng xếp hạng tuần</h3>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5 truncate">{subtitle}</p>
            </div>
          </div>

          {/* Phải: Badge hạng hiện tại với huy hiệu SVG */}
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-xs font-bold whitespace-nowrap shrink-0">
            <RankBadgeIcon tier={myLeague.key} size={18} active />
            <span>Hạng {myLeague.name}</span>
          </span>
        </div>

        {/* Thanh 5 bậc hạng huy hiệu SVG kim loại & pha lê (Đồng / Bạc / Vàng / Bạch kim / Kim cương) */}
        <div className="pt-4 pb-3.5 border-b border-slate-100" aria-label="Lộ trình 5 bậc hạng tuần">
          <div className="flex items-center justify-between gap-1">
            {LEAGUE_TIERS.map((tier, idx) => {
              const isCurrent = tier.key === myLeague.key;
              const isPassed = idx < myTierIdx;
              const isLocked = idx > myTierIdx;
              return (
                <div key={tier.key} className="contents">
                  <div
                    className={`flex flex-col items-center shrink-0 ${
                      isLocked ? 'opacity-75 hover:opacity-100 transition' : 'transition'
                    }`}
                  >
                    <div className="flex h-14 items-center justify-center">
                      <div
                        className={`flex items-center justify-center rounded-full transition-all ${
                          isCurrent
                            ? 'w-[52px] h-[52px] ring-2 ring-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.28)] p-1 bg-amber-50/60'
                            : 'w-12 h-12'
                        }`}
                      >
                        <RankBadgeIcon tier={tier.key} size={44} active={isCurrent} />
                      </div>
                    </div>
                    <span
                      className={`mt-1.5 text-[11px] sm:text-xs whitespace-nowrap leading-none ${
                        isCurrent
                          ? 'font-bold text-slate-900'
                          : isPassed
                            ? 'font-semibold text-slate-700'
                            : 'font-semibold text-slate-500'
                      }`}
                    >
                      {tier.name}
                    </span>
                  </div>
                  {idx < LEAGUE_TIERS.length - 1 ? (
                    idx < myTierIdx ? (
                      <span
                        className="h-[2px] flex-1 max-w-[36px] min-w-[10px] rounded-full bg-gradient-to-r from-amber-400 to-amber-500 -mt-5"
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className="h-0 flex-1 max-w-[36px] min-w-[10px] border-t-2 border-dashed border-slate-300/90 -mt-5"
                        aria-hidden="true"
                      />
                    )
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="mt-3.5 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
              {progressLabel}
            </span>
            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {error ? (
          <p className="mt-3 rounded-xl bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">{error}</p>
        ) : null}

        {data && !top.length ? (
          <div className="mt-4 rounded-xl bg-emerald-50/60 border border-emerald-100 px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <PodiumOneIcon size={32} className="shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">Vị trí Top 1 tuần này đang trống</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Hoàn thành 1 bài học để trở thành người dẫn đầu tuần này.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleStartLearning}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              <span>Vào học ngay</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <ol className="mt-4 space-y-2">
            {top.map((row, index) => (
              <li
                key={`${row.rank}-${row.name}`}
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border transition ${
                  row.isMe
                    ? 'bg-emerald-50/75 border-emerald-300/80'
                    : 'bg-white border-slate-100 hover:bg-slate-50/80'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <RankBadge rank={row.rank} />
                  <Avatar name={row.name} avatar={row.avatar} index={index} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-bold text-slate-900 truncate">{row.name}</span>
                      {row.isMe ? (
                        <span className="shrink-0 bg-emerald-600 text-white text-[10.5px] font-semibold px-2 py-0.5 rounded-full">
                          Bạn
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-slate-500 truncate mt-0.5">
                      {row.hoursPerDay ? `Mục tiêu: ${row.hoursPerDay}g/ngày` : `Hạng ${leagueForRow(row).name}`}
                    </p>
                  </div>
                </div>
                <div className="text-right text-xs sm:text-sm tabular-nums whitespace-nowrap shrink-0 text-slate-600">
                  <span>{row.goalDays}/{data?.daysSoFar || 7} ngày</span>
                  <span aria-hidden="true"> · </span>
                  <strong className="font-bold text-emerald-700">{formatStudyMinutes(row.minutes)}</strong>
                </div>
              </li>
            ))}
          </ol>
        )}

        {footerNotice ? (
          <p className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-600">{footerNotice}</p>
        ) : null}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          2. MOBILE (< 1024px) - BỐ CỤC DỌC GỌN GÀNG
         ═══════════════════════════════════════════════════════════════════ */}
      <div className="lg:hidden">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Trophy size={19} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-[15px] font-bold text-slate-900 leading-tight truncate">Bảng xếp hạng tuần</h3>
              <p className="text-xs text-slate-500 tabular-nums mt-0.5 truncate">{subtitle}</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-semibold whitespace-nowrap shrink-0">
            <RankBadgeIcon tier={myLeague.key} size={16} active />
            <span>Hạng {myLeague.name}</span>
          </span>
        </div>

        {/* Lộ trình 5 hạng & tiến độ lên hạng */}
        <div className="mt-3.5 pt-3 border-t border-slate-100">
          <div className="flex items-center justify-between gap-0.5" aria-label="Lộ trình 5 bậc hạng tuần">
            {LEAGUE_TIERS.map((tier, idx) => {
              const isCurrent = tier.key === myLeague.key;
              const isPassed = idx < myTierIdx;
              const isLocked = idx > myTierIdx;
              return (
                <div key={tier.key} className="contents">
                  <div
                    className={`flex flex-col items-center shrink-0 ${
                      isLocked ? 'opacity-75 hover:opacity-100 transition' : 'transition'
                    }`}
                  >
                    <div className="flex h-[50px] items-center justify-center">
                      <div
                        className={`flex items-center justify-center rounded-full transition-all ${
                          isCurrent
                            ? 'w-[50px] h-[50px] ring-2 ring-amber-400/80 shadow-[0_0_16px_rgba(245,158,11,0.28)] p-1 bg-amber-50/60'
                            : 'w-11 h-11'
                        }`}
                      >
                        <RankBadgeIcon tier={tier.key} size={40} active={isCurrent} />
                      </div>
                    </div>
                    <span
                      className={`mt-1.5 text-[11px] sm:text-xs whitespace-nowrap leading-none ${
                        isCurrent
                          ? 'font-bold text-slate-900'
                          : isPassed
                            ? 'font-semibold text-slate-700'
                            : 'font-semibold text-slate-500'
                      }`}
                    >
                      {tier.name}
                    </span>
                  </div>
                  {idx < LEAGUE_TIERS.length - 1 ? (
                    idx < myTierIdx ? (
                      <span
                        className="h-[2px] flex-1 max-w-[36px] min-w-[6px] rounded-full bg-gradient-to-r from-amber-400 to-amber-500 -mt-5"
                        aria-hidden="true"
                      />
                    ) : (
                      <span
                        className="h-0 flex-1 max-w-[36px] min-w-[6px] border-t-2 border-dashed border-slate-300/90 -mt-5"
                        aria-hidden="true"
                      />
                    )
                  ) : null}
                </div>
              );
            })}
          </div>

          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
              {progressLabel}
            </span>
            <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#22C55E] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {error ? (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">{error}</p>
        ) : null}

        {data && !top.length ? (
          <div className="mt-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100 px-4 py-4 text-center">
            <div className="flex justify-center">
              <PodiumOneIcon size={32} />
            </div>
            <p className="mt-2 text-sm font-bold text-slate-900">Vị trí Top 1 tuần này đang trống</p>
            <p className="mt-1 text-xs text-slate-600">
              Học ngay 1 bài để trở thành người dẫn đầu tuần này.
            </p>
            <button
              type="button"
              onClick={handleStartLearning}
              className="mt-3 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 active:scale-95 text-white text-xs font-semibold whitespace-nowrap transition cursor-pointer"
            >
              <span>Vào học ngay</span>
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <ol className="mt-3.5 space-y-2">
            {top.map((row, index) => (
              <li
                key={`${row.rank}-${row.name}`}
                className={`flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border ${
                  row.isMe
                    ? 'bg-emerald-50/75 border-emerald-300/80'
                    : 'bg-slate-50/60 border-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <RankBadge rank={row.rank} />
                  <Avatar name={row.name} avatar={row.avatar} index={index} />
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-bold text-slate-900 truncate">{row.name}</span>
                    {row.isMe ? (
                      <span className="shrink-0 bg-emerald-600 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-full">
                        Bạn
                      </span>
                    ) : null}
                  </div>
                </div>
                <span className="text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap shrink-0">
                  {formatStudyMinutes(row.minutes)} · {row.goalDays}/{data?.daysSoFar || 7} ngày
                </span>
              </li>
            ))}
          </ol>
        )}

        {footerNotice ? (
          <p className="mt-3 pt-2.5 border-t border-slate-100 text-xs text-slate-500">{footerNotice}</p>
        ) : null}
      </div>
    </section>
  );
}
