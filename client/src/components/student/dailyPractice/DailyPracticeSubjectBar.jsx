import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { topicColor, topicIcon } from '../../../utils/dailyPractice';
import { gameSounds } from '../../../utils/sound';
import { getTopicLockReason } from '../../../../../shared/dailyPractice/pathTopicsAccordion.mjs';

function normalizeTopics(topics, variant, lockedTopicIds = undefined) {
  if (variant === 'free') {
    return (topics || []).map((topic) => {
      const total = (topic.counts?.easy || 0) + (topic.counts?.medium || 0) + (topic.counts?.hard || 0);
      return {
        id: topic.id,
        name: topic.name,
        icon: topic.icon,
        color: topic.color,
        metaPrimary: total > 0 ? `${total} câu` : 'Chưa có câu',
        metaPrimaryClass: 'text-slate-500 font-semibold',
        metaSecondary: null,
      };
    });
  }
  if (variant === 'center-free') {
    return (topics || []).map((subject) => {
      const videos = Number(subject.videoCount) || 0;
      const contents = Number(subject.contentCount) || 0;
      const questions = Number(subject.questionCount) || 0;
      const hasAny = videos + contents + questions > 0;
      const totalUnits = Number(subject.totalUnitCount) || 0;
      const doneUnits = Number(subject.completedUnitCount) || 0;
      let metaPrimary = 'Đang cập nhật';
      let metaPrimaryClass = 'text-slate-500 font-semibold';
      if (hasAny && totalUnits > 0 && doneUnits > 0) {
        metaPrimary = `${doneUnits}/${totalUnits} bài`;
        metaPrimaryClass = 'text-[#334155] font-bold';
      } else if (hasAny) {
        metaPrimary = 'Chưa học';
        metaPrimaryClass = 'text-[#475569] font-bold';
      }
      return {
        id: subject.id,
        name: subject.name,
        icon: subject.icon || 'book',
        color: subject.color || 'green',
        locked: false,
        metaPrimary,
        metaPrimaryClass,
        metaSecondary: null,
      };
    });
  }
  return (topics || []).map((item) => {
    const lockReason = getTopicLockReason(item, lockedTopicIds);
    const isLocked = Boolean(lockReason);
    const metaPrimary = lockReason === 'sequential'
      ? 'Chưa mở'
      : lockReason === 'subscription'
        ? 'Cần đăng ký'
        : lockReason === 'admin'
          ? 'Đã khóa'
          : (item.totalUnits > 0 ? 'Đã sẵn sàng' : 'Đang soạn');
    const metaPrimaryClass = lockReason === 'sequential'
      ? 'text-slate-500 font-bold'
      : lockReason === 'subscription'
        ? 'text-amber-600 font-bold'
        : lockReason === 'admin'
          ? 'text-rose-600 font-bold'
          : 'text-emerald-600 font-bold';
    return {
      id: item.topic?.id,
      name: item.topic?.name,
      icon: item.topic?.icon,
      color: item.topic?.color,
      locked: isLocked,
      metaPrimary,
      metaPrimaryClass,
      metaSecondary: item.totalUnits > 0 ? `${item.completedUnits}/${item.totalUnits}` : null,
    };
  });
}

