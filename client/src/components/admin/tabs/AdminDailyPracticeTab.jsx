import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Bot, Check, CheckCircle2, ChevronDown, ChevronRight, Clapperboard, ClipboardCheck, Download, Eye, EyeOff, FileSpreadsheet, FileText, Flame, Gamepad2, ImagePlus, Loader2, Lock, Palette, Paperclip, Pencil, PlayCircle, Plus, RotateCcw, Route, Send, Sparkles, Trash2, Trophy, Unlock, Upload, X,
} from 'lucide-react';
import api, { resolveMediaUrl } from '../../../services/api';
import dailyPracticeApi from '../../../services/dailyPracticeApi';
import lessonPracticeApi from '../../../services/lessonPracticeApi';
import { useToast } from '../../../utils/useToast';
import {
  DIFFICULTIES, QUESTION_TYPES, TOPIC_COLORS, TOPIC_ICONS, difficultyMeta, topicColor, topicIcon,
} from '../../../utils/dailyPractice';
import { RIBBON_APPS, findRibbonCommand, getRibbonPreset, getRibbonPresetTabs } from '../../../../../shared/dailyPractice/ribbonPresets.mjs';
import {
  DEFAULT_STAGE_BANNER_COLOR,
  STAGE_BANNER_COLOR_PRESETS,
  STAGE_BANNER_MASCOT_PRESETS,
  normalizeStageBannerColor,
  resolveUnitBannerMascot,
} from '../../../../../shared/dailyPractice/stageBannerTheme.mjs';
import { UnitStageHeader } from '../../student/dailyPractice/PathUnitStageHeader';
import AdminMilestoneEditor, { VideoChecksEditor, normalizeLevelConfigs } from './AdminMilestoneEditor';
import { normalizeExercises } from './AdminDropletExerciseEditor';
import AdminFreePortalMaterialsPanel from './AdminFreePortalMaterialsPanel';
import { cmsConfirmAction } from '../../../utils/cmsDialog';
import CmsSelect from '../../ui/CmsSelect';
import { useLanguage } from '../../../context/LanguageContext';
import giaSuTinHoc24hClassApi, { giaSuTinHoc24hClassErrorMessage } from '../../../services/giaSuTinHoc24hClassApi';
import { loadXlsx } from '../../../utils/loadXlsx';
import DailyPracticeCurriculumImportModal from './DailyPracticeCurriculumImportModal';
import {
  createClassExportWorkbook,
  createClassTemplateWorkbook,
  parseClassWorkbook,
  safeWorkbookFilename,
} from '../../../utils/dailyPracticeClassWorkbook';

const TYPE_IDS = Object.keys(QUESTION_TYPES);
const AI_TYPE_IDS = ['mcq', 'truefalse', 'order', 'match', 'fill', 'sort'];
const INPUT = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-200';
const LABEL = 'mb-1 block text-xs font-bold text-slate-600';
const UNIT_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,.png,.jpg,.jpeg,.webp,.gif';
const AI_SOURCE_FILE_ACCEPT = '.pdf,.docx,.xlsx,.xlsm,.xls,.pptx,.png,.jpg,.jpeg,.webp';
const AI_SOURCE_FILE_MAX_BYTES = 25 * 1024 * 1024;

