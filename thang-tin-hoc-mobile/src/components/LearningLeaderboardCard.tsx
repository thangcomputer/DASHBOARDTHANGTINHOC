import { brandScale } from '../theme/tokens';
import React, { useCallback, useEffect, useState } from 'react';
import { fixedColor } from '../theme/darkAdapt';
import { DeviceEventEmitter, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowRight, Clock, Crown, Trophy } from 'lucide-react-native';
import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import type { AppStackParamList } from '../navigation/types';
import { getMobileImageSource } from '../services/apiClient';
import { DAILY_PRACTICE_STATS_EVENT } from '../services/dailyPracticeApi';
import {
  LEARNING_GOAL_CHANGED_EVENT,
  formatStudyMinutes,
  getLearningLeaderboard,
  type LearningLeaderboard,
} from '../services/learningGoalApi';
import { formatWeeklyLeagueCountdown, getLeagueZoneDividers } from '../../../shared/dailyPractice/weeklyLeague.mjs';
import { RankBadgeIcon } from './giasutinhoc24h/RankBadgeIcon';
import { DewButton } from './giasutinhoc24h/DewButton';
import { useLanguage } from '../i18n/LanguageContext';

const LEAGUE_TIERS = [
  { key: 'bronze', name: 'Đồng', minMinutes: 0 },
  { key: 'silver', name: 'Bạc', minMinutes: 60 },
  { key: 'gold', name: 'Vàng', minMinutes: 120 },
  { key: 'platinum', name: 'Bạch kim', minMinutes: 210 },
  { key: 'diamond', name: 'Kim cương', minMinutes: 300 },
] as const;

const AVATAR_COLORS = ['#F97316', '#3B82F6', '#22C55E', '#8B5CF6'];

type LeagueTier = (typeof LEAGUE_TIERS)[number];

function PodiumOneSvg({ size = 34 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 36 36" fill="none">
      <Path
        d="M12 11.5L14.5 15L18 10L21.5 15L24 11.5L22.8 17H13.2L12 11.5Z"
        fill="#FBBF24"
        stroke="#D97706"
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      <Rect x={13} y={19} width={10} height={11} rx={2} fill="#FEF3C7" stroke="#D97706" strokeWidth={1.5} />
      <Rect x={4} y={24} width={9} height={6} rx={1.5} fill="#FDE68A" stroke="#D97706" strokeWidth={1.5} />
      <Rect x={23} y={22} width={9} height={8} rx={1.5} fill="#FDE68A" stroke="#D97706" strokeWidth={1.5} />
      <SvgText x={18} y={27} textAnchor="middle" fill="#B45309" fontSize={8} fontWeight="800">
        1
      </SvgText>
    </Svg>
  );
}

function leagueForRow(row?: { rank?: number | null; minutes?: number | null; goalDays?: number | null } | null): LeagueTier {
  const mins = Number(row?.minutes) || 0;
  const days = Number(row?.goalDays) || 0;
  if (row?.rank === 1 && mins >= 60) return LEAGUE_TIERS[4];
  if (mins >= 300 || days >= 6) return LEAGUE_TIERS[4];
  if (mins >= 210 || days >= 5) return LEAGUE_TIERS[3];
  if (mins >= 120 || days >= 3) return LEAGUE_TIERS[2];
  if (mins >= 60 || days >= 2) return LEAGUE_TIERS[1];
  return LEAGUE_TIERS[0];
}

function formatWeekDay(key: string) {
  const [, month, day] = String(key || '').split('-');
  return day && month ? `${day}/${month}` : '';
}

