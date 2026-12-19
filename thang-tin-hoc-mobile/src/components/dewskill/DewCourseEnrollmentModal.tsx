import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  DeviceEventEmitter,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  KeyRound,
  Monitor,
  Phone,
  Play,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react-native';
import { useAuth } from '../../app/AuthContext';
import { buildAiPackageTransferRef, formatAiPlanExpiry, type AiPackageConfig, type AiPlanSummary } from '../../data/aiPackagesData';
import {
  checkoutAiPackage,
  emitAiPlanUpdated,
  emitAiQuotaUpdated,
  getAiPackageSession,
  simulateAiPackagePaid,
} from '../../services/aiSupportApi';
import { buildVietQrUrl } from '../../services/courseVideoApi';
import {
  cleanCourseShortTitle,
  copyTextWithFeedback,
  dewskillClassApi,
  formatPriceVnd,
  getCourseTimeRemaining,
  TIER_STYLES_MOBILE,
  type DewSkillBankInfo,
  type DewSkillClassItem,
} from '../../services/dewskillClassApi';
import { SOCKET_EVENTS } from '../../services/socketService';
import { dewColors, dewGradients, dewShadows } from '../../theme/dewskillTokens';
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
import { DewWaterOrb } from './DewWaterOrb';

const BENEFITS = [
  'Mở toàn bộ bài giảng video & bài tập thực hành',
  'Học Google Meet trực tiếp cùng giảng viên',
  'Chấm điểm tự động & cố vấn hỗ trợ trên Web + Mobile',
];

const STORE_TERMS_URL =
  process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL || 'https://dashboard.giasutinhoc24h.com/terms-of-service';
const STORE_PRIVACY_URL =
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || 'https://dashboard.giasutinhoc24h.com/privacy-policy';

const HOTLINE_PHONE = '0984623486';

type ModalPaymentSession = {
  sessionId?: string;
  ref?: string;
  amount?: number;
  basePrice?: number;
  referralDiscountVnd?: number;
  qrUrl?: string | null;
  bankInfo?: DewSkillBankInfo;
  durationMonths?: number;
  includesMeet?: boolean;
  expiresAt?: string | null;
  paid?: boolean;
  status?: string;
  aiPlan?: AiPlanSummary | null;
};

interface DewCourseEnrollmentModalProps {
  open: boolean;
  course?: DewSkillClassItem | null;
  aiPackage?: AiPackageConfig | null;
  onClose: () => void;
  onActivated?: (payload?: { course?: DewSkillClassItem | null; aiPackage?: AiPackageConfig | null; aiPlan?: AiPlanSummary | null }) => void;
  onEnterCourse?: (course: DewSkillClassItem) => void;
  onStartAskAi?: () => void;
}

function SubjectBadge3D({ course, isAiPackage }: { course?: DewSkillClassItem | null; isAiPackage: boolean }) {
  const tierStyle = TIER_STYLES_MOBILE[course?.tier || ''] || TIER_STYLES_MOBILE['cap-2'];
  const track = String(course?.track || '').toLowerCase();
  const nameLower = String(course?.name || '').toLowerCase();
  const isWord = track === 'word' || nameLower.includes('word');
  const isExcel = track === 'excel' || nameLower.includes('excel');
  const isPpt = track === 'powerpoint' || nameLower.includes('powerpoint') || nameLower.includes('ppt');

  let letter = '';
  let badgeColors: readonly string[] = isAiPackage
    ? ['#4ADE80', '#22C55E', '#15803D']
    : tierStyle.gradient;

  if (!isAiPackage) {
    if (isWord && !isExcel && !isPpt) {
      letter = 'W';
      badgeColors = ['#60A5FA', '#2563EB', '#1D4ED8'];
    } else if (isExcel && !isWord) {
      letter = 'X';
      badgeColors = ['#4ADE80', '#22C55E', '#15803D'];
    } else if (isPpt && !isWord) {
      letter = 'P';
      badgeColors = ['#FDBA74', '#F97316', '#EA580C'];
    }
  }

  return (
    <View style={styles.badge3dWrap}>
      <DewGradientFill colors={badgeColors} direction="diagonal" borderRadius={18} />
      {isAiPackage ? (
        <Sparkles size={24} color="#FFFFFF" strokeWidth={2.2} />
      ) : letter ? (
        <Text style={styles.badge3dLetter}>{letter}</Text>
      ) : (
        <Monitor size={24} color="#FFFFFF" strokeWidth={2.2} />
      )}
    </View>
  );
}

