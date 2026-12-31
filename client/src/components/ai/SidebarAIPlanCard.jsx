import { Crown, Zap } from 'lucide-react';
import CtaArrowBadge from '../ui/CtaArrowBadge';
import { useData } from '../../context/DataContext';
import { dispatchOpenAiPackagesModal } from '../../hooks/useAIQuota';
import { getGiaSuTinHoc24hThemeAttr, isGiaSuTinHoc24hAccount } from '../../utils/giaSuTinHoc24hTheme';
import { resolveSidebarAiCardVariant } from '../../utils/sidebarAiPlan';

const VARIANT_CLASSES = {
  subscribed:
    'bg-amber-600 border border-amber-600 text-white shadow-xs',
  free_high:
    'bg-white border border-slate-200/90 text-slate-900 shadow-xs',
  free_low:
    'bg-amber-600 border border-amber-600 text-white shadow-xs',
  free_empty:
    'bg-red-600 border border-red-600 text-white shadow-xs',
};

/**
 * Thẻ hiển thị trạng thái Gói AI & Dung lượng Hỏi AI ở đầu Sidebar học viên.
 * Dùng chung cho Học viên GiaSuTinHoc24h (hiện hiệu ứng kính giọt nước 3D qua [data-theme="giasutinhoc24h"])
 * và Học viên Trung tâm (giao diện chuẩn qua [data-theme="center"]).
 */
