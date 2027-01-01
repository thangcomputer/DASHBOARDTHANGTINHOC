import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check, Infinity as InfinityIcon, Sparkles, X } from 'lucide-react';
import CtaArrowBadge from '../ui/CtaArrowBadge';
import {
  AI_PACKAGES,
  AI_PACKAGE_CARDS,
  formatAiPackagePrice,
  formatAiPlanExpiry,
} from '../../data/aiPackagesData';
import useAIQuota from '../../hooks/useAIQuota';
import { aiSupportAPI } from '../../services/api';
import CourseEnrollmentModal from '../student/courses/CourseEnrollmentModal';
import { getGiaSuTinHoc24hThemeAttr, isGiaSuTinHoc24hAccount } from '../../utils/giaSuTinHoc24hTheme';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';

const PLAN_RANK = {
  '1d': 1,
  '1m': 2,
  '3m': 3,
  '6m': 4,
  '12m': 5,
};

const ACCENT_STYLES = {
  blue: {
    topBar: 'bg-gradient-to-r from-[#60A5FA] via-[#3B82F6] to-[#0EA5E9]',
    badge: 'bg-gradient-to-r from-[#2563EB] to-[#0369A1] text-white shadow-[0_6px_16px_-4px_rgba(14,165,233,0.5)]',
    card: 'border-sky-200/80 bg-gradient-to-b from-[#F0F9FF]/95 via-white to-[#E0F2FE]/65 shadow-[0_18px_42px_-16px_rgba(14,165,233,0.22),inset_0_2px_0_#fff]',
    checkBg: 'bg-sky-500/15 text-sky-600 border border-sky-200',
    ctaDew: 'dew-btn-white text-slate-900 border border-slate-200/90 hover:border-sky-300',
    ctaCenter: 'rounded-full border border-sky-200 bg-white text-sky-800 shadow-sm hover:bg-sky-50',
  },
  emerald: {
    topBar: 'bg-gradient-to-r from-[#F87171] via-red-600 to-red-800',
    badge: 'bg-gradient-to-r from-red-600 to-red-800 text-white shadow-[0_6px_16px_-4px_rgba(166,30,30,0.32)]',
    card: 'border-red-500 ring-2 ring-red-500/15 bg-white shadow-lg',
    checkBg: 'bg-gradient-to-b from-[#F87171] to-red-700 text-white shadow-xs',
    pillActive: 'bg-gradient-to-r from-red-600 to-red-800 text-white shadow-sm',
    ctaDew: 'dew-btn-primary text-white',
    ctaCenter: 'rounded-full bg-gradient-to-r from-red-600 to-red-800 text-white shadow-md hover:brightness-105',
  },
  amber: {
    topBar: 'bg-gradient-to-r from-[#FBBF24] via-[#F59E0B] to-[#EA580C]',
    badge: 'bg-gradient-to-r from-[#B45309] to-[#C2410C] text-white shadow-[0_6px_16px_-4px_rgba(245,158,11,0.5)]',
    card: 'border-amber-200/90 bg-gradient-to-b from-[#FFFBEB]/95 via-white to-[#FEF3C7]/65 shadow-[0_18px_42px_-16px_rgba(245,158,11,0.22),inset_0_2px_0_#fff]',
    checkBg: 'bg-gradient-to-b from-[#FBBF24] to-[#EA580C] text-white shadow-xs',
    pillActive: 'bg-gradient-to-r from-[#B45309] to-[#C2410C] text-white shadow-sm',
    ctaDew: 'dew-btn-orange text-white',
    ctaCenter: 'rounded-full bg-gradient-to-r from-[#B45309] to-[#C2410C] text-white shadow-md hover:brightness-105',
  },
};

/**
 * Màn hình / Modal Mua 3 Gói Hỏi AI Không Giới Hạn (5 mốc: 1 ngày, 1/3 tháng, 6/12 tháng).
 * Áp dụng chung cho cả Học viên GiaSuTinHoc24h (style Giọt Nước 3D) & Học viên Trung tâm (style Trung tâm).
 */
