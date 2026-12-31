import { useCallback, useEffect, useId, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Check, Clock, Flame, Loader2, Lock, Shield, X } from 'lucide-react';
import {
  XP_SHOP_BOOST_ITEMS,
  canAffordShopItem,
  getDoubleXpRemainingSeconds,
} from '../../../../../shared/dailyPractice/xpShopCatalog.mjs';
import {
  DEFAULT_GIASUTINHOC24H_MASCOT_ID,
  DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE,
  GIASUTINHOC24H_MASCOTS,
  getGiaSuTinHoc24hMascotById,
  normalizeGiaSuTinHoc24hMascotId,
  normalizeOwnedGiaSuTinHoc24hMascotIds,
} from '../../../constants/giaSuTinHoc24hMascots';
import dailyPracticeApi from '../../../services/dailyPracticeApi';
import { setGiaSuTinHoc24hMascotState, useGiaSuTinHoc24hMascotState } from '../../../utils/dewMascotAccessory';
import { dewSound } from '../../../utils/dewSound';
import { isGiaSuTinHoc24hAccount } from '../../../utils/giaSuTinHoc24hTheme';
import { useToast } from '../../../utils/useToast';
import GiaSuTinHoc24hMascotAvatar from './GiaSuTinHoc24hMascotAvatar';

