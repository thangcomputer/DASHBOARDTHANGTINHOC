import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Brain, RotateCcw, Target } from 'lucide-react-native';
import type { DpSpacedRepetitionSummary } from '../../services/dailyPracticeApi';
import { dewBadges, dewColors } from '../../theme/giaSuTinHoc24hTokens';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { DewCard } from '../giasutinhoc24h/DewCard';
import type { PlacementResult } from './PlacementTestModal';

type SpacedReviewRowProps = {
  spaced?: DpSpacedRepetitionSummary | null;
  starting?: boolean;
  onStart: () => void;
};

/** Một dòng "Ôn lại câu sai" (nhắc lại sau 1, 3 và 7 ngày) - đồng bộ Web DailyPracticePage. */
export function SpacedReviewRow({ spaced, starting = false, onStart }: SpacedReviewRowProps) {
  const dueCount = Number(spaced?.dueCount) || 0;
  const totalQueued = Number(spaced?.totalQueued) || 0;
  const rewardXp = Number(spaced?.rewardXp) || 15;
  const nextDueDay = spaced?.nextDueDay || '';
  const subtitle = dueCount > 0
    ? `${dueCount} câu đến hạn hôm nay · +${rewardXp} XP`
    : totalQueued > 0
      ? `${totalQueued} câu chờ nhắc lại${nextDueDay ? ` từ ${nextDueDay}` : ''}`
      : 'Chưa có câu nào cần ôn';
  return (
    <DewCard contentStyle={styles.compactRow}>
      <View style={[styles.compactIconBadge, { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }]}>
        <Brain size={16} color="#16A34A" />
      </View>
      <View style={styles.compactCopyCol}>
        <Text style={styles.title} numberOfLines={1}>Ôn lại câu sai</Text>
        <Text style={styles.subtitle} numberOfLines={2}>{subtitle}</Text>
      </View>
      {totalQueued > 0 ? (
        <DewButton
          variant="white"
          size="xs"
          disabled={starting}
          loading={starting}
          icon={<RotateCcw size={14} color="#334155" />}
          label={dueCount > 0 ? `Ôn ${Math.min(10, totalQueued)} câu` : 'Ôn sớm'}
          onPress={onStart}
        />
      ) : null}
    </DewCard>
  );
}

type PlacementEntryCardProps = {
  placementResult: PlacementResult | null;
  completedSubjectsCount?: number;
  completedSubjectNames?: string[];
  dewdropStyle?: boolean;
  compact?: boolean;
  onPress: () => void;
};

