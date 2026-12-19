import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  Award,
  CalendarCheck,
  Flame,
  Layers,
  Play,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react-native';
import { pathTopicPrimaryCtaLabel } from '../../../../shared/dailyPractice/lastPathTopic.mjs';
import { buildHeroStreakTagline } from '../../../../shared/dailyPractice/heroTagline.mjs';
import { deriveSidebarAiPlan } from '../../data/aiPackagesData';
import { useAiQuota } from '../../hooks/useAiQuota';
import { openAiPackagesModal } from '../../services/aiSupportApi';
import { openXpShopModal, type DpStats, type DpTopicPath } from '../../services/dailyPracticeApi';
import {
  getMobileSoundEnabled,
  setMobileSoundEnabled,
  subscribeToMobileSoundPreference,
} from '../../services/soundPreferences';
import { dewGradients, dewShadows } from '../../theme/dewskillTokens';
import { DewButton } from '../dewskill/DewButton';
import { DewGradientFill } from '../dewskill/DewGradientFill';
import { DewWaterOrb } from '../dewskill/DewWaterOrb';
import { DuoButton } from '../duo/DuoButton';
import { DewSkillMascotAvatar } from './DewSkillMascotAvatar';
import { Mascot, type MascotMood } from './Mascot';
import type { GameSound } from './useGameSounds';
import { useSeasonalBannerTheme } from '../../utils/seasonalBannerTheme';

const STREAK_MILESTONES = [
  { days: 3, title: 'Mốc 3 ngày liên tiếp!', badge: 'Khởi đầu bứt phá' },
  { days: 7, title: 'Chuỗi 7 ngày rực lửa!', badge: 'Chiến binh tuần lễ' },
  { days: 30, title: 'Kỷ lục 30 ngày kiên trì!', badge: 'Huyền thoại GiaSuTinHoc24h' },
];

function getStreakMilestone(streakDays: number) {
  const days = Number(streakDays) || 0;
  if (days <= 0) return null;
  for (let i = STREAK_MILESTONES.length - 1; i >= 0; i -= 1) {
    if (days >= STREAK_MILESTONES[i].days) return STREAK_MILESTONES[i];
  }
  return null;
}

export type DailyPracticeHeroProps = {
  stats: DpStats | null;
  displayName?: string;
  mode: 'path' | 'free' | 'goal';
  onPrimaryAction: () => void;
  primaryDisabled?: boolean;
  primaryLabel: string;
  starting?: boolean;
  pathTopic?: DpTopicPath | null;
  pathContinue?: boolean;
  freeSummary?: { activeSubjectName?: string; completedUnits?: number; totalUnits?: number } | null;
  onBuyXp?: () => void;
  onOpenCertificate?: () => void;
  play?: (s: GameSound) => void;
};

/**
 * Banner chào mừng DewSkill - đồng bộ giao diện Giọt Nước 3D & đủ 4 ô thống kê từ Web DailyPracticeHero.jsx.
 */
