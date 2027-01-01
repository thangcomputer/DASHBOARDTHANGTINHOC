import { brandScale } from '../../theme/tokens';
import React, { useEffect, useMemo, useState } from 'react';
import { CtaArrowBadge } from '../ui/CtaArrowBadge';
import {
  DeviceEventEmitter,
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
import { isNativeCompanionMode, restoreViaNativeStore } from '../../services/nativeIapService';
import { ArrowRight, Check, Infinity as InfinityIcon, Sparkles, X } from 'lucide-react-native';
import {
  AI_PACKAGE_CARDS,
  AI_PACKAGES,
  AI_PLAN_RANK,
  formatAiPackagePrice,
  formatAiPlanExpiry,
  type AiPackageConfig,
  type AiPackageId,
} from '../../data/aiPackagesData';
import { useAiQuota } from '../../hooks/useAiQuota';
import { fetchAiPackages, type AiPlanTierPolicy } from '../../services/aiSupportApi';
import { dewGradients, dewShadows } from '../../theme/giaSuTinHoc24hTokens';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import { DewButton } from './DewButton';
import { DewCard } from './DewCard';
import { DewCourseEnrollmentModal } from './DewCourseEnrollmentModal';
import { DewGradientFill } from './DewGradientFill';
import { DewWaterOrb } from './DewWaterOrb';

interface DewAiPackagesModalProps {
  open: boolean;
  initialGroup?: 'day' | 'standard' | 'longterm' | null;
  onClose: () => void;
}

const STORE_TERMS_URL =
  process.env.EXPO_PUBLIC_TERMS_OF_SERVICE_URL || 'https://dashboard.giasutinhoc24h.com/terms-of-service';
const STORE_PRIVACY_URL =
  process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL || 'https://dashboard.giasutinhoc24h.com/privacy-policy';

const ACCENT_META = {
  blue: {
    badgeColors: ['#3B82F6', '#0EA5E9'] as const,
    checkBg: '#E0F2FE',
    checkColor: '#0284C7',
    pillColors: ['#3B82F6', '#0EA5E9'] as const,
    ctaVariant: 'white' as const,
    cardBg: '#F4FAFF',
    cardBorder: '#BAE6FD',
  },
  emerald: {
    badgeColors: ['#0F172A', '#1E293B'] as const,
    checkBg: '#DCFCE7',
    checkColor: '#15803D',
    pillColors: [brandScale[600], brandScale[700]] as const,
    ctaVariant: 'primary' as const,
    cardBg: '#F3FDF8',
    cardBorder: '#86EFAC',
  },
  amber: {
    badgeColors: ['#F59E0B', '#EA580C'] as const,
    checkBg: '#FEF3C7',
    checkColor: '#D97706',
    pillColors: ['#F59E0B', '#EA580C'] as const,
    ctaVariant: 'orange' as const,
    cardBg: '#FFFBF0',
    cardBorder: '#FDE68A',
  },
};

/**
 * Modal 3 Gói Hỏi AI Không Giới Hạn (5 mốc: 1 ngày, 1/3 tháng, 6/12 tháng) chuẩn Dewdrop 3D.
 * Đồng bộ hoàn toàn với client/src/components/ai/AIPackagesView.jsx.
 */
export function DewAiPackagesModal({
  open,
  initialGroup = null,
  onClose,
}: DewAiPackagesModalProps) {
  const { width: windowWidth } = useWindowDimensions();
  const isThreeCol = windowWidth >= 900;
  // Điện thoại: gói gọn ba thẻ trong một màn hình thay vì phải cuộn.
  const compact = !isThreeCol;

  const { aiQuotaPercent, aiPlan, isPaidUnlimited, refresh } = useAiQuota({ autoFetch: open });

  const currentPlanId = isPaidUnlimited ? String(aiPlan?.plan || '').trim().toLowerCase() : '';
  const currentPlanRank = currentPlanId ? (AI_PLAN_RANK[currentPlanId] || 0) : (isPaidUnlimited ? 99 : 0);
  const currentPlanObj = currentPlanId && AI_PACKAGES[currentPlanId as AiPackageId]
    ? AI_PACKAGES[currentPlanId as AiPackageId]
    : null;

  const [selectedStandardPlan, setSelectedStandardPlan] = useState<AiPackageId>('3m');
  const [selectedLongTermPlan, setSelectedLongTermPlan] = useState<AiPackageId>('12m');
  const [checkoutPackage, setCheckoutPackage] = useState<AiPackageConfig | null>(null);
  const [livePolicyByPlan, setLivePolicyByPlan] = useState<Record<string, AiPlanTierPolicy> | null>(null);
  const [restoring, setRestoring] = useState(false);
  const nativeCompanion = isNativeCompanionMode();

  const handleCompanionRestore = async () => {
    if (restoring) return;
    triggerDewHaptic('tap');
    setRestoring(true);
    try {
      await restoreViaNativeStore();
      await refresh();
    } catch {
      // handled silently in companion status card
    } finally {
      setRestoring(false);
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    fetchAiPackages()
      .then((data) => {
        if (active && data?.planModelPolicy && typeof data.planModelPolicy === 'object') {
          setLivePolicyByPlan(data.planModelPolicy);
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [open]);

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

  const getActivePlanForCard = (cardKey: 'day' | 'standard' | 'longterm'): AiPackageConfig => {
    if (cardKey === 'standard') return AI_PACKAGES[selectedStandardPlan] || AI_PACKAGES['3m'];
    if (cardKey === 'longterm') return AI_PACKAGES[selectedLongTermPlan] || AI_PACKAGES['12m'];
    return AI_PACKAGES['1d'];
  };

  if (!open) return null;

  return (
    <>
      <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Đóng gói AI" />
          <View style={[styles.panel, compact && styles.panelCompact, dewShadows.modal]}>
            <DewGradientFill colors={['#FFFFFF', '#F8FAFC', '#FFFFFF']} direction="diagonal" borderRadius={28} />
            <DewWaterOrb size={44} opacity={0.55} style={styles.orbTopLeft} />
            <DewWaterOrb size={50} opacity={0.5} style={styles.orbTopRight} />

            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng bảng gói Hỏi AI Không Giới Hạn"
            >
              <X size={16} color="#475569" />
            </Pressable>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, compact && styles.scrollContentCompact]}>
              {/* Header */}
              <View style={[styles.header, compact && styles.headerCompact]}>
                {compact ? null : (
                  <View style={styles.audiencePill}>
                    <Sparkles size={12} color="#334155" />
                    <Text style={styles.audienceText}>Áp dụng cho tất cả tài khoản GiaSuTinHoc24h</Text>
                  </View>
                )}

                <Text style={styles.title}>
                  {nativeCompanion ? (
                    <>Trạng thái <Text style={styles.titleHighlight}>Hỏi AI</Text></>
                  ) : (
                    <>Nâng cấp gói <Text style={styles.titleHighlight}>Hỏi AI Không Giới Hạn</Text></>
                  )}
                </Text>

                <View style={[styles.statusPillWrap, compact && styles.statusPillWrapCompact]}>
                  {isPaidUnlimited ? (
                    <>
                      <Text style={styles.statusLabel}>Trạng thái Hỏi AI:</Text>
                      <View style={styles.unlimitedBadge}>
                        <DewGradientFill colors={['#F59E0B', '#D97706']} direction="horizontal" borderRadius={999} />
                        <InfinityIcon size={14} color="#FFFFFF" />
                        <Text style={styles.unlimitedText}>
                          {`Không giới hạn${expiryText ? ` · Hạn đến ${expiryText}` : ''}`}
                        </Text>
                      </View>
                    </>
                  ) : (
                    <>
                      <Text style={styles.statusLabel}>Dung lượng hỏi AI hiện tại:</Text>
                      <View
                        style={[
                          styles.quotaBadge,
                          {
                            backgroundColor: aiQuotaPercent <= 0
                              ? '#EF4444'
                              : aiQuotaPercent <= 20
                                ? '#F59E0B'
                                : '#22C55E',
                          },
                        ]}
                      >
                        <Text style={styles.quotaBadgeText}>{`${aiQuotaPercent}% còn lại`}</Text>
                      </View>
                    </>
                  )}
                </View>

                <Text style={styles.subtitle}>
                  {nativeCompanion
                    ? isPaidUnlimited
                      ? `Bạn đang sử dụng ${currentPlanObj?.name || 'quyền Hỏi AI Không Giới Hạn'}${expiryText ? ` (hạn đến ${expiryText})` : ''}.`
                      : `Dung lượng hỏi AI hôm nay còn ${aiQuotaPercent}% và được làm mới lúc 00:00 mỗi ngày.`
                    : isPaidUnlimited
                      ? currentPlanId === '12m' || !currentPlanId
                        ? `Bạn đang sử dụng ${currentPlanObj?.name || 'Gói Hỏi AI Không Giới Hạn'}${expiryText ? ` (hạn đến ${expiryText})` : ''}.`
                        : `Bạn đang sử dụng ${currentPlanObj?.name || 'Gói Không Giới Hạn'}${expiryText ? ` (hạn đến ${expiryText})` : ''}. Bạn có thể nâng cấp lên gói dài hạn hơn bất kỳ lúc nào.`
                      : aiQuotaPercent <= 0
                        ? 'Hết dung lượng miễn phí - chọn gói bên dưới để hỏi AI không giới hạn.'
                        : 'Chọn gói bên dưới để hỏi AI không giới hạn mỗi ngày trên cả Web & Mobile.'}
                </Text>
              </View>

              {nativeCompanion ? (
                <View style={{ gap: 12, paddingVertical: 8 }}>
                  <DewCard accent="emerald" contentStyle={{ gap: 10, padding: 16 }}>
                    <Text style={{ fontSize: 13.5, lineHeight: 20, color: '#334155' }}>
                      Quyền truy cập Hỏi AI được đồng bộ trực tiếp theo tài khoản học viên của bạn. Nếu tài khoản của bạn đã có gói hoặc khóa học hợp lệ, chạm nút bên dưới để đồng bộ lại.
                    </Text>
                    <DewButton
                      variant="primary"
                      size="md"
                      fullWidth
                      loading={restoring}
                      label={restoring ? 'Đang đồng bộ...' : 'Đồng bộ quyền Hỏi AI'}
                      onPress={() => { void handleCompanionRestore(); }}
                    />
                  </DewCard>
                </View>
              ) : (
                <View style={isThreeCol ? styles.cardsGridRow : [styles.cardsGridCol, styles.cardsGridColCompact]}>
                  {AI_PACKAGE_CARDS.map((card) => {
                    const meta = ACCENT_META[card.accent];
                    const activePlan = getActivePlanForCard(card.key);
                    const hasToggle = card.options.length > 1;
                    const hasDiscount = Number(activePlan.originalPrice) > Number(activePlan.price);
                    const isHighlighted = initialGroup === card.key;
                    const isCurrentPlan = Boolean(isPaidUnlimited && (activePlan.id === currentPlanId || !currentPlanId));
                    const isLowerThanCurrent = Boolean(
                      isPaidUnlimited
                      && !isCurrentPlan
                      && currentPlanRank > 0
                      && (AI_PLAN_RANK[activePlan.id] || 0) < currentPlanRank,
                    );
                    const isDisabled = isCurrentPlan || isLowerThanCurrent;

                    const tierCfg = livePolicyByPlan?.[activePlan.id];
                    const benefits = tierCfg
                      ? [
                        activePlan.id === '1d'
                          ? 'Hỏi đáp văn bản không giới hạn 24 giờ'
                          : tierCfg.allow38Fallback
                            ? 'Hỏi đáp văn bản không giới hạn · Ưu tiên phản hồi nhanh'
                            : 'Hỏi đáp văn bản không giới hạn mỗi ngày',
                        `${tierCfg.standardDailyLimit ?? 15} lượt giải bài nâng cao & đọc ảnh/ngày (tối đa ${tierCfg.imageDailyLimit ?? 5} ảnh)`,
                        Number(tierCfg.fileProDailyLimit) > 0
                          ? `${tierCfg.fileProDailyLimit} lượt phân tích file chuyên sâu + ${tierCfg.fileFlashDailyLimit ?? 5} lượt giải file nhanh/ngày`
                          : `${tierCfg.fileFlashDailyLimit ?? 3} lượt giải file bài tập/ngày (Word, Excel, PDF)`,
                      ]
                      : (activePlan.benefits || card.benefits);

                    return (
                      <DewCard
                        key={card.key}
                        accent={card.accent}
                        style={[
                          isThreeCol && styles.cardFlex,
                          { backgroundColor: meta.cardBg, borderColor: isHighlighted ? '#C62828' : meta.cardBorder },
                        ]}
                        contentStyle={[styles.cardInner, compact && styles.cardInnerCompact]}
                      >
                        <View style={[styles.cardTop, compact && styles.cardTopCompact]}>
                          <View style={[styles.cardBadge, compact && styles.cardBadgeCompact]}>
                            <DewGradientFill colors={meta.badgeColors} direction="horizontal" borderRadius={999} />
                            <Text style={styles.cardBadgeText}>{card.badge}</Text>
                          </View>

                          <Text style={[styles.cardTitle, compact && styles.cardTitleCompact]}>{card.title}</Text>
                          <View style={compact ? styles.priceRowCompact : styles.priceStack}>

                          {hasToggle ? (
                            <View style={styles.toggleRow}>
                              {card.options.map((optId) => {
                                const opt = AI_PACKAGES[optId];
                                const active = activePlan.id === optId;
                                return (
                                  <Pressable
                                    key={optId}
                                    onPress={() => {
                                      triggerDewHaptic('selection');
                                      if (card.key === 'standard') setSelectedStandardPlan(optId);
                                      if (card.key === 'longterm') setSelectedLongTermPlan(optId);
                                    }}
                                    style={[styles.togglePill, compact && styles.togglePillCompact]}
                                  >
                                    {active ? (
                                      <DewGradientFill colors={meta.pillColors} direction="horizontal" borderRadius={999} />
                                    ) : null}
                                    {isPaidUnlimited && optId === currentPlanId ? (
                                      <Check size={12} color={active ? '#FFFFFF' : '#16A34A'} strokeWidth={3} />
                                    ) : null}
                                    <Text style={[styles.toggleText, active && styles.toggleTextActive]}>
                                      {opt.shortLabel}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          ) : null}

                          <View style={[styles.priceBlock, compact && styles.priceBlockCompact]}>
                            <View style={styles.priceLine}>
                              <Text style={styles.priceText}>{formatAiPackagePrice(activePlan.price)}</Text>
                              <Text style={styles.priceDuration}>{`/ ${activePlan.durationLabel}`}</Text>
                            </View>
                            <View style={styles.savingsLine}>
                              {hasDiscount ? (
                                <Text style={styles.originalPrice}>{formatAiPackagePrice(activePlan.originalPrice)}</Text>
                              ) : null}
                              {activePlan.savingsLabel ? (
                                <View style={styles.savingsPill}>
                                  <Text style={styles.savingsText}>{activePlan.savingsLabel}</Text>
                                </View>
                              ) : null}
                            </View>
                          </View>
                          </View>

                          {compact ? null : (
                            <>
                              <Text style={styles.cardSub}>{activePlan.subtitle || card.subtitle}</Text>

                              <View style={styles.benefitsBox}>
                                {benefits.map((b) => (
                                  <View key={b} style={styles.benefitItem}>
                                    <View style={[styles.benefitIcon, { backgroundColor: meta.checkBg }]}>
                                      <Check size={10} color={meta.checkColor} strokeWidth={3} />
                                    </View>
                                    <Text style={styles.benefitItemText}>{b}</Text>
                                  </View>
                                ))}
                              </View>
                            </>
                          )}
                        </View>

                        {isCurrentPlan ? (
                          <View style={styles.currentPlanBtn}>
                            <Check size={14} color="#15803D" strokeWidth={3} />
                            <Text style={styles.currentPlanBtnText}>Đang sử dụng</Text>
                          </View>
                        ) : isLowerThanCurrent ? (
                          <View style={styles.lowerPlanBtn}>
                            <Text style={styles.lowerPlanBtnText}>Đã gồm trong gói hiện tại</Text>
                          </View>
                        ) : (
                          <DewButton
                            variant={meta.ctaVariant}
                            size="sm"
                            fullWidth
                            disabled={isDisabled}
                            label={
                              isPaidUnlimited
                                ? `Nâng cấp gói ${activePlan.shortLabel}`
                                : activePlan.ctaLabel.replace(/\s*→$/, '')
                            }
                            rightIcon={<CtaArrowBadge size="sm" tone={meta.ctaVariant === 'white' ? 'slate' : 'solid'} />}
                            onPress={() => {
                              triggerDewHaptic('tap');
                              setCheckoutPackage(activePlan);
                            }}
                          />
                        )}
                      </DewCard>
                    );
                  })}
                </View>
              )}

              {/* Footer */}
              <View style={[styles.footer, compact && styles.footerCompact]}>
                <Text style={[styles.footerNote, compact && styles.footerNoteCompact]}>
                  Lưu ý sử dụng: Khi dùng hết lượt giải chuyên sâu trong ngày, Trợ lý AI vẫn tiếp tục hỗ trợ hỏi đáp văn bản không gián đoạn và làm mới hạn mức vào 00:00 mỗi ngày.
                </Text>
                {!nativeCompanion ? (
                  <Text style={[styles.footerNote, compact && styles.footerNoteCompact]}>
                    {Platform.OS === 'ios'
                      ? 'Gói Hỏi AI 1/3/6/12 tháng tự động gia hạn qua tài khoản Apple ID và có thể hủy bất cứ lúc nào trước kỳ gia hạn 24 giờ trong Cài đặt tài khoản. Gói 1 ngày là mua một lần.'
                      : 'Gói Hỏi AI 1/3/6/12 tháng tự động gia hạn qua Google Play và có thể hủy bất cứ lúc nào trước kỳ gia hạn 24 giờ trong Cài đặt tài khoản. Gói 1 ngày là mua một lần.'}
                  </Text>
                ) : null}
                <View style={styles.footerLinksRow}>
                  <Pressable
                    onPress={() => { void Linking.openURL(STORE_TERMS_URL).catch(() => {}); }}
                    accessibilityRole="link"
                  >
                    <Text style={styles.footerLink}>Điều khoản sử dụng</Text>
                  </Pressable>
                  <Text style={styles.footerLinkSep}>·</Text>
                  <Pressable
                    onPress={() => { void Linking.openURL(STORE_PRIVACY_URL).catch(() => {}); }}
                    accessibilityRole="link"
                  >
                    <Text style={styles.footerLink}>Chính sách bảo mật</Text>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <DewCourseEnrollmentModal
        open={Boolean(checkoutPackage)}
        aiPackage={checkoutPackage}
        onClose={() => setCheckoutPackage(null)}
        onActivated={() => {
          void refresh();
        }}
        onStartAskAi={() => {
          setCheckoutPackage(null);
          onClose();
          setTimeout(() => {
            DeviceEventEmitter.emit('mobile:open-search');
          }, 180);
        }}
      />
    </>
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
  panel: {
    position: 'relative',
    overflow: 'hidden',
    width: '100%',
    maxWidth: 1020,
    maxHeight: '90%',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  orbTopLeft: {
    position: 'absolute',
    top: 24,
    left: 16,
  },
  orbTopRight: {
    position: 'absolute',
    top: 40,
    right: 24,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 14,
    paddingTop: 16,
    gap: 14,
  },
  header: {
    alignItems: 'center',
    paddingTop: 32,
    gap: 6,
    paddingHorizontal: 14,
  },
  audiencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  audienceText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#334155',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  titleHighlight: {
    color: '#0F172A',
  },
  statusPillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  unlimitedBadge: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  unlimitedText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  quotaBadge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  quotaBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 17,
    maxWidth: 560,
  },
  cardsGridCol: {
    gap: 14,
  },
  cardsGridColCompact: { gap: 8 },
  statusPillWrapCompact: { flexWrap: 'nowrap', gap: 6, paddingHorizontal: 10, paddingVertical: 4 },
  togglePillCompact: { paddingHorizontal: 9 },
  footerCompact: { gap: 3, paddingBottom: 0 },
  panelCompact: { maxHeight: '96%' },
  scrollContentCompact: { padding: 10, paddingTop: 12, gap: 8 },
  headerCompact: { paddingTop: 2, paddingHorizontal: 40, gap: 4 },
  cardInnerCompact: { padding: 10, paddingTop: 10, gap: 8 },
  cardTopCompact: { alignSelf: 'stretch', alignItems: 'flex-start', gap: 4 },
  cardBadgeCompact: { position: 'absolute', top: 0, right: 0, zIndex: 1 },
  cardTitleCompact: { fontSize: 15, textAlign: 'left' },
  priceStack: { alignItems: 'center', gap: 10 },
  priceRowCompact: { alignSelf: 'stretch', flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  priceBlockCompact: { alignItems: 'flex-start', marginRight: 'auto' },
  cardsGridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 14,
  },
  cardFlex: {
    flex: 1,
    minWidth: 0,
  },
  cardInner: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 14,
    padding: 16,
    paddingTop: 18,
  },
  cardTop: {
    alignItems: 'center',
    gap: 10,
  },
  cardBadge: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  cardBadgeText: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    padding: 4,
  },
  togglePill: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  toggleText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
  },
  toggleTextActive: {
    color: '#FFFFFF',
  },
  priceBlock: {
    alignItems: 'center',
    gap: 3,
  },
  priceLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
  },
  priceText: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
  },
  priceDuration: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  savingsLine: {
    minHeight: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  originalPrice: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    textDecorationLine: 'line-through',
  },
  savingsPill: {
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  savingsText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#92400E',
  },
  cardSub: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#475569',
    textAlign: 'center',
    lineHeight: 16,
  },
  benefitsBox: {
    alignSelf: 'stretch',
    gap: 7,
    paddingTop: 2,
  },
  benefitItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  benefitIcon: {
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  benefitItemText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
    lineHeight: 16,
  },
  currentPlanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingVertical: 10,
  },
  currentPlanBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  lowerPlanBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F1F5F9',
    paddingVertical: 10,
  },
  lowerPlanBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  footer: {
    alignItems: 'center',
    gap: 4,
    paddingBottom: 6,
  },
  footerNote: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 16,
  },
  footerNoteCompact: { fontSize: 10, lineHeight: 13 },
  footerHotline: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  footerHotlineStrong: {
    fontWeight: '800',
    color: '#0F172A',
  },
  footerLinksRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  footerLink: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F172A',
    textDecorationLine: 'underline',
  },
  footerLinkSep: {
    fontSize: 11,
    color: '#64748B',
  },
});
