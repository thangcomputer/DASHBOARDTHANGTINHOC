import React, { createContext, useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../../theme/ThemeContext';
import { DewGradientFill } from './DewGradientFill';
import { DewWaterOrb } from './DewWaterOrb';

const DewBackdropContext = createContext(false);

export const DewBackdropProvider = DewBackdropContext.Provider;

/** Nền canvas GiaSuTinHoc24h xanh lá non dịu → trắng sạch (hoặc nền tối dịu mắt) cùng các hạt nước pha lê. */
export const DewScreenBackdrop = React.memo(function DewScreenBackdrop() {
  const hasAncestorBackdrop = useContext(DewBackdropContext);
  const { isDark } = useAppTheme();
  if (hasAncestorBackdrop) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.clip]}>
      <DewGradientFill
        colors={isDark ? ['#0B1018', '#0F1A24', '#0B1319'] : ['#F8FAFC', '#F8FAFC', '#FFFFFF']}
        direction="vertical"
      />
      {/* Nền tối không vẽ hạt nước: trên nền sẫm chúng thành các khối xám đè lên thẻ. */}
      {isDark ? null : (
        <>
          <DewWaterOrb size={56} opacity={0.72} style={styles.orbTopRight} />
          <DewWaterOrb size={44} opacity={0.62} style={styles.orbTopCenter} />
          <DewWaterOrb size={48} opacity={0.65} style={styles.orbMidLeft} />
          <DewWaterOrb size={38} opacity={0.58} style={styles.orbMidRight} />
          <DewWaterOrb size={30} opacity={0.52} style={styles.orbBottomLeft} />
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  orbTopRight: {
    position: 'absolute',
    top: 28,
    right: -12,
  },
  orbTopCenter: {
    position: 'absolute',
    top: -12,
    right: '26%',
  },
  orbMidLeft: {
    position: 'absolute',
    top: 140,
    left: -18,
  },
  orbMidRight: {
    position: 'absolute',
    top: 260,
    right: -10,
  },
  orbBottomLeft: {
    position: 'absolute',
    bottom: 90,
    left: 16,
  },
});