/** Ô ảnh bài học: dán URL hoặc tải từ máy → `/uploads/...`. */
function UnitImageField({
  id = 'dp-unit-image',
  value,
  onChange,
  label = 'Ảnh minh họa bài học',
  compact = false,
}) {
  const { tr } = useLanguage();
  const toast = useToast();
  const [uploading, setUploading] = useState(false);
  const url = String(value || '');

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error(tr('Chỉ chọn file ảnh (PNG/JPG/WebP/GIF)'));
      return;
    }
    setUploading(true);
    try {
      const data = await api.settings.uploadTrainingFile(file);
      if (!data?.success || !data.fileUrl) throw new Error(tr(data?.message || 'Upload thất bại'));
      onChange(data.fileUrl);
      toast.success(tr('Đã tải ảnh lên máy chủ'));
    } catch (err) {
      toast.error(tr(err.message || 'Không tải được ảnh'));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={compact ? 'space-y-2' : ''}>
      {label ? <label className={LABEL} htmlFor={id}>{tr(label)}</label> : null}
      <div className={`flex flex-col gap-2 sm:flex-row sm:items-stretch ${compact ? '' : 'mt-0'}`}>
        <input
          id={id}
          className={`${INPUT} ${compact ? '!py-1.5' : ''} min-w-0 flex-1`}
          value={url}
          maxLength={500}
          onChange={(e) => onChange(e.target.value)}
          placeholder={tr('https://... hoặc /uploads/...')}
          aria-label={tr('URL ảnh minh họa bài học')}
        />
        <label
          className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 text-xs font-black text-sky-700 transition hover:bg-sky-100 ${uploading ? 'pointer-events-none opacity-60' : ''} ${compact ? 'py-1.5' : 'py-2'}`}
        >
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} aria-hidden="true" />}
          {uploading ? tr('Đang tải…') : tr('Tải từ máy')}
          <input type="file" className="hidden" accept={UNIT_IMAGE_ACCEPT} disabled={uploading} onChange={handleUpload} />
        </label>
      </div>
      <p className="mt-1 text-[11px] text-slate-500">{tr('PNG/JPG/WebP · gợi ý khoảng 512px. Dán link hoặc tải từ máy. Để trống nếu dùng linh vật mặc định.')}</p>
      {url.trim() ? (
        <div className="mt-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2">
          <img
            src={resolveMediaUrl(url.trim()) || url.trim()}
            alt=""
            className="h-16 w-16 rounded-lg object-contain bg-slate-50 ring-1 ring-slate-200"
            onError={(e) => { e.currentTarget.style.opacity = '0.35'; }}
          />
          <button type="button" className="text-xs font-bold text-red-600 hover:underline" onClick={() => onChange('')}>
            {tr('Xóa ảnh')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/** Bộ chọn màu nền & linh vật bài học dùng trong phần tùy chỉnh giao diện. */
function UnitBannerAppearanceEditor({
  idPrefix = 'dp-unit',
  title = '',
  description = '',
  bannerColor = '',
  bannerMascot = '',
  imageUrl = '',
  onChangeColor,
  onChangeMascot,
  onChangeImageUrl,
}) {
  const { tr } = useLanguage();
  const [hexDraft, setHexDraft] = useState(bannerColor || '');
  useEffect(() => {
    setHexDraft(bannerColor || '');
  }, [bannerColor]);

  const effectiveHex = normalizeStageBannerColor(bannerColor) || DEFAULT_STAGE_BANNER_COLOR;
  const resolvedMascot = resolveUnitBannerMascot({ bannerMascot, imageUrl });
  const isAutoSelected = resolvedMascot.mode === 'auto';
  const isCustomSelected = resolvedMascot.mode === 'custom' || bannerMascot === 'custom';

  const previewUnit = {
    id: `${idPrefix}-preview`,
    index: 1,
    title: String(title || '').trim() || 'Bắt đầu',
    description: String(description || '').trim() || 'Làm quen với màn hình nền, nút Bắt đầu và biểu tượng cơ bản.',
    bannerColor: effectiveHex,
    bannerMascot,
    imageUrl,
    state: 'active',
    steps: [
      { state: 'active' }, { state: 'active' }, { state: 'active' },
      { state: 'active' }, { state: 'active' }, { state: 'active' },
    ],
    pathNodes: [{ key: 'study', icon: 'book' }],
  };

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/75 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-black text-slate-800">
          <Palette size={14} className="text-red-600" aria-hidden="true" />
          <span>{tr('Giao diện bài học (Màu nền & Linh vật)')}</span>
        </span>
        {(bannerColor || bannerMascot || imageUrl) ? (
          <button
            type="button"
            onClick={() => {
              onChangeColor('');
              onChangeMascot('');
              onChangeImageUrl('');
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 !shadow-none cursor-pointer"
          >
            <RotateCcw size={11} aria-hidden="true" /> {tr('Đặt lại mặc định')}
          </button>
        ) : null}
      </div>

      {/* Xem trước trực tiếp */}
      <div className="pointer-events-none">
        <UnitStageHeader
          unit={previewUnit}
          color={{ to: effectiveHex }}
          highlight
          onStageAction={() => {}}
          onRoadmap={() => {}}
        />
      </div>

      {/* 1. Màu nền banner */}
      <div className="space-y-1.5">
        <label className={LABEL} htmlFor={`${idPrefix}-color-hex`}>{tr('Màu nền bài học')}</label>
        <div className="flex flex-wrap items-center gap-1.5">
          {STAGE_BANNER_COLOR_PRESETS.map((preset) => {
            const active = effectiveHex === preset.hex;
            return (
              <button
                key={preset.id}
                type="button"
                title={tr(preset.label)}
                aria-label={tr(preset.label)}
                onClick={() => onChangeColor(preset.hex === DEFAULT_STAGE_BANNER_COLOR ? '' : preset.hex)}
                className={`relative h-8 w-10 rounded-lg border transition cursor-pointer !shadow-none ${
                  active ? 'border-slate-900 ring-2 ring-red-500 scale-105' : 'border-white shadow-2xs hover:scale-105'
                }`}
                style={{ background: `linear-gradient(128deg, ${preset.from} 0%, ${preset.mid} 55%, ${preset.to} 100%)` }}
              >
                {active ? (
                  <span className="absolute inset-0 flex items-center justify-center text-white drop-shadow">
                    <Check size={14} strokeWidth={3} aria-hidden="true" />
                  </span>
                ) : null}
              </button>
            );
          })}

          <label
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            title={tr('Chọn màu tùy ý')}
          >
            <input
              type="color"
              value={effectiveHex}
              onChange={(e) => onChangeColor(e.target.value.toUpperCase())}
              className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
              aria-label={tr('Bảng chọn màu nền tùy ý')}
            />
            <span>{tr('Tự chọn')}</span>
          </label>

          <input
            id={`${idPrefix}-color-hex`}
            type="text"
            value={hexDraft}
            maxLength={7}
            onChange={(e) => {
              const raw = e.target.value;
              setHexDraft(raw);
              if (!raw.trim()) {
                onChangeColor('');
                return;
              }
              const parsed = normalizeStageBannerColor(raw);
              if (parsed) onChangeColor(parsed);
            }}
            placeholder={DEFAULT_STAGE_BANNER_COLOR}
            className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs uppercase text-slate-800 outline-none focus:border-slate-900"
            aria-label={tr('Mã màu hex nền bài học')}
          />
        </div>
      </div>

      {/* 2. Linh vật banner */}
      <div className="space-y-1.5">
        <span className={LABEL}>{tr('Linh vật bài học')}</span>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              onChangeMascot('');
              onChangeImageUrl('');
            }}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold transition !shadow-none cursor-pointer ${
              isAutoSelected
                ? 'border-red-500 bg-red-50 text-red-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tr('Tự động (theo tài khoản)')}
          </button>
          <button
            type="button"
            onClick={() => onChangeMascot('custom')}
            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-extrabold transition !shadow-none cursor-pointer ${
              isCustomSelected
                ? 'border-red-500 bg-red-50 text-red-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tr('Tải ảnh riêng / URL')}
          </button>
        </div>

        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
          {STAGE_BANNER_MASCOT_PRESETS.map((m) => {
            const active = resolvedMascot.mode === 'preset' && resolvedMascot.mascotId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                title={tr(m.label)}
                onClick={() => onChangeMascot(m.id)}
                className={`flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center transition !shadow-none cursor-pointer ${
                  active
                    ? 'border-red-500 bg-red-50/80 ring-1 ring-red-500'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <img src={m.image} alt={tr(m.label)} className="h-9 w-9 object-contain select-none" draggable={false} />
                <span className="line-clamp-1 w-full text-[10px] font-bold text-slate-700">{tr(m.label)}</span>
              </button>
            );
          })}
        </div>

        {isCustomSelected ? (
          <div className="pt-1.5">
            <UnitImageField
              id={`${idPrefix}-custom-mascot-url`}
              value={imageUrl}
              onChange={(nextUrl) => {
                onChangeMascot('custom');
                onChangeImageUrl(nextUrl);
              }}
              label={tr('Ảnh linh vật tải lên hoặc URL')}
              compact
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Modal({ title, onClose, children, footer, wide = false, extraWide = false, square = false }) {
  const squareSize = 'min(calc(100vw - 2rem), calc(100dvh - 2rem), 36rem)';
  return createPortal(
    <div className="fixed inset-0 z-[9300] flex items-center justify-center bg-slate-950/50 p-4" role="presentation">
      <div
        className={`flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${square ? 'max-w-none' : extraWide ? 'max-w-6xl' : wide ? 'max-w-3xl' : 'max-w-lg'}`}
        style={square ? { width: squareSize, height: squareSize } : undefined}
        role="dialog"
        aria-modal="true"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="text-base font-black text-slate-900">{title}</h3>
          <button type="button" onClick={onClose} aria-label="Đóng" className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 !shadow-none"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ── Chủ đề ───────────────────────────────────────────────────────────────────
function TopicModal({ topic, courseName = '', onClose, onSaved }) {
  const toast = useToast();
  const { tr } = useLanguage();
  const [form, setForm] = useState(() => ({
    name: topic?.name || '',
    description: topic?.description || '',
    icon: topic?.icon || 'book',
    color: topic?.color || 'red',
    sortOrder: topic?.sortOrder || 0,
    active: topic?.active !== false,
    unlockMode: ['sequential', 'open', 'locked'].includes(topic?.unlockMode) ? topic.unlockMode : 'sequential',
    requireSubscription: Boolean(topic?.requireSubscription),
    lessonSubjectId: topic?.lessonSubjectId || '',
    lessonUnitIds: topic?.lessonUnitIds || [],
  }));
  const [saving, setSaving] = useState(false);
  const [lessonSubjects, setLessonSubjects] = useState(null);
  const [lessonUnits, setLessonUnits] = useState({ subjectId: '', rows: null });
  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    let alive = true;
    lessonPracticeApi.admin.subjects()
      .then((res) => { if (alive) setLessonSubjects(res?.data || []); })
      .catch(() => { if (alive) setLessonSubjects([]); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const subjectId = form.lessonSubjectId;
    if (!subjectId) return undefined;
    let alive = true;
    lessonPracticeApi.admin.units(subjectId)
      .then((res) => { if (alive) setLessonUnits({ subjectId, rows: res?.data || [] }); })
      .catch(() => { if (alive) setLessonUnits({ subjectId, rows: [] }); });
    return () => { alive = false; };
  }, [form.lessonSubjectId]);

  const unitRows = lessonUnits.subjectId === form.lessonSubjectId ? lessonUnits.rows : null;
  const toggleUnit = (unitId) => set({
    lessonUnitIds: form.lessonUnitIds.includes(unitId)
      ? form.lessonUnitIds.filter((id) => id !== unitId)
      : [...form.lessonUnitIds, unitId],
  });

  const save = async () => {
    setSaving(true);
    try {
      const saved = topic ? await dailyPracticeApi.admin.updateTopic(topic.id, form) : await dailyPracticeApi.admin.createTopic(form);
      await onSaved(saved);
      toast.success(tr(topic ? 'Đã cập nhật chủ đề' : 'Đã thêm chủ đề'));
    } catch (err) {
      toast.error(tr(err.message));
    } finally {
      setSaving(false);
    }
  };
  const title = topic
    ? tr('Sửa chủ đề')
    : (courseName ? `${tr('Tạo chủ đề cho khóa')} · ${courseName}` : tr('Thêm chủ đề'));

  return (
    <Modal
      title={title}
      onClose={onClose}
      square
      footer={(
        <>
          <button type="button" onClick={onClose} className="cms-btn cms-btn-outline">{tr('Hủy')}</button>
          <button type="button" onClick={save} disabled={saving || !form.name.trim()} className="cms-btn cms-btn-primary">
            {saving && <Loader2 size={16} className="animate-spin" />} {tr('Lưu')}
          </button>
        </>
      )}
    >
      <div className="space-y-3">
        {courseName ? (
          <p className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800">
            {tr('Chủ đề mới sẽ tự động được gắn vào khóa học:')} {courseName}
          </p>
        ) : null}
        <div>
          <label className={LABEL} htmlFor="dp-topic-name">{tr('Tên chủ đề')}</label>
          <input id="dp-topic-name" className={INPUT} value={form.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} placeholder={tr('Ví dụ: Microsoft Excel')} />
        </div>
        <div>
          <label className={LABEL} htmlFor="dp-topic-desc">{tr('Mô tả ngắn')}</label>
          <input id="dp-topic-desc" className={INPUT} value={form.description} maxLength={240} onChange={(e) => set({ description: e.target.value })} placeholder={tr('Bảng tính, hàm và biểu đồ')} />
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/60 p-3">
          <label className={LABEL} htmlFor="dp-topic-unlock-mode">{tr('Mở khóa chủ đề')}</label>
          <CmsSelect
            id="dp-topic-unlock-mode"
            className={INPUT}
            value={form.unlockMode}
            onChange={(e) => set({ unlockMode: ['sequential', 'open', 'locked'].includes(e.target.value) ? e.target.value : 'sequential' })}
          >
            <option value="sequential">{tr('Theo trình tự (mặc định, chờ chủ đề trước)')}</option>
            <option value="open">{tr('Mở sẵn, không chờ chủ đề trước')}</option>
            <option value="locked">{tr('Khóa chủ đề (Admin khóa)')}</option>
          </CmsSelect>
          <p className="mt-1 text-xs text-slate-500">
            {tr('Chủ đề theo trình tự chỉ mở sau khi hoàn thành tất cả bài trong chủ đề liền trước. Admin khóa sẽ khóa cả khi học viên đã mua khóa.')}
          </p>
        </div>
        <details open={Boolean(topic)} className="rounded-xl border border-slate-200">
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-bold text-slate-700">
            {tr('Cài đặt nâng cao')}
          </summary>
          <div className="space-y-3 border-t border-slate-200 p-3">
            <div>
              <span className={LABEL}>{tr('Biểu tượng')}</span>
              <div className="grid grid-cols-6 gap-2">
                {Object.entries(TOPIC_ICONS).map(([key, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => set({ icon: key })}
                    aria-label={key}
                    className={`flex h-10 items-center justify-center rounded-xl border-2 ${form.icon === key ? 'border-slate-200 bg-slate-100 text-slate-700' : 'border-slate-200 text-slate-500'}`}
                  >
                    <Icon size={18} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className={LABEL}>{tr('Màu')}</span>
              <div className="flex flex-wrap gap-2">
                {Object.entries(TOPIC_COLORS).map(([key, color]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => set({ color: key })}
                    aria-label={key}
                    className={`h-9 w-9 rounded-full ring-offset-2 ${form.color === key ? 'ring-2 ring-slate-900' : ''}`}
                    style={{ background: `linear-gradient(180deg, ${color.from}, ${color.to})` }}
                  />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={LABEL} htmlFor="dp-topic-order">{tr('Thứ tự hiển thị')}</label>
                <input id="dp-topic-order" type="number" className={INPUT} value={form.sortOrder} onChange={(e) => set({ sortOrder: Number(e.target.value) })} />
              </div>
              <label className="mt-6 flex items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} className="h-4 w-4 accent-slate-900" />
                {tr('Hiển thị cho học viên')}
              </label>
            </div>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2.5 text-xs font-bold text-amber-900">
              <input
                type="checkbox"
                checked={form.requireSubscription}
                onChange={(e) => set({ requireSubscription: e.target.checked })}
                className="h-4 w-4 accent-amber-600"
              />
              <span>{tr('Khóa toàn bộ chủ đề (bắt buộc mua gói mới được mở, kể cả Bài 1)')}</span>
            </label>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
              <label className={`${LABEL} flex items-center gap-1.5`} htmlFor="dp-topic-lesson">
                <PlayCircle size={14} className="text-slate-700" /> {tr('Video bài giảng liên quan')}
              </label>
              <p className="mb-2 text-xs text-slate-500">
                {tr('Học viên luyện xong chủ đề sẽ được gợi ý xem video này; đang học video sẽ được gợi ý luyện chủ đề này.')}
              </p>
              <CmsSelect
                id="dp-topic-lesson"
                className={INPUT}
                value={form.lessonSubjectId}
                disabled={lessonSubjects === null}
                onChange={(e) => set({ lessonSubjectId: e.target.value, lessonUnitIds: [] })}
              >
                <option value="">{lessonSubjects === null ? tr('Đang tải môn học…') : tr('Không gắn video')}</option>
                {(lessonSubjects || []).map((subject) => (
                  <option key={subject.id} value={subject.id}>{subject.name}</option>
                ))}
              </CmsSelect>
              {form.lessonSubjectId && (
                <div className="mt-2">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">
                    {tr('Buổi cụ thể')} <span className="font-normal text-slate-400">({tr('bỏ trống = cả môn')})</span>
                  </span>
                  {unitRows === null ? (
                    <p className="flex items-center gap-1.5 text-xs text-slate-500"><Loader2 size={13} className="animate-spin" /> {tr('Đang tải buổi học…')}</p>
                  ) : unitRows.length ? (
                    <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5">
                      {unitRows.map((unit, index) => (
                        <label key={unit.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50">
                          <input
                            type="checkbox"
                            checked={form.lessonUnitIds.includes(unit.id)}
                            onChange={() => toggleUnit(unit.id)}
                            className="h-4 w-4 accent-slate-900"
                          />
                          <span className="min-w-0 flex-1 truncate">{index + 1}. {unit.title}</span>
                          <span className="shrink-0 text-[11px] text-slate-400">{(unit.videos || []).length} video</span>
                        </label>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">{tr('Môn này chưa có buổi học.')}</p>
                  )}
                </div>
              )}
            </div>
          </div>
        </details>
      </div>
    </Modal>
  );
}

// ── Soạn câu hỏi ─────────────────────────────────────────────────────────────
function blankQuestion(type, difficulty) {
  return {
    type,
    difficulty,
    prompt: '',
    imageUrl: '',
    hint: '',
    explanation: '',
    forTestOut: false,
    status: 'published',
    options: ['', '', '', ''],
    correctIndex: 0,
    answerBool: true,
    items: ['', '', ''],
    pairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }],
    text: '',
    distractors: [],
    groups: [{ name: '', items: [] }, { name: '', items: [] }],
    app: 'word',
    correctTabId: 'references',
    correctCommandId: 'table_of_contents',
    xpReward: 10,
  };
}

function fromQuestion(q) {
  const base = blankQuestion(q.type, q.difficulty);
  return {
    ...base,
    ...Object.fromEntries(Object.entries(q).filter(([, value]) => value !== undefined && value !== null)),
  };
}

function ListEditor({ values, onChange, min = 2, max = 8, placeholder, ordered = false, renderPrefix }) {
  const update = (index, value) => onChange(values.map((v, i) => (i === index ? value : v)));
  const move = (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= values.length) return;
    const next = [...values];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {values.map((value, index) => (
        <div key={index} className="flex items-center gap-2">
          {renderPrefix ? renderPrefix(index) : ordered && <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-black text-white">{index + 1}</span>}
          <input className={INPUT} value={value} onChange={(e) => update(index, e.target.value)} placeholder={`${placeholder} ${index + 1}`} />
          {ordered && (
            <span className="flex shrink-0 flex-col">
              <button type="button" onClick={() => move(index, -1)} aria-label="Lên" className="p-0.5 text-slate-400 hover:text-slate-700 !shadow-none"><ArrowUp size={13} /></button>
              <button type="button" onClick={() => move(index, 1)} aria-label="Xuống" className="p-0.5 text-slate-400 hover:text-slate-700 !shadow-none"><ArrowDown size={13} /></button>
            </span>
          )}
          <button type="button" disabled={values.length <= min} onClick={() => onChange(values.filter((_, i) => i !== index))} aria-label="Xóa" className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 !shadow-none">
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      {values.length < max && (
        <button type="button" onClick={() => onChange([...values, ''])} className="flex items-center gap-1 text-xs font-bold text-slate-700 !shadow-none">
          <Plus size={14} /> Thêm dòng
        </button>
      )}
    </div>
  );
}

const splitList = (text) => String(text || '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean);

function QuestionModal({
  topicId,
  question,
  defaultDifficulty,
  units = [],
  defaultUnitId = '',
  lockUnit = false,
  defaultNodeKey = '',
  lockNodeKey = false,
  onClose,
  onSaved,
}) {
  const toast = useToast();
  const [form, setForm] = useState(() => (question
    ? { ...fromQuestion(question), forTestOut: false }
    : {
      ...blankQuestion('mcq', defaultDifficulty || 'easy'),
      unitId: defaultUnitId,
      nodeKey: defaultNodeKey || '',
      forTestOut: false,
    }));
  const [saving, setSaving] = useState(false);
  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));
  const blanks = useMemo(() => [...String(form.text || '').matchAll(/\{\{([^{}]+)\}\}/g)].map((m) => m[1]), [form.text]);
  const lockedUnitId = form.unitId || defaultUnitId || '';
  const lockedUnit = lockUnit && lockedUnitId ? units.find((u) => u.id === lockedUnitId) : null;
  const lockedUnitIndex = lockUnit && lockedUnitId ? units.findIndex((u) => u.id === lockedUnitId) : -1;
  const selectedUnit = units.find((u) => u.id === (form.unitId || ''));
  const selectedNode = (selectedUnit?.pathNodes || []).find((n) => n.key === (form.nodeKey || ''));

  const payload = () => {
    const body = {
      topicId, type: form.type, difficulty: form.difficulty, prompt: form.prompt, imageUrl: form.imageUrl,
      hint: form.hint, explanation: form.explanation, status: form.status, unitId: form.unitId || '',
      nodeKey: form.unitId ? (form.nodeKey || '') : '',
      forTestOut: false,
    };
    if (form.type === 'mcq') Object.assign(body, { options: form.options.filter((o) => o.trim()), correctIndex: form.correctIndex });
    if (form.type === 'truefalse') body.answerBool = form.answerBool;
    if (form.type === 'order') body.items = form.items.filter((o) => o.trim());
    if (form.type === 'match') body.pairs = form.pairs.filter((p) => p.left.trim() && p.right.trim());
    if (form.type === 'fill') Object.assign(body, { text: form.text, distractors: form.distractors });
    if (form.type === 'sort') body.groups = form.groups.filter((g) => g.name.trim() && g.items.length);
    if (form.type === 'ribbon_sim') {
      const tabs = getRibbonPresetTabs(form.app || 'word');
      Object.assign(body, {
        app: form.app || 'word',
        tabs,
        correctTabId: form.correctTabId,
        correctCommandId: form.correctCommandId,
        xpReward: Math.max(1, Number(form.xpReward) || 10),
      });
    }
    return body;
  };

  const EXPLAIN_MIN = 10;
  const explainOk = String(form.explanation || '').trim().length >= EXPLAIN_MIN;
  const hintDup = form.hint.trim() && form.explanation.trim()
    && form.hint.trim().toLocaleLowerCase('vi') === form.explanation.trim().toLocaleLowerCase('vi');

  const save = async () => {
    if (form.status === 'published') {
      if (!explainOk) {
        toast.error(`Cần nhập Giải thích chi tiết (ít nhất ${EXPLAIN_MIN} ký tự) khi xuất bản.`);
        return;
      }
      if (hintDup) {
        toast.error('Giải thích không được trùng nội dung Gợi ý.');
        return;
      }
    }
    setSaving(true);
    try {
      const saved = question
        ? await dailyPracticeApi.admin.updateQuestion(question.id, payload())
        : await dailyPracticeApi.admin.createQuestion(payload());
      toast.success(question ? 'Đã cập nhật câu hỏi' : 'Đã thêm câu hỏi');
      onSaved(saved);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      wide
      title={question ? 'Sửa câu hỏi' : 'Soạn câu hỏi mới'}
      onClose={onClose}
      footer={(
        <>
          <CmsSelect wrapperClassName="w-auto" className={`${INPUT} !w-auto`} value={form.status} onChange={(e) => set({ status: e.target.value })} aria-label="Trạng thái">
            <option value="published">Xuất bản cho học viên</option>
            <option value="draft">Lưu nháp</option>
          </CmsSelect>
          <button type="button" onClick={onClose} className="cms-btn cms-btn-outline">Hủy</button>
          <button type="button" onClick={save} disabled={saving} className="cms-btn cms-btn-primary">
            {saving && <Loader2 size={16} className="animate-spin" />} Lưu câu hỏi
          </button>
        </>
      )}
    >
      <div className="space-y-4">
        <div>
          <span className={LABEL}>Phạm vi câu hỏi</span>
          {lockUnit && lockedUnit ? (
            <div className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700">
              Bài {lockedUnitIndex + 1}: {lockedUnit.title}
              {lockNodeKey && selectedNode ? ` · Hoạt động: ${selectedNode.label}` : ''}
              <span className="mt-0.5 block text-[11px] font-semibold text-slate-700">
                {lockNodeKey && selectedNode
                  ? `Câu hỏi gắn trực tiếp vào hoạt động "${selectedNode.label}".`
                  : 'Gắn theo hoạt động bạn vừa chọn. Không đổi bài tại đây.'}
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <UnitSelect
                id="dp-q-unit"
                units={units}
                value={form.unitId || ''}
                onChange={(unitId) => set({ unitId, nodeKey: '', forTestOut: false })}
              />
              {form.unitId && (selectedUnit?.pathNodes || []).length > 0 ? (
                <CmsSelect
                  className={INPUT}
                  value={form.nodeKey || ''}
                  onChange={(e) => set({ nodeKey: e.target.value })}
                  aria-label="Hoạt động trong bài"
                >
                  <option value="">Dùng chung cả bài</option>
                  {(selectedUnit?.pathNodes || []).map((n, nIdx) => (
                    <option key={n.key} value={n.key}>Hoạt động {nIdx + 1}: {n.label}</option>
                  ))}
                </CmsSelect>
              ) : null}
            </div>
          )}
        </div>
        <div>
          <span className={LABEL}>Dạng câu hỏi</span>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {TYPE_IDS.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => set({ type })}
                className={`rounded-xl border-2 px-2 py-2 text-xs font-bold ${form.type === type ? 'border-slate-200 bg-slate-100 text-slate-700' : 'border-slate-200 text-slate-600'}`}
              >
                {QUESTION_TYPES[type].label}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <div>
            <label className={LABEL} htmlFor="dp-q-prompt">{form.type === 'truefalse' ? 'Phát biểu' : 'Câu hỏi / yêu cầu'}</label>
            <textarea id="dp-q-prompt" rows={2} className={INPUT} value={form.prompt} maxLength={600} onChange={(e) => set({ prompt: e.target.value })} />
          </div>
          <div>
            <span className={LABEL}>Độ khó</span>
            <div className="flex gap-1.5">
              {DIFFICULTIES.map((level) => (
                <button
                  key={level.id}
                  type="button"
                  onClick={() => set({ difficulty: level.id })}
                  className="rounded-xl border-2 px-3 py-2 text-xs font-black"
                  style={{ borderColor: form.difficulty === level.id ? level.color : '#E2E8F0', color: form.difficulty === level.id ? level.color : '#475569', background: form.difficulty === level.id ? level.soft : '#FFF' }}
                >
                  {level.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-slate-50 p-3">
          {form.type === 'mcq' && (
            <>
              <span className={LABEL}>Phương án (chọn đáp án đúng)</span>
              <ListEditor
                values={form.options}
                min={2}
                max={6}
                placeholder="Phương án"
                onChange={(options) => set({ options, correctIndex: Math.min(form.correctIndex, options.length - 1) })}
                renderPrefix={(index) => (
                  <input type="radio" name="dp-correct" checked={form.correctIndex === index} onChange={() => set({ correctIndex: index })} className="h-4 w-4 shrink-0 accent-slate-900" aria-label={`Đáp án ${index + 1} đúng`} />
                )}
              />
            </>
          )}
          {form.type === 'truefalse' && (
            <>
              <span className={LABEL}>Phát biểu trên là</span>
              <div className="flex gap-2">
                {[true, false].map((value) => (
                  <button key={String(value)} type="button" onClick={() => set({ answerBool: value })} className={`rounded-xl border-2 px-5 py-2 text-sm font-black ${form.answerBool === value ? (value ? 'border-slate-200 bg-slate-100 text-slate-700' : 'border-red-500 bg-red-50 text-red-700') : 'border-slate-200 text-slate-600'}`}>
                    {value ? 'Đúng' : 'Sai'}
                  </button>
                ))}
              </div>
            </>
          )}
          {form.type === 'order' && (
            <>
              <span className={LABEL}>Các bước theo ĐÚNG thứ tự (học viên sẽ thấy bị xáo trộn)</span>
              <ListEditor values={form.items} min={3} max={8} placeholder="Bước" ordered onChange={(items) => set({ items })} />
            </>
          )}
          {form.type === 'match' && (
            <>
              <span className={LABEL}>Các cặp ghép đúng</span>
              <div className="space-y-2">
                {form.pairs.map((pair, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <input className={INPUT} value={pair.left} placeholder="Vế trái (vd: Ctrl + C)" onChange={(e) => set({ pairs: form.pairs.map((p, i) => (i === index ? { ...p, left: e.target.value } : p)) })} />
                    <span className="text-slate-400">↔</span>
                    <input className={INPUT} value={pair.right} placeholder="Vế phải (vd: Sao chép)" onChange={(e) => set({ pairs: form.pairs.map((p, i) => (i === index ? { ...p, right: e.target.value } : p)) })} />
                    <button type="button" disabled={form.pairs.length <= 2} onClick={() => set({ pairs: form.pairs.filter((_, i) => i !== index) })} aria-label="Xóa cặp" className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 !shadow-none"><Trash2 size={15} /></button>
                  </div>
                ))}
                {form.pairs.length < 6 && (
                  <button type="button" onClick={() => set({ pairs: [...form.pairs, { left: '', right: '' }] })} className="flex items-center gap-1 text-xs font-bold text-slate-700 !shadow-none"><Plus size={14} /> Thêm cặp</button>
                )}
              </div>
            </>
          )}
          {form.type === 'fill' && (
            <div className="space-y-3">
              <div>
                <label className={LABEL} htmlFor="dp-q-text">Đoạn văn. Đặt từ cần điền trong {'{{ }}'}</label>
                <textarea id="dp-q-text" rows={3} className={INPUT} value={form.text} onChange={(e) => set({ text: e.target.value })} placeholder="Nhấn {{Ctrl}} + {{S}} để lưu tài liệu." />
                <p className="mt-1 text-xs text-slate-500">
                  {blanks.length ? <>Chỗ trống: {blanks.map((b) => <span key={b} className="mr-1 rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-700">{b}</span>)}</> : 'Chưa có chỗ trống nào.'}
                </p>
              </div>
              <div>
                <label className={LABEL} htmlFor="dp-q-distractors">Từ gây nhiễu (cách nhau bằng dấu phẩy)</label>
                <input id="dp-q-distractors" className={INPUT} defaultValue={(form.distractors || []).join(', ')} onBlur={(e) => set({ distractors: splitList(e.target.value) })} placeholder="Alt, P" />
              </div>
            </div>
          )}
          {form.type === 'sort' && (
            <div className="space-y-2">
              <span className={LABEL}>Các nhóm và mục thuộc nhóm (mục cách nhau bằng dấu phẩy)</span>
              {form.groups.map((group, index) => (
                <div key={index} className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
                  <input className={INPUT} value={group.name} placeholder={`Tên nhóm ${index + 1}`} onChange={(e) => set({ groups: form.groups.map((g, i) => (i === index ? { ...g, name: e.target.value } : g)) })} />
                  <input className={INPUT} defaultValue={group.items.join(', ')} placeholder="Mục 1, Mục 2" onBlur={(e) => set({ groups: form.groups.map((g, i) => (i === index ? { ...g, items: splitList(e.target.value) } : g)) })} />
                  <button type="button" disabled={form.groups.length <= 2} onClick={() => set({ groups: form.groups.filter((_, i) => i !== index) })} aria-label="Xóa nhóm" className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 !shadow-none"><Trash2 size={15} /></button>
                </div>
              ))}
              {form.groups.length < 4 && (
                <button type="button" onClick={() => set({ groups: [...form.groups, { name: '', items: [] }] })} className="flex items-center gap-1 text-xs font-bold text-slate-700 !shadow-none"><Plus size={14} /> Thêm nhóm</button>
              )}
            </div>
          )}
          {form.type === 'ribbon_sim' && (() => {
            const presetTabs = getRibbonPresetTabs(form.app || 'word');
            const selectedTab = presetTabs.find((t) => t.id === form.correctTabId) || presetTabs[0];
            const cmds = selectedTab?.commands || [];
            return (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={LABEL} htmlFor="dp-q-ribbon-app">Phần mềm Office</label>
                  <CmsSelect
                    id="dp-q-ribbon-app"
                    className={INPUT}
                    value={form.app || 'word'}
                    onChange={(e) => {
                      const nextApp = e.target.value;
                      const nextTabs = getRibbonPresetTabs(nextApp);
                      const defaultTab = nextTabs.find((t) => t.id !== 'file') || nextTabs[0];
                      set({
                        app: nextApp,
                        correctTabId: defaultTab?.id || '',
                        correctCommandId: defaultTab?.commands?.[0]?.id || '',
                      });
                    }}
                  >
                    {RIBBON_APPS.map((appKey) => (
                      <option key={appKey} value={appKey}>{getRibbonPreset(appKey).name}</option>
                    ))}
                  </CmsSelect>
                </div>
                <div>
                  <label className={LABEL} htmlFor="dp-q-ribbon-xp">Thưởng XP</label>
                  <input
                    id="dp-q-ribbon-xp"
                    type="number"
                    min={1}
                    max={50}
                    className={INPUT}
                    value={form.xpReward ?? 10}
                    onChange={(e) => set({ xpReward: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className={LABEL} htmlFor="dp-q-ribbon-tab">Thẻ (Tab) đúng</label>
                  <CmsSelect
                    id="dp-q-ribbon-tab"
                    className={INPUT}
                    value={selectedTab?.id || ''}
                    onChange={(e) => {
                      const nextTab = presetTabs.find((t) => t.id === e.target.value);
                      set({
                        correctTabId: e.target.value,
                        correctCommandId: nextTab?.commands?.[0]?.id || '',
                      });
                    }}
                  >
                    {presetTabs.map((t) => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </CmsSelect>
                </div>
                <div>
                  <label className={LABEL} htmlFor="dp-q-ribbon-cmd">Nút lệnh đúng</label>
                  <CmsSelect
                    id="dp-q-ribbon-cmd"
                    className={INPUT}
                    value={form.correctCommandId || cmds[0]?.id || ''}
                    onChange={(e) => set({ correctCommandId: e.target.value })}
                  >
                    {cmds.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </CmsSelect>
                </div>
              </div>
            );
          })()}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3">
            <label className={LABEL} htmlFor="dp-q-hint">Gợi ý (khi học viên bấm Gợi ý · trừ XP)</label>
            <p className="mb-1.5 text-[11px] font-semibold text-amber-900/80">Chỉ manh mối ngắn - không lộ hết đáp án, không dùng làm giải thích.</p>
            <input id="dp-q-hint" className={INPUT} value={form.hint} maxLength={300} onChange={(e) => set({ hint: e.target.value })} placeholder="Ví dụ: Nghĩ phím tắt chung của PowerPoint…" />
          </div>
          <div>
            <label className={LABEL} htmlFor="dp-q-image">Ảnh minh họa (URL, không bắt buộc)</label>
            <input id="dp-q-image" className={INPUT} value={form.imageUrl} onChange={(e) => set({ imageUrl: e.target.value })} placeholder="https://..." />
          </div>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3">
          <label className={LABEL} htmlFor="dp-q-explain">
            Giải thích chi tiết
            {form.status === 'published' ? <span className="text-red-600"> *</span> : null}
          </label>
          <p className="mb-1.5 text-[11px] font-semibold text-sky-900/85">
            Học viên xem khi bấm <b>Giải thích</b> sau khi trả lời. Viết riêng (vì sao đúng, mẹo nhớ) - không copy Gợi ý.
          </p>
          <textarea
            id="dp-q-explain"
            rows={4}
            className={`${INPUT} !min-h-[88px]`}
            value={form.explanation}
            maxLength={800}
            onChange={(e) => set({ explanation: e.target.value })}
            placeholder="Ví dụ: Ctrl + M thêm slide mới trong PowerPoint; khác Ctrl + N (tài liệu mới)…"
          />
          {form.status === 'published' && !explainOk ? (
            <p className="mt-1 text-[11px] font-bold text-red-600">Cần ít nhất {EXPLAIN_MIN} ký tự để xuất bản.</p>
          ) : null}
          {hintDup ? (
            <p className="mt-1 text-[11px] font-bold text-red-600">Giải thích đang trùng với Gợi ý.</p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

function AiModal({
  topics = [],
  initialTopicId = '',
  lockTopic = false,
  defaultDifficulty,
  units = [],
  defaultUnitId = '',
  lockUnit = false,
  defaultNodeKey = '',
  lockNodeKey = false,
  onClose,
  onDone,
}) {
  const toast = useToast();
  const { tr } = useLanguage();
  const [selectedTopicId, setSelectedTopicId] = useState(initialTopicId);
  const [difficulty, setDifficulty] = useState(defaultDifficulty || 'easy');
  const [unitId, setUnitId] = useState(defaultUnitId);
  const [nodeKey, setNodeKey] = useState(defaultNodeKey || '');
  const [topicUnits, setTopicUnits] = useState(units);
  const [count, setCount] = useState(6);
  const [types, setTypes] = useState(AI_TYPE_IDS);
  const [sourceFile, setSourceFile] = useState(null);
  const [sourceInstruction, setSourceInstruction] = useState('');
  const [uploadingSource, setUploadingSource] = useState(false);
  const [busy, setBusy] = useState(false);
  const hasSource = Boolean(sourceFile?.fileUrl || sourceInstruction.trim());
  const selectedTopic = topics.find((row) => String(row.id) === selectedTopicId) || null;
  const lockedUnit = lockUnit && unitId ? topicUnits.find((u) => u.id === unitId) : null;
  const lockedUnitIndex = lockUnit && unitId ? topicUnits.findIndex((u) => u.id === unitId) : -1;
  const selectedUnit = topicUnits.find((u) => u.id === (unitId || ''));
  const selectedNode = (selectedUnit?.pathNodes || []).find((n) => n.key === (nodeKey || ''));

  useEffect(() => {
    let alive = true;
    if (!selectedTopicId) {
      setTopicUnits([]);
      return () => { alive = false; };
    }
    if (selectedTopicId === initialTopicId && units.length) {
      setTopicUnits(units);
      return () => { alive = false; };
    }
    dailyPracticeApi.admin.units(selectedTopicId)
      .then((data) => {
        if (alive) setTopicUnits(data.units || []);
      })
      .catch((err) => {
        if (alive) {
          setTopicUnits([]);
          toast.error(err.message);
        }
      });
    return () => { alive = false; };
  }, [initialTopicId, selectedTopicId, toast, units]);

  const uploadSource = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > AI_SOURCE_FILE_MAX_BYTES) {
      toast.error(tr('File dùng để tạo câu hỏi không được vượt quá 25 MB.'));
      return;
    }
    setUploadingSource(true);
    try {
      const result = await api.settings.uploadTrainingFile(file);
      if (!result?.success || !result.fileUrl) {
        throw new Error(tr(result?.message || 'Không tải được tài liệu'));
      }
      setSourceFile({ fileUrl: result.fileUrl, name: file.name });
      toast.success(tr('Đã tải tài liệu lên máy chủ'));
    } catch (err) {
      toast.error(err.message || tr('Không tải được tài liệu'));
    } finally {
      setUploadingSource(false);
    }
  };

  const run = async () => {
    if (!hasSource) {
      toast.error(tr('Vui lòng tải tài liệu hoặc nhập nội dung cho AI.'));
      return;
    }
    setBusy(true);
    try {
      const result = await dailyPracticeApi.admin.aiGenerate({
        ...(selectedTopicId ? { topicId: selectedTopicId } : {}),
        difficulty,
        count,
        types,
        unitId: selectedTopicId ? unitId : '',
        nodeKey: selectedTopicId && unitId ? nodeKey : '',
        forTestOut: false,
        ...(sourceFile ? { sourceFileUrl: sourceFile.fileUrl, sourceFileName: sourceFile.name } : {}),
        instruction: sourceInstruction.trim(),
      });
      await onDone(result);
      toast.success(
        `${tr('AI đã tạo')} ${result.created} ${tr('câu nháp')}`
        + (result.topic?.created ? ` · ${tr('Chủ đề mới')}: ${result.topic.name}` : '')
        + (result.skipped ? ` (${tr('đã bỏ')} ${result.skipped} ${tr('câu lỗi')})` : '')
        + `. ${tr('Hãy duyệt rồi xuất bản.')}`,
      );
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={selectedTopic
        ? `${tr('Tạo câu hỏi bằng AI')}: ${selectedTopic.name}`
        : tr('Tạo chủ đề và câu hỏi bằng AI')}
      onClose={busy || uploadingSource ? () => { } : onClose}
      footer={(
        <>
          <button type="button" onClick={onClose} disabled={busy || uploadingSource} className="cms-btn cms-btn-outline">{tr('Hủy')}</button>
          <button type="button" onClick={run} disabled={busy || uploadingSource || !hasSource || !types.length} className="cms-btn cms-btn-primary">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {busy ? tr('AI đang soạn…') : tr('Tạo nháp')}
          </button>
        </>
      )}
    >
      <div className="space-y-4">
        <p className="rounded-xl bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800">
          {selectedTopic
            ? tr('AI tạo câu hỏi từ tài liệu bạn tải lên hoặc từ nội dung bạn nhập. Câu hỏi được lưu ở trạng thái Nháp để bạn duyệt trước khi xuất bản.')
            : tr('AI tự tạo chủ đề phù hợp từ tài liệu hoặc nội dung bạn nhập, rồi tạo câu hỏi Nháp để bạn duyệt. Bạn cũng có thể chọn chủ đề có sẵn bên dưới.')}
        </p>
        <div>
          <span className={LABEL}>{tr('Tài liệu nguồn (không bắt buộc nếu đã nhập nội dung)')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <label className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 ${uploadingSource ? 'pointer-events-none opacity-60' : ''}`}>
              {uploadingSource ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
              {uploadingSource ? tr('Đang tải tài liệu…') : tr(sourceFile ? 'Đổi tài liệu' : 'Chọn tài liệu')}
              <input
                type="file"
                className="hidden"
                accept={AI_SOURCE_FILE_ACCEPT}
                disabled={uploadingSource || busy}
                onChange={uploadSource}
              />
            </label>
            {sourceFile ? (
              <div className="inline-flex max-w-full items-center gap-2 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                <span className="max-w-[260px] truncate">{sourceFile.name}</span>
                <button
                  type="button"
                  className="rounded-full p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                  aria-label={tr('Bỏ tài liệu')}
                  title={tr('Bỏ tài liệu')}
                  disabled={busy || uploadingSource}
                  onClick={() => setSourceFile(null)}
                >
                  <X size={14} />
                </button>
              </div>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {tr('Hỗ trợ PDF, Word, Excel, PowerPoint và ảnh PNG/JPG/WebP. Tối đa 25 MB.')}
          </p>
        </div>
        <div>
          <label className={LABEL} htmlFor="dp-ai-source-instruction">{tr(sourceFile ? 'AI cần tập trung vào đâu? (không bắt buộc)' : 'Nội dung cần tạo câu hỏi')}</label>
          <textarea
            id="dp-ai-source-instruction"
            rows={2}
            className={INPUT}
            maxLength={800}
            value={sourceInstruction}
            onChange={(e) => setSourceInstruction(e.target.value)}
            placeholder={tr(sourceFile ? 'Ví dụ: Tập trung vào các thao tác định dạng trong tài liệu.' : 'Ví dụ: Phân biệt phần cứng và phần mềm, các bộ phận của máy tính.')}
          />
        </div>
        <div>
          <label className={LABEL} htmlFor="dp-ai-topic">{tr('Chủ đề có sẵn (không bắt buộc)')}</label>
          <CmsSelect
            id="dp-ai-topic"
            className={INPUT}
            value={selectedTopicId}
            disabled={lockTopic}
            onChange={(e) => {
              setSelectedTopicId(e.target.value);
              setUnitId('');
              setNodeKey('');
            }}
            aria-label={tr('Chọn chủ đề có sẵn hoặc để AI tự tạo')}
          >
            <option value="">{tr('Không chọn - AI tự tạo chủ đề từ tài liệu')}</option>
            {topics.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
          </CmsSelect>
          {!selectedTopicId ? (
            <p className="mt-1 text-[11px] font-semibold text-slate-500">{tr('Để trống để AI tự đặt tên và mô tả chủ đề.')}</p>
          ) : null}
        </div>
        {selectedTopicId ? (
        <div>
          <span className={LABEL}>{tr('Phạm vi câu hỏi')}</span>
          {lockUnit && lockedUnit ? (
            <div className="rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700">
              {tr('Bài')} {lockedUnitIndex + 1}: {lockedUnit.title}
              {lockNodeKey && selectedNode ? ` · ${tr('Hoạt động')}: ${selectedNode.label}` : ''}
              <span className="mt-0.5 block text-[11px] font-semibold text-slate-700">
                {lockNodeKey && selectedNode
                  ? `${tr('Gắn vào hoạt động')} "${selectedNode.label}".`
                  : tr('Gắn theo hoạt động bạn vừa chọn.')}
              </span>
            </div>
          ) : (
            <div className="space-y-2">
              <UnitSelect
                id="dp-ai-unit"
                units={topicUnits}
                value={unitId}
                onChange={(nextUnitId) => {
                  setUnitId(nextUnitId);
                  setNodeKey('');
                }}
              />
              {unitId && (selectedUnit?.pathNodes || []).length > 0 ? (
                <CmsSelect
                  className={INPUT}
                  value={nodeKey}
                  onChange={(e) => setNodeKey(e.target.value)}
                  aria-label={tr('Hoạt động trong bài')}
                >
                  <option value="">{tr('Dùng chung cả bài')}</option>
                  {(selectedUnit?.pathNodes || []).map((n, nIdx) => (
                    <option key={n.key} value={n.key}>{tr('Hoạt động')} {nIdx + 1}: {n.label}</option>
                  ))}
                </CmsSelect>
              ) : null}
            </div>
          )}
        </div>
        ) : null}
        <div>
          <span className={LABEL}>{tr('Độ khó')}</span>
          <div className="flex gap-2">
            {DIFFICULTIES.map((level) => (
              <button key={level.id} type="button" onClick={() => setDifficulty(level.id)} className="rounded-xl border-2 px-4 py-2 text-sm font-black" style={{ borderColor: difficulty === level.id ? level.color : '#E2E8F0', color: difficulty === level.id ? level.color : '#475569' }}>
                {tr(level.label)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={LABEL} htmlFor="dp-ai-count">{tr('Số câu (tối đa 10)')}</label>
          <input id="dp-ai-count" type="number" min={1} max={10} className={`${INPUT} !w-28`} value={count} onChange={(e) => setCount(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} />
        </div>
        <div>
          <span className={LABEL}>{tr('Dạng câu')}</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AI_TYPE_IDS.map((type) => (
              <label key={type} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" className="h-4 w-4 accent-slate-900" checked={types.includes(type)} onChange={(e) => setTypes((prev) => (e.target.checked ? [...prev, type] : prev.filter((t) => t !== type)))} />
                {tr(QUESTION_TYPES[type].label)}
              </label>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ── Bài học trong chủ đề ─────────────────────────────────────────────────────
const MIN_UNIT_QUESTIONS = 4;

const DROPLET_ROLE_META = {
  book: { label: 'Học bài', badge: 'bg-sky-100 text-sky-800', dropGrad: 'from-sky-500 to-blue-600', ring: 'border-sky-200', icon: BookOpen },
  dumbbell: { label: 'Luyện tập', badge: 'bg-red-50 text-red-700', dropGrad: 'from-red-500 to-red-600', ring: 'border-red-200/80', icon: Gamepad2 },
  clipboard: { label: 'Bài tập tự nhập', badge: 'bg-slate-100 text-slate-700', dropGrad: 'from-slate-600 to-slate-700', ring: 'border-slate-200', icon: ClipboardCheck },
  flame: { label: 'Thử thách', badge: 'bg-orange-100 text-orange-800', dropGrad: 'from-orange-500 to-rose-500', ring: 'border-orange-200', icon: Flame },
  crown: { label: 'Hoàn thành', badge: 'bg-amber-100 text-amber-800', dropGrad: 'from-amber-500 to-amber-600', ring: 'border-amber-200', icon: Trophy },
};

function UnitModal({ topic, unit, onClose, onSaved }) {
  const { tr } = useLanguage();
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    title: unit?.title || '',
    description: unit?.description || '',
    imageUrl: unit?.imageUrl || '',
    bannerColor: unit?.bannerColor || '',
    bannerMascot: unit?.bannerMascot || '',
    active: unit?.active !== false,
    lockMode: ['sequential', 'unlocked', 'locked'].includes(unit?.lockMode) ? unit.lockMode : 'sequential',
    lessonUnitId: unit?.lessonUnitId || '',
  }));
  const [subjectId, setSubjectId] = useState(topic.lessonSubjectId || '');
  const [subjects, setSubjects] = useState(null);
  const [lessonUnits, setLessonUnits] = useState({ subjectId: '', rows: null });
  const [saving, setSaving] = useState(false);
  const set = (patch) => setForm((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    let alive = true;
    lessonPracticeApi.admin.subjects()
      .then((res) => { if (alive) setSubjects(res?.data || []); })
      .catch(() => { if (alive) setSubjects([]); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!subjectId) return undefined;
    let alive = true;
    lessonPracticeApi.admin.units(subjectId)
      .then((res) => {
        if (!alive) return;
        const rows = res?.data || [];
        setLessonUnits({ subjectId, rows });
      })
      .catch(() => { if (alive) setLessonUnits({ subjectId, rows: [] }); });
    return () => { alive = false; };
  }, [subjectId]);

  const unitRows = lessonUnits.subjectId === subjectId ? lessonUnits.rows : null;

  const save = async () => {
    setSaving(true);
    try {
      const payload = { ...form };
      const saved = unit
        ? await dailyPracticeApi.admin.updateUnit(unit.id, payload)
        : await dailyPracticeApi.admin.createUnit(topic.id, payload);
      toast.success(tr(unit ? 'Đã cập nhật bài' : 'Đã thêm bài'));
      onSaved(saved);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={unit ? tr('Sửa bài') : `${tr('Thêm bài')}: ${topic.name}`}
      onClose={onClose}
      footer={(
        <>
          <button type="button" onClick={onClose} className="cms-btn cms-btn-outline">{tr('Hủy')}</button>
          <button
            type="button"
            onClick={save}
            disabled={saving || !form.title.trim()}
            className="cms-btn cms-btn-primary"
          >
            {saving && <Loader2 size={16} className="animate-spin" />} {tr(unit ? 'Lưu' : 'Tạo bài')}
          </button>
        </>
      )}
    >
      <div className="space-y-3">
        <div>
          <label className={LABEL} htmlFor="dp-unit-title">{tr('Tên bài')}</label>
          <input id="dp-unit-title" className={INPUT} value={form.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} placeholder={tr('Ví dụ: Phần cứng và phần mềm')} />
        </div>
        <div>
          <label className={LABEL} htmlFor="dp-unit-desc">{tr('Mục tiêu / mô tả bài')}</label>
          <input id="dp-unit-desc" className={INPUT} value={form.description} maxLength={240} onChange={(e) => set({ description: e.target.value })} placeholder={tr('Học viên sẽ học và thực hành nội dung gì?')} />
        </div>

        <details className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-bold text-slate-700">{tr('Giao diện bài học (tùy chọn)')}</summary>
          <div className="mt-3">
            <UnitBannerAppearanceEditor
              idPrefix="dp-unit-modal"
              title={form.title}
              description={form.description}
              bannerColor={form.bannerColor}
              bannerMascot={form.bannerMascot}
              imageUrl={form.imageUrl}
              onChangeColor={(bannerColor) => set({ bannerColor })}
              onChangeMascot={(bannerMascot) => set({ bannerMascot })}
              onChangeImageUrl={(imageUrl) => set({ imageUrl })}
            />
          </div>
        </details>

        <details className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-bold text-slate-700">
            {tr('Tùy chọn nâng cao: liên kết video bài giảng')}
          </summary>
          <div className="mt-3 space-y-3">
            <div className="rounded-xl bg-white p-2.5 ring-1 ring-slate-200">
              <span className={LABEL}>{tr('Buổi video trong khóa bài giảng nên xem trước (không bắt buộc)')}</span>
              <div className="grid gap-2 sm:grid-cols-2">
                <CmsSelect className={INPUT} value={subjectId} onChange={(e) => { setSubjectId(e.target.value); set({ lessonUnitId: '' }); }} aria-label="Môn video">
                  <option value="">{subjects === null ? 'Đang tải môn…' : 'Không gắn video'}</option>
                  {(subjects || []).map((s) => <option key={s._id || s.id} value={s._id || s.id}>{s.name}</option>)}
                </CmsSelect>
                <CmsSelect className={INPUT} value={form.lessonUnitId} disabled={!subjectId} onChange={(e) => set({ lessonUnitId: e.target.value })} aria-label="Buổi video">
                  <option value="">{subjectId && unitRows === null ? 'Đang tải buổi…' : 'Chọn buổi'}</option>
                  {(unitRows || []).map((u) => <option key={u._id || u.id} value={u._id || u.id}>{u.title}</option>)}
                </CmsSelect>
              </div>
            </div>
          </div>
        </details>

        <details className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs">
          <summary className="cursor-pointer font-bold text-slate-700">{tr('Hiển thị và mở khóa (tùy chọn)')}</summary>
          <div className="mt-3 space-y-3">
            <div>
              <label className={LABEL} htmlFor="dp-unit-lock-mode">{tr('Chế độ mở bài')}</label>
              <CmsSelect id="dp-unit-lock-mode" className={INPUT} value={form.lockMode} onChange={(e) => set({ lockMode: e.target.value })}>
                <option value="sequential">{tr('Theo lộ trình (mặc định)')}</option>
                <option value="unlocked">{tr('Mở sẵn')}</option>
                <option value="locked">{tr('Khóa bài')}</option>
              </CmsSelect>
            </div>
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
              <input type="checkbox" className="h-4 w-4 accent-slate-900" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
              {tr('Hiện bài này trên lộ trình')}
            </label>
          </div>
        </details>
      </div>
    </Modal>
  );
}

const MAX_UNIT_VIDEOS = 20;
const PATH_NODE_PRESETS = [
  { key: 'study', label: 'Học bài', icon: 'book' },
  { key: 'practice-1', label: 'Luyện tập', icon: 'dumbbell' },
  { key: 'challenge', label: 'Thử thách', icon: 'flame' },
  { key: 'practice-2', label: 'Luyện tập', icon: 'dumbbell' },
  { key: 'complete', label: 'Hoàn thành', icon: 'crown' },
];

function emptyNodeStepVideos() {
  return { learn: [], practice: [], challenge: [] };
}

function mapNodeStepVideos(raw) {
  const mapItem = (v) => ({
    id: v.id,
    title: v.title,
    url: v.url || '',
    content: v.content || '',
    fileUrl: v.fileUrl || '',
    fileName: v.fileName || '',
    checks: v.checks || [],
  });
  return {
    learn: (raw?.learn || []).map(mapItem),
    practice: (raw?.practice || []).map(mapItem),
    challenge: (raw?.challenge || []).map(mapItem),
  };
}

/** Mặc định đủ 5 nút như lộ trình Duolingo trên HV. */
function defaultPathNodes(unit) {
  return PATH_NODE_PRESETS.map((preset, index) => ({
    ...preset,
    sortOrder: index,
    active: true,
    stepVideos: index === 0
      ? mapNodeStepVideos(unit?.stepVideos)
      : emptyNodeStepVideos(),
  }));
}

function pathNodesFromUnit(unit) {
  if (unit.pathNodes?.length) {
    return unit.pathNodes.map((node, index) => ({
      key: node.key,
      label: node.label,
      icon: node.icon || 'dumbbell',
      sortOrder: node.sortOrder ?? index,
      active: node.active !== false,
      lockMode: ['sequential', 'unlocked', 'locked'].includes(node.lockMode) ? node.lockMode : 'sequential',
      stepVideos: mapNodeStepVideos(node.stepVideos),
      levelConfigs: node.levelConfigs || null,
      exercises: normalizeExercises(node.exercises),
    }));
  }
  return defaultPathNodes(unit);
}

function blankBai(title) {
  return { title, active: true, url: '', content: '', fileUrl: '', fileName: '', checks: [], nodeKey: '', levelConfigs: null };
}

function dropletsFromUnit(unit) {
  const nodes = pathNodesFromUnit(unit);
  return nodes.map((node, idx) => {
    const legacyLearn = node.stepVideos?.learn?.[0];
    return {
      id: legacyLearn?.id,
      title: node.label || `Hoạt động ${idx + 1}`,
      icon: node.icon || 'dumbbell',
      active: node.active !== false,
      lockMode: ['sequential', 'unlocked', 'locked'].includes(node.lockMode) ? node.lockMode : 'sequential',
      url: legacyLearn?.url || '',
      content: legacyLearn?.content || '',
      fileUrl: legacyLearn?.fileUrl || '',
      fileName: legacyLearn?.fileName || '',
      checks: legacyLearn?.checks || [],
      nodeKey: node.key,
      stepVideos: node.stepVideos || emptyNodeStepVideos(),
      levelConfigs: node.levelConfigs || null,
      exercises: normalizeExercises(node.exercises),
    };
  });
}

function stageItemSummary(unit, tr) {
  const droplets = dropletsFromUnit(unit);
  if (!droplets.length) return tr('Chưa có hoạt động');
  const exCount = droplets.reduce((sum, d) => sum + (d.exercises?.length || 0), 0);
  return `${droplets.length} ${tr('hoạt động')}${exCount ? ` · ${exCount} ${tr('bài tập tự nhập')}` : ''}`;
}

function dropletModuleStats(droplet, unitNodeCounts = {}) {
  const cfg = normalizeLevelConfigs(droplet);
  const diffs = ['easy', 'medium', 'hard'];
  const videoChecks = diffs.reduce((s, d) => s + (cfg[d].video?.checks?.length || 0), 0);
  const hasVideo = diffs.some((d) => Boolean(String(cfg[d].video?.url || '').trim()));
  const hasContent = diffs.some((d) => Boolean(String(cfg[d].content?.body || '').trim()));
  const filesCount = diffs.reduce((s, d) => s + (cfg[d].files?.length || 0), 0);
  const exercisesCount = (droplet.exercises || []).length;
  const qStats = unitNodeCounts?.[droplet.nodeKey] || null;
  const quizTotal = qStats ? (qStats.easy + qStats.medium + qStats.hard) : 0;
  return { hasVideo, videoChecks, hasContent, filesCount, exercisesCount, qStats, quizTotal };
}

const QUICK_ADD_TEMPLATES = [
  { label: 'Học bài (Video · Nội dung · File)', title: 'Học bài', icon: 'book' },
  { label: 'Luyện tập (Trắc nghiệm 3 cấp)', title: 'Luyện tập', icon: 'dumbbell' },
  { label: 'Bài tập tự nhập (Tự khớp / AI)', title: 'Bài tập tự nhập', icon: 'clipboard' },
  { label: 'Thử thách (Trắc nghiệm nâng cao)', title: 'Thử thách', icon: 'flame' },
  { label: 'Hoàn thành (Tổng kết bài)', title: 'Hoàn thành', icon: 'crown' },
];

function unitHasConfiguredContent(unit) {
  if ((unit?.videos || []).length > 0) return true;
  const nodes = unit?.pathNodes || [];
  return nodes.some((node) => {
    if ((node.exercises || []).length > 0) return true;
    if ((node.stepVideos?.learn || []).length > 0) return true;
    return ['easy', 'medium', 'hard'].some((d) => {
      const cfg = node?.levelConfigs?.[d];
      if (!cfg) return false;
      return Boolean(
        String(cfg.video?.url || '').trim()
        || String(cfg.content?.body || '').trim()
        || String(cfg.content?.title || '').trim()
        || String(cfg.content?.description || '').trim()
        || (Array.isArray(cfg.files) && cfg.files.length > 0)
        || String(cfg.practice?.video?.url || '').trim(),
      );
    });
  });
}

function dropletStatusItems(droplet, unit) {
  const stats = dropletModuleStats(droplet, unit.nodeCounts);
  const items = [];
  if (stats.hasVideo) {
    items.push({ tone: 'ok', text: `Video${stats.videoChecks ? ` (${stats.videoChecks} mốc)` : ''}` });
  }
  if (stats.hasContent) {
    items.push({ tone: 'ok', text: 'Nội dung' });
  }
  if (stats.filesCount > 0) {
    items.push({ tone: 'ok', text: `${stats.filesCount} File` });
  }
  if (stats.quizTotal > 0) {
    items.push({ tone: 'ok', text: `Trắc nghiệm (D:${stats.qStats.easy} · V:${stats.qStats.medium} · K:${stats.qStats.hard})` });
  }
  if (stats.exercisesCount > 0) {
    items.push({ tone: 'ok', text: `${stats.exercisesCount} đề bài tập` });
  }

  if (!items.length) {
    const unitQuizTotal = Number(unit.counts?.total) || 0;
    if ((droplet.icon === 'dumbbell' || droplet.icon === 'flame' || droplet.icon === 'crown') && unitQuizTotal > 0) {
      items.push({ tone: 'auto', text: `Dùng chung ${unitQuizTotal} câu bài` });
    } else {
      items.push({ tone: 'warn', text: 'Chưa có nội dung' });
    }
  }

  return { ctaLabel: 'Sửa hoạt động', items };
}

/** Các hoạt động trong bài học; nội dung chi tiết được mở theo từng hoạt động. */
function UnitPathNodesPanel({
  unit,
  onSaved,
  onComposeQuestion,
  onAiDraft,
  onEditQuestion,
  onToggleStatus,
  onDeleteQuestion,
  questionsVersion = 0,
  onEditingChange = () => {},
}) {
  const { tr } = useLanguage();
  const toast = useToast();
  const initial = useMemo(() => dropletsFromUnit(unit), [unit]);
  const [lessons, setLessons] = useState(initial);
  const [editingIndex, setEditingIndex] = useState(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(lessons) !== JSON.stringify(initial);
  const openLessonEditor = (index) => {
    setEditingIndex(index);
    onEditingChange(true);
  };
  const closeLessonEditor = () => {
    setEditingIndex(null);
    onEditingChange(false);
  };

  const buildNodesPayload = (list) => {
    const used = new Set();
    return list.map((lesson, index) => {
      const base = String(lesson.nodeKey || `hat-${index + 1}`).replace(/[^a-z0-9-_]/gi, '').slice(0, 40) || `hat-${index + 1}`;
      let key = base;
      let n = 2;
      while (used.has(key)) {
        key = `${base}-${n}`.slice(0, 40);
        n += 1;
      }
      used.add(key);
      const levelConfigs = normalizeLevelConfigs(lesson);
      const easy = levelConfigs.easy;
      const hasEasy = Boolean(easy.content?.body || easy.files?.length || easy.video?.url);
      const icon = lesson.icon || 'book';
      const stepVideos = lesson.stepVideos ? mapNodeStepVideos(lesson.stepVideos) : emptyNodeStepVideos();
      if (icon === 'book' || icon === 'clipboard') {
        stepVideos.learn = hasEasy ? [{
          id: lesson.id,
          title: String(lesson.title || '').trim() || `Hoạt động ${index + 1}`,
          url: String(easy.video?.url || '').trim(),
          content: String(easy.content?.body || '').trim(),
          fileUrl: String(easy.files?.[0]?.url || '').trim(),
          fileName: String(easy.files?.[0]?.name || '').trim(),
          checks: (easy.video?.checks || []).filter((check) => String(check.prompt || '').trim()),
        }] : [];
      }
      return {
        key,
        label: String(lesson.title || '').trim().slice(0, 40) || `Hạt ${index + 1}`,
        icon,
        sortOrder: index,
        active: lesson.active !== false,
        lockMode: ['sequential', 'unlocked', 'locked'].includes(lesson.lockMode) ? lesson.lockMode : 'sequential',
        levelConfigs,
        exercises: normalizeExercises(lesson.exercises),
        stepVideos,
      };
    });
  };

  const persistList = async (nextList, message = 'Đã lưu hoạt động trong bài') => {
    setSaving(true);
    try {
      await dailyPracticeApi.admin.updateUnit(unit.id, {
        title: unit.title,
        description: unit.description,
        active: unit.active,
        lessonUnitId: unit.lessonUnitId || '',
        videos: unit.videos || [],
        pathNodes: buildNodesPayload(nextList),
      });
      toast.success(message);
      onSaved();
      return true;
    } catch (err) {
      toast.error(err.message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const moveLesson = (index, delta) => {
    setLessons((list) => {
      const target = index + delta;
      if (target < 0 || target >= list.length) return list;
      const next = [...list];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const addLesson = async (preset = QUICK_ADD_TEMPLATES[0]) => {
    setAddMenuOpen(false);
    const nextIndex = lessons.length;
    const usedKeys = new Set(lessons.map((l) => l.nodeKey));
    let key = preset.icon === 'clipboard' ? `exercise-${nextIndex + 1}` : `hat-${nextIndex + 1}`;
    let suffix = 2;
    while (usedKeys.has(key)) {
      key = `${preset.icon === 'clipboard' ? 'exercise' : 'hat'}-${nextIndex + suffix}`;
      suffix += 1;
    }
    const titleInUse = lessons.some((l) => String(l.title || '').trim().toLowerCase() === preset.title.toLowerCase());
    const cleanTitle = titleInUse ? `${preset.title} ${nextIndex + 1}` : preset.title;
    const created = {
      ...blankBai(cleanTitle),
      icon: preset.icon,
      nodeKey: key,
      lockMode: 'sequential',
      exercises: [],
    };
    const nextList = [...lessons, created];
    setLessons(nextList);
    openLessonEditor(nextIndex);
  };

  const removeLesson = async (index) => {
    if (lessons.length <= 1) {
      toast.error('Mỗi bài cần ít nhất 1 hoạt động');
      return;
    }
    if (!(await cmsConfirmAction(`Xóa hoạt động "${lessons[index]?.title || `Hoạt động ${index + 1}`}"?`))) return;
    if (editingIndex === index) onEditingChange(false);
    setLessons((list) => list.filter((_, i) => i !== index));
    setEditingIndex((cur) => {
      if (cur === null) return null;
      if (cur === index) return null;
      if (cur > index) return cur - 1;
      return cur;
    });
  };

  const editingLesson = editingIndex !== null ? lessons[editingIndex] : null;

  return (
    <div className="space-y-3 rounded-2xl border border-slate-200 bg-gradient-to-br from-sky-50/50 via-white to-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-black text-slate-900">
            {tr('Hoạt động trong bài')} ({lessons.length})
          </p>
          <p className="text-[11px] text-slate-500">
            {tr('Chọn hoạt động để thêm nội dung học, tài liệu, câu hỏi hoặc bài tập tự nhập.')}
          </p>
        </div>
        <div className="relative flex items-center gap-2">
          {dirty && (
            <button
              type="button"
              onClick={() => persistList(lessons, 'Đã lưu danh sách hoạt động')}
              disabled={saving || !lessons.length}
              className="cms-btn cms-btn-primary !py-1.5 text-xs"
            >
              {saving && <Loader2 size={13} className="animate-spin" />} Lưu thứ tự ({lessons.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setAddMenuOpen((v) => !v)}
            className="cms-btn cms-btn-outline !py-1.5 text-xs"
          >
            <Plus size={14} /> {tr('Thêm hoạt động')} ({lessons.length})
          </button>
          {addMenuOpen && (
            <div className="absolute right-0 top-full z-30 mt-1.5 w-68 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
              <p className="px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400">Chọn loại hoạt động</p>
              {QUICK_ADD_TEMPLATES.map((tpl) => {
                const role = DROPLET_ROLE_META[tpl.icon] || DROPLET_ROLE_META.book;
                const RoleIcon = role.icon;
                return (
                  <button
                    key={tpl.icon + tpl.title}
                    type="button"
                    onClick={() => addLesson(tpl)}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-slate-800 hover:bg-slate-50 !shadow-none"
                  >
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${role.badge}`}>
                      <RoleIcon size={13} />
                    </span>
                    <span className="truncate">{tpl.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Chỉ hiện trạng thái thực tế của từng hoạt động */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {lessons.map((lesson, index) => {
          const isActive = lesson.active !== false;
          const role = DROPLET_ROLE_META[lesson.icon] || DROPLET_ROLE_META.dumbbell;
          const RoleIcon = role.icon;
          const summary = dropletStatusItems(lesson, unit);

          return (
            <div
              key={lesson.id || lesson.nodeKey || index}
              className={`relative flex min-w-0 flex-col justify-between overflow-hidden rounded-2xl border bg-white p-3.5 shadow-2xs transition hover:shadow-md ${role.ring} ${isActive ? '' : 'opacity-60'}`}
            >
              <div>
                <div className="flex items-start gap-2.5">
                  <div className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b ${role.dropGrad} text-white shadow-sm`}>
                    <RoleIcon size={18} />
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-black text-white ring-2 ring-white">
                      {index + 1}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ${role.badge}`}>
                        {role.label}
                      </span>
                      {!isActive && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Ẩn</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openLessonEditor(index)}
                      className="mt-1 block w-full line-clamp-2 break-words text-left text-sm font-black text-slate-900 hover:text-slate-700 !shadow-none"
                      title={lesson.title}
                    >
                      {lesson.title || `Hoạt động ${index + 1}`}
                    </button>
                  </div>
                </div>

                {/* Trạng thái nội dung thực tế */}
                <ul className="mt-3 space-y-1">
                  {summary.items.map((item, sIdx) => (
                    <li
                      key={sIdx}
                      className={`flex items-center gap-1.5 text-[11.5px] font-bold ${
                        item.tone === 'ok'
                          ? 'text-slate-700'
                          : item.tone === 'auto'
                            ? 'text-sky-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {item.tone === 'ok' && <CheckCircle2 size={13} className="shrink-0" />}
                      {item.tone === 'auto' && <Sparkles size={13} className="shrink-0" />}
                      {item.tone === 'warn' && <AlertTriangle size={13} className="shrink-0" />}
                      <span className="truncate">{item.text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                <button
                  type="button"
                  onClick={() => openLessonEditor(index)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-black text-white hover:bg-red-700 !shadow-none"
                >
                  <Pencil size={12} /> {summary.ctaLabel}
                </button>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveLesson(index, -1)}
                    aria-label="Đưa sang trái"
                    title="Đưa sang trái"
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25 !shadow-none"
                  >
                    <ArrowLeft size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={index === lessons.length - 1}
                    onClick={() => moveLesson(index, 1)}
                    aria-label="Đưa sang phải"
                    title="Đưa sang phải"
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25 !shadow-none"
                  >
                    <ArrowRight size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={lessons.length <= 1}
                    onClick={() => removeLesson(index)}
                    aria-label="Xóa hoạt động"
                    title={lessons.length <= 1 ? 'Cần giữ ít nhất 1 hoạt động' : 'Xóa hoạt động'}
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-25 !shadow-none"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {editingLesson && (
        <AdminMilestoneEditor
          unit={unit}
          lesson={editingLesson}
          lessonIndex={editingIndex}
          totalDroplets={lessons.length}
          questionsVersion={questionsVersion}
          onClose={closeLessonEditor}
          onComposeQuestion={(uId, diff, nKey) => onComposeQuestion?.(uId, diff, nKey)}
          onAiDraft={(uId, diff, nKey) => onAiDraft?.(uId, diff, nKey)}
          onEditQuestion={(q) => onEditQuestion?.(q)}
          onToggleStatus={onToggleStatus}
          onDeleteQuestion={onDeleteQuestion}
          onSaveLesson={async (updatedLesson) => {
            const nextList = lessons.map((item, i) => (i === editingIndex ? updatedLesson : item));
            const ok = await persistList(nextList, `Đã lưu "${updatedLesson.title}"`);
            if (ok) {
              setLessons(nextList);
              closeLessonEditor();
            }
          }}
        />
      )}
    </div>
  );
}

/** Giao diện bài học (màu nền & linh vật) - tùy chọn trong phần soạn bài. */
function UnitImagePanel({ unit, onSaved }) {
  const { tr } = useLanguage();
  const toast = useToast();
  const [bannerColor, setBannerColor] = useState(unit.bannerColor || '');
  const [bannerMascot, setBannerMascot] = useState(unit.bannerMascot || '');
  const [imageUrl, setImageUrl] = useState(unit.imageUrl || '');
  const [saving, setSaving] = useState(false);

  const dirty = bannerColor.trim() !== String(unit.bannerColor || '').trim()
    || bannerMascot.trim() !== String(unit.bannerMascot || '').trim()
    || imageUrl.trim() !== String(unit.imageUrl || '').trim();

  const save = async () => {
    setSaving(true);
    try {
      await dailyPracticeApi.admin.updateUnit(unit.id, {
        title: unit.title,
        description: unit.description || '',
        active: unit.active !== false,
        lessonUnitId: unit.lessonUnitId || '',
        bannerColor: bannerColor.trim(),
        bannerMascot: bannerMascot.trim(),
        imageUrl: imageUrl.trim(),
      });
      toast.success(tr('Đã lưu giao diện bài học'));
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <UnitBannerAppearanceEditor
        idPrefix={`dp-unit-inline-${unit.id}`}
        title={unit.title}
        description={unit.description}
        bannerColor={bannerColor}
        bannerMascot={bannerMascot}
        imageUrl={imageUrl}
        onChangeColor={setBannerColor}
        onChangeMascot={setBannerMascot}
        onChangeImageUrl={setImageUrl}
      />
      <div className="flex items-center justify-end gap-2">
        {dirty && <span className="mr-auto text-[11px] font-bold text-amber-600">{tr('Có thay đổi chưa lưu')}</span>}
        <button type="button" onClick={save} disabled={!dirty || saving} className="cms-btn cms-btn-primary !py-1.5 text-xs">
          {saving && <Loader2 size={13} className="animate-spin" />} {tr('Lưu màu nền & linh vật')}
        </button>
      </div>
    </div>
  );
}

/** Video ôn theo cấp - hoặc danh sách Bài 1, 2… (lessonMode: nội dung +/hoặc video). */
function UnitStepVideosPanel({
  unit, stepKey, stepLabel, onSaved, videos: controlledVideos, onVideosChange, deferSave = false, lessonMode = false,
}) {
  const toast = useToast();
  const mapRow = (video) => ({
    id: video.id,
    title: video.title || '',
    url: video.url || '',
    content: video.content || '',
    checks: video.checks || [],
  });
  const [videos, setVideos] = useState(() => (controlledVideos || unit.stepVideos?.[stepKey] || []).map(mapRow));
  const [draft, setDraft] = useState({ title: '', url: '', content: '' });
  const [saving, setSaving] = useState(false);
  const original = JSON.stringify((controlledVideos || unit.stepVideos?.[stepKey] || []).map(mapRow));
  const dirty = JSON.stringify(videos) !== original;
  const invalid = videos.some((video) => {
    if (!video.title.trim()) return true;
    if (lessonMode) return !video.url.trim() && !video.content.trim();
    return !video.url.trim();
  });

  const setList = (updater) => {
    setVideos((list) => {
      const next = typeof updater === 'function' ? updater(list) : updater;
      if (deferSave && onVideosChange) onVideosChange(next);
      return next;
    });
  };
  const update = (index, patch) => setList((list) => list.map((video, i) => (i === index ? { ...video, ...patch } : video)));
  const addDraft = () => {
    if (!draft.title.trim()) return;
    if (lessonMode) {
      if (!draft.url.trim() && !draft.content.trim()) return;
      setList((list) => [...list, { title: draft.title.trim(), url: draft.url.trim(), content: draft.content.trim() }]);
    } else {
      if (!draft.url.trim()) return;
      setList((list) => [...list, { title: draft.title.trim(), url: draft.url.trim(), content: '' }]);
    }
    setDraft({ title: '', url: '', content: '' });
  };

  const save = async () => {
    setSaving(true);
    try {
      await dailyPracticeApi.admin.updateUnit(unit.id, {
        title: unit.title,
        description: unit.description,
        active: unit.active,
        lessonUnitId: unit.lessonUnitId || '',
        videos: unit.videos || [],
        stepVideos: {
          learn: unit.stepVideos?.learn || [],
          practice: unit.stepVideos?.practice || [],
          challenge: unit.stepVideos?.challenge || [],
          [stepKey]: videos,
        },
      });
      toast.success(lessonMode ? 'Đã lưu bài học' : `Đã lưu video cấp ${stepLabel}`);
      onSaved();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5">
      <p className="text-xs font-black text-slate-800">
        {lessonMode ? stepLabel : `Video ôn · ${stepLabel}`}
      </p>
      {lessonMode && (
        <p className="text-[11px] font-semibold text-slate-500">
          Mỗi bài có thể có <span className="font-black text-slate-700">nội dung chữ</span>, <span className="font-black text-slate-700">video</span>, hoặc cả hai. Học xong bài trước mới mở bài sau.
        </p>
      )}
      {videos.map((video, index) => (
        <div key={video.id || `new-${index}`} className={`rounded-xl bg-slate-50 p-2 ring-1 ring-slate-100 ${lessonMode ? 'space-y-1.5' : 'grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto]'}`}>
          {lessonMode ? (
            <>
              <div className="flex items-start gap-2">
                <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-600 text-[11px] font-black text-white">{index + 1}</span>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <input
                    className={`${INPUT} !py-1.5`}
                    value={video.title}
                    maxLength={120}
                    onChange={(e) => update(index, { title: e.target.value })}
                    placeholder={`Tên Bài ${index + 1}`}
                  />
                  <textarea
                    className={`${INPUT} !min-h-[72px] !py-1.5`}
                    value={video.content}
                    maxLength={5000}
                    onChange={(e) => update(index, { content: e.target.value })}
                    placeholder="Nội dung bài học (chữ). Không bắt buộc nếu đã có video"
                  />
                  <input
                    className={`${INPUT} !py-1.5`}
                    value={video.url}
                    maxLength={500}
                    onChange={(e) => update(index, { url: e.target.value })}
                    placeholder="Link video (tuỳ chọn)"
                  />
                  {video.url.trim() && <VideoChecksEditor checks={video.checks} onChange={(checks) => update(index, { checks })} />}
                </div>
                <button type="button" onClick={() => setList((list) => list.filter((_, i) => i !== index))} className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 !shadow-none"><Trash2 size={14} /></button>
              </div>
            </>
          ) : (
            <>
              <input className={`${INPUT} !py-1.5`} value={video.title} maxLength={120} onChange={(e) => update(index, { title: e.target.value })} placeholder="Tên video" />
              <input className={`${INPUT} !py-1.5`} value={video.url} maxLength={500} onChange={(e) => update(index, { url: e.target.value })} placeholder="Link video" />
              <button type="button" onClick={() => setList((list) => list.filter((_, i) => i !== index))} className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 !shadow-none"><Trash2 size={14} /></button>
              <VideoChecksEditor checks={video.checks} onChange={(checks) => update(index, { checks })} />
            </>
          )}
        </div>
      ))}
      {videos.length < MAX_UNIT_VIDEOS && (
        lessonMode ? (
          <div className="space-y-1.5 rounded-xl border border-dashed border-slate-200 bg-slate-100/40 p-2">
            <input className={`${INPUT} !py-1.5`} value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} placeholder={`Tên Bài ${videos.length + 1}`} />
            <textarea className={`${INPUT} !min-h-[64px] !py-1.5`} value={draft.content} onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))} placeholder="Nội dung bài học (chữ)" />
            <input className={`${INPUT} !py-1.5`} value={draft.url} onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))} placeholder="Link video (tuỳ chọn)" />
            <button
              type="button"
              onClick={addDraft}
              disabled={!draft.title.trim() || (!draft.url.trim() && !draft.content.trim())}
              className="cms-btn cms-btn-outline !py-1.5 text-xs"
            >
              <Plus size={14} /> Thêm bài
            </button>
          </div>
        ) : (
          <div className="grid gap-1.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto]">
            <input className={`${INPUT} !py-1.5`} value={draft.title} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} placeholder="Tên video mới" />
            <input className={`${INPUT} !py-1.5`} value={draft.url} onChange={(e) => setDraft((d) => ({ ...d, url: e.target.value }))} placeholder="Link video" />
            <button type="button" onClick={addDraft} disabled={!draft.title.trim() || !draft.url.trim()} className="cms-btn cms-btn-outline !py-1.5 text-xs"><Plus size={14} /> Thêm</button>
          </div>
        )
      )}
      {!deferSave && (
        <div className="flex justify-end">
          <button type="button" onClick={save} disabled={!dirty || invalid || saving} className="cms-btn cms-btn-primary !py-1.5 text-xs">
            {saving && <Loader2 size={13} className="animate-spin" />} Lưu
          </button>
        </div>
      )}
    </div>
  );
}

/** Danh sách bài của chủ đề; nội dung bài được mở riêng trong trình soạn bài. */
function UnitsManager({
  topic,
  units,
  unassigned,
  filterUnitId,
  onFilterUnit,
  onOpenUnassigned,
  onChanged,
  onComposeQuestion,
  onAiDraft,
  onEditQuestion,
  onToggleStatus,
  onDeleteQuestion,
  questionsVersion = 0,
}) {
  const { tr } = useLanguage();
  const toast = useToast();
  const [modal, setModal] = useState(null);
  const [targetUnitId, setTargetUnitId] = useState('');
  const [editingUnitId, setEditingUnitId] = useState('');
  const [editingActivity, setEditingActivity] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setEditingUnitId('');
    setEditingActivity(false);
  }, [topic.id]);

  useEffect(() => {
    if (editingUnitId && !units.some((unit) => unit.id === editingUnitId)) {
      setEditingUnitId('');
      setEditingActivity(false);
    }
  }, [editingUnitId, units]);

  const editingUnit = units.find((unit) => unit.id === editingUnitId) || null;

  const move = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= units.length) return;
    const ids = units.map((u) => u.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      await dailyPracticeApi.admin.reorderUnits(topic.id, ids);
      onChanged();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const remove = async (unit) => {
    if (!(await cmsConfirmAction(`Xóa bài "${unit.title}"? Câu hỏi trong bài sẽ chuyển về "Chưa xếp bài", tiến độ học viên ở bài này bị xóa.`))) return;
    try {
      await dailyPracticeApi.admin.deleteUnit(unit.id);
      toast.success('Đã xóa bài');
      if (editingUnitId === unit.id) setEditingUnitId('');
      if (filterUnitId === unit.id) onFilterUnit('');
      onChanged();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const assign = async () => {
    setBusy(true);
    try {
      const result = await dailyPracticeApi.admin.assignUnassigned(topic.id, targetUnitId ? { unitId: targetUnitId } : {});
      toast.success(`Đã xếp ${result.assigned} câu vào bài`);
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-slate-100 bg-slate-50/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto flex items-center gap-1.5 text-sm font-black text-slate-800"><BookOpen size={16} className="text-slate-700" /> {tr('Các bài trong chủ đề')}</p>
        <button type="button" onClick={() => setModal({})} className="cms-btn cms-btn-outline !py-1.5 text-xs"><Plus size={14} /> {tr('Thêm bài')}</button>
      </div>
      <p className="text-[11px] text-slate-500">
        {tr('Mỗi bài có thể có nội dung học, video, tài liệu và bài tập. Chọn')} <b>{tr('Soạn bài')}</b> {tr('để chỉnh sửa nội dung chi tiết.')}
      </p>
      {!units.length ? (
        <p className="rounded-xl bg-white p-4 text-center text-xs text-slate-500">{tr('Chưa có bài nào trong chủ đề này. Bấm')} <b>{tr('Thêm bài')}</b> {tr('để bắt đầu.')}</p>
      ) : (
        <ol className="space-y-2">
          {units.map((unit, index) => {
            const hasContent = unitHasConfiguredContent(unit);
            const ready = unit.counts.total >= MIN_UNIT_QUESTIONS || hasContent;
            const active = filterUnitId === unit.id;
            return (
              <li key={unit.id} className={`rounded-xl bg-white p-3 ring-1 ${active ? 'ring-slate-300' : 'ring-slate-100'} ${unit.active ? '' : 'opacity-60'}`}>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-600 text-xs font-black text-white">{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-black text-slate-900">
                        {unit.title}{!unit.active && <span className="ml-1 text-[10px] font-bold text-slate-400">(ẩn)</span>}
                      </p>
                      {ready && unit.active !== false && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-black text-slate-700 ring-1 ring-slate-200">
                          <CheckCircle2 size={11} /> {tr('Sẵn sàng hiển thị')}
                        </span>
                      )}
                      <CmsSelect
                        aria-label={tr('Chế độ mở bài')}
                        value={['sequential', 'unlocked', 'locked'].includes(unit.lockMode) ? unit.lockMode : 'sequential'}
                        disabled={busy}
                        onClick={(e) => e.stopPropagation()}
                        onChange={async (e) => {
                          const nextMode = e.target.value;
                          setBusy(true);
                          try {
                            await dailyPracticeApi.admin.updateUnit(unit.id, {
                              title: unit.title,
                              description: unit.description || '',
                              active: unit.active !== false,
                              lockMode: nextMode,
                            });
                            toast.success(
                              nextMode === 'locked'
                                ? tr('Đã khóa bài')
                                : nextMode === 'unlocked'
                                  ? tr('Đã chuyển bài sang Mở sẵn')
                                  : tr('Đã chuyển bài sang Theo lộ trình'),
                            );
                            onChanged();
                          } catch (err) {
                            toast.error(err.message);
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className={`rounded-full border px-2 py-0.5 text-[10.5px] font-black cursor-pointer ${
                          unit.lockMode === 'locked'
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : unit.lockMode === 'unlocked'
                              ? '!border-red-600 !bg-red-600 !text-white'
                              : 'border-amber-200 bg-amber-50 text-amber-700'
                        }`}
                      >
                        <option value="sequential">{tr('Theo lộ trình')}</option>
                        <option value="unlocked">{tr('Mở sẵn')}</option>
                        <option value="locked">{tr('Khóa bài')}</option>
                      </CmsSelect>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {stageItemSummary(unit, tr)}
                      {unit.counts.total ? ` · ${unit.counts.total} câu` : ''}
                      {unit.counts.draft ? <span className="font-bold text-amber-600"> · {unit.counts.draft} nháp</span> : null}
                    </p>
                    {!ready && (
                      <p className="mt-0.5 text-[11px] font-bold text-amber-600">
                        Chưa sẵn sàng hiển thị · Thêm nội dung hoặc ít nhất {MIN_UNIT_QUESTIONS} câu trắc nghiệm
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingUnitId(unit.id)}
                    className="cms-btn cms-btn-primary !py-1.5 text-xs"
                  >
                    <Pencil size={13} /> {tr('Soạn bài')}
                  </button>
                  <span className="flex shrink-0 flex-col">
                    <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label="Lên" className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 !shadow-none"><ArrowUp size={13} /></button>
                    <button type="button" disabled={index === units.length - 1} onClick={() => move(index, 1)} aria-label="Xuống" className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30 !shadow-none"><ArrowDown size={13} /></button>
                  </span>
                  <button type="button" onClick={() => setModal(unit)} aria-label="Sửa thông tin bài" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 !shadow-none"><Pencil size={14} /></button>
                  <button type="button" onClick={() => remove(unit)} aria-label="Xóa bài" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 !shadow-none"><Trash2 size={14} /></button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {unassigned > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
          <button
            type="button"
            onClick={() => {
              onFilterUnit('none');
              onOpenUnassigned?.();
            }}
            className="mr-auto text-left underline-offset-2 hover:underline !shadow-none"
          >
            {unassigned} câu chưa xếp bài
          </button>
          <CmsSelect wrapperClassName="w-auto" className={`${INPUT} !w-auto !py-1.5 text-xs`} value={targetUnitId} onChange={(e) => setTargetUnitId(e.target.value)} aria-label="Bài đích">
            <option value="">Tạo bài mới “Tổng hợp”</option>
            {units.map((unit, index) => <option key={unit.id} value={unit.id}>Bài {index + 1}: {unit.title}</option>)}
          </CmsSelect>
          <button type="button" disabled={busy} onClick={assign} className="cms-btn cms-btn-primary !py-1.5 text-xs">
            {busy && <Loader2 size={13} className="animate-spin" />} Xếp tất cả vào bài
          </button>
        </div>
      )}
      {editingUnit && (
        <div
          className={`fixed inset-0 z-[9100] overflow-y-auto bg-slate-50 ${editingActivity ? 'hidden' : ''}`}
          aria-hidden={editingActivity || undefined}
        >
          <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
            <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => setEditingUnitId('')}
                className="cms-btn cms-btn-outline !shrink-0 !py-2"
              >
                <ArrowLeft size={15} /> {tr('Quay lại')}
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{tr('Chỉnh sửa nội dung bài')}</p>
                <h2 className="truncate text-base font-black text-slate-900 sm:text-lg">{editingUnit.title}</h2>
              </div>
              <span className="hidden rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-600 sm:inline-flex">
                {tr('Lưu từng hoạt động khi hoàn tất')}
              </span>
            </div>
          </header>

          <main className="mx-auto max-w-7xl space-y-4 px-4 py-5 sm:px-6 sm:py-7">
            <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3">
              <h3 className="text-sm font-black text-sky-950">{tr('Hoạt động học tập')}</h3>
              <p className="mt-1 text-xs text-sky-800">
                {tr('Sắp xếp, thêm hoặc mở từng hoạt động để chỉnh nội dung, video, tài liệu và bài tập.')}
              </p>
            </div>
            <UnitPathNodesPanel
              key={`${editingUnit.id}-nodes-${JSON.stringify(editingUnit.pathNodes || [])}`}
              unit={editingUnit}
              questionsVersion={questionsVersion}
              onSaved={onChanged}
              onEditingChange={setEditingActivity}
              onComposeQuestion={onComposeQuestion}
              onAiDraft={onAiDraft}
              onEditQuestion={onEditQuestion}
              onToggleStatus={onToggleStatus}
              onDeleteQuestion={onDeleteQuestion}
            />
            <details className="rounded-2xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer text-sm font-bold text-slate-700">{tr('Giao diện học viên (tùy chọn)')}</summary>
              <div className="mt-4">
                <UnitImagePanel unit={editingUnit} onSaved={onChanged} />
              </div>
            </details>
          </main>
        </div>
      )}
      {modal && (
        <UnitModal
          topic={topic}
          unit={modal.id ? modal : null}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); onChanged(); }}
        />
      )}
    </div>
  );
}

function UnitSelect({ units, value, onChange, id }) {
  return (
    <CmsSelect id={id} className={INPUT} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Chưa xếp bài</option>
      {units.map((unit, index) => <option key={unit.id} value={unit.id}>Bài {index + 1}: {unit.title}</option>)}
    </CmsSelect>
  );
}

function answerSummary(q) {
  if (q.type === 'mcq') return `✓ ${q.options?.[q.correctIndex] || ''}`;
  if (q.type === 'truefalse') return q.answerBool ? '✓ Đúng' : '✓ Sai';
  if (q.type === 'order') return (q.items || []).join(' · ');
  if (q.type === 'match') return (q.pairs || []).map((p) => `${p.left} ↔ ${p.right}`).join(' · ');
  if (q.type === 'fill') return String(q.text || '').replace(/\{\{([^{}]+)\}\}/g, '[$1]');
  if (q.type === 'sort') return (q.groups || []).map((g) => `${g.name}: ${g.items.join(', ')}`).join(' · ');
  if (q.type === 'ribbon_sim') {
    const info = findRibbonCommand(q.tabs || getRibbonPresetTabs(q.app || 'word'), q.correctTabId, q.correctCommandId);
    return info.pathText ? `✓ ${info.pathText}` : '';
  }
  return '';
}

function linkedCourseTopicIds(course) {
  return (Array.isArray(course?.dailyPracticeTopicIds) ? course.dailyPracticeTopicIds : [])
    .map((topic) => String(topic?._id || topic?.id || topic || ''))
    .filter(Boolean);
}

function workbookMatchText(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
}

function workbookQuestionSignature(question) {
  return [
    question.type,
    question.difficulty,
    workbookMatchText(question.prompt),
  ].join('|');
}

function ClassWorkbookDialog({ course, onClose, onExport, onImport }) {
  const { tr } = useLanguage();
  const toast = useToast();
  const [parsed, setParsed] = useState(null);
  const [fileName, setFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const downloadTemplate = async () => {
    setBusy(true);
    try {
      const XLSX = await loadXlsx();
      const workbook = createClassTemplateWorkbook(XLSX, course.name);
      XLSX.writeFile(workbook, safeWorkbookFilename(course.name, 'mau-lo-trinh'));
    } catch (err) {
      toast.error(err.message || tr('Không tạo được file mẫu'));
    } finally {
      setBusy(false);
    }
  };

  const selectFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    setParsed(null);
    setFileError('');
    setFileName(file?.name || '');
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      setFileError(tr('Chỉ hỗ trợ file Excel .xlsx.'));
      return;
    }
    setBusy(true);
    try {
      const XLSX = await loadXlsx();
      const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      setParsed(parseClassWorkbook(XLSX, workbook));
    } catch (err) {
      setFileError(err.message || tr('Không đọc được file Excel.'));
    } finally {
      setBusy(false);
    }
  };

  const exportWorkbook = async () => {
    setBusy(true);
    setProgress(tr('Đang chuẩn bị dữ liệu lớp…'));
    try {
      await onExport(setProgress);
    } catch (err) {
      toast.error(err.message || tr('Không xuất được file Excel'));
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  const importWorkbook = async () => {
    if (!parsed) return;
    setBusy(true);
    setProgress(tr('Đang kiểm tra dữ liệu…'));
    try {
      const result = await onImport(parsed, setProgress);
      if (result?.cancelled) return;
      toast.success(tr(`Đã nhập xong: ${result.topics} chủ đề, ${result.lessons} bài, ${result.activities} hoạt động, ${result.questions} câu hỏi nháp.`));
      onClose();
    } catch (err) {
      toast.error(err.message || tr('Nhập file chưa hoàn tất'));
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/55 p-3" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="dp-class-workbook-title"
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <FileSpreadsheet size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="dp-class-workbook-title" className="font-black text-slate-900">{tr('Nhập / xuất Excel theo lớp')}</h2>
            <p className="mt-0.5 truncate text-sm text-slate-500">{course.name}</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50" aria-label={tr('Đóng')}>
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-black text-slate-800">{tr('Xuất lộ trình lớp')}</h3>
            <p className="mt-1 min-h-10 text-xs leading-5 text-slate-500">{tr('Tải toàn bộ chủ đề, bài, hoạt động, nội dung và ngân hàng câu hỏi của lớp.')}</p>
            <button type="button" onClick={exportWorkbook} disabled={busy} className="cms-btn cms-btn-outline mt-3 w-full justify-center disabled:opacity-50">
              <Download size={15} /> {tr('Xuất Excel')}
            </button>
          </div>
          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="text-sm font-black text-slate-800">{tr('Nhập / cập nhật lộ trình')}</h3>
            <p className="mt-1 min-h-10 text-xs leading-5 text-slate-500">{tr('Tải mẫu chuẩn, điền dữ liệu rồi chọn file để xem trước trước khi nhập.')}</p>
            <button type="button" onClick={downloadTemplate} disabled={busy} className="cms-btn cms-btn-outline mt-3 w-full justify-center disabled:opacity-50">
              <Download size={15} /> {tr('Tải file mẫu')}
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 p-4">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-100">
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
            {fileName || tr('Chọn file .xlsx để kiểm tra')}
            <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" disabled={busy} onChange={selectFile} />
          </label>
          {fileError ? <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{fileError}</p> : null}
          {parsed ? (
            <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
              <p className="font-black">{tr('File hợp lệ - xem trước dữ liệu')}</p>
              <p className="mt-1 text-xs">
                {parsed.topics.length} {tr('chủ đề')} · {parsed.lessons.length} {tr('bài')} · {parsed.activities.length} {tr('hoạt động')} · {parsed.questions.length} {tr('câu hỏi')}
              </p>
              {parsed.autoFixes?.length > 0 ? (
                <div className="mt-2 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-2 text-xs text-sky-900">
                  <p className="flex items-center gap-1.5 font-black">
                    <Sparkles size={13} className="shrink-0 text-sky-600" aria-hidden="true" />
                    <span>{tr('Tự động chuẩn hóa thông minh')} ({parsed.autoFixes.length} {tr('nhóm')})</span>
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {parsed.autoFixes.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {parsed.className && workbookMatchText(parsed.className) !== workbookMatchText(course.name) ? (
                <p role="alert" className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900">
                  {tr('File được xuất cho lớp')} “{parsed.className}”; {tr('bạn đang chọn lớp')} “{course.name}”.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>

        <div role="note" className="mt-3 space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
          <p className="font-black">{tr('Lưu ý trước khi nhập')}</p>
          <p>{tr('Chế độ nhập gộp/cập nhật: dữ liệu không có trong file sẽ không bị xóa.')}</p>
          <p>{tr('Tất cả câu hỏi trong file sẽ ở trạng thái Nháp; câu đã xuất bản được cập nhật cũng chuyển về Nháp.')}</p>
          <p>{tr('Chủ đề dùng chung với lớp khác sẽ ảnh hưởng các lớp đó nếu nội dung được cập nhật.')}</p>
        </div>

        {progress ? <p aria-live="polite" className="mt-3 flex items-center gap-2 text-xs font-bold text-slate-600"><Loader2 size={14} className="animate-spin" />{progress}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} disabled={busy} className="cms-btn cms-btn-outline disabled:opacity-50">{tr('Đóng')}</button>
          <button type="button" onClick={importWorkbook} disabled={!parsed || busy} className="cms-btn cms-btn-primary disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}
            {tr('Nhập và cập nhật')}
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}

/** Admin: chủ đề + ngân hàng câu hỏi Luyện tập hằng ngày (6 dạng, AI tạo nháp). */
export default function AdminDailyPracticeTab() {
  const { tr } = useLanguage();
  const toast = useToast();
  const [topics, setTopics] = useState([]);
  const [courses, setCourses] = useState([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [topicToLinkId, setTopicToLinkId] = useState('');
  const [linkingTopicId, setLinkingTopicId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [questions, setQuestions] = useState([]);
  const [questionsVersion, setQuestionsVersion] = useState(0);
  const [filters, setFilters] = useState({ difficulty: '', type: '', status: '', unitId: '', forTestOut: '' });
  const [unitData, setUnitData] = useState({ topicId: '', units: [], unassigned: 0 });
  const [loading, setLoading] = useState(true);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [topicModal, setTopicModal] = useState(null);
  const [questionModal, setQuestionModal] = useState(null);
  const [aiOpen, setAiOpen] = useState(null);
  const [questionBankOpen, setQuestionBankOpen] = useState(false);
  const [classWorkbookOpen, setClassWorkbookOpen] = useState(false);
  const [curriculumImportOpen, setCurriculumImportOpen] = useState(false);
  const [sectionTab, setSectionTab] = useState('practice'); // practice | free-materials
  const selectedCourse = courses.find((course) => String(course._id) === selectedCourseId) || null;
  const selectedCourseTopicIds = useMemo(() => new Set(linkedCourseTopicIds(selectedCourse)), [selectedCourse]);
  const visibleTopics = useMemo(
    () => (selectedCourse ? topics.filter((topicRow) => selectedCourseTopicIds.has(String(topicRow.id))) : topics),
    [topics, selectedCourse, selectedCourseTopicIds],
  );
  const unlinkedTopics = useMemo(
    () => (selectedCourse ? topics.filter((topicRow) => !selectedCourseTopicIds.has(String(topicRow.id))) : []),
    [topics, selectedCourse, selectedCourseTopicIds],
  );
  const canAttachExistingTopic = Boolean(selectedCourse && unlinkedTopics.length > 0);
  const topic = visibleTopics.find((topicRow) => topicRow.id === topicId) || null;
  const sharedCourseCount = topic
    ? courses.filter((course) => linkedCourseTopicIds(course).includes(String(topic.id))).length
    : 0;
  const hasActiveQuestionFilter = Boolean(
    filters.difficulty || filters.type || filters.status || filters.forTestOut || filters.unitId === 'none' || filters.unitId,
  );
  const showQuestionBank = questionBankOpen || Boolean(
    filters.difficulty || filters.type || filters.status || filters.forTestOut || filters.unitId === 'none',
  );

  const loadTopics = useCallback(async () => {
    try {
      const data = await dailyPracticeApi.admin.topics();
      setTopics(data);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  const loadCourses = useCallback(async () => {
    setCoursesLoading(true);
    try {
      const response = await giaSuTinHoc24hClassApi.list();
      const rows = Array.isArray(response.data?.items) ? response.data.items : [];
      setCourses(rows);
      setSelectedCourseId((current) => (
        rows.some((course) => String(course._id) === current) ? current : ''
      ));
    } catch (err) {
      toast.error(tr(giaSuTinHoc24hClassErrorMessage(err, 'Không thể tải danh sách khóa học')));
    } finally {
      setCoursesLoading(false);
    }
  }, [toast, tr]);

  const loadQuestions = useCallback(async () => {
    if (!topicId) { setQuestions([]); return; }
    setLoadingQuestions(true);
    try {
      setQuestions(await dailyPracticeApi.admin.questions({ topicId, ...filters }));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoadingQuestions(false);
    }
  }, [topicId, filters, toast]);

  const loadUnits = useCallback(async () => {
    if (!topicId) return;
    try {
      const data = await dailyPracticeApi.admin.units(topicId);
      setUnitData({ topicId, units: data.units || [], unassigned: data.unassigned || 0 });
    } catch (err) {
      toast.error(err.message);
    }
  }, [topicId, toast]);

  useEffect(() => { loadTopics(); }, [loadTopics]);
  useEffect(() => { loadCourses(); }, [loadCourses]);
  useEffect(() => {
    setTopicId((current) => (
      visibleTopics.some((topicRow) => topicRow.id === current)
        ? current
        : visibleTopics[0]?.id || ''
    ));
  }, [visibleTopics]);
  useEffect(() => { loadQuestions(); }, [loadQuestions]);
  useEffect(() => { loadUnits(); }, [loadUnits]);
  useEffect(() => { setFilters((f) => (f.unitId ? { ...f, unitId: '' } : f)); }, [topicId]);

  const confirmFirstCourseTopic = async (course) => {
    if (linkedCourseTopicIds(course).length > 0) return true;
    return cmsConfirmAction(
      tr('Khóa học chưa gắn chủ đề. Gắn chủ đề đầu tiên sẽ giới hạn lộ trình theo các chủ đề đã chọn. Tiếp tục?'),
      {
        title: tr('Xác nhận phạm vi lộ trình'),
        type: 'info',
        confirmText: tr('Tiếp tục'),
      },
    );
  };

  const openTopicCreator = async () => {
    if (selectedCourse && !(await confirmFirstCourseTopic(selectedCourse))) return;
    setTopicModal({});
  };

  const openAiModal = async () => {
    if (selectedCourse && !(await confirmFirstCourseTopic(selectedCourse))) return;
    setAiOpen({});
  };

  const attachExistingTopic = async () => {
    if (!selectedCourse || !topicToLinkId || linkingTopicId) return;
    const currentIds = linkedCourseTopicIds(selectedCourse);
    if (currentIds.includes(topicToLinkId)) return;
    if (!(await confirmFirstCourseTopic(selectedCourse))) return;
    const topicIdToAttach = topicToLinkId;
    setLinkingTopicId(topicToLinkId);
    try {
      await giaSuTinHoc24hClassApi.update(selectedCourse._id, {
        dailyPracticeTopicIds: [...currentIds, topicIdToAttach],
      });
      setTopicToLinkId('');
      toast.success(tr('Đã gắn chủ đề vào khóa học'));
      await loadCourses();
      setTopicId(topicIdToAttach);
    } catch (err) {
      toast.error(tr(giaSuTinHoc24hClassErrorMessage(err, 'Không thể gắn chủ đề vào khóa học')));
    } finally {
      setLinkingTopicId('');
    }
  };

  const units = useMemo(() => (unitData.topicId === topicId ? unitData.units : []), [unitData, topicId]);
  const unitTitle = useMemo(() => new Map(units.map((unit, index) => [unit.id, `Bài ${index + 1}: ${unit.title}`])), [units]);
  const defaultUnitId = filters.unitId && filters.unitId !== 'none' ? filters.unitId : '';
  const refreshAll = () => {
    loadTopics();
    loadQuestions();
    loadUnits();
    setQuestionsVersion((v) => v + 1);
  };

  const removeTopic = async (t) => {
    try {
      // Đếm lại từ máy chủ: số trên màn hình có thể đã cũ.
      const latest = (await dailyPracticeApi.admin.topics()).find((topic) => topic.id === t.id);
      if (!latest) {
        toast.error('Chủ đề này không còn tồn tại');
        loadTopics();
        return;
      }
      const { easy = 0, medium = 0, hard = 0, draft = 0 } = latest.counts || {};
      const total = easy + medium + hard + draft;
      const loss = total > 0
        ? `${total} câu hỏi${draft ? ` (gồm ${draft} câu nháp)` : ''}, toàn bộ bài học và tiến độ học viên`
        : 'toàn bộ bài học và tiến độ học viên (chủ đề chưa có câu hỏi)';
      const confirmed = await cmsConfirmAction(
        `Xóa chủ đề "${latest.name}" sẽ xóa vĩnh viễn ${loss}. Không thể hoàn tác. Nếu chỉ muốn học viên không thấy, hãy ẩn chủ đề thay vì xóa.`,
        { title: 'Xóa chủ đề luyện tập', type: 'error', confirmText: total > 0 ? `Xóa cùng ${total} câu hỏi` : 'Xóa chủ đề' },
      );
      if (!confirmed) return;
      const removed = await dailyPracticeApi.admin.deleteTopic(t.id);
      toast.success(`Đã xóa chủ đề và ${removed?.deletedQuestions || 0} câu hỏi`);
      loadTopics();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const toggleStatus = async (q) => {
    try {
      await dailyPracticeApi.admin.updateQuestion(q.id, { status: q.status === 'published' ? 'draft' : 'published' });
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const removeQuestion = async (q) => {
    if (!(await cmsConfirmAction('Xóa câu hỏi này?'))) return;
    try {
      await dailyPracticeApi.admin.deleteQuestion(q.id);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const publishDrafts = async () => {
    try {
      const { published } = await dailyPracticeApi.admin.publishDrafts(topicId);
      toast.success(`Đã xuất bản ${published} câu nháp`);
      refreshAll();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleTopicSaved = async (saved) => {
    const savedTopicId = String(saved?.id || saved?._id || '');
    setTopicModal(null);
    if (!savedTopicId) {
      await loadTopics();
      throw new Error(tr('Chủ đề đã lưu nhưng không nhận được mã chủ đề.'));
    }

    if (selectedCourse) {
      const currentIds = linkedCourseTopicIds(selectedCourse);
      try {
        await giaSuTinHoc24hClassApi.update(selectedCourse._id, {
          dailyPracticeTopicIds: [...currentIds, savedTopicId],
        });
      } catch (err) {
        await loadTopics();
        throw new Error(`${tr('Chủ đề đã tạo nhưng chưa gắn được vào khóa học:')} ${giaSuTinHoc24hClassErrorMessage(err)}`);
      }
    }

    await Promise.all([
      loadTopics(),
      selectedCourse ? loadCourses() : Promise.resolve(),
    ]);
    setTopicId(savedTopicId);
  };

  const exportClassWorkbook = async (reportProgress) => {
    if (!selectedCourse) throw new Error(tr('Chọn lớp trước khi xuất lộ trình.'));
    const linkedIds = new Set(linkedCourseTopicIds(selectedCourse));
    const exportTopics = topics.filter((item) => linkedIds.has(String(item.id)));
    const unitsByTopic = {};
    const questionsByTopic = {};

    for (const [index, topicRow] of exportTopics.entries()) {
      reportProgress(`${tr('Đang tải chủ đề')} ${index + 1}/${exportTopics.length}: ${topicRow.name}`);
      const unitResult = await dailyPracticeApi.admin.units(topicRow.id);
      unitsByTopic[topicRow.id] = unitResult.units || [];
      const collected = [];
      let offset = 0;
      while (true) {
        const page = await dailyPracticeApi.admin.questions({
          topicId: topicRow.id,
          limit: '500',
          offset: String(offset),
        });
        collected.push(...page);
        if (page.length < 500) break;
        offset += page.length;
      }
      questionsByTopic[topicRow.id] = collected;
    }

    reportProgress(tr('Đang tạo file Excel…'));
    const XLSX = await loadXlsx();
    const workbook = createClassExportWorkbook(XLSX, {
      className: selectedCourse.name,
      topics: exportTopics,
      unitsByTopic,
      questionsByTopic,
    });
    XLSX.writeFile(workbook, safeWorkbookFilename(selectedCourse.name, 'lo-trinh'));
  };

  const importClassWorkbook = async (data, reportProgress) => {
    if (!selectedCourse) throw new Error(tr('Chọn lớp trước khi nhập lộ trình.'));
    const matchesByRow = new Map();
    const usedTopicIds = new Set();
    for (const row of data.topics) {
      const byId = topics.find((item) => row.topicKey && String(item.id) === row.topicKey);
      const byName = topics.filter((item) => workbookMatchText(item.name) === workbookMatchText(row.topicName));
      const existing = byId || (byName.length === 1 ? byName[0] : null);
      if (!byId && byName.length > 1) {
        throw new Error(tr(`Có nhiều chủ đề cùng tên "${row.topicName}". Hãy dùng đúng mã chủ đề trong file xuất.`));
      }
      if (existing && usedTopicIds.has(String(existing.id))) {
        throw new Error(tr(`Nhiều dòng trong file cùng khớp chủ đề "${row.topicName}".`));
      }
      if (existing) usedTopicIds.add(String(existing.id));
      matchesByRow.set(row, existing || null);
    }

    const existingTopics = [...new Set([...matchesByRow.values()].filter(Boolean))];
    const unitsByExistingTopic = new Map();
    const questionsByExistingTopic = new Map();
    const questionMatches = new Map();
    const claimedQuestionIds = new Set();
    let publishedQuestionsToDraft = 0;
    const topicRowByRef = new Map(data.topics.map((row) => [row.rowRef, row]));

    for (const [index, existingTopic] of existingTopics.entries()) {
      reportProgress(`${tr('Đang kiểm tra dữ liệu hiện có')} ${index + 1}/${existingTopics.length}: ${existingTopic.name}`);
      const unitsResult = await dailyPracticeApi.admin.units(existingTopic.id);
      unitsByExistingTopic.set(String(existingTopic.id), unitsResult.units || []);

      const existingQuestions = [];
      let offset = 0;
      while (true) {
        const page = await dailyPracticeApi.admin.questions({
          topicId: existingTopic.id,
          limit: '500',
          offset: String(offset),
        });
        existingQuestions.push(...page);
        if (page.length < 500) break;
        offset += page.length;
      }
      questionsByExistingTopic.set(String(existingTopic.id), existingQuestions);

      const rowsForTopic = data.questions.filter((question) => (
        String(matchesByRow.get(topicRowByRef.get(question.topicRef))?.id || '') === String(existingTopic.id)
      ));
      const byId = new Map(existingQuestions.map((question) => [String(question.id), question]));
      const bySignature = new Map();
      for (const question of existingQuestions) {
        const signature = workbookQuestionSignature(question);
        const list = bySignature.get(signature) || [];
        list.push(question);
        bySignature.set(signature, list);
      }
      for (const row of rowsForTopic) {
        let match = row.questionKey ? byId.get(row.questionKey) : null;
        if (!match) {
          const signatureMatches = bySignature.get(workbookQuestionSignature(row)) || [];
          if (signatureMatches.length > 1) {
            throw new Error(tr(`Không xác định được câu hỏi trùng "${row.prompt.slice(0, 60)}". Hãy giữ Mã câu hỏi từ file xuất.`));
          }
          match = signatureMatches[0] || null;
        }
        if (!row.answer && !match) {
          throw new Error(tr(`Câu hỏi "${row.prompt.slice(0, 50)}" chưa có đáp án JSON và không khớp câu hỏi hiện có.`));
        }
        if (match) {
          if (claimedQuestionIds.has(String(match.id))) {
            throw new Error(tr(`Nhiều dòng trong file cùng cập nhật một câu hỏi: "${row.prompt.slice(0, 60)}".`));
          }
          claimedQuestionIds.add(String(match.id));
          questionMatches.set(row, match);
          if (match.status === 'published') publishedQuestionsToDraft += 1;
        }
      }
    }

    for (const question of data.questions) {
      if (!question.answer && !questionMatches.has(question)) {
        throw new Error(tr(`Câu hỏi "${question.prompt.slice(0, 50)}" chưa có đáp án JSON và không khớp câu hỏi hiện có.`));
      }
    }

    const unitMatches = new Map();
    const claimedUnitIds = new Set();
    for (const lesson of data.lessons) {
      const importedTopicRow = topicRowByRef.get(lesson.topicRef);
      const existingTopic = matchesByRow.get(importedTopicRow);
      if (!existingTopic) continue;
      const existingUnits = unitsByExistingTopic.get(String(existingTopic.id)) || [];
      const byId = existingUnits.find((item) => lesson.lessonKey && String(item.id) === lesson.lessonKey);
      const byTitle = existingUnits.filter((item) => workbookMatchText(item.title) === workbookMatchText(lesson.title));
      if (!byId && byTitle.length > 1) {
        throw new Error(tr(`Có nhiều bài cùng tên "${lesson.title}". Hãy dùng mã bài từ file xuất.`));
      }
      const match = byId || byTitle[0] || null;
      if (match && claimedUnitIds.has(String(match.id))) {
        throw new Error(tr(`Nhiều dòng trong file cùng khớp bài "${lesson.title}".`));
      }
      if (match) {
        claimedUnitIds.add(String(match.id));
        unitMatches.set(lesson, match);
      }
    }

    const lessonRowByRef = new Map(data.lessons.map((row) => [row.rowRef, row]));
    const importedActivityKeys = new Map();
    for (const activity of data.activities) {
      const keys = importedActivityKeys.get(activity.lessonRef) || new Set();
      keys.add(activity.activityKey);
      importedActivityKeys.set(activity.lessonRef, keys);
    }
    const questionNodeKeys = new Map();
    for (const question of data.questions) {
      if (question.forTestOut) {
        questionNodeKeys.set(question, '');
        continue;
      }
      const existingQuestion = questionMatches.get(question);
      const lesson = lessonRowByRef.get(question.lessonRef);
      const existingTopic = matchesByRow.get(topicRowByRef.get(question.topicRef));
      const topicUnits = existingTopic ? unitsByExistingTopic.get(String(existingTopic.id)) || [] : [];
      const targetUnit = question.lessonRef
        ? unitMatches.get(lesson)
        : topicUnits.find((unit) => String(unit.id) === String(existingQuestion?.unitId || ''));
      const targetUnitId = question.lessonRef ? String(targetUnit?.id || '') : String(existingQuestion?.unitId || '');
      const sameExistingUnit = existingQuestion
        && targetUnitId === String(existingQuestion.unitId || '');
      const nodeKey = question.nodeKey || (sameExistingUnit ? existingQuestion.nodeKey : '');
      if (nodeKey) {
        const keyIsImported = importedActivityKeys.get(question.lessonRef)?.has(nodeKey);
        const keyExists = (targetUnit?.pathNodes || []).some((node) => node.key === nodeKey);
        if (!keyIsImported && !keyExists) {
          throw new Error(tr(`Không tìm thấy mã hoạt động "${nodeKey}" cho câu hỏi "${question.prompt.slice(0, 50)}".`));
        }
      }
      questionNodeKeys.set(question, nodeKey);
    }

    const sharedTopics = existingTopics.filter((existingTopic) => (
      courses.some((course) => (
        String(course._id) !== String(selectedCourse._id)
        && linkedCourseTopicIds(course).includes(String(existingTopic.id))
      ))
    ));
    const confirmMessage = [
      `${data.topics.length} ${tr('chủ đề')}, ${data.lessons.length} ${tr('bài')}, ${data.activities.length} ${tr('hoạt động')}, ${data.questions.length} ${tr('câu hỏi')}.`,
      tr('Mục trùng sẽ được cập nhật, mục mới sẽ được thêm; không xóa dữ liệu vắng mặt trong file.'),
      `${data.questions.length} ${tr('câu hỏi sẽ được lưu ở trạng thái Nháp')}${publishedQuestionsToDraft ? ` (${publishedQuestionsToDraft} ${tr('câu đã xuất bản sẽ chuyển về Nháp')})` : ''}.`,
      data.autoFixes?.length
        ? `${tr('Đã tự động chuẩn hóa:')} ${data.autoFixes.join('; ')}.`
        : '',
      sharedTopics.length
        ? `${tr('Các chủ đề dùng chung có thể ảnh hưởng lớp khác:')} ${sharedTopics.map((item) => item.name).join(', ')}.`
        : '',
      data.className && workbookMatchText(data.className) !== workbookMatchText(selectedCourse.name)
        ? `${tr('Cảnh báo: file dành cho lớp')} "${data.className}", ${tr('nhưng lớp đích đang chọn là')} "${selectedCourse.name}".`
        : '',
    ].filter(Boolean).join('\n');
    const confirmed = await cmsConfirmAction(confirmMessage, {
      title: tr('Xác nhận nhập lộ trình lớp'),
      type: sharedTopics.length || publishedQuestionsToDraft ? 'warning' : 'info',
      confirmText: tr('Nhập và cập nhật'),
    });
    if (!confirmed) return { cancelled: true };

    let savedChanges = 0;
    try {
      const topicIdByRow = new Map();
      for (const [index, row] of data.topics.entries()) {
        reportProgress(`${tr('Đang lưu chủ đề')} ${index + 1}/${data.topics.length}: ${row.topicName}`);
        const existing = matchesByRow.get(row);
        const payload = {
          name: row.topicName,
          description: row.description || existing?.description || '',
          icon: row.icon || existing?.icon || 'book',
          color: row.color || existing?.color || 'red',
          sortOrder: row.sortOrder ?? existing?.sortOrder ?? 0,
          active: row.active ?? existing?.active ?? true,
          requireSubscription: row.requireSubscription ?? existing?.requireSubscription ?? false,
          lessonSubjectId: row.lessonSubjectId || existing?.lessonSubjectId || '',
          lessonUnitIds: row.lessonUnitIds ?? existing?.lessonUnitIds ?? [],
        };
        const saved = existing
          ? await dailyPracticeApi.admin.updateTopic(existing.id, payload)
          : await dailyPracticeApi.admin.createTopic(payload);
        const savedId = String(saved?.id || saved?._id || '');
        if (!savedId) throw new Error(tr(`Không nhận được mã sau khi lưu chủ đề "${row.topicName}".`));
        topicIdByRow.set(row.rowRef, savedId);
        savedChanges += 1;
      }

      const nextClassTopicIds = [...new Set([
        ...linkedCourseTopicIds(selectedCourse),
        ...topicIdByRow.values(),
      ])];
      if (nextClassTopicIds.length !== linkedCourseTopicIds(selectedCourse).length) {
        reportProgress(tr('Đang gắn chủ đề vào lớp…'));
        await giaSuTinHoc24hClassApi.update(selectedCourse._id, { dailyPracticeTopicIds: nextClassTopicIds });
        savedChanges += 1;
      }

      const activitiesByLesson = new Map();
      for (const activity of data.activities) {
        const group = activitiesByLesson.get(activity.lessonRef) || [];
        group.push(activity);
        activitiesByLesson.set(activity.lessonRef, group);
      }

      const lessonIdByRow = new Map();
      for (const [index, row] of data.lessons.entries()) {
        reportProgress(`${tr('Đang lưu bài')} ${index + 1}/${data.lessons.length}: ${row.title}`);
        const topicIdValue = topicIdByRow.get(row.topicRef);
        if (!topicIdValue) throw new Error(tr(`Không khớp được chủ đề cho bài "${row.title}".`));
        const existing = unitMatches.get(row) || null;

        const payload = {
          title: row.title,
          description: row.description || existing?.description || '',
          active: row.active ?? existing?.active ?? true,
          sortOrder: row.sortOrder ?? existing?.sortOrder,
        };
        if (row.imageUrl || existing?.imageUrl) payload.imageUrl = row.imageUrl || existing.imageUrl;
        if (row.bannerColor || existing?.bannerColor) payload.bannerColor = row.bannerColor || existing.bannerColor;
        if (row.bannerMascot || existing?.bannerMascot) payload.bannerMascot = row.bannerMascot || existing.bannerMascot;
        if (row.lockMode || existing?.lockMode) payload.lockMode = row.lockMode || existing.lockMode;
        if (row.lessonUnitId || existing?.lessonUnitId) payload.lessonUnitId = row.lessonUnitId || existing.lessonUnitId;
        if (row.videos !== undefined || existing) payload.videos = row.videos ?? existing.videos ?? [];
        if (row.stepVideos !== undefined || existing) payload.stepVideos = row.stepVideos ?? existing.stepVideos ?? {};

        const activityRows = activitiesByLesson.get(row.rowRef) || [];
        if (activityRows.length) {
          const mergedNodes = (existing?.pathNodes || []).map((node) => ({ ...node }));
          for (const activity of activityRows) {
            const nodeIndex = mergedNodes.findIndex((node) => node.key === activity.activityKey);
            const previous = nodeIndex >= 0 ? mergedNodes[nodeIndex] : {};
            const nextNode = {
              ...previous,
              key: activity.activityKey,
              label: activity.label,
              icon: activity.icon || previous.icon || 'dumbbell',
              sortOrder: activity.sortOrder ?? previous.sortOrder ?? mergedNodes.length,
              active: activity.active ?? previous.active ?? true,
              lockMode: activity.lockMode || previous.lockMode || 'sequential',
            };
            if (activity.levelConfigs !== undefined || previous.levelConfigs) {
              nextNode.levelConfigs = activity.levelConfigs ?? previous.levelConfigs;
            }
            if (activity.stepVideos !== undefined || previous.stepVideos) {
              nextNode.stepVideos = activity.stepVideos ?? previous.stepVideos;
            }
            if (activity.exercises !== undefined || previous.exercises) {
              nextNode.exercises = activity.exercises ?? previous.exercises;
            }
            if (nodeIndex >= 0) mergedNodes[nodeIndex] = nextNode;
            else mergedNodes.push(nextNode);
          }
          payload.pathNodes = mergedNodes;
        }

        const savedUnit = existing
          ? await dailyPracticeApi.admin.updateUnit(existing.id, payload)
          : await dailyPracticeApi.admin.createUnit(topicIdValue, payload);
        const savedUnitId = String(savedUnit?.id || savedUnit?._id || '');
        if (!savedUnitId) throw new Error(tr(`Không nhận được mã sau khi lưu bài "${row.title}".`));
        lessonIdByRow.set(row.rowRef, savedUnitId);
        savedChanges += 1;
      }

      const existingQuestionsByTopic = new Map();
      for (const [index, row] of data.questions.entries()) {
        reportProgress(`${tr('Đang lưu câu hỏi nháp')} ${index + 1}/${data.questions.length}`);
        const topicIdValue = topicIdByRow.get(row.topicRef);
        if (!topicIdValue) throw new Error(tr(`Không khớp được chủ đề cho câu hỏi "${row.prompt.slice(0, 50)}".`));
        let existingQuestions = existingQuestionsByTopic.get(topicIdValue);
        if (!existingQuestions) {
          existingQuestions = questionsByExistingTopic.get(topicIdValue);
          if (!existingQuestions) {
            existingQuestions = [];
            let offset = 0;
            while (true) {
              const page = await dailyPracticeApi.admin.questions({
                topicId: topicIdValue,
                limit: '500',
                offset: String(offset),
              });
              existingQuestions.push(...page);
              if (page.length < 500) break;
              offset += page.length;
            }
          }
          existingQuestionsByTopic.set(topicIdValue, existingQuestions);
        }
        const existing = questionMatches.get(row) || null;
        const lessonId = row.lessonRef ? lessonIdByRow.get(row.lessonRef) : (existing?.unitId || '');
        if (row.lessonRef && !lessonId) throw new Error(tr(`Không khớp được bài cho câu hỏi "${row.prompt.slice(0, 50)}".`));
        const answer = row.answer || Object.fromEntries([
          'options',
          'correctIndex',
          'answerBool',
          'items',
          'pairs',
          'text',
          'distractors',
          'groups',
          'app',
          'tabs',
          'correctTabId',
          'correctCommandId',
          'xpReward',
        ].filter((key) => existing?.[key] !== undefined).map((key) => [key, existing[key]]));
        const payload = {
          topicId: topicIdValue,
          type: row.type,
          difficulty: row.difficulty,
          prompt: row.prompt,
          explanation: row.explanation || existing?.explanation || '',
          hint: row.hint || existing?.hint || '',
          imageUrl: row.imageUrl || existing?.imageUrl || '',
          status: 'draft',
          unitId: lessonId || '',
          nodeKey: questionNodeKeys.get(row) || '',
          forTestOut: row.forTestOut ?? existing?.forTestOut ?? false,
          ...answer,
        };
        if (existing) {
          await dailyPracticeApi.admin.updateQuestion(existing.id, payload);
        } else {
          await dailyPracticeApi.admin.createQuestion(payload);
        }
        savedChanges += 1;
      }

      reportProgress(tr('Đang làm mới dữ liệu…'));
      await Promise.all([loadTopics(), loadCourses()]);
      if (topicIdByRow.size) setTopicId(topicIdByRow.values().next().value);
      refreshAll();
      return {
        topics: data.topics.length,
        lessons: data.lessons.length,
        activities: data.activities.length,
        questions: data.questions.length,
      };
    } catch (err) {
      if (savedChanges > 0) {
        throw new Error(`${tr(`Đã lưu một phần (${savedChanges} thay đổi); dữ liệu chưa bị xóa. Hãy kiểm tra lớp trước khi nhập lại.`)} ${err.message}`);
      }
      throw err;
    }
  };

  return (
    <div className="space-y-4">
      {sectionTab === 'practice' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-extrabold text-slate-900">{tr('Lộ trình theo lớp')}</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {tr('Chọn lớp để chỉ quản lý các chủ đề được gắn với lớp đó.')}
              </p>
            </div>
            <div className={`grid min-w-0 gap-2 ${canAttachExistingTopic ? 'sm:grid-cols-[minmax(220px,1fr)_minmax(240px,1fr)_auto]' : 'sm:grid-cols-1'} lg:w-[min(760px,68%)]`}>
              <CmsSelect
                id="dp-course-scope"
                className={INPUT}
                value={selectedCourseId}
                disabled={coursesLoading}
                onChange={(e) => {
                  setSelectedCourseId(e.target.value);
                  setTopicToLinkId('');
                }}
                aria-label={tr('Chọn lớp')}
              >
                <option value="">
                  {coursesLoading ? tr('Đang tải khóa học…') : tr('Tất cả lớp')}
                </option>
                {courses.map((course) => (
                  <option key={course._id} value={String(course._id)}>
                    {course.name}{course.code ? ` · ${course.code}` : ''}
                  </option>
                ))}
              </CmsSelect>
              {canAttachExistingTopic ? (
                <>
                  <CmsSelect
                    id="dp-link-existing-topic"
                    className={INPUT}
                    value={topicToLinkId}
                    disabled={!unlinkedTopics.length || Boolean(linkingTopicId)}
                    onChange={(e) => setTopicToLinkId(e.target.value)}
                    aria-label={tr('Chọn chủ đề có sẵn để gắn')}
                  >
                    <option value="">{tr('Gắn chủ đề có sẵn…')}</option>
                    {unlinkedTopics.map((topicRow) => (
                      <option key={topicRow.id} value={topicRow.id}>{topicRow.name}</option>
                    ))}
                  </CmsSelect>
                  <button
                    type="button"
                    onClick={attachExistingTopic}
                    disabled={!topicToLinkId || Boolean(linkingTopicId)}
                    className="cms-btn cms-btn-outline !py-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {linkingTopicId ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
                    {tr('Gắn')}
                  </button>
                </>
              ) : null}
            </div>
          </div>
          {selectedCourse ? (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs">
              <span className="font-bold text-slate-800">{selectedCourse.name}</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-500">{visibleTopics.length} {tr('chủ đề trong lộ trình')}</span>
              <div className="ml-auto flex items-center gap-2">
                <label htmlFor="dp-course-preview-topics" className="text-[11px] font-bold text-slate-600">
                  {tr('Chưa mua khóa')}:
                </label>
                <CmsSelect
                  id="dp-course-preview-topics"
                  value={String(Math.max(0, Number(selectedCourse.freePreviewTopics ?? 1)))}
                  onChange={async (e) => {
                    const nextPreview = Math.max(0, Number(e.target.value) || 0);
                    try {
                      const updated = await giaSuTinHoc24hClassApi.update(selectedCourse._id, { freePreviewTopics: nextPreview });
                      const saved = updated?.data || updated;
                      setCourses((prev) => prev.map((c) => (
                        String(c._id) === String(selectedCourse._id)
                          ? { ...c, freePreviewTopics: saved?.freePreviewTopics ?? nextPreview }
                          : c
                      )));
                      toast.success(
                        nextPreview === 0
                          ? tr('Đã khóa cả Chủ đề đầu cho học viên chưa mua khóa')
                          : `${tr('Đã mở thử')} ${nextPreview} ${tr('chủ đề đầu cho học viên chưa mua khóa')}`,
                      );
                    } catch (err) {
                      toast.error(giaSuTinHoc24hClassErrorMessage(err));
                    }
                  }}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-800 cursor-pointer"
                >
                  <option value="1">{tr('Mở thử Chủ đề đầu tiên (mặc định)')}</option>
                  <option value="0">{tr('Khóa cả Chủ đề đầu (chưa mua không mở thử)')}</option>
                  <option value="2">{tr('Mở thử 2 chủ đề đầu')}</option>
                  <option value="3">{tr('Mở thử 3 chủ đề đầu')}</option>
                </CmsSelect>
              </div>
              <p className="w-full text-[11px] text-slate-500">
                {tr('Chủ đề mới tự gắn vào khóa; có thể tạo câu hỏi bằng AI từ tài liệu.')}
              </p>
              {topic && selectedCourseTopicIds.has(topic.id) && sharedCourseCount > 1 ? (
                <p role="note" className="w-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 font-semibold text-amber-900">
                  {tr('Chủ đề đang dùng chung với')} {sharedCourseCount} {tr('khóa; sửa nội dung sẽ ảnh hưởng tất cả.')}
                </p>
              ) : null}
            </div>
          ) : null}
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSectionTab('practice')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              sectionTab === 'practice' ? 'bg-red-50 border border-red-200 text-red-700 shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Gamepad2 size={15} /> Chủ đề &amp; bài học
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('free-materials')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
              sectionTab === 'free-materials' ? 'bg-red-50 border border-red-200 text-red-700 shadow-sm' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <BookOpen size={15} /> Tài nguyên miễn phí
          </button>
        </div>
        {sectionTab === 'practice' && (
          <div className="flex flex-wrap gap-2">
            {selectedCourse ? (
              <button
                type="button"
                onClick={() => setClassWorkbookOpen(true)}
                className="cms-btn cms-btn-outline"
              >
                <FileSpreadsheet size={16} /> {tr('Nhập / xuất Excel')}
              </button>
            ) : null}
            <button
              type="button"
              onClick={openAiModal}
              title={tr('Tải tài liệu để AI tạo câu hỏi nháp hoặc tự tạo chủ đề mới.')}
              className="cms-btn cms-btn-outline"
            >
              <Sparkles size={16} /> {tr('Tạo bằng AI')}
            </button>
            <button
              type="button"
              onClick={() => setCurriculumImportOpen(true)}
              disabled={!selectedCourse}
              title={tr('Chọn lớp trước để đọc file và tạo đầy đủ chủ đề, bài học.')}
              className="cms-btn cms-btn-outline disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Upload size={16} /> {tr('Nhập lộ trình từ file')}
            </button>
            <button
              type="button"
              onClick={openTopicCreator}
              className="cms-btn cms-btn-primary"
            >
              <Plus size={16} /> {tr(selectedCourse ? 'Tạo chủ đề cho khóa' : 'Thêm chủ đề')}
            </button>
          </div>
        )}
      </div>

      {sectionTab === 'free-materials' ? (
        <AdminFreePortalMaterialsPanel topics={topics} />
      ) : (
        <>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Đang tải…</p>
      ) : !visibleTopics.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <BookOpen size={26} className="mx-auto text-slate-400" />
          <p className="mt-2 font-bold text-slate-700">
            {selectedCourse ? `${tr('Khóa học này chưa có chủ đề')}: ${selectedCourse.name}` : tr('Chưa có chủ đề nào.')}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {selectedCourse
              ? tr('Tạo chủ đề mới để xây lộ trình riêng, hoặc gắn chủ đề có sẵn phía trên.')
              : tr('Chọn chủ đề và tải tài liệu để tạo câu hỏi bằng AI, hoặc tạo chủ đề mới để bắt đầu.')}
          </p>
          {selectedCourse ? (
            <button
              type="button"
              onClick={openTopicCreator}
              className="cms-btn cms-btn-primary mt-4"
            >
              <Plus size={15} /> {tr('Tạo chủ đề cho khóa')}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="space-y-2">
            {visibleTopics.map((t) => {
              const Icon = topicIcon(t.icon);
              const color = topicColor(t.color);
              const active = t.id === topicId;
              const published = t.counts.easy + t.counts.medium + t.counts.hard;
              return (
                <div
                  key={t.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setTopicId(t.id)}
                  onKeyDown={(e) => { if (e.key === 'Enter') setTopicId(t.id); }}
                  className={`flex items-center gap-3 rounded-2xl border-2 bg-white p-3 transition ${active ? 'border-slate-200' : 'border-slate-100 hover:border-slate-200'} ${t.active ? '' : 'opacity-60'}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: `linear-gradient(180deg, ${color.from}, ${color.to})` }}>
                    <Icon size={20} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-black text-slate-900">
                      {t.name}
                      {t.unlockMode === 'locked'
                        ? <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-black text-rose-800"><Lock size={10} /> {tr('Admin khóa')}</span>
                        : t.unlockMode === 'open'
                          ? <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-black text-emerald-800"><Unlock size={10} /> {tr('Mở sẵn')}</span>
                          : <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-black text-sky-800"><Route size={10} /> {tr('Theo trình tự')}</span>}
                      {t.requireSubscription && <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-black text-amber-800"><Lock size={10} /> Cần gói</span>}
                      {!t.active && <span className="ml-1 text-[10px] font-bold text-slate-400">(ẩn)</span>}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {published} {tr('Câu hỏi')}
                      {t.counts.draft ? <span className="ml-1 font-bold text-amber-600">· {t.counts.draft} {tr('Nháp')}</span> : null}
                    </p>
                    {t.lessonSubjectId ? (
                      <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-slate-700">
                        <PlayCircle size={11} /> Đã gắn video{t.lessonUnitIds?.length ? ` · ${t.lessonUnitIds.length} buổi` : ' · cả môn'}
                      </p>
                    ) : null}
                  </div>
                  <button type="button" onClick={(e) => { e.stopPropagation(); setTopicModal(t); }} aria-label="Sửa chủ đề" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 !shadow-none"><Pencil size={14} /></button>
                  <button type="button" onClick={(e) => { e.stopPropagation(); removeTopic(t); }} aria-label="Xóa chủ đề" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 !shadow-none"><Trash2 size={14} /></button>
                </div>
              );
            })}
          </aside>

          {topic && (
            <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-auto min-w-0">
                  <h3 className="truncate text-base font-black text-slate-900">{topic.name}</h3>
                  <p className="text-[11px] text-slate-500">{units.length} {tr('bài học trong chủ đề')}</p>
                </div>
                <CmsSelect
                  id="dp-topic-quick-unlock-mode"
                  aria-label={tr('Mở khóa chủ đề')}
                  value={['sequential', 'open', 'locked'].includes(topic.unlockMode) ? topic.unlockMode : 'sequential'}
                  onChange={async (e) => {
                    const nextMode = ['sequential', 'open', 'locked'].includes(e.target.value) ? e.target.value : 'sequential';
                    try {
                      const saved = await dailyPracticeApi.admin.updateTopic(topic.id, {
                        name: topic.name,
                        description: topic.description || '',
                        icon: topic.icon || 'book',
                        color: topic.color || 'red',
                        sortOrder: topic.sortOrder || 0,
                        active: topic.active !== false,
                        unlockMode: nextMode,
                        requireSubscription: Boolean(topic.requireSubscription),
                      });
                      setTopics((prev) => prev.map((item) => (item.id === topic.id ? saved : item)));
                      toast.success(
                        nextMode === 'locked'
                          ? tr('Đã khóa chủ đề (Admin khóa)')
                          : nextMode === 'open'
                            ? tr('Đã mở sẵn chủ đề (không chờ chủ đề trước)')
                            : tr('Đã chuyển chủ đề sang Theo trình tự'),
                      );
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-black transition cursor-pointer !shadow-none ${
                    topic.unlockMode === 'locked'
                      ? 'border-rose-300 bg-rose-50 text-rose-800'
                      : topic.unlockMode === 'open'
                        ? '!border-red-600 !bg-red-600 !text-white'
                        : 'border-sky-300 bg-sky-50 text-sky-800'
                  }`}
                >
                  <option value="sequential">{tr('Theo trình tự')}</option>
                  <option value="open">{tr('Mở sẵn')}</option>
                  <option value="locked">{tr('Khóa chủ đề')}</option>
                </CmsSelect>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const nextLock = !topic.requireSubscription;
                      const saved = await dailyPracticeApi.admin.updateTopic(topic.id, {
                        name: topic.name,
                        description: topic.description || '',
                        icon: topic.icon || 'book',
                        color: topic.color || 'red',
                        sortOrder: topic.sortOrder || 0,
                        active: topic.active !== false,
                        unlockMode: topic.unlockMode || 'sequential',
                        requireSubscription: nextLock,
                      });
                      setTopics((prev) => prev.map((item) => (item.id === topic.id ? saved : item)));
                      toast.success(nextLock ? 'Đã khóa chủ đề - bắt buộc mua gói mới mở' : 'Đã mở thử Bài 1 cho chủ đề này');
                    } catch (err) {
                      toast.error(err.message);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-black transition cursor-pointer !shadow-none ${
                    topic.requireSubscription
                      ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                  title="Bật để khóa toàn bộ môn đối với tài khoản miễn phí/hết hạn (bắt buộc mua gói)"
                >
                  {topic.requireSubscription ? <Lock size={13} /> : <Unlock size={13} />}
                  {topic.requireSubscription ? 'Đang khóa · Bắt buộc mua gói' : 'Mở thử Bài 1'}
                </button>
                {topic.counts.draft > 0 && (
                  <button type="button" onClick={publishDrafts} className="cms-btn cms-btn-outline !py-1.5 text-xs"><Send size={14} /> Xuất bản {topic.counts.draft} nháp</button>
                )}
              </div>
              <UnitsManager
                topic={topic}
                units={units}
                unassigned={unitData.topicId === topicId ? unitData.unassigned : 0}
                filterUnitId={filters.unitId}
                questionsVersion={questionsVersion}
                onFilterUnit={(unitId) => setFilters((f) => ({ ...f, unitId }))}
                onOpenUnassigned={() => setQuestionBankOpen(true)}
                onChanged={refreshAll}
                onComposeQuestion={(unitId, difficulty, nodeKey = '') => {
                  setFilters((f) => ({ ...f, unitId: unitId || f.unitId }));
                  setQuestionModal({
                    defaultUnitId: unitId || '',
                    defaultDifficulty: difficulty || '',
                    lockUnit: Boolean(unitId),
                    defaultNodeKey: nodeKey || '',
                    lockNodeKey: Boolean(nodeKey),
                  });
                }}
                onAiDraft={(unitId, difficulty, nodeKey = '') => {
                  setFilters((f) => ({ ...f, unitId: unitId || f.unitId }));
                  setAiOpen({
                    topicId: topic.id,
                    lockTopic: true,
                    defaultUnitId: unitId || '',
                    defaultDifficulty: difficulty || '',
                    lockUnit: Boolean(unitId),
                    defaultNodeKey: nodeKey || '',
                    lockNodeKey: Boolean(nodeKey),
                  });
                }}
                onEditQuestion={(q) => setQuestionModal(q)}
                onToggleStatus={toggleStatus}
                onDeleteQuestion={removeQuestion}
              />

              {/* Kho câu hỏi toàn chủ đề - thu gọn mặc định để ưu tiên danh sách bài học */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => setQuestionBankOpen((v) => !v)}
                    aria-expanded={showQuestionBank}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-black text-slate-700 hover:text-slate-900 !shadow-none"
                  >
                    {showQuestionBank ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                    <span>{tr(`Kho câu hỏi toàn chủ đề (${questions.length} câu) - Bấm để lọc, duyệt nháp hoặc sửa hàng loạt`)}</span>
                  </button>
                  {hasActiveQuestionFilter && showQuestionBank && (
                    <button
                      type="button"
                      onClick={() => setFilters({ difficulty: '', type: '', status: '', unitId: '', forTestOut: '' })}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100 !shadow-none"
                    >
                      Xóa bộ lọc
                    </button>
                  )}
                </div>

                {showQuestionBank && (
                  <div className="space-y-3 border-t border-slate-200 bg-white p-3.5 rounded-b-2xl">
                    <div className="flex flex-wrap gap-2">
                      <CmsSelect wrapperClassName="w-auto" className={`${INPUT} !w-auto`} value={filters.unitId} onChange={(e) => setFilters((f) => ({ ...f, unitId: e.target.value }))} aria-label="Lọc bài">
                        <option value="">Tất cả bài</option>
                        {units.map((unit, index) => <option key={unit.id} value={unit.id}>Bài {index + 1}: {unit.title}</option>)}
                      </CmsSelect>
                      <CmsSelect wrapperClassName="w-auto" className={`${INPUT} !w-auto`} value={filters.difficulty} onChange={(e) => setFilters((f) => ({ ...f, difficulty: e.target.value }))} aria-label="Lọc độ khó">
                        <option value="">Mọi độ khó</option>
                        {DIFFICULTIES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                      </CmsSelect>
                      <CmsSelect wrapperClassName="w-auto" className={`${INPUT} !w-auto`} value={filters.type} onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))} aria-label="Lọc dạng câu">
                        <option value="">Mọi dạng câu</option>
                        {TYPE_IDS.map((t) => <option key={t} value={t}>{QUESTION_TYPES[t].label}</option>)}
                      </CmsSelect>
                      <CmsSelect wrapperClassName="w-auto" className={`${INPUT} !w-auto`} value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} aria-label="Lọc trạng thái">
                        <option value="">Mọi trạng thái</option>
                        <option value="published">Đã xuất bản</option>
                        <option value="draft">Nháp</option>
                      </CmsSelect>
                    </div>

                    {loadingQuestions ? (
                      <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Đang tải câu hỏi…</p>
                    ) : !questions.length ? (
                      <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">Chưa có câu hỏi phù hợp bộ lọc.</p>
                    ) : (
                      <ul className="space-y-2">
                        {questions.map((q) => {
                          const level = difficultyMeta(q.difficulty);
                          return (
                            <li key={q.id} className={`rounded-xl border p-3 ${q.status === 'draft' ? 'border-amber-200 bg-amber-50/40' : 'border-slate-100'}`}>
                              <div className="flex items-start gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="mb-1 flex flex-wrap gap-1.5 text-[10px] font-black">
                                    <span className="rounded-full bg-red-600 px-2 py-0.5 text-white">{QUESTION_TYPES[q.type]?.label}</span>
                                    <span className="rounded-full px-2 py-0.5" style={{ background: level.soft, color: level.color }}>{level.label}</span>
                                    {q.unitId
                                      ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{unitTitle.get(q.unitId) || 'Bài'}</span>
                                      : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">Chưa xếp bài</span>}
                                    {q.nodeKey ? (
                                      <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">
                                        Hoạt động: {(units.find((u) => u.id === q.unitId)?.pathNodes || []).find((n) => n.key === q.nodeKey)?.label || q.nodeKey}
                                      </span>
                                    ) : null}
                                    {q.forTestOut ? (
                                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Câu hỏi cũ (cần chọn hạt để dùng)</span>
                                    ) : null}
                                    {q.status === 'draft'
                                      ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-700">Nháp{q.source === 'ai' ? ' · AI' : ''}</span>
                                      : <span className="flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-700"><CheckCircle2 size={10} /> Đã xuất bản</span>}
                                    {!String(q.explanation || '').trim() ? (
                                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-red-700">Thiếu giải thích</span>
                                    ) : null}
                                  </div>
                                  <p className="text-sm font-bold text-slate-800">{q.prompt}</p>
                                  <p className="mt-0.5 truncate text-xs text-slate-500">{answerSummary(q)}</p>
                                </div>
                                <button type="button" onClick={() => toggleStatus(q)} title={q.status === 'published' ? 'Chuyển về nháp' : 'Xuất bản'} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 !shadow-none">
                                  {q.status === 'published' ? <EyeOff size={15} /> : <Eye size={15} />}
                                </button>
                                <button type="button" onClick={() => setQuestionModal(q)} aria-label="Sửa" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 !shadow-none"><Pencil size={15} /></button>
                                <button type="button" onClick={() => removeQuestion(q)} aria-label="Xóa" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 !shadow-none"><Trash2 size={15} /></button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
        </>
      )}

      {classWorkbookOpen && selectedCourse ? (
        <ClassWorkbookDialog
          course={selectedCourse}
          onClose={() => setClassWorkbookOpen(false)}
          onExport={exportClassWorkbook}
          onImport={importClassWorkbook}
        />
      ) : null}
      {topicModal && (
        <TopicModal
          topic={topicModal.id ? topicModal : null}
          courseName={!topicModal.id ? selectedCourse?.name || '' : ''}
          onClose={() => setTopicModal(null)}
          onSaved={handleTopicSaved}
        />
      )}
      {questionModal && topic && (
        <QuestionModal
          topicId={topic.id}
          question={questionModal.id ? questionModal : null}
          defaultDifficulty={questionModal.defaultDifficulty || filters.difficulty}
          units={units}
          defaultUnitId={questionModal.defaultUnitId ?? defaultUnitId}
          lockUnit={Boolean(questionModal.lockUnit)}
          defaultNodeKey={questionModal.defaultNodeKey || ''}
          lockNodeKey={Boolean(questionModal.lockNodeKey)}
          onClose={() => setQuestionModal(null)}
          onSaved={() => { setQuestionModal(null); refreshAll(); }}
        />
      )}
      {aiOpen && (
        <AiModal
          topics={topics}
          initialTopicId={aiOpen.topicId || ''}
          lockTopic={Boolean(aiOpen.lockTopic)}
          defaultDifficulty={aiOpen.defaultDifficulty || filters.difficulty}
          units={units}
          defaultUnitId={aiOpen.defaultUnitId ?? (aiOpen.topicId ? defaultUnitId : '')}
          lockUnit={Boolean(aiOpen.lockUnit)}
          defaultNodeKey={aiOpen.defaultNodeKey || ''}
          lockNodeKey={Boolean(aiOpen.lockNodeKey)}
          onClose={() => setAiOpen(null)}
          onDone={async (result) => {
            const targetTopic = result?.topic;
            if (targetTopic?.id && selectedCourse) {
              const currentIds = linkedCourseTopicIds(selectedCourse);
              if (!currentIds.includes(String(targetTopic.id))) {
                try {
                  await giaSuTinHoc24hClassApi.update(selectedCourse._id, {
                    dailyPracticeTopicIds: [...currentIds, String(targetTopic.id)],
                  });
                } catch (err) {
                  setAiOpen(null);
                  await Promise.all([loadTopics(), loadCourses()]);
                  throw new Error(`${tr('AI đã tạo chủ đề và câu hỏi nháp nhưng không gắn được vào lớp:')} ${giaSuTinHoc24hClassErrorMessage(err)}`);
                }
              }
            }
            setAiOpen(null);
            if (targetTopic?.id) setTopicId(String(targetTopic.id));
            setFilters((f) => ({ ...f, status: 'draft' }));
            await Promise.all([loadTopics(), loadCourses()]);
            refreshAll();
          }}
        />
      )}
      {curriculumImportOpen && selectedCourse ? (
        <DailyPracticeCurriculumImportModal
          course={selectedCourse}
          existingTopics={visibleTopics}
          onClose={() => setCurriculumImportOpen(false)}
          onImported={async (topicIds) => {
            setTopicId(topicIds[0] || '');
            await Promise.all([loadTopics(), loadCourses()]);
            refreshAll();
          }}
        />
      ) : null}
    </div>
  );
}
