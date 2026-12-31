import { brandScale } from '../../theme/tokens';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { fixedColor } from '../../theme/darkAdapt';
import { Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight, Award, Check, CheckCircle2, Flame, ShieldCheck, Sparkles, X, Zap } from 'lucide-react-native';
import { useAppTheme } from '../../theme/ThemeContext';
import { dewBadges, dewColors, dewFontFamily, dewGradients, dewShadows } from '../../theme/giaSuTinHoc24hTokens';
import { peekCachedBrandAssets } from '../../services/webSettingsApi';
import { setMobileOverlay } from '../../utils/mobileOverlayGate';
import { isDewRecordingQuiet, markDewPremiereSeen } from '../../utils/dewRecordingMode';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import { useGameSounds } from '../dailyPractice/useGameSounds';
import { GiaSuTinHoc24hMascotAvatar } from '../dailyPractice/GiaSuTinHoc24hMascotAvatar';
import { DewButton } from './DewButton';
import { DewGradientFill } from './DewGradientFill';
import { DewScreenBackdrop } from './DewScreenBackdrop';
import { DewWaterOrb } from './DewWaterOrb';

const GIASUTINHOC24H_LOGO = require('../../../assets/logo.webp');
const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const BEAT_MS = 3800;
const WEEK_DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] as const;

const SUBJECT_CHIPS = [
  { label: 'Word', bg: dewColors.blueSoft, text: dewColors.blue600, border: 'rgba(14, 165, 233, 0.26)' },
  { label: 'Excel', bg: dewColors.primarySoft, text: dewColors.primary700, border: 'rgba(34, 197, 94, 0.28)' },
  { label: 'PowerPoint', bg: dewColors.amberSoft, text: dewColors.amber600, border: 'rgba(245, 158, 11, 0.28)' },
] as const;

const BEATS = [
  {
    key: 'brand',
    kicker: 'GIASUTINHOC24H · TIN HỌC THỰC CHIẾN',
    title: 'Học 5 phút mỗi ngày',
    detail: 'Luyện tin học văn phòng qua bài tập tương tác, giữ chuỗi đều đặn và nhận chứng nhận chuẩn.',
  },
  {
    key: 'correct',
    kicker: 'ĐÚNG RỒI · PHẢN HỒI TỨC THÌ',
    title: 'Cộng +10 XP ngay tức thì',
    detail: 'Một câu đúng, điểm XP cộng ngay tức thì, mở rương thưởng và leo hạng tuần.',
  },
  {
    key: 'streak',
    kicker: 'CHUỖI 7 NGÀY · THÀNH TÍCH',
    title: 'Chứng nhận buổi học',
    detail: 'Duy trì đủ một tuần để mở khóa chứng nhận buổi học chuyên nghiệp và lưu vào hồ sơ.',
  },
] as const;

