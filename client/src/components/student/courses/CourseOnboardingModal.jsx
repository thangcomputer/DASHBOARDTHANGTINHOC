import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  Check,
  GraduationCap,
  Layers,
  Monitor,
} from 'lucide-react';
import { TIER_STYLES } from './catalogMarketplaceData';
import { getGiaSuTinHoc24hThemeAttr } from '../../../utils/giaSuTinHoc24hTheme';
import { resolveMediaUrl } from '../../../services/api';

const ONBOARDING_TIERS = [
  { key: 'cap-1', label: 'Tiểu học (1–5)' },
  { key: 'cap-2', label: 'THCS (6–9)' },
  { key: 'cap-3', label: 'THPT (10–12)' },
  { key: 'mos', label: 'MOS Quốc tế' },
  { key: 'hs-sv', label: 'HS – Sinh viên' },
  { key: 'nguoi-di-lam', label: 'Người đi làm' },
  { key: 'chung-chi', label: 'Chứng chỉ' },
];

const TIER_ICONS = {
  'cap-1': BookOpen,
  'cap-2': Layers,
  'cap-3': Layers,
  mos: Award,
  'hs-sv': GraduationCap,
  'nguoi-di-lam': Briefcase,
  'chung-chi': Award,
};

/** Modal Onboarding bắt buộc chọn cấp + lớp lần đầu cho tài khoản GiaSuTinHoc24h (không cho bỏ qua). */
export default function CourseOnboardingModal({ open, classes = [], onSelectTrial }) {
  const [selectedTier, setSelectedTier] = useState('');
  const [selectedClassId, setSelectedClassId] = useState('');

  const availableTiers = useMemo(() => {
    const tierSet = new Set((classes || []).map((c) => c.tier).filter(Boolean));
    const filtered = ONBOARDING_TIERS.filter((t) => tierSet.has(t.key));
    return filtered.length > 0 ? filtered : ONBOARDING_TIERS;
  }, [classes]);

  useEffect(() => {
    if (!open) return undefined;
    setSelectedTier((prev) => (prev && availableTiers.some((t) => t.key === prev) ? prev : (availableTiers[0]?.key || '')));
    setSelectedClassId('');

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open, availableTiers]);

  const displayTier = selectedTier || availableTiers[0]?.key || '';

  const tierClasses = useMemo(() => {
    const list = (classes || []).filter((c) => !displayTier || c.tier === displayTier);
    return list.length > 0 ? list : (classes || []);
  }, [classes, displayTier]);

  const chosenClass = useMemo(
    () => (selectedClassId
      ? tierClasses.find((c) => String(c._id) === String(selectedClassId)) || null
      : null),
    [tierClasses, selectedClassId],
  );

  const canSubmit = Boolean(selectedTier && chosenClass);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      data-theme={getGiaSuTinHoc24hThemeAttr()}
      className="fixed inset-0 z-[9400] flex items-center justify-center overflow-x-hidden overflow-y-auto bg-slate-950/55 p-3 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dew-onboarding-title"
    >
      <div className="dew-modal relative my-auto flex w-full max-w-xl max-h-[92dvh] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_60px_-16px_rgba(15,23,42,0.28)]">
        {/* Header gọn gàng, phân cấp rõ ràng */}
        <div className="border-b border-slate-100 px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-700">
              <span className="h-1.5 w-1.5 rounded-full bg-red-600" aria-hidden="true" />
              Thiết lập lộ trình học
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-inset ring-slate-200">
              Miễn phí Chủ đề 1
            </span>
          </div>
          <h2 id="dew-onboarding-title" className="mt-2 text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
            Bạn muốn bắt đầu học lớp nào?
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-slate-500">
            Chọn cấp học và lớp phù hợp — bạn có thể thêm hoặc đổi lớp bất cứ lúc nào.
          </p>
        </div>

        {/* Nội dung chọn cấp + lớp */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
          {/* 1. Chọn cấp học / mục tiêu */}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. Cấp học / Mục tiêu
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {availableTiers.map((tier) => {
                const active = tier.key === displayTier;
                const TierIcon = TIER_ICONS[tier.key] || BookOpen;
                return (
                  <button
                    key={tier.key}
                    type="button"
                    onClick={() => {
                      setSelectedTier(tier.key);
                      setSelectedClassId('');
                    }}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                      active
                        ? 'border-red-600 bg-white text-slate-900 ring-1 ring-red-600/20'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition ${
                        active ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      <TierIcon size={15} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 text-xs font-extrabold leading-snug">
                      {tier.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Chọn lớp học thử */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                2. Chọn lớp học thử
              </p>
              <span className="text-[11px] font-medium text-slate-400">
                {tierClasses.length} lớp khả dụng
              </span>
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2.5">
              {tierClasses.map((cls) => {
                const cid = String(cls._id);
                const active = Boolean(chosenClass && String(chosenClass._id) === cid);
                const meta = TIER_STYLES[cls.tier] || TIER_STYLES['cap-2'];
                const tagLabel = cls.badge || meta.cardTag || meta.shortLabel;
                const descText = cls.shortDescription || meta.tagline;

                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => {
                      if (!selectedTier) setSelectedTier(cls.tier || displayTier);
                      setSelectedClassId(cid);
                    }}
                    className={`group flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition cursor-pointer ${
                      active
                        ? 'border-red-600 bg-red-50/50 ring-1 ring-red-600/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <span
                        className={`relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg transition ${
                          active
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-100 text-slate-500 group-hover:bg-slate-200/70'
                        }`}
                      >
                        <Monitor size={17} aria-hidden="true" />
                        {cls.thumbnail ? (
                          <img
                            src={resolveMediaUrl(cls.thumbnail)}
                            alt=""
                            className="absolute inset-0 h-full w-full rounded-lg object-cover"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        ) : null}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <p className="text-sm font-bold leading-snug text-slate-900">
                            {cls.name}
                          </p>
                          {tagLabel ? (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                active
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {tagLabel}
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                          {descText}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                        active
                          ? 'border-red-600 bg-red-600 text-white'
                          : 'border-slate-300 bg-white text-transparent group-hover:border-slate-400'
                      }`}
                      aria-hidden="true"
                    >
                      <Check size={12} strokeWidth={3} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer hành động rõ ràng */}
        <div className="flex flex-col gap-2.5 border-t border-slate-100 bg-slate-50/80 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="min-w-0 truncate text-xs font-medium text-slate-500">
            {chosenClass ? (
              <span className="inline-flex items-center gap-1.5 text-slate-700">
                <Check size={14} className="shrink-0 text-red-600" aria-hidden="true" />
                <span className="truncate">Đã chọn: <strong className="font-bold text-slate-900">{chosenClass.name}</strong></span>
              </span>
            ) : (
              'Vui lòng chọn 1 lớp để hệ thống tạo lộ trình phù hợp'
            )}
          </p>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => canSubmit && onSelectTrial?.(chosenClass)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-red-700 active:scale-[0.99] cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
          >
            <span>Bắt đầu học thử</span>
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
