import { brandScale } from '../theme/tokens';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Music, Sparkles, type LucideIcon } from 'lucide-react-native';
import { EFFECT_VOLUME_LEVELS } from '../../../shared/feedback/effectVolume.mjs';
import {
  getEffectVolume,
  getMobileSoundEnabled,
  setEffectVolume,
  setMobileSoundEnabled,
  subscribeToEffectVolume,
  subscribeToMobileSoundPreference,
} from '../services/soundPreferences';
import { useAppTheme } from '../theme/ThemeContext';
import { getSelectedNotifSoundId, playDewNotificationSound } from '../utils/dewNotificationSounds';
import { deviceReducesMotion, setReduceMotionChosen, useReducedMotion } from '../i18n/reactNativeMotion';

function PreferenceSwitchRow({ icon: Icon, title, description, value, disabled = false, onChange }: {
  icon: LucideIcon;
  title: string;
  description: string;
  value: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}) {
  const { isDark } = useAppTheme();
  return (
    <View style={styles.row}>
      <View style={[styles.iconBox, isDark && styles.iconBoxDark]}>
        <Icon size={16} color={isDark ? '#E2E8F0' : '#334155'} />
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, isDark && styles.titleDark]}>{title}</Text>
        <Text style={[styles.description, isDark && styles.descriptionDark]}>{description}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
        thumbColor={value ? '#C62828' : '#FFFFFF'}
        {...(Platform.OS === 'web' ? ({ activeThumbColor: brandScale[600] } as Record<string, string>) : {})}
      />
    </View>
  );
}

/** Tắt/bật âm và âm lượng hiệu ứng; độc lập với công tắc rung. */
export function EffectSoundRow() {
  const { isDark } = useAppTheme();
  const [enabled, setEnabled] = useState(true);
  const [volume, setVolume] = useState(getEffectVolume);

  useEffect(() => {
    let active = true;
    getMobileSoundEnabled().then((next) => { if (active) setEnabled(next); }).catch(() => {});
    const unsubscribeSound = subscribeToMobileSoundPreference(setEnabled);
    const unsubscribeVolume = subscribeToEffectVolume(setVolume);
    return () => {
      active = false;
      unsubscribeSound();
      unsubscribeVolume();
    };
  }, []);

  return (
    <View style={[styles.card, isDark && styles.cardDark]}>
      <PreferenceSwitchRow
        icon={Music}
        title="Âm thanh hiệu ứng"
        description="Tiếng đúng, sai, thưởng & thông báo. Tắt âm không tắt rung"
        value={enabled}
        onChange={(next) => {
          void setMobileSoundEnabled(next).catch(() => {});
          if (next) playDewNotificationSound(getSelectedNotifSoundId());
        }}
      />
      {enabled ? (
        <View style={styles.volumeRow}>
          <Text style={[styles.volumeLabel, isDark && styles.titleDark]}>Âm lượng hiệu ứng</Text>
          <View style={styles.levels}>
            {EFFECT_VOLUME_LEVELS.map((level: number) => {
              const selected = volume === level;
              return (
                <Pressable
                  key={level}
                  accessibilityRole="button"
                  accessibilityLabel={`Âm lượng ${level}%`}
                  accessibilityState={{ selected }}
                  hitSlop={6}
                  onPress={() => {
                    setEffectVolume(level);
                    playDewNotificationSound(getSelectedNotifSoundId());
                  }}
                  style={[styles.level, isDark && styles.levelDark, selected && styles.levelSelected]}
                >
                  <Text style={[styles.levelText, isDark && styles.titleDark, selected && styles.levelTextSelected]}>
                    {`${level}%`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function ReduceMotionRow() {
  const { isDark } = useAppTheme();
  const reduced = useReducedMotion();
  const fromDevice = deviceReducesMotion();
  return (
    <View style={[styles.card, isDark && styles.cardDark]}>
      <PreferenceSwitchRow
        icon={Sparkles}
        title="Giảm chuyển động"
        description={fromDevice ? 'Thiết bị của bạn đang bật sẵn' : 'Tắt hiệu ứng bay, nhấp nháy & pháo giấy'}
        value={reduced}
        disabled={fromDevice}
        onChange={setReduceMotionChosen}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 12, backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 10, gap: 10 },
  cardDark: { backgroundColor: '#111827' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBox: { width: 32, height: 32, borderRadius: 10, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  iconBoxDark: { backgroundColor: '#1E293B' },
  copy: { flex: 1, minWidth: 0 },
  title: { fontSize: 13.5, fontWeight: '700', color: '#0F172A' },
  titleDark: { color: '#F1F5F9' },
  description: { fontSize: 11.5, color: '#64748B' },
  descriptionDark: { color: '#94A3B8' },
  volumeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  volumeLabel: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  levels: { flexDirection: 'row', gap: 6 },
  level: { borderRadius: 999, borderWidth: 1, borderColor: '#E2E8F0', backgroundColor: '#F1F5F9', paddingHorizontal: 10, paddingVertical: 5 },
  levelDark: { borderColor: '#334155', backgroundColor: '#1E293B' },
  levelSelected: { borderColor: brandScale[600], backgroundColor: brandScale[600] },
  levelText: { fontSize: 11.5, fontWeight: '800', color: '#0F172A' },
  levelTextSelected: { color: '#FFFFFF' },
});
