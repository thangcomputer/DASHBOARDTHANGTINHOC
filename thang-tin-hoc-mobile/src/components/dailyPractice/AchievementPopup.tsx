import React, { useEffect, useId, useRef, useState } from 'react';
import { CtaArrowBadge } from '../ui/CtaArrowBadge';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Award, Eye, Play, RotateCcw, Star, Timer, Trophy, X, Zap,
} from 'lucide-react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';
import { Mascot, type MascotMood } from './Mascot';
import { DewButton } from '../dewskill/DewButton';
import { DewFinishMascotSvg } from '../dewskill/DewFinishMascotSvg';
import { DewGradientFill } from '../dewskill/DewGradientFill';
import { DewWaterOrb } from '../dewskill/DewWaterOrb';
import { DuoButton } from '../duo/DuoButton';
import { ShareAchievementModal, ShareTriggerButton, type ShareAchievementData } from '../ShareAchievementModal';
import type { GameSound } from './useGameSounds';
import { resolvePracticeFinishState } from '../../../../shared/dailyPractice/finishResultState.mjs';
import { formatPracticeScoreQuestions } from '../../../../shared/dailyPractice/finishScoreLine.mjs';
import { buildPracticeShareData } from '../../../../shared/dailyPractice/shareAchievement.mjs';
import { practiceFinishXpDisplay, type DpSummary } from '../../services/dailyPracticeApi';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

function DewCrystalStar3D({ filled = true, large = false }: { filled?: boolean; large?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `${filled ? 'dewStarGold' : 'dewStarIce'}_${uid}`;
  const size = large ? 42 : 34;

  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" fill="none">
      <Defs>
        <LinearGradient id={gradId} x1="10" y1="4" x2="38" y2="44" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor={filled ? '#FEF08A' : '#FFFFFF'} />
          <Stop offset={filled ? '50%' : '55%'} stopColor={filled ? '#FACC15' : '#E2E8F0'} />
          <Stop offset="100%" stopColor={filled ? '#D97706' : '#CBD5E1'} />
        </LinearGradient>
      </Defs>
      <Path
        d="M24 4.5L29.6 16.2L42.5 18L33.1 27L35.4 39.8L24 33.7L12.6 39.8L14.9 27L5.5 18L18.4 16.2L24 4.5Z"
        fill={`url(#${gradId})`}
        stroke={filled ? '#FDE047' : '#FFFFFF'}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Ellipse
        cx={20}
        cy={16}
        rx={4}
        ry={2}
        rotation={-25}
        originX={20}
        originY={16}
        fill="#FFFFFF"
        fillOpacity={filled ? 0.65 : 0.8}
      />
    </Svg>
  );
}

function formatDuration(seconds?: number) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function useCountUp(target: number, duration = 800) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    const end = Number(target) || 0;
    const anim = new Animated.Value(0);
    const id = anim.addListener(({ value: v }) => setValue(Math.round(v)));
    Animated.timing(anim, {
      toValue: end,
      duration: end ? duration : 0,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    return () => {
      anim.removeListener(id);
      anim.stopAnimation();
    };
  }, [target, duration]);
  return value;
}

function StatTile({
  label,
  tone,
  Icon,
  value,
  bodyBg,
  delay,
  onPress,
  disabled,
}: {
  label: string;
  tone: string;
  Icon: typeof Award;
  value: React.ReactNode;
  bodyBg: string;
  delay: number;
  onPress?: () => void;
  disabled?: boolean;
}) {
  const scale = useRef(new Animated.Value(0.94)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 280, delay, useNativeDriver: USE_NATIVE_DRIVER }),
      Animated.spring(scale, { toValue: 1, friction: 6, tension: 120, delay, useNativeDriver: USE_NATIVE_DRIVER }),
    ]).start();
  }, [delay, opacity, scale]);

  const inner = (
    <Animated.View style={[styles.statTile, { opacity: disabled ? 0.65 : opacity, transform: [{ scale }] }]}>
      <View style={[styles.statHead, { backgroundColor: tone }]}>
        <View style={styles.statHeadIcon}>
          <Icon size={11} color="#FFFFFF" />
        </View>
        <Text style={styles.statHeadText} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.72}>
          {label}
        </Text>
      </View>
      <View style={[styles.statBody, { backgroundColor: bodyBg }]}>
        {typeof value === 'string' || typeof value === 'number' ? (
          <Text
            style={[styles.statValue, { color: tone }]}
            numberOfLines={3}
            adjustsFontSizeToFit
            minimumFontScale={0.65}
          >
            {value}
          </Text>
        ) : (
          value
        )}
      </View>
    </Animated.View>
  );

  if (onPress && !disabled) {
    return (
      <Pressable onPress={onPress} style={styles.statPressable}>
        {inner}
      </Pressable>
    );
  }
  return <View style={styles.statPressable}>{inner}</View>;
}

