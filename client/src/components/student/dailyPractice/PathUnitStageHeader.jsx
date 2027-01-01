import { BookOpen, ChevronDown, Crown, Lock, Play } from 'lucide-react';
import { unitStageCtaLabel } from '../../../../../shared/dailyPractice/lastPathTopic.mjs';
import { useLanguage } from '../../../context/LanguageContext';
import {
  resolveStageBannerPalette,
  resolveUnitBannerMascot,
} from '../../../../../shared/dailyPractice/stageBannerTheme.mjs';
import { formatUnitBannerTitle, resolveLessonCardPalette } from '../../../../../shared/dailyPractice/pathTopicsAccordion.mjs';
import GiaSuTinHoc24hMascotAvatar from './GiaSuTinHoc24hMascotAvatar';

const DIFF_META = [
  { key: 'easy', step: 'learn', label: 'Dễ' },
  { key: 'medium', step: 'practice', label: 'Vừa' },
  { key: 'hard', step: 'challenge', label: 'Khó' },
];
const DEFAULT_SEC_ORDER = ['content', 'file', 'video', 'practice'];

/** Danh sách video của một mốc bài học (ưu tiên levelConfigs, tương thích ngược levels). */
export function collectNodeVideos(unit, node) {
  if (!unit || !node) return [];
  const completedSet = new Set(unit.completedSections || []);
  const watchedSet = new Set(unit.watchedVideoIds || []);
  const nodeUnlocked = unit.state !== 'locked' && node.state !== 'locked';
  const isSectionOpen = (cfg, diffKey, secKey, order) => {
    const lock = cfg?.sectionLocks?.[secKey];
    if (lock === 'locked') return false;
    if (lock === 'unlocked') return true;
    if (unit.testedOut || cfg?.sequentialSections === false) return true;
    const idx = order.indexOf(secKey);
    if (idx <= 0) return idx === 0;
    return order.slice(0, idx).every((prev) => completedSet.has(`${node.key}:${diffKey}:${prev}`));
  };
  const isLevelDone = (diff) => {
    const cfg = node.levelConfigs?.[diff];
    const hidden = new Set(cfg?.hiddenSections || []);
    const locks = cfg?.sectionLocks || {};
    const order = (Array.isArray(cfg?.sectionOrder) && cfg.sectionOrder.length ? cfg.sectionOrder : DEFAULT_SEC_ORDER)
      .filter((k) => !hidden.has(k) && locks[k] !== 'locked');
    return !order.length || order.every((secKey) => completedSet.has(`${node.key}:${diff}:${secKey}`));
  };
  const easyDone = isLevelDone('easy');
  const mediumDone = isLevelDone('medium');

  const items = [];
  const seenUrls = new Set();
  const hasLevelConfigVideo = DIFF_META.some((d) => Boolean(node.levelConfigs?.[d.key]?.video?.url));

  for (const d of DIFF_META) {
    const cfg = node.levelConfigs?.[d.key];
    const hidden = new Set(cfg?.hiddenSections || []);
    const locks = cfg?.sectionLocks || {};
    const diffUnlocked = unit.testedOut || d.key === 'easy'
      || (d.key === 'medium' && easyDone)
      || (d.key === 'hard' && easyDone && mediumDone);
    const order = (Array.isArray(cfg?.sectionOrder) && cfg.sectionOrder.length ? cfg.sectionOrder : DEFAULT_SEC_ORDER)
      .filter((k) => !hidden.has(k) && locks[k] !== 'locked');

    const vid = cfg?.video;
    if (vid?.url && !hidden.has('video')) {
      const unlocked = nodeUnlocked && diffUnlocked && isSectionOpen(cfg, d.key, 'video', order);
      const id = `${node.key}:level:${d.key}`;
      const watched = unlocked && (completedSet.has(`${node.key}:${d.key}:video`) || watchedSet.has(id) || unit.state === 'completed');
      seenUrls.add(String(vid.url).trim());
      items.push({
        id,
        title: vid.title || `${node.label} (${d.label})`,
        url: unlocked ? vid.url : '',
        stepLabel: d.label,
        state: !unlocked ? 'locked' : watched ? 'completed' : 'active',
      });
    }

    const pVid = cfg?.practice?.video;
    if (pVid?.url && !hidden.has('practice')) {
      const pUnlocked = nodeUnlocked && diffUnlocked && isSectionOpen(cfg, d.key, 'practice', order);
      const pId = `${node.key}:practice:${d.key}`;
      const pWatched = pUnlocked && (watchedSet.has(pId) || completedSet.has(`${node.key}:${d.key}:practice`) || unit.state === 'completed');
      seenUrls.add(String(pVid.url).trim());
      items.push({
        id: pId,
        title: pVid.title || `Video luyện tập · ${node.label} (${d.label})`,
        url: pUnlocked ? pVid.url : '',
        stepLabel: d.label,
        state: !pUnlocked ? 'locked' : pWatched ? 'completed' : 'active',
      });
    }
  }

  for (const level of node.levels || []) {
    if (hasLevelConfigVideo && (node.kind === 'study' || Boolean(node.levelConfigs?.[DIFF_META.find((d) => d.step === level.key)?.key]?.video?.url))) {
      continue;
    }
    for (const video of level.videos || []) {
      if (!video?.id) continue;
      if (video.url && seenUrls.has(String(video.url).trim())) continue;
      const unlocked = nodeUnlocked && level.state !== 'locked';
      items.push({
        ...video,
        state: !unlocked ? 'locked' : video.state,
        stepLabel: video.stepLabel || level.label || '',
      });
    }
  }
  return items;
}

