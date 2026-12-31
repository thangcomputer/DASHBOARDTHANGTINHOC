import React, { useEffect, useRef, useState } from 'react';
import { Alert, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ShieldCheck, Smartphone, X } from 'lucide-react-native';
import { PrimaryButton } from './ui';
import {
  fetchNativeStoreProducts,
  getNativeStoreBrand,
  purchaseViaNativeStore,
  restoreViaNativeStore,
  type NativeStoreProductInfo,
} from '../services/nativeIapService';
import { navigationRef } from '../navigation/navigationRef';
import type { MobileBillingVerifyRequest } from '../services/subscriptionApi';
import { triggerDewHaptic } from '../utils/dewHaptics';
import { brandScale, colors, radius, spacing, typography } from '../theme/tokens';

const STORE_TERMS_URL = process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL || 'https://dashboard.giasutinhoc24h.com/terms-of-service';
const STORE_PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || 'https://dashboard.giasutinhoc24h.com/privacy-policy';

export type CoursePaymentCheckout = {
  sessionId: string;
  ref: string;
  amount: number;
  courseTitle: string;
  productCategory?: MobileBillingVerifyRequest['productCategory'];
  targetEntityId?: string;
  storeProductId?: string;
  storeType?: 'in-app' | 'subs';
  isConsumable?: boolean;
};

function formatVnd(value: number) {
  return `${Math.round(Number(value) || 0).toLocaleString('vi-VN')}đ`;
}

/**
 * Modal Đồng bộ quyền khóa học & Thanh toán cửa hàng chuẩn Apple App Store / Google Play.
 * Đã loại bỏ hoàn toàn chuyển khoản ngân hàng & mã QR ngoài cửa hàng.
 */