/**
 * Modal Kích hoạt khóa học & Gói Hỏi AI Không Giới Hạn chuẩn phong cách Giọt Nước 3D DewSkill.
 * Khớp 100% bố cục 2 cột & API với client/src/components/student/courses/CourseEnrollmentModal.jsx.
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
  const { user, refreshUser, refreshSubscription } = useAuth();
  const { width: windowWidth } = useWindowDimensions();
  const isTwoCol = windowWidth >= 740;

  const isAiPackageMode = Boolean(aiPackage);
  const aiPackageId = String(aiPackage?.id || '').trim().toLowerCase();
  const courseId = String(course?._id || course?.id || '').trim();
  const targetKey = isAiPackageMode ? `ai:${aiPackageId}` : courseId;
  const isNativeStoreApp = Platform.OS === 'ios' || Platform.OS === 'android';
  const nativeIapReady = process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED === 'true';
  const companionReadOnly = isNativeStoreApp && !nativeIapReady;
  const nativeIapActive = isNativeStoreApp && nativeIapReady;
  const storeBrand = getNativeStoreBrand();

  const storeSku = useMemo(() => (
    isAiPackageMode
      ? resolveAiPackageStoreSku(aiPackageId || '3m')
      : resolveCourseStoreSku(course)
  ), [isAiPackageMode, aiPackageId, course]);

  const [activeTab, setActiveTab] = useState<'qr' | 'code'>('qr');
  const [loadingSession, setLoadingSession] = useState(false);
  const [sessionError, setSessionError] = useState('');
  const [paymentSession, setPaymentSession] = useState<ModalPaymentSession | null>(null);
  const [checkingNow, setCheckingNow] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [purchasingNative, setPurchasingNative] = useState(false);
  const [nativeProduct, setNativeProduct] = useState<NativeStoreProductInfo | null>(null);
  const [nativeError, setNativeError] = useState('');
  const [qrRemainingSec, setQrRemainingSec] = useState(900);
  const [statusNotice, setStatusNotice] = useState('');
  const [copiedKey, setCopiedKey] = useState('');

  const [activationCode, setActivationCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [codeError, setCodeError] = useState('');

  const [activated, setActivated] = useState(false);
  const [activatedAiPlan, setActivatedAiPlan] = useState<AiPlanSummary | null>(null);
  const [activatedCourseMeta, setActivatedCourseMeta] = useState<{
    expiresAt?: string | null;
    durationMonths: number;
    includesMeet: boolean;
  } | null>(null);

  const activatedHandledRef = useRef(false);
  const initRunIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);
  const courseRef = useRef(course);
  courseRef.current = course;
  const aiPackageRef = useRef(aiPackage);
  aiPackageRef.current = aiPackage;
  const onActivatedRef = useRef(onActivated);
  onActivatedRef.current = onActivated;

  const handleActivationSuccess = useCallback((_notifyAlert = true, paidData: ModalPaymentSession | null = null) => {
    if (activatedHandledRef.current) return;
    activatedHandledRef.current = true;
    setActivated(true);
    setStatusNotice('');
    setCodeError('');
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

  const initCheckout = useCallback(async () => {
    if (!open || !targetKey) return;
    if (companionReadOnly || nativeIapActive) {
      setLoadingSession(false);
      return;
    }
    if (isAiPackageMode && !aiPackageId) return;
    if (!isAiPackageMode && !courseId) return;
    const runId = ++initRunIdRef.current;
    setSessionError('');
    setStatusNotice('');
    setLoadingSession(true);
    try {
      if (isAiPackageMode) {
        const res = await checkoutAiPackage(aiPackageId);
        if (runId !== initRunIdRef.current || activatedHandledRef.current) return;
        setPaymentSession(res);
      } else {
        const res = await dewskillClassApi.checkoutClass(courseId);
        if (runId !== initRunIdRef.current || activatedHandledRef.current) return;
        const data = res?.data || {};
        if (data.owned) {
          handleActivationSuccess(false, data);
          return;
        }
        setPaymentSession(data);
      }
    } catch (err) {
      if (runId === initRunIdRef.current && !activatedHandledRef.current) {
        setSessionError(
          err instanceof Error && err.message
            ? err.message
            : isAiPackageMode
              ? 'Không tạo được mã chuyển khoản gói Hỏi AI'
              : 'Không tạo được mã chuyển khoản tự động',
        );
      }
    } finally {
      if (runId === initRunIdRef.current) setLoadingSession(false);
    }
  }, [open, targetKey, isAiPackageMode, aiPackageId, courseId, companionReadOnly, nativeIapActive, handleActivationSuccess]);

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

  useEffect(() => {
    if (!open || !targetKey) {
      initRunIdRef.current += 1;
      return undefined;
    }
    activatedHandledRef.current = false;
    setActiveTab('qr');
    setActivationCode('');
    setCodeError('');
    setStatusNotice('');
    setActivated(false);
    setActivatedAiPlan(null);
    setActivatedCourseMeta(null);
    setPaymentSession(null);
    setSessionError('');
    setQrRemainingSec(900);
    void initCheckout();
    return () => {
      initRunIdRef.current += 1;
    };
  }, [open, targetKey, initCheckout]);

  useEffect(() => {
    if (!open || activated || companionReadOnly || nativeIapActive || activeTab !== 'qr' || !paymentSession?.sessionId) {
      return undefined;
    }
    const expRaw = paymentSession?.expiresAt ? new Date(paymentSession.expiresAt).getTime() : 0;
    if (expRaw > Date.now()) {
      setQrRemainingSec(Math.max(0, Math.floor((expRaw - Date.now()) / 1000)));
    }
    const timer = setInterval(() => {
      if (expRaw > 0) {
        setQrRemainingSec(Math.max(0, Math.floor((expRaw - Date.now()) / 1000)));
      } else {
        setQrRemainingSec((prev) => Math.max(0, prev - 1));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [open, activated, companionReadOnly, activeTab, paymentSession?.sessionId, paymentSession?.expiresAt]);

  const checkSessionStatus = useCallback(async (silent = true) => {
    const sid = paymentSession?.sessionId;
    if (!sid || activatedHandledRef.current) return false;
    if (!silent) setCheckingNow(true);
    try {
      const rawRes = isAiPackageMode
        ? await getAiPackageSession(sid)
        : await dewskillClassApi.getPaymentSession(sid);
      if (activatedHandledRef.current) return true;
      const data: ModalPaymentSession = !isAiPackageMode && 'data' in rawRes
        ? (rawRes.data || (rawRes as ModalPaymentSession))
        : (rawRes as ModalPaymentSession);
      setPaymentSession((prev) => (prev ? { ...prev, ...data } : data));
      if (data.paid || data.status === 'paid') {
        handleActivationSuccess(true, data);
        return true;
      }
      if (!silent) {
        setStatusNotice('Chưa ghi nhận giao dịch mới. Nếu bạn vừa chuyển khoản, hệ thống sẽ tự kích hoạt sau 1–3 phút.');
      }
      return false;
    } catch (err) {
      if (!silent) {
        Alert.alert('Thông báo', err instanceof Error ? err.message : 'Không kiểm tra được trạng thái thanh toán');
      }
      return false;
    } finally {
      if (!silent) setCheckingNow(false);
    }
  }, [paymentSession?.sessionId, isAiPackageMode, handleActivationSuccess]);

  useEffect(() => {
    if (!open || activated || !paymentSession?.sessionId) return undefined;
    const timer = setInterval(() => {
      void checkSessionStatus(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [open, activated, paymentSession?.sessionId, checkSessionStatus]);

  useEffect(() => {
    if (!open || !paymentSession?.sessionId) return undefined;
    if (isAiPackageMode) {
      const sub = DeviceEventEmitter.addListener(SOCKET_EVENTS.AI_PACKAGE_PAID, (payload?: { sessionId?: string; aiPlan?: AiPlanSummary | null }) => {
        if (payload?.sessionId && payload.sessionId !== paymentSession.sessionId) return;
        handleActivationSuccess(true, payload as ModalPaymentSession);
      });
      return () => sub.remove();
    }
    const sub = DeviceEventEmitter.addListener(SOCKET_EVENTS.DEWSKILL_CLASS_PAID, (payload?: { sessionId?: string; classId?: string }) => {
      if (payload?.sessionId && payload.sessionId !== paymentSession.sessionId) return;
      if (payload?.classId && String(payload.classId) !== courseId) return;
      void checkSessionStatus(true);
    });
    return () => sub.remove();
  }, [open, paymentSession?.sessionId, isAiPackageMode, courseId, checkSessionStatus, handleActivationSuccess]);

  const shortTitle = useMemo(
    () => (isAiPackageMode ? (aiPackage?.name || 'Gói Hỏi AI Không Giới Hạn') : cleanCourseShortTitle(course?.name)),
    [isAiPackageMode, aiPackage?.name, course?.name],
  );
  const priceNumber = Math.max(0, Math.round(Number(paymentSession?.amount ?? (isAiPackageMode ? aiPackage?.price : course?.price) ?? 0)));
  const referralDiscountVnd = Math.max(0, Math.round(Number(paymentSession?.referralDiscountVnd) || 0));
  const sessionBasePrice = Math.max(0, Math.round(Number(paymentSession?.basePrice) || 0));
  const priceText = formatPriceVnd(priceNumber);
  const rawOriginalPriceValue = isAiPackageMode ? aiPackage?.originalPrice : course?.originalPrice;
  const originalPriceValue = referralDiscountVnd > 0
    ? Math.max(Number(rawOriginalPriceValue) || 0, sessionBasePrice)
    : rawOriginalPriceValue;
  const originalPriceText = formatPriceVnd(originalPriceValue);
  const hasDiscount = Boolean(originalPriceText && Number(originalPriceValue || 0) > priceNumber && priceNumber > 0);

  const bank: DewSkillBankInfo = paymentSession?.bankInfo || {};
  const fallbackRef = useMemo(() => {
    if (isAiPackageMode) {
      return buildAiPackageTransferRef(aiPackage?.code || '3M', user);
    }
    const codePart = String(course?.code || 'DEW').replace(/[^a-zA-Z0-9]/g, '').toUpperCase() || 'LOP';
    const phonePart = String(user?.phone || user?.zalo || user?.code || '').replace(/\s+/g, '');
    return `DEW ${codePart}${phonePart ? ` ${phonePart}` : ''}`.trim();
  }, [isAiPackageMode, aiPackage?.code, course?.code, user]);

  const transferRef = paymentSession?.ref || fallbackRef;

  const qrUrl = useMemo(() => {
    if (paymentSession?.qrUrl) return paymentSession.qrUrl;
    if (bank?.bankCode && bank?.accountNumber) {
      return buildVietQrUrl(
        {
          bankCode: bank.bankCode,
          bankName: bank.bankName || bank.bankCode,
          accountNumber: bank.accountNumber,
          accountName: bank.accountName || '',
        },
        priceNumber,
        transferRef,
      );
    }
    return null;
  }, [paymentSession?.qrUrl, bank?.bankCode, bank?.bankName, bank?.accountNumber, bank?.accountName, priceNumber, transferRef]);

  const handleCopy = async (key: string, text?: string) => {
    if (!text) return;
    const status = await copyTextWithFeedback(text, 'Thông tin chuyển khoản GiaSuTinHoc24h');
    if (status === 'failed') {
      Alert.alert('Sao chép thủ công', text);
      return;
    }
    setCopiedKey(key);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      setCopiedKey((prev) => (prev === key ? '' : prev));
    }, 1800);
  };

  const handleOpenZalo = () => {
    const msg = isAiPackageMode
      ? `Xin chào, mình cần hỗ trợ kích hoạt "${aiPackage?.name || 'Gói Hỏi AI Không Giới Hạn'}" (${aiPackage?.durationLabel || ''}).`
      : `Xin chào GiaSuTinHoc24h, mình cần tư vấn kích hoạt khóa học "${course?.name || ''}"${course?.code ? ` (${course.code})` : ''}.`;
    const url = `https://zalo.me/${HOTLINE_PHONE}?text=${encodeURIComponent(msg)}`;
    void Linking.openURL(url).catch(() => {
      Alert.alert('Liên hệ Zalo', `Nhắn Zalo hoặc gọi hotline ${HOTLINE_PHONE}`);
    });
  };

  const handleNativePurchase = async () => {
    if (purchasingNative) return;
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
      if (outcome.status === 'cancelled') {
        return;
      }
      if (outcome.status === 'pending') {
        setStatusNotice(outcome.message);
        return;
      }
      handleActivationSuccess(true, {
        paid: true,
        status: 'paid',
        aiPlan: (outcome.verifyResponse?.entitlement as { aiPlan?: AiPlanSummary } | null)?.aiPlan || null,
      });
    } catch (err) {
      triggerDewHaptic('wrong');
      setNativeError(err instanceof Error ? err.message : 'Không thể hoàn tất thanh toán cửa hàng.');
    } finally {
      setPurchasingNative(false);
    }
  };

  const handleRestorePurchases = () => {
    if (restoring) return;
    triggerDewHaptic('tap');
    setRestoring(true);
    void restoreViaNativeStore()
      .then((res) => {
        if (
          res.data.reconciledCount > 0
          || (res.data.verifiedFromStoreCount || 0) > 0
          || res.data.restoredCourseIds.length > 0
          || (res.data.restoredClassIds?.length || 0) > 0
        ) {
          handleActivationSuccess(false, null);
        } else {
          setStatusNotice(res.message || 'Chưa thấy giao dịch cửa hàng nào cần khôi phục.');
        }
      })
      .catch((err) => {
        triggerDewHaptic('wrong');
        Alert.alert('Không thể khôi phục', err instanceof Error ? err.message : 'Vui lòng thử lại.');
      })
      .finally(() => setRestoring(false));
  };

  const handleManualCheck = async () => {
    if (!paymentSession?.sessionId) {
      await initCheckout();
      return;
    }
    await checkSessionStatus(false);
  };

  const handleSimulatePaid = async () => {
    if (!paymentSession?.sessionId || simulating) return;
    setSimulating(true);
    try {
      const res = isAiPackageMode
        ? await simulateAiPackagePaid(paymentSession.sessionId)
        : await dewskillClassApi.simulateClassPaid(paymentSession.sessionId);
      const data = !isAiPackageMode && 'data' in res
        ? (res.data || (res as ModalPaymentSession))
        : (res as ModalPaymentSession);
      handleActivationSuccess(true, data);
    } catch (err) {
      Alert.alert('Giả lập thất bại', err instanceof Error ? err.message : 'Không giả lập được thanh toán');
    } finally {
      setSimulating(false);
    }
  };

  const handleRedeemCode = async () => {
    const cleaned = activationCode.trim();
    if (!cleaned) {
      setCodeError('Vui lòng nhập mã kích hoạt trước khi xác nhận.');
      return;
    }
    if (!courseId || redeeming) return;
    setCodeError('');
    setRedeeming(true);
    try {
      const res = await dewskillClassApi.redeemClassCode(courseId, cleaned);
      handleActivationSuccess(true, res?.data || {});
    } catch (err) {
      setCodeError(err instanceof Error && err.message ? err.message : 'Mã kích hoạt không hợp lệ hoặc đã được sử dụng.');
    } finally {
      setRedeeming(false);
    }
  };

  if (!open || (!course && !aiPackage)) return null;

  const benefitsList = isAiPackageMode && aiPackage?.benefits?.length ? aiPackage.benefits : BENEFITS;
  const aiPlanExpiryFormatted = formatAiPlanExpiry(activatedAiPlan?.expiresAt);
  const courseDurationMonths = Math.max(1, Number(course?.durationMonths) || 12);
  const activatedCourseTime = getCourseTimeRemaining(activatedCourseMeta?.expiresAt);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Đóng thanh toán" />
        <View style={[styles.shell, dewShadows.modal, isTwoCol && styles.shellWide]}>
          <DewWaterOrb size={42} opacity={0.7} style={styles.orbLeft} />
          <DewWaterOrb size={30} opacity={0.65} style={styles.orbRight} />

          {/* Thanh nhấn 4px trên cùng */}
          <View style={styles.topAccent}>
            <DewGradientFill colors={dewGradients.primary} direction="horizontal" />
          </View>

          {/* Header Modal */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerDot} />
              <Text style={styles.headerTitle} numberOfLines={1}>
                {isAiPackageMode ? 'Kích hoạt Gói Hỏi AI Không Giới Hạn' : 'Kích hoạt khóa học'}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng hộp thoại thanh toán"
            >
              <X size={15} color="#64748B" />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollBody}>
            {activated ? (
              <View style={styles.successBox}>
                <DewGradientFill colors={['#F7FEE7', '#FFFFFF', '#F0FDF4']} direction="vertical" />
                <View style={styles.successMascotRing}>
                  <Image
                    source={require('../../../assets/mascot/thanh-toan-thanh-cong.gif')}
                    style={styles.successMascotImg}
                    resizeMode="contain"
                  />
                </View>

                <View style={styles.successCelebrationStars}>
                  <Sparkles size={14} color="#F59E0B" />
                  <Text style={styles.successCelebrationText}>Mở khóa hoàn tất · Sẵn sàng chinh phục ngay!</Text>
                  <Sparkles size={14} color="#F59E0B" />
                </View>

                <View style={styles.successPill}>
                  <Sparkles size={13} color="#166534" />
                  <Text style={styles.successPillText}>KÍCH HOẠT THÀNH CÔNG</Text>
                </View>

                <Text style={styles.successTitle}>
                  {isAiPackageMode
                    ? 'Đã kích hoạt Gói Hỏi AI Không Giới Hạn!'
                    : `Đã mở khóa thành công ${shortTitle}!`}
                </Text>

                <Text style={styles.successDesc}>
                  {isAiPackageMode
                    ? `${aiPackage?.name || ''} đã được bật trạng thái Không giới hạn${aiPlanExpiryFormatted ? ` (hạn đến ${aiPlanExpiryFormatted})` : ''} trên cả Web & Mobile.`
                    : `Khóa học ${course?.name || ''} đã được thêm vào danh sách khóa học của bạn và sẵn sàng học ngay trên Web & Mobile.`}
                </Text>

                {!isAiPackageMode ? (
                  <View style={styles.successMetaCard}>
                    <View style={styles.successMetaTop}>
                      <Clock size={14} color="#15803D" />
                      <Text style={styles.successMetaTitle}>
                        {`Thời hạn học ${activatedCourseMeta?.durationMonths || courseDurationMonths} tháng · ${activatedCourseTime.detailNote}`}
                      </Text>
                    </View>
                    <Text style={styles.successMetaNote}>
                      {`${activatedCourseMeta?.includesMeet !== false ? 'Bao gồm học Google Meet cùng giảng viên. ' : ''}Khi hết thời hạn, khóa học sẽ bị khóa và tiến độ được đặt lại về ban đầu.`}
                    </Text>
                  </View>
                ) : null}

                <View style={styles.successActions}>
                  {isAiPackageMode ? (
                    <DewButton
                      variant="primary"
                      size="md"
                      label="Bắt đầu hỏi AI ngay"
                      icon={<Sparkles size={15} color="#FFFFFF" />}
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
                        label="Vào học ngay"
                        icon={<Play size={14} color="#FFFFFF" fill="#FFFFFF" />}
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
                {/* CỘT TRÁI: THÔNG TIN KHÓA HỌC & GIÁ GỌN */}
                <View style={[styles.leftCol, isTwoCol && styles.leftColWide]}>
                  <DewGradientFill colors={dewGradients.heroMintSky} direction="vertical" />

                  <View style={styles.leftTopGroup}>
                    {/* Hàng tiêu đề gọn: Mascot orb + Badge + Tên khóa học */}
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
                            {isAiPackageMode ? 'KHÔNG GIỚI HẠN AI' : 'MỞ TOÀN BỘ LỘ TRÌNH'}
                          </Text>
                        </View>
                        <Text style={styles.courseHeadline} numberOfLines={2}>
                          {isAiPackageMode ? aiPackage?.name : course?.name}
                        </Text>
                      </View>
                    </View>

                    {/* Thẻ giá gọn gàng */}
                    {!companionReadOnly ? (
                      <View style={styles.priceBox}>
                        <View style={styles.priceTopRow}>
                          <View style={styles.priceRow}>
                            <Text style={styles.priceMain}>{priceText || 'Trọn gói trung tâm'}</Text>
                            {hasDiscount ? <Text style={styles.priceOriginal}>{originalPriceText}</Text> : null}
                          </View>
                          <View style={styles.durationPill}>
                            <Clock size={11} color="#166534" />
                            <Text style={styles.durationPillText}>
                              {isAiPackageMode
                                ? (aiPackage?.durationLabel || 'Không giới hạn')
                                : `${courseDurationMonths} tháng`}
                            </Text>
                          </View>
                        </View>

                        {referralDiscountVnd > 0 ? (
                          <View style={styles.referralPill}>
                            <Text style={styles.referralPillText}>
                              {`Ưu đãi giới thiệu -${referralDiscountVnd.toLocaleString('vi-VN')}đ`}
                            </Text>
                          </View>
                        ) : null}

                        <Text style={styles.priceNote}>
                          {isAiPackageMode
                            ? 'Dùng chung trên Web & Mobile'
                            : 'Hết hạn cần gia hạn để tiếp tục lộ trình'}
                        </Text>
                      </View>
                    ) : null}

                    {/* Quyền lợi gọn với dấu tích trắng rõ nét */}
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
                  </View>

                  {!isNativeStoreApp && isTwoCol ? (
                    <Pressable
                      onPress={() => { void Linking.openURL(`tel:${HOTLINE_PHONE}`).catch(() => {}); }}
                      style={styles.hotlineCard}
                      accessibilityRole="button"
                      accessibilityLabel={`Gọi hotline ${HOTLINE_PHONE}`}
                    >
                      <Text style={styles.hotlineMuted}>Hotline hỗ trợ: </Text>
                      <Phone size={12} color="#15803D" />
                      <Text style={styles.hotlineStrong}> 0984 623 486</Text>
                    </Pressable>
                  ) : null}
                </View>

                {/* CỘT PHẢI */}
                <View style={[styles.rightCol, isTwoCol && styles.rightColWide]}>
                  <View style={styles.rightTopGroup}>
                    {!isAiPackageMode && !isNativeStoreApp ? (
                      <View style={styles.tabWrap}>
                        <Pressable
                          onPress={() => setActiveTab('qr')}
                          style={[styles.tabBtn, activeTab === 'qr' && styles.tabBtnActive]}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: activeTab === 'qr' }}
                        >
                          {activeTab === 'qr' ? (
                            <DewGradientFill colors={dewGradients.primary} direction="vertical" borderRadius={999} />
                          ) : null}
                          <Text style={[styles.tabText, activeTab === 'qr' && styles.tabTextActive]}>
                            Chuyển khoản QR
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={() => setActiveTab('code')}
                          style={[styles.tabBtn, activeTab === 'code' && styles.tabBtnActive]}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: activeTab === 'code' }}
                        >
                          {activeTab === 'code' ? (
                            <DewGradientFill colors={dewGradients.primary} direction="vertical" borderRadius={999} />
                          ) : null}
                          <Text style={[styles.tabText, activeTab === 'code' && styles.tabTextActive]}>
                            Nhập mã kích hoạt
                          </Text>
                        </Pressable>
                      </View>
                    ) : !companionReadOnly ? (
                      <View style={styles.aiSingleTabPill}>
                        <Text style={styles.aiSingleTabText}>
                          {isNativeStoreApp ? `Thanh toán qua ${storeBrand.fullName}` : 'Thanh toán chuyển khoản VietQR'}
                        </Text>
                      </View>
                    ) : null}

                    {activeTab === 'qr' || isNativeStoreApp ? (
                      companionReadOnly ? (
                        <View style={styles.companionCard}>
                          <Text style={styles.companionTitle}>Đồng bộ quyền truy cập</Text>
                          <Text style={styles.companionDesc}>
                            Quyền truy cập khóa học và gói Hỏi AI được đồng bộ trực tiếp theo tài khoản học viên của bạn.
                          </Text>
                          <Text style={styles.companionHint}>
                            Nếu tài khoản của bạn đã có quyền truy cập khóa học, bấm nút bên dưới để đồng bộ lại ngay.
                          </Text>
                          <DewButton
                            variant="primary"
                            size="md"
                            fullWidth
                            loading={restoring}
                            label={restoring ? 'Đang khôi phục...' : 'Khôi phục giao dịch mua'}
                            onPress={handleRestorePurchases}
                          />
                        </View>
                      ) : nativeIapActive ? (
                        <View style={styles.companionCard}>
                          <View style={styles.nativeStorePill}>
                            <Smartphone size={13} color="#15803D" />
                            <Text style={styles.nativeStorePillText}>{storeBrand.fullName}</Text>
                          </View>
                          <Text style={styles.companionTitle}>
                            {nativeProduct?.displayPrice
                              ? `Giá cửa hàng: ${nativeProduct.displayPrice}`
                              : `Giá dự kiến: ${priceText || 'Theo cửa hàng'}`}
                          </Text>
                          <View style={styles.nativeStoreSafeRow}>
                            <ShieldCheck size={15} color="#16A34A" style={{ marginTop: 2 }} />
                            <Text style={styles.companionDesc}>
                              {`Giao dịch được xử lý an toàn qua ${storeBrand.shortName}. Quyền học và hỏi AI sẽ mở khóa ngay khi cửa hàng xác nhận.`}
                            </Text>
                          </View>
                          {nativeError ? <Text style={styles.codeErrorText}>{nativeError}</Text> : null}
                          {statusNotice ? (
                            <View style={styles.noticeBox}>
                              <Text style={styles.noticeText}>{statusNotice}</Text>
                            </View>
                          ) : null}
                          <DewButton
                            variant="primary"
                            size="md"
                            fullWidth
                            loading={purchasingNative}
                            label={purchasingNative
                              ? 'Đang kết nối cửa hàng...'
                              : `${storeBrand.payButtonPrefix}${nativeProduct?.displayPrice ? ` · ${nativeProduct.displayPrice}` : (priceText ? ` · ${priceText}` : '')}`}
                            rightIcon={!purchasingNative ? <ArrowRight size={15} color="#FFFFFF" /> : undefined}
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
                      ) : (
                        <View style={styles.qrSection}>
                          <View style={styles.qrFrame}>
                            {loadingSession ? (
                              <View style={styles.qrCenterState}>
                                <ActivityIndicator color="#16A34A" />
                                <Text style={styles.qrStateMuted}>Đang tạo mã VietQR...</Text>
                              </View>
                            ) : sessionError ? (
                              <View style={styles.qrCenterState}>
                                <Text style={styles.qrErrorText}>{sessionError}</Text>
                                <DewButton
                                  variant="white"
                                  size="xs"
                                  label="Tạo lại QR"
                                  icon={<RefreshCw size={12} color="#15803D" />}
                                  onPress={() => { void initCheckout(); }}
                                />
                              </View>
                            ) : qrUrl ? (
                              <Image
                                source={{ uri: qrUrl }}
                                style={styles.qrImage}
                                resizeMode="contain"
                                accessibilityLabel="Mã VietQR thanh toán GiaSuTinHoc24h"
                              />
                            ) : (
                              <Text style={styles.qrMissingText}>
                                Trung tâm chưa cấu hình VietQR. Vui lòng nhắn Zalo hoặc gọi 0984 623 486 để nhận số tài khoản.
                              </Text>
                            )}
                          </View>

                          {paymentSession?.sessionId ? (
                            qrRemainingSec > 0 ? (
                              <View style={styles.countdownPill}>
                                <View style={styles.countdownDot} />
                                <Text style={styles.countdownText}>
                                  {`Đang chờ xác nhận tự động · Còn ${Math.floor(qrRemainingSec / 60)}:${String(qrRemainingSec % 60).padStart(2, '0')}`}
                                </Text>
                              </View>
                            ) : (
                              <View style={styles.expiredRow}>
                                <Text style={styles.expiredBadgeText}>Phiên QR đã hết hạn</Text>
                                <Pressable onPress={() => { void initCheckout(); }} style={styles.refreshQrBtn}>
                                  <RefreshCw size={11} color="#15803D" />
                                  <Text style={styles.refreshQrBtnText}>Tạo lại QR</Text>
                                </Pressable>
                              </View>
                            )
                          ) : (
                            <Text style={styles.autoActivateText}>Kích hoạt tự động sau 1-3 phút</Text>
                          )}

                          {qrUrl && !loadingSession && !sessionError ? (
                            <Pressable
                              onPress={() => {
                                void Share.share({
                                  message: `Mã QR thanh toán GiaSuTinHoc24h (${transferRef}): ${qrUrl}`,
                                  url: qrUrl,
                                }).catch(() => {});
                              }}
                              style={styles.shareQrBtn}
                              accessibilityRole="button"
                              accessibilityLabel="Lưu hoặc chia sẻ mã QR"
                            >
                              <Text style={styles.shareQrText}>Lưu / Chia sẻ mã QR</Text>
                            </Pressable>
                          ) : null}

                        {/* Bảng 4 dòng thông tin chuyển khoản kèm nút copy */}
                        <View style={styles.bankTable}>
                          {(bank?.bankName || bank?.bankCode) ? (
                            <View style={styles.bankRow}>
                              <Text style={styles.bankLabel}>Ngân hàng:</Text>
                              <Text style={styles.bankValueStrong}>{bank.bankName || bank.bankCode}</Text>
                            </View>
                          ) : null}

                          {bank?.accountNumber ? (
                            <View style={[styles.bankRow, styles.bankRowDivider]}>
                              <Text style={styles.bankLabel}>Số tài khoản:</Text>
                              <View style={styles.bankRightRow}>
                                <Text selectable style={styles.bankMonoValue}>{bank.accountNumber}</Text>
                                <Pressable
                                  onPress={() => { void handleCopy('acct', bank.accountNumber); }}
                                  style={styles.copyIconBtn}
                                  accessibilityRole="button"
                                  accessibilityLabel="Sao chép số tài khoản"
                                >
                                  {copiedKey === 'acct'
                                    ? <Check size={13} color="#16A34A" />
                                    : <Copy size={13} color="#475569" />}
                                </Pressable>
                              </View>
                            </View>
                          ) : null}

                          {priceNumber > 0 ? (
                            <View style={[styles.bankRow, styles.bankRowDivider]}>
                              <Text style={styles.bankLabel}>Số tiền:</Text>
                              <View style={styles.bankRightRow}>
                                <Text style={styles.bankValueStrong}>{priceText}</Text>
                                <Pressable
                                  onPress={() => { void handleCopy('amount', String(priceNumber)); }}
                                  style={styles.copyIconBtn}
                                  accessibilityRole="button"
                                  accessibilityLabel="Sao chép số tiền"
                                >
                                  {copiedKey === 'amount'
                                    ? <Check size={13} color="#16A34A" />
                                    : <Copy size={13} color="#475569" />}
                                </Pressable>
                              </View>
                            </View>
                          ) : null}

                          <View style={[styles.bankRow, styles.bankRowDivider]}>
                            <Text style={styles.bankLabel}>Nội dung CK:</Text>
                            <View style={styles.bankRightRow}>
                              <View style={styles.refBadge}>
                                <Text selectable style={styles.refBadgeText}>{transferRef}</Text>
                              </View>
                              <Pressable
                                onPress={() => { void handleCopy('ref', transferRef); }}
                                style={styles.copyIconBtn}
                                accessibilityRole="button"
                                accessibilityLabel="Sao chép nội dung chuyển khoản"
                              >
                                {copiedKey === 'ref'
                                  ? <Check size={13} color="#16A34A" />
                                  : <Copy size={13} color="#475569" />}
                              </Pressable>
                            </View>
                          </View>
                        </View>

                        {statusNotice ? (
                          <View style={styles.noticeBox}>
                            <Text style={styles.noticeText}>{statusNotice}</Text>
                          </View>
                        ) : null}
                      </View>
                      )
                    ) : (
                      <View style={styles.codeSection}>
                        <View style={styles.codeHintBox}>
                          <Text style={styles.codeHintText}>
                            Dành cho học viên đã nhận thẻ / mã kích hoạt từ trung tâm hoặc giáo viên phụ trách. Mỗi mã áp dụng một lần để mở toàn bộ khóa học.
                          </Text>
                        </View>
                        <Text style={styles.codeInputLabel}>Mã kích hoạt khóa học</Text>
                        <View style={styles.codeInputWrap}>
                          <KeyRound size={16} color="#16A34A" />
                          <TextInput
                            value={activationCode}
                            onChangeText={(val) => {
                              setActivationCode(val.toUpperCase());
                              if (codeError) setCodeError('');
                            }}
                            placeholder="Nhập mã kích hoạt (VD: DEW-XXXX-XXXX)"
                            placeholderTextColor="#94A3B8"
                            autoCapitalize="characters"
                            autoCorrect={false}
                            style={styles.codeTextInput}
                            accessibilityLabel="Mã kích hoạt khóa học"
                          />
                        </View>
                        {codeError ? <Text style={styles.codeErrorText}>{codeError}</Text> : null}
                      </View>
                    )}
                  </View>

                  {/* Cụm 2 nút đáy */}
                  <View style={styles.ctaStack}>
                    {activeTab === 'qr' ? (
                      !companionReadOnly && !nativeIapActive ? (
                        <DewButton
                          variant="primary"
                          size="md"
                          fullWidth
                          loading={checkingNow || loadingSession}
                          label={checkingNow ? 'Đang kiểm tra giao dịch...' : 'Tôi đã chuyển khoản - Kiểm tra ngay'}
                          rightIcon={!checkingNow ? <ArrowRight size={15} color="#FFFFFF" /> : undefined}
                          onPress={() => { void handleManualCheck(); }}
                        />
                      ) : null
                    ) : (
                      <DewButton
                        variant="primary"
                        size="md"
                        fullWidth
                        loading={redeeming}
                        label={redeeming ? 'Đang xác thực mã...' : 'Kích hoạt khóa học ngay'}
                        rightIcon={!redeeming ? <ArrowRight size={15} color="#FFFFFF" /> : undefined}
                        onPress={() => { void handleRedeemCode(); }}
                      />
                    )}

                    {!isNativeStoreApp ? (
                      <View style={styles.secondaryActionRow}>
                        <Pressable
                          onPress={handleOpenZalo}
                          style={styles.secondaryActionBtn}
                          accessibilityRole="button"
                          accessibilityLabel="Nhắn Zalo tư vấn trước khi đăng ký"
                        >
                          <View style={styles.zaloTag}>
                            <Text style={styles.zaloTagText}>Zalo</Text>
                          </View>
                          <Text style={styles.zaloBtnLabel} numberOfLines={1}>Tư vấn Zalo</Text>
                        </Pressable>

                        {!isTwoCol ? (
                          <Pressable
                            onPress={() => { void Linking.openURL(`tel:${HOTLINE_PHONE}`).catch(() => {}); }}
                            style={styles.secondaryActionBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Gọi hotline ${HOTLINE_PHONE}`}
                          >
                            <Phone size={13} color="#16A34A" />
                            <Text style={styles.zaloBtnLabel} numberOfLines={1}>0984 623 486</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}

                    {__DEV__ && !companionReadOnly && !nativeIapActive && activeTab === 'qr' && paymentSession?.sessionId ? (
                      <Pressable
                        onPress={() => { void handleSimulatePaid(); }}
                        disabled={simulating}
                        style={styles.devSimBtn}
                      >
                        <Text style={styles.devSimText}>
                          {simulating ? 'Đang giả lập...' : 'Giả lập chuyển khoản thành công (Dev)'}
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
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
    padding: 12,
  },
  shell: {
    position: 'relative',
    width: '100%',
    maxWidth: 480,
    maxHeight: '90%',
    borderRadius: 28,
    backgroundColor: dewColors.modalBg,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
  },
  shellWide: {
    maxWidth: 740,
  },
  orbLeft: {
    position: 'absolute',
    top: 28,
    left: -14,
    zIndex: 0,
  },
  orbRight: {
    position: 'absolute',
    top: 84,
    right: -10,
    zIndex: 0,
  },
  topAccent: {
    height: 4,
    width: '100%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(220, 252, 231, 0.85)',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  headerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    flexGrow: 1,
  },
  oneColStack: {
    flexDirection: 'column',
  },
  twoColGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  leftCol: {
    position: 'relative',
    overflow: 'hidden',
    padding: 14,
    gap: 10,
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(220, 252, 231, 0.85)',
  },
  leftColWide: {
    flex: 5,
    borderBottomWidth: 0,
    borderRightWidth: 1,
    borderRightColor: 'rgba(220, 252, 231, 0.85)',
  },
  leftTopGroup: {
    gap: 10,
  },
  courseHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  mascotOrb: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    shadowColor: '#22C55E',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  mascotImg: {
    width: 40,
    height: 40,
  },
  courseHeaderTextCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
    alignItems: 'flex-start',
  },
  pillSolid: {
    borderRadius: 999,
    backgroundColor: '#16A34A',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pillGradientText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.5,
    color: '#FFFFFF',
  },
  courseHeadline: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0F172A',
    lineHeight: 20,
  },
  benefitsList: {
    gap: 6,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
  },
  benefitCheck: {
    width: 16,
    height: 16,
    borderRadius: 8,
    marginTop: 1,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16.5,
    color: '#334155',
  },
  priceBox: {
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(187, 247, 208, 0.7)',
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 5,
  },
  priceTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  durationPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
  },
  referralPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 9,
    paddingVertical: 2.5,
  },
  referralPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#92400E',
  },
  priceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    gap: 6,
  },
  priceMain: {
    fontSize: 20,
    fontWeight: '900',
    color: '#15803D',
  },
  priceOriginal: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#94A3B8',
    textDecorationLine: 'line-through',
  },
  priceNote: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
  },
  hotlineCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(187, 247, 208, 0.75)',
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  hotlineMuted: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
  },
  hotlineStrong: {
    fontSize: 12,
    fontWeight: '900',
    color: '#15803D',
  },
  rightCol: {
    padding: 14,
    gap: 11,
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
  },
  rightColWide: {
    flex: 7,
  },
  rightTopGroup: {
    gap: 10,
  },
  tabWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F1F5F9',
    padding: 3,
  },
  tabBtn: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {},
  tabText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  aiSingleTabPill: {
    alignSelf: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  aiSingleTabText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#166534',
  },
  qrSection: {
    gap: 8,
  },
  qrFrame: {
    alignSelf: 'center',
    width: 142,
    height: 142,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#BBF7D0',
    backgroundColor: '#FFFFFF',
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  secondaryActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
  },
  badge3dWrap: {
    position: 'relative',
    overflow: 'hidden',
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge3dLetter: {
    fontSize: 22,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  qrImage: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
  },
  qrCenterState: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  qrStateMuted: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  qrErrorText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#E11D48',
    textAlign: 'center',
  },
  qrMissingText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
    textAlign: 'center',
    lineHeight: 16,
  },
  autoActivateText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
  },
  bankTable: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    overflow: 'hidden',
  },
  bankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bankRowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  bankLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  bankRightRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  bankValueStrong: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'right',
  },
  bankMonoValue: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  refBadge: {
    flexShrink: 1,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  refBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#166534',
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  copyIconBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticeBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    padding: 10,
  },
  noticeText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#92400E',
    textAlign: 'center',
  },
  codeSection: {
    gap: 10,
    paddingVertical: 4,
  },
  codeHintBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    backgroundColor: '#F0FDF4',
    padding: 12,
  },
  codeHintText: {
    fontSize: 12,
    fontWeight: '500',
    lineHeight: 17,
    color: '#475569',
  },
  codeInputLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
  },
  codeInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#BBF7D0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    minHeight: 46,
  },
  codeTextInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.8,
  },
  codeErrorText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#E11D48',
  },
  ctaStack: {
    gap: 8,
  },
  zaloRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  zaloTag: {
    borderRadius: 6,
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  zaloTagText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#0369A1',
  },
  zaloBtnLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  devSimBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
    paddingVertical: 7,
    alignItems: 'center',
  },
  devSimText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#92400E',
  },
  successBox: {
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  successMascotRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successMascotImg: {
    width: 82,
    height: 82,
  },
  successPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  successPillText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
    color: '#166534',
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  successDesc: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 19,
    color: '#475569',
    textAlign: 'center',
    maxWidth: 420,
  },
  successMetaCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    padding: 12,
    gap: 4,
  },
  successMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  successMetaTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#166534',
    flexShrink: 1,
  },
  successMetaNote: {
    fontSize: 11,
    fontWeight: '500',
    color: '#15803D',
    textAlign: 'center',
    lineHeight: 16,
  },
  successActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
  },
  companionCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    padding: 14,
    gap: 8,
  },
  companionTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#166534',
  },
  companionDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#1E293B',
  },
  companionHint: {
    fontSize: 12,
    lineHeight: 17,
    color: '#475569',
  },
  nativeStorePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  nativeStorePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  nativeStoreSafeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  countdownPill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  countdownDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  countdownText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
  },
  expiredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  expiredBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#B45309',
  },
  refreshQrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  refreshQrBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#15803D',
  },
  shareQrBtn: {
    alignSelf: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  shareQrText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#334155',
  },
  successCelebrationStars: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  successCelebrationText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#D97706',
  },
  storeLegalBox: {
    width: '100%',
    gap: 6,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: '#DCFCE7',
  },
  storeLegalText: {
    fontSize: 11,
    lineHeight: 16,
    color: '#475569',
    textAlign: 'center',
  },
  storeLegalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  storeLegalLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#15803D',
    textDecorationLine: 'underline',
  },
  storeLegalSep: {
    fontSize: 11,
    color: '#94A3B8',
  },
});