export function DailyPracticeHero({
  stats,
  mode,
  onPrimaryAction,
  primaryDisabled = false,
  primaryLabel,
  starting = false,
  pathTopic = null,
  freeSummary = null,
  onBuyXp,
  onOpenCertificate,
  play,
}: DailyPracticeHeroProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const isFourCol = width >= 540;
  const [soundEnabled, setSoundEnabled] = useState(true);
  const isPathMode = mode === 'path';

  const { aiQuotaPercent, aiPlan, isPaidUnlimited } = useAiQuota({ autoFetch: true });
  const aiPlanInfo = useMemo(
    () => deriveSidebarAiPlan({ aiQuotaPercent, aiPlan, isPaidUnlimited }),
    [aiQuotaPercent, aiPlan, isPaidUnlimited],
  );

  const floatAnim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!isPathMode) return undefined;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -5,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 1900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim, isPathMode]);

  useEffect(() => {
    let active = true;
    getMobileSoundEnabled()
      .then((enabled) => { if (active) setSoundEnabled(enabled); })
      .catch(() => { });
    const unsub = subscribeToMobileSoundPreference((enabled) => setSoundEnabled(enabled));
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const toggleSound = useCallback(() => {
    const next = !soundEnabled;
    void setMobileSoundEnabled(next)
      .then(() => {
        setSoundEnabled(next);
        if (next) play?.('tap');
      })
      .catch(() => { });
  }, [play, soundEnabled]);

  const streak = stats?.streak || 0;
  const playedToday = Boolean(stats?.playedToday);
  const mood: MascotMood = playedToday
    ? 'energy'
    : stats?.streakState === 'lost'
      ? 'sad'
      : stats?.streakState === 'at_risk' && streak > 0
        ? 'determined'
        : 'studying';

  const pathMode = Boolean(mode === 'path' && pathTopic?.topic?.name);

  const chapterCompleted = freeSummary
    ? (freeSummary.completedUnits || 0)
    : (pathTopic?.completedUnits || 0);
  const chapterTotal = freeSummary
    ? (freeSummary.totalUnits || 0)
    : (pathTopic?.totalUnits || 0);
  const chapterDone = chapterTotal > 0 && chapterCompleted >= chapterTotal;
  const activeUnit = (pathTopic?.units || []).find((u) => u.state === 'active') || null;
  const activeSteps = Array.isArray(activeUnit?.steps) ? activeUnit.steps : [];
  const activeFraction = !freeSummary && activeSteps.length
    ? activeSteps.filter((s) => s.state === 'completed').length / activeSteps.length
    : 0;
  const coursePct = chapterTotal > 0
    ? Math.min(100, Math.round(((chapterCompleted + activeFraction) / chapterTotal) * 100))
    : 0;
  const courseBar = Math.max(coursePct, chapterCompleted > 0 ? 5 : 0);

  const tagline = buildHeroStreakTagline(stats, { mode: pathMode ? 'path' : mode });
  const ctaLabel = pathMode && !chapterDone
    ? pathTopicPrimaryCtaLabel(pathTopic)
    : primaryLabel;

  const streakMilestone = useMemo(() => getStreakMilestone(streak), [streak]);
  const studyXp = Math.max(0, Number(stats?.studyXpTotal ?? stats?.xpTotal ?? 0) || 0);
  const todayStudyXp = Math.max(0, Number(stats?.todayXp) || 0);

  const aiTone = aiPlanInfo.isSubscribed
    ? { grad: ['#FFFBEB', '#FEF3C7'] as const, iconColor: '#D97706', labelColor: '#92400E', valueColor: '#B45309' }
    : aiPlanInfo.quotaPercent <= 0
      ? { grad: ['#FFF1F2', '#FFE4E6'] as const, iconColor: '#E11D48', labelColor: '#9F1239', valueColor: '#E11D48' }
      : aiPlanInfo.quotaPercent <= 20
        ? { grad: ['#FFF7ED', '#FFEDD5'] as const, iconColor: '#EA580C', labelColor: '#9A3412', valueColor: '#EA580C' }
        : { grad: ['#F0FDF4', '#DCFCE7'] as const, iconColor: '#16A34A', labelColor: '#166534', valueColor: '#15803D' };

  const handleOpenAiPackages = () => {
    play?.('tap');
    if (typeof onBuyXp === 'function') onBuyXp();
    else openAiPackagesModal(null);
  };

  const seasonalTheme = useSeasonalBannerTheme({ isDewSkill: isPathMode, role: 'student' });

  if (isPathMode && !isWide) {
    return (
      <View style={[styles.compactCard, dewShadows.card]}>
        <DewGradientFill colors={seasonalTheme.pastelGradientColors} direction="diagonal" borderRadius={22} />
        <DewWaterOrb size={48} opacity={0.45} style={styles.orbTopLeft} />
        <DewWaterOrb size={64} opacity={0.35} style={styles.orbBottomRight} />

        {/* Row 1: Mascot + Subject/Tagline + Utility Icons */}
        <View style={styles.compactTopRow}>
          <View style={styles.compactMascotBox}>
            {seasonalTheme.mascotSource ? (
              <Image
                source={seasonalTheme.mascotSource}
                style={{ width: 44, height: 44 }}
                resizeMode="contain"
              />
            ) : (
              <DewSkillMascotAvatar size={46} framed />
            )}
          </View>
          <View style={styles.compactCopyCol}>
            {seasonalTheme.isHoliday && seasonalTheme.holidayPillText ? (
              <View style={[styles.seasonalBadgePill, { backgroundColor: seasonalTheme.practiceBadgeBg || '#ECFDF5', borderColor: seasonalTheme.practiceBadgeBorder || '#A7F3D0' }]}>
                <Text style={[styles.seasonalBadgeText, { color: seasonalTheme.practiceBadgeText || '#15803D' }]} numberOfLines={1}>
                  {seasonalTheme.holidayPillEmoji ? `${seasonalTheme.holidayPillEmoji} ` : ''}
                  {seasonalTheme.holidayPillText}
                </Text>
              </View>
            ) : null}
            <Text style={styles.compactTitle} numberOfLines={1}>
              {pathMode ? pathTopic?.topic?.name : tagline}
            </Text>
            {pathMode ? (
              <Text style={styles.compactSub} numberOfLines={1}>{tagline}</Text>
            ) : null}
            {streakMilestone ? (
              <View style={styles.compactMilestonePill}>
                <Flame size={11} color="#EA580C" fill="#FB923C" />
                <Text style={styles.compactMilestoneText} numberOfLines={1}>{streakMilestone.title}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.compactUtilBtns}>
            {onOpenCertificate ? (
              <Pressable
                onPress={() => { play?.('tap'); onOpenCertificate(); }}
                style={styles.compactIconBtn}
                accessibilityRole="button"
                accessibilityLabel="Xem chứng nhận QR"
              >
                <Award size={15} color="#16A34A" />
              </Pressable>
            ) : null}
            <Pressable
              onPress={toggleSound}
              style={styles.compactIconBtn}
              accessibilityRole="button"
              accessibilityLabel={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              {soundEnabled ? <Volume2 size={15} color="#15803D" /> : <VolumeX size={15} color="#64748B" />}
            </Pressable>
          </View>
        </View>

        {/* Row 2: Single-line 4-Stat Mini Strip */}
        <View style={styles.compactStatRow}>
          <Pressable
            onPress={handleOpenAiPackages}
            style={styles.compactStatPill}
            accessibilityRole="button"
            accessibilityLabel="Xem hoặc nâng cấp gói Hỗ trợ AI"
          >
            <DewGradientFill colors={aiTone.grad} direction="vertical" borderRadius={14} />
            <View style={styles.statLabelRow}>
              <Sparkles size={10} color={aiTone.iconColor} />
              <Text style={[styles.compactStatLabel, { color: aiTone.labelColor }]} numberOfLines={1}>Hỗ trợ AI</Text>
            </View>
            <Text style={[styles.compactStatVal, { color: aiTone.valueColor }]} numberOfLines={1}>
              {aiPlanInfo.isSubscribed ? 'Unlimited' : `${aiPlanInfo.quotaPercent}%`}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => {
              play?.('tap');
              openXpShopModal();
            }}
            style={styles.compactStatPill}
            accessibilityRole="button"
            accessibilityLabel="Mở Cửa hàng Đổi XP"
          >
            <DewGradientFill colors={['#F0F9FF', '#E0F2FE']} direction="vertical" borderRadius={14} />
            <View style={styles.statLabelRow}>
              <Star size={10} color="#F59E0B" fill="#FBBF24" />
              <Text style={styles.compactStatLabel} numberOfLines={1}>XP · Đổi quà</Text>
            </View>
            <Text style={[styles.compactStatVal, { color: '#0369A1' }]} numberOfLines={1}>
              {studyXp.toLocaleString('vi-VN')}
            </Text>
          </Pressable>

          <View style={styles.compactStatPill}>
            <DewGradientFill colors={['#FFFBEB', '#FFEDD5']} direction="vertical" borderRadius={14} />
            <View style={styles.statLabelRow}>
              <Flame size={10} color="#F97316" fill="#FB923C" />
              <Text style={styles.compactStatLabel} numberOfLines={1}>Chuỗi học</Text>
            </View>
            <Text style={[styles.compactStatVal, { color: '#EA580C' }]} numberOfLines={1}>
              {`${streak} ngày`}
            </Text>
          </View>

          <View style={styles.compactStatPill}>
            <DewGradientFill colors={['#FFFFFF', '#FFFFFF']} direction="vertical" borderRadius={14} />
            <View style={styles.statLabelRow}>
              <Layers size={10} color="#16A34A" />
              <Text style={styles.compactStatLabel} numberOfLines={1}>Chương</Text>
            </View>
            <Text style={[styles.compactStatVal, { color: '#15803D' }]} numberOfLines={1}>
              {(pathMode || chapterTotal > 0) ? `${chapterCompleted}/${chapterTotal || '-'}` : '-'}
            </Text>
          </View>
        </View>

        {/* Row 3: Slim Progress + Inline CTA */}
        <View style={styles.compactBottomRow}>
          <View style={styles.compactProgressCol}>
            <View style={styles.compactProgressMeta}>
              <Text style={styles.progressLabel}>{`Tiến độ ${coursePct}%`}</Text>
              {typeof stats?.todayXp === 'number' && todayStudyXp > 0 ? (
                <Text style={styles.compactTodayXp}>{`+${todayStudyXp} XP hôm nay`}</Text>
              ) : null}
            </View>
            <View style={styles.compactProgressRail}>
              <View style={[styles.progressFill, { width: `${courseBar}%` }]}>
                <DewGradientFill colors={dewGradients.primary} direction="horizontal" borderRadius={999} />
              </View>
            </View>
          </View>

          <DewButton
            variant="primary"
            size="sm"
            disabled={primaryDisabled}
            loading={starting}
            label={ctaLabel}
            icon={<Play size={13} color="#FFFFFF" fill="#FFFFFF" />}
            onPress={onPrimaryAction}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.heroCard, isPathMode && dewShadows.card]}>
      {isPathMode ? (
        <>
          <DewGradientFill colors={seasonalTheme.pastelGradientColors} direction="diagonal" borderRadius={24} />
          <DewWaterOrb size={62} opacity={0.55} style={styles.orbTopLeft} />
          <DewWaterOrb size={80} opacity={0.42} style={styles.orbBottomRight} />
        </>
      ) : null}

      <View style={[styles.topSection, isWide && styles.topSectionWide]}>
        <View style={styles.greetingRow}>
          <View style={styles.mascotBox}>
            {seasonalTheme.mascotSource ? (
              <Image
                source={seasonalTheme.mascotSource}
                style={{ width: isWide ? 74 : 66, height: isWide ? 74 : 66 }}
                resizeMode="contain"
              />
            ) : isPathMode ? (
              <DewSkillMascotAvatar size={isWide ? 80 : 72} framed />
            ) : (
              <Mascot mood={mood} size={isWide ? 80 : 72} />
            )}
          </View>
          <View style={styles.greetingCopy}>
            {seasonalTheme.isHoliday && seasonalTheme.holidayPillText ? (
              <View style={[styles.seasonalBadgePill, { backgroundColor: seasonalTheme.practiceBadgeBg || '#ECFDF5', borderColor: seasonalTheme.practiceBadgeBorder || '#A7F3D0' }]}>
                <Text style={[styles.seasonalBadgeText, { color: seasonalTheme.practiceBadgeText || '#15803D' }]} numberOfLines={1}>
                  {seasonalTheme.holidayPillEmoji ? `${seasonalTheme.holidayPillEmoji} ` : ''}
                  {seasonalTheme.holidayPillText}
                </Text>
              </View>
            ) : null}
            <Text style={styles.taglineText}>{tagline}</Text>
            {streakMilestone ? (
              <View style={styles.milestonePill}>
                <Flame size={13} color="#EA580C" fill="#FB923C" />
                <Text style={styles.milestoneTitle} numberOfLines={1}>{streakMilestone.title}</Text>
                <View style={styles.milestoneBadge}>
                  <Text style={styles.milestoneBadgeText}>{streakMilestone.badge}</Text>
                </View>
              </View>
            ) : null}
          </View>
        </View>

        {isPathMode ? (
          <View style={[styles.dewStatGrid, isWide && styles.dewStatGridWide]}>
            {/* 1. Hỗ trợ AI */}
            <Pressable
              onPress={handleOpenAiPackages}
              style={[styles.dewStatCapsule, !isFourCol && styles.dewStatHalf]}
              accessibilityRole="button"
              accessibilityLabel="Xem hoặc nâng cấp gói Hỗ trợ AI"
            >
              <DewGradientFill colors={aiTone.grad} direction="vertical" borderRadius={16} />
              <View style={styles.statLabelRow}>
                <Sparkles size={12} color={aiTone.iconColor} />
                <Text style={[styles.statLabel, { color: aiTone.labelColor }]}>Hỗ trợ AI</Text>
              </View>
              <Text style={[styles.statValue, { color: aiTone.valueColor }]} numberOfLines={1}>
                {aiPlanInfo.isSubscribed ? 'Unlimited' : `${aiPlanInfo.quotaPercent}%`}
              </Text>
            </Pressable>

            {/* 2. XP Học tập */}
            <Pressable
              onPress={() => {
                play?.('tap');
                openXpShopModal();
              }}
              style={[styles.dewStatCapsule, !isFourCol && styles.dewStatHalf]}
              accessibilityRole="button"
              accessibilityLabel="Mở Cửa hàng Đổi XP"
            >
              <DewGradientFill colors={['#F0F9FF', '#E0F2FE']} direction="vertical" borderRadius={16} />
              <View style={styles.statLabelRow}>
                <Star size={12} color="#F59E0B" fill="#FBBF24" />
                <Text style={styles.statLabel}>XP Học tập · Đổi</Text>
              </View>
              <Text style={styles.statValue} numberOfLines={1}>
                {studyXp.toLocaleString('vi-VN')}
                <Text style={[styles.statUnit, { color: '#0284C7' }]}> XP</Text>
              </Text>
            </Pressable>

            {/* 3. Chuỗi học */}
            <View style={[styles.dewStatCapsule, !isFourCol && styles.dewStatHalf]}>
              <DewGradientFill colors={['#FFFBEB', '#FFEDD5']} direction="vertical" borderRadius={16} />
              <View style={styles.statLabelRow}>
                <Flame size={12} color="#F97316" fill="#FB923C" />
                <Text style={styles.statLabel}>Chuỗi học</Text>
              </View>
              <View style={styles.statInlineVal}>
                <Flame size={14} color={streak > 0 ? '#F97316' : '#CBD5E1'} fill={streak > 0 ? '#FB923C' : 'transparent'} />
                <Text style={[styles.statValue, { color: '#EA580C' }]} numberOfLines={1}>
                  {`${streak} ngày`}
                </Text>
              </View>
            </View>

            {/* 4. Chương */}
            <View style={[styles.dewStatCapsule, !isFourCol && styles.dewStatHalf]}>
              <DewGradientFill colors={['#FFFFFF', '#FFFFFF']} direction="vertical" borderRadius={16} />
              <View style={styles.statLabelRow}>
                <Layers size={12} color="#16A34A" />
                <Text style={styles.statLabel}>Chương</Text>
              </View>
              <Text style={styles.statValue} numberOfLines={1}>
                {(pathMode || chapterTotal > 0) ? `${chapterCompleted}/${chapterTotal || '-'}` : '-'}
              </Text>
            </View>
          </View>
        ) : (
          <View style={[styles.dewStatGrid, isWide && styles.dewStatGridWide]}>
            {/* 1. Hỗ trợ AI */}
            <Pressable
              onPress={handleOpenAiPackages}
              style={[styles.dewStatCapsule, !isFourCol && styles.dewStatHalf]}
              accessibilityRole="button"
              accessibilityLabel="Xem hoặc nâng cấp gói Hỗ trợ AI"
            >
              <DewGradientFill colors={aiTone.grad} direction="vertical" borderRadius={16} />
              <View style={styles.statLabelRow}>
                <Sparkles size={12} color={aiTone.iconColor} />
                <Text style={[styles.statLabel, { color: aiTone.labelColor }]}>Hỗ trợ AI</Text>
              </View>
              <Text style={[styles.statValue, { color: aiTone.valueColor }]} numberOfLines={1}>
                {aiPlanInfo.isSubscribed ? 'Unlimited' : `${aiPlanInfo.quotaPercent}%`}
              </Text>
            </Pressable>

            {/* 2. XP Học tập */}
            <Pressable
              onPress={() => {
                play?.('tap');
                openXpShopModal();
              }}
              style={[styles.dewStatCapsule, !isFourCol && styles.dewStatHalf]}
              accessibilityRole="button"
              accessibilityLabel="Mở Cửa hàng Đổi XP"
            >
              <DewGradientFill colors={['#F0F9FF', '#E0F2FE']} direction="vertical" borderRadius={16} />
              <View style={styles.statLabelRow}>
                <Star size={12} color="#F59E0B" fill="#FBBF24" />
                <Text style={styles.statLabel}>XP Học tập · Đổi</Text>
              </View>
              <Text style={styles.statValue} numberOfLines={1}>
                {studyXp.toLocaleString('vi-VN')}
                <Text style={[styles.statUnit, { color: '#0284C7' }]}> XP</Text>
              </Text>
            </Pressable>

            {/* 3. Chuỗi học */}
            <View style={[styles.dewStatCapsule, !isFourCol && styles.dewStatHalf]}>
              <DewGradientFill colors={['#FFFBEB', '#FFEDD5']} direction="vertical" borderRadius={16} />
              <View style={styles.statLabelRow}>
                <Flame size={12} color="#F97316" fill="#FB923C" />
                <Text style={styles.statLabel}>Chuỗi học</Text>
              </View>
              <View style={styles.statInlineVal}>
                <Flame size={14} color={streak > 0 ? '#F97316' : '#CBD5E1'} fill={streak > 0 ? '#FB923C' : 'transparent'} />
                <Text style={[styles.statValue, { color: '#EA580C' }]} numberOfLines={1}>
                  {`${streak} ngày`}
                </Text>
              </View>
            </View>

            {/* 4. Chương */}
            <View style={[styles.dewStatCapsule, !isFourCol && styles.dewStatHalf]}>
              <DewGradientFill colors={['#FFFFFF', '#FFFFFF']} direction="vertical" borderRadius={16} />
              <View style={styles.statLabelRow}>
                <Layers size={12} color="#16A34A" />
                <Text style={styles.statLabel}>Chương</Text>
              </View>
              <Text style={styles.statValue} numberOfLines={1}>
                {freeSummary && chapterTotal > 0 ? `${chapterCompleted}/${chapterTotal || '-'}` : '-'}
              </Text>
            </View>
          </View>
        )}
      </View>

      <View style={styles.bottomSection}>
        <View style={[styles.progressAndCtaRow, isWide && styles.progressAndCtaRowWide]}>
          <View style={styles.progressCol}>
            <View style={styles.progressHeaderRow}>
              <View style={styles.progressLabelRow}>
                <CalendarCheck size={13} color="#166534" />
                <Text style={styles.progressLabel}>Tiến độ khóa học</Text>
              </View>
              <Text style={styles.progressPct}>{`${coursePct}%`}</Text>
            </View>
            <View style={styles.progressRail}>
              <View style={[styles.progressFill, { width: `${courseBar}%` }]}>
                {isPathMode ? (
                  <DewGradientFill colors={dewGradients.primary} direction="horizontal" borderRadius={999} />
                ) : null}
              </View>
            </View>
            {pathMode && chapterTotal > 0 ? (
              <Text style={styles.progressSub} numberOfLines={2}>
                {chapterDone
                  ? 'Bạn đã hoàn thành toàn bộ chặng của chủ đề đang học.'
                  : `Đang học: ${pathTopic?.topic.name} · ${chapterCompleted}/${chapterTotal} chặng`}
              </Text>
            ) : mode === 'free' && freeSummary?.activeSubjectName ? (
              <Text style={styles.progressSub} numberOfLines={2}>
                {`Đang học: ${freeSummary.activeSubjectName} · ${chapterCompleted}/${chapterTotal} bài (trả lời đúng +5 XP · sai −5 XP)`}
              </Text>
            ) : (
              <Text style={styles.progressSub} numberOfLines={2}>
                {mode === 'free'
                  ? 'Chọn môn học bên dưới để xem video, làm trắc nghiệm theo mốc và tích lũy XP (đúng +5 XP · sai −5 XP).'
                  : 'Chọn chủ đề bên dưới để bắt đầu hành trình học theo lộ trình.'}
              </Text>
            )}
          </View>

          <View style={[styles.ctaCol, isWide && styles.ctaColWide]}>
            {isPathMode ? (
              <DewButton
                variant="primary"
                size="md"
                fullWidth
                disabled={primaryDisabled}
                loading={starting}
                label={ctaLabel}
                icon={<Play size={15} color="#FFFFFF" fill="#FFFFFF" />}
                onPress={onPrimaryAction}
              />
            ) : (
              <DuoButton
                variant="primary"
                size="md"
                fullWidth
                disabled={primaryDisabled}
                loading={starting}
                text={ctaLabel}
                icon={<Sparkles size={16} color="#FFFFFF" />}
                onPress={onPrimaryAction}
              />
            )}
            <View style={styles.utilRow}>
              <View style={styles.utilLeft}>
                <Pressable
                  onPress={toggleSound}
                  style={styles.soundBtn}
                  accessibilityRole="button"
                  accessibilityLabel={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
                >
                  {soundEnabled ? <Volume2 size={15} color="#15803D" /> : <VolumeX size={15} color="#64748B" />}
                </Pressable>
                {onOpenCertificate ? (
                  <Pressable
                    onPress={() => { play?.('tap'); onOpenCertificate(); }}
                    style={styles.certBtn}
                    accessibilityRole="button"
                  >
                    <Award size={12} color="#16A34A" />
                    <Text style={styles.certBtnText}>Chứng nhận QR</Text>
                  </Pressable>
                ) : null}
              </View>
              {typeof stats?.todayXp === 'number' ? (
                <View style={styles.todayXpRow}>
                  <Zap size={12} color="#F59E0B" fill="#FBBF24" />
                  <Text style={styles.todayXpText}>{`Học hôm nay: +${todayStudyXp} XP`}</Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    position: 'relative',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: '#E8FBF1',
    overflow: 'hidden',
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 3,
  },
  orbTopLeft: {
    position: 'absolute',
    top: 14,
    left: -18,
  },
  orbBottomRight: {
    position: 'absolute',
    bottom: -14,
    right: -12,
  },
  topSection: {
    padding: 14,
    gap: 12,
  },
  topSectionWide: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
    gap: 18,
  },
  greetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  mascotBox: {
    width: 78,
    height: 78,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  greetingCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  taglineText: {
    fontSize: 15.5,
    fontWeight: '900',
    lineHeight: 21,
    color: '#022C22',
  },
  seasonalBadgePill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginBottom: 2,
  },
  seasonalBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  milestonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FED7AA',
    backgroundColor: '#FFF7ED',
  },
  milestoneTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7C2D12',
    flexShrink: 1,
  },
  milestoneBadge: {
    backgroundColor: '#F97316',
    borderRadius: 999,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  milestoneBadgeText: {
    fontSize: 9.5,
    fontWeight: '900',
    color: '#FFFFFF',
    textTransform: 'uppercase',
  },
  dewStatGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dewStatGridWide: {
    width: 440,
    flexWrap: 'nowrap',
    flexShrink: 0,
  },
  dewStatCapsule: {
    flex: 1,
    minWidth: 96,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  dewStatHalf: {
    flexBasis: '47%',
    flexGrow: 1,
  },
  statGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  statGridWide: {
    width: 340,
    flexShrink: 0,
  },
  statCapsule: {
    flex: 1,
    minWidth: 0,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.98)',
    paddingHorizontal: 8,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 1,
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    zIndex: 2,
  },
  statLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
  },
  statInlineVal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    zIndex: 2,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0F172A',
    zIndex: 2,
  },
  statUnit: {
    fontSize: 11,
    fontWeight: '800',
    color: '#16A34A',
  },
  bottomSection: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(187, 247, 208, 0.72)',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 14,
  },
  progressAndCtaRow: {
    gap: 12,
  },
  progressAndCtaRowWide: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 18,
  },
  progressCol: {
    flex: 1,
    minWidth: 0,
  },
  progressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  progressLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#166534',
  },
  progressPct: {
    fontSize: 12,
    fontWeight: '900',
    color: '#14532D',
  },
  progressRail: {
    height: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    overflow: 'hidden',
  },
  progressFill: {
    position: 'relative',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#22C55E',
    overflow: 'hidden',
  },
  progressSub: {
    marginTop: 6,
    fontSize: 11.5,
    fontWeight: '600',
    color: '#15803D',
    lineHeight: 16,
  },
  ctaCol: {
    gap: 8,
    width: '100%',
  },
  ctaColWide: {
    width: 300,
    flexShrink: 0,
  },
  utilRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  utilLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  soundBtn: {
    width: 34,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  certBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#86EFAC',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
  },
  certBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#166534',
  },
  todayXpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  todayXpText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
  },
  compactCard: {
    position: 'relative',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: '#E8FBF1',
    overflow: 'hidden',
    padding: 12,
    gap: 10,
  },
  compactTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  compactMascotBox: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  compactCopyCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  compactTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#022C22',
    lineHeight: 20,
  },
  compactSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803D',
    lineHeight: 16,
  },
  compactMilestonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 2,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FED7AA',
    backgroundColor: '#FFF7ED',
  },
  compactMilestoneText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#9A3412',
  },
  compactUtilBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  compactIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactStatRow: {
    flexDirection: 'row',
    gap: 6,
  },
  compactStatPill: {
    flex: 1,
    minWidth: 0,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    paddingHorizontal: 4,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  compactStatLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#64748B',
    zIndex: 2,
  },
  compactStatVal: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#0F172A',
    zIndex: 2,
  },
  compactBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(187, 247, 208, 0.65)',
    paddingTop: 10,
  },
  compactProgressCol: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  compactProgressMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  compactTodayXp: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309',
  },
  compactProgressRail: {
    height: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    overflow: 'hidden',
  },
});
