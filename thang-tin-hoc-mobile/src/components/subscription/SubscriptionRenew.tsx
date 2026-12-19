import React, { useEffect, useState } from 'react';
import { Alert, DeviceEventEmitter, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BookOpen, CalendarClock, CalendarX2, ChevronDown, Crown, History, KeyRound, LogOut, Ticket } from 'lucide-react-native';
import { CtaArrowBadge } from '../ui/CtaArrowBadge';
import { useAuth } from '../../app/AuthContext';
import { navigationRef } from '../../navigation/navigationRef';
import { restoreViaNativeStore } from '../../services/nativeIapService';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import {
  formatActivationCodeInput,
  formatExpiryDate,
  subscriptionApi,
  type SubscriptionOverview,
} from '../../services/subscriptionApi';
import { DuoButton } from '../duo/DuoButton';
import { StandardBottomSheet } from '../StandardBottomSheet';
import { isFreePortalMenu } from '../../utils/freePortalHelper';
import { colors, radius, spacing, tabularNums } from '../../theme/tokens';
import { DAILY_PRACTICE_STATS_EVENT, dailyPracticeApi, type DpStats } from '../../services/dailyPracticeApi';
import { resolveTodayXpSidebar } from '../../../../shared/subscription/xpDailyLine.mjs';

const gradient = (from: string, to: string) => ({ backgroundColor: to, backgroundImage: `linear-gradient(135deg, ${from} 0%, ${to} 100%)` } as never);
const formatVnd = (value: number) => `${Math.round(Number(value) || 0).toLocaleString('vi-VN')}đ`;