/** Hàng môn cố định trên cùng - lộ trình hoặc luyện tự do, vuốt ngang + mũi tên. */
export default function DailyPracticeSubjectBar({
  topics = [],
  activeTopicId = '',
  lockedTopicIds = undefined,
  onSelect,
  className = '',
  variant = 'path',
}) {
  const stripRef = useRef(null);
  const activeBtnRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const items = useMemo(() => normalizeTopics(topics, variant, lockedTopicIds), [topics, variant, lockedTopicIds]);

  const refreshScrollHints = useCallback(() => {
    const el = stripRef.current;
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft < max - 6);
  }, []);

  useEffect(() => {
    refreshScrollHints();
    const el = stripRef.current;
    if (!el) return undefined;
    const onScroll = () => refreshScrollHints();
    el.addEventListener('scroll', onScroll, { passive: true });
    let ro;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => refreshScrollHints());
      ro.observe(el);
    }
    window.addEventListener('resize', refreshScrollHints);
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro?.disconnect();
      window.removeEventListener('resize', refreshScrollHints);
    };
  }, [items.length, refreshScrollHints]);

  useEffect(() => {
    const strip = stripRef.current;
    const btn = activeBtnRef.current;
    if (strip && btn) {
      const stripRect = strip.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const offsetWithinStrip = btnRect.left - stripRect.left + strip.scrollLeft;
      const targetLeft = Math.max(0, offsetWithinStrip + btnRect.width / 2 - strip.clientWidth / 2);
      strip.scrollTo({ left: targetLeft, behavior: 'smooth' });
    } else {
      btn?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
    const t = window.setTimeout(refreshScrollHints, 280);
    return () => window.clearTimeout(t);
  }, [activeTopicId, items.length, refreshScrollHints]);

  const nudge = (dir) => {
    const el = stripRef.current;
    if (!el) return;
    gameSounds.tap();
    const step = Math.max(200, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: dir * step, behavior: 'smooth' });
  };

  if (!items.length) return null;

  const overflow = canScrollLeft || canScrollRight;
  const listLabel = variant === 'free'
    ? 'Chủ đề luyện tự do - vuốt ngang hoặc dùng mũi tên'
    : 'Chủ đề lộ trình - vuốt ngang hoặc dùng mũi tên';

  return (
    <div className={`dp-dew-subject-carousel ${className}`.trim()} data-has-overflow={overflow ? 'true' : 'false'}>
      <button
        type="button"
        className="dp-dew-subject-arrow shrink-0"
        aria-label="Xem các môn bên trái"
        disabled={!canScrollLeft}
        onClick={() => nudge(-1)}
      >
        <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" />
      </button>

      <div ref={stripRef} className="dp-dew-subject-strip" role="list" aria-label={listLabel}>
        {items.map((item) => {
          const Icon = topicIcon(item.icon);
          const tone = topicColor(item.color, item.name);
          const active = item.id === activeTopicId;
          const dewPathActive = variant === 'path' && active;
          const dewPathIdle = variant === 'path' && !active;
          const isCenterSubject = variant === 'center-free';
          return (
            <button
              key={item.id}
              ref={active ? activeBtnRef : undefined}
              type="button"
              role="listitem"
              onClick={() => {
                gameSounds.tap();
                onSelect?.(item.id);
              }}
              className={`dp-dew-subject-chip flex items-center gap-2 sm:gap-2.5 px-2.5 py-2 sm:px-3.5 sm:py-3 text-left !shadow-none cursor-pointer ${dewPathActive
                ? 'dp-dew-subject-chip--dew-active rounded-2xl border border-[#0284C7] text-white'
                : dewPathIdle
                  ? 'rounded-2xl border border-slate-200 bg-white hover:border-sky-300'
                  : (active ? 'dp-dew-subject-chip--active' : '')
                }`}
              style={dewPathActive
                ? { background: '#0284C7', color: '#FFFFFF', borderColor: '#0284C7' }
                : dewPathIdle
                  ? undefined
                  : { borderColor: active ? '#C62828' : '#E2E8F0', background: active ? '#FEF2F2' : '#FFFFFF' }}
              aria-pressed={active}
            >
              <span
                className={`flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl text-white ${dewPathActive ? 'bg-white/20 border border-white/35' : ''}`}
                style={dewPathActive
                  ? undefined
                  : isCenterSubject
                    ? { backgroundColor: tone.to }
                    : { background: `linear-gradient(180deg, ${tone.from}, ${tone.to})` }}
              >
                <Icon size={17} color="#FFFFFF" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 overflow-hidden">
                <span
                  title={item.name}
                  className={`block truncate text-[11.5px] sm:text-xs md:text-sm font-black leading-tight ${
                    dewPathActive
                      ? 'text-white'
                      : isCenterSubject && active
                        ? 'text-red-800 dark:text-red-200'
                        : 'text-slate-900'
                  }`}
                >
                  {item.name}
                </span>
                <span
                  className={`block truncate text-[10px] sm:text-[11px] ${
                    dewPathActive
                      ? 'text-sky-100 font-bold'
                      : isCenterSubject && active
                        ? 'text-red-700 dark:text-red-200 font-bold'
                        : item.metaPrimaryClass
                  }`}
                >
                  {item.locked ? <Lock size={10} className="mr-1 -mt-0.5 inline shrink-0" aria-hidden="true" /> : null}
                  {item.metaPrimary}
                  {item.metaSecondary ? (
                    <span className={`ml-1 font-semibold ${dewPathActive ? 'text-white/85' : 'text-slate-400'}`}>· {item.metaSecondary}</span>
                  ) : null}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="dp-dew-subject-arrow shrink-0"
        aria-label="Xem các môn bên phải"
        disabled={!canScrollRight}
        onClick={() => nudge(1)}
      >
        <ChevronRight size={20} strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}
