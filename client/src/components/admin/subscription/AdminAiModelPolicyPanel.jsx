import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle, ChevronLeft, ChevronRight, Cpu, Gauge, Info, LayoutGrid,
  Loader2, RotateCcw, Save, ShieldCheck, SlidersHorizontal, Sparkles, Table2,
} from 'lucide-react';
import { aiSupportAPI } from '../../../services/api';
import { useToast } from '../../../utils/useToast';
import { cmsConfirmAction } from '../../../utils/cmsDialog';
import CmsSelect from '../../ui/CmsSelect';
import { useLanguage } from '../../../context/LanguageContext';

const INPUT = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none transition focus:border-[#DC2626] focus:ring-2 focus:ring-[#FEE2E2]';

const TIER_ORDER = ['free', '1d', '1m', '3m', '6m', '12m', 'course_student'];

const TIER_SHORT_NAMES = {
  free: 'Miễn phí',
  '1d': 'Gói 1 Ngày',
  '1m': '1 Tháng',
  '3m': '3 Tháng',
  '6m': '6 Tháng',
  '12m': '12 Tháng',
  course_student: 'HV Khóa học',
};

const TIER_BADGES = {
  free: { label: 'Miễn phí', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
  '1d': { label: 'Gói Ngày', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  '1m': { label: 'Tiêu Chuẩn', cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]' },
  '3m': { label: 'Tiêu Chuẩn', cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]' },
  '6m': { label: 'Dài Hạn', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  '12m': { label: 'Dài Hạn', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  course_student: { label: 'HV Khóa học', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
};

const THINKING_BUDGET_OPTIONS = [
  { value: 0, label: '0 (Tắt)' },
  { value: 512, label: '512 tokens' },
  { value: 1024, label: '1024 tokens' },
  { value: 1536, label: '1536 tokens' },
  { value: 2048, label: '2048 tokens (Tối đa)' },
];

function cloneSnapshot(obj) {
  if (!obj) return null;
  try {
    return JSON.parse(JSON.stringify(obj));
  } catch {
    return null;
  }
}

function formatDateTime(value, language) {
  if (!value) return '';
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString(language === 'en' ? 'en-US' : 'vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export default function AdminAiModelPolicyPanel() {
  const { tr, language } = useLanguage();
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [tiers, setTiers] = useState(null);
  const [savedSnapshot, setSavedSnapshot] = useState(null);
  const [allowedModels, setAllowedModels] = useState(null);
  const [meta, setMeta] = useState({ updatedAt: null, updatedByName: '' });
  const [error, setError] = useState('');
  const [activeTier, setActiveTier] = useState('free');
  const [viewMode, setViewMode] = useState('single');

  const loadPolicy = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await aiSupportAPI.getAdminModelPolicy();
      const loadedTiers = data?.policy?.tiers || data?.defaults?.tiers || null;
      setTiers(loadedTiers);
      setSavedSnapshot(cloneSnapshot(loadedTiers));
      setAllowedModels(data?.allowedModels || null);
      setMeta({
        updatedAt: data?.policy?.updatedAt || null,
        updatedByName: data?.policy?.updatedByName || '',
      });
    } catch (err) {
      const msg = err?.message || tr('Không tải được cấu hình Model AI');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [toast, tr]);

  useEffect(() => {
    loadPolicy();
  }, [loadPolicy]);

  const availableTierKeys = useMemo(() => {
    if (!tiers) return [];
    return TIER_ORDER.filter((k) => Boolean(tiers[k]));
  }, [tiers]);

  const resolvedActiveTier = useMemo(() => {
    if (tiers && tiers[activeTier]) return activeTier;
    return availableTierKeys[0] || 'free';
  }, [activeTier, availableTierKeys, tiers]);

  const isTierDirty = useCallback((tierKey) => {
    const curr = tiers?.[tierKey];
    const base = savedSnapshot?.[tierKey];
    if (!curr || !base) return false;
    return JSON.stringify(curr) !== JSON.stringify(base);
  }, [savedSnapshot, tiers]);

  const dirtyCount = useMemo(
    () => availableTierKeys.filter((k) => isTierDirty(k)).length,
    [availableTierKeys, isTierDirty],
  );

  const updateTierField = (tierKey, field, value) => {
    setTiers((prev) => {
      if (!prev || !prev[tierKey]) return prev;
      return {
        ...prev,
        [tierKey]: {
          ...prev[tierKey],
          [field]: value,
        },
      };
    });
  };

  const handleSave = async () => {
    if (!tiers) return;
    setSaving(true);
    try {
      const data = await aiSupportAPI.updateAdminModelPolicy(tiers);
      const nextTiers = data?.policy?.tiers || tiers;
      setTiers(nextTiers);
      setSavedSnapshot(cloneSnapshot(nextTiers));
      setMeta({
        updatedAt: data?.policy?.updatedAt || new Date().toISOString(),
        updatedByName: data?.policy?.updatedByName || 'Admin',
      });
      toast.success(tr('Đã lưu cấu hình phân tầng Model AI cho tất cả các gói'));
    } catch (err) {
      toast.error(err?.message || tr('Không lưu được cấu hình Model AI'));
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!(await cmsConfirmAction(tr('Khôi phục toàn bộ phân tầng Model AI và hạn mức Fair-Use về cấu hình mặc định ban đầu?')))) {
      return;
    }
    setResetting(true);
    try {
      const data = await aiSupportAPI.resetAdminModelPolicy();
      const nextTiers = data?.policy?.tiers || data?.defaults?.tiers || null;
      setTiers(nextTiers);
      setSavedSnapshot(cloneSnapshot(nextTiers));
      setMeta({
        updatedAt: data?.policy?.updatedAt || new Date().toISOString(),
        updatedByName: data?.policy?.updatedByName || 'Admin',
      });
      toast.success(tr('Đã khôi phục cấu hình Model AI về mặc định'));
    } catch (err) {
      toast.error(err?.message || tr('Không khôi phục được cấu hình mặc định'));
    } finally {
      setResetting(false);
    }
  };

  const liteOptions = allowedModels?.lite || ['gemini-3.5-flash-lite', 'gemini-2.0-flash-lite', 'gemini-flash-lite-latest'];
  const standardOptions = allowedModels?.standard || ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-3.8-flash'];
  const fileProOptions = allowedModels?.filePro || ['gemini-3.1-pro-preview', 'gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];

  const activeIndex = availableTierKeys.indexOf(resolvedActiveTier);
  const currentRow = tiers?.[resolvedActiveTier] || null;
  const currentBadge = TIER_BADGES[resolvedActiveTier] || TIER_BADGES['1m'];

  const stepTier = (delta) => {
    if (availableTierKeys.length <= 1 || activeIndex < 0) return;
    const nextIdx = (activeIndex + delta + availableTierKeys.length) % availableTierKeys.length;
    setActiveTier(availableTierKeys[nextIdx]);
  };

  return (
    <section className="space-y-4 rounded-2xl bg-white p-4 sm:p-5 ring-1 ring-slate-200">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="flex items-center gap-2 text-sm sm:text-base font-black text-slate-900">
              <Cpu size={17} className="text-[#DC2626]" />
              {tr('Phân tầng Model AI & Hạn mức theo gói học viên')}
            </h3>
            {dirtyCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                {tr('Có thay đổi chưa lưu')} ({dirtyCount} {tr('gói')})
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {tr('Chọn từng gói để cấu hình model Gemini, hạn mức ưu tiên mỗi ngày và chốt chặn Fair-Use.')}
            {meta.updatedAt ? (
              <span className="ml-1.5 inline-flex items-center gap-1 font-semibold text-[#991B1B]">
                · {tr('Cập nhật lúc')} {formatDateTime(meta.updatedAt, language)}
                {meta.updatedByName ? ` ${tr('bởi')} ${meta.updatedByName}` : ''}
              </span>
            ) : null}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={loading || saving || resetting}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer disabled:opacity-50"
          >
            {resetting ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />}
            <span>{tr('Khôi phục mặc định')}</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={loading || saving || !tiers}
            className="cms-btn cms-btn-primary !py-1.5 text-xs flex items-center gap-1.5 disabled:opacity-50"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            <span>{tr('Lưu cấu hình Model AI')}</span>
          </button>
        </div>
      </div>

      {/* Fair-Use compact note */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-slate-800">
        <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#DC2626]" />
        <p className="text-[11.5px] leading-relaxed text-slate-700">
          <strong className="text-[#991B1B]">{tr('Chính sách Fair-Use:')}</strong>{' '}
          {tr('Học viên đã mua gói (1 ngày → 12 tháng)')} <strong>{tr('luôn được hỏi văn bản không giới hạn')}</strong>{' '}
          {tr('bằng Model Nhanh. Khi dùng hết lượt Model Mạnh (Câu khó/Ảnh hoặc Giải file Pro) trong ngày, hệ thống tự hạ về Model Nhanh đến')}
          {' '}<strong>{tr('00:00 giờ VN')}</strong>{' '}{tr('hôm sau thay vì khóa cứng.')}
        </p>
      </div>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      ) : null}

      {loading || !tiers ? (
        <div className="flex items-center justify-center py-12 text-xs font-semibold text-slate-500">
          <Loader2 size={18} className="mr-2 animate-spin text-[#DC2626]" />
          {tr('Đang tải cấu hình phân tầng Model AI...')}
        </div>
      ) : (
        <>
          {/* View mode bar & package selector */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setViewMode('single')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  viewMode === 'single'
                    ? 'dew-btn-primary text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid size={13} />
                <span>{tr('Chỉnh theo gói')}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('compare')}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                  viewMode === 'compare'
                    ? 'dew-btn-primary text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Table2 size={13} />
                <span>{tr('Bảng so sánh 7 gói')}</span>
              </button>
            </div>

            {viewMode === 'single' && availableTierKeys.length > 1 ? (
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className="hidden sm:inline font-semibold">
                  {tr('Gói')} {activeIndex + 1}/{availableTierKeys.length}
                </span>
                <button
                  type="button"
                  onClick={() => stepTier(-1)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#991B1B] transition cursor-pointer"
                >
                  <ChevronLeft size={13} />
                  <span>{tr('Gói trước')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => stepTier(1)}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:border-[#FCA5A5] hover:bg-[#FEF2F2] hover:text-[#991B1B] transition cursor-pointer"
                >
                  <span>{tr('Gói sau')}</span>
                  <ChevronRight size={13} />
                </button>
              </div>
            ) : null}
          </div>

          {viewMode === 'single' ? (
            <div className="space-y-4">
              {/* Horizontal 7-package selector */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
                {availableTierKeys.map((tierKey) => {
                  const row = tiers[tierKey];
                  const active = tierKey === resolvedActiveTier;
                  const dirty = isTierDirty(tierKey);
                  return (
                    <button
                      key={tierKey}
                      type="button"
                      onClick={() => setActiveTier(tierKey)}
                      className={`group relative flex flex-col items-start rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B] ring-2 ring-[#FECACA] shadow-sm'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-[#FCA5A5] hover:bg-slate-50/80'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between gap-1.5">
                        <span className={`truncate text-xs font-extrabold ${active ? 'text-[#991B1B]' : 'text-slate-900'}`}>
                          {tr(TIER_SHORT_NAMES[tierKey] || row.label)}
                        </span>
                        {dirty ? (
                          <span
                            title={tr('Gói này có thay đổi chưa lưu')}
                            className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                          />
                        ) : null}
                      </div>
                      <span className={`mt-1 text-[10.5px] font-semibold tabular-nums ${active ? 'text-[#DC2626]' : 'text-slate-500'}`}>
                        Khó {row.standardDailyLimit} · Pro {row.fileProDailyLimit}
                      </span>
                      <span className="mt-0.5 text-[10px] font-mono text-slate-400">
                        {tierKey}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Focused spacious editor card for the selected package */}
              {currentRow ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-5">
                  {/* Card header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${currentBadge.cls}`}>
                        {tr(currentBadge.label)}
                      </span>
                      <h4 className="text-base font-black text-slate-900">{tr(currentRow.label)}</h4>
                      {isTierDirty(resolvedActiveTier) ? (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10.5px] font-bold text-amber-800">
                          {tr('Đã chỉnh sửa')}
                        </span>
                      ) : null}
                    </div>
                    <code className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-slate-500 ring-1 ring-slate-200">
                      {resolvedActiveTier}
                    </code>
                  </div>

                  {/* Nhóm 1: Phân tầng Model Google Gemini */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                      <Cpu size={14} className="text-[#DC2626]" />
                      <span>{tr('Phân tầng Model Google Gemini')}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div>
                          <div className="text-xs font-extrabold text-slate-800">{tr('Model Nhanh')}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{tr('Text thường · không giới hạn')}</div>
                        </div>
                        <CmsSelect
                          className={INPUT}
                          wrapperClassName="mt-2.5"
                          value={currentRow.liteModel}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'liteModel', e.target.value)}
                        >
                          {liteOptions.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </CmsSelect>
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div>
                          <div className="text-xs font-extrabold text-slate-800">{tr('Model Câu khó & Ảnh')}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{tr('Suy luận & phân tích ảnh')}</div>
                        </div>
                        <CmsSelect
                          className={INPUT}
                          wrapperClassName="mt-2.5"
                          value={currentRow.standardModel}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'standardModel', e.target.value)}
                        >
                          {standardOptions.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </CmsSelect>
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div>
                          <div className="text-xs font-extrabold text-slate-800">{tr('Model Giải file Pro')}</div>
                          <div className="mt-0.5 text-[11px] text-slate-500">{tr('Tài liệu chuyên sâu')}</div>
                        </div>
                        <CmsSelect
                          className={INPUT}
                          wrapperClassName="mt-2.5"
                          value={currentRow.fileProModel}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'fileProModel', e.target.value)}
                        >
                          {fileProOptions.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </CmsSelect>
                      </label>
                    </div>
                  </div>

                  {/* Nhóm 2: Hạn mức lượt ưu tiên mỗi ngày */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                      <Gauge size={14} className="text-[#DC2626]" />
                      <span>{tr('Hạn mức lượt ưu tiên mỗi ngày')}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">{tr('Câu khó')}</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('lượt/ngày')}</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max="500"
                          className={`${INPUT} mt-2 text-sm tabular-nums`}
                          value={currentRow.standardDailyLimit}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'standardDailyLimit', Number(e.target.value))}
                        />
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">{tr('Đọc ảnh')}</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('lượt/ngày')}</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max="200"
                          className={`${INPUT} mt-2 text-sm tabular-nums`}
                          value={currentRow.imageDailyLimit}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'imageDailyLimit', Number(e.target.value))}
                        />
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">{tr('Giải file Flash')}</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('lượt/ngày')}</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max="200"
                          className={`${INPUT} mt-2 text-sm tabular-nums`}
                          value={currentRow.fileFlashDailyLimit}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'fileFlashDailyLimit', Number(e.target.value))}
                        />
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">{tr('Giải file Pro')}</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('lượt/ngày')}</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          className={`${INPUT} mt-2 text-sm tabular-nums`}
                          value={currentRow.fileProDailyLimit}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'fileProDailyLimit', Number(e.target.value))}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Nhóm 3: Chốt chặn Fair-Use & Thông số kỹ thuật */}
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                      <SlidersHorizontal size={14} className="text-[#DC2626]" />
                      <span>{tr('Chốt chặn Fair-Use & Thông số kỹ thuật')}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">{tr('Ngưỡng Fair-Use')}</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('lượt/ngày')}</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max="2000"
                          className={`${INPUT} mt-2 tabular-nums`}
                          value={currentRow.fairUseDailySoftCap}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'fairUseDailySoftCap', Number(e.target.value))}
                        />
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">{tr('Tốc độ gửi tối đa')}</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('câu/phút')}</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          max="60"
                          className={`${INPUT} mt-2 tabular-nums`}
                          value={currentRow.rateLimitPerMinute}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'rateLimitPerMinute', Number(e.target.value))}
                        />
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">Thinking Budget Pro</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('suy luận')}</span>
                        </div>
                        <CmsSelect
                          className={INPUT}
                          wrapperClassName="mt-2"
                          value={currentRow.fileProThinkingBudget}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'fileProThinkingBudget', Number(e.target.value))}
                        >
                          {THINKING_BUDGET_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{tr(opt.label)}</option>
                          ))}
                        </CmsSelect>
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">{tr('Ký tự file tối đa')}</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('ký tự')}</span>
                        </div>
                        <input
                          type="number"
                          min="1000"
                          max="40000"
                          step="500"
                          className={`${INPUT} mt-2 tabular-nums`}
                          value={currentRow.maxAttachmentChars}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'maxAttachmentChars', Number(e.target.value))}
                        />
                      </label>

                      <label className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-800">{tr('Tin lịch sử AI')}</span>
                          <span className="text-[10.5px] font-semibold text-slate-400">{tr('tin nhắn')}</span>
                        </div>
                        <input
                          type="number"
                          min="2"
                          max="12"
                          className={`${INPUT} mt-2 tabular-nums`}
                          value={currentRow.maxHistoryMessages}
                          onChange={(e) => updateTierField(resolvedActiveTier, 'maxHistoryMessages', Number(e.target.value))}
                        />
                      </label>

                      <div className="flex flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-3">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(currentRow.allow38Fallback)}
                            onChange={(e) => updateTierField(resolvedActiveTier, 'allow38Fallback', e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-[#DC2626] focus:ring-[#DC2626]"
                          />
                          <Sparkles size={13} className="shrink-0 text-amber-500" />
                          <span>{tr('Cho phép fallback lên gemini-3.8-flash')}</span>
                        </label>
                        <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-500">
                          <Info size={12} className="shrink-0 text-slate-400" />
                          <span className="tabular-nums">
                            MaxTokens: {tr('thường')} {currentRow.normalMaxTokens} · {tr('khó')} {currentRow.standardMaxTokens} · {tr('file')} {currentRow.fileMaxTokens}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            /* Comparison table across all 7 packages */
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50/90 text-[11px] font-extrabold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-3.5 py-3">{tr('Gói học viên')}</th>
                    <th className="px-3 py-3">{tr('Model Nhanh / Khó / Pro')}</th>
                    <th className="px-2.5 py-3 text-right">{tr('Câu khó')}</th>
                    <th className="px-2.5 py-3 text-right">{tr('Ảnh')}</th>
                    <th className="px-2.5 py-3 text-right">{tr('File Flash')}</th>
                    <th className="px-2.5 py-3 text-right">{tr('File Pro')}</th>
                    <th className="px-2.5 py-3 text-right">Fair-Use</th>
                    <th className="px-2.5 py-3 text-right">{tr('Tốc độ')}</th>
                    <th className="px-3 py-3">Thinking / 3.8</th>
                    <th className="px-3 py-3 text-right">{tr('Thao tác')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {availableTierKeys.map((tierKey) => {
                    const row = tiers[tierKey];
                    const badge = TIER_BADGES[tierKey] || TIER_BADGES['1m'];
                    const isSelected = tierKey === resolvedActiveTier;
                    const dirty = isTierDirty(tierKey);
                    return (
                      <tr
                        key={tierKey}
                        onClick={() => {
                          setActiveTier(tierKey);
                          setViewMode('single');
                        }}
                        className={`transition cursor-pointer ${
                          isSelected ? 'bg-[#FEF2F2]/80 hover:bg-[#FEF2F2]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="px-3.5 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${badge.cls}`}>
                              {tr(badge.label)}
                            </span>
                            <div>
                              <div className="flex items-center gap-1.5 font-extrabold text-slate-900">
                                <span>{tr(TIER_SHORT_NAMES[tierKey] || row.label)}</span>
                                {dirty ? <span className="h-2 w-2 rounded-full bg-amber-500" /> : null}
                              </div>
                              <div className="text-[10.5px] font-mono text-slate-400">{tierKey}</div>
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="space-y-0.5 text-[11px] font-semibold text-slate-700">
                            <div className="truncate max-w-[200px]" title={row.liteModel}>{tr('Nhanh')}: {row.liteModel}</div>
                            <div className="truncate max-w-[200px]" title={row.standardModel}>{tr('Khó')}: {row.standardModel}</div>
                            <div className="truncate max-w-[200px] text-[#991B1B]" title={row.fileProModel}>Pro: {row.fileProModel}</div>
                          </div>
                        </td>
                        <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-slate-800">{row.standardDailyLimit}</td>
                        <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-slate-800">{row.imageDailyLimit}</td>
                        <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-slate-800">{row.fileFlashDailyLimit}</td>
                        <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-[#991B1B]">{row.fileProDailyLimit}</td>
                        <td className="px-2.5 py-2.5 text-right font-bold tabular-nums text-slate-800">{row.fairUseDailySoftCap}</td>
                        <td className="px-2.5 py-2.5 text-right font-semibold tabular-nums text-slate-600">{row.rateLimitPerMinute}{tr('/phút')}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="text-[11px] font-semibold text-slate-700 tabular-nums">
                            {row.fileProThinkingBudget === 0 ? tr('Tắt') : `${row.fileProThinkingBudget} tok`}
                          </div>
                          <div className={`text-[10.5px] font-bold ${row.allow38Fallback ? 'text-[#DC2626]' : 'text-slate-400'}`}>
                            {tr(row.allow38Fallback ? 'Fallback 3.8: Bật' : 'Fallback 3.8: Tắt')}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveTier(tierKey);
                              setViewMode('single');
                            }}
                            className="rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-[11px] font-bold text-[#991B1B] hover:bg-[#FEE2E2] transition cursor-pointer"
                          >
                            {tr('Chỉnh sửa')}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
