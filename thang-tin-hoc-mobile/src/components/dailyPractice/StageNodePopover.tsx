import React, { useEffect, useId, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Defs, Ellipse, LinearGradient, Path, Stop } from 'react-native-svg';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Crown,
  Lock,
  Play,
  RotateCcw,
  X,
} from 'lucide-react-native';
import { dewShadows } from '../../theme/dewskillTokens';
import { DewButton } from '../dewskill/DewButton';
import { DewGradientFill } from '../dewskill/DewGradientFill';

export type DewPathStageTier = {
  key: 'easy' | 'medium' | 'hard';
  label: string;
  stepKey: string;
  passPercent?: number;
  passed: boolean;
  unlocked: boolean;
};

export type DewPathStage = {
  id: number;
  nodeKey: string;
  title: string;
  heading?: string;
  subtitle?: string;
  icon?: string;
  type: 'lesson' | 'practice' | 'milestone';
  progress: number;
  status: 'locked' | 'completed' | 'incomplete' | 'in_progress' | 'ready';
  nextLevelKey: string;
  hasStudyContent?: boolean;
  hasExercises?: boolean;
  exercisesDoneCount?: number;
  exercisesTotalCount?: number;
  exercisesSkippedCount?: number;
  hasSkippedIncomplete?: boolean;
  checklist?: Array<{ label: string; done: boolean }>;
  doneCount?: number;
  totalCount?: number;
  countUnit?: string;
  accuracy?: number;
  passedTier?: 'none' | 'easy' | 'medium' | 'hard';
  tiers?: DewPathStageTier[];
};

function FlameDropletIcon() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const outerGradId = `dewTierFlameOuter_${uid}`;
  const coreGradId = `dewTierFlameCore_${uid}`;
  return (
    <Svg width={28} height={28} viewBox="0 0 32 32" fill="none" pointerEvents="none">
      <Defs>
        <LinearGradient id={outerGradId} x1="50%" y1="5%" x2="50%" y2="95%">
          <Stop offset="0%" stopColor="#FBBF24" />
          <Stop offset="52%" stopColor="#F97316" />
          <Stop offset="100%" stopColor="#EA580C" />
        </LinearGradient>
        <LinearGradient id={coreGradId} x1="50%" y1="10%" x2="50%" y2="95%">
          <Stop offset="0%" stopColor="#7DD3FC" />
          <Stop offset="55%" stopColor="#0EA5E9" />
          <Stop offset="100%" stopColor="#0284C7" />
        </LinearGradient>
      </Defs>
      <Path
        d="M16.4 3.2C16.8 6.4 19.6 8.3 21.8 11.1C24.2 14.1 25.2 17.8 23.8 21.4C22.4 25.1 19 27.6 15.6 27.6C11.4 27.6 8 24.4 8 19.8C8 15.8 10.6 12.9 12.1 10.2C13.4 7.9 13.7 5.5 16.4 3.2Z"
        fill={`url(#${outerGradId})`}
      />
      <Path
        d="M16 12.6C17.8 15.3 19.8 17.2 19.8 20.1C19.8 22.8 17.9 24.8 15.8 24.8C13.7 24.8 12.2 22.9 12.2 20.4C12.2 17.6 14.3 15.5 16 12.6Z"
        fill={`url(#${coreGradId})`}
      />
      <Ellipse cx="14.5" cy="18.6" rx="1.1" ry="1.8" transform="rotate(-14 14.5 18.6)" fill="#FFFFFF" fillOpacity={0.65} />
    </Svg>
  );
}

function resolveSheetBorderColor(stage: DewPathStage | null): string {
  if (!stage || stage.status === 'locked') return '#E2E8F0';
  if (stage.status === 'incomplete' || stage.hasSkippedIncomplete) return '#FCA5A5';
  if (stage.type === 'milestone') return '#FBBF24';
  if ((Number(stage.progress) || 0) >= 100 || stage.status === 'completed') return '#6EE7B7';
  return '#7DD3FC';
}

