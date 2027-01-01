import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  Gift,
  GraduationCap,
  Landmark,
  Laptop,
  Layers,
  LayoutGrid,
  Loader2,
  MessageSquareText,
  Palette,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Video,
} from 'lucide-react';
import CmsSelect from '../../ui/CmsSelect';
import giaSuTinHoc24hClassApi, { giaSuTinHoc24hClassErrorMessage } from '../../../services/giaSuTinHoc24hClassApi';
import { useToast } from '../../../utils/useToast';
import { cmsConfirmAction } from '../../../utils/cmsDialog';
import { CATALOG_LEVEL_FILTERS, resolveCourseLevel } from '../../../utils/courseCatalogFilter';
import GiaSuTinHoc24hClassFormModal from '../giaSuTinHoc24hClasses/GiaSuTinHoc24hClassFormModal';
import GiaSuTinHoc24hClassGroupModal from '../giaSuTinHoc24hClasses/GiaSuTinHoc24hClassGroupModal';
import GiaSuTinHoc24hClassAccessManager from '../giaSuTinHoc24hClasses/GiaSuTinHoc24hClassAccessManager';
import GiaSuTinHoc24hCatalogUiEditor from '../giaSuTinHoc24hClasses/GiaSuTinHoc24hCatalogUiEditor';
import AdminReferralConfigPanel from '../subscription/AdminReferralConfigPanel';
import { LEVEL_META, TIER_META } from '../giaSuTinHoc24hClasses/giaSuTinHoc24hClassConstants';
import { useLanguage } from '../../../context/LanguageContext';

const TIER_ICON_MAP = {
  'cap-1': { Icon: BookOpen, iconClass: 'text-slate-700' },
  'cap-2': { Icon: Laptop, iconClass: 'text-blue-600' },
  'cap-3': { Icon: GraduationCap, iconClass: 'text-slate-700' },
  mos: { Icon: Award, iconClass: 'text-slate-700' },
  'hs-sv': { Icon: Landmark, iconClass: 'text-slate-700' },
  'nguoi-di-lam': { Icon: Briefcase, iconClass: 'text-amber-600' },
  'chung-chi': { Icon: ShieldCheck, iconClass: 'text-rose-600' },
};

const COMPACT_VISIBILITY_OPTIONS = [
  { id: 'hidden', label: 'Ẩn (Nháp)' },
  { id: 'selected', label: 'Chỉ HV được cấp quyền' },
  { id: 'free_portal', label: 'Tài khoản miễn phí' },
  { id: 'all', label: 'Tất cả học viên' },
];

