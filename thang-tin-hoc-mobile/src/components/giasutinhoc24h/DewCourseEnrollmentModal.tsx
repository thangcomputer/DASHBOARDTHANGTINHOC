import { brandScale } from '../../theme/tokens';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  DeviceEventEmitter,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  ArrowRight,
  Check,
  Clock,
  Play,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../app/AuthContext';
import { navigationRef } from '../../navigation/navigationRef';
import { SOCKET_EVENTS } from '../../services/socketService';
import { getMobileBrandLogoUrl, peekCachedMobileBrandLogoUrl } from '../../services/webSettingsApi';
import { useIsGiaSuTinHoc24hAccount } from '../../utils/giaSuTinHoc24hTheme';
import { formatAiPlanExpiry, type AiPackageConfig, type AiPlanSummary } from '../../data/aiPackagesData';
import { emitAiPlanUpdated, emitAiQuotaUpdated } from '../../services/aiSupportApi';
import {
  cleanCourseShortTitle,
  formatPriceVnd,
  getCourseTimeRemaining,
  type GiaSuTinHoc24hClassItem,
} from '../../services/giaSuTinHoc24hClassApi';
import { dewColors, dewGradients, dewShadows } from '../../theme/giaSuTinHoc24hTokens';
import {
  fetchNativeStoreProducts,
  getNativeStoreBrand,
  purchaseViaNativeStore,
  restoreViaNativeStore,
  type NativeStoreProductInfo,
} from '../../services/nativeIapService';
import { resolveAiPackageStoreSku, resolveCourseStoreSku } from '../../services/storeSkuCatalog';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import { playDewNotificationSound } from '../../utils/dewNotificationSounds';
import { DewButton } from './DewButton';
import { DewGradientFill } from './DewGradientFill';
import { fixedColor } from '../../theme/darkAdapt';
import { useAppTheme } from '../../theme/ThemeContext';

/** Logo thương hiệu lấy theo cấu hình web, đổi logo trong quản trị là popup đổi theo. */
function useBrandLogo(isGiaSuTinHoc24h: boolean) {
  const brand = isGiaSuTinHoc24h ? 'dewskill' : 'center';
  const [url, setUrl] = useState(() => peekCachedMobileBrandLogoUrl(brand));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const load = (force: boolean) => {
      getMobileBrandLogoUrl(brand, force)
        .then((next) => {
          if (!active) return;
          setUrl(next);
          setFailed(false);
        })
        .catch(() => {});
    };
    load(false);
    const sub = DeviceEventEmitter.addListener(SOCKET_EVENTS.WEB_SETTINGS_UPDATED, () => load(true));
    return () => {
      active = false;
      sub.remove();
    };
  }, [brand]);

  const fallback = isGiaSuTinHoc24h
    ? require('../../../assets/logo.webp')
    : require('../../../assets/logo-lms.png');
  return {
    source: url && !failed ? { uri: url } : fallback,
    onError: () => setFailed(true),
    accessibilityLabel: isGiaSuTinHoc24h ? 'Logo GiaSuTinHoc24h' : 'Logo Thắng Tin Học',
  };
}

const BENEFITS = [
  'Mở toàn bộ bài giảng video & bài tập thực hành',
  'Lịch học trực tuyến & theo dõi tiến độ cùng giảng viên',
  'Chấm điểm tự động & đồng bộ trên mọi thiết bị',
];

const STORE_TERMS_URL =
  process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL || 'https://dashboard.giasutinhoc24h.com/terms-of-service';
const STORE_PRIVACY_URL =
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || 'https://dashboard.giasutinhoc24h.com/privacy-policy';

type ModalEntitlementPayload = {
  expiresAt?: string | null;
  durationMonths?: number;
  includesMeet?: boolean;
  aiPlan?: AiPlanSummary | null;
};

interface DewCourseEnrollmentModalProps {
  open: boolean;
  course?: GiaSuTinHoc24hClassItem | null;
  aiPackage?: AiPackageConfig | null;
  onClose: () => void;
  onActivated?: (payload?: { course?: GiaSuTinHoc24hClassItem | null; aiPackage?: AiPackageConfig | null; aiPlan?: AiPlanSummary | null }) => void;
  onEnterCourse?: (course: GiaSuTinHoc24hClassItem) => void;
  onStartAskAi?: () => void;
}