/** Danh sách video của chặng (unit + từng cấp). */
export function collectUnitVideos(unit) {
  const items = [];
  const seen = new Set();
  const push = (video) => {
    if (!video?.id || seen.has(video.id)) return;
    seen.add(video.id);
    items.push(video);
  };
  for (const video of unit?.videos || []) push(video);
  for (const node of unit?.pathNodes || []) {
    for (const video of collectNodeVideos(unit, node)) {
      push(video);
    }
  }
  return items;
}

export function UnitStageHeader({
  quietCta = false,
  unit,
  color: _color,
  onTestOut: _onTestOut,
  onUpgrade,
  highlight: isNextUnit = false,
  hasVideo: _hasVideo,
  testOutButtonRef: _testOutButtonRef,
  isStarted = false,
  isLockedExpanded = false,
  onTogglePreview = null,
  onStartUnit,
  onStageAction,
  onRoadmap,
  showRoadmap = true,
  attachedBottom = false,
}) {
  const { t, tr } = useLanguage();
  const hasRoadmap = showRoadmap && (unit.pathNodes || []).length > 0;
  const locked = unit.state === 'locked';
  const done = unit.state === 'completed';
  const steps = Array.isArray(unit.steps) ? unit.steps : [];
  const doneSteps = steps.filter((step) => step.state === 'completed').length;
  const totalSteps = steps.length;
  const progress = totalSteps ? doneSteps / totalSteps : 0;

  const activeAndStarted = !locked && (doneSteps > 0 || isStarted);
  const isColored = done || activeAndStarted;

  let statusLabelVi = 'Chưa học';
  let statusLabelEn = 'Not started';
  if (done) [statusLabelVi, statusLabelEn] = ['Hoàn thành', 'Completed'];
  else if (activeAndStarted) [statusLabelVi, statusLabelEn] = ['Đang học', 'In progress'];
  else if (locked && unit.requiresSubscription) [statusLabelVi, statusLabelEn] = ['Cần đăng ký gói', 'Subscription required'];
  else if (locked && unit.adminLocked) [statusLabelVi, statusLabelEn] = ['Đã khóa', 'Locked'];
  else if (locked) [statusLabelVi, statusLabelEn] = ['Chưa mở', 'Not unlocked'];
  const previousTopicName = tr(unit.previousTopicName || '') || t('chủ đề trước', 'the previous topic');
  const subtitleText = locked && unit.adminLocked
    ? t('Bài học này đang được quản trị viên khóa', 'This lesson is currently locked by an administrator')
    : unit.requiresPreviousTopic
      ? t(
        `Hoàn thành ${previousTopicName} để mở chủ đề này`,
        `Complete ${previousTopicName} to unlock this topic`,
      )
      : tr(unit.description) || (locked
        ? (unit.requiresSubscription
          ? t('Đăng ký gói để mở khóa toàn bộ bài học & thực hành', 'Subscribe to unlock all lessons and practice')
          : t('Hoàn thành bài trước để mở khóa bài này', 'Complete the previous lesson to unlock this lesson'))
        : '');

  const rawCtaLabel = unitStageCtaLabel(unit, { isNextUnit });
  const ctaLabel = (!locked && !done && !activeAndStarted && doneSteps === 0 && rawCtaLabel === 'Tiếp tục học')
    ? t('Bắt đầu học', 'Start learning')
    : tr(rawCtaLabel);
  const progressPct = totalSteps ? Math.min(100, Math.round((doneSteps / totalSteps) * 100)) : Math.round(progress * 100);
  const _stageThemeRef = resolveStageBannerPalette(unit.bannerColor, { locked, done });
  void _stageThemeRef;
  const palette = resolveLessonCardPalette(unit, { locked, done, activeAndStarted });
  const mascotSpec = resolveUnitBannerMascot(unit);

  const statusPillStyle = {
    backgroundColor: palette.pillBg,
    borderColor: palette.pillBorder,
    color: palette.pillText,
  };

  const cardClickable = (locked && typeof onTogglePreview === 'function') || (!locked && !isColored && typeof onStartUnit === 'function');
  const handleBannerCardClick = () => {
    if (locked && onTogglePreview) {
      onTogglePreview();
      return;
    }
    if (!locked && !isColored && onStartUnit) {
      onStartUnit();
    }
  };

  return (
    <div className="w-full">
      <div
        className={`dp-unit-head relative overflow-hidden px-3.5 py-3 sm:px-4 sm:py-3 ${attachedBottom
          ? 'rounded-t-[15px] rounded-b-none border-0 shadow-none'
          : 'rounded-2xl border shadow-xs'} ${cardClickable ? 'cursor-pointer hover:brightness-[0.99] transition' : ''}`}
        style={{
          background: `linear-gradient(128deg, ${palette.from} 0%, ${palette.mid} 54%, ${palette.to} 100%)`,
          borderColor: attachedBottom ? undefined : palette.borderColor,
          color: palette.textColor,
        }}
        onClick={cardClickable ? handleBannerCardClick : undefined}
        aria-expanded={locked && onTogglePreview ? isLockedExpanded : undefined}
      >
        <div className="relative z-10 space-y-2.5">
          {/* Hàng trên: Linh vật + thông tin bài */}
          <div className="flex items-start gap-3">
            <div className="relative mt-0.5 shrink-0">
              <div
                className="relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-[14px] border pointer-events-none"
                style={{
                  backgroundColor: palette.glassBg,
                  borderColor: palette.glassBorder,
                }}
              >
                <GiaSuTinHoc24hMascotAvatar
                  size={34}
                  mascotId={mascotSpec.mascotId}
                  customUrl={mascotSpec.customUrl}
                  framed
                  className={locked ? 'opacity-65 grayscale-[20%]' : ''}
                />
                {locked ? (
                  <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-amber-700 text-white shadow-xs">
                    <Lock size={10} strokeWidth={2.4} aria-hidden="true" />
                  </span>
                ) : null}
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3
                  className="dp-unit-title min-w-0 flex-1 text-[15px] sm:text-[16px] font-extrabold leading-snug tracking-tight"
                  style={{ color: palette.textColor }}
                >
                  {tr(formatUnitBannerTitle(unit))}
                </h3>
                <span
                  className="mt-0.5 inline-flex w-fit shrink-0 items-center rounded-full border px-2 py-0.5 sm:px-2.5 text-[9.5px] sm:text-[10.5px] font-extrabold uppercase tracking-wider whitespace-nowrap"
                  style={statusPillStyle}
                >
                  {t(statusLabelVi, statusLabelEn)}
                </span>
              </div>
              {subtitleText ? (
                <p
                  className="dp-unit-sub mt-1 line-clamp-2 text-[12px] sm:text-[12.5px] font-medium leading-relaxed"
                  style={{ color: palette.subTextColor }}
                >
                  {subtitleText}
                </p>
              ) : null}
            </div>
          </div>

          {locked && unit.requiresSubscription && onUpgrade ? (
            <div className="flex justify-center pt-0.5">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onUpgrade();
                }}
                className="dew-btn-amber inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-amber-600 sm:w-auto cursor-pointer"
              >
                <Crown size={13} aria-hidden="true" />
                <span>{t(`Đăng ký gói để mở Bài ${unit.index}`, `Subscribe to unlock Lesson ${unit.index}`)}</span>
              </button>
            </div>
          ) : null}

          {/* Hàng dưới: Thanh tiến độ có chấm sáng + số bài + nút đỏ + sách */}
          <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3.5">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
              <div
                className="relative h-[7px] flex-1 min-w-[44px] rounded-full"
                style={{ backgroundColor: palette.trackBg }}
              >
                {progressPct > 0 ? (
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${progressPct}%`,
                      backgroundColor: palette.progressFill,
                    }}
                  />
                ) : null}
                <span
                  className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 rounded-full transition-all duration-500"
                  style={{
                    left: `${Math.max(0, Math.min(progressPct, 97))}%`,
                    transform: progressPct > 4 ? 'translate(-50%, -50%)' : 'translate(0, -50%)',
                    backgroundColor: palette.progressDot,
                    boxShadow: `0 0 8px ${palette.progressDot}`,
                  }}
                  aria-hidden="true"
                />
              </div>
              <span
                className="dp-unit-count whitespace-nowrap text-[11px] sm:text-[12px] font-extrabold tabular-nums"
                style={{ color: palette.countTextColor }}
              >
                {t(`${doneSteps}/${totalSteps} bài · ${progressPct}%`, `${doneSteps}/${totalSteps} lessons · ${progressPct}%`)}
              </span>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-1.5 self-end sm:self-auto sm:gap-2">
              {locked && onTogglePreview ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onTogglePreview();
                  }}
                  aria-expanded={isLockedExpanded}
                  className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11.5px] sm:text-xs font-extrabold whitespace-nowrap transition hover:brightness-110 cursor-pointer"
                  style={{
                    backgroundColor: palette.guideBtnBg,
                    borderColor: palette.guideBtnBorder,
                    color: palette.guideIconColor,
                  }}
                >
                  <span>{isLockedExpanded ? t('Thu gọn', 'Show less') : t('Xem trước', 'Preview')}</span>
                  <ChevronDown
                    size={13}
                    strokeWidth={2.4}
                    className={`transition-transform duration-200 ${isLockedExpanded ? 'rotate-180' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              ) : ctaLabel && onStageAction ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onStageAction();
                  }}
                  className={`${quietCta ? 'dew-btn-white' : 'dew-btn-primary !border-white/25'} inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11.5px] sm:text-xs font-extrabold whitespace-nowrap cursor-pointer`}
                >
                  <Play size={11} fill="currentColor" aria-hidden="true" />
                  <span>{ctaLabel}</span>
                </button>
              ) : null}
              {hasRoadmap && onRoadmap ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onRoadmap();
                  }}
                  title={t('Lộ trình mốc trong chủ đề', 'Unit milestone path')}
                  aria-label={t('Lộ trình mốc trong chủ đề - mốc đã mở và đang khóa', 'Unit milestone path - unlocked and locked milestones')}
                  className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl border transition hover:brightness-110 cursor-pointer"
                  style={{
                    backgroundColor: palette.guideBtnBg,
                    borderColor: palette.guideBtnBorder,
                    color: palette.guideIconColor,
                  }}
                >
                  <BookOpen size={14} strokeWidth={2.2} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
