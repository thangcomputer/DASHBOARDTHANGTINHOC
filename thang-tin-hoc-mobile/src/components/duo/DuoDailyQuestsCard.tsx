import { brandScale } from '../../theme/tokens';
import React, { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Flame, Gift, Sparkles, Target, Trophy, Video, Zap } from 'lucide-react-native';
import { DewCard } from '../giasutinhoc24h/DewCard';
import { playDewNotificationSound } from '../../utils/dewNotificationSounds';
import { triggerDewHaptic } from '../../utils/dewHaptics';
import { dailyPracticeApi } from '../../services/dailyPracticeApi';
import { useLanguage } from '../../i18n/LanguageContext';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
const QUEST_CHEST_PREFIX = 'dew_daily_quest_chests:';

function vnTodayDateKey() {
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export type QuestItem = {
  id: string;
  icon: 'lightning' | 'video' | 'flame' | 'target';
  title: string;
  current: number;
  target: number;
  unit: string;
  rewardXp?: number;
};

interface DuoDailyQuestsCardProps {
  quests?: QuestItem[];
  todayAnswers?: number;
  todayVideos?: number;
  todayXp?: number;
  claimedQuestIds?: string[];
  onQuestClaimed?: (res: unknown) => void;
  onOpenPractice?: () => void;
  isBrandStudent?: boolean;
  dewdropStyle?: boolean;
}

export function DuoDailyQuestsCard({
  quests,
  todayAnswers = 0,
  todayVideos = 0,
  todayXp = 0,
  claimedQuestIds,
  onQuestClaimed,
  onOpenPractice,
  isBrandStudent = false,
  dewdropStyle = false,
}: DuoDailyQuestsCardProps) {
  const { t } = useLanguage();
  const resolvedQuests: QuestItem[] = quests || [
    {
      id: 'quiz',
      icon: 'lightning',
      title: t('Luyện 10 câu', 'Practice 10 questions'),
      current: todayAnswers,
      target: 10,
      unit: 'câu',
      rewardXp: 20,
    },
    {
      id: 'video',
      icon: 'video',
      title: t('Xem 1 video', 'Watch 1 video'),
      current: todayVideos,
      target: 1,
      unit: 'video',
      rewardXp: 15,
    },
    {
      id: 'xp',
      icon: 'flame',
      title: t('Đạt 50 XP', 'Earn 50 XP'),
      current: Math.min(50, todayXp),
      target: 50,
      unit: 'XP',
      rewardXp: 25,
    },
  ];

  const completedCount = resolvedQuests.filter((q) => q.current >= q.target).length;
  const prevCompletedCountRef = useRef<number | null>(null);
  const todayKey = vnTodayDateKey();
  const [claimedIds, setClaimedIds] = useState<string[]>(() => (Array.isArray(claimedQuestIds) ? claimedQuestIds.map(String) : []));
  const [claimingId, setClaimingId] = useState<string>('');
  const [claimError, setClaimError] = useState<string>('');
  const [recentClaim, setRecentClaim] = useState<{ id: string; xp: number } | null>(null);
  const burstScale = useRef(new Animated.Value(0.85)).current;

  useEffect(() => {
    if (Array.isArray(claimedQuestIds)) {
      const next = claimedQuestIds.map(String);
      setClaimedIds(next);
      void AsyncStorage.setItem(`${QUEST_CHEST_PREFIX}${todayKey}`, JSON.stringify(next)).catch(() => {});
      return undefined;
    }
    let alive = true;
    void AsyncStorage.getItem(`${QUEST_CHEST_PREFIX}${todayKey}`)
      .then((raw) => {
        if (!alive) return;
        const parsed = raw ? JSON.parse(raw) : [];
        setClaimedIds(Array.isArray(parsed) ? parsed.map(String) : []);
      })
      .catch(() => {
        if (alive) setClaimedIds([]);
      });
    return () => { alive = false; };
  }, [claimedQuestIds, todayKey]);

  useEffect(() => {
    if (!recentClaim) return undefined;
    burstScale.setValue(0.85);
    Animated.spring(burstScale, {
      toValue: 1,
      friction: 5,
      tension: 150,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
    const timer = setTimeout(() => setRecentClaim(null), 2800);
    return () => clearTimeout(timer);
  }, [recentClaim, burstScale]);

  const claimQuestChest = async (quest: QuestItem) => {
    if (claimingId || claimedIds.includes(quest.id)) return;
    setClaimError('');
    setClaimingId(quest.id);
    try {
      const res = await dailyPracticeApi.claimDailyQuest(quest.id);
      const next = Array.isArray(res?.claimedDailyQuestIds)
        ? res.claimedDailyQuestIds.map(String)
        : [...new Set([...claimedIds, quest.id])];
      setClaimedIds(next);
      void AsyncStorage.setItem(`${QUEST_CHEST_PREFIX}${todayKey}`, JSON.stringify(next)).catch(() => {});
      const grantedXp = Number(res?.xp) || 0;
      if (grantedXp > 0) {
        setRecentClaim({ id: quest.id, xp: grantedXp });
        void playDewNotificationSound();
        triggerDewHaptic('complete');
      }
      onQuestClaimed?.(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setClaimError(msg || 'Chưa thể mở rương lúc này. Vui lòng thử lại.');
    } finally {
      setClaimingId('');
    }
  };

  const allQuestsClaimed = resolvedQuests.length > 0
    && resolvedQuests.every((q) => q.current >= q.target && claimedIds.includes(q.id));

  useEffect(() => {
    if (!dewdropStyle) {
      prevCompletedCountRef.current = null;
      return;
    }
    if (prevCompletedCountRef.current !== null && completedCount > prevCompletedCountRef.current) {
      void playDewNotificationSound();
    }
    prevCompletedCountRef.current = completedCount;
  }, [completedCount, dewdropStyle]);

  const content = (
    <>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <View style={[styles.targetIconBox, isBrandStudent && { backgroundColor: '#F1F5F9', borderColor: '#E2E8F0' }]}>
            <Target size={18} color="#334155" />
          </View>
          <Text style={styles.cardTitle}>{t('Nhiệm vụ hôm nay', 'Daily Quests')}</Text>
        </View>
        <View style={[styles.statusBadge, (isBrandStudent || dewdropStyle) && { backgroundColor: '#F1F5F9' }]}>
          <Text style={[styles.statusText, (isBrandStudent || dewdropStyle) && { color: '#334155' }]}>{t(`${completedCount}/${resolvedQuests.length} xong`, `${completedCount}/${resolvedQuests.length} done`)}</Text>
        </View>
      </View>

      <View style={styles.questsList}>
        {recentClaim ? (
          <Animated.View style={[styles.chestBurstBanner, { transform: [{ scale: burstScale }] }]}>
            <Sparkles size={14} color="#B45309" />
            <Text style={styles.chestBurstText}>{`Đã cộng +${recentClaim.xp} XP học tập!`}</Text>
          </Animated.View>
        ) : null}
        {claimError ? (
          <View style={styles.claimErrorBanner}>
            <Text style={styles.claimErrorText}>{claimError}</Text>
          </View>
        ) : null}

        {resolvedQuests.map((quest) => {
          const isDone = quest.current >= quest.target;
          const isClaimed = isDone && claimedIds.includes(quest.id);
          const isClaiming = claimingId === quest.id;
          const canClaim = isDone && !isClaimed;
          const pct = Math.min(100, Math.round((quest.current / quest.target) * 100));

          return (
            <Pressable
              key={quest.id}
              disabled={Boolean(claimingId)}
              onPress={() => {
                if (canClaim) {
                  void claimQuestChest(quest);
                } else {
                  onOpenPractice?.();
                }
              }}
              style={[
                styles.questRow,
                styles.dewQuestRow,
                canClaim && styles.questRowClaimable,
                isClaimed && { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
                Boolean(claimingId) && { opacity: 0.7 },
              ]}
              accessibilityRole="button"
            >
              <View style={[styles.questIconBox, isDone ? styles.iconBoxDone : styles.iconBoxNormal]}>
                {quest.icon === 'lightning' ? (
                  <Zap size={16} color="#D97706" fill="#F59E0B" />
                ) : quest.icon === 'video' ? (
                  <Video size={16} color="#2563EB" />
                ) : (
                  <Flame size={16} color="#EA580C" fill="#FB923C" />
                )}
              </View>

              <View style={styles.questContentCol}>
                <View style={styles.questTitleRow}>
                  <Text style={[styles.questTitle, isDone && { color: '#166534' }]} numberOfLines={2}>
                    {quest.title}
                  </Text>
                  <Text style={styles.questCountText}>{`${Math.min(quest.current, quest.target)}/${quest.target}`}</Text>
                </View>

                {/* Progress bar */}
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, isDone ? { backgroundColor: '#16A34A' } : { backgroundColor: brandScale[600] }, { width: `${pct}%` }]} />
                </View>
              </View>

              {/* Reward / Chest pill */}
              <View style={[styles.rewardPill, canClaim && styles.rewardPillClaimable, isClaimed && { backgroundColor: '#DCFCE7' }]}>
                <Gift size={14} color={canClaim ? '#78350F' : isClaimed ? '#16A34A' : '#D97706'} />
                {quest.rewardXp ? (
                  <Text style={[styles.rewardText, canClaim && styles.rewardTextClaimable, isClaimed && { color: '#15803D' }]}>
                    {isClaiming ? 'Đang nhận...' : canClaim ? `Mở rương +${quest.rewardXp}` : isClaimed ? `Đã nhận +${quest.rewardXp}` : `+${quest.rewardXp}`}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          );
        })}

        {allQuestsClaimed ? (
          <View style={styles.allDoneBanner}>
            <Trophy size={14} color="#F59E0B" />
            <Text style={styles.allDoneText}>Hoàn thành 3/3 Nhiệm vụ hôm nay!</Text>
          </View>
        ) : null}
      </View>
    </>
  );

  return <DewCard accent="emerald">{content}</DewCard>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 9,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  targetIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#0F172A',
  },
  statusBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#475569',
  },
  questsList: {
    gap: 7,
  },
  questRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 8,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  questRowDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#DCFCE7',
  },
  questIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxNormal: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconBoxDone: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  questContentCol: {
    flex: 1,
    gap: 5,
  },
  questTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  questTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1E293B',
    flex: 1,
  },
  questTitleDone: {
    color: '#15803D',
  },
  questCountText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#64748B',
    marginLeft: 6,
  },
  barTrack: {
    height: 7,
    backgroundColor: '#E2E8F0',
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  barFillActive: {
    backgroundColor: '#F59E0B',
  },
  barFillDone: {
    backgroundColor: '#22C55E',
  },
  rewardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  rewardPillDone: {
    backgroundColor: '#DCFCE7',
  },
  rewardText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#92400E',
  },
  rewardTextDone: {
    color: '#166534',
  },
  dewQuestRow: {
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderColor: 'rgba(226, 232, 240, 0.9)',
  },
  questRowClaimable: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  rewardPillClaimable: {
    backgroundColor: '#FDE047',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  rewardTextClaimable: {
    color: '#78350F',
    fontWeight: '900',
  },
  chestBurstBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE047',
  },
  chestBurstText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#78350F',
  },
  claimErrorBanner: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  claimErrorText: {
    fontSize: 12,
    fontWeight: '700',
    color: brandScale[700],
  },
  allDoneBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  allDoneText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#166534',
  },
});