/** Thẻ Đánh giá kiến thức qua những môn đã học - chỉ hiển thị khi đã đăng ký & hoàn thành ít nhất 1 môn. */
export function PlacementEntryCard({
  placementResult,
  completedSubjectsCount = 0,
  completedSubjectNames = [],
  dewdropStyle = true,
  compact = false,
  onPress,
}: PlacementEntryCardProps) {
  if (completedSubjectsCount <= 0) return null;

  const subjectSummary = placementResult?.subjectLabel || placementResult?.matchedTopicName || completedSubjectNames[0] || 'Môn đã học';

  if (dewdropStyle && compact) {
    return (
      <DewCard accent="blue" contentStyle={styles.compactRow}>
        <View style={[styles.compactIconBadge, { backgroundColor: dewColors.blueSoft, borderColor: 'rgba(14, 165, 233, 0.28)' }]}>
          <Target size={16} color={dewColors.blue600} />
        </View>
        <View style={styles.compactCopyCol}>
          <Text style={styles.title} numberOfLines={1}>Đánh giá kiến thức</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {placementResult
              ? `Đạt ${placementResult.score}/${placementResult.total} · ${subjectSummary}`
              : `${completedSubjectsCount} môn đã hoàn thành · AI đánh giá`}
          </Text>
        </View>
        <DewButton
          variant="primary"
          size="xs"
          label={placementResult ? 'Đánh giá lại' : 'Đánh giá'}
          onPress={onPress}
        />
      </DewCard>
    );
  }
  const body = (
    <>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Target size={16} color={dewdropStyle ? dewColors.blue600 : '#0284C7'} />
            <Text style={styles.title}>Đánh giá kiến thức</Text>
          </View>
          <Text style={styles.subtitle}>
            {placementResult
              ? `Đạt ${placementResult.score}/${placementResult.total} · ${placementResult.ai?.levelLabel || placementResult.recommendedLevel}`
              : `Đánh giá kiến thức qua những môn đã học (${completedSubjectsCount} môn đã hoàn thành)`}
          </Text>
        </View>
        {placementResult ? (
          <View style={[styles.evaluatedBadge, dewdropStyle && { backgroundColor: dewBadges.blue.bg }]}>
            <Text style={[styles.evaluatedBadgeText, dewdropStyle && { color: dewBadges.blue.text }]}>Đã đánh giá</Text>
          </View>
        ) : (
          <View style={[styles.evaluatedBadge, dewdropStyle && { backgroundColor: dewBadges.emerald.bg }]}>
            <Text style={[styles.evaluatedBadgeText, dewdropStyle && { color: dewBadges.emerald.text }]}>
              {`${completedSubjectsCount} môn xong`}
            </Text>
          </View>
        )}
      </View>

      {placementResult ? (
        <View style={[styles.recommendBox, dewdropStyle && { backgroundColor: dewColors.surfaceSky, borderColor: 'rgba(14, 165, 233, 0.28)' }]}>
          <Text style={styles.recommendText}>
            {'Môn vừa đánh giá: '}
            <Text style={[styles.recommendTopic, dewdropStyle && { color: dewColors.blue600 }]}>{subjectSummary}</Text>
          </Text>
        </View>
      ) : completedSubjectNames.length > 0 ? (
        <View style={[styles.recommendBox, dewdropStyle && { backgroundColor: dewColors.surfaceSky, borderColor: 'rgba(14, 165, 233, 0.28)' }]}>
          <Text style={styles.recommendText} numberOfLines={2}>
            {'Sẵn sàng kiểm tra: '}
            <Text style={[styles.recommendTopic, dewdropStyle && { color: dewColors.blue600 }]}>
              {completedSubjectNames.slice(0, 3).join(', ')}
              {completedSubjectNames.length > 3 ? ` +${completedSubjectNames.length - 3}` : ''}
            </Text>
          </Text>
        </View>
      ) : null}

      {dewdropStyle ? (
        <DewButton
          variant="primary"
          size="sm"
          fullWidth
          icon={<Target size={14} color="#FFFFFF" />}
          label={placementResult ? 'Đánh giá lại / Chọn môn' : 'Đánh giá kiến thức đã học'}
          onPress={onPress}
        />
      ) : (
        <Pressable
          onPress={onPress}
          style={({ pressed }) => [styles.placementBtn, pressed && styles.placementBtnPressed]}
          accessibilityRole="button"
        >
          <Target size={16} color="#0369A1" />
          <Text style={styles.placementBtnText}>
            {placementResult ? 'Đánh giá lại / Chọn môn' : 'Đánh giá kiến thức đã học'}
          </Text>
        </Pressable>
      )}
    </>
  );

  if (dewdropStyle) {
    return <DewCard accent="blue">{body}</DewCard>;
  }

  return <View style={styles.placementCard}>{body}</View>;
}

const styles = StyleSheet.create({
  placementCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    backgroundColor: '#F0F9FF',
    ...(Platform.OS === 'web'
      ? {
        backgroundImage:
          'linear-gradient(135deg, rgba(240,249,255,0.8) 0%, #FFFFFF 55%, rgba(238,242,255,0.7) 100%)',
      }
      : {}),
    padding: 16,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  } as never,
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  headerLeft: { flex: 1, minWidth: 0, gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flexShrink: 1, fontSize: 14, fontWeight: '900', color: '#0F172A' },
  subtitle: { fontSize: 11, fontWeight: '600', color: '#64748B', lineHeight: 16 },
  evaluatedBadge: {
    flexShrink: 0,
    borderRadius: 999,
    backgroundColor: '#E0F2FE',
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  evaluatedBadgeText: { fontSize: 10, fontWeight: '900', color: '#075985' },
  recommendBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0F2FE',
    backgroundColor: 'rgba(255,255,255,0.9)',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  recommendText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  recommendTopic: { fontWeight: '900', color: '#334155' },
  placementBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    backgroundColor: '#FFFFFF',
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  placementBtnPressed: { backgroundColor: '#F0F9FF' },
  placementBtnText: { fontSize: 12, fontWeight: '900', color: '#0369A1' },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  compactIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  compactCopyCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});