function formatCountdown(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function WaterDropGoldIcon({ className = '' }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `dew-gold-drop-${uid}`;
  return (
    <svg width="20" height="22" viewBox="0 0 24 26" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="12" y1="2" x2="12" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.5C12 2.5 4.5 11.2 4.5 16.5C4.5 20.6 7.8 24 12 24C16.2 24 19.5 20.6 19.5 16.5C19.5 11.2 12 2.5 12 2.5Z"
        fill={`url(#${gradId})`}
        stroke="#FFFBEB"
        strokeWidth="1.5"
      />
      <ellipse cx="9.2" cy="14.5" rx="1.8" ry="3.4" transform="rotate(-18 9.2 14.5)" fill="#FFFFFF" fillOpacity="0.65" />
    </svg>
  );
}

function BoostArtwork3D({ itemId }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const g1 = `dew-boost-1-${uid}`;
  const g2 = `dew-boost-2-${uid}`;

  if (itemId === 'ice_shield') {
    return (
      <svg width="74" height="78" viewBox="0 0 74 78" fill="none" className="drop-shadow-[0_10px_18px_rgba(14,165,233,0.3)]" aria-hidden="true">
        <defs>
          <linearGradient id={g1} x1="14" y1="8" x2="60" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="50%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
          <linearGradient id={g2} x1="22" y1="16" x2="54" y2="62" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#7DD3FC" />
          </linearGradient>
        </defs>
        <path d="M37 8L62 18V40C62 56.5 51.2 69 37 74C22.8 69 12 56.5 12 40V18L37 8Z" fill={`url(#${g1})`} stroke="#FFFFFF" strokeWidth="2.5" strokeLinejoin="round" />
        <path d="M37 15L55 22.5V40C55 52.8 46.8 62.6 37 66.8C27.2 62.6 19 52.8 19 40V22.5L37 15Z" fill={`url(#${g2})`} fillOpacity="0.72" />
        <ellipse cx="29" cy="28" rx="5.5" ry="2.5" transform="rotate(-24 29 28)" fill="#FFFFFF" fillOpacity="0.8" />
      </svg>
    );
  }

  if (itemId === 'double_xp_15m') {
    return (
      <svg width="74" height="78" viewBox="0 0 74 78" fill="none" className="drop-shadow-[0_10px_18px_rgba(245,158,11,0.32)]" aria-hidden="true">
        <defs>
          <linearGradient id={g1} x1="20" y1="22" x2="56" y2="72" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <linearGradient id={g2} x1="28" y1="6" x2="46" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>
        </defs>
        <rect x="29" y="8" width="16" height="9" rx="3" fill={`url(#${g2})`} stroke="#FFFFFF" strokeWidth="1.5" />
        <rect x="25" y="16" width="24" height="6" rx="3" fill="#E2E8F0" stroke="#FFFFFF" strokeWidth="1.5" />
        <circle cx="37" cy="48" r="22" fill="#FFFBEB" stroke="#FFFFFF" strokeWidth="2.5" />
        <circle cx="37" cy="49" r="18" fill={`url(#${g1})`} />
        <text x="37" y="54" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="900" fontFamily="sans-serif">XP</text>
        <ellipse cx="28" cy="40" rx="4.5" ry="2.2" transform="rotate(-30 28 40)" fill="#FFFFFF" fillOpacity="0.6" />
      </svg>
    );
  }

  return (
    <svg width="74" height="78" viewBox="0 0 74 78" fill="none" className="drop-shadow-[0_10px_18px_rgba(249,115,22,0.32)]" aria-hidden="true">
      <defs>
        <linearGradient id={g1} x1="37" y1="8" x2="37" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="50%" stopColor="#FB923C" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id={g2} x1="37" y1="30" x2="37" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDA4AF" />
          <stop offset="100%" stopColor="#E11D48" />
        </linearGradient>
      </defs>
      <path
        d="M39 9C39 9 47 18.5 46.5 27C50.5 23.5 53 19.5 53 19.5C59 27.5 60.5 37 59 46C57.2 59.5 48 69 37 69C25 69 15 59 15 46C15 33.5 23 23 32.5 16.5C32.5 16.5 31 24 35.5 27.5C34.5 19.5 36.5 13 39 9Z"
        fill={`url(#${g1})`}
        stroke="#FED7AA"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M37 59C37 59 26 52 26 43.5C26 39.2 29.4 36 33.2 36C35.3 36 36.4 37.2 37 38.6C37.6 37.2 38.7 36 40.8 36C44.6 36 48 39.2 48 43.5C48 52 37 59 37 59Z"
        fill={`url(#${g2})`}
        stroke="#FFFFFF"
        strokeWidth="1.4"
      />
    </svg>
  );
}

const ACCENT_TOP_BAR = {
  ice: 'from-[#38BDF8] to-[#0EA5E9]',
  amber: 'from-[#FBBF24] to-[#F59E0B]',
  emerald: 'from-[#1E293B] to-[#0F172A]',
};

const ACCENT_BTN = {
  ice: 'dew-btn-primary',
  amber: 'dew-btn-orange',
  emerald: 'dew-btn-primary',
};

/**
 * Cửa hàng Đổi XP GiaSuTinHoc24h - Đổi vật phẩm hỗ trợ & bộ 6 phụ kiện Mascot tĩnh bằng studyXpTotal.
 */
export default function GiaSuTinHoc24hXPShop() {
  const navigate = useNavigate();
  const toast = useToast();
  const isGiaSuTinHoc24h = isGiaSuTinHoc24hAccount();
  const localMascotState = useGiaSuTinHoc24hMascotState();

  const [shop, setShop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [doubleXpSec, setDoubleXpSec] = useState(0);
  const [confirmMascot, setConfirmMascot] = useState(null);
  const [imgFallbackIds, setImgFallbackIds] = useState({});

  const loadShop = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await dailyPracticeApi.student.shop();
      setShop(data);
      setDoubleXpSec(getDoubleXpRemainingSeconds(data?.doubleXpUntil));
    } catch (err) {
      toast.error(err?.message || 'Không tải được Cửa hàng Đổi XP');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void loadShop();
    return undefined;
  }, [loadShop]);

  useEffect(() => {
    setDoubleXpSec(getDoubleXpRemainingSeconds(shop?.doubleXpUntil));
    if (!shop?.doubleXpUntil) return undefined;
    const timer = window.setInterval(() => {
      setDoubleXpSec(getDoubleXpRemainingSeconds(shop.doubleXpUntil));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [shop?.doubleXpUntil]);

  const userXP = Math.max(0, Number(shop?.userXP ?? shop?.studyXpTotal) || 0);
  const streakFreezeCount = Math.max(0, Number(shop?.streakFreezeCount) || 0);
  const ownedMascotIds = normalizeOwnedGiaSuTinHoc24hMascotIds(
    shop?.ownedMascotIds ?? shop?.ownedMascotAccessories ?? localMascotState.ownedMascotIds,
  );
  const ownedSet = new Set(ownedMascotIds);
  const candidateEquipped = normalizeGiaSuTinHoc24hMascotId(
    shop?.equippedMascotId ?? shop?.equippedMascotAccessory ?? localMascotState.equippedMascotId,
  );
  const equippedMascotId = ownedSet.has(candidateEquipped)
    ? candidateEquipped
    : DEFAULT_GIASUTINHOC24H_MASCOT_ID;
  const canRecoverStreak = Boolean(shop?.canRecoverStreak);
  const recoverableStreakDays = Math.max(0, Number(shop?.recoverableStreakDays) || 0);

  const handleRedeemBoost = async (item) => {
    if (busyId || !canAffordShopItem(userXP, item)) return;
    setBusyId(item.id);
    try {
      const data = await dailyPracticeApi.student.redeemShopItem(item.id);
      setShop(data);
      dewSound.complete();
      toast.success(`Đã mở khóa ${item.name}`, 2800);
    } catch (err) {
      toast.error(err?.message || 'Không thể đổi vật phẩm lúc này');
    } finally {
      setBusyId('');
    }
  };

  const unlockMascot = async (id) => {
    const item = getGiaSuTinHoc24hMascotById(id);
    if (!item || item.isDefault || ownedSet.has(item.id)) return;
    if (busyId || userXP < item.xpCost) return;
    setBusyId(item.id);
    try {
      const data = await dailyPracticeApi.student.redeemShopItem(item.id);
      setShop(data);
      setGiaSuTinHoc24hMascotState({
        ownedMascotIds: data?.ownedMascotIds ?? data?.ownedMascotAccessories ?? [...ownedMascotIds, item.id],
        equippedMascotId: data?.equippedMascotId ?? data?.equippedMascotAccessory ?? item.id,
      });
      dewSound.complete();
      toast.success(`Đã mở khóa ${item.name}`, 2800);
    } catch (err) {
      toast.error(err?.message || 'Không thể mở khóa phụ kiện lúc này');
    } finally {
      setBusyId('');
    }
  };

  const equipMascot = async (id) => {
    const targetId = normalizeGiaSuTinHoc24hMascotId(id);
    if (busyId || !ownedSet.has(targetId) || equippedMascotId === targetId) return;
    const item = getGiaSuTinHoc24hMascotById(targetId);
    setBusyId(`equip:${targetId}`);
    try {
      const data = await dailyPracticeApi.student.equipMascotAccessory(targetId);
      setShop(data);
      setGiaSuTinHoc24hMascotState({
        ownedMascotIds: data?.ownedMascotIds ?? data?.ownedMascotAccessories ?? ownedMascotIds,
        equippedMascotId: data?.equippedMascotId ?? data?.equippedMascotAccessory ?? targetId,
      });
      dewSound.tap();
      toast.success(`Đã trang bị ${item.name}`, 2200);
    } catch (err) {
      toast.error(err?.message || 'Không thể trang bị phụ kiện');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div
      data-theme="giasutinhoc24h"
      data-account-type={isGiaSuTinHoc24h ? 'dewskill' : 'center'}
      className="dew-student-theme dew-page-bg relative min-h-[calc(100dvh-2rem)] overflow-hidden rounded-2xl px-4 py-5 sm:px-6 sm:py-7 lg:min-h-0 lg:overflow-visible lg:rounded-none lg:px-0 lg:py-0 lg:!bg-none lg:!bg-transparent"
    >
      {/* Giọt nước 3D nền */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="dew-water-orb -left-4 top-20 h-14 w-14 opacity-60" />
        <div className="dew-water-orb right-8 top-8 h-12 w-12 opacity-60" />
        <div className="dew-water-orb bottom-12 right-12 h-16 w-16 opacity-50" />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl lg:max-w-none space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                dewSound.tap();
                navigate(-1);
              }}
              aria-label="Quay lại"
              className="dew-btn-white inline-flex h-10 w-10 shrink-0 items-center justify-center !rounded-full text-slate-700 cursor-pointer"
            >
              <ArrowLeft size={18} />
            </button>
            <GiaSuTinHoc24hMascotAvatar size={56} mascotId={equippedMascotId} framed />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Cửa hàng Đổi XP
              </h1>
              <p className="text-xs font-semibold text-slate-500">
                Chỉ dùng XP tích lũy từ học tập · Không ảnh hưởng gói Hỗ trợ AI
              </p>
            </div>
          </div>

          <div
            data-xp-shop-balance={userXP}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-900 tabular-nums"
          >
            <WaterDropGoldIcon />
            <span>{userXP.toLocaleString('vi-VN')} XP hiện có</span>
          </div>
        </header>

        {loading && !shop ? (
          <div className="dew-card flex items-center justify-center gap-2.5 p-10 text-sm font-bold text-slate-600">
            <Loader2 size={18} className="animate-spin text-slate-600" />
            <span>Đang mở Cửa hàng Đổi XP...</span>
          </div>
        ) : (
          <>
            {/* Nhóm 1: VẬT PHẨM HỖ TRỢ HỌC TẬP */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                  VẬT PHẨM HỖ TRỢ HỌC TẬP
                </h2>
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tabular-nums">
                  {streakFreezeCount > 0 ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-sky-700">
                      <Shield size={12} strokeWidth={2} aria-hidden="true" /> Đang có {streakFreezeCount} Khiên Giọt Băng
                    </span>
                  ) : null}
                  {doubleXpSec > 0 ? (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-amber-800 tabular-nums">
                      <Clock size={12} strokeWidth={2} aria-hidden="true" /> Nhân đôi XP còn {formatCountdown(doubleXpSec)}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:gap-5">
                {XP_SHOP_BOOST_ITEMS.map((item) => {
                  const affordable = canAffordShopItem(userXP, item);
                  const isBusy = busyId === item.id;
                  const recoveryBlocked = item.id === 'streak_recovery' && !canRecoverStreak;
                  const disabled = isBusy || !affordable || recoveryBlocked;
                  const topBar = ACCENT_TOP_BAR[item.accent] || ACCENT_TOP_BAR.ice;
                  const btnClass = ACCENT_BTN[item.accent] || 'dew-btn-primary';

                  return (
                    <article
                      key={item.id}
                      className="dew-card relative flex flex-col items-center overflow-hidden rounded-2xl p-5 text-center"
                    >
                      <div className={`pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${topBar}`} aria-hidden="true" />

                      <div className="my-2 flex h-24 items-center justify-center">
                        <BoostArtwork3D itemId={item.id} />
                      </div>

                      <h3 className="text-base font-bold text-slate-900">
                        {item.name}
                      </h3>
                      <p className="mt-1 min-h-[2.25rem] text-xs font-medium leading-relaxed text-slate-500 tabular-nums">
                        {item.id === 'streak_recovery' && canRecoverStreak
                          ? `Cứu ngay chuỗi ${recoverableStreakDays} ngày vừa đứt`
                          : item.description}
                      </p>

                      {item.id === 'ice_shield' && streakFreezeCount > 0 ? (
                        <span className="mb-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-700 tabular-nums">
                          Đang giữ: {streakFreezeCount} khiên
                        </span>
                      ) : item.id === 'double_xp_15m' && doubleXpSec > 0 ? (
                        <span className="mb-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 tabular-nums">
                          Đang bật · {formatCountdown(doubleXpSec)}
                        </span>
                      ) : item.id === 'streak_recovery' && !canRecoverStreak ? (
                        <span className="mb-2 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-800">
                          <Flame size={11} strokeWidth={2} aria-hidden="true" /> Chuỗi đang an toàn
                        </span>
                      ) : <span className="mb-2 h-5" aria-hidden="true" />}

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleRedeemBoost(item)}
                        className={
                          !affordable || recoveryBlocked
                            ? 'mt-auto inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-100/90 px-4 py-2.5 text-sm font-semibold tabular-nums text-slate-500 opacity-75 cursor-not-allowed'
                            : `mt-auto ${btnClass} inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap px-4 py-2.5 text-sm font-semibold tabular-nums active:translate-y-px cursor-pointer`
                        }
                      >
                        {isBusy ? (
                          <Loader2 size={15} strokeWidth={2} className="animate-spin" />
                        ) : !affordable ? (
                          <Lock size={14} strokeWidth={2} aria-hidden="true" />
                        ) : null}
                        <span>Đổi · {item.price} XP</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Nhóm 2: PHỤ KIỆN MASCOT DEWSKILL (6 bộ giọt nước 3D tĩnh) */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                  PHỤ KIỆN MASCOT GIASUTINHOC24H
                </h2>
                <span className="text-xs font-semibold text-slate-500 tabular-nums">
                  Đã sở hữu {ownedMascotIds.length}/{GIASUTINHOC24H_MASCOTS.length} mẫu
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
                {GIASUTINHOC24H_MASCOTS.map((item) => {
                  const owned = ownedSet.has(item.id);
                  const equipped = equippedMascotId === item.id;
                  const affordable = userXP >= item.xpCost;
                  const missingXp = Math.max(0, item.xpCost - userXP);
                  const isBusy = busyId === item.id || busyId === `equip:${item.id}`;
                  const imgSrc = imgFallbackIds[item.id] ? DEFAULT_GIASUTINHOC24H_MASCOT_IMAGE : item.image;

                  return (
                    <article
                      key={item.id}
                      data-mascot-card={item.id}
                      className={`dew-card flex items-center gap-3.5 rounded-2xl p-4 ${equipped ? 'ring-2 ring-slate-900/80' : ''
                        }`}
                    >
                      <div className="flex h-20 w-20 shrink-0 items-center justify-center sm:h-24 sm:w-24">
                        <img
                          src={imgSrc}
                          alt={item.name}
                          draggable={false}
                          onError={() => {
                            if (!imgFallbackIds[item.id]) {
                              setImgFallbackIds((prev) => ({ ...prev, [item.id]: true }));
                            }
                          }}
                          className="h-full w-full select-none object-contain drop-shadow-sm"
                        />
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div>
                          <h3 className="line-clamp-2 text-sm font-bold leading-snug text-slate-900">
                            {item.name}
                          </h3>
                          <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                            {item.category}
                          </p>
                        </div>

                        {equipped ? (
                          <span className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
                            <Check size={13} strokeWidth={2} aria-hidden="true" />
                            <span>Đang dùng</span>
                          </span>
                        ) : owned ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => equipMascot(item.id)}
                            className="dew-btn-primary inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs font-semibold active:translate-y-px cursor-pointer"
                          >
                            {isBusy ? <Loader2 size={13} strokeWidth={2} className="animate-spin" /> : null}
                            <span>Trang bị</span>
                          </button>
                        ) : affordable ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              dewSound.tap();
                              setConfirmMascot(item);
                            }}
                            className="dew-btn-primary inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap px-3 py-2 text-xs font-semibold tabular-nums active:translate-y-px cursor-pointer"
                          >
                            {isBusy ? <Loader2 size={13} strokeWidth={2} className="animate-spin" /> : null}
                            <span>Mở khóa · {item.xpCost} XP</span>
                          </button>
                        ) : (
                          <div className="space-y-1">
                            <button
                              type="button"
                              disabled
                              title={`Cần thêm ${missingXp.toLocaleString('vi-VN')} XP để mở khóa`}
                              className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-100/90 px-3 py-2 text-xs font-semibold tabular-nums text-slate-500 opacity-80 cursor-not-allowed"
                            >
                              <Lock size={12} strokeWidth={2} aria-hidden="true" />
                              <span>{item.xpCost} XP</span>
                            </button>
                            <p className="text-center text-[10.5px] font-semibold tabular-nums text-slate-500">
                              Cần thêm {missingXp.toLocaleString('vi-VN')} XP
                            </p>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </div>

      {/* Popup xác nhận đổi XP mở khóa phụ kiện Mascot */}
      {confirmMascot ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dew-mascot-unlock-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!busyId) setConfirmMascot(null);
          }}
        >
          <div
            className="dew-modal dew-modal-in relative w-full max-w-sm rounded-[20px] border border-slate-200 bg-white p-6 text-center shadow-lg"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setConfirmMascot(null)}
              disabled={Boolean(busyId)}
              aria-label="Đóng"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              <X size={15} strokeWidth={2} />
            </button>

            <div className="mx-auto flex h-24 w-24 items-center justify-center">
              <img
                src={confirmMascot.image}
                alt={confirmMascot.name}
                draggable={false}
                className="h-full w-full select-none object-contain drop-shadow-sm"
              />
            </div>

            <h3 id="dew-mascot-unlock-title" className="mt-4 text-lg font-bold text-slate-900">
              Xác nhận đổi XP
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 tabular-nums">
              Dùng <strong className="text-slate-900">{confirmMascot.xpCost} XP</strong> để mở khóa{' '}
              <strong className="text-slate-900">{confirmMascot.name}</strong> và trang bị ngay cho Mascot?
            </p>
            <p className="mt-2 text-xs font-semibold text-slate-500 tabular-nums">
              Còn lại sau khi đổi: {Math.max(0, userXP - confirmMascot.xpCost).toLocaleString('vi-VN')} XP
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={() => setConfirmMascot(null)}
                className="dew-btn-white inline-flex items-center justify-center whitespace-nowrap py-2.5 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(busyId)}
                onClick={async () => {
                  const targetId = confirmMascot.id;
                  await unlockMascot(targetId);
                  setConfirmMascot(null);
                }}
                className="dew-btn-primary inline-flex items-center justify-center gap-1.5 whitespace-nowrap py-2.5 text-xs font-extrabold cursor-pointer"
              >
                {busyId === confirmMascot.id ? <Loader2 size={13} className="animate-spin" /> : null}
                <span>Xác nhận · {confirmMascot.xpCost} XP</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
