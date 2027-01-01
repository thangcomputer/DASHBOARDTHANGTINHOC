import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { isNativeCompanionMode } from '../../services/nativeIapService';
import { fixedColor } from '../../theme/darkAdapt';
import { useAppTheme } from '../../theme/ThemeContext';

type Props = {
  /** Chỉ truyền cho học viên; bản app không có mua trong ứng dụng sẽ tự ẩn nút này. */
  onUpgrade?: (() => void) | null;
  onAskStaff: () => void;
  askingStaff?: boolean;
  isEn?: boolean;
};

/** Hết lượt hỏi AI trong ngày: báo rõ và đưa hai lối đi, thay cho ô nhập. Giữ khớp với bản web. */
export function AiQuotaOutNotice({ onUpgrade, onAskStaff, askingStaff = false, isEn = false }: Props) {
  const canUpgrade = Boolean(onUpgrade) && !isNativeCompanionMode();
  const { isDark } = useAppTheme();
  return (
    <View style={[styles.box, isDark && styles.boxDark]} accessibilityRole="summary">
      <View style={styles.titleRow}>
        <Lock size={14} color={isDark ? fixedColor('#FBBF24') : '#92400E'} />
        <Text style={[styles.title, isDark && styles.titleDark]}>
          {isEn ? 'You have used all AI questions for today.' : 'Bạn đã dùng hết lượt hỏi AI hôm nay.'}
        </Text>
      </View>
      <Text style={[styles.hint, isDark && styles.hintDark]}>
        {isEn
          ? `${canUpgrade ? 'Upgrade your plan or ask' : 'You can ask'} a support agent. Resets at 00:00.`
          : `${canUpgrade ? 'Nâng cấp gói hoặc hỏi nhân viên trực tiếp' : 'Bạn có thể hỏi nhân viên trực tiếp'}. Lượt mới mở lại lúc 00:00.`}
      </Text>
      <View style={styles.actions}>
        {canUpgrade ? (
          <Pressable
            onPress={() => onUpgrade?.()}
            style={({ pressed }) => [styles.button, styles.primary, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.primaryText}>{isEn ? 'Upgrade plan' : 'Nâng cấp gói'}</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={onAskStaff}
          disabled={askingStaff}
          style={({ pressed }) => [styles.button, styles.secondary, isDark && styles.secondaryDark, (pressed || askingStaff) && styles.pressed]}
          accessibilityRole="button"
        >
          <Text style={[styles.secondaryText, isDark && styles.titleDark]}>{isEn ? 'Ask a support agent' : 'Hỏi nhân viên trực tiếp'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignSelf: 'stretch', gap: 6, margin: 8, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: '#FDE68A', backgroundColor: '#FFFBEB' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  title: { flexShrink: 1, textAlign: 'center', color: '#78350F', fontSize: 13, fontWeight: '800' },
  hint: { textAlign: 'center', color: '#92400E', fontSize: 11.5, lineHeight: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  button: { flexGrow: 1, flexBasis: 130, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, borderRadius: 12 },
  primary: { backgroundColor: '#C62828' },
  primaryText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800', textAlign: 'center' },
  secondary: { borderWidth: 1, borderColor: '#FCD34D', backgroundColor: '#FFFFFF' },
  secondaryText: { color: '#78350F', fontSize: 12.5, fontWeight: '800', textAlign: 'center' },
  pressed: { opacity: 0.75 },
  boxDark: { backgroundColor: fixedColor('#131D31'), borderColor: fixedColor('#8A6A1F') },
  titleDark: { color: fixedColor('#FDE68A') },
  hintDark: { color: fixedColor('#CBD5E1') },
  secondaryDark: { backgroundColor: fixedColor('#1E293B'), borderColor: fixedColor('#475569') },
});