function gapMessage(me: LearningLeaderboard['me']) {
  if (!me?.rank) return '';
  if (me.rank === 1) return 'Bạn đang dẫn đầu tuần này - giữ vững phong độ nhé!';
  const ahead = me.ahead;
  if (!ahead) return '';
  if (ahead.goalDays > me.goalDays) {
    return `Đạt thêm ${ahead.goalDays - me.goalDays} ngày mục tiêu để vượt #${ahead.rank}.`;
  }
  return `Học thêm ${formatStudyMinutes(ahead.minutes - me.minutes + 1)} để vượt #${ahead.rank}.`;
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <View style={[styles.rank, styles.rankGold]}>
        <Crown size={14} color={fixedColor('#451A03')} />
      </View>
    );
  }
  if (rank === 2) {
    return (
      <View style={[styles.rank, styles.rankSilver]}>
        <Text style={styles.rankDarkText}>#2</Text>
      </View>
    );
  }
  if (rank === 3) {
    return (
      <View style={[styles.rank, styles.rankBronze]}>
        <Text style={[styles.rankDarkText, { color: fixedColor('#1E293B') }]}>#3</Text>
      </View>
    );
  }
  return (
    <View style={[styles.rank, styles.rankPlain]}>
      <Text style={styles.rankPlainText}>{`#${rank}`}</Text>
    </View>
  );
}

function Avatar({ name, avatar, index = 0 }: { name: string; avatar: string; index?: number }) {
  const [failed, setFailed] = useState(false);
  const initial = String(name || '?').trim().split(/\s+/).pop()?.[0]?.toUpperCase() || '?';
  if (avatar && !failed) {
    return <Image source={getMobileImageSource(avatar)} onError={() => setFailed(true)} style={styles.avatar} />;
  }
  return (
    <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: AVATAR_COLORS[index % AVATAR_COLORS.length] }]}>
      <Text style={styles.avatarText}>{initial}</Text>
    </View>
  );
}

