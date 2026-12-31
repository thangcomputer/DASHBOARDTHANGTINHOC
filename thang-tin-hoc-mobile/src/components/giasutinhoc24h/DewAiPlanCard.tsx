import { brandScale } from '../../theme/tokens';
import React from 'react';
import { fixedColor } from '../../theme/darkAdapt';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Crown, Zap } from 'lucide-react-native';
import { CtaArrowBadge } from '../ui/CtaArrowBadge';
import Svg, { Circle as SvgCircle, Path as SvgPath, Rect as SvgRect } from 'react-native-svg';
import { AI_QUICK_CHIPS, deriveSidebarAiPlan } from '../../data/aiPackagesData';
import { useAiQuota } from '../../hooks/useAiQuota';
import { openAiPackagesModal } from '../../services/aiSupportApi';
import { isNativeCompanionMode } from '../../services/nativeIapService';
import { dewGradients } from '../../theme/giaSuTinHoc24hTokens';
import { useAppTheme } from '../../theme/ThemeContext';
import { DewButton } from './DewButton';
import { DewCard } from './DewCard';
import { DewGradientFill } from './DewGradientFill';

const VARIANT_GRADIENTS = {
  subscribed: ['#FACC15', '#F59E0B', '#D97706'] as const,
  free_high: ['#FFFFFF', '#F8FAFC', '#F1F5F9'] as const,
  free_low: ['#FDBA74', '#F97316', '#C2410C'] as const,
  free_empty: ['#FCA5A5', '#EF4444', brandScale[700]] as const,
};

const BAR_GRADIENTS = {
  subscribed: ['#FEF9C3', '#FDE68A', '#FACC15'] as const,
  free_high: ['#EF4444', brandScale[600], brandScale[700]] as const,
  free_low: ['#FFEDD5', '#FDBA74', '#FB923C'] as const,
  free_empty: ['#FEE2E2', '#FCA5A5', '#F87171'] as const,
};

interface DewAiPlanCardProps {
  variant?: 'drawer' | 'card';
  onOpenPackages?: () => void;
}

function DewAiRobotSvg() {
  return (
    <Svg width={28} height={28} viewBox="0 0 28 28" fill="none">
      <SvgCircle cx={14} cy={3.5} r={2.1} fill="#E2E8F0" />
      <SvgRect x={13.1} y={5} width={1.8} height={2.5} rx={0.9} fill="#FFFFFF" />
      <SvgRect x={4.5} y={7.5} width={19} height={15} rx={6.5} fill="#FFFFFF" />
      <SvgRect x={7} y={10.5} width={14} height={7.2} rx={3.6} fill="#0F172A" />
      <SvgCircle cx={11.1} cy={14.1} r={1.65} fill="#67E8F9" />
      <SvgCircle cx={16.9} cy={14.1} r={1.65} fill="#67E8F9" />
      <SvgPath
        d="M11.4 19.8C12.2 20.6 15.8 20.6 16.6 19.8"
        stroke="#334155"
        strokeWidth={1.7}
        strokeLinecap="round"
      />
      <SvgRect x={2.6} y={12} width={1.9} height={5} rx={0.95} fill="#E2E8F0" />
      <SvgRect x={23.5} y={12} width={1.9} height={5} rx={0.95} fill="#E2E8F0" />
    </Svg>
  );
}

/**
 * Thẻ hiển thị trạng thái Gói AI & Dung lượng Hỏi AI theo % cho tài khoản GiaSuTinHoc24h.
 * Khớp 4 biến thể của client/src/components/ai/SidebarAIPlanCard.jsx.
 */
