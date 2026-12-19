import { CalendarDays, GraduationCap, Play, Presentation, Video } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import studentHero from '../assets/student-hero.png';
import teacherHero from '../assets/teacher-hero.png';
import { resolveMediaUrl } from '../services/api';
import { isDewSkillAccount } from '../utils/dewskillTheme';
import DewSkillMascotAvatar from './student/dailyPractice/DewSkillMascotAvatar';
import { DewMascotCoachAvatar, DewMascotCoachBubble } from './dewskill/DewMascotCoach';
import SeasonalBannerDecor from './SeasonalBannerDecor';
import { resolvePreviewHolidayFromSearch, useSeasonalBannerTheme } from '../utils/seasonalBannerTheme';

const VARIANTS = {
  student: {
    image: studentHero,
    eyebrow: 'Trung tâm Thắng Tin Học',
    eyebrowFree: 'TRUNG TÂM THẮNG TIN HỌC',
    eyebrowIcon: GraduationCap,
    fallbackName: 'Học viên',
    joinLabel: 'Vào học ngay',
    bubbleIdle: 'Cùng học nào! 🚀',
    bubbleLive: 'Vào lớp thôi! 🎉',
    quotes: [
      'Học hôm nay, thành công mai sau.',
      'Mỗi ngày một chút, giỏi lên từng ngày.',
      'Kiến thức là hành trang theo bạn suốt đời.',
      'Chăm chỉ hôm nay là tự tin ngày mai.',
      'Không có gì là khó nếu bạn bắt đầu.',
      'Thành thạo tin học - mở rộng cơ hội.',
      'Kiên trì là chìa khóa của thành công.',
    ],
  },
  teacher: {
    image: teacherHero,
    eyebrow: 'Không gian giảng dạy',
    eyebrowFree: 'KHÔNG GIAN GIẢNG DẠY',
    eyebrowIcon: Presentation,
    fallbackName: 'Giảng viên',
    joinLabel: 'Vào dạy ngay',
    bubbleIdle: 'Sẵn sàng lên lớp! 📚',
    bubbleLive: 'Học viên đang chờ! 🎉',
    quotes: [
      'Mỗi buổi dạy là một hạt giống tri thức.',
      'Người thầy giỏi thắp lên niềm đam mê học tập.',
      'Dạy bằng tâm, học viên sẽ nhớ bằng tim.',
      'Một lời khen đúng lúc giúp học viên tiến xa.',
      'Kiên nhẫn là phẩm chất quý nhất của người thầy.',
      'Học viên tiến bộ là niềm vui của người dạy.',
      'Truyền cảm hứng trước, truyền kiến thức sau.',
    ],
  },
};

function vnNow() {
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Ho_Chi_Minh' }).format(now));
  const date = now.toLocaleDateString('vi-VN', {
    weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
  });
  const dayIndex = Math.floor((now.getTime() + 7 * 3600e3) / 86400e3);
  return { hour, date, dayIndex };
}