export function AchievementPopup({
  summary,
  isDewSkill = false,
  suppressSound = false,
  play,
  onContinue,
  onReviewResults,
  onReplay,
  onDismiss,
  onShare,
  onRelatedVideo: _onRelatedVideo,
}: {
  summary: DpSummary;
  isDewSkill?: boolean;
  suppressSound?: boolean;
  play?: (s: GameSound) => void;
  onContinue: () => void;
  onReviewResults?: () => void;
  onReplay?: () => void;
  onDismiss?: () => void;
  onShare?: (data: ShareAchievementData) => void;
  onRelatedVideo?: () => void;
}) {
  const { width } = useWindowDimensions();
  const [localShareOpen, setLocalShareOpen] = useState(false);
  const cardWidth = Math.min(Math.max(width - 24, 280), isDewSkill ? 390 : 440);

  const finishState = resolvePracticeFinishState(summary);
  const {
    totalCount: total,
    correctCount,
    passThreshold,
    passed,
    isPerfect,
    stars,
    isReview,
    mobileMascotMood,
    mobileSoundKey,
    headline,
  } = finishState;
  const xpDisplay = practiceFinishXpDisplay(summary);
  const animatedXp = useCountUp(xpDisplay.amount);
  const mascotMood = mobileMascotMood as MascotMood;
  const durationLabel = formatDuration(summary.durationSeconds);
  const continueLabel = summary?.path ? 'Tiếp tục hành trình' : 'Tiếp tục học';
  const minCorrectNeeded = Math.max(1, Math.min(total, Math.ceil((total * passThreshold) / 100)));
  const statusCaption = !passed
    ? (isReview
      ? `Chưa đạt (cần ≥ ${passThreshold}%) · Không tính XP`
      : (xpDisplay.caption && xpDisplay.caption !== 'Không tính XP'
        ? xpDisplay.caption
        : `Chưa đạt (cần ≥ ${passThreshold}%)`))
    : (isReview
      ? 'Đạt yêu cầu · Không tính XP'
      : xpDisplay.caption);

  const shell = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!suppressSound) {
      play?.(mobileSoundKey as GameSound);
    }
    Animated.timing(shell, {
      toValue: 1,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [suppressSound, mobileSoundKey, play, shell]);

  const xpValueText = xpDisplay.prefix ? `${xpDisplay.prefix}${animatedXp}` : `${animatedXp}`;

  // ── Thiết kế riêng cho tài khoản DewSkill (thuần SVG + Animated 60fps, KHÔNG GIF, KHÔNG ảnh hưởng Trung tâm) ──
  if (isDewSkill) {
    const dewHeadline = !passed
      ? 'Cố lên nhé, chưa đạt rồi!'
      : isPerfect
        ? 'Xuất sắc tuyệt đối!'
        : 'Xuất sắc! Vượt qua rồi!';
    const dewStatusCaption = !passed
      ? (isReview
        ? `Cần tối thiểu ${minCorrectNeeded}/${total} câu · Không tính XP`
        : `Cần tối thiểu ${minCorrectNeeded}/${total} câu`)
      : (isReview
        ? 'Đạt yêu cầu · Không tính XP'
        : (xpDisplay.amount > 0 ? `+${xpDisplay.amount} XP` : (xpDisplay.caption || 'Đạt yêu cầu')));
    const xpTileGreen = passed && xpDisplay.amount > 0;

    return (
      <Animated.View
        style={[
          styles.dewCard,
          {
            width: cardWidth,
            opacity: shell,
            transform: [{ scale: shell.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
          },
        ]}
      >
        {onDismiss ? (
          <Pressable
            onPress={() => {
              play?.('tap');
              onDismiss();
            }}
            style={styles.dewCloseBtn}
            accessibilityRole="button"
            accessibilityLabel="Đóng"
          >
            <X size={16} color="#64748B" />
          </Pressable>
        ) : null}

        {/* Vòm gradient mềm + 3 sao 3D + Mascot Hạt Nước thuần SVG 60fps */}
        <View style={styles.dewHeader}>
          <DewGradientFill
            colors={passed ? ['#DCFCE7', '#ECFCCB', '#FFFFFF'] : ['#DBEAFE', '#EFF6FF', '#FFFFFF']}
            direction="vertical"
          />
          <Svg
            width="100%"
            height={28}
            viewBox="0 0 360 28"
            preserveAspectRatio="none"
            style={styles.dewHeaderCurve}
            pointerEvents="none"
          >
            <Path d="M0 28 Q180 -6 360 28 Z" fill="#FFFFFF" />
          </Svg>

          <View style={styles.dewStarsRow}>
            <View style={styles.dewStarLeft}>
              <DewCrystalStar3D filled={stars >= 1} />
            </View>
            <View style={styles.dewStarCenter}>
              <DewCrystalStar3D filled={stars >= 2} large />
            </View>
            <View style={styles.dewStarRight}>
              <DewCrystalStar3D filled={stars >= 3} />
            </View>
          </View>

          <View style={styles.dewMascotWrap}>
            <DewFinishMascotSvg passed={passed} size={118} />
          </View>
        </View>

        <View style={styles.dewBody}>
          <Text style={styles.dewTitle}>{dewHeadline}</Text>

          <View
            style={[
              styles.dewStatusPill,
              passed ? styles.dewStatusPillPass : styles.dewStatusPillFail,
              { maxWidth: cardWidth - 36 },
            ]}
          >
            <Text
              style={[
                styles.dewStatusPillText,
                passed ? styles.dewStatusPillTextPass : styles.dewStatusPillTextFail,
              ]}
              numberOfLines={2}
            >
              {dewStatusCaption}
            </Text>
          </View>

          {/* 3 thẻ thông số */}
          <View style={styles.dewStatsRow}>
            <View style={styles.dewStatCard}>
              <View style={[styles.dewStatHead, { backgroundColor: '#16A34A' }]}>
                <DewGradientFill colors={['#22C55E', '#16A34A']} direction="horizontal" />
                <Timer size={11} color="#FFFFFF" />
                <Text style={styles.dewStatHeadText} numberOfLines={1}>Thời gian</Text>
              </View>
              <View style={styles.dewStatBody}>
                <Text style={[styles.dewStatVal, { color: '#0F172A' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                  {durationLabel}
                </Text>
              </View>
            </View>

            <View style={styles.dewStatCard}>
              <View style={[styles.dewStatHead, { backgroundColor: '#2563EB' }]}>
                <DewGradientFill colors={['#38BDF8', '#2563EB']} direction="horizontal" />
                <Award size={11} color="#FFFFFF" />
                <Text style={styles.dewStatHeadText} numberOfLines={1}>Số câu đúng</Text>
              </View>
              <View style={styles.dewStatBody}>
                <Text style={[styles.dewStatVal, { color: '#1D4ED8', fontSize: 13.5 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {`${correctCount} / ${total} câu`}
                </Text>
              </View>
            </View>

            <View style={styles.dewStatCard}>
              <View style={[styles.dewStatHead, { backgroundColor: xpTileGreen ? '#16A34A' : '#D97706' }]}>
                <DewGradientFill
                  colors={xpTileGreen ? ['#22C55E', '#16A34A'] : ['#F59E0B', '#D97706']}
                  direction="horizontal"
                />
                <Zap size={11} color="#FFFFFF" />
                <Text style={styles.dewStatHeadText} numberOfLines={1}>Nhận về</Text>
              </View>
              <View style={styles.dewStatBody}>
                <Text
                  style={[styles.dewStatVal, { color: xpTileGreen ? '#15803D' : '#D97706' }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                >
                  {`${xpValueText} XP`}
                </Text>
              </View>
            </View>
          </View>

          {/* Nút hành động chính + 2 liên kết phụ đúng thứ tự ưu tiên */}
          <View style={styles.dewActions}>
            {!passed && onReplay ? (
              <DewButton
                variant="primary"
                size="lg"
                fullWidth
                label="Làm lại ngay"
                rightIcon={<CtaArrowBadge size="md" />}
                onPress={() => {
                  play?.('tap');
                  onReplay();
                }}
                textStyle={styles.dewPrimaryCtaText}
              />
            ) : (
              <DewButton
                variant="primary"
                size="lg"
                fullWidth
                label="Tiếp tục học"
                rightIcon={<CtaArrowBadge size="md" />}
                onPress={() => {
                  play?.('tap');
                  onContinue();
                }}
                textStyle={styles.dewPrimaryCtaText}
              />
            )}

            <View style={styles.dewFooterLinks}>
              {onReviewResults ? (
                <Pressable
                  onPress={() => {
                    play?.('tap');
                    onReviewResults();
                  }}
                  style={styles.dewFooterLinkBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.dewFooterLinkText}>Xem lại kết quả</Text>
                </Pressable>
              ) : null}

              {!passed ? (
                <Pressable
                  onPress={() => {
                    play?.('tap');
                    (onDismiss || onContinue)();
                  }}
                  style={styles.dewFooterLinkBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.dewFooterLinkText}>Để sau</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    play?.('tap');
                    const data = buildPracticeShareData(summary) as ShareAchievementData;
                    if (onShare) onShare(data);
                    else setLocalShareOpen(true);
                  }}
                  style={styles.dewFooterLinkBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.dewFooterLinkText}>Chia sẻ</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>

        {!onShare ? (
          <ShareAchievementModal
            visible={localShareOpen}
            onClose={() => setLocalShareOpen(false)}
            data={buildPracticeShareData(summary) as ShareAchievementData}
          />
        ) : null}
      </Animated.View>
    );
  }

  // ── Giữ nguyên giao diện Tài khoản Trung tâm (KHÔNG ảnh hưởng Trung tâm) ──
  return (
    <Animated.View
      style={[
        styles.card,
        {
          width: cardWidth,
          opacity: shell,
          transform: [{ scale: shell.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }],
        },
      ]}
    >
      {onDismiss ? (
        <Pressable onPress={() => { play?.('tap'); onDismiss(); }} style={styles.closeBtn} accessibilityRole="button" accessibilityLabel="Đóng">
          <X size={17} color="#64748B" />
        </Pressable>
      ) : null}

      <View style={[styles.header, !passed && { backgroundColor: '#FFE4E6' }]}>
        <DewWaterOrb size={34} opacity={0.75} style={{ position: 'absolute', top: 10, left: 16 }} />
        <DewWaterOrb size={20} opacity={0.65} style={{ position: 'absolute', bottom: 14, left: 48 }} />
        <DewWaterOrb size={28} opacity={0.7} style={{ position: 'absolute', bottom: 12, right: 24 }} />
        <View style={styles.starsRow}>
          {[1, 2, 3].map((n) => (
            <Star key={n} size={n === 2 ? 20 : 16} color={n <= stars ? '#F59E0B' : '#E2E8F0'} fill={n <= stars ? '#FBBF24' : '#E2E8F0'} />
          ))}
        </View>
        <View style={styles.heroRow}>
          <Mascot mood={mascotMood} size={96} />
          {isPerfect ? (
            <View style={styles.perfectBadge}>
              <Trophy size={34} color="#FFFFFF" />
              <Text style={styles.perfectBadgeText}>HOÀN HẢO</Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          {passed ? <Text style={styles.laurel}>🌿</Text> : null}
          <View style={styles.titleBlock}>
            {isPerfect ? (
              <>
                <Text style={styles.titleMain}>Xuất sắc tuyệt đối!</Text>
                <Text style={styles.titleMain}>Đã luyện tập xong!</Text>
              </>
            ) : (
              <Text style={[styles.titleMain, !passed && { color: '#BE123C' }]}>{headline}</Text>
            )}
          </View>
          {passed ? <Text style={styles.laurel}>🌿</Text> : null}
        </View>

        {statusCaption ? (
          <View
            style={[
              styles.xpPill,
              { maxWidth: cardWidth - 32 },
              !passed && { backgroundColor: '#FFF1F2', borderColor: '#FECDD3' },
            ]}
          >
            <Text style={[styles.xpPillText, !passed && { color: '#BE123C' }]} numberOfLines={3}>
              {statusCaption}
            </Text>
          </View>
        ) : null}

        <View style={styles.statsRow}>
          <StatTile label="Thời gian" tone="#059669" Icon={Timer} value={durationLabel} bodyBg="#FFFFFF" delay={60} />
          <StatTile
            label="Số câu đúng"
            tone="#2563EB"
            Icon={Award}
            value={formatPracticeScoreQuestions(correctCount, total)}
            bodyBg="#FFFFFF"
            delay={140}
          />
          <StatTile label="Nhận về" tone="#D97706" Icon={Zap} value={xpValueText} bodyBg="#FFFFFF" delay={220} />
        </View>

        <View style={styles.actions}>
          {(onReplay || onReviewResults) ? (
            <View style={styles.actionsSecondaryRow}>
              {onReplay ? (
                <View style={styles.actionHalf}>
                  <DuoButton
                    variant="secondary"
                    size="sm"
                    fullWidth
                    text="Làm lại"
                    accessibilityLabel="Làm lại bài luyện tập"
                    icon={<RotateCcw size={14} color="#64748B" />}
                    onPress={onReplay}
                    textStyle={styles.actionTextCompact}
                    style={styles.actionBtnCompact}
                  />
                </View>
              ) : null}
              {onReviewResults ? (
                <View style={[styles.actionHalf, !onReplay && styles.actionHalfSolo]}>
                  <DuoButton
                    variant="secondary"
                    size="sm"
                    fullWidth
                    text="Xem lại"
                    accessibilityLabel="Xem lại kết quả"
                    icon={<Eye size={14} color="#64748B" />}
                    onPress={onReviewResults}
                    textStyle={styles.actionTextCompact}
                    style={styles.actionBtnCompact}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
          <View style={styles.actionsPrimaryRow}>
            <ShareTriggerButton
              onPress={() => {
                play?.('tap');
                const data = buildPracticeShareData(summary) as ShareAchievementData;
                if (onShare) onShare(data);
                else setLocalShareOpen(true);
              }}
              label="SHARE"
              style={styles.shareBtnInline}
            />
            <View style={styles.actionPrimaryFlex}>
              <DuoButton
                variant="primary"
                size="md"
                fullWidth
                text={continueLabel}
                icon={<Play size={15} color="#FFFFFF" fill="#FFFFFF" />}
                onPress={onContinue}
                style={styles.actionPrimaryBtn}
              />
            </View>
          </View>
        </View>
      </View>
      {!onShare ? (
        <ShareAchievementModal
          visible={localShareOpen}
          onClose={() => setLocalShareOpen(false)}
          data={buildPracticeShareData(summary) as ShareAchievementData}
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    alignSelf: 'center',
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  closeBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    paddingTop: 14,
    paddingBottom: 18,
    paddingHorizontal: 14,
    backgroundColor: '#D1FAE5',
  },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginBottom: 8 },
  heroRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10 },
  perfectBadge: {
    width: 86,
    height: 86,
    borderRadius: 22,
    backgroundColor: '#F59E0B',
    borderWidth: 3,
    borderColor: '#FDE68A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  perfectBadgeText: { marginTop: 2, fontSize: 9, fontWeight: '900', color: '#78350F', letterSpacing: 0.6 },
  body: { paddingHorizontal: 12, paddingBottom: 14, paddingTop: 10, width: '100%' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 2 },
  laurel: { fontSize: 12, opacity: 0.85, width: 18, textAlign: 'center' },
  titleBlock: { flex: 1, minWidth: 0, alignItems: 'center' },
  titleMain: { color: '#065F46', fontSize: 16, fontWeight: '900', textAlign: 'center', lineHeight: 21 },
  xpPill: {
    alignSelf: 'center',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#D1FAE5',
  },
  xpPillText: { color: '#065F46', fontSize: 11, fontWeight: '700', lineHeight: 15, textAlign: 'center' },
  statsRow: { flexDirection: 'row', gap: 6, marginTop: 12, width: '100%', alignItems: 'stretch' },
  statPressable: { flex: 1, minWidth: 0 },
  statTile: { flex: 1, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: '#F1F5F9' },
  statHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 6,
    paddingHorizontal: 3,
    minHeight: 40,
  },
  statHeadIcon: { flexShrink: 0, width: 14, alignItems: 'center' },
  statHeadText: {
    flex: 1,
    minWidth: 0,
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.2,
    textAlign: 'center',
    lineHeight: 14,
    paddingTop: 1,
  },
  statBody: { alignItems: 'center', justifyContent: 'center', paddingVertical: 8, minHeight: 42 },
  statValue: { fontSize: 14, fontWeight: '900', textAlign: 'center' },
  actions: { marginTop: 12, width: '100%', gap: 8 },
  actionsSecondaryRow: { flexDirection: 'row', gap: 8, width: '100%' },
  actionHalf: { flex: 1, minWidth: 0 },
  actionHalfSolo: { flex: 1 },
  actionBtnCompact: { paddingHorizontal: 6, minWidth: 0 },
  actionTextCompact: { fontSize: 12, flexShrink: 1 },
  actionsPrimaryRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8, width: '100%' },
  shareBtnInline: { minHeight: 44, borderRadius: 16, paddingHorizontal: 14 },
  actionPrimaryFlex: { flex: 1, minWidth: 0 },
  actionPrimaryBtn: { width: '100%' },
  // ── Styles riêng cho tài khoản DewSkill ──
  dewCard: {
    alignSelf: 'center',
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.95)',
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 10,
  },
  dewCloseBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 20,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewHeader: {
    position: 'relative',
    paddingTop: 18,
    paddingBottom: 6,
    paddingHorizontal: 16,
    alignItems: 'center',
    overflow: 'hidden',
  },
  dewHeaderCurve: {
    position: 'absolute',
    bottom: -1,
    left: 0,
    right: 0,
  },
  dewStarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
    zIndex: 2,
  },
  dewStarLeft: {
    transform: [{ translateY: 5 }, { rotate: '-12deg' }],
  },
  dewStarCenter: {
    transform: [{ translateY: -3 }],
  },
  dewStarRight: {
    transform: [{ translateY: 5 }, { rotate: '12deg' }],
  },
  dewMascotWrap: {
    marginTop: -2,
    zIndex: 3,
    overflow: 'visible',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewBody: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 20,
    alignItems: 'center',
    width: '100%',
  },
  dewTitle: {
    color: '#0F172A',
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.3,
    lineHeight: 27,
  },
  dewStatusPill: {
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  dewStatusPillPass: {
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
  },
  dewStatusPillFail: {
    backgroundColor: '#FFE4E6',
    borderColor: '#FECDD3',
  },
  dewStatusPillText: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 16,
  },
  dewStatusPillTextPass: {
    color: '#15803D',
  },
  dewStatusPillTextFail: {
    color: '#BE123C',
  },
  dewStatsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
    width: '100%',
  },
  dewStatCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  dewStatHead: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 6,
    paddingHorizontal: 4,
    overflow: 'hidden',
  },
  dewStatHeadText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '800',
    zIndex: 1,
  },
  dewStatBody: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  dewStatVal: {
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
  dewActions: {
    marginTop: 18,
    width: '100%',
    alignItems: 'center',
  },
  dewPrimaryCtaText: {
    fontWeight: '800',
    fontSize: 15,
  },
  dewFooterLinks: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  dewFooterLinkBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  dewFooterLinkText: {
    color: '#64748B',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