export default function AdminGiaSuTinHoc24hClassesTab() {
  const toast = useToast();
  const { tr, language } = useLanguage();
  const trRef = useRef(tr);
  trRef.current = tr;

  const [subTab, setSubTab] = useState('classes'); // 'classes' | 'access' | 'catalog-ui'
  const [meta, setMeta] = useState(null);
  const [classes, setClasses] = useState([]);
  const [summary, setSummary] = useState({
    totalClasses: 0,
    hiddenCount: 0,
    selectedCount: 0,
    publicCount: 0,
    totalActiveGrants: 0,
    tierCounts: {},
  });
  const [loading, setLoading] = useState(true);

  const [tierFilter, setTierFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [visibilityFilter, setVisibilityFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState(null);
  const [groupModalClass, setGroupModalClass] = useState(null);
  const [savingClass, setSavingClass] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [busyQuickId, setBusyQuickId] = useState('');
  const [accessPreselectClassId, setAccessPreselectClassId] = useState('');

  const loadMeta = useCallback(async () => {
    try {
      const res = await giaSuTinHoc24hClassApi.meta();
      setMeta(res.data || null);
    } catch (err) {
      toast.error(trRef.current(giaSuTinHoc24hClassErrorMessage(err, 'Không tải được cấu hình danh mục')));
    }
  }, [toast]);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    try {
      const res = await giaSuTinHoc24hClassApi.list({
        tier: tierFilter,
        visibilityMode: visibilityFilter,
        q: searchQuery.trim(),
      });
      setClasses(res.data?.items || []);
      if (res.data?.summary) setSummary(res.data.summary);
    } catch (err) {
      toast.error(trRef.current(giaSuTinHoc24hClassErrorMessage(err, 'Không tải được danh sách khóa học')));
    } finally {
      setLoading(false);
    }
  }, [tierFilter, visibilityFilter, searchQuery, toast]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadClasses();
    }, 180);
    return () => clearTimeout(t);
  }, [loadClasses]);

  const levelCounts = useMemo(() => {
    const counts = { all: classes.length, basic: 0, intermediate: 0, advanced: 0 };
    for (const cls of classes) {
      const lvl = resolveCourseLevel(cls);
      if (counts[lvl] !== undefined) counts[lvl] += 1;
    }
    return counts;
  }, [classes]);

  const visibleClasses = useMemo(() => {
    if (!levelFilter || levelFilter === 'all') return classes;
    return classes.filter((cls) => resolveCourseLevel(cls) === levelFilter);
  }, [classes, levelFilter]);

  const hasActiveFilter = Boolean(tierFilter || levelFilter !== 'all' || visibilityFilter || searchQuery.trim());

  const resetFilters = () => {
    setTierFilter('');
    setLevelFilter('all');
    setVisibilityFilter('');
    setSearchQuery('');
  };

  const handleSeedDefaults = async () => {
    const ok = await cmsConfirmAction(
      tr('Hệ thống sẽ tạo/cập nhật khóa học Lớp 4–12 theo SGK, gồm chương và bài học chờ video. Khóa mới mặc định "Ẩn (Nháp)"; phần videoUrl để trống để quay sau.'),
      {
        title: tr('Tạo bộ khung khóa học mẫu'),
        type: 'info',
        confirmText: tr('Tạo khung mẫu'),
      }
    );
    if (!ok) return;

    setSeeding(true);
    try {
      const res = await giaSuTinHoc24hClassApi.seedDefaults();
      toast.success(tr(res.message || 'Đã cập nhật khung mẫu khóa học'));
      await loadClasses();
    } catch (err) {
      toast.error(giaSuTinHoc24hClassErrorMessage(err));
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveClass = async (payload) => {
    setSavingClass(true);
    try {
      if (editingClass?._id) {
        await giaSuTinHoc24hClassApi.update(editingClass._id, payload);
        toast.success(tr('Đã cập nhật khóa học GiaSuTinHoc24h'));
      } else {
        await giaSuTinHoc24hClassApi.create(payload);
        toast.success(tr('Đã tạo khóa học GiaSuTinHoc24h mới'));
      }
      setModalOpen(false);
      setEditingClass(null);
      await loadClasses();
    } catch (err) {
      toast.error(tr(giaSuTinHoc24hClassErrorMessage(err)));
    } finally {
      setSavingClass(false);
    }
  };

  const handleQuickVisibility = async (cls, nextMode) => {
    setBusyQuickId(String(cls._id));
    try {
      await giaSuTinHoc24hClassApi.updateVisibility(cls._id, { visibilityMode: nextMode });
      toast.success(`${tr('Đã đổi hiển thị cho')} "${cls.name}"`);
      await loadClasses();
    } catch (err) {
      toast.error(tr(giaSuTinHoc24hClassErrorMessage(err)));
    } finally {
      setBusyQuickId('');
    }
  };

  const handleQuickLevel = async (cls, nextLevel) => {
    setBusyQuickId(String(cls._id));
    try {
      await giaSuTinHoc24hClassApi.update(cls._id, { level: nextLevel });
      const label = nextLevel ? LEVEL_META[nextLevel]?.label || nextLevel : 'Tự động';
      toast.success(`${tr('Đã đổi trình độ')} "${cls.name}" ${tr('thành')} ${tr(label)}`);
      await loadClasses();
    } catch (err) {
      toast.error(tr(giaSuTinHoc24hClassErrorMessage(err)));
    } finally {
      setBusyQuickId('');
    }
  };

  const handleQuickTier = async (cls, nextTier) => {
    if (!nextTier || nextTier === cls.tier) return;
    setBusyQuickId(String(cls._id));
    try {
      await giaSuTinHoc24hClassApi.update(cls._id, { tier: nextTier, grade: null });
      const label = TIER_META[nextTier]?.shortLabel || nextTier;
      toast.success(`${tr('Đã chuyển')} "${cls.name}" ${tr('sang đối tượng')} ${tr(label)}`);
      await loadClasses();
    } catch (err) {
      toast.error(tr(giaSuTinHoc24hClassErrorMessage(err)));
    } finally {
      setBusyQuickId('');
    }
  };

  const handleDeleteClass = async (cls) => {
    const ok = await cmsConfirmAction(
      `${tr('Xóa khóa học')} "${cls.name}"? ${tr('Các phân quyền hiển thị gắn với khóa này cũng sẽ bị gỡ bỏ.')}`,
      {
        title: tr('Xóa khóa học GiaSuTinHoc24h'),
        type: 'danger',
        confirmText: tr('Xóa khóa học'),
      }
    );
    if (!ok) return;

    try {
      await giaSuTinHoc24hClassApi.remove(cls._id);
      toast.success(tr('Đã xóa khóa học GiaSuTinHoc24h'));
      await loadClasses();
    } catch (err) {
      toast.error(tr(giaSuTinHoc24hClassErrorMessage(err)));
    }
  };

  const jumpToAccessForClass = (cls) => {
    setAccessPreselectClassId(String(cls._id));
    setSubTab('access');
  };

  const tiers = meta?.tiers || [];
  const activeDisplayCount = (summary.publicCount || 0) + (summary.selectedCount || 0);
  const translateTierLabel = (label) => tr(label === 'Sinh viên' ? 'HS – Sinh viên' : label);

  return (
    <div className="space-y-4">
      {/* Header & KPI */}
      <div className="cms-card space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-700">
                <Layers size={12} />
                {tr('GiaSuTinHoc24h · Quản lý khóa học')}
              </span>
              <span className="text-[11px] font-semibold text-slate-400">
                {tr('Đồng bộ 1-1 với bộ lọc Đối tượng & Trình độ bên học viên')}
              </span>
            </div>
            <h2 className="mt-1.5 text-xl font-extrabold text-slate-900">
              {tr('Quản lý khóa học GiaSuTinHoc24h')}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {tr('Cấu hình nhanh Đối tượng, Trình độ (Cơ bản / Trung cấp / Nâng cao) và Quyền hiển thị ngay trên từng dòng.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDefaults}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
            >
              {seeding ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              <span>{tr('Tạo bộ khung mẫu')}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingClass(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-red-600"
            >
              <Plus size={15} />
              <span>{tr('Tạo khóa học mới')}</span>
            </button>
          </div>
        </div>

        {/* 4 compact KPIs */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="text-[11px] font-bold text-slate-500">{tr('Tổng khóa học')}</div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-900 tabular-nums">
              {summary.totalClasses}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-100/50 px-3.5 py-2.5">
            <div className="text-[11px] font-bold text-slate-700">{tr('Đang hiển thị')}</div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-700 tabular-nums">
              {activeDisplayCount}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
            <div className="text-[11px] font-bold text-slate-500">{tr('Đang ẩn (Nháp)')}</div>
            <div className="mt-0.5 text-lg font-extrabold text-slate-700 tabular-nums">
              {summary.hiddenCount}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5">
            <div className="text-[11px] font-bold text-amber-800">{tr('Lượt cấp quyền')}</div>
            <div className="mt-0.5 text-lg font-extrabold text-amber-900 tabular-nums">
              {summary.totalActiveGrants}
            </div>
          </div>
        </div>

        {/* 3 sub-tabs */}
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setSubTab('classes')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              subTab === 'classes'
                ? 'bg-red-50 border border-red-200 text-red-700 shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Layers size={14} />
            <span>{tr('Danh sách khóa học')} ({summary.totalClasses})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('access')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              subTab === 'access'
                ? 'bg-red-50 border border-red-200 text-red-700 shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Users size={14} />
            <span>{tr('Phân quyền học viên')} ({summary.totalActiveGrants})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('catalog-ui')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              subTab === 'catalog-ui'
                ? 'bg-red-50 border border-red-200 text-red-700 shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Palette size={14} />
            <span>{tr('Giao diện Danh mục')}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('referral')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              subTab === 'referral'
                ? 'bg-red-50 border border-red-200 text-red-700 shadow-sm'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Gift size={14} />
            <span>{tr('Ưu đãi giới thiệu')}</span>
          </button>
        </div>
      </div>

      {subTab === 'classes' ? (
        <div className="space-y-4">
          {/* Thanh bộ lọc 2 hàng chuẩn 1-1 trang Học viên */}
          <div className="cms-card space-y-3.5">
            {/* Hàng 1: Đối tượng */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTierFilter('')}
                className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                  tierFilter === ''
                    ? 'bg-red-50 border border-red-200 text-red-700 shadow-sm'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-200 hover:text-slate-700'
                }`}
              >
                <LayoutGrid size={14} className={tierFilter === '' ? 'text-red-700' : 'text-slate-700'} />
                <span>{tr('Tất cả')}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                    tierFilter === '' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {summary.totalClasses}
                </span>
              </button>

              {tiers.map((t) => {
                const active = tierFilter === t.id;
                const iconMeta = TIER_ICON_MAP[t.id] || { Icon: Layers, iconClass: 'text-slate-500' };
                const TierIcon = iconMeta.Icon;
                const displayLabel = TIER_META[t.id]?.shortLabel || t.shortLabel || t.label;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTierFilter(t.id)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold transition ${
                      active
                        ? 'bg-red-50 border border-red-200 text-red-700 shadow-sm'
                        : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-200 hover:text-slate-700'
                    }`}
                  >
                    <TierIcon size={14} className={active ? 'text-red-700' : iconMeta.iconClass} />
                    <span>{translateTierLabel(displayLabel)}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                        active ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {summary.tierCounts?.[t.id] || 0}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="h-px bg-slate-100" />

            {/* Hàng 2: Trình độ (Segmented Control) + Hiển thị + Tìm kiếm */}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {tr('Trình độ (khớp bộ lọc học viên)')}
                </div>
                <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/80 p-1">
                  {CATALOG_LEVEL_FILTERS.map((lvl) => {
                    const active = levelFilter === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setLevelFilter(lvl.id)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                          active
                            ? 'border border-slate-200/80 bg-white text-slate-700 shadow-sm'
                            : 'border border-transparent text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lvl.id !== 'all' && LEVEL_META[lvl.id] ? (
                          <span className={`h-2 w-2 rounded-full ${LEVEL_META[lvl.id].dotClass}`} />
                        ) : null}
                        <span>{tr(lvl.label)}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                            active ? 'bg-slate-100 text-slate-700' : 'bg-slate-200/70 text-slate-500'
                          }`}
                        >
                          {levelCounts[lvl.id] ?? 0}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="w-44">
                  <CmsSelect
                    value={visibilityFilter}
                    aria-label={tr('Lọc theo chế độ hiển thị')}
                    className="!py-2 !text-xs bg-white"
                    onChange={(e) => setVisibilityFilter(e.target.value)}
                  >
                    <option value="">{tr('Mọi hiển thị')}</option>
                    {COMPACT_VISIBILITY_OPTIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {tr(m.label)}
                      </option>
                    ))}
                  </CmsSelect>
                </div>

                <div className="relative">
                  <Search
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tr('Tìm tên khóa học...')}
                    className="w-48 sm:w-56 rounded-full border border-slate-200 bg-slate-50/80 py-2 pl-8 pr-3 text-xs outline-none transition focus:border-slate-900 focus:bg-white"
                  />
                </div>

                {hasActiveFilter ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50"
                  >
                    <RotateCcw size={12} />
                    <span>{tr('Đặt lại')}</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Danh sách dạng bảng gọn sạch */}
          {loading ? (
            <div className="cms-card inline-flex w-full items-center justify-center gap-2 py-12 text-xs text-slate-400">
              <Loader2 size={16} className="animate-spin" /> {tr('Đang tải danh sách khóa học...')}
            </div>
          ) : visibleClasses.length === 0 ? (
            <div className="cms-card rounded-2xl border border-dashed border-slate-200 py-12 text-center space-y-2.5">
              <p className="text-sm font-bold text-slate-700">
                {hasActiveFilter
                  ? tr('Không tìm thấy khóa học khớp bộ lọc hiện tại.')
                  : tr('Chưa có khóa học nào trong danh mục GiaSuTinHoc24h.')}
              </p>
              <p className="text-xs text-slate-500">
                {hasActiveFilter
                  ? tr('Thử chọn lại Đối tượng, Trình độ hoặc bấm Đặt lại bộ lọc.')
                  : tr('Bạn có thể bấm "Tạo bộ khung mẫu" để khởi tạo nhanh hoặc "Tạo khóa học mới".')}
              </p>
              {hasActiveFilter ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw size={13} />
                  <span>{tr('Xem tất cả khóa học')}</span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs divide-y divide-slate-100">
              {/* Desktop header */}
              <div className="hidden xl:grid xl:grid-cols-[minmax(0,1fr)_148px_185px_165px_auto] items-center gap-3 bg-slate-50/90 px-4 py-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                <div>{tr('Khóa học')}</div>
                <div>{tr('Đối tượng')}</div>
                <div>{tr('Trình độ (khớp HV)')}</div>
                <div>{tr('Hiển thị')}</div>
                <div className="text-right">{tr('Thao tác')}</div>
              </div>

              {visibleClasses.map((cls) => {
                const rowBusy = busyQuickId === String(cls._id);
                const linkedTopics = cls.dailyPracticeTopicIds || [];
                const linkedCerts = cls.certPrepCourseIds || [];
                const effectiveLevel = resolveCourseLevel(cls);
                const levelInfo = LEVEL_META[effectiveLevel] || LEVEL_META.intermediate;
                const isAutoLevel = !cls.level;
                const durationMonths = Number(cls.durationMonths) > 0 ? Number(cls.durationMonths) : 12;

                return (
                  <div
                    key={cls._id}
                    className="grid grid-cols-1 gap-3 px-4 py-3.5 transition hover:bg-slate-50/60 xl:grid-cols-[minmax(0,1fr)_148px_185px_165px_auto] xl:items-center"
                  >
                    {/* Cột 1: Tên & thông tin cốt lõi (không nhồi chip) */}
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-sm font-extrabold text-slate-900">
                          {cls.name}
                        </h3>
                        {cls.code ? (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500">
                            {cls.code}
                          </span>
                        ) : null}
                        {!cls.isActive ? (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            {tr('Tạm ngưng')}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                        <span
                          className={`font-bold ${
                            Number(cls.price) > 0 ? 'text-slate-700' : 'text-slate-400'
                          }`}
                        >
                          {Number(cls.price) > 0
                            ? `${Number(cls.price).toLocaleString(language === 'en' ? 'en-US' : 'vi-VN')}đ`
                            : tr('Chưa đặt giá')}
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                          {tr('Gói')} {durationMonths} {tr('tháng')}
                          {cls.includesMeet !== false ? (
                            <span className="inline-flex items-center gap-0.5 text-slate-700" title={tr('Có kèm buổi học Google Meet với giáo viên')}>
                              <Video size={11} /> {tr('Meet GV')}
                            </span>
                          ) : null}
                        </span>
                        <span className="text-slate-300">·</span>
                        {linkedTopics.length > 0 || linkedCerts.length > 0 ? (
                          <span className="inline-flex items-center gap-2 font-medium text-slate-600">
                            {linkedTopics.length > 0 ? (
                              <span className="inline-flex items-center gap-1">
                                <BookOpen size={11} className="text-slate-700" />
                                {linkedTopics.length} {tr('chủ đề')}
                              </span>
                            ) : null}
                            {linkedCerts.length > 0 ? (
                              <span className="inline-flex items-center gap-1">
                                <Trophy size={11} className="text-amber-600" />
                                {linkedCerts.length} {tr('phòng thi')}
                              </span>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-amber-700/90 font-medium">{tr('Chưa gắn bài học')}</span>
                        )}
                      </div>
                    </div>

                    {/* Cột 2: Đối tượng (Inline Select) */}
                    <div>
                      <div className="mb-1 text-[10px] font-bold uppercase text-slate-400 xl:hidden">
                        {tr('Đối tượng')}
                      </div>
                      <CmsSelect
                        value={cls.tier}
                        disabled={rowBusy}
                        aria-label={`${tr('Đối tượng')} ${cls.name}`}
                        className="!py-1.5 !px-2.5 !text-xs bg-slate-50"
                        onChange={(e) => handleQuickTier(cls, e.target.value)}
                      >
                        {tiers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {translateTierLabel(TIER_META[t.id]?.shortLabel || t.shortLabel)}
                          </option>
                        ))}
                      </CmsSelect>
                    </div>

                    {/* Cột 3: Trình độ (Inline Select + trạng thái tự động/chỉ định) */}
                    <div className="space-y-1">
                      <div className="mb-1 text-[10px] font-bold uppercase text-slate-400 xl:hidden">
                        {tr('Trình độ')}
                      </div>
                      <CmsSelect
                        value={cls.level || ''}
                        disabled={rowBusy}
                        aria-label={`${tr('Trình độ')} ${cls.name}`}
                        className="!py-1.5 !px-2.5 !text-xs bg-white"
                        onChange={(e) => handleQuickLevel(cls, e.target.value)}
                      >
                        <option value="">{tr('Tự động')} ({tr(levelInfo.label)})</option>
                        <option value="basic">{tr('Cơ bản')}</option>
                        <option value="intermediate">{tr('Trung cấp')}</option>
                        <option value="advanced">{tr('Nâng cao')}</option>
                      </CmsSelect>
                      <div className="flex items-center gap-1.5 px-0.5 text-[11px] font-semibold text-slate-500">
                        <span className={`h-1.5 w-1.5 rounded-full ${levelInfo.dotClass}`} />
                        <span>
                          {isAutoLevel ? `${tr('Tự nhận')}: ${tr(levelInfo.label)}` : `${tr('Cố định')}: ${tr(levelInfo.label)}`}
                        </span>
                      </div>
                    </div>

                    {/* Cột 4: Hiển thị (Inline Select) */}
                    <div>
                      <div className="mb-1 text-[10px] font-bold uppercase text-slate-400 xl:hidden">
                        {tr('Hiển thị')}
                      </div>
                      <CmsSelect
                        value={cls.visibilityMode}
                        disabled={rowBusy}
                        aria-label={`${tr('Chế độ hiển thị')} ${cls.name}`}
                        className="!py-1.5 !px-2.5 !text-xs bg-white"
                        onChange={(e) => handleQuickVisibility(cls, e.target.value)}
                      >
                        {COMPACT_VISIBILITY_OPTIONS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {tr(m.label)}
                          </option>
                        ))}
                      </CmsSelect>
                    </div>

                    {/* Cột 5: Thao tác */}
                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setGroupModalClass(cls)}
                        title={tr('Tạo & quản lý nhóm chat theo lớp cho tài khoản GiaSuTinHoc24h')}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100/90 px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
                      >
                        <MessageSquareText size={13} />
                        <span>{tr('Nhóm lớp')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => jumpToAccessForClass(cls)}
                        title={tr('Cấp quyền hiển thị theo từng học viên')}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
                      >
                        <Users size={13} />
                        <span>{tr('Học viên')} ({cls.grantedStudentCount || 0})</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingClass(cls);
                          setModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                      >
                        <Pencil size={13} />
                        <span>{tr('Sửa')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteClass(cls)}
                        className="inline-flex items-center rounded-lg border border-rose-200 bg-rose-50/70 p-1.5 text-rose-700 transition hover:bg-rose-100"
                        aria-label={`${tr('Xóa khóa')} ${cls.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : subTab === 'access' ? (
        <GiaSuTinHoc24hClassAccessManager
          classes={classes}
          meta={meta}
          preselectedClassId={accessPreselectClassId}
          onChanged={loadClasses}
          toast={toast}
        />
      ) : subTab === 'referral' ? (
        <AdminReferralConfigPanel />
      ) : (
        <GiaSuTinHoc24hCatalogUiEditor toast={toast} />
      )}

      <GiaSuTinHoc24hClassFormModal
        open={modalOpen}
        initialData={editingClass}
        meta={meta}
        saving={savingClass}
        onClose={() => {
          setModalOpen(false);
          setEditingClass(null);
        }}
        onSubmit={handleSaveClass}
      />

      <GiaSuTinHoc24hClassGroupModal
        open={Boolean(groupModalClass)}
        dewClass={groupModalClass}
        onClose={() => setGroupModalClass(null)}
        onChanged={loadClasses}
        toast={toast}
      />
    </div>
  );
}
