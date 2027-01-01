import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { filterActiveBannersByDate } from '../../../shared/seasonalConfig.mjs';
import { resolveMediaUrl } from '../services/api';
import { useWebSeasonalState } from '../utils/seasonalSettingsStore';

function sanitizeExternalOrRelativeUrl(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return '';
  if (/^(?:https?:\/\/|\/(?!\/))/i.test(clean)) return clean;
  return '';
}

/**
 * Carousel banner quảng cáo / thông báo do Admin cấu hình trong WebSettingsTab.
 * Tự lọc theo khoảng ngày (startDate → endDate) và đối tượng (Trung tâm / GiaSuTinHoc24h / Giảng viên).
 */
export default function DashboardAdBannerCarousel({
  role = 'student',
  isGiaSuTinHoc24h = false,
  className = '',
}) {
  const webState = useWebSeasonalState();
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const isTeacher = String(role || '').toLowerCase() === 'teacher';
  const rawList = isTeacher ? webState.teacherBanners : webState.studentBanners;
  const speedSec = Math.max(
    1,
    Number(isTeacher ? webState.teacherBannerSpeed : webState.studentBannerSpeed) || 5,
  );
  const audience = isTeacher ? 'all' : (isGiaSuTinHoc24h ? 'dewskill' : 'center');

  const activeBanners = useMemo(
    () => filterActiveBannersByDate(rawList, new Date(nowTick), audience),
    [rawList, nowTick, audience],
  );

  const safeIdx = activeBanners.length ? activeIdx % activeBanners.length : 0;

  useEffect(() => {
    if (activeBanners.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % activeBanners.length);
    }, speedSec * 1000);
    return () => clearInterval(timer);
  }, [activeBanners.length, speedSec]);

  if (!activeBanners.length) return null;

  const currentBanner = activeBanners[safeIdx];
  const clickTarget = sanitizeExternalOrRelativeUrl(currentBanner?.linkUrl);

  const handleOpen = () => {
    if (!clickTarget) return;
    if (clickTarget.startsWith('/')) {
      window.location.assign(clickTarget);
    } else {
      window.open(clickTarget, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div
      data-dashboard-ad-carousel={isTeacher ? 'teacher' : 'student'}
      className={`group relative w-full overflow-hidden rounded-[18px] border border-slate-200/80 bg-white shadow-[0_6px_18px_-10px_rgba(15,23,42,0.14)] aspect-[10/1] min-h-[64px] max-h-[124px] ${
        clickTarget ? 'cursor-pointer' : ''
      } ${className}`}
      onClick={clickTarget ? handleOpen : undefined}
      role={clickTarget ? 'link' : undefined}
      tabIndex={clickTarget ? 0 : undefined}
      onKeyDown={clickTarget ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleOpen();
        }
      } : undefined}
    >
      {activeBanners.map((banner, idx) => {
        const src = resolveMediaUrl(banner.imageUrl) || banner.imageUrl;
        const active = idx === safeIdx;
        return (
          <div
            key={`${banner.imageUrl}-${idx}`}
            className={`absolute inset-0 overflow-hidden transition-opacity duration-700 ease-in-out ${
              active ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            <img
              src={src}
              alt=""
              aria-hidden="true"
              loading={idx === 0 ? 'eager' : 'lazy'}
              className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl opacity-90"
            />
            <img
              src={src}
              alt="Banner thông báo"
              loading={idx === 0 ? 'eager' : 'lazy'}
              className="relative z-[1] mx-auto h-full w-full object-contain"
            />
          </div>
        );
      })}

      {activeBanners.length > 1 ? (
        <>
          <button
            type="button"
            aria-label="Banner trước"
            onClick={(e) => {
              e.stopPropagation();
              setActiveIdx((prev) => (prev - 1 + activeBanners.length) % activeBanners.length);
            }}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/45 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-900/65 cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            aria-label="Banner tiếp theo"
            onClick={(e) => {
              e.stopPropagation();
              setActiveIdx((prev) => (prev + 1) % activeBanners.length);
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/45 text-white opacity-0 transition-opacity group-hover:opacity-100 hover:bg-slate-900/65 cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
          <div className="absolute bottom-2 left-0 right-0 z-10 flex justify-center gap-1.5">
            {activeBanners.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Chọn banner ${idx + 1}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIdx(idx);
                }}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === safeIdx ? 'w-4 bg-white shadow-xs' : 'w-1.5 bg-white/55 hover:bg-white/80'
                }`}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