/** Nhập mã kích hoạt / khôi phục giao dịch hoặc chuyển sang đăng ký khóa học (Meet tích hợp trong khóa học). */
export function SubscriptionRenewPanel({ overview: _overview, onRenewed }: { overview: SubscriptionOverview; onRenewed: () => void }) {
  const [code, setCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const isNativeStoreApp = Platform.OS === 'ios' || Platform.OS === 'android';

  const redeem = async () => {
    if (code.length < 13 || redeeming) return;
    setRedeeming(true);
    try {
      const result = await subscriptionApi.redeem(code);
      Alert.alert('Kích hoạt thành công', `Tài khoản đã được kích hoạt ${result.redeemedPlanLabel || result.planLabel}.`);
      setCode('');
      onRenewed();
    } catch (error) {
      Alert.alert('Không kích hoạt được', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setRedeeming(false);
    }
  };

  const handleRestore = async () => {
    if (restoring) return;
    triggerDewHaptic('tap');
    setRestoring(true);
    try {
      const res = await restoreViaNativeStore();
      Alert.alert('Khôi phục giao dịch mua', res.message);
      if (res.data.reconciledCount > 0 || (res.data.verifiedFromStoreCount || 0) > 0) {
        onRenewed();
      }
    } catch (error) {
      triggerDewHaptic('wrong');
      Alert.alert('Không thể khôi phục', error instanceof Error ? error.message : 'Vui lòng thử lại.');
    } finally {
      setRestoring(false);
    }
  };

  const openCourses = () => {
    triggerDewHaptic('tap');
    onRenewed();
    if (navigationRef.isReady()) {
      navigationRef.navigate('StudentCourses' as never);
    }
  };

  return (
    <View style={styles.gap}>
      <View style={styles.courseInfoBox}>
        <View style={styles.headRow}>
          <BookOpen size={16} color="#16A34A" />
          <Text style={styles.sectionTitle}>Học trực tiếp Google Meet đã gộp trong Khóa học</Text>
        </View>
        <Text style={styles.muted}>
          {isNativeStoreApp
            ? 'Mỗi khóa học GiaSuTinHoc24h đã bao gồm video bài giảng, bài tập thực hành và quyền học trực tuyến cùng giảng viên. Bạn có thể xem danh sách khóa học hoặc đồng bộ lại quyền đã sở hữu.'
            : 'Mỗi khóa học GiaSuTinHoc24h đã bao gồm video bài giảng, bài tập thực hành và quyền học qua Google Meet cùng giảng viên. Hãy chọn khóa học phù hợp hoặc nhập mã kích hoạt từ trung tâm.'}
        </Text>
        <DuoButton
          variant="primary"
          size="lg"
          fullWidth
          text="Xem danh sách khóa học"
          rightIcon={<CtaArrowBadge size="md" />}
          onPress={openCourses}
          accessibilityLabel="Xem danh sách khóa học"
        />
        {isNativeStoreApp ? (
          <DuoButton
            variant="secondary"
            size="sm"
            fullWidth
            loading={restoring}
            text={restoring ? 'Đang khôi phục giao dịch…' : 'Khôi phục giao dịch mua'}
            onPress={() => { void handleRestore(); }}
          />
        ) : null}
      </View>

      {!isNativeStoreApp ? (
        <View style={styles.codeBox}>
          <View style={styles.headRow}><Ticket size={16} color={colors.brand} /><Text style={styles.sectionTitle}>Có mã kích hoạt?</Text></View>
          <View style={styles.codeRow}>
            <View style={styles.codeInputWrap}>
              <KeyRound size={16} color="#94A3B8" />
              <TextInput
                value={code}
                onChangeText={(value) => setCode(formatActivationCodeInput(value))}
                placeholder="TTH-XXXX-XXXX"
                placeholderTextColor="#94A3B8"
                autoCapitalize="characters"
                autoCorrect={false}
                style={styles.codeInput}
                accessibilityLabel="Mã kích hoạt"
              />
            </View>
            <DuoButton
              variant="primary"
              size="md"
              text="Kích hoạt"
              loading={redeeming}
              disabled={code.length < 13 || redeeming}
              onPress={() => { void redeem(); }}
              style={styles.codeButton}
            />
          </View>
          <Text style={styles.muted}>Nhập mã do trung tâm cấp (TTH-XXXX-XXXX) để mở quyền truy cập khóa học.</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Màn khóa khi hết hạn: nhập mã kích hoạt / chọn khóa học / đăng xuất. */
export function SubscriptionExpiredScreen() {
  const { subscription, refreshSubscription, signOut, user } = useAuth();
  if (!subscription) return null;
  const neverActivated = !subscription.subscription.activated;
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.screenContent}>
      <View style={styles.hero}>
        <View style={[styles.heroIcon, gradient('#22C55E', '#15803D')]}><CalendarX2 size={30} color="#FFFFFF" /></View>
        <Text style={styles.heroTitle}>{neverActivated ? 'Tài khoản chưa được kích hoạt' : 'Tài khoản đã hết hạn'}</Text>
        <Text style={styles.heroText}>
          {neverActivated
            ? 'Tài khoản của bạn hiện chưa có khóa học đang hoạt động. Bạn có thể xem danh sách khóa học hoặc đồng bộ lại quyền đã sở hữu.'
            : `Tài khoản của ${user?.name || 'bạn'} đã hết hạn ngày ${formatExpiryDate(subscription.subscription.expiresAt)}. Vui lòng đồng bộ lại quyền học để tiếp tục - tiến độ học vẫn được giữ nguyên.`}
        </Text>
        <DuoButton
          variant="secondary"
          size="md"
          text="Đăng xuất"
          icon={<LogOut size={15} color={colors.ink} />}
          onPress={() => { void signOut(); }}
        />
      </View>
      <View style={styles.card}>
        <SubscriptionRenewPanel overview={subscription} onRenewed={() => { void refreshSubscription(); }} />
      </View>
    </ScrollView>
  );
}

/** Thẻ trạng thái tài khoản/khóa học cho Hồ sơ / drawer. */
export const SubscriptionStatusCard = React.memo(function SubscriptionStatusCard({
  compact = false,
  variant = 'default',
}: {
  compact?: boolean;
  variant?: 'default' | 'drawer';
}) {
  const { user, subscription, refreshSubscription } = useAuth();
  const [open, setOpen] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [dpStats, setDpStats] = useState<DpStats | null>(() => dailyPracticeApi.peekOverview()?.stats ?? null);

  useEffect(() => {
    const subEv = DeviceEventEmitter.addListener(
      DAILY_PRACTICE_STATS_EVENT,
      (detail?: Partial<DpStats> & { stats?: Partial<DpStats> }) => {
        const patch = detail?.stats ? { ...detail.stats } : detail;
        if (patch) setDpStats((prev) => ({ ...prev, ...patch } as DpStats));
      },
    );
    if (!user || user.role !== 'student' || user.previewMode) {
      return () => subEv.remove();
    }
    const cachedStats = dailyPracticeApi.peekOverview()?.stats;
    if (cachedStats) {
      setDpStats((prev) => prev || cachedStats);
      return () => subEv.remove();
    }
    let alive = true;
    dailyPracticeApi.overview()
      .then((data) => {
        if (alive && data?.stats) setDpStats(data.stats);
      })
      .catch(() => {});
    return () => {
      alive = false;
      subEv.remove();
    };
  }, [user?.id, user?.role, user?.previewMode]);

  if (!subscription) return null;

  const isBrandStudent = Boolean(user && user.role === 'student' && !isFreePortalMenu(user));
  const sub = subscription.subscription;
  const expiring = sub.state === 'expiring';
  const isLifetime = sub.state === 'lifetime' && (!sub.freeTier || Boolean(sub.meetLifetime) || isBrandStudent);
  const hasActivePaid = (sub.state === 'active' || sub.state === 'expiring') || isLifetime || isBrandStudent;
  const isFree = !isBrandStudent && (sub.freeTier === true || (!hasActivePaid && !isLifetime));
  const isDrawer = variant === 'drawer';

  const actionLabel = isFree ? 'Khóa học' : 'Kích hoạt';
  const rawPlanLabel = String(sub.planLabel || 'học').trim();
  const planTitle = isFree
    ? 'Gói miễn phí'
    : isBrandStudent
      ? 'Gói Khóa học'
      : isLifetime
        ? 'Gói Vĩnh viễn'
        : rawPlanLabel.toLowerCase().startsWith('gói')
          ? rawPlanLabel
          : `Gói ${rawPlanLabel}`;
  const sidebarXpLine = resolveTodayXpSidebar(dpStats, sub).line;
  const daysLine = (isFree || isBrandStudent || isLifetime)
    ? sidebarXpLine
    : `Còn ${sub.daysLeft ?? 0} ngày`;

  if (isDrawer) {
    return (
      <>
        <View
          style={[
            styles.drawerSubCard,
            isLifetime
              ? (isBrandStudent ? styles.drawerSubCardBrand : styles.drawerSubCardLifetime)
              : expiring
                ? styles.drawerSubCardExpiring
                : isBrandStudent
                  ? styles.drawerSubCardBrand
                  : styles.drawerSubCardActive,
          ]}
        >
          <View style={styles.drawerSubMain}>
            <View
              style={[
                styles.drawerSubIconBox,
                isLifetime
                  ? (isBrandStudent ? { backgroundColor: '#DCFCE7' } : styles.drawerSubIconLifetime)
                  : expiring
                    ? styles.drawerSubIconExpiring
                    : isBrandStudent
                      ? { backgroundColor: '#DCFCE7' }
                      : styles.drawerSubIconActive,
              ]}
            >
              {isLifetime && !isBrandStudent ? (
                <Crown size={13} color="#FBBF24" />
              ) : (
                <CalendarClock size={13} color={isBrandStudent ? '#16A34A' : (expiring ? '#FB923C' : '#4ADE80')} />
              )}
            </View>
            <View style={styles.drawerSubCopy}>
              <Text
                numberOfLines={2}
                style={[
                  styles.drawerSubTitle,
                  isLifetime && !isBrandStudent && styles.drawerSubTextLifetime,
                  isBrandStudent && { color: '#14532D' },
                ]}
              >
                {planTitle}
              </Text>
              <View style={styles.drawerSubMetaRow}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.drawerSubDays,
                    styles.drawerSubDaysFlex,
                    isBrandStudent ? { color: '#15803D' } : null,
                  ]}
                >
                  {daysLine}
                </Text>
                {isLifetime && !isBrandStudent ? (
                  <View style={styles.drawerSubTag}>
                    <Text style={styles.drawerSubTagText}>VĨNH VIỄN</Text>
                  </View>
                ) : isBrandStudent ? null : (
                  <Pressable
                    onPress={() => setOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={actionLabel}
                    style={({ pressed }) => [
                      styles.drawerSubCta,
                      pressed && { transform: [{ translateY: 1 }], opacity: 0.9 },
                    ]}
                  >
                    <Text style={styles.drawerSubCtaText}>{actionLabel}</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
        </View>

        {open ? (
          <StandardBottomSheet
            visible={open}
            onClose={() => setOpen(false)}
            title="Khóa học & Kích hoạt"
            subtitle="Chọn khóa học phù hợp hoặc nhập mã kích hoạt"
            icon={<Crown size={18} color={colors.brand} />}
          >
            <SubscriptionRenewPanel
              overview={subscription}
              onRenewed={() => {
                setOpen(false);
                void refreshSubscription();
              }}
            />
          </StandardBottomSheet>
        ) : null}
      </>
    );
  }

  const history = subscription.history || [];

  return (
    <>
      {compact ? (
        <View style={[styles.statusCard, styles.statusCardCompact, expiring && styles.statusCardExpiring]}>
          <View style={[styles.statusIcon, isBrandStudent ? gradient('#22C55E', '#16A34A') : isLifetime ? gradient('#22C55E', '#15803D') : expiring ? gradient('#FBBF24', '#EA580C') : gradient('#22C55E', '#16A34A')]}>
            <CalendarClock size={16} color="#FFFFFF" />
          </View>
          <View style={styles.flex}>
            <Text numberOfLines={1} style={styles.statusTitle}>{planTitle}</Text>
            <Text numberOfLines={1} style={[styles.statusDaysGreen, isBrandStudent && { color: '#16A34A' }]}>{daysLine}</Text>
          </View>
          {!isLifetime && !isBrandStudent ? (
            <DuoButton variant="primary" size="sm" text={actionLabel} onPress={() => setOpen(true)} accessibilityLabel={actionLabel} />
          ) : null}
        </View>
      ) : (
        <View style={styles.profileSubCard}>
          <View style={styles.profileSubHeader}>
            <Crown size={18} color={isBrandStudent ? '#22C55E' : (isFree ? '#22C55E' : '#F59E0B')} />
            <Text style={[styles.profileSubHeaderTitle, isBrandStudent && { color: '#0F172A' }]}>
              {isFree ? 'Gói miễn phí' : 'Gói Khóa học'}
            </Text>
          </View>

          <View style={[styles.profileSubInnerBox, expiring && styles.statusCardExpiring]}>
            <View style={[styles.profileSubIcon, isBrandStudent ? gradient('#22C55E', '#16A34A') : isLifetime ? gradient('#22C55E', '#15803D') : expiring ? gradient('#FBBF24', '#EA580C') : gradient('#22C55E', '#16A34A')]}>
              <CalendarClock size={22} color="#FFFFFF" />
            </View>
            <View style={styles.flex}>
              <Text numberOfLines={1} style={styles.statusTitle}>{planTitle}</Text>
              <Text numberOfLines={1} style={[styles.statusDaysGreen, isBrandStudent && { color: '#16A34A' }]}>{daysLine}</Text>
            </View>
            {(!isLifetime || isFree) && !isBrandStudent ? (
              <DuoButton variant="primary" size="sm" text={actionLabel} onPress={() => setOpen(true)} accessibilityLabel={actionLabel} />
            ) : null}
          </View>

          {history.length > 0 ? (
            <View style={styles.historySection}>
              <View style={styles.historyHeader}>
                <History size={14} color="#64748B" />
                <Text style={styles.historyHeaderText}>Lịch sử kích hoạt</Text>
              </View>
              <View style={styles.historyList}>
                {(showAllHistory ? history : history.slice(0, 3)).map((h, idx) => {
                  const sourceText = h.source === 'code'
                    ? 'Mã kích hoạt'
                    : h.source === 'admin'
                      ? 'Trung tâm cập nhật'
                      : 'Thanh toán';
                  const rowLabel = `${sourceText} · ${h.planLabel || h.plan || 'Gói học'}${h.amount ? ` · ${formatVnd(h.amount)}` : ''}`;
                  return (
                    <View key={h.id || String(idx)} style={[styles.historyRow, idx > 0 && styles.historyRowDivider]}>
                      <Text numberOfLines={1} style={styles.historyRowLeft}>{rowLabel}</Text>
                      <Text style={styles.historyRowDate}>{h.createdAt ? formatExpiryDate(h.createdAt) : '-'}</Text>
                    </View>
                  );
                })}
              </View>
              {history.length > 3 ? (
                <Pressable
                  onPress={() => setShowAllHistory((prev) => !prev)}
                  style={styles.historyToggleBtn}
                  accessibilityRole="button"
                  accessibilityLabel={showAllHistory ? 'Thu gọn lịch sử kích hoạt' : 'Xem thêm lịch sử kích hoạt'}
                >
                  <Text style={styles.historyToggleText}>
                    {showAllHistory ? 'Thu gọn' : `Xem thêm (${history.length - 3})`}
                  </Text>
                  <View style={showAllHistory ? styles.chevronRotated : undefined}>
                    <ChevronDown size={14} color="#16A34A" />
                  </View>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      )}
      {open ? (
        <StandardBottomSheet
          visible={open}
          onClose={() => setOpen(false)}
          title="Khóa học & Kích hoạt"
          subtitle="Chọn khóa học phù hợp hoặc nhập mã kích hoạt"
          icon={<Crown size={18} color={colors.brand} />}
        >
          <SubscriptionRenewPanel
            overview={subscription}
            onRenewed={() => {
              setOpen(false);
              void refreshSubscription();
            }}
          />
        </StandardBottomSheet>
      ) : null}
    </>
  );
});

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  gap: { gap: spacing.lg },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  muted: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  courseInfoBox: { gap: spacing.sm, padding: spacing.md, borderRadius: 16, borderWidth: 1, borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  codeBox: { gap: spacing.sm, padding: spacing.md, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: '#CBD5E1', backgroundColor: '#F8FAFC' },
  codeRow: { flexDirection: 'row', gap: spacing.sm },
  codeInputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, borderRadius: 14, borderWidth: 1.5, borderColor: '#E2E8F0', backgroundColor: '#F8FAFC' },
  codeInput: { flex: 1, minHeight: 40, color: colors.ink, fontSize: 14, fontWeight: '700', letterSpacing: 1 },
  codeButton: { minWidth: 108 },
  screen: { flex: 1, backgroundColor: '#F0FDF4' },
  screenContent: { padding: spacing.lg, paddingTop: spacing.xxl, gap: spacing.lg },
  hero: { alignItems: 'center', gap: spacing.sm, padding: spacing.lg, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: '#BBF7D0' },
  heroIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  heroTitle: { color: colors.ink, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  heroText: { color: '#475569', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  card: { padding: spacing.lg, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  statusCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  statusCardCompact: { padding: spacing.sm, borderRadius: 12 },
  statusCardExpiring: { borderColor: '#FDE68A', backgroundColor: '#FFFBEB' },
  statusIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  profileSubCard: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#FFFFFF',
  },
  profileSubHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  profileSubHeaderTitle: {
    color: '#1E293B',
    fontSize: 15,
    fontWeight: '800',
  },
  profileSubInnerBox: {
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  profileSubIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historySection: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  historyHeaderText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '700',
  },
  historyList: {
    gap: 2,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  historyRowDivider: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  historyRowLeft: {
    flex: 1,
    paddingRight: 8,
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  historyRowDate: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '500',
    ...tabularNums,
  },
  historyToggleBtn: {
    marginTop: 6,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  historyToggleText: {
    color: '#16A34A',
    fontSize: 12,
    fontWeight: '700',
  },
  chevronRotated: {
    transform: [{ rotate: '180deg' }],
  },
  statusTitle: { color: colors.ink, fontSize: 14, fontWeight: '800', ...tabularNums },
  statusDaysGreen: { color: '#16A34A', fontSize: 12, fontWeight: '700', marginTop: 2, ...tabularNums },
  drawerSubCard: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 2,
  },
  drawerSubMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  drawerSubCopy: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'column',
    gap: 2,
  },
  drawerSubMetaRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 6,
    minHeight: 24,
    minWidth: 0,
  },
  drawerSubCta: {
    minHeight: 24,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#22C55E',
    borderWidth: 1,
    borderColor: '#4ADE80',
    borderBottomWidth: 2,
    borderBottomColor: '#16A34A',
  },
  drawerSubCtaText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 12,
  },
  drawerSubCardLifetime: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderColor: 'rgba(245, 158, 11, 0.28)',
  },
  drawerSubCardExpiring: {
    backgroundColor: 'rgba(249, 115, 22, 0.14)',
    borderColor: 'rgba(249, 115, 22, 0.35)',
  },
  drawerSubCardBrand: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  drawerSubCardActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  drawerSubIconBox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerSubIconLifetime: {
    backgroundColor: 'rgba(245, 158, 11, 0.22)',
  },
  drawerSubIconExpiring: {
    backgroundColor: 'rgba(249, 115, 22, 0.25)',
  },
  drawerSubIconActive: {
    backgroundColor: 'rgba(74, 222, 128, 0.2)',
  },
  drawerSubTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F8FAFC',
    lineHeight: 14,
  },
  drawerSubDays: {
    fontSize: 11,
    fontWeight: '700',
    color: '#4ADE80',
    lineHeight: 14,
    flexShrink: 0,
    ...tabularNums,
  },
  drawerSubDaysFlex: {
    flex: 1,
    minWidth: 0,
  },
  drawerSubTextLifetime: {
    color: '#FEF3C7',
  },
  drawerSubTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
  },
  drawerSubTagText: {
    color: '#FDE68A',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