/** Bảng xếp hạng tuần - bố cục dọc gọn gàng, đồng bộ 100% huy hiệu cúp SVG cho cả GiaSuTinHoc24h và Học viên Trung tâm. */
export function LearningLeaderboardCard({
  isBrandStudent: _isBrandStudent = false,
  dewdropStyle: _dewdropStyle = false,
  compact = false,
}: {
  isBrandStudent?: boolean;
  dewdropStyle?: boolean;
  compact?: boolean;
}) {
  const { t, tr } = useLanguage();
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [data, setData] = useState<LearningLeaderboard | null>(null);
  const [error, setError] = useState('');
  const [countdown, setCountdown] = useState(() => formatWeeklyLeagueCountdown());

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(formatWeeklyLeagueCountdown());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const load = useCallback(() => {
    getLearningLeaderboard()
      .then((next) => { setData(next); setError(''); })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Không tải được bảng xếp hạng'));
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    const goalSub = DeviceEventEmitter.addListener(LEARNING_GOAL_CHANGED_EVENT, load);
    const statsSub = DeviceEventEmitter.addListener(DAILY_PRACTICE_STATS_EVENT, load);
    return () => {
      goalSub.remove();
      statsSub.remove();
    };
  }, [load]);

  const me = data?.me;
  const top = data?.top || [];
  const visibleTop = compact ? top.slice(0, 5) : top;
  const zoneDividers = getLeagueZoneDividers(visibleTop.length);
  const meInTop = top.some((row) => row.isMe);
  const myLeague = leagueForRow(me);
  const myTierIdx = Math.max(0, LEAGUE_TIERS.findIndex((t) => t.key === myLeague.key));
  const nextTierIdx = Math.min(LEAGUE_TIERS.length - 1, myTierIdx + 1);
  const nextLeague = LEAGUE_TIERS[nextTierIdx];
  const myMinutes = Number(me?.minutes) || 0;
  const nextTargetMinutes = nextLeague.minMinutes || 60;
  const progressPct = myLeague.key === 'diamond'
    ? 100
    : Math.min(100, Math.round((myMinutes / Math.max(1, nextTargetMinutes)) * 100));

  const subtitle = data
    ? t(`${formatWeekDay(data.weekStart)} – ${formatWeekDay(data.weekEnd)} · ${data.participants > 0 ? `${data.participants} học viên` : 'Tuần mới'}`,
      `${formatWeekDay(data.weekStart)} – ${formatWeekDay(data.weekEnd)} · ${data.participants > 0 ? `${data.participants} students` : 'New week'}`)
    : t('Đang tải…', 'Loading…');

  const progressLabel = myLeague.key === 'diamond'
    ? t('Hạng tối đa', 'Maximum rank')
    : t(`Lên ${nextLeague.name}: ${myMinutes}/${nextTargetMinutes}p`, `To ${tr(nextLeague.name)}: ${myMinutes}/${nextTargetMinutes}m`);

  const footerNotice = (() => {
    if (!data || !top.length || !me) return '';
    if (!me.hasGoal) return 'Đặt mục tiêu học tập để ghi nhận thứ hạng tuần này.';
    if (!me.rank) return 'Hoàn thành 1 bài học để góp mặt trên bảng xếp hạng tuần này.';
    if (meInTop) return gapMessage(me);
    return `Hạng của bạn: #${me.rank} (${me.goalDays} ngày đạt · ${formatStudyMinutes(me.minutes)})${gapMessage(me) ? ` - ${gapMessage(me)}` : ''}`;
  })();

  const handleStartLearning = () => {
    navigation.navigate('DailyPractice');
  };

  return (
    <View style={styles.card}>
      {/* ── Phần đầu thẻ ── */}
      <View style={styles.headRow}>
        <View style={styles.headLeft}>
          <View style={styles.trophyBox}>
            <Trophy size={20} color="#FFFFFF" />
          </View>
          <View style={styles.flex}>
            <Text numberOfLines={2} style={styles.title}>{t('Bảng xếp hạng tuần', 'Weekly Leaderboard')}</Text>
            <View style={styles.metaCountdownRow}>
              <Text numberOfLines={2} style={styles.meta}>{subtitle}</Text>
              <View style={[styles.countdownPill, countdown.urgent && styles.countdownPillUrgent]}>
                <Clock size={10} color={countdown.urgent ? '#BE123C' : '#475569'} />
                <Text style={[styles.countdownText, countdown.urgent && styles.countdownTextUrgent]}>
                  {tr(countdown.label)}
                </Text>
              </View>
            </View>
          </View>
        </View>
        <View style={styles.leagueBadge}>
          <RankBadgeIcon tier={myLeague.key} size={16} active />
          <Text style={styles.leagueBadgeText}>
            {t(`Hạng ${myLeague.name}`, `${({
              Đồng: 'Bronze',
              Bạc: 'Silver',
              Vàng: 'Gold',
              'Bạch kim': 'Platinum',
              'Kim cương': 'Diamond',
            } as Record<string, string>)[myLeague.name] || myLeague.name} League`)}
          </Text>
        </View>
      </View>

      {/* ── Lộ trình 5 hạng & tiến độ lên hạng (huy hiệu SVG Đồng/Bạc/Vàng/Bạch kim/Kim cương) ── */}
      <View style={styles.tierSection}>
        <View style={styles.dewTierRow}>
          {LEAGUE_TIERS.map((tier, idx) => {
            const isCurrent = tier.key === myLeague.key;
            const isPassed = idx < myTierIdx;
            const isLocked = idx > myTierIdx;
            return (
              <React.Fragment key={tier.key}>
                <View style={styles.dewTierItem}>
                  <View style={[styles.dewTierSlotWrap, isLocked && styles.dewTierLocked]}>
                    <View
                      style={[
                        styles.dewTierSlot,
                        isCurrent && styles.dewTierSlotActive,
                      ]}
                    >
                      <RankBadgeIcon tier={tier.key} size={32} active={isCurrent} />
                    </View>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.dewTierLabel,
                      isCurrent
                        ? styles.dewTierLabelActive
                        : isPassed
                          ? styles.dewTierLabelPassed
                          : styles.dewTierLabelLocked,
                    ]}
                  >
                    {t(tier.name, ({ Đồng: 'Bronze', Bạc: 'Silver', Vàng: 'Gold', 'Bạch kim': 'Platinum', 'Kim cương': 'Diamond' } as Record<string, string>)[tier.name] || tier.name)}
                  </Text>
                </View>
                {idx < LEAGUE_TIERS.length - 1 ? (
                  <View style={styles.dewConnectorWrap}>
                    {idx < myTierIdx ? (
                      <View style={styles.dewConnectorSolid} />
                    ) : (
                      <Svg width="100%" height={2}>
                        <Line
                          x1="0"
                          y1="1"
                          x2="100%"
                          y2="1"
                          stroke="#CBD5E1"
                          strokeWidth={2}
                          strokeDasharray="4,3"
                          strokeLinecap="round"
                        />
                      </Svg>
                    )}
                  </View>
                ) : null}
              </React.Fragment>
            );
          })}
        </View>

        <View style={styles.progressRow}>
          <Text style={styles.progressLabel}>{progressLabel}</Text>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: brandScale[600], width: `${progressPct}%` },
              ]}
            />
          </View>
        </View>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {/* ── Thân thẻ: Đầu tuần (trống) hoặc Đã có học viên ── */}
      {data && !top.length ? (
        <View style={styles.emptyBox}>
          <PodiumOneSvg size={32} />
          <Text style={styles.emptyTitle}>Vị trí Top 1 tuần này đang trống</Text>
          <Text style={styles.emptyDesc}>Học ngay 1 bài để trở thành người dẫn đầu tuần này.</Text>
          <DewButton
            variant="primary"
            size="sm"
            label="Vào học ngay"
            rightIcon={<ArrowRight size={14} color="#FFFFFF" />}
            onPress={handleStartLearning}
            style={{ marginTop: 12 }}
          />
        </View>
      ) : (
        <View style={styles.list}>
          {visibleTop.map((row, index) => (
            <React.Fragment key={`${row.rank}-${row.name}`}>
              {zoneDividers.demoteBeforeIndex === index ? (
                <View style={styles.zoneDividerRow}>
                  <View style={[styles.zoneDividerLine, styles.zoneDividerLineDanger]} />
                  <Text style={styles.zoneDividerTextDanger}>▼ Vùng cần giữ hạng</Text>
                  <View style={[styles.zoneDividerLine, styles.zoneDividerLineDanger]} />
                </View>
              ) : null}
              <View
                style={[styles.row, row.isMe ? styles.rowMe : styles.rowOther]}
              >
                <View style={styles.rowLeft}>
                  <RankBadge rank={row.rank} />
                  <Avatar name={row.name} avatar={row.avatar} index={index} />
                  <View style={styles.nameWrap}>
                    <Text numberOfLines={1} style={styles.name}>{row.name}</Text>
                    {row.isMe ? (
                      <View style={styles.meBadge}>
                        <Text style={styles.meBadgeText}>Bạn</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <Text style={styles.rowRight}>
                  {`${formatStudyMinutes(row.minutes)} · ${row.goalDays}/${data?.daysSoFar || 7} ngày`}
                </Text>
              </View>
              {zoneDividers.promoteAfterIndex === index ? (
                <View style={styles.zoneDividerRow}>
                  <View style={[styles.zoneDividerLine, styles.zoneDividerLinePromote]} />
                  <Text style={styles.zoneDividerTextPromote}>
                    {`▲ Vùng thăng hạng (Top ${zoneDividers.promoteCount})`}
                  </Text>
                  <View style={[styles.zoneDividerLine, styles.zoneDividerLinePromote]} />
                </View>
              ) : null}
            </React.Fragment>
          ))}
        </View>
      )}

      {footerNotice ? (
        <View style={styles.footer}>
          <Text style={styles.footerText}>{tr(footerNotice)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    padding: 16,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  trophyBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F59E0B',
    backgroundImage: 'linear-gradient(180deg, #FBBF24 0%, #D97706 100%)',
  } as never,
  title: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  meta: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  leagueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: 'rgba(253, 230, 138, 0.85)',
    flexShrink: 0,
  },
  leagueBadgeText: {
    color: '#92400E',
    fontSize: 11,
    fontWeight: '600',
  },
  tierSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  tierItem: {
    alignItems: 'center',
    minWidth: 0,
  },
  tierCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierLabel: {
    marginTop: 4,
    fontSize: 10,
    fontWeight: '500',
    color: '#64748B',
  },
  tierLabelActive: {
    fontWeight: '700',
    color: '#0F172A',
  },
  tierChevron: {
    marginTop: -12,
  },
  dewTierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  dewTierItem: {
    alignItems: 'center',
    flexShrink: 0,
  },
  dewTierLocked: {
    opacity: 0.75,
  },
  dewTierSlotWrap: {
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewTierSlot: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dewTierSlotActive: {
    width: 42,
    height: 42,
    borderRadius: 21,
    padding: 2,
    borderWidth: 2,
    borderColor: 'rgba(251, 191, 36, 0.85)',
    backgroundColor: 'rgba(255, 251, 235, 0.65)',
    shadowColor: '#F59E0B',
    shadowOpacity: 0.28,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  dewTierLabel: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '600',
  },
  dewTierLabelActive: {
    fontWeight: '700',
    color: '#0F172A',
  },
  dewTierLabelPassed: {
    color: '#334155',
  },
  dewTierLabelLocked: {
    color: '#64748B',
  },
  dewConnectorWrap: {
    flex: 1,
    maxWidth: 36,
    minWidth: 6,
    height: 2,
    marginBottom: 20,
    justifyContent: 'center',
  },
  dewConnectorSolid: {
    height: 2,
    borderRadius: 999,
    backgroundColor: '#F59E0B',
  },
  progressRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: brandScale[600],
  },
  error: {
    marginTop: 10,
    color: '#92400E',
    backgroundColor: '#FFFBEB',
    fontSize: 12,
    fontWeight: '600',
    padding: 8,
    borderRadius: 10,
  },
  emptyBox: {
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 16,
    paddingVertical: 16,
    alignItems: 'center',
  },
  emptyTitle: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptyDesc: {
    marginTop: 4,
    fontSize: 12,
    color: '#475569',
    textAlign: 'center',
  },
  emptyCta: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: brandScale[600],
  },
  emptyCtaText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  list: {
    marginTop: 14,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  rowMe: {
    backgroundColor: 'rgba(240, 253, 244, 0.9)',
    borderColor: '#86EFAC',
  },
  rowOther: {
    backgroundColor: 'rgba(248, 250, 252, 0.65)',
    borderColor: '#F1F5F9',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    minWidth: 0,
  },
  rank: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rankGold: { backgroundColor: '#FBBF24' },
  rankSilver: { backgroundColor: '#CBD5E1' },
  rankBronze: { backgroundColor: '#FDBA74' },
  rankPlain: { backgroundColor: '#F1F5F9' },
  rankDarkText: { color: '#1E293B', fontSize: 10, fontWeight: '800' },
  rankPlainText: { color: '#64748B', fontSize: 10, fontWeight: '700' },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    flexShrink: 0,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  nameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  name: {
    flexShrink: 1,
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
  },
  meBadge: {
    backgroundColor: brandScale[600],
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 2,
    flexShrink: 0,
  },
  meBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '600',
  },
  rowRight: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 0,
  },
  footer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerText: {
    color: '#64748B',
    fontSize: 12,
    lineHeight: 17,
  },
  metaCountdownRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  countdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  countdownPillUrgent: {
    backgroundColor: '#F8FAFC',
  },
  countdownText: {
    color: '#475569',
    fontSize: 10,
    fontWeight: '700',
  },
  countdownTextUrgent: {
    color: '#BE123C',
  },
  zoneDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  zoneDividerLine: {
    flex: 1,
    height: 1,
  },
  zoneDividerLinePromote: {
    backgroundColor: '#F1F5F9',
  },
  zoneDividerLineDanger: {
    backgroundColor: '#FECDD3',
  },
  zoneDividerTextPromote: {
    color: '#0F172A',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  zoneDividerTextDanger: {
    color: '#BE123C',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
});