export default function SidebarAIPlanCard({
  aiPlan = null,
  onOpenPackages = null,
  user = null,
  className = '',
}) {
  const { currentUser } = useData() || {};
  const effectiveUser = user || currentUser || null;
  const themeAttr = getGiaSuTinHoc24hThemeAttr(effectiveUser);
  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount(effectiveUser);

  const plan = aiPlan || {};
  const isSubscribed = Boolean(plan.isSubscribed);
  const quotaPercent = Math.max(0, Math.min(100, Math.round(Number(plan.quotaPercent ?? 100) || 0)));
  const planName = String(plan.planName || 'Gói AI 3 Tháng');
  const remainingDays = Math.max(0, Math.round(Number(plan.remainingDays) || 0));
  const remainingHours = Math.max(1, Math.round(Number(plan.remainingHours) || 24));
  const timeRemainingPercent = Math.max(
    0,
    Math.min(100, Math.round(Number(plan.timeRemainingPercent ?? 100) || 0)),
  );

  const variant = resolveSidebarAiCardVariant({ isSubscribed, quotaPercent });
  const handleOpen = typeof onOpenPackages === 'function'
    ? onOpenPackages
    : typeof plan.onOpenPackages === 'function'
      ? plan.onOpenPackages
      : () => dispatchOpenAiPackagesModal();

  const subscribedDurationText = remainingDays > 0
    ? `Còn ${remainingDays} ngày sử dụng`
    : `Còn ${remainingHours} giờ`;

  const cardVariantClass = isGiaSuTinHoc24h && variant === 'subscribed'
    ? 'bg-gradient-to-b from-[#FACC15] via-[#F59E0B] to-[#D97706] border border-amber-600 text-white shadow-xs'
    : VARIANT_CLASSES[variant];

  return (
    <button
      type="button"
      onClick={handleOpen}
      data-theme={themeAttr}
      data-ai-card-variant={variant}
      className={`dew-sidebar-ai-card w-full text-left rounded-[16px] px-2.5 py-2 text-white cursor-pointer relative overflow-hidden transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 ${cardVariantClass} ${className}`}
    >

      {variant === 'subscribed' && (
        <div className="relative z-10 space-y-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full shadow-2xs ${isGiaSuTinHoc24h ? 'bg-white/28 text-white' : 'bg-white/30 text-amber-950'}`}>
                <Crown size={11} strokeWidth={2.5} aria-hidden="true" />
              </span>
              <span
                className="truncate font-extrabold tracking-tight text-white drop-shadow-[0_1px_1px_rgba(120,53,15,0.35)]"
                style={{ fontSize: '12.5px', lineHeight: '1.25' }}
              >
                {planName}
              </span>
            </div>
            <span
              className="shrink-0 whitespace-nowrap rounded-full bg-white/95 px-2.5 py-0.5 font-extrabold text-[#92400E] shadow-xs cursor-help"
              style={{ fontSize: '10px', lineHeight: '1.2' }}
              title="Không giới hạn"
              aria-label="Không giới hạn"
            >
              Không giới hạn
            </span>
          </div>

          <div className="h-[6px] w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-amber-300 transition-[width] duration-300"
              style={{ width: `${Math.max(4, timeRemainingPercent)}%` }}
            />
          </div>

          <div
            className="flex items-center justify-between gap-1.5 font-bold"
            style={{ fontSize: '10.5px', lineHeight: '1.25' }}
          >
            <span className="truncate text-white/95">{subscribedDurationText}</span>
            <span className="shrink-0 whitespace-nowrap font-extrabold text-white">Gia hạn ›</span>
          </div>
        </div>
      )}

      {variant === 'free_high' && (
        <div className="relative z-10 space-y-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700 border border-slate-200/80">
                <Zap size={10} strokeWidth={2.4} aria-hidden="true" />
              </span>
              <span
                className="truncate font-extrabold tracking-tight text-slate-900"
                style={{ fontSize: '12px', lineHeight: '1.25' }}
              >
                Gói AI Miễn phí
              </span>
            </div>
            <span
              className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 font-extrabold tabular-nums text-slate-900"
              style={{ fontSize: '9.5px', lineHeight: '1.15' }}
            >
              {quotaPercent}%
            </span>
          </div>

          <div className="h-[6px] w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-red-600 transition-[width] duration-300"
              style={{ width: `${quotaPercent}%` }}
            />
          </div>

          <div
            className="flex items-center justify-between gap-1.5 font-bold"
            style={{ fontSize: '10.5px', lineHeight: '1.25' }}
          >
            <span className="truncate text-slate-500">Còn {quotaPercent}% hôm nay</span>
            <span className="shrink-0 whitespace-nowrap font-extrabold text-slate-900">Nâng cấp ›</span>
          </div>
        </div>
      )}

      {variant === 'free_low' && (
        <div className="relative z-10 space-y-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-white/25 text-white shadow-2xs">
                <Zap size={10} strokeWidth={2.4} aria-hidden="true" />
              </span>
              <span
                className="truncate font-extrabold tracking-tight text-white"
                style={{ fontSize: '12px', lineHeight: '1.25' }}
              >
                Gói AI Miễn phí
              </span>
            </div>
            <span
              className="shrink-0 whitespace-nowrap rounded-full bg-white/95 px-2 py-0.5 font-extrabold tabular-nums text-orange-700 shadow-xs"
              style={{ fontSize: '9.5px', lineHeight: '1.15' }}
            >
              {quotaPercent}%
            </span>
          </div>

          <div className="h-[6px] w-full overflow-hidden rounded-full bg-white/25">
            <div
              className="h-full rounded-full bg-white transition-[width] duration-300"
              style={{ width: `${Math.max(8, quotaPercent)}%` }}
            />
          </div>

          <div
            className="flex items-center justify-between gap-1.5 font-bold"
            style={{ fontSize: '10.5px', lineHeight: '1.25' }}
          >
            <span className="truncate text-orange-50">Sắp hết dung lượng</span>
            <span className="shrink-0 whitespace-nowrap font-extrabold text-white">Mua gói ›</span>
          </div>
        </div>
      )}

      {variant === 'free_empty' && (
        <div className="relative z-10">
          <div className="flex items-center justify-between gap-1.5">
            <span
              className="truncate font-extrabold tracking-tight text-white"
              style={{ fontSize: '12px', lineHeight: '1.25' }}
            >
              Hết dung lượng AI
            </span>
            <span
              className="shrink-0 whitespace-nowrap rounded-full bg-white/95 px-2 py-0.5 font-extrabold tabular-nums text-red-700 shadow-xs"
              style={{ fontSize: '9.5px', lineHeight: '1.15' }}
            >
              0%
            </span>
          </div>

          <div className="mt-1.5 h-[6px] w-full overflow-hidden rounded-full bg-white/25" />

          <span
            className="mt-1.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white py-1.5 font-extrabold text-red-600 shadow-xs text-center"
            style={{ fontSize: '11px', lineHeight: '1.25' }}
          >
            <span>Nâng cấp không giới hạn</span>
            <CtaArrowBadge size="xs" tone="red" />
          </span>
        </div>
      )}
    </button>
  );
}