export function DewPremiere({
  visible,
  userName,
  userId,
  onClose,
}: {
  visible: boolean;
  userName?: string;
  userId?: string;
  onClose: () => void;
}) {
  const { isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const playSound = useGameSounds();
  const [beat, setBeat] = useState(0);
  const [logoFailed, setLogoFailed] = useState(false);

  // Tách riêng Animated.Value dùng native driver (transform/opacity) và layout width (false).
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const sceneOpacity = useRef(new Animated.Value(0)).current;
  const sceneRise = useRef(new Animated.Value(16)).current;
  const sceneScale = useRef(new Animated.Value(0.97)).current;
  const mascotBob = useRef(new Animated.Value(0)).current;
  const haloPulse = useRef(new Animated.Value(1)).current;
  const xpPopScale = useRef(new Animated.Value(0.85)).current;
  const xpLift = useRef(new Animated.Value(10)).current;

  const progressAnim = useRef(new Animated.Value(0)).current;
  const xpBarAnim = useRef(new Animated.Value(0.35)).current;

  const firstName = String(userName || '').trim().split(/\s+/).filter(Boolean).pop() || '';
  const cachedLogo = peekCachedBrandAssets()?.dewskillMobileLogoUrl || '';
  const logoSource = cachedLogo && !logoFailed ? { uri: cachedLogo } : GIASUTINHOC24H_LOGO;

  const finish = useCallback(() => {
    triggerDewHaptic('celebration');
    if (!isDewRecordingQuiet()) playSound('win');
    void markDewPremiereSeen(userId);
    onClose();
  }, [onClose, playSound, userId]);

  useEffect(() => {
    setMobileOverlay('dew-premiere', visible);
    return () => setMobileOverlay('dew-premiere', false);
  }, [visible]);

  useEffect(() => {
    if (!visible) return undefined;
    setBeat(0);
    setLogoFailed(false);
    overlayOpacity.setValue(0);
    const fadeIn = Animated.timing(overlayOpacity, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    });
    fadeIn.start();
    return () => fadeIn.stop();
  }, [overlayOpacity, visible]);

  useEffect(() => {
    if (!visible) return undefined;
    sceneOpacity.setValue(0);
    sceneRise.setValue(16);
    sceneScale.setValue(0.97);
    progressAnim.setValue(0);

    const enterAnim = Animated.parallel([
      Animated.timing(sceneOpacity, {
        toValue: 1,
        duration: 300,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(sceneRise, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(sceneScale, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);
    enterAnim.start();

    const progressRun = Animated.timing(progressAnim, {
      toValue: 1,
      duration: BEAT_MS,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    progressRun.start();

    let advanceTimer: ReturnType<typeof setTimeout> | null = null;
    if (beat < BEATS.length - 1) {
      advanceTimer = setTimeout(() => {
        setBeat((prev) => (prev === beat && prev < BEATS.length - 1 ? prev + 1 : prev));
      }, BEAT_MS);
    }

    return () => {
      enterAnim.stop();
      progressRun.stop();
      if (advanceTimer) clearTimeout(advanceTimer);
    };
  }, [beat, progressAnim, sceneOpacity, sceneRise, sceneScale, visible]);

  useEffect(() => {
    if (!visible || beat !== 0) return undefined;
    mascotBob.setValue(0);
    haloPulse.setValue(1);
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(mascotBob, { toValue: -7, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(mascotBob, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(haloPulse, { toValue: 1.07, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(haloPulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
    );
    bobLoop.start();
    pulseLoop.start();
    return () => {
      bobLoop.stop();
      pulseLoop.stop();
    };
  }, [beat, haloPulse, mascotBob, visible]);

  useEffect(() => {
    if (!visible || beat !== 1) return undefined;
    xpPopScale.setValue(0.82);
    xpLift.setValue(10);
    xpBarAnim.setValue(0.35);
    triggerDewHaptic('correct');
    if (!isDewRecordingQuiet()) playSound('correct');

    const badgePop = Animated.parallel([
      Animated.spring(xpPopScale, {
        toValue: 1,
        friction: 6,
        tension: 120,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(xpLift, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]);
    const barFill = Animated.timing(xpBarAnim, {
      toValue: 0.82,
      duration: 850,
      delay: 140,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    badgePop.start();
    barFill.start();
    return () => {
      badgePop.stop();
      barFill.stop();
    };
  }, [beat, playSound, visible, xpBarAnim, xpLift, xpPopScale]);

  if (!visible) return null;

  const scene = BEATS[beat] || BEATS[0];
  const isLastBeat = beat === BEATS.length - 1;
  const activeSegmentWidth = progressAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const xpBarWidth = xpBarAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  const cardSurfaceStyle: ViewStyle = isDark
    ? {
      backgroundColor: 'rgba(17, 24, 39, 0.92)',
      borderColor: 'rgba(148, 163, 184, 0.24)',
    }
    : {
      backgroundColor: 'rgba(255, 255, 255, 0.95)',
      borderColor: 'rgba(34, 197, 94, 0.22)',
    };

  const titleColor = isDark ? '#F8FAFC' : '#0F172A';
  const bodyColor = isDark ? '#CBD5E1' : '#475569';

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          backgroundColor: isDark ? '#0B1018' : dewColors.canvasMid,
          opacity: overlayOpacity,
        },
      ]}
      accessibilityLabel="Cảnh mở đầu GiaSuTinHoc24h"
    >
      <DewScreenBackdrop />

      <View
        style={[
          styles.innerColumn,
          {
            paddingTop: Math.max(insets.top + 12, 20),
            paddingBottom: Math.max(insets.bottom + 20, 24),
          },
        ]}
      >
        {/* Top Chrome: 3-segment tappable story progress + Brand & Skip */}
        <View style={styles.topSection}>
          <View style={styles.progressRow}>
            {BEATS.map((item, index) => {
              const isDone = index < beat;
              const isCurrent = index === beat;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => {
                    triggerDewHaptic('selection');
                    setBeat(index);
                  }}
                  style={styles.progressTouchTarget}
                  accessibilityRole="button"
                  accessibilityLabel={`Chuyển đến bước ${index + 1}: ${item.title}`}
                >
                  <View
                    style={[
                      styles.progressTrack,
                      { backgroundColor: isDark ? 'rgba(148, 163, 184, 0.22)' : 'rgba(22, 163, 74, 0.16)' },
                    ]}
                  >
                    {isDone ? (
                      <View style={[styles.progressFill, { width: '100%' }]} />
                    ) : isCurrent ? (
                      <Animated.View style={[styles.progressFill, { width: activeSegmentWidth }]} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.headerRow}>
            <View style={[styles.logoPill, isDark && styles.logoPillDark]}>
              <Image
                source={logoSource}
                style={styles.logoImage}
                resizeMode="contain"
                onError={() => setLogoFailed(true)}
                accessibilityLabel="Logo GiaSuTinHoc24h"
              />
            </View>
            <Pressable
              onPress={finish}
              style={({ pressed }) => [
                styles.skipPill,
                isDark && styles.skipPillDark,
                pressed && styles.pressedScale,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Bỏ qua cảnh mở đầu"
            >
              <Text style={[styles.skipText, isDark && styles.skipTextDark]}>Bỏ qua</Text>
              <X size={16} color={isDark ? '#E2E8F0' : '#334155'} strokeWidth={2} />
            </Pressable>
          </View>
        </View>

        {/* Center Stage */}
        <Animated.View
          style={[
            styles.centerStage,
            {
              opacity: sceneOpacity,
              transform: [{ translateY: sceneRise }, { scale: sceneScale }],
            },
          ]}
        >
          {beat === 0 ? (
            <View style={styles.visualBlock}>
              {firstName ? (
                <View style={styles.welcomeUserPill}>
                  <Sparkles size={14} color="#334155" />
                  <Text style={styles.welcomeUserPillText}>{`Xin chào, ${firstName}!`}</Text>
                </View>
              ) : null}
              <View style={styles.podiumWrap}>
                <Animated.View style={[styles.haloOuter, isDark && styles.haloOuterDark, { transform: [{ scale: haloPulse }] }]} />
                <Animated.View style={[styles.haloMid, isDark && styles.haloMidDark, { transform: [{ scale: haloPulse }] }]} />
                <DewWaterOrb size={36} opacity={0.9} style={styles.podiumOrbTopLeft} />
                <DewWaterOrb size={26} opacity={0.85} style={styles.podiumOrbBottomLeft} />

                <View style={[styles.glassPodium, isDark ? styles.glassPodiumDark : styles.glassPodiumLight, dewShadows.modal]}>
                  <DewGradientFill
                    colors={isDark ? ['#1E293B', '#0F172A'] : ['#FFFFFF', '#F8FAFC', '#F1F5F9']}
                    direction="diagonal"
                    borderRadius={74}
                  />
                  <Animated.View style={{ position: 'relative', zIndex: 1, transform: [{ translateY: mascotBob }] }}>
                    <GiaSuTinHoc24hMascotAvatar size={112} />
                  </Animated.View>
                </View>

                <View style={[styles.microTimePill, dewShadows.card]}>
                  <Zap size={14} color="#D97706" fill="#FACC15" />
                  <Text style={styles.microTimeText}>5 phút / ngày</Text>
                </View>
              </View>

              <View style={styles.subjectChipsRow}>
                {SUBJECT_CHIPS.map((chip) => (
                  <View
                    key={chip.label}
                    style={[
                      styles.subjectChip,
                      {
                        backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : chip.bg,
                        borderColor: isDark ? 'rgba(148, 163, 184, 0.28)' : chip.border,
                      },
                    ]}
                  >
                    <Text style={[styles.subjectChipText, { color: isDark ? '#E2E8F0' : chip.text }]}>
                      {chip.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {beat === 1 ? (
            <View style={styles.visualBlock}>
              <View style={[styles.showcaseCard, cardSurfaceStyle, dewShadows.modal]}>
                <View style={styles.quizTopBar}>
                  <View style={[styles.quizTopicPill, isDark && styles.quizTopicPillDark]}>
                    <Text style={[styles.quizTopicText, isDark && { color: '#93C5FD' }]}>
                      MICROSOFT WORD · CÂU 1/5
                    </Text>
                  </View>
                  <Animated.View
                    style={[
                      styles.xpFloatBadge,
                      dewShadows.btnAmber,
                      { transform: [{ scale: xpPopScale }, { translateY: xpLift }] },
                    ]}
                  >
                    <DewGradientFill colors={dewGradients.gold} direction="horizontal" borderRadius={999} />
                    <View style={styles.xpFloatContent}>
                      <Zap size={14} color="#FFFFFF" fill="#FFFFFF" />
                      <Text style={styles.xpFloatText}>+10 XP</Text>
                    </View>
                  </Animated.View>
                </View>

                <Text style={[styles.quizPrompt, { color: isDark ? '#F8FAFC' : dewColors.ink }]}>
                  Phím tắt nào giúp lưu nhanh tài liệu?
                </Text>

                <View style={styles.quizOptionsList}>
                  <View
                    style={[
                      styles.quizOptionCorrect,
                      isDark && { backgroundColor: 'rgba(22, 163, 74, 0.20)', borderColor: '#0F172A' },
                    ]}
                  >
                    <View style={styles.quizOptionCheckCircle}>
                      <Check size={14} color="#FFFFFF" strokeWidth={3} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.quizOptionTitle, { color: isDark ? '#FFFFFF' : '#0F172A' }]}>
                        Ctrl + S — Lưu tài liệu
                      </Text>
                    </View>
                    <View style={styles.quizCorrectTag}>
                      <Text style={styles.quizCorrectTagText}>Chính xác!</Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.quizOptionMuted,
                      isDark && { backgroundColor: 'rgba(30, 41, 59, 0.55)', borderColor: 'rgba(148, 163, 184, 0.18)' },
                    ]}
                  >
                    <View style={[styles.quizOptionEmptyCircle, isDark && { borderColor: '#475569' }]} />
                    <Text style={[styles.quizOptionMutedText, isDark && { color: '#94A3B8' }]}>
                      Ctrl + P — In tài liệu
                    </Text>
                  </View>
                </View>

                <View style={styles.xpBarBlock}>
                  <View style={styles.xpBarHeader}>
                    <Text style={[styles.xpBarLabel, { color: bodyColor }]}>Điểm XP hôm nay</Text>
                    <Text style={styles.xpBarValue}>+10 XP</Text>
                  </View>
                  <View style={[styles.xpBarTrack, isDark && { backgroundColor: 'rgba(148, 163, 184, 0.18)' }]}>
                    <Animated.View style={[styles.xpBarFill, { width: xpBarWidth }]} />
                  </View>
                </View>
              </View>
            </View>
          ) : null}

          {beat === 2 ? (
            <View style={styles.visualBlock}>
              <View style={[styles.showcaseCard, cardSurfaceStyle, dewShadows.modal]}>
                <View style={styles.streakHeaderRow}>
                  <View style={styles.streakTitleGroup}>
                    <View style={styles.streakFlameBox}>
                      <Flame size={16} color="#D97706" fill="#FACC15" />
                    </View>
                    <Text style={[styles.streakHeaderTitle, { color: isDark ? '#F8FAFC' : dewColors.ink }]}>
                      Chuỗi 7 ngày liên tiếp
                    </Text>
                  </View>
                  <View style={styles.perfectPill}>
                    <Text style={styles.perfectPillText}>Hoàn hảo</Text>
                  </View>
                </View>

                <View style={styles.weekDaysRow}>
                  {WEEK_DAYS.map((day, idx) => {
                    const isSunday = idx === WEEK_DAYS.length - 1;
                    return (
                      <View key={day} style={styles.weekDayCol}>
                        <View
                          style={[
                            styles.dayCircle,
                            isSunday ? styles.dayCircleGold : styles.dayCircleDone,
                          ]}
                        >
                          {isSunday ? (
                            <Flame size={16} color="#FFFFFF" fill="#FFFFFF" />
                          ) : (
                            <Check size={14} color="#FFFFFF" strokeWidth={3} />
                          )}
                        </View>
                        <Text
                          style={[
                            styles.dayLabel,
                            { color: isSunday ? '#D97706' : (isDark ? '#CBD5E1' : '#475569') },
                          ]}
                        >
                          {day}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                <View style={[styles.cardDivider, isDark && { backgroundColor: 'rgba(148, 163, 184, 0.2)' }]} />

                <View style={styles.certRow}>
                  <View style={[styles.certCrest, dewShadows.btnGold]}>
                    <DewGradientFill colors={dewGradients.gold} direction="diagonal" borderRadius={14} />
                    <View style={styles.certCrestIcon}>
                      <Award size={22} color="#FFFFFF" strokeWidth={2} />
                    </View>
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.certTitle, { color: isDark ? '#F8FAFC' : dewColors.ink }]}>
                      Hoàn thành chuỗi học 7 ngày
                    </Text>
                    <Text style={[styles.certSub, { color: bodyColor }]}>
                      Chứng nhận điện tử GiaSuTinHoc24h · Sẵn sàng chia sẻ
                    </Text>
                  </View>
                  <View style={styles.certVerifiedBadge}>
                    <ShieldCheck size={18} color="#334155" />
                  </View>
                </View>
              </View>
            </View>
          ) : null}

          {/* Copy Block */}
          <View style={styles.copyBlock}>
            <View
              style={[
                styles.eyebrowPill,
                beat === 2
                  ? { backgroundColor: dewBadges.amber.bg, borderColor: dewBadges.amber.border }
                  : { backgroundColor: dewBadges.emerald.bg, borderColor: dewBadges.emerald.border },
              ]}
            >
              {beat === 0 ? <Sparkles size={14} color={dewColors.primary700} /> : null}
              {beat === 1 ? <CheckCircle2 size={14} color={dewColors.primary700} /> : null}
              {beat === 2 ? <Flame size={14} color={dewColors.amber600} fill={dewColors.amber400} /> : null}
              <Text
                style={[
                  styles.eyebrowText,
                  { color: beat === 2 ? dewBadges.amber.text : dewBadges.emerald.text },
                ]}
              >
                {scene.kicker}
              </Text>
            </View>

            <Text style={[styles.titleText, { color: titleColor }]}>{scene.title}</Text>
            <Text style={[styles.detailText, { color: bodyColor }]}>{scene.detail}</Text>
          </View>
        </Animated.View>

        {/* Bottom Action Dock */}
        <View style={styles.bottomDock}>
          <View style={styles.dotsRow}>
            {BEATS.map((item, index) => {
              const active = index === beat;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => {
                    triggerDewHaptic('selection');
                    setBeat(index);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={`Xem bước ${index + 1}`}
                  style={[
                    styles.dot,
                    active
                      ? styles.dotActive
                      : { backgroundColor: isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(22, 163, 74, 0.24)' },
                  ]}
                />
              );
            })}
          </View>

          <DewButton
            variant="primary"
            size="lg"
            fullWidth
            label={isLastBeat ? 'Bắt đầu học ngay' : 'Tiếp tục'}
            rightIcon={<ArrowRight size={18} color="#FFFFFF" strokeWidth={2} />}
            onPress={() => {
              if (isLastBeat) {
                finish();
              } else {
                triggerDewHaptic('tap');
                setBeat((prev) => Math.min(BEATS.length - 1, prev + 1));
              }
            }}
            accessibilityLabel={isLastBeat ? 'Bắt đầu học ngay' : 'Tiếp tục sang bước sau'}
          />
        </View>
      </View>
    </Animated.View>
  );
}

const webFont = Platform.OS === 'web' ? dewFontFamily.web : undefined;

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9980,
    alignItems: 'center',
  },
  innerColumn: {
    width: '100%',
    maxWidth: 440,
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 22,
  },
  topSection: {
    gap: 14,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressTouchTarget: {
    flex: 1,
    paddingVertical: 6,
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logoPill: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 12,
  },
  logoPillDark: {
    backgroundColor: fixedColor('#F1F5F9'),
    paddingHorizontal: 10,
  },
  logoImage: {
    width: 112,
    height: 30,
  },
  skipPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(22, 163, 74, 0.22)',
  },
  skipPillDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  skipText: {
    color: '#475569',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: webFont,
  },
  skipTextDark: {
    color: '#E2E8F0',
  },
  pressedScale: {
    opacity: 0.82,
    transform: [{ scale: 0.97 }],
  },
  centerStage: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 22,
    width: '100%',
  },
  visualBlock: {
    width: '100%',
    alignItems: 'center',
    gap: 16,
  },
  podiumWrap: {
    width: 216,
    height: 204,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  haloOuter: {
    position: 'absolute',
    width: 202,
    height: 202,
    borderRadius: 101,
    backgroundColor: 'rgba(187, 247, 208, 0.42)',
  },
  haloOuterDark: {
    backgroundColor: 'rgba(34, 197, 94, 0.14)',
  },
  haloMid: {
    position: 'absolute',
    width: 174,
    height: 174,
    borderRadius: 87,
    backgroundColor: 'rgba(220, 252, 231, 0.72)',
  },
  haloMidDark: {
    backgroundColor: 'rgba(34, 197, 94, 0.20)',
  },
  podiumOrbTopLeft: {
    position: 'absolute',
    top: 8,
    left: 12,
    zIndex: 4,
  },
  podiumOrbBottomLeft: {
    position: 'absolute',
    bottom: 24,
    left: 20,
    zIndex: 4,
  },
  glassPodium: {
    width: 148,
    height: 148,
    borderRadius: 74,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    zIndex: 2,
  },
  glassPodiumLight: {
    borderColor: 'rgba(255, 255, 255, 0.96)',
  },
  glassPodiumDark: {
    borderColor: 'rgba(74, 222, 128, 0.36)',
  },
  microTimePill: {
    position: 'absolute',
    bottom: 10,
    right: 4,
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.28)',
  },
  microTimeText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '800',
    fontFamily: webFont,
  },
  subjectChipsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  subjectChip: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  subjectChipText: {
    fontSize: 12.5,
    fontWeight: '800',
    fontFamily: webFont,
  },
  showcaseCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  quizTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  quizTopicPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: dewColors.blueSoft,
    borderWidth: 1,
    borderColor: 'rgba(14, 165, 233, 0.24)',
  },
  quizTopicPillDark: {
    backgroundColor: 'rgba(14, 165, 233, 0.18)',
  },
  quizTopicText: {
    color: dewColors.blue600,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    fontFamily: webFont,
  },
  xpFloatBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
  },
  xpFloatContent: {
    position: 'relative',
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  xpFloatText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '900',
    fontFamily: webFont,
  },
  quizPrompt: {
    fontSize: 14.5,
    fontWeight: '800',
    lineHeight: 20,
    fontFamily: webFont,
  },
  quizOptionsList: {
    gap: 7,
  },
  quizOptionCorrect: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: brandScale[600],
  },
  quizOptionCheckCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: brandScale[600],
    alignItems: 'center',
    justifyContent: 'center',
  },
  quizOptionTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    fontFamily: webFont,
  },
  quizCorrectTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  quizCorrectTagText: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '800',
    fontFamily: webFont,
  },
  quizOptionMuted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    opacity: 0.65,
  },
  quizOptionEmptyCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  quizOptionMutedText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: webFont,
  },
  xpBarBlock: {
    gap: 6,
    paddingTop: 2,
  },
  xpBarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  xpBarLabel: {
    fontSize: 12,
    fontWeight: '700',
    fontFamily: webFont,
  },
  xpBarValue: {
    color: '#0F172A',
    fontSize: 12.5,
    fontWeight: '800',
    fontFamily: webFont,
  },
  xpBarTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  xpBarFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  streakHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  streakTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  streakFlameBox: {
    width: 28,
    height: 28,
    borderRadius: 10,
    backgroundColor: '#FEF9C3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakHeaderTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    fontFamily: webFont,
  },
  perfectPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
  },
  perfectPillText: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '800',
    fontFamily: webFont,
  },
  weekDaysRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  weekDayCol: {
    flex: 1,
    alignItems: 'center',
    gap: 5,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCircleDone: {
    backgroundColor: brandScale[600],
  },
  dayCircleGold: {
    backgroundColor: '#F59E0B',
  },
  dayLabel: {
    fontSize: 11.5,
    fontWeight: '800',
    fontFamily: webFont,
  },
  cardDivider: {
    height: 1,
    backgroundColor: 'rgba(148, 163, 184, 0.22)',
  },
  certRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  certCrest: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  certCrestIcon: {
    position: 'relative',
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  certTitle: {
    fontSize: 14,
    fontWeight: '800',
    fontFamily: webFont,
  },
  certSub: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
    fontFamily: webFont,
  },
  certVerifiedBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBlock: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 4,
  },
  eyebrowPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  eyebrowText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    fontFamily: webFont,
  },
  titleText: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
    fontFamily: webFont,
  },
  detailText: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    fontWeight: '500',
    maxWidth: 340,
    fontFamily: webFont,
  },
  bottomDock: {
    gap: 14,
    width: '100%',
    alignItems: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  dotActive: {
    width: 24,
    backgroundColor: brandScale[600],
  },
  welcomeUserPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(240, 253, 244, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.28)',
  },
  welcomeUserPillText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '800',
    fontFamily: webFont,
  },
});
