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
  Award, CheckCircle2, Eye, Play, RotateCcw, Share2, Sparkles, Star, Target, Timer, Trophy, X, Zap,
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
import { triggerDewHaptic } from '../../utils/dewHaptics';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const FINISH_CONFETTI = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.14;
  const dist = 70 + ((i * 29) % 58);
  const palette = ['#22C55E', '#FACC15', '#38BDF8', '#FB7185', '#A855F7', '#F97316'];
  return {
    dx: Math.cos(angle) * dist,
    dy: Math.sin(angle) * dist - 18,
    rot: `${(i % 2 ? 1 : -1) * (150 + i * 22)}deg`,
    color: palette[i % palette.length],
    size: i % 3 === 0 ? 9 : 6,
  };
});

function AchievementConfettiBurst() {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, {
      toValue: 1,
      duration: 1050,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [anim]);

  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: '42%', left: '50%', width: 0, height: 0, alignItems: 'center', justifyContent: 'center', zIndex: 10 }}
    >
      {FINISH_CONFETTI.map((p, idx) => (
        <Animated.View
          key={idx}
          style={{
            position: 'absolute',
            width: p.size,
            height: p.size * (idx % 2 === 0 ? 1.4 : 1),
            borderRadius: idx % 2 === 0 ? 2 : p.size / 2,
            backgroundColor: p.color,
            opacity: anim.interpolate({ inputRange: [0, 0.15, 0.72, 1], outputRange: [0, 1, 0.9, 0] }),
            transform: [
              { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
              { translateY: anim.interpolate({ inputRange: [0, 0.65, 1], outputRange: [0, p.dy, p.dy + 34] }) },
              { rotate: anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', p.rot] }) },
              { scale: anim.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.5, 1.15, 0.7] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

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
  const starAnims = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;
  const statAnims = useRef([new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]).current;

  useEffect(() => {
    if (!suppressSound) {
      play?.(mobileSoundKey as GameSound);
    }
    triggerDewHaptic(passed ? 'celebration' : 'tap');
    shell.setValue(0);
    starAnims.forEach((v) => v.setValue(0));
    statAnims.forEach((v) => v.setValue(0));

    Animated.spring(shell, {
      toValue: 1,
      friction: 7,
      tension: 120,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    Animated.parallel([
      ...starAnims.map((v, idx) => Animated.spring(v, {
        toValue: 1,
        friction: 4.5,
        tension: 170,
        delay: 80 + idx * 120,
        useNativeDriver: USE_NATIVE_DRIVER,
      })),
      ...statAnims.map((v, idx) => Animated.spring(v, {
        toValue: 1,
        friction: 6,
        tension: 145,
        delay: 120 + idx * 90,
        useNativeDriver: USE_NATIVE_DRIVER,
      })),
    ]).start();
  }, [suppressSound, mobileSoundKey, passed, play, shell, starAnims, statAnims]);

  const xpValueText = xpDisplay.prefix ? `${xpDisplay.prefix}${animatedXp}` : `${animatedXp}`;

  // ── Thiết kế riêng cho tài khoản DewSkill (thuần SVG + Animated 60fps, KHÔNG GIF, KHÔNG ảnh hưởng Trung tâm) ──
  if (isDewSkill) {
    const accuracyPct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const hasXpPenalty = xpDisplay.amount < 0;
    const isTrulyNoXp = isReview && xpDisplay.amount === 0;
    const isXpZero = xpDisplay.amount === 0;
    const missingCorrectCount = Math.max(0, minCorrectNeeded - correctCount);
    const thresholdTickPct = Math.min(96, Math.max(10, passThreshold));
    const dewHeadline = !passed
      ? 'Cố lên nhé, chưa đạt rồi!'
      : isPerfect
        ? 'Xuất sắc tuyệt đối!'
        : 'Xuất sắc! Vượt qua rồi!';
    const eyebrowLabel = isPerfect
      ? 'HOÀN HẢO 100%!'
      : passed
        ? 'HOÀN THÀNH BÀI LUYỆN'
        : 'THỬ LẠI SẼ ĐẠT!';
    const dewStatusCaption = !passed
      ? (isTrulyNoXp
        ? `Cần tối thiểu ${minCorrectNeeded}/${total} câu · Không tính XP`
        : `Cần tối thiểu ${minCorrectNeeded}/${total} câu để vượt qua`)
      : (isTrulyNoXp
        ? 'Đạt yêu cầu · Không tính XP'
        : `Chính xác ${accuracyPct}% · Đạt yêu cầu`);

    return (
      <Animated.View
        style={[
          styles.dewCard,
          {
            width: cardWidth,
            borderColor: passed ? 'rgba(187, 247, 208, 0.9)' : '#E2E8F0',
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
            style={({ pressed }) => [
              styles.dewCloseBtn,
              Platform.OS === 'web'
                ? ({ outlineStyle: 'none', outlineWidth: 0, cursor: 'pointer' } as Record<string, unknown>)
                : null,
              pressed && { backgroundColor: '#F1F5F9' },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Đóng"
          >
            <X size={16} color="#64748B" strokeWidth={2.2} />
          </Pressable>
        ) : null}

        {/* Hero Stage phủ tràn mép + Eyebrow Pill + 3 sao 3D + Mascot Hạt Nước SVG 60fps */}
        <View style={styles.dewHeader}>
          <DewGradientFill
            colors={passed ? ['#ECFDF5', '#F7FEE7', '#FFFFFF'] : ['#EFF6FF', '#F8FAFC', '#FFFFFF']}
            direction="vertical"
          />
          {passed ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 16,
                width: 170,
                height: 110,
                borderRadius: 55,
                backgroundColor: 'rgba(252, 211, 77, 0.18)',
              }}
            />
          ) : null}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: -36,
              left: -32,
              width: 112,
              height: 112,
              borderRadius: 56,
              backgroundColor: passed ? 'rgba(34, 197, 94, 0.06)' : 'rgba(56, 189, 248, 0.05)',
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: 8,
              right: -28,
              width: 96,
              height: 96,
              borderRadius: 48,
              backgroundColor: passed ? 'rgba(251, 191, 36, 0.07)' : 'rgba(99, 102, 241, 0.05)',
            }}
          />

          {passed ? <AchievementConfettiBurst /> : null}

          <View
            style={[
              styles.dewEyebrowPill,
              isPerfect
                ? { borderColor: '#FDE68A' }
                : passed
                  ? { borderColor: '#BBF7D0' }
                  : { borderColor: '#BAE6FD' },
            ]}
          >
            {isPerfect ? (
              <Trophy size={12} color="#B45309" strokeWidth={2.4} />
            ) : passed ? (
              <Sparkles size={12} color="#15803D" strokeWidth={2.4} />
            ) : (
              <RotateCcw size={12} color="#0369A1" strokeWidth={2.4} />
            )}
            <Text
              style={[
                styles.dewEyebrowText,
                { color: isPerfect ? '#B45309' : passed ? '#15803D' : '#0369A1' },
              ]}
            >
              {eyebrowLabel}
            </Text>
          </View>

          <View style={styles.dewStarsRow}>
            <Animated.View
              style={[
                styles.dewStarLeft,
                {
                  opacity: starAnims[0],
                  transform: [{ scale: starAnims[0].interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
                },
              ]}
            >
              <DewCrystalStar3D filled={stars >= 1} />
            </Animated.View>
            <Animated.View
              style={[
                styles.dewStarCenter,
                {
                  opacity: starAnims[1],
                  transform: [{ scale: starAnims[1].interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
                },
              ]}
            >
              <DewCrystalStar3D filled={stars >= 2} large />
            </Animated.View>
            <Animated.View
              style={[
                styles.dewStarRight,
                {
                  opacity: starAnims[2],
                  transform: [{ scale: starAnims[2].interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }) }],
                },
              ]}
            >
              <DewCrystalStar3D filled={stars >= 3} />
            </Animated.View>
          </View>

          <View style={styles.dewMascotWrap}>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: 98,
                height: 98,
                borderRadius: 49,
                borderWidth: 1.5,
                borderStyle: 'dashed',
                borderColor: passed ? '#BBF7D0' : '#BAE6FD',
                backgroundColor: 'rgba(255, 255, 255, 0.82)',
              }}
            />
            <DewFinishMascotSvg passed={passed} size={114} />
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
            {passed ? (
              <CheckCircle2 size={13} color="#15803D" strokeWidth={2.5} />
            ) : (
              <Target size={13} color="#BE123C" strokeWidth={2.5} />
            )}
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

          {/* Thanh mục tiêu khích lệ khi chưa đạt */}
          {!passed && total > 0 ? (
            <View style={{ marginTop: 14, width: '100%' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <Text style={{ fontSize: 12, fontWeight: '600', color: '#64748B', fontVariant: ['tabular-nums'] }}>
                  {`Đạt ${correctCount}/${total} câu (${accuracyPct}%)`}
                </Text>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#B45309' }}>
                  {missingCorrectCount === 1
                    ? 'Chỉ thiếu 1 câu nữa!'
                    : `Cần thêm ${missingCorrectCount} câu`}
                </Text>
              </View>
              <View style={{ position: 'relative', height: 8, width: '100%', borderRadius: 999, backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                <View
                  style={{
                    height: '100%',
                    width: `${Math.max(accuracyPct > 0 ? 6 : 0, accuracyPct)}%`,
                    borderRadius: 999,
                    overflow: 'hidden',
                  }}
                >
                  <DewGradientFill colors={['#FBBF24', '#F59E0B']} direction="horizontal" borderRadius={999} />
                </View>
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: `${thresholdTickPct}%`,
                    width: 2,
                    backgroundColor: 'rgba(100, 116, 139, 0.65)',
                  }}
                />
              </View>
            </View>
          ) : null}

          {/* 3 thẻ Bento thông số hài hòa, đúng ngữ nghĩa Đạt / Chưa đạt */}
          <View style={styles.dewStatsRow}>
            <Animated.View
              style={[
                styles.dewStatCard,
                {
                  backgroundColor: '#F8FAFC',
                  borderColor: '#E2E8F0',
                  opacity: statAnims[0],
                  transform: [{ scale: statAnims[0].interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
                },
              ]}
            >
              <View style={[styles.dewStatIconBadge, { backgroundColor: '#E2E8F0' }]}>
                <Timer size={14} color="#475569" strokeWidth={2.4} />
              </View>
              <Text style={[styles.dewStatVal, { color: '#0F172A' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {durationLabel}
              </Text>
              <Text style={[styles.dewStatLabel, { color: '#64748B' }]} numberOfLines={1}>
                Thời gian
              </Text>
            </Animated.View>

            <Animated.View
              style={[
                styles.dewStatCard,
                {
                  backgroundColor: passed ? '#F0FDF4' : '#FFFBEB',
                  borderColor: passed ? '#BBF7D0' : '#FDE68A',
                  opacity: statAnims[1],
                  transform: [{ scale: statAnims[1].interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
                },
              ]}
            >
              <View style={[styles.dewStatIconBadge, { backgroundColor: passed ? '#DCFCE7' : '#FEF3C7' }]}>
                <Award size={14} color={passed ? '#15803D' : '#B45309'} strokeWidth={2.4} />
              </View>
              <Text style={[styles.dewStatVal, { color: passed ? '#15803D' : '#B45309' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                {`${correctCount}/${total}`}
              </Text>
              <Text style={[styles.dewStatLabel, { color: passed ? '#166534' : '#92400E' }]} numberOfLines={1}>
                Câu đúng
              </Text>
            </Animated.View>

            <Animated.View
              style={[
                styles.dewStatCard,
                {
                  backgroundColor: hasXpPenalty ? '#FFF1F2' : isXpZero ? '#F8FAFC' : '#FFFBEB',
                  borderColor: hasXpPenalty ? '#FECDD3' : isXpZero ? '#E2E8F0' : '#FDE68A',
                  opacity: statAnims[2],
                  transform: [{ scale: statAnims[2].interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }],
                },
              ]}
            >
              <View
                style={[
                  styles.dewStatIconBadge,
                  { backgroundColor: hasXpPenalty ? '#FFE4E6' : isXpZero ? '#E2E8F0' : '#FEF3C7' },
                ]}
              >
                <Zap
                  size={14}
                  color={hasXpPenalty ? '#E11D48' : isXpZero ? '#475569' : '#D97706'}
                  fill={!hasXpPenalty && !isXpZero ? '#FDE047' : 'none'}
                  strokeWidth={2.4}
                />
              </View>
              <Text
                style={[
                  styles.dewStatVal,
                  { color: hasXpPenalty ? '#BE123C' : isXpZero ? '#475569' : '#B45309' },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {`${xpValueText} XP`}
              </Text>
              <Text
                style={[
                  styles.dewStatLabel,
                  { color: hasXpPenalty ? '#BE123C' : isXpZero ? '#64748B' : '#92400E' },
                ]}
                numberOfLines={1}
              >
                {hasXpPenalty ? 'Trừ XP' : isXpZero ? 'Không đổi XP' : 'Thưởng XP'}
              </Text>
            </Animated.View>
          </View>

          {/* Nút hành động chính + 2 pill phụ cân đối */}
          <View style={styles.dewActions}>
            {!passed && onReplay ? (
              <DewButton
                variant="primary"
                size="lg"
                fullWidth
                glossyHighlight={false}
                label="Làm lại ngay"
                rightIcon={<CtaArrowBadge size="md" />}
                onPress={() => {
                  play?.('tap');
                  onReplay();
                }}
                style={{ minHeight: 52, borderBottomWidth: 4, borderBottomColor: '#15803D' }}
                textStyle={styles.dewPrimaryCtaText}
              />
            ) : (
              <DewButton
                variant="primary"
                size="lg"
                fullWidth
                glossyHighlight={false}
                label="Tiếp tục học"
                rightIcon={<CtaArrowBadge size="md" />}
                onPress={() => {
                  play?.('tap');
                  onContinue();
                }}
                style={{ minHeight: 52, borderBottomWidth: 4, borderBottomColor: '#15803D' }}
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
                  style={({ pressed }) => [
                    styles.dewFooterLinkBtn,
                    pressed && { backgroundColor: '#F1F5F9' },
                  ]}
                  accessibilityRole="button"
                >
                  <Eye size={14} color="#475569" />
                  <Text style={styles.dewFooterLinkText} numberOfLines={1}>Xem lại kết quả</Text>
                </Pressable>
              ) : null}

              {!passed ? (
                <Pressable
                  onPress={() => {
                    play?.('tap');
                    (onDismiss || onContinue)();
                  }}
                  style={({ pressed }) => [
                    styles.dewFooterLinkBtn,
                    pressed && { backgroundColor: '#F1F5F9' },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={styles.dewFooterLinkText} numberOfLines={1}>Để sau</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    play?.('tap');
                    const data = buildPracticeShareData(summary) as ShareAchievementData;
                    if (onShare) onShare(data);
                    else setLocalShareOpen(true);
                  }}
                  style={({ pressed }) => [
                    styles.dewFooterLinkBtn,
                    pressed && { backgroundColor: '#F1F5F9' },
                  ]}
                  accessibilityRole="button"
                >
                  <Share2 size={14} color="#475569" />
                  <Text style={styles.dewFooterLinkText} numberOfLines={1}>Chia sẻ</Text>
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
          {passed ? <Award size={18} color="#16A34A" /> : null}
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
          {passed ? <Award size={18} color="#16A34A" /> : null}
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
          <StatTile label="Thời gian" tone="#16A34A" Icon={Timer} value={durationLabel} bodyBg="#FFFFFF" delay={60} />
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
              label="Chia sẻ"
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
    backgroundColor: '#DCFCE7',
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
  titleMain: { color: '#166534', fontSize: 16, fontWeight: '900', textAlign: 'center', lineHeight: 21 },
  xpPill: {
    alignSelf: 'center',
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  xpPillText: { color: '#166534', fontSize: 11, fontWeight: '700', lineHeight: 15, textAlign: 'center' },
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
    top: 14,
    right: 14,
    zIndex: 20,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewHeader: {
    position: 'relative',
    paddingTop: 22,
    paddingBottom: 10,
    paddingHorizontal: 20,
    alignItems: 'center',
    overflow: 'hidden',
  },
  dewEyebrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    marginBottom: 12,
    zIndex: 2,
  },
  dewEyebrowText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  dewStarsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 10,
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
    paddingHorizontal: 22,
    paddingTop: 4,
    paddingBottom: 22,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  dewStatusPillPass: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  dewStatusPillFail: {
    backgroundColor: '#FFF1F2',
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
    gap: 10,
    marginTop: 16,
    width: '100%',
  },
  dewStatCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewStatIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  dewStatVal: {
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  dewStatLabel: {
    marginTop: 2,
    fontSize: 10.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  dewActions: {
    marginTop: 18,
    width: '100%',
    alignItems: 'center',
  },
  dewPrimaryCtaText: {
    fontWeight: '800',
    fontSize: 15.5,
  },
  dewFooterLinks: {
    marginTop: 12,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dewFooterLinkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  dewFooterLinkText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
  },
});
