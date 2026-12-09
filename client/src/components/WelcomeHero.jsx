import { CalendarDays, GraduationCap, Presentation, Sparkles, Video } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import studentHero from '../assets/student-hero.png';
import teacherHero from '../assets/teacher-hero.png';
import { isDewSkillAccount } from '../utils/dewskillTheme';
import DewSkillMascotAvatar from './student/dailyPractice/DewSkillMascotAvatar';
import { DewMascotCoachAvatar, DewMascotCoachBubble } from './dewskill/DewMascotCoach';
import SeasonalBannerDecor from './SeasonalBannerDecor';
import { getSeasonalBannerTheme, resolvePreviewHolidayFromSearch } from '../utils/seasonalBannerTheme';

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

/** Màu thẻ chào: thống nhất emerald (khớp mobile). */
const ACCENT = {
  brand: {
    section: 'border border-emerald-200/70 bg-gradient-to-br from-white via-[#ECFDF5] to-[#D1FAE5]/40 shadow-[0_10px_24px_rgba(4,120,87,0.06)] ring-1 ring-emerald-100',
    blob: 'bg-gradient-to-br from-emerald-500/20 via-emerald-400/15 to-teal-300/20',
    glow: 'bg-emerald-200/30',
    dotGrid: 'rgba(5,150,105,0.18)',
    eyebrow: 'text-emerald-800 bg-emerald-50 border border-emerald-200/90',
    name: 'bg-gradient-to-r from-emerald-800 via-emerald-600 to-teal-600 bg-clip-text text-transparent',
    chipIcon: 'text-emerald-600',
    chipLive: 'bg-[#16A34A] text-white border border-white/40 font-black',
    join: 'dew-btn-primary',
    joinPing: 'bg-emerald-400/55',
  },
  emerald: {
    section: 'border border-emerald-200/70 bg-gradient-to-br from-white via-[#ECFDF5] to-[#D1FAE5]/40 shadow-[0_10px_24px_rgba(4,120,87,0.06)] ring-1 ring-emerald-100',
    blob: 'bg-gradient-to-br from-emerald-500/20 via-emerald-400/15 to-teal-300/20',
    glow: 'bg-emerald-200/30',
    dotGrid: 'rgba(5,150,105,0.18)',
    eyebrow: 'text-emerald-800 bg-emerald-50 border border-emerald-200/90',
    name: 'bg-gradient-to-r from-emerald-800 via-emerald-600 to-teal-600 bg-clip-text text-transparent',
    chipIcon: 'text-emerald-600',
    chipLive: 'bg-[#16A34A] text-white border border-white/40 font-black',
    join: 'dew-btn-primary',
    joinPing: 'bg-emerald-400/55',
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
}) {
  const location = useLocation();
  const isFreePortal = (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student'));
  const effectiveAccent = accent || (role === 'teacher' || isFreePortal ? 'emerald' : 'brand');
  const isStudentHero = role === 'student';
  const variant = VARIANTS[role] || VARIANTS.student;
  const theme = ACCENT[effectiveAccent] || ACCENT.brand;
  const { hour, date, dayIndex } = vnNow();
  const quote = variant.quotes[dayIndex % variant.quotes.length];
  const EyebrowIcon = variant.eyebrowIcon;
  const eyebrowLabel = effectiveAccent === 'emerald' ? variant.eyebrowFree : variant.eyebrow;
  const joinClass = `relative isolate flex items-center gap-1.5 whitespace-nowrap rounded-full ${theme.join} px-4 py-2 text-xs font-black text-white transition-all sm:text-sm cursor-pointer`;
  const previewHoliday = resolvePreviewHolidayFromSearch(location?.search || '');
  const seasonalTheme = getSeasonalBannerTheme(new Date(), {
    previewHoliday,
    isDewSkill: isFreePortal,
  });

  if (isStudentHero) {
    const isLight = seasonalTheme.isLight;
    const heroDateLabel = seasonalTheme.isHoliday && seasonalTheme.greetingPrefix
      ? seasonalTheme.greetingPrefix
      : greetingFor(hour);

    return (
      <section
        data-seasonal-holiday={seasonalTheme.id}
        style={{
          background: seasonalTheme.bgGradient,
          borderColor: seasonalTheme.borderColor,
        }}
        className="relative min-w-0 flex-1 overflow-visible rounded-[22px] border px-5 py-3.5 md:px-6 md:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_8px_22px_-12px_rgba(15,23,42,0.12)]"
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]" aria-hidden="true">
          <SeasonalBannerDecor patternType={seasonalTheme.patternType} />
        </div>

        <div className="relative z-10 min-w-0 flex-1">
          <p
            style={{
              backgroundColor: seasonalTheme.badgeBg,
              color: seasonalTheme.badgeTextColor,
              borderColor: seasonalTheme.badgeBorder,
            }}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide shadow-xs"
          >
            <EyebrowIcon size={12} aria-hidden="true" />
            <span>{seasonalTheme.badgeText}</span>
          </p>
          <p
            className="mt-1.5 text-[13px] md:text-sm font-semibold"
            style={{ color: isLight ? '#475569' : seasonalTheme.subTextColor }}
          >
            {heroDateLabel}
          </p>
          <h1
            className="mt-0.5 break-words text-xl md:text-[24px] font-extrabold leading-tight tracking-tight"
            style={{ color: seasonalTheme.textColor }}
          >
            {name || variant.fallbackName}
          </h1>
          <p
            className="mt-1 text-[13px] italic font-medium"
            style={{ color: seasonalTheme.subTextColor }}
          >
            {seasonalTheme.isHoliday ? seasonalTheme.greetingQuote : `“${seasonalTheme.greetingQuote}”`}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs font-bold">
            <span
              style={{
                backgroundColor: seasonalTheme.chipBg,
                color: seasonalTheme.chipText,
                borderColor: seasonalTheme.chipBorder,
              }}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-bold shadow-xs"
            >
              <CalendarDays size={12} style={{ color: seasonalTheme.isHoliday ? seasonalTheme.chipText : seasonalTheme.accentColor }} aria-hidden="true" />
              <span className="first-letter:uppercase">{date}</span>
            </span>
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
                  : Icon && <Icon size={12} className="shrink-0" style={{ color: seasonalTheme.isHoliday ? seasonalTheme.chipText : seasonalTheme.accentColor }} aria-hidden="true" />}
                <span className="truncate">{label}</span>
              </span>
            ))}
          </div>
        </div>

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
            {isDewSkillAccount() && coach?.typedText ? (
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
              {seasonalTheme.isHoliday ? (
                <img
                  src={seasonalTheme.mascotImage}
                  alt={seasonalTheme.badgeText}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/assets/mascots/mascot-graduation.png';
                  }}
                  className="pointer-events-none relative w-20 h-20 md:w-24 md:h-24 object-contain drop-shadow-[0_8px_14px_rgba(15,23,42,0.18)]"
                />
              ) : isDewSkillAccount() && coach ? (
                <DewMascotCoachAvatar
                  size={92}
                  isTalking={coach.isTalking}
                  blendOnLight
                  onClick={() => (coach.summonCoach ? coach.summonCoach() : coach.speakNow(true))}
                  className="relative w-20 h-20 md:w-24 md:h-24"
                />
              ) : (
                <DewSkillMascotAvatar
                  size={92}
                  blendOnLight
                  className="pointer-events-none relative w-20 h-20 md:w-24 md:h-24 drop-shadow-[0_8px_14px_rgba(16,185,129,0.16)]"
                />
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={`relative min-w-0 flex-1 overflow-hidden rounded-[26px] ring-1 ${theme.section}`}>
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[26px]" aria-hidden="true">
        <span className={`absolute -bottom-24 -right-16 h-72 w-72 rounded-full ${theme.blob}`} />
        <span className="absolute -bottom-10 right-10 h-44 w-44 rounded-full border-[10px] border-white/70" />
        <span className={`absolute -left-10 -top-12 h-40 w-40 rounded-full blur-2xl ${theme.glow}`} />
        <span
          className="absolute inset-y-0 right-0 w-1/2 opacity-[0.35]"
          style={{
            backgroundImage: `radial-gradient(${theme.dotGrid} 1px, transparent 1px)`,
            backgroundSize: '14px 14px',
            maskImage: 'linear-gradient(90deg, transparent, black 60%)',
            WebkitMaskImage: 'linear-gradient(90deg, transparent, black 60%)',
          }}
        />
      </div>

      <div className="relative min-h-[226px] min-w-0 px-5 py-5 pr-[148px] sm:min-h-[248px] sm:px-7 sm:py-6 sm:pr-[200px] lg:pr-[290px]">
        <p className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-black tracking-wider shadow-xs ${theme.eyebrow} ${effectiveAccent === 'emerald' ? 'uppercase' : ''}`}>
          <EyebrowIcon size={13} aria-hidden="true" className="text-emerald-700" /> {eyebrowLabel}
        </p>
        <p className="mt-3 text-sm font-bold text-slate-500">{greetingFor(hour)} 👋</p>
        <h1 className="mt-0.5 break-words text-[26px] font-black leading-tight tracking-tight sm:text-[32px]">
          <span className={theme.name}>{name || variant.fallbackName}</span>
        </h1>
        <p className="mt-1.5 flex items-start gap-1.5 text-sm italic text-slate-500">
          <Sparkles size={14} className="mt-0.5 shrink-0 text-amber-500" aria-hidden="true" /> “{quote}”
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 border-b-2 border-b-slate-200 bg-white px-3 py-1.5 text-slate-700 font-extrabold shadow-xs">
            <CalendarDays size={13} className={theme.chipIcon} aria-hidden="true" />
            <span className="first-letter:uppercase">{date}</span>
          </span>
          {chips.filter((chip) => chip?.label).map(({ icon: Icon, label, tone }) => (
            <span
              key={label}
              className={`inline-flex max-w-full items-center gap-1.5 rounded-xl px-3 py-1.5 shadow-xs ${
                tone === 'live' ? theme.chipLive : 'bg-white text-slate-700 border border-slate-200/90 border-b-2 border-b-slate-200 font-bold'
              }`}
            >
              {tone === 'live'
                ? <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-white" aria-hidden="true" />
                : Icon && <Icon size={13} className={`shrink-0 ${theme.chipIcon}`} aria-hidden="true" />}
              <span className="truncate">{label}</span>
            </span>
          ))}
        </div>
      </div>

      <div className="absolute bottom-0 right-3 flex flex-col items-center sm:right-6">
        {showJoin && (onJoin || joinUrl) && <div className="mb-1.5">
          {onJoin ? (
            <button type="button" onClick={onJoin} className={joinClass}>
              <Video size={15} aria-hidden="true" /> {variant.joinLabel}
            </button>
          ) : (
            <a href={joinUrl} target="_blank" rel="noopener noreferrer" className={joinClass}>
              <Video size={15} aria-hidden="true" /> {variant.joinLabel}
            </a>
          )}
        </div>}
        <div className="relative">
          {(showJoin || role === 'teacher') ? (
            <span aria-hidden="true" className="pointer-events-none absolute right-[88%] top-12 hidden whitespace-nowrap rounded-2xl rounded-br-sm bg-white px-3 py-1.5 text-xs font-black text-slate-700 shadow-md ring-1 ring-slate-100 lg:block">
              {isDewSkillAccount()
                ? ((showJoin && (onJoin || joinUrl)) ? 'Vào lớp thôi!' : 'Cùng học nào!')
                : ((showJoin && (onJoin || joinUrl)) ? variant.bubbleLive : variant.bubbleIdle)}
            </span>
          ) : null}
          <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1/2 h-3 w-20 -translate-x-1/2 rounded-full bg-slate-900/15 blur-[3px]" />
          <img src={variant.image} alt="" aria-hidden="true" className="pointer-events-none relative h-[168px] w-auto drop-shadow-[0_10px_14px_rgba(15,23,42,0.18)] sm:h-[192px]" />
        </div>
      </div>
    </section>
  );
}
