import React, { useRef } from 'react';
import { StyleSheet, Text, View, type HostInstance } from 'react-native';
import { Clock, Play } from 'lucide-react-native';
import { DewButton } from '../giasutinhoc24h/DewButton';
import { launchDropletRocket } from '../DropletRocketHost';
import { formatLmsTimestamp } from '../../utils/resumeLearning';

interface ContinueCardProps {
  kindLabel: string;
  title: string;
  meta: string;
  atSec?: number;
  progressPct?: number | null;
  buttonLabel: string;
  onPress: () => void;
}

/** Thẻ "Học tiếp": nút chính duy nhất của Trang chủ, bấm là vào thẳng phần đang học. */
export function ContinueCard({ kindLabel, title, meta, atSec = 0, progressPct = null, buttonLabel, onPress }: ContinueCardProps) {
  const buttonRef = useRef<HostInstance>(null);
  const pct = progressPct == null ? null : Math.max(0, Math.min(100, Math.round(progressPct)));
  return (
    <View style={styles.card}>
      <Text style={styles.kind} numberOfLines={1}>{kindLabel}</Text>
      <Text style={styles.title} numberOfLines={2}>{title}</Text>
      <Text style={styles.meta} numberOfLines={1}>{meta}</Text>
      {atSec > 0 ? (
        <View style={styles.timeRow}>
          <Clock size={12} color="#475569" />
          <Text style={styles.meta}>{`Đang xem tại ${formatLmsTimestamp(atSec)}`}</Text>
        </View>
      ) : null}
      {pct != null ? (
        <View style={styles.progressRow}>
          <View style={styles.track}><View style={[styles.fill, { width: `${pct}%` }]} /></View>
          <Text style={styles.pct}>{`${pct}%`}</Text>
        </View>
      ) : null}
      <View ref={buttonRef} collapsable={false}>
        <DewButton
          variant="primary"
          size="lg"
          fullWidth
          icon={<Play size={18} color="#FFFFFF" fill="#FFFFFF" />}
          label={buttonLabel}
          onPress={() => launchDropletRocket(buttonRef.current, onPress)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 18, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#FFFFFF', padding: 16, gap: 6 },
  kind: { fontSize: 12, fontWeight: '700', color: '#64748B' },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '900', color: '#0F172A' },
  meta: { fontSize: 13, fontWeight: '600', color: '#475569' },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  track: { flex: 1, height: 8, borderRadius: 99, backgroundColor: '#E2E8F0', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 99, backgroundColor: '#C62828' },
  pct: { fontSize: 12, fontWeight: '800', color: '#334155' },
});
