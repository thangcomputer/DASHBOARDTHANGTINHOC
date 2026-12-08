import { useMemo } from 'react';
import { BookOpen, Crown, Play } from 'lucide-react';
import { unitStageCtaLabel } from '../../../../../shared/dailyPractice/lastPathTopic.mjs';
import { useData } from '../../../context/DataContext';
import { useLanguage } from '../../../context/LanguageContext';
import { getStageCoachLine } from '../../../utils/dewMascotVoice';
import { DewMascotCoachAvatar, DewMascotCoachBubble, useDewMascotCoach } from '../../dewskill/DewMascotCoach';

function darken(hex, amount = 0.28) {
  const value = String(hex || '#047857').replace('#', '');
  const channel = (start) => Math.max(0, Math.round(parseInt(value.slice(start, start + 2), 16) * (1 - amount)));
  return `rgb(${channel(0)}, ${channel(2)}, ${channel(4)})`;
}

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
  unit,
  color,
  onTestOut: _onTestOut,
  onUpgrade,
  highlight: isNextUnit = false,
  hasVideo: _hasVideo,
  testOutButtonRef: _testOutButtonRef,
  isStarted = false,
  onStartUnit,
  onStageAction,
  onRoadmap,
}) {
  const hasRoadmap = (unit.pathNodes || []).length > 0;
  const locked = unit.state === 'locked';
  const done = unit.state === 'completed';
  const steps = Array.isArray(unit.steps) ? unit.steps : [];
  const doneSteps = steps.filter((step) => step.state === 'completed').length;
  const totalSteps = steps.length;
  const progress = totalSteps ? doneSteps / totalSteps : 0;

  // Lên màu khi:
  // 1. Chặng đã xong (done / đã vượt): xong chặng này rồi đến chặng khác thì mới lên màu
  // 2. Chặng đang học và đã bấm bắt đầu (doneSteps > 0 hoặc isStarted): khi bấm bắt đầu thì mới lên màu
  // Bình thường (chưa bắt đầu hoặc locked): màu xám
  const activeAndStarted = !locked && (doneSteps > 0 || isStarted);
  const isColored = done || activeAndStarted;

  const barBg = isColored ? color.to : '#94A3B8';
  const barDeep = isColored ? darken(color.to, 0.18) : '#64748B';
  let statusLabel = '';
  if (done) statusLabel = 'Đã vượt';
  else if (activeAndStarted) statusLabel = 'Đang học';
  else if (locked && unit.requiresSubscription) statusLabel = 'Cần đăng ký gói';
  else if (locked) statusLabel = 'Chưa mở';
  else statusLabel = 'Chưa bắt đầu';

  const isDewdrop = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student');
  const rawCtaLabel = unitStageCtaLabel(unit, { isNextUnit });
  const ctaLabel = (!locked && !done && !activeAndStarted && doneSteps === 0 && rawCtaLabel === 'Tiếp tục học')
    ? 'Bắt đầu học'
    : rawCtaLabel;
  const { currentUser, students } = useData() || {};
  const learnerProfile = useMemo(() => {
    const uid = String(currentUser?.id || currentUser?._id || '').trim();
    const matchedStudent = uid && Array.isArray(students)
      ? students.find((s) => String(s?.id || s?._id || '') === uid)
      : null;
    if (!matchedStudent) return currentUser;
    return { ...currentUser, ...matchedStudent, profile: matchedStudent, user: currentUser };
  }, [currentUser, students]);
  const { language: appLanguage } = useLanguage();
  const coachLang = appLanguage === 'en' ? 'en' : 'vi';
  const progressPct = totalSteps ? Math.min(100, Math.round((doneSteps / totalSteps) * 100)) : Math.round(progress * 100);
  const showStageCoach = Boolean(isDewdrop && !locked);
  const stageCoachLine = useMemo(() => {
    if (!showStageCoach) return '';
    return getStageCoachLine({
      user: learnerProfile,
      stageTitle: unit.title,
      progressPct,
      done,
      lang: coachLang,
    });
  }, [showStageCoach, learnerProfile, unit.title, progressPct, done, coachLang]);
  const stageCoach = useDewMascotCoach({
    message: stageCoachLine,
    lang: coachLang,
    autoSpeak: Boolean(showStageCoach && !done && isNextUnit),
    speakKey: `stage-banner:${unit.id || unit.index}`,
  });

  if (isDewdrop) {
    return (
      <div className="w-full">
        <div
          className={`rounded-[24px] p-5 text-white shadow-[0_14px_30px_-10px_rgba(5,150,105,0.36)] relative overflow-visible ${!locked && !isColored ? 'cursor-pointer hover:brightness-[1.03] transition' : ''}`}
          style={{
            background: locked
              ? 'linear-gradient(180deg, #94A3B8 0%, #64748B 100%)'
              : 'var(--dew-primary-grad)',
          }}
          onClick={!locked && !isColored && onStartUnit ? onStartUnit : undefined}
        >
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[24px]" aria-hidden="true">
            <span className="absolute -right-10 -top-10 h-36 w-36 rounded-full bg-white/15 blur-xl" />
          </div>
          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <span className="inline-flex rounded-full border border-white/25 bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white whitespace-nowrap">
                Chặng {unit.index}{statusLabel ? ` · ${statusLabel}` : ''}
              </span>
              <h3 className="mt-2 text-[19px] sm:text-xl font-black leading-snug text-white">{unit.title}</h3>
              {unit.description ? (
                <p className="mt-1 line-clamp-1 text-xs font-medium text-white/85">{unit.description}</p>
              ) : null}
            </div>
            {!locked ? (
              <div className="relative z-30 flex shrink-0 items-center">
                {stageCoach.typedText ? (
                  <DewMascotCoachBubble
                    text={stageCoach.typedText}
                    isTyping={stageCoach.isTyping}
                    isSpeaking={stageCoach.isSpeaking}
                    isVisible={stageCoach.isBubbleVisible}
                    isFadingOut={stageCoach.isFadingOut}
                    floating
                    onSpeak={() => stageCoach.speakNow(true)}
                    onBubbleClick={stageCoach.revealOrReplay}
                  />
                ) : null}
                <DewMascotCoachAvatar
                  size={76}
                  isTalking={stageCoach.isTalking}
                  framed
                  onClick={(event) => {
                    event.stopPropagation();
                    stageCoach.summonCoach();
                  }}
                />
              </div>
            ) : null}
          </div>

          <div className="relative z-10 mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/25">
                <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${progressPct}%` }} />
              </div>
              <span className="whitespace-nowrap text-[11px] font-bold tabular-nums text-emerald-50">
                {doneSteps}/{totalSteps} bài · {progressPct}%
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {ctaLabel && onStageAction ? (
                <button
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onStageAction();
                  }}
                  className="dew-btn-white inline-flex shrink-0 items-center justify-center gap-1.5 px-4 py-2 text-xs font-extrabold whitespace-nowrap cursor-pointer"
                >
                  <Play size={12} fill="currentColor" aria-hidden="true" />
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
                  title="Lộ trình mốc trong chặng"
                  aria-label="Lộ trình mốc trong chặng - mốc đã mở và đang khóa"
                  className="hidden sm:flex h-9 w-9 items-center justify-center rounded-full border border-white/45 bg-white/20 text-white backdrop-blur-md transition hover:bg-white/30 cursor-pointer"
                >
                  <BookOpen size={17} strokeWidth={2.2} aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>
        </div>
        {locked && unit.requiresSubscription && onUpgrade ? (
          <div className="mt-2.5 flex justify-center">
            <button
              type="button"
              onClick={onUpgrade}
              className="dew-btn-amber inline-flex items-center gap-1.5 px-4 py-2 text-xs font-extrabold whitespace-nowrap cursor-pointer"
            >
              <Crown size={13} aria-hidden="true" />
              <span>Đăng ký gói để mở Chặng {unit.index}</span>
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="w-full">
      <div
        className={`duo-stage-banner relative flex items-stretch overflow-hidden rounded-2xl text-white shadow-[0_6px_18px_rgba(21,128,61,0.16)] ${!locked && !isColored ? 'cursor-pointer hover:brightness-105 transition-all' : ''}`}
        style={{ background: `linear-gradient(180deg, ${barBg} 0%, ${barDeep} 100%)` }}
        onClick={!locked && !isColored && onStartUnit ? onStartUnit : undefined}
      >
        <div className="min-w-0 flex-1 px-4 py-3 sm:px-5 sm:py-3.5">
          <p className="text-[11px] font-black uppercase tracking-[0.14em] text-white/85">
            Chặng {unit.index}
            {statusLabel ? ` · ${statusLabel}` : ''}
          </p>
          <h3 className="mt-0.5 truncate text-lg font-black leading-tight sm:text-xl">{unit.title}</h3>
          {unit.description ? (
            <p className="mt-0.5 line-clamp-2 text-xs font-medium text-white/80 sm:line-clamp-1">{unit.description}</p>
          ) : null}
          <div className="mt-2 flex max-w-[220px] items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/20">
              <div
                className="h-full rounded-full bg-white transition-all duration-500"
                style={{ width: `${Math.round(progress * 100)}%` }}
              />
            </div>
            <span className="text-[10px] font-black tabular-nums text-white/90">{doneSteps}/{totalSteps}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-stretch justify-center gap-2 border-l border-white/25 px-3 py-3 sm:px-4">
          {ctaLabel && onStageAction ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onStageAction();
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-2.5 text-xs font-black text-emerald-700 shadow-sm transition hover:bg-emerald-50"
            >
              <Play size={14} fill="currentColor" aria-hidden="true" />
              {ctaLabel}
            </button>
          ) : null}
          {hasRoadmap && onRoadmap ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onRoadmap();
              }}
              title="Lộ trình mốc trong chặng"
              aria-label="Lộ trình mốc trong chặng - mốc đã mở và đang khóa"
              className="duo-stage-roadmap-btn flex h-11 w-11 items-center justify-center self-center rounded-xl text-emerald-800"
            >
              <BookOpen size={22} strokeWidth={2.4} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
      {locked && unit.requiresSubscription && onUpgrade ? (
        <div className="mt-2 flex justify-center">
          <button
            type="button"
            onClick={onUpgrade}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-black text-white shadow-sm transition hover:bg-amber-600 cursor-pointer"
          >
            <Crown size={13} aria-hidden="true" />
            <span>Đăng ký gói để mở Chặng {unit.index}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
