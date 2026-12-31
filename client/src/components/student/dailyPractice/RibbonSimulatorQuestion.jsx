import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown, BarChart3, Bold, BookOpen, Braces, Check, CheckCircle2, Clipboard, Clock,
  Columns2, Copy, Droplets, Eye, FileDown, FilePlus, FileText, Filter, GitBranch, Grid3X3,
  Hash, Heading1, Image, Layers, LayoutGrid, LayoutTemplate, Lightbulb, ListTree, Mail,
  Maximize2, Merge, PaintBucket, Palette, PanelTop, Percent, Play, PlayCircle, Printer,
  Quote, RotateCw, Save, Scissors, Search, Shapes, ShieldCheck, Sigma, Snowflake, Sparkles,
  Square, Star, Superscript, Table, TableProperties, Tag, Timer, TrendingUp, UserCheck,
  Users, Video, Volume2, Wand2, WrapText, Zap, ZoomIn,
} from 'lucide-react';
import {
  findRibbonCommand,
  getRibbonPreset,
  getRibbonPresetTabs,
  resolveInitialRibbonTabId,
} from '../../../../../shared/dailyPractice/ribbonPresets.mjs';
import { dewSound } from '../../../utils/dewSound';
import { dewClass, isGiaSuTinHoc24hAccount } from '../../../utils/giaSuTinHoc24hTheme';
import { DewRippleRing, DewSplashParticles, DewXpDeltaBadge } from './DewFeedbackFx';
import Mascot from './Mascot';

const COMMAND_ICONS = {
  save: Save,
  'file-plus': FilePlus,
  printer: Printer,
  'file-down': FileDown,
  clipboard: Clipboard,
  bold: Bold,
  palette: Palette,
  heading: Heading1,
  search: Search,
  'book-open': BookOpen,
  table: Table,
  image: Image,
  'panel-top': PanelTop,
  hash: Hash,
  sparkles: Sparkles,
  droplets: Droplets,
  'paint-bucket': PaintBucket,
  square: Square,
  maximize: Maximize2,
  'rotate-cw': RotateCw,
  'file-text': FileText,
  columns: Columns2,
  scissors: Scissors,
  'list-tree': ListTree,
  'refresh-table': TableProperties,
  footnote: Superscript,
  quote: Quote,
  mail: Mail,
  users: Users,
  'user-check': UserCheck,
  braces: Braces,
  'check-circle': CheckCircle2,
  combine: Merge,
  'wrap-text': WrapText,
  percent: Percent,
  'layout-grid': LayoutGrid,
  'bar-chart': BarChart3,
  'trending-up': TrendingUp,
  filter: Filter,
  'function-square': Sigma,
  sigma: Sigma,
  tag: Tag,
  'git-branch': GitBranch,
  eye: Eye,
  'arrow-up-down': ArrowUpDown,
  layers: Layers,
  'shield-check': ShieldCheck,
  snowflake: Snowflake,
  grid: Grid3X3,
  'zoom-in': ZoomIn,
  video: Video,
  'volume-2': Volume2,
  wand: Wand2,
  clock: Clock,
  copy: Copy,
  star: Star,
  zap: Zap,
  play: Play,
  'play-circle': PlayCircle,
  timer: Timer,
  layout: LayoutTemplate,
  shapes: Shapes,
};

function renderCommandIcon(iconKey, size = 20) {
  const Icon = COMMAND_ICONS[String(iconKey || '').toLowerCase()] || Sparkles;
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />;
}

/**
 * Câu hỏi Thực hành Mô phỏng thanh Ribbon (Word / Excel / PowerPoint) theo phong cách Giọt Nước 3D.
 */