export default function AIPackagesView({
  inModal = false,
  initialGroup = null,
  onClose = null,
  user = null,
}) {
  const { language, tr } = useLanguage();
  const { currentUser } = useData() || {};
  const effectiveUser = user || currentUser || null;
  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount(effectiveUser);
  const themeAttr = getGiaSuTinHoc24hThemeAttr(effectiveUser);

  const {
    aiQuotaPercent,
    aiPlan,
    isPaidUnlimited,
    refresh,
  } = useAIQuota();

  const currentPlanId = isPaidUnlimited ? String(aiPlan?.plan || '').trim().toLowerCase() : '';
  const currentPlanRank = currentPlanId ? (PLAN_RANK[currentPlanId] || 0) : (isPaidUnlimited ? 99 : 0);
  const currentPlanObj = currentPlanId ? AI_PACKAGES[currentPlanId] : null;

  const [selectedStandardPlan, setSelectedStandardPlan] = useState('3m');
  const [selectedLongTermPlan, setSelectedLongTermPlan] = useState('12m');
  const [checkoutPackage, setCheckoutPackage] = useState(null);
  const [livePolicyByPlan, setLivePolicyByPlan] = useState(null);

  useEffect(() => {
    if (inModal) refresh(true);
  }, [inModal, refresh]);

  // Popup phải nằm trọn trong màn hình: cửa sổ thấp hơn nội dung thì thu nhỏ vừa đủ.
  const fitRef = useRef(null);
  useLayoutEffect(() => {
    if (!inModal) return undefined;
    const fit = () => {
      const el = fitRef.current;
      if (!el?.parentElement) return;
      el.style.zoom = '';
      const box = window.getComputedStyle(el.parentElement);
      const frame = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']
        .reduce((sum, key) => sum + (parseFloat(box[key]) || 0), 0);
      const room = window.innerHeight - 16 - frame;
      const need = el.scrollHeight;
      if (need > room) el.style.zoom = String(Math.max(0.7, room / need));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  });

  useEffect(() => {
    let active = true;
    aiSupportAPI.getPackages?.()
      .then((res) => {
        if (!active) return;
        const tiers = res?.data?.planModelPolicy;
        if (tiers && typeof tiers === 'object') {
          setLivePolicyByPlan(tiers);
        }
      })
      .catch(() => { /* keep static fallback benefits */ });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (currentPlanId === '1m' || currentPlanId === '3m') {
      setSelectedStandardPlan(currentPlanId);
    } else if (currentPlanId === '6m' || currentPlanId === '12m') {
      setSelectedLongTermPlan(currentPlanId);
    }
  }, [currentPlanId]);

  useEffect(() => {
    if (initialGroup === 'standard' && currentPlanId !== '1m' && currentPlanId !== '3m') {
      setSelectedStandardPlan('3m');
    } else if (initialGroup === 'longterm' && currentPlanId !== '6m' && currentPlanId !== '12m') {
      setSelectedLongTermPlan('12m');
    }
  }, [initialGroup, currentPlanId]);

  const expiryText = useMemo(() => formatAiPlanExpiry(aiPlan?.expiresAt), [aiPlan?.expiresAt]);
  const formatPrice = (value) => (
    language === 'en'
      ? `${Math.round(Number(value) || 0).toLocaleString('en-US')} VND`
      : formatAiPackagePrice(value)
  );

  const statusBadgeClass = aiQuotaPercent <= 0
    ? 'bg-gradient-to-r from-[#EF4444] to-[#F97316] text-white shadow-sm'
    : aiQuotaPercent <= 20
      ? 'bg-gradient-to-r from-[#B45309] to-[#C2410C] text-white shadow-sm'
      : 'bg-emerald-700 text-white shadow-sm';

  const getActivePlanForCard = (card) => {
    if (card.key === 'standard') return AI_PACKAGES[selectedStandardPlan] || AI_PACKAGES['3m'];
    if (card.key === 'longterm') return AI_PACKAGES[selectedLongTermPlan] || AI_PACKAGES['12m'];
    return AI_PACKAGES['1d'];
  };

  return (
    <div
      data-theme={themeAttr}
      className={`relative ${
        inModal
          ? 'max-h-[calc(100dvh-16px)] overflow-x-hidden overflow-y-auto rounded-2xl sm:rounded-[24px] border border-white/90 bg-[#F8FAFC] p-3 sm:p-4 shadow-2xl'
          : 'overflow-hidden min-h-[calc(100dvh-5rem)] rounded-[28px] bg-[#F8FAFC] px-4 py-8 sm:px-8 sm:py-10'
      }`}
    >
      {/* Giọt nước 3D trang trí cho GiaSuTinHoc24h */}
      {isGiaSuTinHoc24h ? (
        <>
          <span
            aria-hidden="true"
            className="dew-water-orb pointer-events-none absolute top-10 left-8 hidden h-12 w-12 opacity-60 lg:block"
          />
          <span
            aria-hidden="true"
            className="dew-water-orb pointer-events-none absolute top-20 right-10 hidden h-14 w-14 opacity-55 lg:block"
          />
          <span
            aria-hidden="true"
            className="dew-water-orb pointer-events-none absolute bottom-10 left-16 hidden h-10 w-10 opacity-50 lg:block"
          />
        </>
      ) : null}

      {inModal && onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label={tr('Đóng bảng gói Hỏi AI Không Giới Hạn')}
          className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/90 bg-white/90 text-slate-600 shadow-sm transition hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <X size={16} />
        </button>
      ) : null}

      <div ref={fitRef}>
      {/* Header */}
      <div className={`relative z-10 mx-auto max-w-3xl text-center ${inModal ? 'space-y-1.5 px-8' : 'space-y-3.5'}`}>
        <div className={`inline-flex items-center gap-1.5 rounded-full border border-slate-200/70 bg-white/90 font-extrabold text-slate-700 shadow-[0_6px_18px_-6px_rgba(15,23,42,0.12),inset_0_1px_0_#fff] backdrop-blur-md ${inModal ? 'px-3 py-0.5 text-[10.5px] max-md:hidden' : 'px-4 py-1.5 text-xs'}`}>
          <Sparkles size={inModal ? 12 : 13} className="text-slate-700" />
          <span>{tr('Áp dụng cho tất cả tài khoản GiaSuTinHoc24h')}</span>
        </div>

        <h1 className={`font-black tracking-tight text-slate-900 ${inModal ? 'text-lg leading-tight md:text-[22px]' : 'text-2xl sm:text-4xl'}`}>
          {tr('Nâng cấp gói')}{' '}
          <span className="relative inline-block text-slate-900">
            {tr('Hỏi AI Không Giới Hạn')}
            <svg
              aria-hidden="true"
              viewBox="0 0 260 14"
              fill="none"
              preserveAspectRatio={inModal ? 'none' : undefined}
              className={`pointer-events-none -mt-1 w-full ${inModal ? 'h-2' : ''}`}
            >
              <path
                d="M4 9.5C68 2.5 188 1.5 256 9"
                stroke="#F59E0B"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
            </svg>
          </span>
        </h1>

        {/* Thanh trạng thái dung lượng hiện tại */}
        <div className={inModal ? 'flex flex-wrap items-center justify-center gap-x-2 gap-y-1' : 'contents'}>
        <div className={`inline-flex flex-wrap items-center justify-center rounded-full border border-slate-200/70 bg-white/90 shadow-[0_10px_24px_-10px_rgba(15,23,42,0.15),inset_0_2px_0_#fff] backdrop-blur-xl ${inModal ? 'gap-2 px-3 py-0.5' : 'gap-2.5 px-4 py-2'}`}>
          {isPaidUnlimited ? (
            <>
              <span className={`font-bold text-slate-700 ${inModal ? 'text-[11.5px] sm:text-xs' : 'text-xs sm:text-sm'}`}>
                {tr('Trạng thái Hỏi AI:')}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#B45309] to-[#C2410C] px-3 py-0.5 text-xs font-extrabold text-white shadow-xs">
                <InfinityIcon size={13} />
                {tr('Không giới hạn')}{expiryText ? ` · ${language === 'en' ? 'Expires' : tr('Hạn đến')} ${expiryText}` : ''}
              </span>
            </>
          ) : (
            <>
              <span className={`font-bold text-slate-700 ${inModal ? 'text-[11.5px] sm:text-xs' : 'text-xs sm:text-sm'}`}>
                {tr('Dung lượng hỏi AI hiện tại:')}
              </span>
              <span className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-extrabold tabular-nums ${statusBadgeClass}`}>
                {tr(`${aiQuotaPercent}% còn lại`)}
              </span>
            </>
          )}
        </div>

        <p className={`font-medium text-slate-600 ${inModal ? 'text-[11.5px] sm:text-xs' : 'text-xs sm:text-sm'}`}>
          {tr(isPaidUnlimited
            ? (currentPlanId === '12m' || !currentPlanId
              ? `Bạn đang sử dụng ${currentPlanObj?.name || 'Gói Hỏi AI Không Giới Hạn'}${expiryText ? ` (hạn đến ${expiryText})` : ''}.`
              : `Bạn đang sử dụng ${currentPlanObj?.name || 'Gói Không Giới Hạn'}${expiryText ? ` (hạn đến ${expiryText})` : ''}. Bạn có thể nâng cấp lên gói dài hạn hơn bất kỳ lúc nào.`)
            : aiQuotaPercent <= 0
              ? 'Hết dung lượng miễn phí - chọn gói bên dưới để hỏi AI không giới hạn.'
              : 'Chọn gói bên dưới để hỏi AI không giới hạn mỗi ngày trên cả Web & Mobile.')}
        </p>
        </div>
      </div>

      {/* Lưới 3 thẻ gói cân đối */}
      <div className={`relative z-10 mx-auto grid grid-cols-1 ${inModal ? 'max-w-6xl md:grid-cols-3 md:items-stretch mt-2.5 gap-2 md:gap-3' : 'max-w-xl xl:max-w-6xl xl:grid-cols-3 xl:items-stretch mt-7 gap-6'}`}>
        {AI_PACKAGE_CARDS.map((card) => {
          const style = ACCENT_STYLES[card.accent];
          const activePlan = getActivePlanForCard(card);
          const hasToggle = card.options.length > 1;
          const selectedId = activePlan.id;
          const hasDiscount = Number(activePlan.originalPrice) > Number(activePlan.price);
          const isHighlightedGroup = initialGroup && initialGroup === card.key;
          const isCurrentPlan = Boolean(isPaidUnlimited && (activePlan.id === currentPlanId || !currentPlanId));
          const isLowerThanCurrent = Boolean(
            isPaidUnlimited
            && !isCurrentPlan
            && currentPlanRank > 0
            && (PLAN_RANK[activePlan.id] || 0) < currentPlanRank,
          );
          const isDisabled = isCurrentPlan || isLowerThanCurrent;

          return (
            <div
              key={card.key}
              className={`dew-card relative flex flex-col justify-between overflow-hidden border backdrop-blur-xl transition-transform duration-200 ${
                inModal ? 'rounded-[18px]' : 'rounded-[28px]'
              } ${style.card} ${
                isHighlightedGroup ? 'ring-2 ring-slate-900 -translate-y-0.5' : ''
              }`}
            >
              {/* Thanh accent trên cùng */}
              <div className={`${inModal ? 'h-1' : 'h-2'} w-full ${style.topBar}`} />

              {/* Pill nhãn gói nổi ở top giữa */}
              <div className={`flex justify-center ${inModal ? 'pt-2 max-md:absolute max-md:right-3 max-md:top-1' : 'pt-4'}`}>
                <span className={`inline-flex items-center rounded-full font-black tracking-wide ${inModal ? 'px-3.5 py-0.5 text-[10.5px]' : 'px-4 py-1 text-[11px]'} ${style.badge}`}>
                  {tr(card.badge)}
                </span>
              </div>

              <div className={`flex flex-1 flex-col justify-between text-center ${inModal ? 'px-3 pb-3 pt-1.5 space-y-2' : 'p-6 pt-4 space-y-5'}`}>
                <div className={inModal ? 'space-y-1.5 max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:gap-x-2 max-md:space-y-0' : 'space-y-3.5'}>
                  <h2 className={`font-black text-slate-900 ${inModal ? 'text-[15px] md:text-base max-md:col-span-2 max-md:text-left' : 'text-xl sm:text-2xl'}`}>
                    {tr(card.title)}
                  </h2>

                  {/* Toggle 2 pill ngay trong thẻ (cho Tiêu Chuẩn 1/3 tháng và Dài Hạn 6/12 tháng) */}
                  {hasToggle ? (
                    <div className={`mx-auto inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-white/90 shadow-inner ${inModal ? 'p-0.5 max-md:col-start-2 max-md:row-start-2 max-md:mx-0' : 'p-1'}`}>
                      {card.options.map((optId) => {
                        const opt = AI_PACKAGES[optId];
                        const isActive = selectedId === optId;
                        return (
                          <button
                            key={optId}
                            type="button"
                            onClick={() => {
                              if (card.key === 'standard') setSelectedStandardPlan(optId);
                              if (card.key === 'longterm') setSelectedLongTermPlan(optId);
                            }}
                            className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full font-extrabold transition cursor-pointer ${
                              inModal ? 'px-2.5 py-0.5 text-[11px]' : 'px-4 py-1 text-xs'
                            } ${
                              isActive
                                ? style.pillActive
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {isPaidUnlimited && optId === currentPlanId ? <Check size={11} strokeWidth={3} /> : null}
                            <span>{tr(opt.shortLabel)}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {/* Giá động + Nhãn tiết kiệm */}
                  <div className={inModal ? 'space-y-0.5 max-md:col-start-1 max-md:row-start-2' : 'space-y-1'}>
                    <div className={`flex flex-nowrap items-baseline gap-1.5 whitespace-nowrap ${inModal ? 'justify-center max-md:justify-start' : 'justify-center'}`}>
                      <span className={`font-black text-slate-900 tabular-nums ${inModal ? 'text-xl' : 'text-2xl sm:text-[26px]'}`}>
                        {formatPrice(activePlan.price)}
                      </span>
                      <span className="text-xs font-bold text-slate-500">
                        / {tr(activePlan.durationLabel)}
                      </span>
                    </div>
                    <div className={`flex items-center gap-2 ${inModal ? 'min-h-[18px] justify-center max-md:justify-start' : 'min-h-[22px] justify-center'}`}>
                      {hasDiscount ? (
                        <span className="text-xs font-semibold text-slate-400 line-through tabular-nums">
                          {formatPrice(activePlan.originalPrice)}
                        </span>
                      ) : null}
                      {activePlan.savingsLabel ? (
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10.5px] font-extrabold text-amber-800">
                          {tr(activePlan.savingsLabel)}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <p className={`font-semibold text-slate-600 ${inModal ? 'text-[11px] leading-snug max-md:hidden' : 'text-xs leading-relaxed'}`}>
                    {tr(activePlan.subtitle || card.subtitle)}
                  </p>

                  {/* Quyền lợi */}
                  <ul className={`text-left ${inModal ? 'space-y-1 leading-snug max-md:hidden' : 'space-y-2.5 pt-2'}`}>
                    {(() => {
                      const tierCfg = livePolicyByPlan?.[activePlan.id];
                      const dynamicBenefits = tierCfg ? [
                        activePlan.id === '1d'
                          ? 'Hỏi đáp văn bản không giới hạn 24 giờ'
                          : tierCfg.allow38Fallback
                            ? 'Hỏi đáp văn bản không giới hạn · Ưu tiên phản hồi nhanh'
                            : 'Hỏi đáp văn bản không giới hạn mỗi ngày',
                        `${tierCfg.standardDailyLimit} lượt giải bài nâng cao & đọc ảnh/ngày (tối đa ${tierCfg.imageDailyLimit} ảnh)`,
                        Number(tierCfg.fileProDailyLimit) > 0
                          ? `${tierCfg.fileProDailyLimit} lượt phân tích file chuyên sâu + ${tierCfg.fileFlashDailyLimit} lượt giải file nhanh/ngày`
                          : `${tierCfg.fileFlashDailyLimit} lượt giải file bài tập/ngày (Word, Excel, PDF)`,
                      ] : (activePlan.benefits || card.benefits);
                      return dynamicBenefits;
                    })().map((benefit) => (
                      <li key={benefit} className={`flex items-start font-semibold text-slate-700 ${inModal ? 'gap-1.5 text-[11px]' : 'gap-2.5 text-xs sm:text-[13px]'}`}>
                        <span className={`mt-0.5 flex shrink-0 items-center justify-center rounded-full ${inModal ? 'h-4 w-4' : 'h-5 w-5'} ${style.checkBg}`}>
                          <Check size={inModal ? 10 : 12} strokeWidth={3} />
                        </span>
                        <span>{tr(benefit)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Nút CTA */}
                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    if (!isDisabled) setCheckoutPackage(activePlan);
                  }}
                  className={
                    isCurrentPlan
                      ? `flex w-full items-center justify-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/95 font-extrabold text-emerald-700 cursor-not-allowed opacity-90 shadow-none ${inModal ? 'py-2 text-xs' : 'py-3.5 text-sm'}`
                      : isLowerThanCurrent
                        ? `flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-slate-100 font-bold text-slate-400 cursor-not-allowed shadow-none ${inModal ? 'py-2 text-xs' : 'py-3.5 text-sm'}`
                        : `${isGiaSuTinHoc24h ? style.ctaDew : style.ctaCenter} flex w-full items-center justify-center gap-2 px-3 font-extrabold transition cursor-pointer ${inModal ? 'py-2 text-xs' : 'py-3.5 text-sm'}`
                  }
                >
                  {isCurrentPlan ? (
                    <>
                      <Check size={15} strokeWidth={3} />
                      <span>{tr('Đang sử dụng')}</span>
                    </>
                  ) : isLowerThanCurrent ? (
                    <span>{tr('Đã gồm trong gói hiện tại')}</span>
                  ) : (
                    <>
                      <span>
                        {isPaidUnlimited
                          ? tr(`Nâng cấp gói ${activePlan.shortLabel}`)
                          : tr(activePlan.ctaLabel.replace(/\s*→$/, ''))}
                      </span>
                      <CtaArrowBadge size="sm" tone="solid" />
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer note */}
      <div className={`relative z-10 text-center ${inModal ? 'mt-2 space-y-0.5 leading-snug' : 'mt-6 space-y-1.5'}`}>
        <p className={`font-medium text-slate-500 ${inModal ? 'text-[10px]' : 'text-[11.5px]'}`}>
          {tr('Lưu ý sử dụng: Khi dùng hết lượt giải chuyên sâu trong ngày, Trợ lý AI vẫn tiếp tục hỗ trợ hỏi đáp văn bản không gián đoạn và làm mới hạn mức vào 00:00 mỗi ngày.')}
        </p>
        <p className={`font-semibold text-slate-500 ${inModal ? 'text-[10.5px]' : 'text-xs'}`}>
          {tr('Kích hoạt tự động qua VietQR trong 1–3 phút · Dùng chung trên Web & Mobile · Hỗ trợ:')}{' '}
          <a href="tel:0984623486" className="font-extrabold text-slate-900 hover:underline">
            0984 623 486
          </a>
        </p>
      </div>
      </div>

      {/* Modal VietQR chung với CourseEnrollmentModal */}
      <CourseEnrollmentModal
        open={Boolean(checkoutPackage)}
        aiPackage={checkoutPackage}
        user={effectiveUser}
        onClose={() => setCheckoutPackage(null)}
        onActivated={() => {
          refresh(true);
        }}
        onStartAskAi={() => {
          setCheckoutPackage(null);
          onClose?.();
          window.setTimeout(() => {
            window.dispatchEvent(new CustomEvent('cms:open-command-palette'));
          }, 120);
        }}
      />
    </div>
  );
}
