import React, { useEffect, useId, useRef } from 'react';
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
import Svg, { Circle, Defs, Ellipse, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Flame, Sparkles, X, Zap } from 'lucide-react-native';
import { GiaSuTinHoc24hMascotAvatar } from './GiaSuTinHoc24hMascotAvatar';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';
import { DewWaterOrb } from '../giasutinhoc24h/DewWaterOrb';
import { buildPracticeShareData } from '../../../../shared/dailyPractice/shareAchievement.mjs';
import { getVnTodayKey, markStreakCelebrationShownToday } from '../../utils/dewCelebrationQueue';
import type { ShareAchievementData } from '../ShareAchievementModal';
import type { DpSummary } from '../../services/dailyPracticeApi';
import type { GameSound } from './useGameSounds';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

function GoldenShieldTrophySvg() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rimGradId = `dewShieldRim_${uid}`;
  const bodyGradId = `dewShieldBody_${uid}`;
  const cupGradId = `dewShieldCup_${uid}`;

  return (
    <Svg width={104} height={110} viewBox="0 0 112 118" fill="none">
      <Defs>
        <LinearGradient id={rimGradId} x1="20" y1="8" x2="92" y2="108" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FEF9C3" />
          <Stop offset="50%" stopColor="#FACC15" />
          <Stop offset="100%" stopColor="#D97706" />
        </LinearGradient>
        <LinearGradient id={bodyGradId} x1="24" y1="16" x2="88" y2="100" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FFFBEB" />
          <Stop offset="45%" stopColor="#FDE68A" />
          <Stop offset="100%" stopColor="#F59E0B" />
        </LinearGradient>
        <LinearGradient id={cupGradId} x1="40" y1="32" x2="72" y2="82" gradientUnits="userSpaceOnUse">
          <Stop offset="0%" stopColor="#FEF08A" />
          <Stop offset="45%" stopColor="#F59E0B" />
          <Stop offset="100%" stopColor="#B45309" />
        </LinearGradient>
      </Defs>

      <Path d="M16 26L18.5 31.5L24 34L18.5 36.5L16 42L13.5 36.5L8 34L13.5 31.5L16 26Z" fill="#C4B5FD" />
      <Path d="M95 22L97.5 27.5L103 30L97.5 32.5L95 38L92.5 32.5L87 30L92.5 27.5L95 22Z" fill="#FDE047" />
      <Circle cx="96" cy="76" r="3" fill="#FBBF24" />
      <Circle cx="17" cy="72" r="2.5" fill="#4ADE80" />

      <Path
        d="M56 10L92 23V54C92 78.5 76.2 98.5 56 108C35.8 98.5 20 78.5 20 54V23L56 10Z"
        fill={`url(#${rimGradId})`}
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <Path
        d="M56 17L85 27.5V54C85 74.8 72 91.8 56 100.2C40 91.8 27 74.8 27 54V27.5L56 17Z"
        fill={`url(#${bodyGradId})`}
      />
      <Path
        d="M42 36H70V49C70 57.8 63.7 64.5 56 64.5C48.3 64.5 42 57.8 42 49V36Z"
        fill={`url(#${cupGradId})`}
        stroke="#FEF9C3"
        strokeWidth="1.5"
      />
      <Path d="M42 40H35.5C35.5 48 38.5 53 42.5 54" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />
      <Path d="M70 40H76.5C76.5 48 73.5 53 69.5 54" stroke="#D97706" strokeWidth="3.2" strokeLinecap="round" />
      <Rect x="52.5" y="64" width="7" height="10" rx="2" fill="#B45309" />
      <Rect x="45" y="73" width="22" height="6.5" rx="3" fill={`url(#${rimGradId})`} stroke="#FFFBEB" strokeWidth="1" />
      <Ellipse cx="43" cy="29" rx="7" ry="3" transform="rotate(-18 43 29)" fill="#FFFFFF" fillOpacity="0.6" />
    </Svg>
  );
}

/**
 * Popup "Mở khóa Chặng & Huy hiệu!" khi vượt Giọt 5 thành công (GiaSuTinHoc24h).
 */