function resolveAccentColors(stage: DewPathStage | null): readonly string[] {
  if (!stage || stage.status === 'locked') return ['#CBD5E1', '#94A3B8'];
  if (stage.status === 'incomplete' || stage.hasSkippedIncomplete) return ['#F87171', '#EF4444', '#DC2626'];
  if (stage.type === 'milestone') return ['#FBBF24', '#F59E0B', '#D97706'];
  if ((Number(stage.progress) || 0) >= 100 || stage.status === 'completed') return ['#10B981', '#059669', '#047857'];
  return ['#38BDF8', '#0EA5E9', '#0284C7'];
}

/**
 * Modal / Bottom Sheet xem nhanh & kích hoạt từng Giọt nước trên lộ trình DewSkill Mobile.
 * Khớp đủ 4 trạng thái (lesson, practice, locked, milestone) của Web StageNodePopover.jsx.
 */
export function StageNodePopover({
  open,
  stage,
  stages = [],
  starting = false,
  onClose,
  onSelectStage,
  onOpenLesson,
  onStartPractice,
  onStartMilestone,
}: {
  open: boolean;
  stage: DewPathStage | null;
  stages: DewPathStage[];
  starting?: boolean;
  onClose: () => void;
  onSelectStage?: (target: DewPathStage) => void;
  onOpenLesson?: (stage: DewPathStage, opts?: { restart?: boolean }) => void;
  onStartPractice?: (stage: DewPathStage, opts: { stepKey: string; tier: 'easy' | 'medium' | 'hard'; review: boolean }) => void;
  onStartMilestone?: (stage: DewPathStage) => void;
}) {
  const { width } = useWindowDimensions();
  const isSheetMode = width < 768;
  const slideAnim = useRef(new Animated.Value(40)).current;
  const scaleAnim = useRef(new Animated.Value(0.94)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!open || !stage) return;
    slideAnim.setValue(isSheetMode ? 48 : 0);
    scaleAnim.setValue(isSheetMode ? 1 : 0.94);
    opacityAnim.setValue(0);
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 210,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 7,
        tension: 120,
        useNativeDriver: Platform.OS !== 'web',
      }),
      Animated.timing(opacityAnim, {
        toValue: 1,
        duration: 160,
        useNativeDriver: Platform.OS !== 'web',
      }),
    ]).start();
  }, [isSheetMode, open, opacityAnim, scaleAnim, slideAnim, stage]);

  const stageIndex = useMemo(
    () => (stage
      ? stages.findIndex((s) => s.id === stage.id || (stage.nodeKey && s.nodeKey === stage.nodeKey))
      : -1),
    [stage, stages],
  );
  const prevStage = stageIndex > 0 ? stages[stageIndex - 1] : null;
  const nextStage = stageIndex >= 0 && stageIndex < stages.length - 1 ? stages[stageIndex + 1] : null;

  const resolvedTiers = useMemo<DewPathStageTier[]>(() => {
    if (Array.isArray(stage?.tiers) && stage.tiers.length === 3) return stage.tiers;
    const rawTier = stage?.passedTier || 'none';
    const easyPassed = ['easy', 'medium', 'hard'].includes(rawTier);
    const mediumPassed = ['medium', 'hard'].includes(rawTier);
    const hardPassed = rawTier === 'hard';
    return [
      { key: 'easy', label: 'Dễ', stepKey: 'learn', passPercent: 60, passed: easyPassed, unlocked: true },
      { key: 'medium', label: 'Vừa', stepKey: 'practice', passPercent: 60, passed: mediumPassed, unlocked: easyPassed },
      { key: 'hard', label: 'Khó', stepKey: 'challenge', passPercent: 60, passed: hardPassed, unlocked: mediumPassed },
    ];
  }, [stage?.tiers, stage?.passedTier]);

  if (!open || !stage) return null;

  const pct = Math.max(0, Math.min(100, Math.round(Number(stage.progress) || 0)));
  const isLocked = stage.status === 'locked';
  const isMilestone = stage.type === 'milestone';
  const isLesson = stage.type === 'lesson';
  const accentColors = resolveAccentColors(stage);
  const sheetBorderColor = resolveSheetBorderColor(stage);

  const prereqStages = stageIndex > 0 ? stages.slice(0, stageIndex) : stages.slice(0, Math.max(0, stages.length - 1));
  const prereqTotal = prereqStages.length || 4;
  const completedBeforeCount = prereqStages.filter(
    (s) => s.status === 'completed' || (Number(s.progress) || 0) >= 100,
  ).length;
  const firstPendingPrereq = prereqStages.find(
    (s) => s.status !== 'completed' && (Number(s.progress) || 0) < 100,
  ) || prevStage;

  let bodyContent: React.ReactNode = null;

  if (isMilestone) {
    bodyContent = (
      <View style={styles.bodyGap}>
        <View style={styles.badgeRow}>
          {isLocked ? (
            <>
              <View style={styles.pillMuted}>
                <Lock size={12} color="#475569" />
                <Text style={styles.pillMutedText}>Chưa mở khóa</Text>
              </View>
              <View style={styles.pillMuted}>
                <Text style={styles.pillMutedText}>{`Vòng ${stage.id}`}</Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.pillAmber}>
                <Crown size={12} color="#D97706" />
                <Text style={styles.pillAmberText}>Bài kiểm tra vượt chặng</Text>
              </View>
              <View style={styles.pillAmber}>
                <Award size={12} color="#D97706" />
                <Text style={styles.pillAmberText}>Cúp & Huy hiệu</Text>
              </View>
            </>
          )}
        </View>

        <View style={{ gap: 4 }}>
          <Text style={styles.heading}>{`Vòng ${stage.id}: ${stage.title}`}</Text>
          <Text style={styles.desc}>
            {isLocked
              ? 'Hoàn thành đủ tất cả các phần trước trong chặng để mở khóa bài Vượt chặng.'
              : 'Hoàn thành bài tổng hợp để nhận huy hiệu và mở khóa Chặng tiếp theo.'}
          </Text>
        </View>

        {!isLocked ? (
          <DewButton
            variant="gold"
            size="md"
            fullWidth
            loading={starting}
            icon={stage.status === 'completed' || pct >= 100 ? <RotateCcw size={14} color="#451A03" /> : undefined}
            rightIcon={stage.status === 'completed' || pct >= 100 ? undefined : <ArrowRight size={14} color="#451A03" />}
            label={stage.status === 'completed' || pct >= 100
              ? 'Ôn lại vượt chặng'
              : (pct > 0 ? 'Tiếp tục vượt chặng' : 'Bắt đầu vượt chặng')}
            onPress={() => onStartMilestone?.(stage)}
          />
        ) : (
          <View style={styles.bodyGap}>
            <View style={styles.prereqBox}>
              <View style={styles.prereqRow}>
                <Text style={styles.prereqLabel}>{`Hoàn thành ${prereqTotal} vòng trước`}</Text>
                <Text style={styles.prereqCount}>{`${completedBeforeCount}/${prereqTotal}`}</Text>
              </View>
              <View style={styles.prereqTrack}>
                <View
                  style={[
                    styles.prereqFill,
                    { width: `${prereqTotal > 0 ? Math.round((completedBeforeCount / prereqTotal) * 100) : 0}%` },
                  ]}
                />
              </View>
            </View>
            {firstPendingPrereq ? (
              <DewButton
                variant="white"
                size="sm"
                fullWidth
                rightIcon={<ArrowRight size={14} color="#0F172A" />}
                label={`Quay lại Vòng ${firstPendingPrereq.id}`}
                onPress={() => onSelectStage?.(firstPendingPrereq)}
              />
            ) : null}
          </View>
        )}
      </View>
    );
  } else if (isLocked) {
    const targetPrev = prevStage || { id: Math.max(1, Number(stage.id || 2) - 1), title: 'Vòng trước' };
    bodyContent = (
      <View style={styles.bodyGap}>
        <View style={styles.badgeRow}>
          <View style={styles.pillMuted}>
            <Lock size={12} color="#475569" />
            <Text style={styles.pillMutedText}>Chưa mở khóa</Text>
          </View>
          <View style={styles.pillMuted}>
            <Text style={styles.pillMutedText}>{`Vòng ${stage.id}`}</Text>
          </View>
        </View>

        <Text style={styles.heading}>{`Vòng ${stage.id}: ${stage.title}`}</Text>
        <View style={styles.prereqBox}>
          <Text style={styles.desc}>
            {`Hoàn thành ít nhất 80% ở Vòng ${targetPrev.id} (${targetPrev.title}) để mở khóa vòng này.`}
          </Text>
        </View>

        <DewButton
          variant="white"
          size="sm"
          fullWidth
          disabled={!prevStage}
          rightIcon={<ArrowRight size={14} color="#0F172A" />}
          label={`Quay lại Vòng ${targetPrev.id}`}
          onPress={() => prevStage && onSelectStage?.(prevStage)}
        />
      </View>
    );
  } else if (isLesson) {
    const isSkippedIncomplete = stage.status === 'incomplete' || Boolean(stage.hasSkippedIncomplete);
    const checklist = Array.isArray(stage.checklist) && stage.checklist.length > 0
      ? stage.checklist
      : [
          { label: 'Video bài giảng ngắn', done: pct >= 100 },
          { label: 'Tóm tắt thao tác thực hành', done: pct >= 100 },
          { label: 'Câu hỏi kiểm tra nhanh', done: pct >= 100 },
        ];

    bodyContent = (
      <View style={styles.bodyGap}>
        <View style={styles.badgeRow}>
          <View
            style={[
              styles.pillStatus,
              isSkippedIncomplete
                ? { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' }
                : pct >= 100
                  ? { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }
                  : pct > 0
                    ? { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }
                    : { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' },
            ]}
          >
            <Text
              style={[
                styles.pillStatusText,
                { color: isSkippedIncomplete ? '#DC2626' : pct >= 100 ? '#047857' : pct > 0 ? '#1D4ED8' : '#475569' },
              ]}
            >
              {isSkippedIncomplete
                ? `Chưa hoàn thành (${pct}%)`
                : pct >= 100
                  ? 'Đã hoàn thành 100%'
                  : pct > 0
                    ? `Đang học ${pct}%`
                    : 'Chưa học'}
            </Text>
          </View>
          <View style={styles.pillAmber}>
            <Award size={12} color="#D97706" />
            <Text style={styles.pillAmberText}>+20 XP</Text>
          </View>
        </View>

        <View style={{ gap: 3 }}>
          <Text style={styles.heading}>{stage.heading || `Vòng ${stage.id}: ${stage.title}`}</Text>
          <Text style={styles.subtitleText}>{stage.subtitle || 'Video ngắn · Lý thuyết cô đọng'}</Text>
        </View>

        <View style={{ gap: 8 }}>
          {checklist.slice(0, 4).map((item, idx) => (
            <View key={item.label || idx} style={styles.checkRow}>
              {item.done ? (
                <View style={styles.checkDoneCircle}>
                  <Check size={11} color="#FFFFFF" strokeWidth={2} />
                </View>
              ) : (
                <View style={styles.checkIdleCircle} />
              )}
              <Text style={[styles.checkLabel, item.done && styles.checkLabelDone]}>{item.label}</Text>
            </View>
          ))}
        </View>

        {pct === 0 ? (
          <DewButton
            variant={isSkippedIncomplete ? 'danger' : 'primary'}
            size="md"
            fullWidth
            icon={<Play size={13} color="#FFFFFF" fill="#FFFFFF" />}
            label={isSkippedIncomplete ? 'Làm lại bài chưa hoàn thành' : 'Bắt đầu học bài'}
            onPress={() => onOpenLesson?.(stage, { restart: false })}
          />
        ) : pct < 100 ? (
          <View style={styles.ctaSplitRow}>
            <View style={{ flex: 1 }}>
              <DewButton
                variant={isSkippedIncomplete ? 'danger' : 'primary'}
                size="sm"
                fullWidth
                icon={<Play size={12} color="#FFFFFF" fill="#FFFFFF" />}
                label={isSkippedIncomplete ? `Làm tiếp (${pct}%)` : `Học tiếp (${pct}%)`}
                onPress={() => onOpenLesson?.(stage, { restart: false })}
              />
            </View>
            <DewButton
              variant="white"
              size="sm"
              label="Xem từ đầu"
              onPress={() => onOpenLesson?.(stage, { restart: true })}
            />
          </View>
        ) : (
          <View style={styles.ctaSplitRow}>
            <DewButton
              variant="white"
              size="sm"
              icon={<RotateCcw size={13} color="#0F172A" />}
              label="Xem lại bài giảng"
              onPress={() => onOpenLesson?.(stage, { restart: false })}
            />
            {nextStage ? (
              <View style={{ flex: 1 }}>
                <DewButton
                  variant="primary"
                  size="sm"
                  fullWidth
                  rightIcon={<ArrowRight size={13} color="#FFFFFF" />}
                  label={`Sang Vòng ${nextStage.id}`}
                  onPress={() => onSelectStage?.(nextStage)}
                />
              </View>
            ) : null}
          </View>
        )}
      </View>
    );
  } else {
    const totalTiers = resolvedTiers.length || 3;
    const completedTiersCount = resolvedTiers.filter((t) => t.passed).length;
    const tierPct = totalTiers > 0 ? Math.round((completedTiersCount / totalTiers) * 100) : pct;

    bodyContent = (
      <View style={styles.bodyGap}>
        <View style={styles.practiceHeaderRow}>
          <View style={styles.practiceHeaderCopy}>
            <Text style={styles.practiceHeading}>
              {`${stage.title} · ${totalTiers} nấc chinh phục`}
            </Text>
            <Text style={styles.practiceSubtitle}>
              Hoàn thành nấc trước để mở khóa nấc tiếp theo
            </Text>
          </View>
          <View style={styles.practiceHeaderRight}>
            <View
              style={[
                styles.tierProgressPill,
                completedTiersCount >= totalTiers
                  ? { backgroundColor: '#ECFDF5' }
                  : { backgroundColor: '#E0F2FE' },
              ]}
            >
              <Text
                style={[
                  styles.tierProgressPillText,
                  { color: completedTiersCount >= totalTiers ? '#047857' : '#0369A1' },
                ]}
              >
                {`${completedTiersCount}/${totalTiers} nấc (${tierPct}%)`}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.practiceCloseBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <X size={17} color="#64748B" strokeWidth={2.2} />
            </Pressable>
          </View>
        </View>

        {(stage.hasStudyContent || stage.hasExercises) ? (
          <Pressable
            onPress={() => onOpenLesson?.(stage, { restart: false })}
            style={styles.studyBanner}
            accessibilityRole="button"
          >
            <View style={styles.studyBannerLeft}>
              <BookOpen size={14} color="#0284C7" />
              <Text numberOfLines={1} style={styles.studyBannerText}>
                {stage.hasExercises
                  ? `Video, Nội dung & Đề bài tập (${stage.exercisesDoneCount || 0}/${stage.exercisesTotalCount || 0})`
                  : 'Xem Video, Nội dung & File'}
              </Text>
            </View>
            <ArrowRight size={13} color="#0284C7" />
          </Pressable>
        ) : null}

        <View style={styles.tierRowList}>
          {resolvedTiers.map((tier, idx) => {
            const tierNum = idx + 1;
            const passPct = Number(tier.passPercent) || 60;
            const handleLaunchTier = (reviewMode: boolean) => {
              onStartPractice?.(stage, {
                stepKey: tier.stepKey || stage.nextLevelKey || 'learn',
                tier: tier.key || 'easy',
                review: reviewMode,
              });
            };

            if (tier.passed) {
              return (
                <View key={tier.key || tierNum} style={[styles.tierRowCard, styles.tierRowDone]}>
                  <View style={styles.tierRowLeft}>
                    <View style={styles.tierDoneIcon}>
                      <Check size={14} color="#FFFFFF" strokeWidth={3} />
                    </View>
                    <View style={styles.tierRowTextWrap}>
                      <Text style={styles.tierRowTitle}>{`Nấc ${tierNum} · ${tier.label}`}</Text>
                      <Text style={styles.tierRowSubDone}>{`Đã hoàn thành · Cần đúng ${passPct}%`}</Text>
                    </View>
                  </View>
                  <Pressable
                    disabled={starting}
                    onPress={() => handleLaunchTier(true)}
                    accessibilityRole="button"
                    accessibilityLabel={`Ôn lại Nấc ${tierNum} ${tier.label}`}
                    style={({ pressed }) => [
                      styles.tierReviewBtn,
                      pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
                      starting && { opacity: 0.6 },
                    ]}
                  >
                    <Text style={styles.tierReviewBtnText}>Ôn lại</Text>
                  </Pressable>
                </View>
              );
            }

            if (tier.unlocked) {
              return (
                <View key={tier.key || tierNum} style={[styles.tierRowCard, styles.tierRowActive]}>
                  <View style={styles.tierRowLeft}>
                    <FlameDropletIcon />
                    <View style={styles.tierRowTextWrap}>
                      <Text style={styles.tierRowTitle}>{`Nấc ${tierNum} · ${tier.label}`}</Text>
                      <Text style={styles.tierRowSubActive}>{`Cần đúng ${passPct}% · +5 XP/câu`}</Text>
                    </View>
                  </View>
                  <Pressable
                    disabled={starting}
                    onPress={() => handleLaunchTier(false)}
                    accessibilityRole="button"
                    accessibilityLabel={`Làm ngay Nấc ${tierNum} ${tier.label}`}
                    style={({ pressed }) => [
                      styles.tierStartBtn,
                      pressed && { opacity: 0.9, transform: [{ scale: 0.98 }] },
                      starting && { opacity: 0.6 },
                    ]}
                  >
                    <DewGradientFill colors={['#0EA5E9', '#06B6D4', '#10B981']} direction="horizontal" borderRadius={999} />
                    <View pointerEvents="none" style={styles.tierStartGloss} />
                    <Text style={styles.tierStartBtnText}>Làm ngay</Text>
                    <ArrowRight size={13} color="#FFFFFF" strokeWidth={2.5} />
                  </Pressable>
                </View>
              );
            }

            return (
              <View key={tier.key || tierNum} style={[styles.tierRowCard, styles.tierRowLocked]}>
                <View style={styles.tierRowLeft}>
                  <View style={styles.tierLockIcon}>
                    <Lock size={13} color="#64748B" strokeWidth={2.3} />
                  </View>
                  <View style={styles.tierRowTextWrap}>
                    <Text style={styles.tierRowTitleLocked}>{`Nấc ${tierNum} · ${tier.label}`}</Text>
                    <Text style={styles.tierRowSubLocked}>{`Hoàn thành nấc trước · Cần đúng ${passPct}%`}</Text>
                  </View>
                </View>
                <View style={styles.tierLockBadge}>
                  <Lock size={11} color="#94A3B8" strokeWidth={2.2} />
                  <Text style={styles.tierLockBadgeText}>Khóa</Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  const isPracticeCard = !isLocked && !isMilestone && !isLesson;

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.backdrop, isSheetMode && styles.backdropSheet]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Đóng chi tiết vòng học" />
        <Animated.View
          style={[
            styles.card,
            dewShadows.modal,
            isSheetMode ? styles.cardSheet : styles.cardCentered,
            { borderColor: sheetBorderColor },
            isSheetMode && { borderTopWidth: 2, borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 0 },
            {
              opacity: opacityAnim,
              transform: isSheetMode ? [{ translateY: slideAnim }] : [{ scale: scaleAnim }],
            },
          ]}
        >
          {!isSheetMode ? (
            <View style={styles.topAccent}>
              <DewGradientFill colors={accentColors} direction="horizontal" />
            </View>
          ) : null}
          {!isPracticeCard ? (
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Đóng"
            >
              <X size={16} color="#475569" />
            </Pressable>
          ) : null}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.scrollContent, isSheetMode && styles.scrollContentSheet]}
          >
            {isSheetMode ? <View style={styles.sheetHandle} /> : null}
            {bodyContent}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  backdropSheet: {
    justifyContent: 'flex-end',
    padding: 0,
  },
  card: {
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.98)',
  },
  cardCentered: {
    maxWidth: 460,
    maxHeight: '86%',
    borderRadius: 24,
    borderWidth: 1.5,
  },
  cardSheet: {
    maxHeight: '86%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 999,
    backgroundColor: '#CBD5E1',
    marginBottom: 14,
  },
  topAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 4,
    zIndex: 2,
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    zIndex: 4,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 20,
    paddingTop: 22,
  },
  scrollContentSheet: {
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 22,
  },
  bodyGap: {
    gap: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingRight: 30,
  },
  pillMuted: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillMutedText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
  },
  pillAmber: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillAmberText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#92400E',
  },
  pillEmerald: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillEmeraldText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#047857',
  },
  pillStatus: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillStatusText: {
    fontSize: 11,
    fontWeight: '800',
  },
  heading: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0F172A',
    lineHeight: 23,
  },
  subtitleText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  desc: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#475569',
    lineHeight: 18,
  },
  statsLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  prereqBox: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    padding: 12,
    gap: 8,
  },
  prereqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  prereqLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  prereqCount: {
    fontSize: 12,
    fontWeight: '900',
    color: '#0F172A',
  },
  prereqTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  prereqFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#94A3B8',
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  checkDoneCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkIdleCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  checkLabel: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  checkLabelDone: {
    color: '#1E293B',
  },
  ctaSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  studyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  studyBannerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  studyBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: '#075985',
  },
  practiceHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  practiceHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  practiceHeading: {
    fontSize: 17.5,
    fontWeight: '800',
    color: '#0F172A',
    lineHeight: 23,
  },
  practiceSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
  },
  practiceHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 2,
    flexShrink: 0,
  },
  tierProgressPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tierProgressPillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  practiceCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierRowList: {
    gap: 10,
  },
  tierRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  tierRowDone: {
    borderColor: '#D1FAE5',
    backgroundColor: '#E6F8EF',
  },
  tierRowActive: {
    borderWidth: 1.5,
    borderColor: '#38BDF8',
    backgroundColor: '#F0FDFF',
    shadowColor: '#0EA5E9',
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  tierRowLocked: {
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    opacity: 0.82,
  },
  tierRowLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  tierRowTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  tierDoneIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tierLockIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  tierRowTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  tierRowTitleLocked: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  tierRowSubDone: {
    fontSize: 12,
    fontWeight: '500',
    color: '#475569',
  },
  tierRowSubActive: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  tierRowSubLocked: {
    fontSize: 12,
    fontWeight: '500',
    color: '#94A3B8',
  },
  tierReviewBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
    flexShrink: 0,
  },
  tierReviewBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
  },
  tierStartBtn: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#06B6D4',
    shadowOpacity: 0.32,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
    flexShrink: 0,
  },
  tierStartGloss: {
    position: 'absolute',
    top: 2,
    left: 10,
    right: 10,
    height: '40%',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  tierStartBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  tierLockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 11,
    paddingVertical: 5,
    flexShrink: 0,
  },
  tierLockBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94A3B8',
  },
});