export function DewAiPlanCard({ variant = 'card', onOpenPackages }: DewAiPlanCardProps) {
  const { isDark } = useAppTheme();
  const { aiQuotaPercent, aiPlan, isPaidUnlimited } = useAiQuota({ autoFetch: true });
  const nativeCompanion = isNativeCompanionMode();

  const plan = deriveSidebarAiPlan({
    aiQuotaPercent,
    aiPlan,
    isPaidUnlimited,
  });

  const handleOpen = (group: 'day' | 'standard' | 'longterm' | null = null) => {
    if (onOpenPackages) {
      onOpenPackages();
    } else {
      openAiPackagesModal(group);
    }
  };

  const subscribedDurationText = plan.remainingDays > 0
    ? `Còn ${plan.remainingDays} ngày sử dụng`
    : `Còn ${plan.remainingHours} giờ`;

  if (variant === 'drawer') {
    const isLightDrawer = plan.variant === 'free_high';
    const isDarkFreeDrawer = isLightDrawer && isDark;
    const grad = isDarkFreeDrawer
      ? (['#1E293B', '#0F172A', '#0F172A'] as const)
      : VARIANT_GRADIENTS[plan.variant];
    const barGrad = isDarkFreeDrawer
      ? (['#EF4444', brandScale[600], brandScale[700]] as const)
      : BAR_GRADIENTS[plan.variant];
    const barPct = plan.variant === 'subscribed'
      ? Math.max(4, plan.timeRemainingPercent)
      : plan.variant === 'free_low'
        ? Math.max(8, plan.quotaPercent)
        : plan.quotaPercent;

    return (
      <Pressable
        disabled={nativeCompanion}
        onPress={nativeCompanion ? undefined : () => handleOpen(null)}
        style={({ pressed }) => [
          styles.drawerCard,
          isLightDrawer && { borderColor: isDark ? 'rgba(148, 163, 184, 0.28)' : '#E2E8F0' },
          !nativeCompanion && pressed && styles.pressed,
        ]}
        accessibilityRole={nativeCompanion ? undefined : 'button'}
        accessibilityLabel={nativeCompanion ? 'Dung lượng Hỏi AI' : 'Quản lý gói Hỏi AI'}
      >
        <DewGradientFill colors={grad} direction="vertical" borderRadius={20} />
        {!isLightDrawer ? <View style={styles.drawerGlossHighlight} pointerEvents="none" /> : null}

        <View style={styles.drawerTopRow}>
          <View style={styles.drawerTitleGroup}>
            <View style={[styles.drawerIconBadge, isLightDrawer && { backgroundColor: isDark ? 'rgba(198, 40, 40, 0.2)' : '#F1F5F9' }]}>
              {plan.variant === 'subscribed'
                ? <Crown size={12} color="#FFFFFF" strokeWidth={2} />
                : <Zap size={12} color={isDarkFreeDrawer ? '#FCA5A5' : (isLightDrawer ? '#C62828' : '#FFFFFF')} strokeWidth={2} />}
            </View>
            <Text numberOfLines={1} style={[styles.drawerTitleText, isLightDrawer && { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
              {plan.variant === 'subscribed'
                ? plan.planName
                : plan.variant === 'free_empty'
                  ? 'Hết dung lượng AI'
                  : 'Gói AI Miễn phí'}
            </Text>
          </View>

          <View style={[styles.drawerPillBadge, isLightDrawer && { backgroundColor: isDark ? 'rgba(15, 23, 42, 0.65)' : '#F1F5F9', borderWidth: 1, borderColor: isDark ? 'rgba(148, 163, 184, 0.28)' : '#E2E8F0' }]}>
            <Text
              style={[
                styles.drawerPillText,
                plan.variant === 'subscribed'
                  ? { color: '#92400E' }
                  : plan.variant === 'free_empty'
                    ? { color: brandScale[700] }
                    : plan.variant === 'free_low'
                      ? { color: '#C2410C' }
                      : { color: isDark ? '#F8FAFC' : '#0F172A' },
              ]}
            >
              {plan.variant === 'subscribed' ? 'Không giới hạn' : `${plan.quotaPercent}%`}
            </Text>
          </View>
        </View>

        <View style={[styles.drawerTrack, isLightDrawer && { backgroundColor: isDark ? 'rgba(148, 163, 184, 0.24)' : '#E2E8F0' }]}>
          {barPct > 0 ? (
            <View style={[styles.drawerFillWrap, { width: `${barPct}%` }]}>
              <DewGradientFill colors={barGrad} direction="horizontal" borderRadius={999} />
            </View>
          ) : null}
        </View>

        {plan.variant === 'free_empty' ? (
          nativeCompanion ? (
            <View style={styles.drawerFootRow}>
              <Text numberOfLines={1} style={styles.drawerFootSub}>
                Làm mới lúc 00:00
              </Text>
            </View>
          ) : (
            <View style={styles.drawerEmptyCta}>
              <Text style={styles.drawerEmptyCtaText}>Nâng cấp không giới hạn</Text>
              <CtaArrowBadge size="xs" tone="red" />
            </View>
          )
        ) : (
          <View style={styles.drawerFootRow}>
            <Text numberOfLines={1} style={[styles.drawerFootSub, isLightDrawer && { color: isDark ? '#CBD5E1' : '#475569' }]}>
              {plan.variant === 'subscribed'
                ? subscribedDurationText
                : plan.variant === 'free_low'
                  ? 'Sắp hết dung lượng'
                  : `Còn ${plan.quotaPercent}% hôm nay`}
            </Text>
            {!nativeCompanion ? (
              <Text style={[styles.drawerFootAction, isLightDrawer && { color: isDark ? '#FCA5A5' : '#0F172A' }]}>
                {plan.variant === 'subscribed' ? 'Gia hạn ›' : plan.variant === 'free_low' ? 'Mua gói ›' : 'Nâng cấp ›'}
              </Text>
            ) : null}
          </View>
        )}
      </Pressable>
    );
  }

  return (
    <DewCard adaptive accent={plan.variant === 'subscribed' ? 'amber' : undefined}>
      <View style={styles.cardHeadRow}>
        <View style={styles.cardHeadLeft}>
          <View style={styles.cardIconWrap}>
            <DewGradientFill
              colors={plan.variant === 'subscribed' ? dewGradients.gold : ([brandScale[600], '#B91C1B'] as const)}
              direction="diagonal"
              borderRadius={16}
            />
            <View pointerEvents="none" style={styles.cardIconGloss} />
            <View style={styles.cardIconForeground}>
              {plan.variant === 'subscribed'
                ? <Crown size={22} color={fixedColor('#451A03')} strokeWidth={2} />
                : <DewAiRobotSvg />}
            </View>
          </View>
          <View style={styles.cardHeadCopy}>
            <Text numberOfLines={1} style={styles.cardTitle}>
              {plan.variant === 'subscribed' ? plan.planName : 'Trợ lý AI GiaSuTinHoc24h'}
            </Text>
            <Text
              numberOfLines={1}
              style={[
                styles.cardSub,
                plan.variant === 'free_empty'
                  ? { color: brandScale[600] }
                  : plan.variant === 'free_low'
                    ? { color: '#C2410C' }
                    : plan.variant === 'subscribed'
                      ? { color: '#B45309' }
                      : { color: '#475569' },
              ]}
            >
              {plan.variant === 'subscribed'
                ? subscribedDurationText
                : plan.variant === 'free_empty'
                  ? 'Đã hết dung lượng miễn phí hôm nay'
                  : `Còn ${plan.quotaPercent}% dung lượng hỏi AI hôm nay`}
            </Text>
          </View>
        </View>

        {!nativeCompanion ? (
          <DewButton
            variant={plan.variant === 'subscribed' ? 'gold' : 'primary'}
            size="xs"
            label={plan.variant === 'subscribed' ? 'Gia hạn' : 'Nâng cấp'}
            onPress={() => handleOpen(null)}
          />
        ) : null}
      </View>

      {plan.variant !== 'subscribed' ? (
        <>
          <View style={styles.cardProgressTrack}>
            <View style={[styles.cardProgressFill, { width: `${Math.max(0, plan.quotaPercent)}%` }]}>
              <DewGradientFill
                colors={
                  plan.variant === 'free_empty'
                    ? dewGradients.red
                    : plan.variant === 'free_low'
                      ? dewGradients.orange
                      : (['#EF4444', brandScale[600]] as const)
                }
                direction="horizontal"
                borderRadius={999}
              />
            </View>
          </View>
          {nativeCompanion ? (
            <Text style={{ fontSize: 11, fontWeight: '600', color: '#64748B' }}>
              Dung lượng hỏi AI miễn phí tự làm mới lúc 00:00 mỗi ngày.
            </Text>
          ) : (
            <View style={styles.quickChipsRow}>
              {AI_QUICK_CHIPS.map((chip) => (
                <Pressable
                  key={chip.planId}
                  onPress={() => handleOpen(chip.group)}
                  style={styles.quickChip}
                  accessibilityRole="button"
                >
                  <Text style={styles.quickChipText}>{chip.label}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </>
      ) : null}
    </DewCard>
  );
}

const styles = StyleSheet.create({
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },
  drawerCard: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.56)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  drawerGlossHighlight: {
    position: 'absolute',
    top: -10,
    left: 10,
    right: 10,
    height: 18,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  drawerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  drawerTitleGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  drawerIconBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.26)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerTitleText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  drawerPillBadge: {
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  drawerPillText: {
    fontSize: 10,
    fontWeight: '900',
  },
  drawerTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    overflow: 'hidden',
  },
  drawerFillWrap: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  drawerFootRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  drawerFootSub: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '700',
    color: 'rgba(255, 255, 255, 0.92)',
  },
  drawerFootAction: {
    fontSize: 11,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  drawerEmptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    paddingVertical: 5,
  },
  drawerEmptyCtaText: {
    fontSize: 11,
    fontWeight: '800',
    color: brandScale[700],
  },
  cardHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardHeadLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cardIconWrap: {
    position: 'relative',
    overflow: 'hidden',
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.16,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  cardIconGloss: {
    position: 'absolute',
    top: 3,
    left: 6,
    right: 6,
    height: 15,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  cardIconForeground: {
    position: 'relative',
    zIndex: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeadCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
  },
  cardSub: {
    fontSize: 12,
    fontWeight: '700',
  },
  cardProgressTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  cardProgressFill: {
    height: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  quickChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  quickChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  quickChipText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0F172A',
  },
});
