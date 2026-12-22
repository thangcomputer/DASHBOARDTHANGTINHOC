import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CtaArrowBadge } from '../ui/CtaArrowBadge';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Check, Gift, Lock, Share2, Sparkles, X, Zap } from 'lucide-react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop, Text as SvgText } from 'react-native-svg';
import type { GameSound } from './useGameSounds';
import { DpPathUnit, dailyPracticeApi, UNIT_CHEST_REWARD_XP } from '../../services/dailyPracticeApi';
import { ShareAchievementModal, ShareTriggerButton, type ShareAchievementData } from '../ShareAchievementModal';
import { buildChestShareData } from '../../../../shared/dailyPractice/shareAchievement.mjs';
import { useAuth } from '../../app/AuthContext';
import { isFreePortalMenu } from '../FreePortalModals';
import { playDewNotificationSound } from '../../utils/dewNotificationSounds';
import { DewButton } from '../dewskill/DewButton';
import { DewAnimatedMascot } from '../dewskill/DewFinishMascotSvg';
import { DewGradientFill } from '../dewskill/DewGradientFill';
import { triggerDewHaptic } from '../../utils/dewHaptics';

function GoldenLightningSvg({ size = 28 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gradId = `dewBolt_${uid}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Defs>
        <LinearGradient id={gradId} x1="6" y1="2" x2="26" y2="30" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FEF08A" />
          <Stop offset="50%" stopColor="#FACC15" />
          <Stop offset="100%" stopColor="#D97706" />
        </LinearGradient>
      </Defs>
      <Path
        d="M18.6 2.8L6.4 17.4C5.8 18.1 6.3 19.2 7.2 19.2H14.6L12.6 28.6C12.4 29.5 13.5 30.1 14.2 29.4L25.8 14.8C26.4 14.1 25.9 13 25 13H17.6L20.1 3.7C20.3 2.8 19.2 2.1 18.6 2.8Z"
        fill={`url(#${gradId})`}
        stroke="#B45309"
        strokeWidth={1.2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function ClosedTreasureChest3DSvg({ size = 52 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const lidId = `dewClosedLid_${uid}`;
  const bodyId = `dewClosedBody_${uid}`;
  const goldId = `dewClosedGold_${uid}`;
  const shadowId = `dewClosedShadow_${uid}`;
  return (
    <Svg width={size} height={size} viewBox="0 0 72 68" fill="none">
      <Defs>
        <RadialGradient id={shadowId} cx="50%" cy="50%" r="50%">
          <Stop offset="0%" stopColor="#92400E" stopOpacity={0.32} />
          <Stop offset="100%" stopColor="#92400E" stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={lidId} x1="12" y1="10" x2="58" y2="36" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FDE68A" />
          <Stop offset="38%" stopColor="#F59E0B" />
          <Stop offset="100%" stopColor="#B45309" />
        </LinearGradient>
        <LinearGradient id={bodyId} x1="12" y1="34" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FBBF24" />
          <Stop offset="52%" stopColor="#D97706" />
          <Stop offset="100%" stopColor="#92400E" />
        </LinearGradient>
        <LinearGradient id={goldId} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#FEF9C3" />
          <Stop offset="48%" stopColor="#FACC15" />
          <Stop offset="100%" stopColor="#CA8A04" />
        </LinearGradient>
      </Defs>
      <Ellipse cx={36} cy={61} rx={25} ry={4.5} fill={`url(#${shadowId})`} />
      <Rect x={10} y={33} width={52} height={26} rx={6} fill={`url(#${bodyId})`} stroke="#92400E" strokeWidth={1.6} />
      <Path d="M12 43H60" stroke="#92400E" strokeWidth={1.2} opacity={0.35} />
      <Path d="M12 51H60" stroke="#92400E" strokeWidth={1.2} opacity={0.35} />
      <Path
        d="M9 33C9 20 17 12 36 12C55 12 63 20 63 33C63 35.2 61.2 37 59 37H13C10.8 37 9 35.2 9 33Z"
        fill={`url(#${lidId})`}
        stroke="#92400E"
        strokeWidth={1.6}
        strokeLinejoin="round"
      />
      <Path d="M18 20C23 16 32 15 44 16" stroke="#FFFFFF" strokeWidth={2.4} strokeLinecap="round" opacity={0.58} />
      <Path d="M18 15.5H24.5V58.5H18V15.5Z" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth={1.1} />
      <Path d="M47.5 15.5H54V58.5H47.5V15.5Z" fill={`url(#${goldId})`} stroke="#B45309" strokeWidth={1.1} />
      <Rect x={9} y={31.5} width={54} height={5.5} rx={2.2} fill={`url(#${goldId})`} stroke="#B45309" strokeWidth={1.1} />
      <Circle cx={21.2} cy={24} r={1.3} fill="#B45309" />
      <Circle cx={50.8} cy={24} r={1.3} fill="#B45309" />
      <Circle cx={21.2} cy={52} r={1.3} fill="#B45309" />
      <Circle cx={50.8} cy={52} r={1.3} fill="#B45309" />
      <Rect x={30.5} y={29} width={11} height={14} rx={3.5} fill={`url(#${goldId})`} stroke="#92400E" strokeWidth={1.4} />
      <Circle cx={36} cy={34.8} r={2} fill="#78350F" />
      <Path d="M35.2 35.8L34.7 39.6H37.3L36.8 35.8H35.2Z" fill="#78350F" />
      <Path d="M62 8L63.3 11.2L66.5 12.5L63.3 13.8L62 17L60.7 13.8L57.5 12.5L60.7 11.2L62 8Z" fill="#FACC15" />
    </Svg>
  );
}

function OpenTreasureChestSvg({ size = 90 }: { size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const glowId = `dewChestGlow_${uid}`;
  const lidId = `dewChestLid_${uid}`;
  const bodyId = `dewChestBody_${uid}`;
  const goldId = `dewChestGold_${uid}`;
  const coinId = `dewChestCoin_${uid}`;
  return (
    <Svg width={size} height={Math.round(size * 0.9)} viewBox="0 0 104 94" fill="none">
      <Defs>
        <RadialGradient id={glowId} cx="50%" cy="42%" r="52%">
          <Stop offset="0%" stopColor="#FEF08A" stopOpacity={0.95} />
          <Stop offset="55%" stopColor="#FBBF24" stopOpacity={0.32} />
          <Stop offset="100%" stopColor="#F59E0B" stopOpacity={0} />
        </RadialGradient>
        <LinearGradient id={lidId} x1="14" y1="16" x2="72" y2="48" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FDE68A" />
          <Stop offset="48%" stopColor="#D97706" />
          <Stop offset="100%" stopColor="#92400E" />
        </LinearGradient>
        <LinearGradient id={bodyId} x1="18" y1="50" x2="82" y2="86" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FBBF24" />
          <Stop offset="52%" stopColor="#D97706" />
          <Stop offset="100%" stopColor="#92400E" />
        </LinearGradient>
        <LinearGradient id={goldId} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#FEF9C3" />
          <Stop offset="50%" stopColor="#FACC15" />
          <Stop offset="100%" stopColor="#CA8A04" />
        </LinearGradient>
        <LinearGradient id={coinId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor="#FEF08A" />
          <Stop offset="55%" stopColor="#FACC15" />
          <Stop offset="100%" stopColor="#D97706" />
        </LinearGradient>
      </Defs>
      <Circle cx={54} cy={40} r={38} fill={`url(#${glowId})`} />
      <Ellipse cx={52} cy={86} rx={34} ry={5} fill="#92400E" opacity={0.2} />
      <Path
        d="M14 48L10 28C10 20 18 14 34 14L68 18C74 19 78 24 76 31L70 50H14Z"
        fill={`url(#${lidId})`}
        stroke="#92400E"
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
      <Path d="M18 46L16 30C16 24 22 20 34 20L64 23C68 24 70 27 69 32L65 46H18Z" fill="#78350F" opacity={0.72} />
      <Path d="M24 15L27 48" stroke="#FACC15" strokeWidth={4.5} />
      <Path d="M56 17L54 48" stroke="#FACC15" strokeWidth={4.5} />
      <Circle cx={32} cy={49} r={8} fill={`url(#${coinId})`} stroke="#B45309" strokeWidth={1.3} />
      <Circle cx={44} cy={44} r={9} fill={`url(#${coinId})`} stroke="#B45309" strokeWidth={1.3} />
      <Circle cx={58} cy={46} r={8.5} fill={`url(#${coinId})`} stroke="#B45309" strokeWidth={1.3} />
      <Circle cx={69} cy={50} r={7.5} fill={`url(#${coinId})`} stroke="#B45309" strokeWidth={1.3} />
      <Circle cx={50} cy={51} r={9.5} fill={`url(#${coinId})`} stroke="#B45309" strokeWidth={1.3} />
      <Circle cx={38} cy={53} r={8} fill={`url(#${coinId})`} stroke="#B45309" strokeWidth={1.3} />
      <G>
        <Circle cx={72} cy={24} r={11} fill={`url(#${coinId})`} stroke="#B45309" strokeWidth={1.5} />
        <Circle cx={72} cy={24} r={8} fill="none" stroke="#FEF9C3" strokeWidth={1.2} />
        <SvgText x={72} y={27.5} textAnchor="middle" fill="#92400E" fontSize={8.5} fontWeight="900">
          XP
        </SvgText>
      </G>
      <Path d="M88 12L89.6 16.4L94 18L89.6 19.6L88 24L86.4 19.6L82 18L86.4 16.4L88 12Z" fill="#FACC15" />
      <Path d="M54 6L55 8.8L57.8 9.8L55 10.8L54 13.6L53 10.8L50.2 9.8L53 8.8L54 6Z" fill="#FDE047" />
      <Circle cx={88} cy={34} r={2.2} fill="#FBBF24" />
      <Circle cx={38} cy={10} r={1.8} fill="#FEF08A" />
      <Rect x={20} y={51} width={62} height={32} rx={7} fill={`url(#${bodyId})`} stroke="#92400E" strokeWidth={1.7} />
      <Path d="M22 63H80" stroke="#92400E" strokeWidth={1.2} opacity={0.35} />
      <Path d="M22 73H80" stroke="#92400E" strokeWidth={1.2} opacity={0.35} />
      <Rect x={20} y={51} width={62} height={6} rx={2.5} fill={`url(#${goldId})`} stroke="#B45309" strokeWidth={1.2} />
      <Rect x={30} y={51} width={6.5} height={32} fill={`url(#${goldId})`} stroke="#B45309" strokeWidth={1.1} />
      <Rect x={65.5} y={51} width={6.5} height={32} fill={`url(#${goldId})`} stroke="#B45309" strokeWidth={1.1} />
      <Rect x={45.5} y={50} width={11} height={14} rx={3.5} fill={`url(#${goldId})`} stroke="#92400E" strokeWidth={1.4} />
      <Circle cx={51} cy={56} r={2} fill="#78350F" />
      <Path d="M50.2 57L49.7 60.8H52.3L51.8 57H50.2Z" fill="#78350F" />
    </Svg>
  );
}

function unitStepProgress(unit: DpPathUnit) {
  const steps = unit.steps || [];
  const totalSteps = steps.length;
  const doneSteps = steps.filter((step) => step.state === 'completed').length;
  return { doneSteps, totalSteps };
}

const CONFETTI_COLORS = ['#F59E0B', '#22C55E', '#3B82F6', '#EC4899', '#8B5CF6', '#F97316', '#EAB308'];

function ChestCelebrationConfetti({ count = 26 }: { count?: number }) {
  const anim = useRef(new Animated.Value(0)).current;

  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2 + (i % 3) * 0.15;
    const distance = 90 + ((i * 37) % 75);
    return {
      dx: Math.cos(angle) * distance,
      dy: Math.sin(angle) * distance - 25,
      rot: `${(i % 2 ? 1 : -1) * (180 + i * 25)}deg`,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      size: (i % 3 === 0) ? 9 : 6,
      shape: i % 2 === 0 ? 'rect' : 'circle',
    };
  }), [count]);

  useEffect(() => {
    Animated.timing(anim, {
      toValue: 1,
      duration: 1100,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [anim]);

  return (
    <View pointerEvents="none" style={styles.confettiHost}>
      {pieces.map((p, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.confettiPiece,
            {
              width: p.size,
              height: p.size * (p.shape === 'rect' ? 1.5 : 1),
              borderRadius: p.shape === 'circle' ? p.size / 2 : 2,
              backgroundColor: p.color,
              opacity: anim.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0.9, 0] }),
              transform: [
                { translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
                { translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy] }) },
                { rotate: anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', p.rot] }) },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

function useAnimatedCount(target: number, duration: number = 850, active: boolean = false) {
  const [count, setCount] = useState(1);

  useEffect(() => {
    if (!active || target <= 0) {
      setCount(1);
      return;
    }
    let startTimestamp: number | null = null;
    let frameId: number;

    const step = (timestamp: number) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const elapsed = timestamp - startTimestamp;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic: fast start, smooth deceleration into target
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = Math.max(1, Math.round(1 + (target - 1) * ease));
      setCount(current);

      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration, active]);

  return count;
}

type Props = {
  unit: DpPathUnit;
  play?: (sound: GameSound) => void;
  onClaimed?: () => void;
  variant?: 'bar' | 'chip';
};

export function UnitStageChest({ unit, play, onClaimed, variant = 'bar' }: Props) {
  const { user } = useAuth();
  const isDewSkill = Boolean(user && isFreePortalMenu(user));
  const { doneSteps, totalSteps } = unitStepProgress(unit);
  const rewardXp = unit.chestRewardXp ?? UNIT_CHEST_REWARD_XP;
  const complete = unit.state === 'completed' || (totalSteps > 0 && doneSteps >= totalSteps);
  const claimed = Boolean(unit.chestClaimed);
  const claimable = complete && !claimed;
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState('');
  const [showCelebration, setShowCelebration] = useState(false);
  const [claimedXp, setClaimedXp] = useState(rewardXp);
  const [shareOpen, setShareOpen] = useState(false);

  const doneStyle = complete && !claimed;
  const claimedStyle = claimed;

  const liveCounter = useAnimatedCount(claimedXp, 850, showCelebration);

  // Animations for celebration popup & floating DewSkill chest nudge
  const scaleAnim = useRef(new Animated.Value(0.2)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const chestBounce = useRef(new Animated.Value(0)).current;
  const chestShakeX = useRef(new Animated.Value(0)).current;
  const pillBounce = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!claiming) {
      chestShakeX.setValue(0);
      return undefined;
    }
    const shakeLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(chestShakeX, { toValue: -6, duration: 55, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(chestShakeX, { toValue: 6, duration: 55, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(chestShakeX, { toValue: -4, duration: 50, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(chestShakeX, { toValue: 4, duration: 50, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(chestShakeX, { toValue: 0, duration: 45, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    shakeLoop.start();
    return () => {
      shakeLoop.stop();
      chestShakeX.setValue(0);
    };
  }, [claiming, chestShakeX]);

  useEffect(() => {
    if (!isDewSkill || !claimable) {
      pillBounce.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pillBounce, {
          toValue: -4,
          duration: 480,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(pillBounce, {
          toValue: 0,
          duration: 480,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isDewSkill, claimable, pillBounce]);

  useEffect(() => {
    if (showCelebration) {
      scaleAnim.setValue(0.2);
      opacityAnim.setValue(0);
      chestBounce.setValue(0);

      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          friction: 6,
          tension: 75,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 250,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();

      const bounceLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(chestBounce, {
            toValue: -10,
            duration: 650,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: Platform.OS !== 'web',
          }),
          Animated.timing(chestBounce, {
            toValue: 0,
            duration: 650,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: Platform.OS !== 'web',
          }),
        ])
      );
      bounceLoop.start();

      return () => bounceLoop.stop();
    }
  }, [showCelebration, scaleAnim, opacityAnim, chestBounce]);

  const onPress = async () => {
    if (!claimable || claiming) return;
    setError('');
    setClaiming(true);
    play?.('tap');
    triggerDewHaptic('medium');
    try {
      const result = await dailyPracticeApi.claimUnitChest(unit.id);
      const earned = Number(result?.xp) || rewardXp || 50;
      setClaimedXp(earned);
      setShowCelebration(true);
      triggerDewHaptic('celebration');
      if (earned > 0) {
        play?.('chest');
        if (isDewSkill) {
          void playDewNotificationSound();
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không mở được rương');
    } finally {
      setClaiming(false);
    }
  };

  const handleCloseCelebration = () => {
    setShowCelebration(false);
    onClaimed?.();
  };

  const content = (
    <>
      <View style={[styles.iconBox, claimedStyle ? styles.iconClaimed : doneStyle ? styles.iconDone : styles.iconPending]}>
        {claimedStyle ? <Check size={20} color="#FFFFFF" strokeWidth={2} /> : <Gift size={20} color={doneStyle ? '#FFFFFF' : '#94A3B8'} strokeWidth={2} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.title, (claimedStyle || doneStyle) && (claimedStyle ? styles.titleClaimed : styles.titleDone)]}>
          {claimedStyle
            ? `Đã mở rương · +${rewardXp} XP`
            : doneStyle
              ? `Mở rương chặng · +${rewardXp} XP`
              : `Rương phần thưởng chặng (${doneSteps}/${totalSteps})`}
        </Text>
        <Text style={styles.sub}>
          {claimedStyle
            ? 'Phần thưởng đã được cộng vào điểm XP của bạn'
            : doneStyle
              ? 'Chúc mừng bạn đã chinh phục toàn bộ chặng!'
              : 'Hoàn thành các bài tập để nhận quà'}
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
      {claimedStyle ? (
        <View style={[styles.badge, styles.badgeClaimed]}>
          <Sparkles size={14} color="#16A34A" />
        </View>
      ) : doneStyle ? (
        <View style={styles.badge}>
          {claiming ? <ActivityIndicator size="small" color="#D97706" /> : <Sparkles size={14} color="#D97706" />}
        </View>
      ) : (
        <Lock size={16} color="#CBD5E1" />
      )}
    </>
  );

  const ariaLabel = claimedStyle
    ? `Đã mở rương chặng, +${rewardXp} XP`
    : doneStyle
      ? `Mở rương chặng, nhận ${rewardXp} XP`
      : `Rương phần thưởng chặng ${doneSteps}/${totalSteps}`;

  const chipIcon = (
    <View style={[styles.chipIcon, claimedStyle ? styles.iconClaimed : doneStyle ? styles.iconDone : styles.iconPending]}>
      {claimedStyle ? (
        <Check size={18} color="#FFFFFF" strokeWidth={2} />
      ) : doneStyle && claiming ? (
        <ActivityIndicator size="small" color="#FFFFFF" />
      ) : (
        <Gift size={18} color={doneStyle ? '#FFFFFF' : '#94A3B8'} strokeWidth={2} />
      )}
    </View>
  );

  const chipProgress = (
    <Text style={[styles.chipCount, claimedStyle ? styles.chipCountClaimed : doneStyle ? styles.chipCountDone : styles.chipCountPending]}>
      {claimedStyle ? `+${rewardXp}` : `${doneSteps}/${totalSteps}`}
    </Text>
  );

  const chipWrapStyle = [styles.chipWrap, doneStyle && !claimedStyle && styles.chipWrapReady];

  const chipNode = (
    <View style={chipWrapStyle}>
      {chipIcon}
      {chipProgress}
    </View>
  );

  const stageTitle = String(unit.title || '').trim() || (unit.index ? `Chặng ${unit.index}` : 'chặng học này');
  const progressRatioText = totalSteps > 0 ? `${doneSteps}/${totalSteps}` : '100%';

  // ── Thiết kế riêng cho tài khoản DewSkill — KHÔNG ảnh hưởng Tài khoản Trung tâm ──
  if (isDewSkill) {
    return (
      <>
        {claimable ? (
          <View style={styles.dewBannerOuter}>
            <Pressable
              onPress={onPress}
              disabled={claiming}
              accessibilityRole="button"
              accessibilityLabel={ariaLabel}
              style={({ pressed }) => [
                styles.dewBannerCard,
                claiming && styles.boxBusy,
                pressed && { transform: [{ scale: 0.99 }] },
              ]}
            >
              <DewGradientFill colors={['#FFFBEB', '#FEF3C7']} direction="horizontal" borderRadius={16} />

              {/* Nhãn chỉ dẫn nổi góc trên trái kèm đuôi mũi tên chỉ vào rương */}
              <Animated.View
                pointerEvents="none"
                style={[styles.dewBannerNudgePill, { transform: [{ translateY: pillBounce }] }]}
              >
                <Text style={styles.dewBannerNudgeText}>Chạm để mở rương!</Text>
                <View style={styles.dewBannerNudgeArrow} />
              </Animated.View>

              {/* Bên trái: Rương kho báu 3D nổi bật giống mẫu */}
              <Animated.View style={[styles.dewBannerChestWrap, { transform: [{ translateX: chestShakeX }] }]}>
                <ClosedTreasureChest3DSvg size={52} />
                {claiming ? (
                  <View style={styles.dewBannerChestBusy}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  </View>
                ) : null}
              </Animated.View>

              {/* Ở giữa: Tiến độ + Thưởng XP */}
              <View style={styles.dewBannerMid}>
                <Text numberOfLines={1} style={styles.dewBannerMeta}>
                  {`Hoàn thành ${progressRatioText} · Rương thưởng`}
                </Text>
                <Text numberOfLines={1} style={styles.dewBannerXp}>
                  {`+${rewardXp} XP`}
                </Text>
              </View>

              {/* Bên phải: Pill nút Bấm nhận quà */}
              <View style={styles.dewBannerCta}>
                <DewGradientFill colors={['#F59E0B', '#D97706']} direction="vertical" borderRadius={999} />
                <Text numberOfLines={1} style={styles.dewBannerCtaText}>
                  {claiming ? 'Đang mở...' : 'Bấm nhận quà'}
                </Text>
                {!claiming ? <CtaArrowBadge size="sm" tone="amber" style={{ zIndex: 2 }} /> : null}
              </View>
            </Pressable>
            {error ? <Text style={[styles.error, { textAlign: 'center' }]}>{error}</Text> : null}
          </View>
        ) : claimed ? (
          <View style={styles.dewClaimedBadge} accessibilityLabel={ariaLabel}>
            <Check size={14} color="#16A34A" strokeWidth={2.6} />
            <Text style={styles.dewClaimedBadgeText}>{`Đã nhận +${rewardXp} XP (${progressRatioText})`}</Text>
          </View>
        ) : (
          <View style={styles.dewLockedBadge} accessibilityLabel={ariaLabel}>
            <Lock size={13} color="#94A3B8" />
            <Text style={styles.dewLockedBadgeText}>{`Rương thưởng (${progressRatioText}) · +${rewardXp} XP`}</Text>
          </View>
        )}

        {/* Modal Mở rương thành công (1 khung duy nhất, 100% tiếng Việt, kèm DewAnimatedMascot) */}
        <Modal
          visible={showCelebration}
          transparent
          animationType="none"
          onRequestClose={handleCloseCelebration}
        >
          <View style={styles.dewModalRoot}>
            <View style={styles.dewModalBackdrop} />
            <Pressable style={StyleSheet.absoluteFill} onPress={handleCloseCelebration} />

            <ChestCelebrationConfetti count={28} />

            <Animated.View
              style={[
                styles.dewModalCard,
                {
                  opacity: opacityAnim,
                  transform: [{ scale: scaleAnim }],
                },
              ]}
            >
              <Pressable
                onPress={handleCloseCelebration}
                style={styles.closeBtn}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <X size={16} color="#64748B" strokeWidth={2.2} />
              </Pressable>

              {/* Pill HOÀN THÀNH CHẶNG (không icon sao ✨) */}
              <View style={styles.dewModalTag}>
                <Text style={styles.dewModalTagText}>HOÀN THÀNH CHẶNG</Text>
              </View>

              {/* Minh họa trung tâm: Rương báu mở đầy xu XP lấp lánh + Mascot Hạt Nước ăn mừng */}
              <View style={styles.dewModalHero}>
                <Animated.View style={{ transform: [{ translateY: chestBounce }] }}>
                  <OpenTreasureChestSvg size={92} />
                </Animated.View>
                <DewAnimatedMascot mood="passed" size={76} style={{ marginLeft: -16 }} />
              </View>

              <Text style={styles.dewModalTitle}>Mở rương thành công!</Text>
              <Text style={styles.dewModalSub}>{`Bạn đã chinh phục trọn vẹn ${stageTitle}!`}</Text>

              {/* Hộp thưởng XP */}
              <View style={styles.dewModalXpBox}>
                <GoldenLightningSvg size={28} />
                <Text style={styles.dewModalXpNum}>{`+${liveCounter} XP`}</Text>
              </View>

              <Text style={styles.dewModalXpNote}>
                {`${claimedXp} XP đã được cộng vào ví của bạn`}
              </Text>

              {/* Hàng nút đáy: Chia sẻ (trái) + Tuyệt vời, tiếp tục (phải, 1 dòng) */}
              <View style={styles.dewModalActions}>
                <Pressable
                  onPress={() => {
                    play?.('tap');
                    setShareOpen(true);
                  }}
                  style={({ pressed }) => [styles.dewModalShareBtn, pressed && { opacity: 0.85 }]}
                  accessibilityRole="button"
                  accessibilityLabel="Chia sẻ"
                >
                  <Share2 size={15} color="#334155" strokeWidth={2.2} />
                  <Text numberOfLines={1} style={styles.dewModalShareText}>Chia sẻ</Text>
                </Pressable>
                <View style={styles.dewModalPrimaryWrap}>
                  <DewButton
                    variant="primary"
                    size="md"
                    fullWidth
                    label="Tuyệt vời, tiếp tục"
                    rightIcon={<CtaArrowBadge size="md" />}
                    onPress={handleCloseCelebration}
                    textStyle={styles.dewModalPrimaryText}
                  />
                </View>
              </View>
            </Animated.View>

            <ShareAchievementModal
              visible={shareOpen}
              onClose={() => setShareOpen(false)}
              data={buildChestShareData({ unitTitle: unit.title || '', rewardXp: claimedXp }) as ShareAchievementData}
              inlineOverlay
            />
          </View>
        </Modal>
      </>
    );
  }

  // ── Giữ nguyên giao diện Tài khoản Trung tâm (KHÔNG ảnh hưởng Trung tâm) ──
  return (
    <>
      {variant === 'chip' ? (
        claimable ? (
          <Pressable
            onPress={onPress}
            disabled={claiming}
            style={chipWrapStyle}
            accessibilityRole="button"
            accessibilityLabel={ariaLabel}
          >
            {chipIcon}
            {chipProgress}
          </Pressable>
        ) : (
          <View accessibilityLabel={ariaLabel}>{chipNode}</View>
        )
      ) : (
        <View style={styles.wrap}>
          {claimable ? (
            <Pressable
              onPress={onPress}
              disabled={claiming}
              style={[styles.box, styles.boxDone, claiming && styles.boxBusy]}
              accessibilityRole="button"
              accessibilityLabel={ariaLabel}
            >
              {content}
            </Pressable>
          ) : (
            <View style={[styles.box, claimedStyle ? styles.boxClaimed : doneStyle ? styles.boxDone : styles.boxPending]}>
              {content}
            </View>
          )}
        </View>
      )}

      {/* Modal hiệu ứng bay ra nhận 50XP + lớp phủ trắng mờ chuyên nghiệp */}
      <Modal
        visible={showCelebration}
        transparent
        animationType="none"
        onRequestClose={handleCloseCelebration}
      >
        <View style={styles.modalRoot}>
          {Platform.OS === 'ios' ? (
            <BlurView intensity={70} tint="light" style={StyleSheet.absoluteFill}>
              <View style={styles.backdropTint} />
            </BlurView>
          ) : Platform.OS === 'android' ? (
            <View style={[StyleSheet.absoluteFill, styles.backdropTint, { backgroundColor: 'rgba(15, 23, 42, 0.55)' }]} />
          ) : (
            <View style={styles.backdropWeb} />
          )}

          <Pressable style={StyleSheet.absoluteFill} onPress={handleCloseCelebration} />

          {/* Hạt pháo hoa confetti bay bung ra từ rương */}
          <ChestCelebrationConfetti count={28} />

          <Animated.View
            style={[
              styles.celebrationCard,
              {
                opacity: opacityAnim,
                transform: [{ scale: scaleAnim }],
              },
            ]}
          >
            <Pressable
              onPress={handleCloseCelebration}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <X size={18} color="#64748B" strokeWidth={2} />
            </Pressable>

            {/* Tag chúc mừng */}
            <View style={styles.badgeCelebration}>
              <Sparkles size={13} color="#D97706" />
              <Text style={styles.badgeCelebrationText}>PHẦN THƯỞNG HOÀN THÀNH CHẶNG</Text>
            </View>

            {/* Rương nhảy nhót bay ra với hào quang vàng */}
            <Animated.View style={[styles.chestContainer, { transform: [{ translateY: chestBounce }] }]}>
              <View style={styles.chestGlowHalo} />
              <View style={styles.chestBigIcon}>
                <Gift size={42} color="#FFFFFF" strokeWidth={2} />
                <View style={styles.sparkleFloating}>
                  <Sparkles size={20} color="#FDE047" />
                </View>
              </View>
            </Animated.View>

            {/* Tiêu đề */}
            <Text style={styles.celebrationTitle}>Mở Rương Thành Công!</Text>
            <Text style={styles.celebrationSub}>
              Chúc mừng bạn đã chinh phục toàn bộ chặng học và nhận trọn vẹn phần thưởng!
            </Text>

            {/* Khung số XP nhảy số siêu nhanh và mượt từ 1 đến 50 */}
            <View style={styles.xpCounterBox}>
              <View style={styles.xpIconWrap}>
                <Zap size={24} color="#D97706" fill="#FBBF24" />
              </View>
              <Text style={styles.xpCounterNumber}>+{liveCounter} XP</Text>
            </View>

            <Text style={styles.xpNote}>
              {liveCounter >= claimedXp ? '50 XP đã được cộng vào ví của bạn!' : 'Đang đồng bộ phần thưởng...'}
            </Text>

            {/* Nút hành động 3D xanh + SHARE */}
            <View style={styles.celebrationActions}>
              <ShareTriggerButton
                onPress={() => {
                  play?.('tap');
                  setShareOpen(true);
                }}
                label="SHARE"
                style={styles.chestShareBtn}
              />
              <Pressable
                onPress={handleCloseCelebration}
                style={styles.actionBtnFlex}
                accessibilityRole="button"
                accessibilityLabel="Tuyệt vời, nhận ngay"
              >
                <Check size={20} color="#FFFFFF" strokeWidth={2} />
                <Text style={styles.actionBtnText}>Tuyệt vời · Nhận ngay</Text>
              </Pressable>
            </View>
          </Animated.View>
          <ShareAchievementModal
            visible={shareOpen}
            onClose={() => setShareOpen(false)}
            data={buildChestShareData({ unitTitle: unit.title || '', rewardXp: claimedXp }) as ShareAchievementData}
            inlineOverlay
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chipWrap: {
    alignItems: 'center',
    gap: 2,
  },
  chipWrapReady: {
    ...(Platform.OS === 'web' ? {
      boxShadow: '0 0 12px rgba(251,191,36,0.45)',
    } : {
      shadowColor: '#F59E0B',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.45,
      shadowRadius: 8,
      elevation: 4,
    }),
  },
  chipIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.20)',
  },
  chipCount: {
    fontSize: 9,
    fontWeight: '900',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  chipCountPending: { backgroundColor: '#F8FAFC', color: '#64748B' },
  chipCountDone: { backgroundColor: '#FEF3C7', color: '#92400E' },
  chipCountClaimed: { backgroundColor: '#DCFCE7', color: '#166534' },
  wrap: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 22,
    alignItems: 'center',
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
  },
  box: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  boxPending: { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' },
  boxDone: { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
  boxClaimed: { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  boxBusy: { opacity: 0.85 },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPending: { backgroundColor: '#E2E8F0' },
  iconDone: { backgroundColor: '#F59E0B' },
  iconClaimed: { backgroundColor: '#22C55E' },
  title: { fontSize: 14, fontWeight: '800', color: '#475569' },
  titleDone: { color: '#92400E' },
  titleClaimed: { color: '#166534' },
  sub: { fontSize: 12, color: '#94A3B8', marginTop: 2 },
  error: { fontSize: 11, color: '#DC2626', marginTop: 4, fontWeight: '600' },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeClaimed: { backgroundColor: '#DCFCE7' },

  /* Modal celebration & lớp phủ trắng */
  modalRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  backdropTint: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
  },
  backdropWeb: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    ...(Platform.OS === 'web' ? {
      backdropFilter: 'blur(16px)',
      WebkitBackdropFilter: 'blur(16px)',
    } : {}),
  },
  confettiHost: {
    position: 'absolute',
    left: '50%',
    top: '46%',
    width: 0,
    height: 0,
    zIndex: 10,
  },
  confettiPiece: {
    position: 'absolute',
  },
  celebrationCard: {
    width: '100%',
    maxWidth: 350,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(251, 191, 36, 0.45)',
    zIndex: 20,
    ...(Platform.OS === 'web' ? {
      boxShadow: '0 25px 50px -12px rgba(245, 158, 11, 0.25), 0 0 0 1px rgba(251, 191, 36, 0.2)',
    } : {
      shadowColor: '#D97706',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.25,
      shadowRadius: 24,
      elevation: 12,
    }),
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  badgeCelebration: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 16,
  },
  badgeCelebrationText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.5,
  },
  chestContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  chestGlowHalo: {
    position: 'absolute',
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(251, 191, 36, 0.25)',
  },
  chestBigIcon: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FEF08A',
    ...(Platform.OS === 'web' ? {
      backgroundImage: 'linear-gradient(135deg, #FBBF24 0%, #D97706 100%)',
      boxShadow: '0 12px 28px rgba(245, 158, 11, 0.45)',
    } : {
      shadowColor: '#D97706',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.4,
      shadowRadius: 12,
      elevation: 8,
    }),
  },
  sparkleFloating: {
    position: 'absolute',
    top: -6,
    right: -8,
  },
  celebrationTitle: {
    fontSize: 21,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 6,
  },
  celebrationSub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#64748B',
    textAlign: 'center',
    paddingHorizontal: 10,
    marginBottom: 18,
  },
  xpCounterBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 10,
    backgroundColor: '#FFFBEB',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#FDE68A',
    marginBottom: 6,
    minWidth: 170,
  },
  xpIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  xpCounterNumber: {
    fontSize: 34,
    fontWeight: '900',
    color: '#D97706',
    letterSpacing: -0.5,
  },
  xpNote: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#16A34A',
    textAlign: 'center',
    marginBottom: 20,
  },
  celebrationActions: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 8,
  },
  chestShareBtn: {
    borderRadius: 18,
    paddingHorizontal: 14,
  },
  actionBtnFlex: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 9999,
    backgroundColor: '#16A34A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
    ...(Platform.OS === 'web' ? {
      boxShadow: '0 8px 18px rgba(22, 163, 74, 0.28)',
    } : {
      shadowColor: '#16A34A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.28,
      shadowRadius: 8,
      elevation: 6,
    }),
  },
  actionBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 9999,
    backgroundColor: '#16A34A',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
    ...(Platform.OS === 'web' ? {
      boxShadow: '0 8px 18px rgba(22, 163, 74, 0.28)',
    } : {
      shadowColor: '#16A34A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.28,
      shadowRadius: 8,
      elevation: 6,
    }),
  },
  actionBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  // ── Styles riêng cho tài khoản DewSkill ──
  dewBannerOuter: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    marginTop: 14,
  },
  dewBannerCard: {
    position: 'relative',
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(251, 191, 36, 0.9)',
    padding: 12,
    backgroundColor: '#FFFBEB',
    overflow: 'visible',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 6px 20px rgba(245, 158, 11, 0.22)' }
      : {
        shadowColor: '#F59E0B',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.22,
        shadowRadius: 12,
        elevation: 5,
      }),
  },
  dewBannerNudgePill: {
    position: 'absolute',
    top: -15,
    left: 12,
    zIndex: 5,
    backgroundColor: '#16A34A',
    paddingHorizontal: 10,
    paddingVertical: 3.5,
    borderRadius: 8,
  },
  dewBannerNudgeArrow: {
    position: 'absolute',
    bottom: -4,
    left: 20,
    width: 8,
    height: 8,
    backgroundColor: '#16A34A',
    transform: [{ rotate: '45deg' }],
  },
  dewBannerNudgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  dewBannerChestWrap: {
    position: 'relative',
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    zIndex: 3,
  },
  dewBannerChestBusy: {
    ...StyleSheet.absoluteFill,
    borderRadius: 12,
    backgroundColor: 'rgba(120, 53, 15, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewBannerMid: {
    flex: 1,
    minWidth: 0,
    zIndex: 2,
  },
  dewBannerMeta: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#78350F',
  },
  dewBannerXp: {
    marginTop: 1,
    fontSize: 16,
    fontWeight: '900',
    color: '#B45309',
  },
  dewBannerCta: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#D97706',
    flexShrink: 0,
  },
  dewBannerCtaText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
    zIndex: 2,
  },
  dewClaimedBadge: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  dewClaimedBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  dewLockedBadge: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  dewLockedBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  dewModalRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  dewModalBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
  },
  dewModalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(253, 230, 138, 0.9)',
    zIndex: 20,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 24px 48px -12px rgba(15, 23, 42, 0.28)' }
      : {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 14 },
        shadowOpacity: 0.24,
        shadowRadius: 26,
        elevation: 14,
      }),
  },
  dewModalTag: {
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
  },
  dewModalTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.5,
  },
  dewModalHero: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  dewModalTitle: {
    marginTop: 12,
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  dewModalSub: {
    marginTop: 4,
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
  },
  dewModalXpBox: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 16,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  dewModalXpNum: {
    fontSize: 30,
    fontWeight: '900',
    color: '#D97706',
    letterSpacing: -0.4,
  },
  dewModalXpNote: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
    textAlign: 'center',
  },
  dewModalActions: {
    marginTop: 20,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dewModalShareBtn: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    flexShrink: 0,
  },
  dewModalShareText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  dewModalPrimaryWrap: {
    flex: 1,
    minWidth: 0,
  },
  dewModalPrimaryText: {
    fontSize: 13.5,
    fontWeight: '800',
  },
});
