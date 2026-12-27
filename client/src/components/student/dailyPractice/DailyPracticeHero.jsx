import { Award, CalendarCheck, Flame, Gift, Play, Rocket, Zap } from 'lucide-react';
import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { pathTopicPrimaryCtaLabel } from '../../../../../shared/dailyPractice/lastPathTopic.mjs';
import { buildHeroStreakTagline } from '../../../../../shared/dailyPractice/heroTagline.mjs';
import { useLanguage } from '../../../context/LanguageContext';
import { resolveMediaUrl } from '../../../services/api';
import { resolvePreviewHolidayFromSearch, useSeasonalBannerTheme } from '../../../utils/seasonalBannerTheme';
import useAIQuota from '../../../hooks/useAIQuota';
import { deriveSidebarAiPlan } from '../../../utils/sidebarAiPlan';
import { isDewSkillAccount } from '../../../utils/dewskillTheme';
import DewSkillMascotAvatar from './DewSkillMascotAvatar';
import Mascot from './Mascot';
import { SoundToggleButton } from './GameButton';
import { AnimatedXpCounter } from './XPRewardAnimation';
import StreakCelebration from './StreakCelebration';

const WEEK_LABELS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

function renderHighlightedTagline(text) {
  const parts = String(text || '').split(/(\d+\s*(?:ngày|days?)|\+\d+\s*XP)/gi);
  return parts.map((part, idx) => (
    /^\d+\s*(?:ngày|days?)$|^\+\d+\s*XP$/i.test(part)
      ? <span key={idx} className="font-black text-orange-500">{part}</span>
      : <span key={idx}>{part}</span>
  ));
}

function AiRobotStatSvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={`dpHeroAiHead-${size}`} x1="6" y1="6" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#E0F2FE" />
          <stop offset="1" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>
      <rect x="14.5" y="3" width="3" height="4" rx="1.5" fill="#38BDF8" />
      <circle cx="16" cy="2.8" r="2" fill="#FACC15" />
      <rect x="5" y="7" width="22" height="19" rx="8" fill={`url(#dpHeroAiHead-${size})`} stroke="#7DD3FC" strokeWidth="1.2" />
      <rect x="8.5" y="11" width="15" height="9.5" rx="4.5" fill="#0F172A" />
      <circle cx="13" cy="15.7" r="2" fill="#38BDF8" />
      <circle cx="19" cy="15.7" r="2" fill="#38BDF8" />
      <path d="M13 22.8C14.8 24 17.2 24 19 22.8" stroke="#0284C7" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="26.8" cy="7.5" r="1.4" fill="#FACC15" />
    </svg>
  );
}

function GoldStarStatSvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={`dpHeroStar-${size}`} x1="8" y1="4" x2="25" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path d="M16 3.5L19.6 10.8L27.6 11.9L21.8 17.5L23.2 25.5L16 21.7L8.8 25.5L10.2 17.5L4.4 11.9L12.4 10.8L16 3.5Z" fill={`url(#dpHeroStar-${size})`} stroke="#D97706" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M16 6.8L17.9 11.4L14.5 13.5L12.1 11.4L16 6.8Z" fill="#FEF9C3" fillOpacity="0.6" />
    </svg>
  );
}

function FlameStatSvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={`dpHeroFlame-${size}`} x1="18" y1="3" x2="18" y2="33" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="0.48" stopColor="#FB923C" />
          <stop offset="1" stopColor="#EA580C" />
        </linearGradient>
      </defs>
      <path d="M19.5 3.5C20.2 8.2 26.8 11.2 26.8 19.3C26.8 26.1 22.1 31.2 16.5 31.2C10.9 31.2 6.8 26.8 6.8 21.1C6.8 16.4 9.7 13 11.8 11C11.4 13.7 13.1 15.2 14.3 15.5C13.6 10.9 16.2 6.6 19.5 3.5Z" fill={`url(#dpHeroFlame-${size})`} />
      <path d="M17.3 15.8C19.5 18.1 21.6 20.5 21.6 24C21.6 27.1 19.3 29.4 16.5 29.4C13.8 29.4 11.8 27.3 11.8 24.4C11.8 21.4 14.2 18.8 17.3 15.8Z" fill="#FEF08A" />
    </svg>
  );
}