export function CoursePaymentModal({
  checkout,
  onClose,
  onPaid,
  title: _title = 'Đồng bộ quyền truy cập',
  getSession: _getSession,
  simulate: _simulate,
}: {
  checkout: CoursePaymentCheckout | null;
  onClose: () => void;
  onPaid: () => void;
  title?: string;
  getSession?: (sessionId: string) => Promise<{ paid: boolean }>;
  simulate?: (sessionId: string) => Promise<unknown>;
}) {
  const nativeIapActive = (Platform.OS === 'ios' || Platform.OS === 'android')
    && process.env.EXPO_PUBLIC_NATIVE_IAP_ENABLED === 'true';
  const companionReadOnly = !nativeIapActive;
  const storeBrand = getNativeStoreBrand();

  const [restoring, setRestoring] = useState(false);
  const [purchasingNative, setPurchasingNative] = useState(false);
  const [nativeProduct, setNativeProduct] = useState<NativeStoreProductInfo | null>(null);
  const [nativeError, setNativeError] = useState('');
  const firedRef = useRef(false);
  const onPaidRef = useRef(onPaid);
  onPaidRef.current = onPaid;
  const storeSku = checkout?.storeProductId || '';
  const storeType = checkout?.storeType || 'in-app';

  useEffect(() => {
    firedRef.current = false;
    if (!checkout || !nativeIapActive || !storeSku) {
      setNativeProduct(null);
      setNativeError('');
      return undefined;
    }
    let cancelled = false;
    setNativeError('');
    fetchNativeStoreProducts([storeSku], storeType)
      .then((map) => {
        if (!cancelled) setNativeProduct(map[storeSku] || null);
      })
      .catch(() => {
        if (!cancelled) setNativeProduct(null);
      });
    return () => { cancelled = true; };
  }, [checkout, nativeIapActive, storeSku, storeType]);

  const handleRestorePurchases = async () => {
    if (restoring) return;
    triggerDewHaptic('tap');
    setRestoring(true);
    try {
      const res = await restoreViaNativeStore();
      Alert.alert(companionReadOnly ? 'Đồng bộ quyền truy cập' : 'Khôi phục giao dịch mua', res.message);
      if (
        res.data.reconciledCount > 0
        || (res.data.verifiedFromStoreCount || 0) > 0
        || res.data.restoredCourseIds.length > 0
        || (res.data.restoredClassIds?.length || 0) > 0
      ) {
        onPaidRef.current();
      }
    } catch (error) {
      triggerDewHaptic('wrong');
      Alert.alert(
        companionReadOnly ? 'Không thể đồng bộ quyền học' : 'Không thể khôi phục',
        error instanceof Error ? error.message : 'Vui lòng thử lại.',
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleContactSupport = () => {
    onClose();
    requestAnimationFrame(() => {
      if (navigationRef.isReady()) navigationRef.navigate('Support');
    });
  };

  const handleNativePurchase = async () => {
    if (!checkout || purchasingNative || !nativeIapActive) return;
    if (!checkout.storeProductId || !checkout.productCategory) {
      setNativeError('Gói học này hiện chưa khả dụng trên cửa hàng. Vui lòng thử lại sau.');
      return;
    }
    triggerDewHaptic('medium');
    setNativeError('');
    setPurchasingNative(true);
    try {
      const outcome = await purchaseViaNativeStore({
        productId: checkout.storeProductId,
        productCategory: checkout.productCategory,
        targetEntityId: checkout.targetEntityId || checkout.storeProductId,
        storeType: checkout.storeType || 'in-app',
        isConsumable: Boolean(checkout.isConsumable),
        fallbackAmount: checkout.amount,
        courseTitle: checkout.courseTitle,
      });
      if (outcome.status === 'cancelled') return;
      if (outcome.status === 'pending') {
        Alert.alert('Đang chờ xác nhận', outcome.message);
        return;
      }
      if (!firedRef.current) {
        firedRef.current = true;
        onPaidRef.current();
      }
    } catch (err) {
      triggerDewHaptic('wrong');
      setNativeError(err instanceof Error ? err.message : 'Không thể hoàn tất giao dịch cửa hàng.');
    } finally {
      setPurchasingNative(false);
    }
  };

  const storePriceLabel = nativeProduct?.displayPrice || (checkout ? formatVnd(checkout.amount) : '');

  return (
    <Modal visible={Boolean(checkout)} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {companionReadOnly ? 'Đồng bộ quyền truy cập' : storeBrand.fullName}
            </Text>
            <Pressable
              onPress={onClose}
              style={styles.close}
              accessibilityRole="button"
              accessibilityLabel="Đóng hộp thoại"
            >
              <X size={20} color={colors.muted} />
            </Pressable>
          </View>
          {checkout ? <Text style={styles.course} numberOfLines={2}>{checkout.courseTitle}</Text> : null}
          {companionReadOnly ? (
            <View style={styles.companionBox}>
              <Text style={styles.companionText}>
                Quyền khóa học được đồng bộ theo tài khoản của bạn.
              </Text>
              <PrimaryButton
                title="Liên hệ hỗ trợ"
                onPress={handleContactSupport}
              />
              <PrimaryButton
                title={restoring ? 'Đang đồng bộ…' : 'Đồng bộ quyền đã có'}
                onPress={() => { void handleRestorePurchases(); }}
                loading={restoring}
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
            <View style={styles.nativeBox}>
              <View style={styles.nativeBadge}>
                <Smartphone size={14} color={colors.brandDark} />
                <Text style={styles.nativeBadgeText}>{storeBrand.shortName}</Text>
              </View>
              <View style={styles.nativePriceCard}>
                <Text style={styles.nativePriceLabel}>Giá hiển thị trên cửa hàng</Text>
                <Text style={styles.nativePriceValue}>{storePriceLabel}</Text>
              </View>
              <View style={styles.nativeSafeRow}>
                <ShieldCheck size={16} color={colors.brand} />
                <Text style={styles.nativeSafeText}>
                  {`Thanh toán an toàn trực tiếp qua ${storeBrand.shortName}. Quyền học được đồng bộ ngay sau khi cửa hàng xác nhận.`}
                </Text>
              </View>
              {nativeError ? <Text style={styles.nativeError}>{nativeError}</Text> : null}
              <PrimaryButton
                title={purchasingNative ? 'Đang kết nối cửa hàng…' : `${storeBrand.payButtonPrefix} · ${storePriceLabel}`}
                onPress={() => { void handleNativePurchase(); }}
                loading={purchasingNative}
              />
              <PrimaryButton
                title={restoring ? 'Đang khôi phục…' : 'Khôi phục giao dịch mua'}
                variant="secondary"
                onPress={() => { void handleRestorePurchases(); }}
                loading={restoring}
              />
              <View style={styles.storeLegalBox}>
                <Text style={styles.storeLegalText}>
                  {storeType === 'subs'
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
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    fontSize: typography.title,
    fontWeight: '800',
    color: colors.ink,
    flex: 1,
  },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  course: {
    fontSize: typography.body,
    fontWeight: '700',
    color: colors.brandDark,
  },
  companionBox: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  companionText: {
    fontSize: 13,
    lineHeight: 20,
    color: colors.ink,
  },
  muted: {
    fontSize: typography.caption,
    color: colors.muted,
    lineHeight: 18,
  },
  nativeBox: {
    gap: spacing.sm,
  },
  nativeBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
  },
  nativeBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brandDark,
  },
  nativePriceCard: {
    borderRadius: radius.lg,
    padding: spacing.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  nativePriceLabel: {
    fontSize: 12,
    color: colors.muted,
  },
  nativePriceValue: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.brandDark,
    marginTop: 2,
  },
  nativeSafeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  nativeSafeText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.ink,
  },
  nativeError: {
    fontSize: 12,
    color: brandScale[600],
    fontWeight: '600',
  },
  storeLegalBox: {
    gap: 8,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  storeLegalText: {
    fontSize: 11,
    lineHeight: 16,
    color: colors.muted,
    textAlign: 'center',
  },
  storeLegalLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 4,
  },
  storeLegalLink: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.brandDark,
    textDecorationLine: 'underline',
  },
  storeLegalSep: {
    fontSize: 12,
    color: colors.muted,
  },
});
