import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { Flame, Sparkles } from 'lucide-react-native';
import { DewGradientFill } from '../giasutinhoc24h/DewGradientFill';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

/**
 * Pill nổi hiển thị chuỗi trả lời đúng liên tiếp (Combo >= 3) phía trên card câu hỏi GiaSuTinHoc24h.
 */
export function ComboBadge({
  correctCombo = 0,
  bonusXp = 0,
  visible = true,
}: {
  correctCombo?: number;
  bonusXp?: number;
  visible?: boolean;
}) {
  const combo = Math.max(0, Number(correctCombo) || 0);
  const pop = useRef(new Animated.Value(0.82)).current;

  useEffect(() => {
    if (!visible || combo < 3) return;
    pop.setValue(0.8);
    Animated.spring(pop, {
      toValue: 1,
      friction: 5,
      tension: 180,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();
  }, [combo, pop, visible]);

  if (!visible || combo < 3) return null;

  return (
    <View style={styles.wrap} pointerEvents="none">
      <Animated.View style={[styles.pill, { transform: [{ scale: pop }] }]}>
        <DewGradientFill
          colors={['#22C55E', '#16A34A', '#F59E0B']}
          direction="horizontal"
          borderRadius={999}
        />
        <Flame size={14} color="#FEF3C7" fill="#FDE68A" style={styles.icon} />
        <Text style={styles.label}>{`Combo ×${combo} · Chuỗi đúng liên tiếp!`}</Text>
        {bonusXp > 0 ? (
          <View style={styles.bonusPill}>
            <Text style={styles.bonusText}>{`+${bonusXp} XP`}</Text>
          </View>
        ) : null}
        <Sparkles size={12} color="#FEF3C7" fill="#FDE68A" style={styles.icon} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    zIndex: 10,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.65)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    overflow: 'hidden',
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  icon: {
    zIndex: 1,
  },
  label: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    zIndex: 1,
  },
  bonusPill: {
    borderRadius: 999,
    backgroundColor: '#FCD34D',
    borderWidth: 1,
    borderColor: 'rgba(254, 243, 199, 0.85)',
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    zIndex: 1,
  },
  bonusText: {
    color: '#78350F',
    fontSize: 10.5,
    fontWeight: '900',
  },
});