function TrophyStatSvg({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={`dpHeroTrophy-${size}`} x1="8" y1="5" x2="24" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE047" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path d="M9.5 6H22.5V13.5C22.5 17.1 19.6 20 16 20C12.4 20 9.5 17.1 9.5 13.5V6Z" fill={`url(#dpHeroTrophy-${size})`} />
      <path d="M9.5 8H6.5C5.7 8 5 8.7 5 9.5V11.2C5 13.4 6.8 15.2 9 15.2H9.8" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M22.5 8H25.5C26.3 8 27 8.7 27 9.5V11.2C27 13.4 25.2 15.2 23 15.2H22.2" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="14.2" y="19.5" width="3.6" height="4.5" rx="1" fill="#D97706" />
      <rect x="10.5" y="24" width="11" height="3.2" rx="1.6" fill="#B45309" />
    </svg>
  );
}

/** Banner chào mừng hợp nhất - đồng bộ Học viên Trung tâm & DewSkill trên Web App. */
export default function DailyPracticeHero({
  stats,
  mode,
  onPrimaryAction,
  primaryDisabled,
  primaryLabel,
  pathTopic = null,
  pathContinue: _pathContinue = false,
  courseProgress = null,
  _freeTopicName = '',
  onBuyXp = null,
  onOpenCertificate = null,
  isDewSkillBrand = undefined,
  courseSwitcher = null,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { language, t, tr } = useLanguage();
  const weekLabels = language === 'en' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : WEEK_LABELS;
  const streak = stats?.streak || 0;
  const playedToday = Boolean(stats?.playedToday);
  let mood = 'determinedSoft';
  if (playedToday) mood = 'energy';
  else if (stats?.streakState === 'lost') mood = 'sad';
  else if (stats?.streakState === 'at_risk' && streak > 0) mood = 'determined';
  else if (!playedToday) mood = 'studying';

  const pathMode = Boolean(mode === 'path' && pathTopic?.topic?.name);

  const chapterDone = pathTopic?.totalUnits > 0
    && (pathTopic?.completedUnits || 0) >= pathTopic.totalUnits;
  const chapterCompleted = pathTopic?.completedUnits || 0;
  const chapterTotal = pathTopic?.totalUnits || 0;
  const activeUnit = (pathTopic?.units || []).find((u) => u.state === 'active') || null;
  const activeSteps = Array.isArray(activeUnit?.steps) ? activeUnit.steps : [];
  const activeFraction = activeSteps.length
    ? activeSteps.filter((s) => s.state === 'completed').length / activeSteps.length
    : 0;
  const chapterPct = chapterTotal
    ? Math.min(100, Math.round(((chapterCompleted + activeFraction) / chapterTotal) * 100))
    : 0;

  const courseCompleted = courseProgress?.completed ?? chapterCompleted;
  const courseTotal = courseProgress?.total ?? chapterTotal;
  const coursePct = courseProgress?.pct ?? (courseTotal
    ? Math.min(100, Math.round((courseCompleted / courseTotal) * 100))
    : chapterPct);
  const courseBar = Math.max(coursePct, courseCompleted > 0 ? 5 : 0);

  const tagline = buildHeroStreakTagline(stats, { mode: pathMode ? 'path' : mode });

  const ctaLabel = pathMode && !chapterDone
    ? pathTopicPrimaryCtaLabel(pathTopic)
    : primaryLabel;

  const aiQuota = useAIQuota({ autoFetch: true });
  const aiPlanInfo = deriveSidebarAiPlan({
    aiQuotaPercent: aiQuota.aiQuotaPercent,
    aiPlan: aiQuota.aiPlan,
    isPaidUnlimited: aiQuota.isPaidUnlimited,
  });
  const showStreakBadge = streak >= 3;
  const studyXp = Math.max(0, Number(stats?.studyXpTotal ?? 0) || 0);
  const todayStudyXp = Math.max(0, Number(stats?.todayXp) || 0);
  const handleOpenAiPackages = () => {
    if (typeof onBuyXp === 'function') onBuyXp();
    else aiQuota.openPackagesModal();
  };

  const aiStatTone = aiPlanInfo.isSubscribed
    ? {
      value: 'text-slate-900',
      title: 'Không giới hạn · Bấm để xem hoặc gia hạn gói Hỗ trợ AI',
    }
    : aiPlanInfo.quotaPercent <= 0
      ? {
        value: 'text-rose-600',
        title: 'Đã hết dung lượng Hỗ trợ AI hôm nay - Bấm để nâng cấp gói Hỗ trợ AI',
      }
      : aiPlanInfo.quotaPercent <= 20
        ? {
          value: 'text-orange-600',
          title: 'Dung lượng Hỗ trợ AI sắp hết - Bấm để nâng cấp gói Hỗ trợ AI',
        }
        : {
          value: 'text-slate-900',
          title: 'Dung lượng Hỗ trợ AI hôm nay - Bấm để nâng cấp gói Hỗ trợ AI',
        };

  const dewHero = typeof isDewSkillBrand === 'boolean' ? isDewSkillBrand : isDewSkillAccount();
  const previewHoliday = resolvePreviewHolidayFromSearch(location.search);
  const seasonalTheme = useSeasonalBannerTheme({
    previewHoliday,
    isDewSkill: dewHero,
    role: 'student',
  });
  const resolvedCustomHeroImg = resolveMediaUrl(seasonalTheme.customImageUrl) || seasonalTheme.customImageUrl;
  const heroMascotSrc = resolvedCustomHeroImg
    || (seasonalTheme.isHoliday ? seasonalTheme.mascotImage : (dewHero ? '/mascot/word-excel-ppt.webp' : seasonalTheme.mascotImage));

  const todayIndex = useMemo(() => {
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'short' }).format(new Date());
      const map = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
      if (typeof map[parts] === 'number') return map[parts];
    } catch {
      // fallback
    }
    const d = new Date().getDay();
    return d === 0 ? 6 : d - 1;
  }, []);

  const hasTopSwitcherRow = Boolean(dewHero && courseSwitcher);

  const renderStatGrid = (compact = false) => {
    const iconSize = compact ? 18 : 26;
    const pillCls = compact
      ? 'flex min-w-0 flex-col justify-center gap-0.5 rounded-xl border border-slate-100 bg-white px-2.5 py-1.5 text-left shadow-[0_3px_10px_-6px_rgba(15,23,42,0.12),0_1px_2px_rgba(15,23,42,0.04)]'
      : 'flex min-w-0 items-center gap-2 rounded-xl border border-slate-100 bg-white px-3 py-1.5 text-left shadow-[0_4px_14px_-8px_rgba(15,23,42,0.14),0_1px_2px_rgba(15,23,42,0.04)] sm:px-3 sm:py-2';
    const labelCls = compact
      ? 'flex items-center gap-1 text-[11px] font-semibold leading-tight text-slate-500 whitespace-nowrap'
      : 'flex items-center gap-1 text-[11.5px] font-semibold leading-tight text-slate-500 whitespace-nowrap';
    const valCls = compact
      ? 'text-[13.5px] font-black leading-tight tabular-nums whitespace-nowrap'
      : 'text-[13.5px] font-black leading-tight tabular-nums whitespace-nowrap sm:text-[14.5px]';

    const renderTileContent = (icon, label, valueNode) => (
      compact ? (
        <>
          <dt className={labelCls}>
            {icon}
            <span className="truncate">            {label}</span>
          </dt>
          <dd className={`${valCls} pl-0.5`}>{valueNode}</dd>
        </>
      ) : (
        <>
          {icon}
          <div className="min-w-0">
            <dt className={labelCls}>{label}</dt>
            <dd className={valCls}>{valueNode}</dd>
          </div>
        </>
      )
    );

    return (
      <dl
        className={compact
          ? 'dp-dew-stat-grid dp-stat-compact grid w-full grid-cols-2 gap-1.5'
          : 'dp-dew-stat-grid dp-stat-wide grid w-full grid-cols-2 gap-2'}
      >
        <button
          type="button"
          onClick={handleOpenAiPackages}
          title={aiStatTone.title}
          className={`${pillCls} dp-hero-v2__stat-btn cursor-pointer transition hover:-translate-y-0.5 hover:border-slate-300`}
        >
          {renderTileContent(
            <AiRobotStatSvg size={iconSize} />,
            'Hỗ trợ AI',
            <span className={aiStatTone.value}>
              {aiPlanInfo.isSubscribed ? 'Unlimited' : `${aiPlanInfo.quotaPercent}%`}
            </span>,
          )}
        </button>

        {pathMode ? (
          <button
            type="button"
            onClick={() => navigate('/student/xp-shop')}
            title="XP học tập & Cửa hàng đổi XP - bấm để mở Cửa hàng XP"
            className={`${pillCls} dp-hero-v2__stat-btn cursor-pointer transition hover:-translate-y-0.5 hover:border-sky-200`}
          >
            {renderTileContent(
              <GoldStarStatSvg size={iconSize} />,
              <>
                <span>{t('XP Học tập', 'Study XP')}</span>
                {!compact ? (
                  <span className="rounded-full bg-sky-50 px-1.5 py-px text-[9px] font-extrabold text-sky-700">
                    {t('Cửa hàng', 'Store')}
                  </span>
                ) : null}
              </>,
              <span className="text-slate-900">
                <AnimatedXpCounter value={studyXp} formatLocale />
                <span className="ml-0.5 text-[10.5px] font-extrabold text-sky-600">XP</span>
              </span>,
            )}
          </button>
        ) : (
          <div
            title={t('XP học tập & chuỗi tích lũy - chỉ tăng khi học, không bị trừ khi hỏi AI hay làm sai', 'Study XP and streak - earned by studying and never deducted for AI questions or incorrect answers')}
            className={pillCls}
          >
            {renderTileContent(
              <GoldStarStatSvg size={iconSize} />,
              t('XP Học tập', 'Study XP'),
              <span className="text-slate-900">
                <AnimatedXpCounter value={studyXp} formatLocale />
                <span className="ml-0.5 text-[10.5px] font-extrabold text-sky-600">XP</span>
              </span>,
            )}
          </div>
        )}

        <div className={pillCls}>
          {renderTileContent(
            <FlameStatSvg size={iconSize} />,
            t('Chuỗi học', 'Study streak'),
            <>
              <span className="text-orange-500">{streak}</span>
              <span className="ml-0.5 font-extrabold text-slate-800">{t('ngày', 'days')}</span>
            </>,
          )}
        </div>

        <div className={pillCls}>
          {renderTileContent(
            <TrophyStatSvg size={iconSize} />,
            t('Chương', 'Units'),
            <span className="text-slate-900">
              {(pathMode || courseTotal > 0) ? `${courseCompleted}/${courseTotal || '-'}` : '0/0'}
            </span>,
          )}
        </div>
      </dl>
    );
  };

  const welcomeCard = (
    <div className="dp-welcome-shell h-full">
      <div className="dp-welcome-card relative flex h-full flex-col justify-between gap-2.5 overflow-hidden rounded-[18px] border border-slate-200/90 bg-gradient-to-br from-slate-50 via-white to-white p-3 sm:p-3.5">
        <div className="flex items-center gap-3">
          <div className="dp-dew-welcome__mascot relative flex h-[74px] w-[80px] shrink-0 items-center justify-center sm:h-[84px] sm:w-[90px]">
            <svg
              width="20"
              height="18"
              viewBox="0 0 26 24"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute -right-1 -top-0.5"
            >
              <path d="M5 9L9 3M13 11L21 8M15 17L23 19" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
            </svg>
            {heroMascotSrc ? (
              <img
                src={heroMascotSrc}
                alt={seasonalTheme.badgeText}
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/assets/mascots/mascot-graduation.png';
                }}
                className="h-full w-full object-contain drop-shadow-[0_6px_12px_rgba(15,23,42,0.14)]"
              />
            ) : dewHero ? (
              <DewSkillMascotAvatar size="md" framed />
            ) : (
              <Mascot mood={mood} size={76} />
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            {seasonalTheme.isHoliday && seasonalTheme.holidayPillText ? (
              <p
                style={{
                  backgroundColor: seasonalTheme.practiceBadgeBg,
                  color: seasonalTheme.practiceBadgeText,
                  borderColor: seasonalTheme.practiceBadgeBorder,
                }}
                className="inline-flex w-fit items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold shadow-2xs"
              >
                {seasonalTheme.holidayPillEmoji ? (
                  <span aria-hidden="true">{seasonalTheme.holidayPillEmoji}</span>
                ) : null}
                <span>{tr(seasonalTheme.holidayPillText)}</span>
              </p>
            ) : null}

            <h1 className="!text-[14.5px] sm:!text-[15.5px] font-extrabold !leading-snug text-slate-900">
              {renderHighlightedTagline(tr(tagline))}
            </h1>

            {showStreakBadge ? (
              <div>
                <StreakCelebration streak={streak} streakIncreased={playedToday} compact />
              </div>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white/95 px-3 py-2.5 shadow-[0_3px_10px_-6px_rgba(15,23,42,0.08)]">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[11.5px] font-bold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-700">
                <CalendarCheck size={12} aria-hidden="true" />
              </span>
              {t('Tiến độ khóa học', 'Course progress')}
            </span>
            <span className="font-black tabular-nums text-slate-900">{coursePct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div className="dp-dew-progress-fill h-full" style={{ width: `${courseBar}%` }} />
          </div>
          {pathMode && chapterTotal > 0 ? (
            <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <p className="text-[11px] font-semibold text-slate-700">
                {chapterDone
                  ? t('Bạn đã hoàn thành toàn bộ chặng của chủ đề đang học.', 'You have completed all units in this topic.')
                  : t(`Đang học: ${tr(pathTopic.topic.name)} · ${chapterCompleted}/${chapterTotal} chặng`, `Studying: ${tr(pathTopic.topic.name)} · ${chapterCompleted}/${chapterTotal} units`)}
              </p>
              <p className="text-[10.5px] font-bold text-slate-600">
                {t('(hoàn thành chặng để mở bài mới & nhận XP)', '(complete units to unlock lessons and earn XP)')}
              </p>
            </div>
          ) : mode === 'free' && courseProgress?.subjectName ? (
            <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <p className="text-[11px] font-semibold text-slate-700">
                {t(`Đang học: ${tr(courseProgress.subjectName)} · ${courseCompleted}/${courseTotal} bài`, `Studying: ${tr(courseProgress.subjectName)} · ${courseCompleted}/${courseTotal} lessons`)}
              </p>
              <p className="text-[10.5px] font-bold text-slate-600">
                {t('(trả lời đúng +5 XP · sai −5 XP)', '(correct answer +5 XP · incorrect answer −5 XP)')}
              </p>
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] font-semibold text-red-700">
              {mode === 'free'
                ? 'Chọn môn học bên dưới để xem video, làm trắc nghiệm theo mốc và nhận XP mỗi ngày.'
                : 'Chọn chủ đề bên dưới để bắt đầu hành trình học theo lộ trình.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  const streakCard = (
    <div className="flex flex-1 flex-col justify-between gap-2.5 rounded-[18px] border border-slate-100 bg-white p-3 sm:p-3.5 shadow-[0_6px_18px_-12px_rgba(15,23,42,0.12),0_1px_3px_rgba(15,23,42,0.04)]">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:flex-col lg:items-stretch xl:flex-row xl:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
            <svg
              width="20"
              height="8"
              viewBox="0 0 24 10"
              fill="none"
              aria-hidden="true"
              className="pointer-events-none absolute -top-0.5"
            >
              <path d="M5 8L2 3M12 7V1M19 8L22 3" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
            <FlameStatSvg size={36} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
              <p className="text-[12.5px] font-extrabold text-slate-900 whitespace-nowrap">Chuỗi học tập</p>
              <span className="text-[16.5px] font-black tabular-nums leading-none text-orange-500 whitespace-nowrap">
                {streak} ngày
              </span>
            </div>
            <p className="mt-0.5 text-[10.5px] font-medium leading-snug text-slate-500">
              Học đều mỗi ngày để duy trì chuỗi và nhận thưởng lớn hơn!
            </p>
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="grid grid-cols-7 gap-1">
            {weekLabels.map((label, index) => {
              const isToday = index === todayIndex;
              const active = (isToday && playedToday)
                || (index < todayIndex && streak >= (todayIndex - index + (playedToday ? 1 : 0)));
              return (
                <div key={label} className="relative flex min-w-0 flex-col items-center">
                  {isToday ? (
                    <svg
                      width="14"
                      height="6"
                      viewBox="0 0 18 7"
                      fill="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-1.5"
                    >
                      <path d="M3 6L1.5 2M9 5.5V1M15 6L16.5 2" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                  ) : null}
                  <span
                    title={active
                      ? t(`${label}: Đã hoàn thành (Chuỗi ${streak} ngày)`, `${label}: Completed (streak: ${streak} days)`)
                      : isToday
                        ? t(`${label}: Hôm nay (Chưa hoàn thành lượt luyện)`, `${label}: Today (practice not completed yet)`)
                        : label}
                    className={`flex h-7 w-7 2xl:h-8 2xl:w-8 items-center justify-center rounded-full text-[10.5px] font-extrabold transition-all ${active
                      ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-white shadow-[0_3px_10px_-2px_rgba(249,115,22,0.5)] border border-white'
                      : isToday
                        ? 'bg-gradient-to-b from-amber-400 to-orange-500 text-white shadow-[0_3px_10px_-2px_rgba(249,115,22,0.5)] ring-2 ring-orange-200/80'
                        : 'border border-slate-200/70 bg-slate-100/90 text-slate-500'
                      }`}
                  >
                    {active ? <Flame size={13} className="fill-amber-200" aria-hidden="true" /> : label}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10.5px] font-bold text-slate-700">
            <Gift size={13} className="shrink-0 text-red-600" aria-hidden="true" />
            <span className="leading-snug">{t('Học liên tục 7 ngày để nhận thưởng đặc biệt!', 'Study for 7 days in a row to earn a special reward!')}</span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
        <button
          type="button"
          disabled={primaryDisabled}
          onClick={onPrimaryAction}
          className="dew-btn-primary inline-flex h-9 min-w-[136px] flex-1 items-center justify-center gap-1.5 px-4 text-[13px] font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-55"
        >
          {mode === 'free'
            ? <Rocket size={15} aria-hidden="true" />
            : <Play size={14} fill="currentColor" aria-hidden="true" />}
          <span>{tr(ctaLabel)}</span>
        </button>

        <SoundToggleButton className="h-9 !rounded-xl !border-slate-200/90 !bg-white !px-3 !text-xs !text-slate-700 hover:!border-slate-300" />

        {typeof stats?.todayXp === 'number' ? (
          <div className="inline-flex h-9 items-center gap-1 rounded-xl border border-amber-200/80 bg-amber-50/90 px-3 text-[11.5px] font-bold tabular-nums text-slate-700 whitespace-nowrap">
            <Zap size={13} className="text-amber-500 fill-amber-400" aria-hidden="true" />
            <span>{t('Học hôm nay:', 'Today:')}</span>
            <span className="font-black text-red-600">+{todayStudyXp} XP</span>
          </div>
        ) : null}

        {onOpenCertificate ? (
          <button
            type="button"
            onClick={onOpenCertificate}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 text-[11.5px] font-extrabold text-slate-800 transition hover:bg-slate-50 cursor-pointer"
          >
            <Award size={13} className="text-red-600" aria-hidden="true" />
            <span>{t('Chứng nhận QR', 'QR certificate')}</span>
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <section
      className="dp-dew-welcome dp-hero-v2"
      data-seasonal-holiday={seasonalTheme.id}
      style={seasonalTheme.isHoliday ? {
        background: seasonalTheme.bgGradient,
        borderColor: seasonalTheme.borderColor,
      } : undefined}
    >
      <div className="relative flex flex-col gap-2.5 p-3 sm:p-3.5">
        {hasTopSwitcherRow ? (
          <>
            <div className="relative flex flex-col gap-2.5 xl:flex-row xl:items-center xl:gap-6 xl:justify-between">
              <div className="hidden md:flex min-w-0 flex-wrap items-center gap-3">
                {courseSwitcher}
              </div>
              {renderStatGrid(false)}
            </div>
            <div className="dp-hero-split">
              <div className="dp-hero-col">{welcomeCard}</div>
              <div className="dp-hero-col flex">{streakCard}</div>
            </div>
          </>
        ) : (
          <div className="dp-hero-split">
            <div className="dp-hero-col">{welcomeCard}</div>
            <div className="dp-hero-col flex flex-col gap-2">
              {renderStatGrid(true)}
              {streakCard}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
