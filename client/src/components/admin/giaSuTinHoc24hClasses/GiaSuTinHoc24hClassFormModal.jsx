import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Check,
  ChevronDown,
  Eye,
  GraduationCap,
  ImagePlus,
  Loader2,
  SlidersHorizontal,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import CmsSelect from '../../ui/CmsSelect';
import { resolveMediaUrl } from '../../../services/api';
import giaSuTinHoc24hClassApi, { giaSuTinHoc24hClassErrorMessage } from '../../../services/giaSuTinHoc24hClassApi';
import { resolveCourseLevel } from '../../../utils/courseCatalogFilter';
import { useLanguage } from '../../../context/LanguageContext';
import {
  ACCENT_OPTIONS,
  ADMIN_LEVEL_OPTIONS,
  LEVEL_META,
  TIER_META,
} from './giaSuTinHoc24hClassConstants';

const INPUT_CLASS =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-200';
const LABEL_CLASS = 'mb-1 block text-xs font-bold text-slate-600';

const DEFAULT_FORM = {
  name: '',
  code: '',
  tier: 'cap-2',
  grade: '',
  track: '',
  level: '',
  curriculumSource: 'KNTT_GDPT2018',
  badge: '',
  shortDescription: '',
  thumbnail: '',
  description: '',
  accentColor: 'emerald',
  price: 0,
  originalPrice: 0,
  durationMonths: 12,
  includesMeet: true,
  allowTrial: true,
  allowRegistration: true,
  visibilityMode: 'hidden',
  freePreviewTopics: 1,
  dailyXpAllowance: 100,
  sortOrder: 0,
  isActive: true,
  appleProductId: '',
  googleProductId: '',
  dailyPracticeTopicIds: [],
  certPrepCourseIds: [],
};

const FORM_STEPS = [
  { id: 1, label: 'Thông tin khóa', hint: 'Tên, đối tượng, ảnh' },
  { id: 2, label: 'Học phí & hiển thị', hint: 'Giá, thời hạn, ai thấy khóa' },
  { id: 3, label: 'Nội dung học', hint: 'Chủ đề luyện tập, phòng thi' },
];

function formatVnd(value) {
  const amount = Math.max(0, Math.round(Number(value) || 0));
  return amount > 0 ? `${amount.toLocaleString('vi-VN')}đ` : '';
}

function normalizeIdArray(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map((x) => (x && typeof x === 'object' ? String(x._id || x.id) : String(x))).filter(Boolean);
}

