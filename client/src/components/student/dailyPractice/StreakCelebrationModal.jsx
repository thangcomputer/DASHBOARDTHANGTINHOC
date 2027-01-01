import { useEffect, useId, useMemo } from 'react';
import { Check, X } from 'lucide-react';
import CtaArrowBadge from '../../ui/CtaArrowBadge';
import { vnTodayKey } from '../../../utils/dailyPractice';
import { dewSound } from '../../../utils/dewSound';
import { buildStreakWeekDays, markStreakCelebrationShownToday } from '../../../utils/dewCelebrationQueue';
import GiaSuTinHoc24hMascotAvatar from './GiaSuTinHoc24hMascotAvatar';
import { useAnimatedNumber } from './animationConstants';

function Flame3DSvg({ className = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const outerGradId = `dew-flame-outer-${uid}`;
  const innerGradId = `dew-flame-inner-${uid}`;

  return (
    <svg
      width="68"
      height="78"
      viewBox="0 0 64 76"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={outerGradId} x1="32" y1="4" x2="32" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="45%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id={innerGradId} x1="32" y1="24" x2="32" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="100%" stopColor="#FACC15" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="48" rx="22" ry="22" fill="#F97316" fillOpacity="0.22" />
      <path
        d="M34.5 6C34.5 6 42 15.5 41.5 24.5C45.5 21 48 16.5 48 16.5C54.5 24.5 56 34 55 43C53.7 56.8 44 68 32 68C19.5 68 9.5 57.5 9.5 43.5C9.5 31 17.5 20.5 27.5 14C27.5 14 26 22 30.5 25.5C29.5 17 31.5 10.5 34.5 6Z"
        fill={`url(#${outerGradId})`}
        stroke="#FED7AA"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M32 28C32 28 39 36 39 45C39 51.6 35.8 57 31.5 57C26.8 57 23.5 52 23.5 45.5C23.5 38.5 28.5 33 32 28Z"
        fill={`url(#${innerGradId})`}
      />
      <ellipse cx="22" cy="36" rx="2.8" ry="5.5" transform="rotate(-18 22 36)" fill="#FFFFFF" fillOpacity="0.45" />
    </svg>
  );
}

/**
 * Popup "Giữ vững chuỗi ngày!" phong cách Giọt Nước 3D (tối đa 1 lần/ngày).
 */
export default function StreakCelebrationModal({
  streakDays = 1,
  week = [],
  todayKey = '',
  onContinue,
  onClose,
}) {
  const safeStreakDays = Math.max(1, Number(streakDays) || 1);
  const resolvedToday = todayKey || vnTodayKey();

  const shownDays = useAnimatedNumber(safeStreakDays, 900, true, safeStreakDays - 1);

  const weekDays = useMemo(
    () => buildStreakWeekDays({ week, streakDays: safeStreakDays, todayKey: resolvedToday }),
    [week, safeStreakDays, resolvedToday],
  );

  useEffect(() => {
    markStreakCelebrationShownToday(resolvedToday);
    dewSound.complete();
  }, [resolvedToday]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        (onClose || onContinue)?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, onContinue]);

  return (
    <div
      data-streak-celebration-modal="true"
      className="dew-modal dew-modal-in dew-student-theme relative mx-auto w-full max-w-md overflow-hidden rounded-[32px] border border-white bg-white/95 p-6 text-center shadow-2xl backdrop-blur-2xl"
    >
      {/* Thanh nhấn 4px trên cùng */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 bg-gradient-to-r from-[#F97316] to-[#10B981]"
        aria-hidden="true"
      />

      {onClose ? (
        <button
          type="button"
          onClick={() => {
            dewSound.tap();
            onClose();
          }}
          aria-label="Đóng"
          className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-white bg-white/85 text-slate-500 shadow-xs transition hover:bg-white hover:text-slate-800 cursor-pointer"
        >
          <X size={15} />
        </button>
      ) : null}

      <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
        Giữ vững chuỗi ngày!
      </h2>

      {/* Giọt Nước cầm ngọn lửa: lửa bùng lên rồi bập bùng */}
      <div className="mt-3 flex items-center justify-center gap-1">
        <div className="dp-flame-burst relative -mr-3 drop-shadow-[0_8px_16px_rgba(249,115,22,0.35)]">
          <div className="dp-flame origin-bottom">
            <Flame3DSvg />
          </div>
        </div>
        <GiaSuTinHoc24hMascotAvatar size={108} blendOnLight />
      </div>

      <p className="mt-2 text-3xl font-black tabular-nums tracking-tight text-orange-500">
        {shownDays} ngày liên tiếp!
      </p>
      <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
        Tuyệt vời! Bạn đã giữ vững thói quen tự học hôm nay.
      </p>

      {/* Dải 7 ngày T2 → CN */}
      <div className="my-5 grid grid-cols-7 gap-1.5">
        {weekDays.map((day, index) => (
          <div
            key={day.key}
            className="dp-card-in flex flex-col items-center gap-1"
            style={{ animationDelay: `${150 + index * 60}ms` }}
          >
            {day.achieved ? (
              <>
                <span
                  aria-label={`${day.label}: đã hoàn thành`}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-orange-200/80 bg-gradient-to-b from-[#FDBA74] via-[#F97316] to-[#EA580C] text-white shadow-[0_6px_14px_rgba(249,115,22,0.45),inset_0_2px_2px_rgba(255,255,255,0.6)]"
                >
                  <Check size={18} strokeWidth={3.5} aria-hidden="true" />
                </span>
                <span className="text-[11px] font-extrabold text-slate-700">
                  {day.label}
                </span>
              </>
            ) : (
              <>
                <span
                  aria-label={`${day.label}: chưa học`}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200/90 bg-slate-100/80 text-xs font-bold text-slate-500 shadow-[inset_0_2px_4px_rgba(255,255,255,0.9)]"
                >
                  {day.label}
                </span>
                <span className="text-[11px] font-medium text-transparent select-none" aria-hidden="true">
                  {day.label}
                </span>
              </>
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => {
          dewSound.tap();
          onContinue?.();
        }}
        className="dew-btn-primary inline-flex w-full items-center justify-center gap-2 py-3.5 text-base font-extrabold cursor-pointer"
      >
        <span>Tiếp tục chinh phục</span>
        <CtaArrowBadge size="md" />
      </button>
    </div>
  );
}