/**
 * Modal Đồng bộ quyền khóa học & Gói Hỏi AI chuẩn Apple App Store / Google Play.
 * Không chứa chuyển khoản ngân hàng, QR ngoài cửa hàng hay ô nhập mã kích hoạt.
 */
export function DewCourseEnrollmentModal({
  open,
  course = null,
  aiPackage = null,
  onClose,
  onActivated,
  onEnterCourse,
  onStartAskAi,
}: DewCourseEnrollmentModalProps) {
  const { refreshUser, refreshSubscription } = useAuth();
  const { width: windowWidth } = useWindowDimensions();
  const isTwoCol = windowWidth >= 740;

  const isAiPackageMode = Boolean(aiPackage);
  const aiPackageId = String(aiPackage?.id || '').trim().toLowerCase();
  const courseId = String(course?._id || course?.id || '').trim();
  const targetKey = isAiPackageMode ? `ai:${aiPackageId}` : courseId;

  const nativeIapActive = (Platform.OS === 'ios' || Platform.OS === 'android')
    && process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED === 'true';
  const companionReadOnly = !nativeIapActive;
  const storeBrand = getNativeStoreBrand();

  const storeSku = useMemo(() => (
    isAiPackageMode
      ? resolveAiPackageStoreSku(aiPackageId || '3m')
      : resolveCourseStoreSku(course)
  ), [isAiPackageMode, aiPackageId, course]);

  const [restoring, setRestoring] = useState(false);
  const [purchasingNative, setPurchasingNative] = useState(false);
  const [nativeProduct, setNativeProduct] = useState<NativeStoreProductInfo | null>(null);
  const [nativeError, setNativeError] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  const [activated, setActivated] = useState(false);
  const [activatedAiPlan, setActivatedAiPlan] = useState<AiPlanSummary | null>(null);
  const [activatedCourseMeta, setActivatedCourseMeta] = useState<{
    expiresAt?: string | null;
    durationMonths: number;
    includesMeet: boolean;
  } | null>(null);

  const brandLogo = useBrandLogo(useIsGiaSuTinHoc24hAccount());
  const { isDark: isDarkTheme } = useAppTheme();
  const activatedHandledRef = useRef(false);
  const courseRef = useRef(course);
  courseRef.current = course;
  const aiPackageRef = useRef(aiPackage);
  aiPackageRef.current = aiPackage;
  const onActivatedRef = useRef(onActivated);
  onActivatedRef.current = onActivated;

  const handleActivationSuccess = useCallback((paidData: ModalEntitlementPayload | null = null) => {
    if (activatedHandledRef.current) return;
    activatedHandledRef.current = true;
    setActivated(true);
    setStatusNotice('');
    setNativeError('');
    triggerDewHaptic('complete');
    void playDewNotificationSound();

    const currentAi = aiPackageRef.current;
    if (currentAi) {
      const nextAiPlan: AiPlanSummary = paidData?.aiPlan || {
        plan: currentAi.id,
        code: currentAi.code,
        label: currentAi.name,
        isUnlimited: true,
        expiresAt: null,
      };
      setActivatedAiPlan(nextAiPlan);
      emitAiPlanUpdated(nextAiPlan);
      emitAiQuotaUpdated({
        aiPlan: nextAiPlan,
        questionQuota: {
          applies: true,
          mode: 'percent',
          unit: 'percent',
          isUnlimited: true,
          used: 0,
          remaining: 100,
          limit: 100,
          percentLeft: 100,
          percentUsed: 0,
          aiPlan: nextAiPlan,
        },
      });
      void refreshUser();
      onActivatedRef.current?.({ aiPackage: currentAi, aiPlan: nextAiPlan });
      return;
    }

    const currentCourse = courseRef.current;
    const courseMeta = {
      expiresAt: paidData?.expiresAt || currentCourse?.accessExpiresAt || null,
      durationMonths: Number(paidData?.durationMonths || currentCourse?.durationMonths) || 12,
      includesMeet: paidData?.includesMeet !== undefined
        ? Boolean(paidData.includesMeet)
        : currentCourse?.includesMeet !== false,
    };
    setActivatedCourseMeta(courseMeta);
    DeviceEventEmitter.emit('mobile:free-portal-unlocked', { freeUnlocked: true });
    void refreshUser();
    void refreshSubscription();
    onActivatedRef.current?.({ course: currentCourse });
  }, [refreshSubscription, refreshUser]);

  useEffect(() => {
    if (!open || !targetKey) return;
    activatedHandledRef.current = false;
    setStatusNotice('');
    setNativeError('');
    setActivated(false);
    setActivatedAiPlan(null);
    setActivatedCourseMeta(null);
  }, [open, targetKey]);

  useEffect(() => {
    if (!open || !nativeIapActive || !storeSku.productId) {
      setNativeProduct(null);
      setNativeError('');
      return undefined;
    }
    let cancelled = false;
    setNativeError('');
    fetchNativeStoreProducts([storeSku.productId], storeSku.storeType)
      .then((map) => {
        if (!cancelled) setNativeProduct(map[storeSku.productId] || null);
      })
      .catch(() => {
        if (!cancelled) setNativeProduct(null);
      });
    return () => { cancelled = true; };
  }, [open, nativeIapActive, storeSku.productId, storeSku.storeType]);

  const shortTitle = useMemo(
    () => (isAiPackageMode ? (aiPackage?.name || 'Gói Hỏi AI Không Giới Hạn') : cleanCourseShortTitle(course?.name)),
    [isAiPackageMode, aiPackage?.name, course?.name],
  );
  const priceNumber = Math.max(0, Math.round(Number(isAiPackageMode ? aiPackage?.price : course?.price) || 0));
  const priceText = formatPriceVnd(priceNumber);
  const originalPriceValue = isAiPackageMode ? aiPackage?.originalPrice : course?.originalPrice;
  const originalPriceText = formatPriceVnd(originalPriceValue);
  const hasDiscount = Boolean(originalPriceText && Number(originalPriceValue || 0) > priceNumber && priceNumber > 0);

  const handleNativePurchase = async () => {
    if (purchasingNative || !nativeIapActive) return;
    triggerDewHaptic('medium');
    setNativeError('');
    setPurchasingNative(true);
    try {
      const outcome = await purchaseViaNativeStore({
        productId: storeSku.productId,
        productCategory: storeSku.productCategory,
        targetEntityId: storeSku.targetEntityId,
        storeType: storeSku.storeType,
        isConsumable: storeSku.isConsumable,
        fallbackAmount: priceNumber,
        courseTitle: shortTitle,
      });
      if (outcome.status === 'cancelled') return;
      if (outcome.status === 'pending') {
        setStatusNotice(outcome.message);
        return;
      }
      handleActivationSuccess({
        aiPlan: (outcome.verifyResponse?.entitlement as { aiPlan?: AiPlanSummary } | null)?.aiPlan || null,
      });
    } catch (err) {
      triggerDewHaptic('wrong');
      setNativeError(err instanceof Error ? err.message : 'Không thể hoàn tất giao dịch cửa hàng.');
    } finally {
      setPurchasingNative(false);
    }
  };

  const handleRestorePurchases = () => {
    if (restoring) return;
    triggerDewHaptic('tap');
    setRestoring(true);
    setStatusNotice('');
    void restoreViaNativeStore()
      .then((res) => {
        if (
          res.data.reconciledCount > 0
          || (res.data.verifiedFromStoreCount || 0) > 0
          || res.data.restoredCourseIds.length > 0
          || (res.data.restoredClassIds?.length || 0) > 0
        ) {
          handleActivationSuccess(null);
        } else {
          setStatusNotice(res.message || (companionReadOnly
            ? 'Chưa có quyền học cần đồng bộ.'
            : 'Chưa thấy giao dịch cửa hàng nào cần khôi phục.'));
        }
      })
      .catch((err) => {
        triggerDewHaptic('wrong');
        Alert.alert(
          companionReadOnly ? 'Không thể đồng bộ quyền học' : 'Không thể khôi phục',
          err instanceof Error ? err.message : 'Vui lòng thử lại.',
        );
      })
      .finally(() => setRestoring(false));
  };

  const handleContactSupport = () => {
    triggerDewHaptic('tap');
    onClose();
    requestAnimationFrame(() => {
      if (navigationRef.isReady()) navigationRef.navigate('Support');
    });
  };

  if (!open || (!course && !aiPackage)) return null;

  const benefitsList = isAiPackageMode && aiPackage?.benefits?.length ? aiPackage.benefits : BENEFITS;
  const aiPlanExpiryFormatted = formatAiPlanExpiry(activatedAiPlan?.expiresAt);
  const courseDurationMonths = Math.max(1, Number(course?.durationMonths) || 12);
  const activatedCourseTime = getCourseTimeRemaining(activatedCourseMeta?.expiresAt);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Đóng hộp thoại" />
        <View style={[styles.shell, dewShadows.modal, isTwoCol && styles.shellWide]}>
          {/* Thanh nhấn thương hiệu */}
          <View style={styles.accentBar} />

          {/* Header Modal */}
          <View style={styles.header}>
            <View style={styles.headerTitleCol}>
              <View style={isDarkTheme ? styles.logoPlate : null}>
                <Image {...brandLogo} style={styles.headerLogo} resizeMode="contain" />
              </View>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {companionReadOnly
                  ? 'Đồng bộ quyền truy cập'
                  : isAiPackageMode
                    ? 'Gói Hỏi AI Không Giới Hạn'
                    : 'Mở khóa khóa học'}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [
                styles.closeBtn,
                Platform.OS === 'web'
                  ? ({ outlineStyle: 'none', outlineWidth: 0, cursor: 'pointer' } as Record<string, unknown>)
                  : null,
                pressed && { backgroundColor: '#F1F5F9' },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Đóng hộp thoại"
            >
              <X size={16} color="#64748B" strokeWidth={2} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {activated ? (
              <View style={styles.successBox}>
                <DewGradientFill colors={['#F8FAFC', '#F8FAFC', '#FFFFFF']} direction="vertical" />
                <View style={isDarkTheme ? styles.logoPlate : null}>
                  <Image {...brandLogo} style={styles.successLogo} resizeMode="contain" />
                </View>
                <View style={styles.successMascotRing}>
                  <Image
                    source={require('../../../assets/mascot/thanh-toan-thanh-cong.gif')}
                    style={styles.successMascotImg}
                    resizeMode="contain"
                  />
                </View>

                <View style={styles.successPill}>
                  <Sparkles size={14} color="#15803D" />
                  <Text style={styles.successPillText}>ĐỒNG BỘ THÀNH CÔNG</Text>
                </View>

                <Text style={styles.successTitle}>
                  {isAiPackageMode
                    ? 'Đã mở khóa Gói Hỏi AI Không Giới Hạn!'
                    : `Đã mở khóa ${shortTitle}!`}
                </Text>

                <Text style={styles.successDesc}>
                  {isAiPackageMode
                    ? `${aiPackage?.name || ''} đã được kích hoạt Không giới hạn${aiPlanExpiryFormatted ? ` (hạn đến ${aiPlanExpiryFormatted})` : ''} trên tài khoản của bạn.`
                    : `Khóa học ${shortTitle} đã sẵn sàng trong danh sách học của bạn trên mọi thiết bị.`}
                </Text>

                {!isAiPackageMode ? (
                  <View style={styles.successMetaCard}>
                    <View style={styles.successMetaTop}>
                      <Clock size={14} color="#15803D" />
                      <Text style={styles.successMetaTitle}>
                        {`Thời hạn học ${activatedCourseMeta?.durationMonths || courseDurationMonths} tháng · ${activatedCourseTime.detailNote}`}
                      </Text>
                    </View>
                  </View>
                ) : null}

                <View style={styles.successActions}>
                  {isAiPackageMode ? (
                    <DewButton
                      variant="primary"
                      size="md"
                      glossyHighlight={false}
                      label="Bắt đầu hỏi AI ngay"
                      icon={<Sparkles size={16} color="#FFFFFF" />}
                      style={styles.primaryCta3d}
                      onPress={() => {
                        onClose();
                        if (onStartAskAi) {
                          onStartAskAi();
                        } else {
                          setTimeout(() => {
                            DeviceEventEmitter.emit('mobile:open-search');
                          }, 150);
                        }
                      }}
                    />
                  ) : (
                    <>
                      <DewButton
                        variant="primary"
                        size="md"
                        glossyHighlight={false}
                        label="Vào học ngay"
                        icon={<Play size={14} color="#FFFFFF" fill="#FFFFFF" />}
                        style={styles.primaryCta3d}
                        onPress={() => {
                          onClose();
                          if (course) onEnterCourse?.(course);
                        }}
                      />
                      <DewButton
                        variant="white"
                        size="sm"
                        label="Xem danh mục khóa học"
                        onPress={onClose}
                      />
                    </>
                  )}
                </View>
              </View>
            ) : (
              <View style={isTwoCol ? styles.twoColGrid : styles.oneColStack}>
                {/* Thông tin khóa học / gói học */}
                <View style={[styles.leftCol, isTwoCol && styles.leftColWide]}>
                  <DewGradientFill colors={dewGradients.heroMintSky} direction="vertical" />

                  <View style={styles.leftTopGroup}>
                    <View style={styles.courseHeaderRow}>
                      <View style={styles.mascotOrb}>
                        <Image
                          source={require('../../../assets/mascot/nang-dong.gif')}
                          style={styles.mascotImg}
                          resizeMode="contain"
                        />
                      </View>
                      <View style={styles.courseHeaderTextCol}>
                        <View style={styles.pillSolid}>
                          <Text style={styles.pillGradientText}>
                            {isAiPackageMode ? 'KHÔNG GIỚI HẠN AI' : 'LỘ TRÌNH HỌC TẬP'}
                          </Text>
                        </View>
                        <Text style={styles.courseHeadline} numberOfLines={2}>
                          {shortTitle}
                        </Text>
                      </View>
                    </View>

                    {/* Chỉ hiển thị giá cửa hàng khi Native IAP đang bật */}
                    {nativeIapActive && priceText ? (
                      <View style={styles.priceBox}>
                        <View style={styles.priceTopRow}>
                          <View style={styles.priceRow}>
                            <Text style={styles.priceMain}>{nativeProduct?.displayPrice || priceText}</Text>
                            {!nativeProduct?.displayPrice && hasDiscount ? (
                              <Text style={styles.priceOriginal}>{originalPriceText}</Text>
                            ) : null}
                          </View>
                          <View style={styles.durationPill}>
                            <Clock size={12} color="#475569" />
                            <Text style={styles.durationPillText}>
                              {isAiPackageMode
                                ? (aiPackage?.durationLabel || 'Không giới hạn')
                                : `${courseDurationMonths} tháng`}
                            </Text>
                          </View>
                        </View>
                      </View>
                    ) : null}

                    {!companionReadOnly ? (
                      <View style={styles.benefitsList}>
                        {benefitsList.map((benefit) => (
                          <View key={benefit} style={styles.benefitRow}>
                            <View style={styles.benefitCheck}>
                              <Check size={10} color="#FFFFFF" strokeWidth={3} />
                            </View>
                            <Text style={styles.benefitText}>{benefit}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>

                {/* Khu vực Đồng bộ quyền / Thanh toán cửa hàng chuẩn Apple & Google */}
                <View style={[styles.rightCol, isTwoCol && styles.rightColWide]}>
                  {companionReadOnly ? (
                    <View style={styles.companionCard}>
                      <Text style={styles.companionDesc}>
                        {isAiPackageMode
                          ? 'Quyền Hỏi AI được đồng bộ theo tài khoản của bạn.'
                          : 'Quyền khóa học được đồng bộ theo tài khoản của bạn.'}
                      </Text>
                      {statusNotice ? (
                        <View style={styles.noticeBox}>
                          <Text style={styles.noticeText}>{statusNotice}</Text>
                        </View>
                      ) : null}
                      <DewButton
                        variant="primary"
                        size="lg"
                        fullWidth
                        glossyHighlight={false}
                        label="Liên hệ hỗ trợ"
                        style={styles.primaryCta3d}
                        onPress={handleContactSupport}
                      />
                      <DewButton
                        variant="white"
                        size="sm"
                        fullWidth
                        loading={restoring}
                        label={restoring ? 'Đang đồng bộ...' : 'Đồng bộ quyền đã có'}
                        onPress={handleRestorePurchases}
                      />
                      <View style={styles.storeLegalLinksRow}>
                        <Pressable
                          onPress={() => { void Linking.openURL(STORE_TERMS_URL).catch(() => {}); }}
                          accessibilityRole="link"
                        >
                          <Text style={styles.storeLegalLink}>Điều khoản sử dụng</Text>
                        </Pressable>
                        <Text style={styles.storeLegalSep}>·</Text>
                        <Pressable
                          onPress={() => { void Linking.openURL(STORE_PRIVACY_URL).catch(() => {}); }}
                          accessibilityRole="link"
                        >
                          <Text style={styles.storeLegalLink}>Chính sách bảo mật</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : (
                    <View style={styles.companionCard}>
                      <View style={styles.nativeStorePill}>
                        <Smartphone size={14} color="#334155" />
                        <Text style={styles.nativeStorePillText}>{storeBrand.fullName}</Text>
                      </View>
                      <Text style={styles.companionTitle}>
                        {nativeProduct?.displayPrice
                          ? `Giá cửa hàng: ${nativeProduct.displayPrice}`
                          : 'Đang cập nhật giá từ cửa hàng...'}
                      </Text>
                      <View style={styles.nativeStoreSafeRow}>
                        <ShieldCheck size={16} color="#334155" style={{ marginTop: 2 }} />
                        <Text style={styles.companionDesc}>
                          {`Giao dịch được xử lý an toàn qua ${storeBrand.shortName}. Quyền học và hỏi AI sẽ mở khóa ngay khi cửa hàng xác nhận.`}
                        </Text>
                      </View>
                      {nativeError ? <Text style={styles.errorText}>{nativeError}</Text> : null}
                      {statusNotice ? (
                        <View style={styles.noticeBox}>
                          <Text style={styles.noticeText}>{statusNotice}</Text>
                        </View>
                      ) : null}
                      <DewButton
                        variant="primary"
                        size="lg"
                        fullWidth
                        glossyHighlight={false}
                        loading={purchasingNative}
                        label={purchasingNative
                          ? 'Đang kết nối cửa hàng...'
                          : `${storeBrand.payButtonPrefix}${nativeProduct?.displayPrice ? ` · ${nativeProduct.displayPrice}` : (priceText ? ` · ${priceText}` : '')}`}
                        rightIcon={!purchasingNative ? <ArrowRight size={16} color="#FFFFFF" /> : undefined}
                        style={styles.primaryCta3d}
                        onPress={() => { void handleNativePurchase(); }}
                      />
                      <DewButton
                        variant="white"
                        size="sm"
                        fullWidth
                        loading={restoring}
                        label={restoring ? 'Đang khôi phục...' : 'Khôi phục giao dịch mua'}
                        onPress={handleRestorePurchases}
                      />
                      <View style={styles.storeLegalBox}>
                        <Text style={styles.storeLegalText}>
                          {storeSku.storeType === 'subs'
                            ? Platform.OS === 'ios'
                              ? 'Thanh toán được tính vào tài khoản Apple ID khi xác nhận. Gói tự động gia hạn trừ khi bạn hủy ít nhất 24 giờ trước khi hết chu kỳ hiện tại. Quản lý hoặc hủy bất cứ lúc nào trong Cài đặt tài khoản Apple ID.'
                              : 'Thanh toán được tính vào tài khoản Google Play khi xác nhận. Gói tự động gia hạn trừ khi bạn hủy ít nhất 24 giờ trước khi hết chu kỳ hiện tại. Quản lý hoặc hủy bất cứ lúc nào trong Cài đặt tài khoản Google Play.'
                            : `Giao dịch mua một lần qua ${storeBrand.fullName}, không tự động gia hạn.`}
                        </Text>
                        <View style={styles.storeLegalLinksRow}>
                          <Pressable
                            onPress={() => { void Linking.openURL(STORE_TERMS_URL).catch(() => {}); }}
                            accessibilityRole="link"
                          >
                            <Text style={styles.storeLegalLink}>Điều khoản sử dụng</Text>
                          </Pressable>
                          <Text style={styles.storeLegalSep}>·</Text>
                          <Pressable
                            onPress={() => { void Linking.openURL(STORE_PRIVACY_URL).catch(() => {}); }}
                            accessibilityRole="link"
                          >
                            <Text style={styles.storeLegalLink}>Chính sách bảo mật</Text>
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
  },
  shell: {
    position: 'relative',
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    borderRadius: 18,
    backgroundColor: dewColors.modalBg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  shellWide: {
    maxWidth: 780,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  accentBar: {
    height: 4,
    backgroundColor: brandScale[600],
  },
  headerTitleCol: {
    flex: 1,
    alignItems: 'flex-start',
    gap: 3,
    paddingRight: 10,
  },
  headerLogo: {
    width: 132,
    height: 30,
  },
  // Logo có chữ xanh đậm: nền tối phải lót nền trắng mới đọc được.
  logoPlate: {
    backgroundColor: fixedColor('#FFFFFF'),
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    zIndex: 1,
  },
  successLogo: {
    width: 160,
    height: 36,
    zIndex: 1,
  },
  headerTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    paddingBottom: 8,
  },
  twoColGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  oneColStack: {
    flexDirection: 'column',
  },
  leftCol: {
    position: 'relative',
    padding: 14,
    overflow: 'hidden',
  },
  leftColWide: {
    flex: 1,
    borderRightWidth: 1,
    borderRightColor: '#F1F5F9',
  },
  leftTopGroup: {
    gap: 12,
    zIndex: 1,
  },
  rightCol: {
    padding: 14,
    backgroundColor: '#FFFFFF',
  },
  rightColWide: {
    flex: 1.05,
    justifyContent: 'center',
  },
  courseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mascotOrb: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  mascotImg: {
    width: 44,
    height: 44,
  },
  courseHeaderTextCol: {
    flex: 1,
    gap: 5,
  },
  pillSolid: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  pillGradientText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    color: '#FFFFFF',
  },
  courseHeadline: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 24,
  },
  priceBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
  },
  priceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  priceMain: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0F172A',
  },
  priceOriginal: {
    fontSize: 13,
    color: '#64748B',
    textDecorationLine: 'line-through',
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  durationPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  benefitsList: {
    gap: 10,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  benefitCheck: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 19,
  },
  companionCard: {
    gap: 12,
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  nativeStorePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  nativeStorePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
  nativeStoreSafeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  companionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  companionDesc: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    color: '#475569',
  },
  primaryCta3d: {
    minHeight: 40,
  },
  noticeBox: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  noticeText: {
    fontSize: 12,
    lineHeight: 17,
    color: '#334155',
    fontWeight: '600',
  },
  errorText: {
    fontSize: 12,
    color: brandScale[600],
    fontWeight: '600',
  },
  storeLegalBox: {
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  storeLegalText: {
    fontSize: 11,
    lineHeight: 16,
    color: '#64748B',
    textAlign: 'center',
  },
  storeLegalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  storeLegalLink: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    textDecorationLine: 'underline',
  },
  storeLegalSep: {
    fontSize: 12,
    color: '#64748B',
  },
  successBox: {
    position: 'relative',
    padding: 18,
    alignItems: 'center',
    gap: 10,
    overflow: 'hidden',
  },
  successMascotRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.10,
    shadowRadius: 18,
    elevation: 6,
  },
  successMascotImg: {
    width: 84,
    height: 84,
  },
  successPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
  },
  successPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
    letterSpacing: 0.5,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  successDesc: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#475569',
    textAlign: 'center',
    maxWidth: 320,
  },
  successMetaCard: {
    width: '100%',
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  successMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  successMetaTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#15803D',
  },
  successActions: {
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
});