export default function GiaSuTinHoc24hClassFormModal({
  open,
  initialData,
  meta,
  saving,
  onClose,
  onSubmit,
}) {
  const { tr } = useLanguage();
  const [form, setForm] = useState(DEFAULT_FORM);
  const [step, setStep] = useState(1);
  const [topicFilter, setTopicFilter] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const [thumbnailError, setThumbnailError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialData) {
      setForm({
        name: initialData.name || '',
        code: initialData.code || '',
        tier: initialData.tier || 'cap-2',
        grade: initialData.grade != null ? String(initialData.grade) : '',
        track: initialData.track || '',
        level: initialData.level || '',
        curriculumSource: initialData.curriculumSource || 'KNTT_GDPT2018',
        badge: initialData.badge || '',
        shortDescription: initialData.shortDescription || '',
        thumbnail: initialData.thumbnail || '',
        description: initialData.description || '',
        accentColor: initialData.accentColor || 'emerald',
        price: initialData.price ?? 0,
        originalPrice: initialData.originalPrice ?? 0,
        durationMonths: initialData.durationMonths ?? 12,
        includesMeet: initialData.includesMeet !== false,
        allowTrial: initialData.allowTrial !== false,
        allowRegistration: initialData.allowRegistration !== false,
        visibilityMode: initialData.visibilityMode || 'hidden',
        freePreviewTopics: initialData.freePreviewTopics ?? 1,
        dailyXpAllowance: initialData.dailyXpAllowance ?? 100,
        sortOrder: initialData.sortOrder ?? 0,
        isActive: initialData.isActive !== false,
        appleProductId: initialData.appleProductId || '',
        googleProductId: initialData.googleProductId || '',
        dailyPracticeTopicIds: normalizeIdArray(initialData.dailyPracticeTopicIds),
        certPrepCourseIds: normalizeIdArray(initialData.certPrepCourseIds),
      });
    } else {
      setForm(DEFAULT_FORM);
    }
    setStep(1);
    setTopicFilter('');
    setShowAdvanced(false);
    setUploadingThumbnail(false);
    setThumbnailError('');
  }, [open, initialData]);

  const showGrade = ['cap-1', 'cap-2', 'cap-3'].includes(form.tier);
  const gradeChoices = useMemo(() => {
    if (form.tier === 'cap-1') return [1, 2, 3, 4, 5];
    if (form.tier === 'cap-2') return [6, 7, 8, 9];
    if (form.tier === 'cap-3') return [10, 11, 12];
    return [];
  }, [form.tier]);

  const filteredTopics = useMemo(() => {
    const list = meta?.dailyPracticeTopics || [];
    const q = topicFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((t) => String(t.name || '').toLowerCase().includes(q));
  }, [meta, topicFilter]);

  const resolvedPreviewLevel = useMemo(() => resolveCourseLevel(form), [form]);

  if (!open) return null;

  const toggleId = (field, id) => {
    setForm((prev) => {
      const current = prev[field] || [];
      const exists = current.includes(id);
      return {
        ...prev,
        [field]: exists ? current.filter((x) => x !== id) : [...current, id],
      };
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (uploadingThumbnail) return;
    if (!form.name.trim()) {
      setStep(1);
      return;
    }
    onSubmit({
      name: form.name.trim(),
      code: form.code.trim(),
      tier: form.tier,
      grade: showGrade && form.grade ? Number(form.grade) : null,
      track: form.track || '',
      level: form.level || '',
      curriculumSource: form.curriculumSource,
      badge: form.badge.trim(),
      shortDescription: form.shortDescription.trim(),
      thumbnail: form.thumbnail.trim(),
      description: form.description.trim(),
      accentColor: form.accentColor,
      price: Math.max(0, Math.round(Number(form.price) || 0)),
      originalPrice: Math.max(0, Math.round(Number(form.originalPrice) || 0)),
      durationMonths: Math.max(1, Math.min(60, Math.round(Number(form.durationMonths) || 12))),
      includesMeet: Boolean(form.includesMeet),
      allowTrial: Boolean(form.allowTrial),
      allowRegistration: Boolean(form.allowRegistration),
      visibilityMode: form.visibilityMode,
      freePreviewTopics: Number(form.freePreviewTopics) || 0,
      dailyXpAllowance: Math.max(0, Math.round(Number(form.dailyXpAllowance) || 0)),
      sortOrder: Number(form.sortOrder) || 0,
      isActive: Boolean(form.isActive),
      appleProductId: form.appleProductId.trim(),
      googleProductId: form.googleProductId.trim(),
      dailyPracticeTopicIds: form.dailyPracticeTopicIds,
      certPrepCourseIds: form.certPrepCourseIds,
    });
  };

  const handleThumbnailUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingThumbnail(true);
    setThumbnailError('');
    try {
      const res = await giaSuTinHoc24hClassApi.uploadCatalogImage(file);
      const url = res?.data?.url;
      if (!url) throw new Error('Không nhận được đường dẫn ảnh');
      setForm((prev) => ({ ...prev, thumbnail: url }));
    } catch (err) {
      setThumbnailError(tr(giaSuTinHoc24hClassErrorMessage(err, 'Tải ảnh khóa học thất bại')));
    } finally {
      setUploadingThumbnail(false);
    }
  };

  const tiers = meta?.tiers || [];
  const visibilityModes = meta?.visibilityModes || [];
  const curriculumSources = meta?.curriculumSources || [];
  const tracks = meta?.tracks || [];
  const certCourses = meta?.certPrepCourses || [];
  const resolvedTierLabel = TIER_META[form.tier]?.shortLabel || form.tier;
  const resolvedLevelInfo = LEVEL_META[resolvedPreviewLevel] || LEVEL_META.intermediate;

  const modal = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-2.5 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={tr(initialData ? 'Cấu hình khóa học GiaSuTinHoc24h' : 'Tạo khóa học GiaSuTinHoc24h mới')}
    >
      <div className="flex h-[min(680px,88dvh)] w-full max-w-[94vw] md:max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <GraduationCap size={18} />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-slate-900">
                {tr(initialData ? 'Cấu hình khóa học GiaSuTinHoc24h' : 'Tạo khóa học GiaSuTinHoc24h mới')}
              </h3>
              <p className="text-xs text-slate-500">
                {tr('Thiết lập các thông số khớp trực tiếp với bộ lọc của học viên.')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label={tr('Đóng hộp thoại')}
          >
            <X size={18} />
          </button>
        </div>

        {/* Thanh 3 bước: bấm vào bước nào cũng được, dữ liệu đã nhập được giữ nguyên */}
        <div className="grid grid-cols-3 gap-2 border-b border-slate-100 px-5 py-3 sm:px-6" role="tablist" aria-label={tr('Các bước cấu hình khóa học')}>
          {FORM_STEPS.map((item) => {
            const active = step === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStep(item.id)}
                className={`flex min-w-0 items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                  active ? 'border-red-600 bg-red-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
                  active ? 'bg-white text-red-600' : 'bg-slate-100 text-slate-600'
                }`}
                >
                  {item.id}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-extrabold leading-tight">{tr(item.label)}</span>
                  <span className={`hidden truncate text-[11px] sm:block ${active ? 'text-white' : 'text-slate-500'}`}>{tr(item.hint)}</span>
                </span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {/* PHẦN 1: Định danh & Khớp bộ lọc học viên */}
          <div className={step === 1 ? 'space-y-4 rounded-2xl border border-slate-200 bg-slate-50/40 p-4' : 'hidden'}>
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              {tr('1. Thông tin & Khớp bộ lọc học viên')}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className={showGrade ? 'sm:col-span-9' : 'sm:col-span-12'}>
                <label className={LABEL_CLASS} htmlFor="dew-class-name">
                  {tr('Tên khóa học')} <span className="text-rose-500">*</span>
                </label>
                <input
                  id="dew-class-name"
                  required
                  className={INPUT_CLASS}
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={tr('VD: Tin học Lớp 6 – Kết nối tri thức')}
                />
              </div>

              {showGrade ? (
                <div className="sm:col-span-3">
                  <span className={LABEL_CLASS}>{tr('Khối lớp')}</span>
                  <CmsSelect
                    value={form.grade}
                    aria-label={tr('Khối lớp')}
                    className="!py-2 bg-white"
                    onChange={(e) => setForm((p) => ({ ...p, grade: e.target.value }))}
                  >
                    <option value="">{tr('Chung')}</option>
                    {gradeChoices.map((g) => (
                      <option key={g} value={String(g)}>
                        {tr('Lớp')} {g}
                      </option>
                    ))}
                  </CmsSelect>
                </div>
              ) : null}
            </div>

            {/* Đối tượng pill selector */}
            <div>
              <span className={LABEL_CLASS}>{tr('Đối tượng (khớp tab Danh mục học viên) *')}</span>
              <div className="flex flex-wrap gap-1.5">
                {tiers.map((t) => {
                  const active = form.tier === t.id;
                  const shortName = TIER_META[t.id]?.shortLabel || t.shortLabel || t.label;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, tier: t.id, grade: '' }))}
                      className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                        active
                          ? 'border-slate-200 bg-red-50 border border-red-200 text-red-700 shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-200'
                      }`}
                    >
                      {tr(shortName)}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Trình độ pill selector */}
            <div className="space-y-2">
              <span className={LABEL_CLASS}>{tr('Trình độ (khớp bộ lọc Trình độ học viên)')}</span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {ADMIN_LEVEL_OPTIONS.map((opt) => {
                  const active = form.level === opt.id;
                  return (
                    <button
                      key={opt.id || 'auto'}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, level: opt.id }))}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        active
                          ? 'border-slate-200 bg-slate-100 text-slate-700 ring-1 ring-slate-200'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {opt.id && LEVEL_META[opt.id] ? (
                        <span className={`h-2 w-2 rounded-full ${LEVEL_META[opt.id].dotClass}`} />
                      ) : null}
                      <span>{tr(opt.label)}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs text-slate-600">
                <span>{tr('Trang Học viên sẽ xếp khóa này vào:')}</span>
                <span className="font-extrabold text-slate-700">{tr(resolvedTierLabel)}</span>
                <span className="text-slate-300">·</span>
                <span className="inline-flex items-center gap-1 font-extrabold text-slate-800">
                  <span className={`h-2 w-2 rounded-full ${resolvedLevelInfo.dotClass}`} />
                  {tr(resolvedLevelInfo.label)}
                </span>
                {!form.level ? (
                  <span className="text-[11px] text-slate-400">{tr('(tự nhận theo tên/đối tượng)')}</span>
                ) : null}
              </div>
            </div>

            <div>
              <label className={LABEL_CLASS} htmlFor="dew-class-short">
                {tr('Mô tả ngắn hiển thị trên thẻ khóa học')}
              </label>
              <input
                id="dew-class-short"
                className={INPUT_CLASS}
                value={form.shortDescription}
                onChange={(e) => setForm((p) => ({ ...p, shortDescription: e.target.value }))}
                placeholder={tr('VD: Mạng Internet, sơ đồ tư duy, Word & thuật toán cơ bản...')}
              />
            </div>

            <div>
              <span className={LABEL_CLASS}>{tr('Ảnh khóa học hiển thị với học viên')}</span>
              <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
                <div className="flex h-20 w-28 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-slate-700">
                  {form.thumbnail ? (
                    <img
                      src={resolveMediaUrl(form.thumbnail)}
                      alt={tr('Ảnh xem trước khóa học')}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImagePlus size={24} aria-hidden="true" />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100">
                    {uploadingThumbnail ? (
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Upload size={14} aria-hidden="true" />
                    )}
                    {uploadingThumbnail ? tr('Đang tải ảnh...') : tr('Tải ảnh từ máy')}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleThumbnailUpload}
                      disabled={uploadingThumbnail}
                      className="sr-only"
                    />
                  </label>
                  {form.thumbnail ? (
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, thumbnail: '' }))}
                      className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600 transition hover:bg-rose-50"
                    >
                      {tr('Gỡ ảnh')}
                    </button>
                  ) : null}
                  <p className="w-full text-[11px] text-slate-500">{tr('PNG, JPG, WEBP hoặc GIF · tối đa 5MB')}</p>
                  {thumbnailError ? <p className="w-full text-xs font-semibold text-rose-600">{thumbnailError}</p> : null}
                </div>
              </div>
            </div>
          </div>

          {/* PHẦN 2: Học phí, Thời hạn & Hiển thị */}
          <div className={step === 2 ? 'space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-100/30 p-4' : 'hidden'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700">
                <Eye size={14} />
                <span>{tr('2. Học phí, Thời hạn & Hiển thị')}</span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-slate-700 focus:ring-slate-900/15"
                />
                {tr('Khóa đang hoạt động')}
              </label>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {visibilityModes.map((mode) => {
                const picked = form.visibilityMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, visibilityMode: mode.id }))}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      picked
                        ? 'border-slate-200 bg-white ring-2 ring-slate-200'
                        : 'border-slate-200 bg-white/80 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900">{tr(mode.label)}</span>
                      {picked ? <Check size={14} className="text-slate-700" /> : null}
                    </div>
                  </button>
                );
              })}
            </div>

            {form.visibilityMode === 'hidden' ? (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                {tr('Khóa đang ở chế độ Ẩn: học viên chưa nhìn thấy. Chọn chế độ khác ở trên khi muốn mở khóa.')}
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className={LABEL_CLASS} htmlFor="dew-class-price">
                  {tr('Học phí (VNĐ)')}
                </label>
                <input
                  id="dew-class-price"
                  type="number"
                  min={0}
                  step={1000}
                  className={INPUT_CLASS}
                  value={form.price}
                  onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                  placeholder={tr('VD: 1699000')}
                />
                <p className="mt-1 text-[11px] font-semibold text-slate-500">{formatVnd(form.price) || tr('Chưa đặt giá')}</p>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="dew-class-original-price">
                  {tr('Giá gốc gạch ngang')}
                </label>
                <input
                  id="dew-class-original-price"
                  type="number"
                  min={0}
                  step={1000}
                  className={INPUT_CLASS}
                  value={form.originalPrice}
                  onChange={(e) => setForm((p) => ({ ...p, originalPrice: e.target.value }))}
                  placeholder={tr('VD: 2499000')}
                />
                <p className="mt-1 text-[11px] font-semibold text-slate-500">{formatVnd(form.originalPrice) || tr('Bỏ trống nếu không giảm giá')}</p>
              </div>
              <div>
                <label className={LABEL_CLASS} htmlFor="dew-class-duration">
                  {tr('Thời hạn gói (tháng)')}
                </label>
                <input
                  id="dew-class-duration"
                  type="number"
                  min={1}
                  max={60}
                  className={INPUT_CLASS}
                  value={form.durationMonths}
                  onChange={(e) => setForm((p) => ({ ...p, durationMonths: e.target.value }))}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-0.5">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.includesMeet}
                  onChange={(e) => setForm((p) => ({ ...p, includesMeet: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-slate-700 focus:ring-slate-900/15"
                />
                {tr('Có kèm học Meet với giáo viên')}
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.allowTrial}
                  onChange={(e) => setForm((p) => ({ ...p, allowTrial: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-slate-700 focus:ring-slate-900/15"
                />
                {tr('Cho phép Học thử')}
              </label>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.allowRegistration}
                  onChange={(e) => setForm((p) => ({ ...p, allowRegistration: e.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300 text-slate-700 focus:ring-slate-900/15"
                />
                {tr('Bật nút Đăng ký')}
              </label>
            </div>
          </div>

          {/* PHẦN 3: Gắn nội dung bài học */}
          <div className={step === 3 ? 'space-y-3 rounded-2xl border border-slate-200 p-4' : 'hidden'}>
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              {tr('3. Nội dung bài học & Phòng thi gắn vào khóa')}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <BookOpen size={14} className="text-slate-700" />
                    {tr('Chủ đề Luyện tập')} ({form.dailyPracticeTopicIds.length})
                  </span>
                </div>
                <input
                  type="text"
                  value={topicFilter}
                  onChange={(e) => setTopicFilter(e.target.value)}
                  placeholder={tr('Lọc chủ đề...')}
                  className="mb-2 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs outline-none focus:border-slate-900"
                />
                <div className="max-h-36 space-y-1 overflow-y-auto pr-1">
                  {filteredTopics.length === 0 ? (
                    <p className="py-2 text-center text-xs text-slate-400">{tr('Không có chủ đề phù hợp.')}</p>
                  ) : (
                    filteredTopics.map((t) => {
                      const id = String(t._id || t.id);
                      const checked = form.dailyPracticeTopicIds.includes(id);
                      return (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleId('dailyPracticeTopicIds', id)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-slate-700"
                          />
                          <span className="truncate font-semibold text-slate-700">{t.name}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                    <Trophy size={14} className="text-amber-600" />
                    {tr('Phòng thi MOS / IC3')} ({form.certPrepCourseIds.length})
                  </span>
                </div>
                <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                  {certCourses.length === 0 ? (
                    <p className="py-2 text-center text-xs text-slate-400">{tr('Chưa có khóa phòng thi.')}</p>
                  ) : (
                    certCourses.map((c) => {
                      const id = String(c._id || c.id);
                      const checked = form.certPrepCourseIds.includes(id);
                      return (
                        <label
                          key={id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleId('certPrepCourseIds', id)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-slate-700"
                          />
                          <span className="truncate font-semibold text-slate-700">{c.name}</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Cài đặt nâng cao (thu gọn mặc định) */}
          <div className={step === 3 ? 'shrink-0 overflow-hidden rounded-2xl border border-slate-200 bg-white' : 'hidden'}>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50"
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={14} className="text-slate-500" />
                <span className="text-xs font-extrabold text-slate-700">
                  {tr('Cài đặt nâng cao')}
                </span>
                <span className="text-[11px] text-slate-400">
                  {tr('(Mã khóa, SKU App Store / Google Play, giáo trình, XP/ngày...)')}
                </span>
              </div>
              <ChevronDown
                size={15}
                className={`text-slate-400 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
              />
            </button>

            {showAdvanced ? (
              <div className="grid grid-cols-1 gap-3.5 border-t border-slate-100 bg-slate-50/40 p-4 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className={LABEL_CLASS} htmlFor="dew-class-code">
                    {tr('Mã khóa học')}
                  </label>
                  <input
                    id="dew-class-code"
                    className={INPUT_CLASS}
                    value={form.code}
                    onChange={(e) => setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                    placeholder={tr('VD: KNTT-L6')}
                  />
                </div>

                <div className="sm:col-span-4">
                  <span className={LABEL_CLASS}>{tr('Định hướng / Môn')}</span>
                  <CmsSelect
                    value={form.track}
                    aria-label={tr('Định hướng')}
                    className="!py-2 bg-white"
                    onChange={(e) => setForm((p) => ({ ...p, track: e.target.value }))}
                  >
                    {tracks.map((track) => (
                      <option key={track.id || 'none'} value={track.id}>
                        {tr(track.label)}
                      </option>
                    ))}
                  </CmsSelect>
                </div>

                <div className="sm:col-span-4">
                  <span className={LABEL_CLASS}>{tr('Nguồn giáo trình')}</span>
                  <CmsSelect
                    value={form.curriculumSource}
                    aria-label={tr('Nguồn giáo trình')}
                    className="!py-2 bg-white"
                    onChange={(e) => setForm((p) => ({ ...p, curriculumSource: e.target.value }))}
                  >
                    {curriculumSources.map((src) => (
                      <option key={src.id} value={src.id}>
                        {tr(src.label)}
                      </option>
                    ))}
                  </CmsSelect>
                </div>

                <div className="sm:col-span-4">
                  <label className={LABEL_CLASS} htmlFor="dew-class-badge">
                    {tr('Nhãn nổi bật')}
                  </label>
                  <input
                    id="dew-class-badge"
                    className={INPUT_CLASS}
                    value={form.badge}
                    onChange={(e) => setForm((p) => ({ ...p, badge: e.target.value }))}
                    placeholder={tr('VD: SGK KNTT')}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className={LABEL_CLASS} htmlFor="dew-class-order">
                    {tr('Thứ tự sắp xếp')}
                  </label>
                  <input
                    id="dew-class-order"
                    type="number"
                    className={INPUT_CLASS}
                    value={form.sortOrder}
                    onChange={(e) => setForm((p) => ({ ...p, sortOrder: e.target.value }))}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className={LABEL_CLASS} htmlFor="dew-class-preview-count">
                    {tr('Số chặng học thử miễn phí')}
                  </label>
                  <input
                    id="dew-class-preview-count"
                    type="number"
                    min={0}
                    max={50}
                    className={INPUT_CLASS}
                    value={form.freePreviewTopics}
                    onChange={(e) => setForm((p) => ({ ...p, freePreviewTopics: e.target.value }))}
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className={LABEL_CLASS} htmlFor="dew-class-daily-xp">
                    {tr('XP mặc định mỗi ngày (hỏi AI / làm bài)')}
                  </label>
                  <input
                    id="dew-class-daily-xp"
                    type="number"
                    min={0}
                    max={100000}
                    step={10}
                    className={INPUT_CLASS}
                    value={form.dailyXpAllowance}
                    onChange={(e) => setForm((p) => ({ ...p, dailyXpAllowance: e.target.value }))}
                    placeholder="100"
                  />
                </div>

                <div className="sm:col-span-6">
                  <span className={LABEL_CLASS}>{tr('Màu nhấn thẻ khóa học')}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {ACCENT_OPTIONS.map((opt) => {
                      const active = form.accentColor === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, accentColor: opt.id }))}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? 'border-slate-800 bg-red-50 border border-red-200 text-red-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span className={`h-2 w-2 rounded-full ${opt.dotClass}`} />
                          {tr(opt.label)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sm:col-span-6">
                  <label className={LABEL_CLASS} htmlFor="dew-class-apple-sku">
                    Apple Product ID (App Store IAP)
                  </label>
                  <input
                    id="dew-class-apple-sku"
                    className={INPUT_CLASS}
                    value={form.appleProductId}
                    onChange={(e) => setForm((p) => ({ ...p, appleProductId: e.target.value }))}
                    placeholder={tr('VD: com.giasutinhoc24h.app.course.tin-hoc-lop-6')}
                  />
                </div>

                <div className="sm:col-span-6">
                  <label className={LABEL_CLASS} htmlFor="dew-class-google-sku">
                    Google Product ID (Google Play Billing)
                  </label>
                  <input
                    id="dew-class-google-sku"
                    className={INPUT_CLASS}
                    value={form.googleProductId}
                    onChange={(e) => setForm((p) => ({ ...p, googleProductId: e.target.value }))}
                    placeholder={tr('VD: com.giasutinhoc24h.app.course.tin-hoc-lop-6')}
                  />
                </div>

                <p className="sm:col-span-12 text-[11px] text-slate-500">
                  {tr('Để trống hệ thống tự dùng SKU mặc định dạng')} <code className="font-mono">com.giasutinhoc24h.app.course.&lt;slug&gt;</code>.
                </p>

                <div className="sm:col-span-12">
                  <label className={LABEL_CLASS} htmlFor="dew-class-desc">
                    {tr('Ghi chú / Đề cương tóm tắt')}
                  </label>
                  <textarea
                    id="dew-class-desc"
                    rows={2}
                    className={INPUT_CLASS}
                    value={form.description}
                    onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder={tr('Mô tả chi tiết mục tiêu cần đạt...')}
                  />
                </div>
              </div>
            ) : null}
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            {tr('Hủy')}
          </button>
          {!form.name.trim() ? (
            <span className="order-first w-full text-xs font-semibold text-amber-700 sm:order-none sm:mr-auto sm:w-auto">{tr('Nhập tên khóa học để tiếp tục')}</span>
          ) : null}
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              {tr('Quay lại')}
            </button>
          ) : null}
          {step < 3 ? (
            <button
              type="button"
              disabled={!form.name.trim()}
              onClick={() => setStep(step + 1)}
              className={`rounded-xl px-5 py-2 text-sm font-bold transition disabled:opacity-50 ${
                initialData ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50' : 'bg-red-600 text-white shadow-sm hover:bg-red-700'
              }`}
            >
              {tr('Tiếp tục')}
            </button>
          ) : null}
          {initialData || step === 3 ? (
          <button
            type="button"
            disabled={saving || uploadingThumbnail || !form.name.trim()}
            onClick={handleSubmit}
            className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2 text-sm font-bold text-white shadow-sm transition hover:bg-red-600 disabled:opacity-50"
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : null}
            <span>{tr(initialData ? 'Lưu thay đổi' : 'Tạo khóa học')}</span>
          </button>
          ) : null}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