export default function RibbonSimulatorQuestion({
  question,
  reveal = null,
  result = null,
  onChange,
  onSubmit,
  onRequestHint,
  hintShareXp = 2,
  xpDisabled = false,
  busy = false,
  standalone = false,
}) {
  const preset = useMemo(() => getRibbonPreset(question?.app || 'word'), [question?.app]);
  const tabs = useMemo(
    () => (Array.isArray(question?.tabs) && question.tabs.length > 0 ? question.tabs : getRibbonPresetTabs(question?.app || 'word')),
    [question?.tabs, question?.app],
  );
  const [activeTabId, setActiveTabId] = useState(() => resolveInitialRibbonTabId(tabs, question?.correctTabId));
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    setActiveTabId(resolveInitialRibbonTabId(tabs, question?.correctTabId));
    setSelected(null);
  }, [question?.id, tabs, question?.correctTabId]);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) || tabs[0] || { id: 'home', label: 'Home', commands: [] },
    [tabs, activeTabId],
  );

  const locked = Boolean(result);
  const xpReward = Math.max(1, Number(question?.xpReward || question?.rewardXp) || 10);
  const hintedTabId = String(reveal?.tabId || '').toLowerCase();

  const correctTabId = String(result?.correctAnswer?.tabId || question?.correctTabId || '').toLowerCase();
  const correctCommandId = String(result?.correctAnswer?.commandId || question?.correctCommandId || '').toLowerCase();
  const correctInfo = useMemo(
    () => findRibbonCommand(tabs, correctTabId, correctCommandId),
    [tabs, correctTabId, correctCommandId],
  );
  const correctPathText = result?.correctAnswer?.text || correctInfo.pathText;

  const handleSelectCommand = (tabId, commandId) => {
    if (locked || busy) return;
    dewSound.tap();
    const nextAnswer = { tabId, commandId };
    setSelected(nextAnswer);
    onChange?.(nextAnswer);
  };

  const ribbonFrame = (
    <div className="space-y-3">
      <div
        data-ribbon-simulator={preset.app}
        className="rounded-[22px] border border-slate-200/90 bg-white shadow-inner overflow-hidden"
      >
        {/* Hàng Tab trên */}
        <div
          role="tablist"
          aria-label={`Thanh công cụ ${preset.name}`}
          className="flex items-center gap-1 overflow-x-auto border-b border-slate-200/80 bg-slate-50/90 px-3 pt-2"
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab.id;
            const isHinted = !locked && hintedTabId && tab.id.toLowerCase() === hintedTabId;
            const isCorrectTargetTab = locked && !result?.correct && correctTabId && tab.id.toLowerCase() === correctTabId;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  dewSound.tap();
                  setActiveTabId(tab.id);
                }}
                style={isActive ? { borderBottomColor: preset.accent || '#2563EB', color: preset.accent || '#2563EB' } : undefined}
                className={`relative shrink-0 whitespace-nowrap rounded-t-xl px-3.5 py-2 text-xs font-extrabold transition cursor-pointer sm:text-sm ${
                  isActive
                    ? 'border-b-[3px] bg-white shadow-2xs'
                    : isCorrectTargetTab
                      ? 'border-b-2 border-emerald-400 bg-emerald-50 text-emerald-700'
                      : isHinted
                        ? 'animate-pulse bg-amber-50 text-amber-800 ring-2 ring-amber-300/90'
                        : 'border-b-[3px] border-transparent text-slate-600 hover:bg-white/70 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                {isHinted ? (
                  <span
                    className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-500 align-middle"
                    aria-label="Thẻ gợi ý"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Hàng nút lệnh bên dưới */}
        <div className="flex flex-wrap items-stretch justify-start gap-2.5 bg-gradient-to-b from-white to-slate-50/70 px-3.5 py-4 sm:gap-3 sm:px-4">
          {(activeTab.commands || []).map((cmd) => {
            const isSelected = selected?.tabId === activeTab.id && selected?.commandId === cmd.id;
            const isChosenCorrect = locked && result?.correct && isSelected;
            const isChosenWrong = locked && !result?.correct && isSelected;
            const isExpectedCmd = locked && !result?.correct
              && activeTab.id.toLowerCase() === correctTabId
              && cmd.id.toLowerCase() === correctCommandId;

            let btnStyle =
              'border-slate-200/80 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50/60 shadow-xs';
            if (isChosenCorrect || isExpectedCmd) {
              btnStyle =
                'dew-animate-pop border-emerald-400 bg-emerald-50 text-emerald-900 ring-4 ring-emerald-300 shadow-[0_10px_24px_-6px_rgba(16,185,129,0.35)]';
            } else if (isChosenWrong) {
              btnStyle =
                'dew-animate-shake border-rose-400 bg-rose-50 text-rose-900 ring-4 ring-rose-200 shadow-[0_8px_18px_-6px_rgba(244,63,94,0.28)]';
            } else if (isSelected) {
              btnStyle =
                'ring-4 ring-emerald-300 bg-emerald-50 border-emerald-300 text-emerald-900 shadow-[0_10px_24px_-6px_rgba(16,185,129,0.28)]';
            }

            return (
              <div key={`${activeTab.id}:${cmd.id}`} className="relative flex flex-col items-center">
                <button
                  type="button"
                  disabled={locked || busy}
                  onClick={() => handleSelectCommand(activeTab.id, cmd.id)}
                  data-ribbon-command={cmd.id}
                  data-selected={isSelected ? 'true' : 'false'}
                  className={`relative flex min-w-[92px] max-w-[126px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-center transition duration-150 cursor-pointer disabled:cursor-default ${btnStyle}`}
                >
                  {isChosenCorrect ? <DewRippleRing active /> : null}
                  {isChosenCorrect ? <DewSplashParticles active className="right-3 top-3" /> : null}
                  {isChosenCorrect && xpReward > 0 ? (
                    <DewXpDeltaBadge delta={xpReward} kind="gain" className="absolute -right-2 -top-3 z-20" />
                  ) : null}

                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                      isSelected || isExpectedCmd
                        ? 'border-emerald-200 bg-white text-emerald-700 shadow-2xs'
                        : 'border-slate-100 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {renderCommandIcon(cmd.icon, 20)}
                  </span>
                  <span className="text-[11px] font-bold leading-tight sm:text-xs">
                    {cmd.label}
                  </span>
                </button>

                {isSelected && !locked ? (
                  <span className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-700 shadow-sm">
                    Chạm để chọn ✓
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Xem trước trang tài liệu mờ mô phỏng */}
        <div
          aria-hidden="true"
          className="border-t border-slate-100 bg-slate-100/70 px-4 py-2.5"
        >
          <div className="mx-auto flex max-w-md items-center gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 opacity-80 shadow-2xs">
            <div className="flex-1 space-y-1.5">
              <div className="h-2 w-2/3 rounded-full bg-slate-200" />
              <div className="h-1.5 w-full rounded-full bg-slate-100" />
              <div className="h-1.5 w-4/5 rounded-full bg-slate-100" />
            </div>
            <div className="h-8 w-12 rounded-lg border border-slate-200/70 bg-slate-50" />
          </div>
        </div>
      </div>

      {locked && !result?.correct && correctPathText ? (
        <div
          role="note"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs font-bold text-emerald-800 sm:text-sm"
        >
          <span>Đường dẫn đúng: {correctPathText}</span>
          {correctTabId && activeTab.id.toLowerCase() !== correctTabId ? (
            <button
              type="button"
              onClick={() => setActiveTabId(correctInfo.tab?.id || correctTabId)}
              className="rounded-full border border-emerald-300 bg-white px-3 py-1 text-xs font-extrabold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              Mở thẻ {correctInfo.tabLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  if (!standalone) return ribbonFrame;

  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount();
  return (
    <div className="space-y-4">
      <div className={dewClass('dew-card relative overflow-hidden rounded-[30px] p-6', 'relative overflow-hidden rounded-[28px] border border-slate-200 bg-white p-6 shadow-md')}>
        <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#10B981] via-[#34D399] to-[#0EA5E9]" />

        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3.5">
            <Mascot
              mood={result ? (result.correct ? 'cheering' : 'incorrect') : 'reading'}
              size={60}
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <span className="inline-flex items-center rounded-full bg-gradient-to-r from-[#38BDF8] to-[#2563EB] px-3 py-0.5 text-[11px] font-extrabold text-white shadow-xs">
                Thực hành tương tác
              </span>
              <h2 className="text-lg font-extrabold leading-snug text-slate-900 sm:text-xl">
                {question?.prompt}
              </h2>
            </div>
          </div>

          {!locked && onRequestHint ? (
            <button
              type="button"
              disabled={Boolean(reveal) || busy}
              onClick={onRequestHint}
              className="dew-btn-white inline-flex shrink-0 items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              <Lightbulb size={14} className="text-amber-500" aria-hidden="true" />
              <span>{reveal ? 'Đã gợi ý' : 'Gợi ý'}</span>
              {!xpDisabled && !reveal && hintShareXp > 0 ? (
                <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">
                  −{hintShareXp}
                </span>
              ) : null}
            </button>
          ) : null}
        </div>

        {ribbonFrame}
      </div>

      {!locked ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs font-semibold text-slate-600 sm:text-sm">
            Chạm trực tiếp vào nút lệnh trên thanh công cụ như đang dùng {preset.name} thật
          </p>
          <button
            type="button"
            disabled={!selected || busy}
            onClick={() => onSubmit?.(selected)}
            className={isGiaSuTinHoc24h ? 'dew-btn-primary inline-flex items-center gap-1.5 px-7 py-3 text-sm font-extrabold cursor-pointer disabled:opacity-50' : 'inline-flex items-center gap-1.5 rounded-2xl bg-emerald-600 px-7 py-3 text-sm font-extrabold text-white cursor-pointer disabled:opacity-50'}
          >
            <Check size={16} strokeWidth={3} aria-hidden="true" />
            <span>Kiểm tra</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
