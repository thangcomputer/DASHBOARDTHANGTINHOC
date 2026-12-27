import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useLanguage } from '../../../context/LanguageContext';
import {
  BookOpen, Check, Crown, Dumbbell, Flame, Lock, Play, Route, Video as VideoIcon, X,
} from 'lucide-react';
import { gameSounds } from '../../../utils/sound';
import { getDewSkillThemeAttr } from '../../../utils/dewskillTheme';
import { resolvePathNodeDisplay } from '../../../../../shared/dailyPractice/pathNodeDisplay.mjs';
import { collectUnitVideos } from './PathUnitStageHeader';
import { readVideoLessonProgress } from './VideoLessonWorkspace';

const NODE_ICONS = { book: BookOpen, dumbbell: Dumbbell, flame: Flame, crown: Crown };
const LEVEL_LABELS = { learn: 'Dễ', practice: 'Vừa', challenge: 'Khó' };

function nodeStatus(state, t) {
  if (state === 'locked') return { text: t('Đang khóa', 'Locked'), tone: 'bg-slate-100 text-slate-600' };
  if (state === 'incomplete') return { text: t('Chưa xong', 'Incomplete'), tone: 'bg-red-50 text-red-700' };
  if (state === 'completed') return { text: t('Đã xong', 'Completed'), tone: 'bg-emerald-50 text-emerald-800' };
  return { text: t('Đang mở', 'Available'), tone: 'bg-amber-50 text-amber-900' };
}

function levelSummary(node, t) {
  const levels = node.levels || [];
  if (!levels.length) return '';
  const done = levels.filter((l) => l.state === 'completed').length;
  const names = levels.map((l) => t(LEVEL_LABELS[l.key] || l.label, ({ easy: 'Easy', medium: 'Medium', hard: 'Hard' })[l.key] || l.label)).join(' · ');
  return t(`${done}/${levels.length} cấp (${names})`, `${done}/${levels.length} levels (${names})`);
}

function RoadmapModalHeader({ unit, color: _color, openCount, total, onClose, t, tr }) {
  return (
    <div
      className="shrink-0 border-b border-slate-200 bg-white px-4 pb-3 pt-4 text-slate-900 sm:px-5 sm:pt-5"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-800 border border-slate-200/80">
          <Route size={22} aria-hidden="true" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-black uppercase tracking-[0.12em] text-slate-500">
            {t(`Chặng ${unit.index} · Lộ trình trong chặng`, `Unit ${unit.index} · Unit path`)}
          </p>
          <h2 id="unit-roadmap-title" className="mt-0.5 text-lg font-black leading-tight text-slate-900 sm:text-xl">
            {tr(unit.title)}
          </h2>
          <p className="mt-1 text-xs font-semibold text-slate-500">
            {t(`${openCount}/${total} mốc đã mở · từ đầu đến cuối chặng`, `${openCount}/${total} milestones unlocked · from start to end of the unit`)}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 transition hover:bg-slate-200 cursor-pointer"
          aria-label={t('Đóng', 'Close')}
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export default function PathUnitRoadmapModal({
  unit,
  color,
  onClose,
  onPickNode,
  onOpenVideo,
}) {
  const { t, tr } = useLanguage();
  const nodes = useMemo(
    () => [...(unit?.pathNodes || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [unit],
  );
  const videos = useMemo(() => collectUnitVideos(unit), [unit]);
  const hasVideo = Boolean(unit?.lesson) || videos.length > 0;

  if (!unit || !nodes.length) return null;

  const openCount = nodes.filter((n) => n.state !== 'locked').length;

  return createPortal(
    <div
      data-theme={getDewSkillThemeAttr()}
      className="fixed inset-0 z-[1200] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-labelledby="unit-roadmap-title"
        className="dew-modal flex max-h-[min(92vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <RoadmapModalHeader unit={unit} color={color} openCount={openCount} total={nodes.length} onClose={onClose} t={t} tr={tr} />
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2">
          <ol className="relative space-y-0 pl-1">
            {nodes.map((node, index) => {
              const isStudyNode = index === 0 || node.kind === 'study' || node.icon === 'book' || node.icon === 'clipboard';
              const localLesson = isStudyNode ? readVideoLessonProgress(unit?.id, node?.key) : null;
              const resolved = resolvePathNodeDisplay(unit, node, index, nodes.length, {
                lockedUnit: unit.state === 'locked',
                localLessonPct: localLesson && typeof localLesson.pct === 'number' ? localLesson.pct : null,
              });
              const locked = resolved.isLocked;
              const done = resolved.effectiveDone;
              const active = !locked && !done;
              const Icon = NODE_ICONS[node.icon] || Dumbbell;
              const status = nodeStatus(resolved.effectiveState, t);
              const summary = levelSummary(node, t);
              const canPick = !locked && onPickNode;
              const RowTag = canPick ? 'button' : 'div';
              return (
                <li key={node.key} className="relative flex gap-3 pb-5 last:pb-1">
                  {index < nodes.length - 1 ? (
                    <span
                      className={`absolute left-[1.35rem] top-10 bottom-0 w-0.5 ${locked ? 'bg-slate-200' : done ? 'bg-emerald-300' : 'bg-amber-200'}`}
                      aria-hidden="true"
                    />
                  ) : null}
                  <div className="relative z-[1] shrink-0">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl border-2 shadow-sm ${
                        locked
                          ? 'border-slate-200 bg-slate-100 text-slate-400'
                          : done
                            ? 'border-emerald-400 bg-emerald-500 text-white'
                            : active
                              ? 'border-amber-300 bg-white text-amber-700 dp-roadmap-node-glow'
                              : 'border-slate-200 bg-white text-slate-800'
                      }`}
                    >
                      {locked ? <Lock size={20} aria-hidden="true" /> : done ? <Check size={22} strokeWidth={3} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}
                    </span>
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-slate-100 border border-slate-200 px-1 text-[10px] font-black text-slate-700">
                      {index + 1}
                    </span>
                  </div>
                  <RowTag
                    type={canPick ? 'button' : undefined}
                    onClick={canPick ? () => { gameSounds.tap(); onPickNode(node.key); } : undefined}
                    className={`min-w-0 flex-1 pt-0.5 text-left ${canPick ? 'rounded-xl transition hover:bg-slate-50 active:bg-slate-100' : ''}`}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-black text-slate-900">{tr(resolved.displayLabel)}</p>
                      <span className={`rounded-lg px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${status.tone}`}>
                        {status.text}
                      </span>
                    </div>
                    {summary ? <p className="mt-0.5 text-xs font-semibold text-slate-500">{summary}</p> : null}
                    {canPick ? (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-black text-slate-900">
                        <Play size={12} fill="currentColor" aria-hidden="true" />
                        {t('Vào mốc này', 'Open this milestone')}
                      </p>
                    ) : locked ? (
                      <p className="mt-1 text-xs font-semibold text-slate-400">{t('Hoàn thành mốc trước để mở khóa', 'Complete the previous milestone to unlock this one')}</p>
                    ) : null}
                  </RowTag>
                </li>
              );
            })}
          </ol>
        </div>
        {hasVideo && onOpenVideo ? (
          <div className="border-t border-slate-100 px-4 py-3">
            <button
              type="button"
              onClick={() => {
                gameSounds.tap();
                onOpenVideo();
              }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-sm font-black text-slate-800 transition hover:bg-slate-200"
            >
              <VideoIcon size={18} aria-hidden="true" />
              {t('Video & hướng dẫn chặng', 'Unit video & guide')}
            </button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
