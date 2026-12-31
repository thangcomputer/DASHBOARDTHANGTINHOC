import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Brain, RotateCcw, Target } from 'lucide-react-native';
import { CtaArrowBadge } from '../ui/CtaArrowBadge';
import type { DpSpacedRepetitionSummary } from '../../services/dailyPracticeApi';
import { dewBadges, dewColors } from '../../theme/giaSuTinHoc24hTokens';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { DewCard } from '../giasutinhoc24h/DewCard';
import type { PlacementResult } from './PlacementTestModal';

type SpacedReviewCardProps = {
  spaced?: DpSpacedRepetitionSummary | null;
  starting?: boolean;
  dewdropStyle?: boolean;
  compact?: boolean;
  onStart: () => void;
};

/** Thẻ Ôn tập ngắt quãng 1-3-7 ngày - đồng bộ Web DailyPracticePage. */
export function SpacedReviewCard({ spaced, starting = false, dewdropStyle = true, compact = false, onStart }: SpacedReviewCardProps) {
  const dueCount = Number(spaced?.dueCount) || 0;
  const totalQueued = Number(spaced?.totalQueued) || 0;
  const rewardXp = Number(spaced?.rewardXp) || 15;
  const nextDueDay = spaced?.nextDueDay || '';
  const disabled = starting || totalQueued === 0;

  const badgeText = dueCount > 0
    ? `${dueCount} câu đến hạn`
    : totalQueued > 0
      ? `${totalQueued} câu chờ lịch`
      : 'Sạch lỗi';

  const bodyText = totalQueued > 0
    ? dueCount > 0
      ? `Bạn có ${dueCount} câu từng làm sai đã tới lịch nhắc lại hôm nay (tổng ${totalQueued} câu đang theo dõi).`
      : `Chưa có câu đến hạn hôm nay (${totalQueued} câu sẽ nhắc lại${nextDueDay ? ` từ ${nextDueDay}` : ''}). Bạn vẫn có thể ôn sớm ngay!`
    : 'Các câu bạn làm sai trong quá trình luyện tập sẽ tự động vào đây để nhắc ôn sau 1, 3 và 7 ngày.';

  const showCompactArrow = dueCount === 0 && totalQueued > 0 && dewdropStyle && compact;
  const ctaText = dueCount > 0
    ? `Ôn tập ngay (${Math.min(10, totalQueued)} câu)`
    : totalQueued > 0
      ? (dewdropStyle && compact ? 'Ôn sớm ngay' : 'Ôn sớm hàng đợi')
      : 'Chưa có câu cần ôn';

  if (dewdropStyle && compact && totalQueued === 0) {
    return (
      <DewCard contentStyle={styles.compactRow}>
        <View style={[styles.compactIconBadge, { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }]}>
          <Brain size={16} color="#16A34A" />
        </View>
        <View style={styles.compactCopyCol}>
          <Text style={styles.title} numberOfLines={1}>Ôn tập ngắt quãng</Text>
          <Text style={styles.subtitle} numberOfLines={1}>{`Chu kỳ 1–3–7 ngày · +${rewardXp} XP`}</Text>
        </View>
        <View style={[styles.badge, styles.dewBadgeClean]}>
          <Text style={[styles.badgeText, styles.dewBadgeTextClean]}>Sạch lỗi</Text>
        </View>
      </DewCard>
    );
  }

  if (dewdropStyle && compact && totalQueued > 0) {
    return (
      <DewCard accent="emerald" contentStyle={{ padding: 14, gap: 10 }}>
        <View style={styles.headerRow}>
          <View style={styles.headerLeft}>
            <View style={styles.titleRow}>
              <Brain size={16} color={dewColors.primary600} />
              <Text style={styles.title}>Ôn tập ngắt quãng</Text>
            </View>
          </View>
          <View
            style={[
              styles.badge,
              dueCount > 0
                ? styles.badgeDue
                : { backgroundColor: dewBadges.amber.bg, borderColor: dewBadges.amber.border },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                dueCount > 0 ? styles.badgeTextDue : { color: dewBadges.amber.text },
              ]}
            >
              {badgeText}
            </Text>
          </View>
        </View>
        <Text style={styles.desc} numberOfLines={1}>{bodyText}</Text>
        <DewButton
          variant="primary"
          size="xs"
          fullWidth
          disabled={disabled}
          loading={starting}
          icon={<RotateCcw size={14} color={disabled ? '#94A3B8' : '#FFFFFF'} />}
          rightIcon={showCompactArrow ? <CtaArrowBadge size="xs" /> : undefined}
          label={ctaText}
          onPress={onStart}
        />
      </DewCard>
    );
  }

  const body = (
    <>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={styles.titleRow}>
            <Brain size={16} color="#16A34A" />
            <Text style={styles.title}>Ôn tập ngắt quãng</Text>
          </View>
          <Text style={styles.subtitle}>
            {`Chu kỳ 1–3–7 ngày · +${rewardXp} XP`}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            dueCount > 0
              ? styles.badgeDue
              : totalQueued > 0
                ? (dewdropStyle ? { backgroundColor: dewBadges.amber.bg, borderColor: dewBadges.amber.border } : styles.badgeQueued)
                : (dewdropStyle ? styles.dewBadgeClean : styles.badgeClean),
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              dueCount > 0
                ? styles.badgeTextDue
                : totalQueued > 0
                  ? (dewdropStyle ? { color: dewBadges.amber.text } : styles.badgeTextQueued)
                  : (dewdropStyle ? styles.dewBadgeTextClean : styles.badgeTextClean),
            ]}
          >
            {badgeText}
          </Text>
        </View>
      </View>

      {(!dewdropStyle || totalQueued > 0) ? (
        <Text style={styles.desc}>{bodyText}</Text>
      ) : null}

      {dewdropStyle ? (
        <DewButton
          variant="primary"
          size="sm"
          fullWidth
          disabled={disabled}
          loading={starting}
          icon={<RotateCcw size={14} color={disabled ? '#94A3B8' : '#FFFFFF'} />}
          label={ctaText}
          onPress={onStart}
        />
      ) : (
        <Pressable
          disabled={disabled}
          onPress={onStart}
          style={({ pressed }) => [
            styles.spacedBtn,
            disabled && styles.spacedBtnDisabled,
            pressed && !disabled && styles.spacedBtnPressed,
          ]}
          accessibilityRole="button"
          accessibilityState={{ disabled }}
        >
          <RotateCcw size={16} color="#FFFFFF" />
          <Text style={styles.spacedBtnText}>{ctaText}</Text>
        </Pressable>
      )}
    </>
  );

  if (dewdropStyle) {
    return <DewCard accent="emerald">{body}</DewCard>;
  }

  return <View style={styles.spacedCard}>{body}</View>;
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
  spacedCard: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    ...(Platform.OS === 'web'
      ? {
        backgroundImage:
          'linear-gradient(135deg, rgba(236,253,245,0.78) 0%, #FFFFFF 55%, rgba(240,253,250,0.7) 100%)',
      }
      : {}),
    padding: 16,
    gap: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  } as never,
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
  badge: { flexShrink: 0, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeDue: { backgroundColor: '#F1F5F9' },
  badgeQueued: { backgroundColor: '#FEF3C7' },
  badgeClean: { backgroundColor: '#F1F5F9' },
  dewBadgeClean: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  badgeText: { fontSize: 11, fontWeight: '900' },
  badgeTextDue: { color: '#FFFFFF' },
  badgeTextQueued: { color: '#92400E' },
  badgeTextClean: { color: '#64748B' },
  dewBadgeTextClean: { color: '#334155' },
  desc: { fontSize: 12, lineHeight: 18, fontWeight: '500', color: '#475569' },
  spacedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 9999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.34)',
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  spacedBtnDisabled: { opacity: 0.5 },
  spacedBtnPressed: { opacity: 0.88, transform: [{ translateY: 1 }] },
  spacedBtnText: { fontSize: 13, fontWeight: '900', color: '#FFFFFF' },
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