function greetingFor(hour) {
  if (hour < 11) return 'Chào buổi sáng';
  if (hour < 13) return 'Chào buổi trưa';
  if (hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

/**
 * Thẻ chào mừng trang Tổng quan (học viên / giảng viên): tên đầy đủ, hình hoạt hình theo vai trò,
 * nút vào lớp trên đầu nhân vật - sáng khi có link, mờ khi chưa.
 * chips: [{ icon, label, tone?: 'live' }]
 * accent: 'brand' | 'emerald' - emerald cho học viên cổng tự đăng ký.
 */
export default function WelcomeHero({
  role = 'student',
  name,
  chips = [],
  joinUrl = '',
  joinHint: _joinHint = 'Chưa có link học',
  onJoin,
  showJoin = true,
  accent,
  coach = null,
  overviewMetrics = null,
  quickAction = null,
}) {
  const location = useLocation();
  const isFreePortal = (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student'));
  const isStudentHero = role === 'student';
  const variant = VARIANTS[role] || VARIANTS.student;
  const { hour, date, dayIndex } = vnNow();
  const roleDefaultQuote = variant.quotes[dayIndex % variant.quotes.length];
  const EyebrowIcon = variant.eyebrowIcon;
  const previewHoliday = resolvePreviewHolidayFromSearch(location?.search || '');
  const seasonalTheme = useSeasonalBannerTheme({
    previewHoliday,
    isDewSkill: isStudentHero && (isFreePortal || accent === 'emerald'),
    role,
  });

  const isLight = seasonalTheme.isLight;
  const heroDateLabel = seasonalTheme.isHoliday && seasonalTheme.greetingPrefix
    ? seasonalTheme.greetingPrefix
    : greetingFor(hour);
  const heroEyebrowLabel = isStudentHero
    ? (isDewSkillAccount() ? 'GiaSuTinHoc24h' : variant.eyebrow)
    : variant.eyebrow;
  const heroQuote = seasonalTheme.isHoliday || isStudentHero
    ? seasonalTheme.greetingQuote
    : roleDefaultQuote;
  const heroArtworkSrc = resolveMediaUrl(seasonalTheme.customImageUrl)
    || seasonalTheme.customImageUrl
    || seasonalTheme.mascotImage;
  const allowCoachInteraction = isStudentHero && isDewSkillAccount() && Boolean(coach);
  const hasMetricsHero = Array.isArray(overviewMetrics) && overviewMetrics.length > 0;
  const hasQuickAction = Boolean(hasMetricsHero && quickAction?.onClick);
  const heroBgStyle = hasMetricsHero && !seasonalTheme.isHoliday
    ? {
      background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
      borderColor: 'rgba(226, 232, 240, 0.92)',
    }
    : {
      background: seasonalTheme.bgGradient,
      borderColor: seasonalTheme.borderColor,
    };

  return (
    <div className="cms-hero-shell min-w-0 flex-1">
    <section
      data-seasonal-holiday={seasonalTheme.id}
      style={heroBgStyle}
      className={`cms-hero-card ${hasMetricsHero ? 'cms-hero-card--metrics' : ''} ${hasQuickAction ? 'cms-hero-card--has-cta' : ''} relative w-full min-w-0 overflow-visible rounded-[22px] border px-4 py-3.5 sm:px-5 md:px-6 md:py-4 justify-between gap-4 shadow-[0_8px_22px_-12px_rgba(15,23,42,0.12)]`}
    >
      {(!hasMetricsHero || seasonalTheme.isHoliday) ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]" aria-hidden="true">
          <SeasonalBannerDecor
            patternType={seasonalTheme.patternType}
            ringColor={seasonalTheme.ringColor}
            ringFill={seasonalTheme.ringFill}
          />
        </div>
      ) : null}

      <div className="cms-hero-copy relative z-10 min-w-0 flex-1">
        <p
          style={{
            backgroundColor: seasonalTheme.badgeBg,
            color: seasonalTheme.badgeTextColor,
            borderColor: seasonalTheme.badgeBorder,
          }}
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide shadow-xs"
        >
          <EyebrowIcon size={12} aria-hidden="true" />
          <span>{heroEyebrowLabel}</span>
        </p>
        <p
          className="mt-1.5 text-[13px] md:text-sm font-semibold"
          style={{ color: (hasMetricsHero && !seasonalTheme.isHoliday) || isLight ? '#475569' : seasonalTheme.subTextColor }}
        >
          {heroDateLabel}
        </p>
        <h1
          className="cms-hero-name mt-0.5 text-xl md:text-[24px] font-extrabold leading-tight tracking-tight"
          style={{ color: (hasMetricsHero && !seasonalTheme.isHoliday) ? '#0F172A' : seasonalTheme.textColor }}
        >
          {name || variant.fallbackName}
        </h1>
        {!hasMetricsHero ? (
          <p
            className="mt-1 text-[13px] italic font-medium"
            style={{ color: seasonalTheme.subTextColor }}
          >
            {`“${heroQuote}”`}
          </p>
        ) : null}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold">
          <span
            style={hasMetricsHero && !seasonalTheme.isHoliday
              ? {
                backgroundColor: '#F8FAFC',
                color: '#334155',
                borderColor: '#E2E8F0',
              }
              : {
                backgroundColor: seasonalTheme.chipBg,
                color: seasonalTheme.chipText,
                borderColor: seasonalTheme.chipBorder,
              }}
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-bold shadow-xs"
          >
            <CalendarDays size={12} style={{ color: hasMetricsHero && !seasonalTheme.isHoliday ? '#16A34A' : seasonalTheme.accentColor }} aria-hidden="true" />
            <span className="first-letter:uppercase">{date}</span>
          </span>
          {seasonalTheme.isHoliday && seasonalTheme.holidayPillText ? (
            <span
              style={{
                background: seasonalTheme.holidayPillBg,
                color: seasonalTheme.holidayPillTextColor,
                borderColor: seasonalTheme.holidayPillBorder,
              }}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-extrabold shadow-xs"
            >
              {seasonalTheme.holidayPillEmoji ? (
                <span aria-hidden="true">{seasonalTheme.holidayPillEmoji}</span>
              ) : null}
              <span>{seasonalTheme.holidayPillText}</span>
            </span>
          ) : null}
          {chips.filter((chip) => chip?.label).map(({ icon: Icon, label, tone }) => (
            <span
              key={label}
              style={
                tone === 'live'
                  ? undefined
                  : {
                    backgroundColor: seasonalTheme.chipBg,
                    color: seasonalTheme.chipText,
                    borderColor: seasonalTheme.chipBorder,
                  }
              }
              className={`inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1 ${
                tone === 'live'
                  ? 'bg-emerald-600 text-white font-extrabold shadow-xs'
                  : 'border font-bold shadow-xs'
              }`}
            >
              {tone === 'live'
                ? <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-white" aria-hidden="true" />
                : Icon && <Icon size={12} className="shrink-0" style={{ color: seasonalTheme.accentColor }} aria-hidden="true" />}
              <span className="truncate">{label}</span>
            </span>
          ))}
        </div>
      </div>

      {hasMetricsHero ? (
        <>
          <div className="cms-hero-metrics-wrap relative z-10 flex min-w-0 items-center gap-3">
            {seasonalTheme.isHoliday && heroArtworkSrc ? (
              <img
                src={heroArtworkSrc}
                alt={seasonalTheme.badgeText || variant.eyebrow}
                className="hidden xl:block w-16 h-16 shrink-0 object-contain drop-shadow-[0_6px_12px_rgba(15,23,42,0.14)]"
              />
            ) : null}
            <dl className="cms-hero-metrics w-full gap-2 sm:gap-2.5">
              {overviewMetrics.map((m) => {
                const MetricIcon = m.icon;
                const cardCls = `flex min-w-0 w-full items-center gap-2 rounded-2xl border border-slate-100 bg-white px-3 py-2 text-left shadow-[0_6px_18px_-10px_rgba(15,23,42,0.14),0_1px_3px_rgba(15,23,42,0.04)] ${
                  m.onClick ? 'cursor-pointer transition hover:-translate-y-0.5 hover:border-emerald-200' : ''
                }`;
                const inner = (
                  <>
                    {MetricIcon ? (
                      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${m.iconWrapClass || 'bg-emerald-50 text-emerald-600'}`}>
                        <MetricIcon size={15} aria-hidden="true" />
                      </span>
                    ) : null}
                    <div className="min-w-0">
                      <dt className="text-[10.5px] font-semibold text-slate-500 whitespace-nowrap">{m.label}</dt>
                      <dd className={`text-xs sm:text-[13.5px] font-black tabular-nums whitespace-nowrap ${m.valueClass || 'text-slate-900'}`}>
                        {m.value}
                      </dd>
                    </div>
                  </>
                );
                return m.onClick ? (
                  <button key={m.key} type="button" onClick={m.onClick} title={m.title} className={cardCls}>
                    {inner}
                  </button>
                ) : (
                  <div key={m.key} title={m.title} className={cardCls}>
                    {inner}
                  </div>
                );
              })}
            </dl>
          </div>

          {hasQuickAction ? (
            <div className="cms-hero-cta-wrap relative z-10 flex shrink-0">
              <button
                type="button"
                onClick={quickAction.onClick}
                className={(isFreePortal || accent === 'emerald' || isDewSkillAccount())
                  ? 'dew-btn-primary inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2 text-xs font-extrabold cursor-pointer'
                  : 'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-b from-[#30D16B] via-[#22C55E] to-[#16A34A] px-4 py-2 text-xs font-black text-white shadow-[0_3px_0_#15803D,0_8px_16px_-8px_rgba(22,163,74,0.6)] transition hover:brightness-105 active:translate-y-px cursor-pointer'}
              >
                <Play size={13} fill="currentColor" aria-hidden="true" />
                <span>{quickAction.label || 'Học tiếp ngay'}</span>
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <div className="relative z-10 flex shrink-0 flex-col items-center justify-center self-center sm:self-auto">
            {showJoin && (onJoin || joinUrl) ? (
              <div className="mb-2">
                {onJoin ? (
                  <button type="button" onClick={onJoin} className="dew-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold sm:text-sm cursor-pointer">
                    <Video size={15} aria-hidden="true" /> {variant.joinLabel}
                  </button>
                ) : (
                  <a href={joinUrl} target="_blank" rel="noopener noreferrer" className="dew-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold sm:text-sm">
                    <Video size={15} aria-hidden="true" /> {variant.joinLabel}
                  </a>
                )}
              </div>
            ) : null}
            <div className="relative z-30 flex items-center justify-center">
              {isStudentHero && isDewSkillAccount() && coach?.typedText ? (
                <DewMascotCoachBubble
                  text={coach.typedText}
                  isTyping={coach.isTyping}
                  isSpeaking={coach.isSpeaking}
                  isVisible={coach.isBubbleVisible}
                  isFadingOut={coach.isFadingOut}
                  floating
                  onSpeak={() => coach.speakNow(true)}
                  onBubbleClick={coach.revealOrReplay}
                />
              ) : null}
              <div className="relative flex items-center justify-center">
                {heroArtworkSrc ? (
                  <img
                    src={heroArtworkSrc}
                    alt={seasonalTheme.badgeText || variant.eyebrow}
                    onClick={allowCoachInteraction ? () => (coach.summonCoach ? coach.summonCoach() : coach.speakNow(true)) : undefined}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = variant.image || '/assets/mascots/mascot-graduation.png';
                    }}
                    className={`relative w-28 h-24 md:w-36 md:h-28 object-contain drop-shadow-[0_10px_18px_rgba(15,23,42,0.16)] ${
                      allowCoachInteraction ? 'cursor-pointer transition-transform hover:scale-[1.03]' : 'pointer-events-none'
                    }`}
                  />
                ) : allowCoachInteraction ? (
                  <DewMascotCoachAvatar
                    size={92}
                    isTalking={coach.isTalking}
                    blendOnLight
                    onClick={() => (coach.summonCoach ? coach.summonCoach() : coach.speakNow(true))}
                    className="relative w-24 h-24 md:w-28 md:h-28"
                  />
                ) : isStudentHero ? (
                  <DewSkillMascotAvatar
                    size={92}
                    blendOnLight
                    className="pointer-events-none relative w-24 h-24 md:w-28 md:h-28 drop-shadow-[0_8px_14px_rgba(16,185,129,0.16)]"
                  />
                ) : (
                  <img src={variant.image} alt={variant.eyebrow} className="pointer-events-none relative w-28 h-24 md:w-36 md:h-28 object-contain" />
                )}
              </div>
            </div>
        </div>
      )}
    </section>
    </div>
  );
}