export function StageUnlockBadgeModal({
  currentStageTitle = 'Chủ đề 1',
  nextStageTitle = 'Chủ đề 2',
  badgeTitle = 'Chiến binh GiaSuTinHoc24h',
  xpReward = 0,
  topicCompleted = false,
  showInlineStreak = false,
  streakDays = 1,
  todayKey = '',
  summary = null,
  play,
  onEnterNextStage,
  onShare,
  onClose,
}: {
  currentStageTitle?: string;
  nextStageTitle?: string;
  badgeTitle?: string;
  xpReward?: number;
  topicCompleted?: boolean;
  showInlineStreak?: boolean;
  streakDays?: number;
  todayKey?: string;
  summary?: DpSummary | null;
  play?: (s: GameSound) => void;
  onEnterNextStage: () => void;
  onShare?: (data: ShareAchievementData) => void;
  onClose?: () => void;
}) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.min(Math.max(width - 28, 290), 430);
  const resolvedToday = todayKey || getVnTodayKey();
  const pop = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (showInlineStreak) {
      void markStreakCelebrationShownToday(resolvedToday);
    }
    play?.('win');
    Animated.timing(pop, {
      toValue: 1,
      duration: 340,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [play, pop, resolvedToday, showInlineStreak]);

  const headerTitle = topicCompleted && !nextStageTitle
    ? 'Hoàn thành Khóa học & Huy hiệu!'
    : `Mở khóa ${nextStageTitle} & Huy hiệu!`;

  const unlockPillText = xpReward > 0
    ? (nextStageTitle ? `+${xpReward} XP · Mở khóa ${nextStageTitle}` : `+${xpReward} XP · Hoàn thành xuất sắc`)
    : (nextStageTitle ? `Mở khóa ${nextStageTitle}` : 'Hoàn thành xuất sắc');

  const primaryCtaLabel = nextStageTitle ? `Vào ${nextStageTitle}` : 'Tiếp tục hành trình';

  return (
    <Animated.View
      style={[
        styles.card,
        {
          width: cardWidth,
          opacity: pop,
          transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
        },
      ]}
    >
      {/* Thanh nhấn 4px trên cùng */}
      <View pointerEvents="none" style={styles.topBar}>
        <DewGradientFill colors={['#22C55E', '#F59E0B']} direction="horizontal" />
      </View>

      <DewWaterOrb size={30} opacity={0.75} style={styles.orbLeft} />
      <DewWaterOrb size={24} opacity={0.65} style={styles.orbRight} />

      {onClose ? (
        <Pressable
          onPress={() => {
            play?.('tap');
            onClose();
          }}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel="Đóng"
        >
          <X size={16} color="#64748B" />
        </Pressable>
      ) : null}

      <Text style={styles.headerTitle}>{headerTitle}</Text>

      <View style={styles.trophyRow}>
        <View style={styles.shieldWrap}>
          <GoldenShieldTrophySvg />
        </View>
        <View style={styles.mascotWrap}>
          <Sparkles size={14} color="#F59E0B" fill="#FDE68A" style={styles.mascotSparkle} />
          <GiaSuTinHoc24hMascotAvatar size={84} />
        </View>
      </View>

      <Text style={styles.badgeName}>{badgeTitle}</Text>
      <Text style={styles.stageTitle}>{`Vượt ${currentStageTitle} thành công!`}</Text>

      <View style={styles.unlockPill}>
        <DewGradientFill colors={['#16A34A', '#22C55E', '#D97706']} direction="horizontal" borderRadius={999} />
        <Zap size={14} color="#FEF3C7" fill="#FDE68A" style={{ zIndex: 1 }} />
        <Text style={styles.unlockPillText}>{unlockPillText}</Text>
      </View>

      {showInlineStreak ? (
        <View style={styles.inlineStreakPill}>
          <Flame size={14} color="#EA580C" fill="#FB923C" />
          <Text style={styles.inlineStreakText}>
            {`Giữ vững chuỗi ${Math.max(1, Number(streakDays) || 1)} ngày liên tiếp!`}
          </Text>
        </View>
      ) : null}

      <View style={styles.actionsRow}>
        <View style={styles.actionHalf}>
          <DewButton
            variant="primary"
            size="md"
            fullWidth
            label={primaryCtaLabel}
            onPress={() => {
              play?.('tap');
              onEnterNextStage();
            }}
          />
        </View>
        {onShare && summary ? (
          <View style={styles.actionHalf}>
            <DewButton
              variant="white"
              size="md"
              fullWidth
              label="Chia sẻ thành tích"
              onPress={() => {
                play?.('tap');
                const data = buildPracticeShareData(summary) as ShareAchievementData;
                onShare(data);
              }}
            />
          </View>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    position: 'relative',
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 16,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 18 },
    shadowOpacity: 0.22,
    shadowRadius: 30,
    elevation: 10,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    zIndex: 10,
  },
  orbLeft: {
    position: 'absolute',
    top: 48,
    left: -10,
  },
  orbRight: {
    position: 'absolute',
    bottom: 72,
    right: -10,
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    paddingHorizontal: 16,
    marginTop: 2,
  },
  trophyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 14,
  },
  shieldWrap: {
    zIndex: 2,
  },
  mascotWrap: {
    position: 'relative',
    marginLeft: -8,
  },
  mascotSparkle: {
    position: 'absolute',
    top: 2,
    left: -2,
    zIndex: 3,
  },
  badgeName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#475569',
    textAlign: 'center',
  },
  stageTitle: {
    marginTop: 4,
    fontSize: 18.5,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
  },
  unlockPill: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
    overflow: 'hidden',
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  unlockPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    zIndex: 1,
  },
  inlineStreakPill: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FED7AA',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  inlineStreakText: {
    color: '#C2410C',
    fontSize: 11.5,
    fontWeight: '800',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    marginTop: 18,
  },
  actionHalf: {
    flex: 1,
    minWidth: 0,
  },
});
