import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react-native';

interface HomeFoldRowProps {
  icon: LucideIcon;
  iconColor: string;
  title: string;
  summary: string;
  /** Cần chú ý ngay (lớp đang diễn ra, thưởng chờ nhận): tô đậm phần tóm tắt. */
  highlight?: boolean;
  /** Tự mở sẵn cho tới khi học viên tự bấm đóng/mở. */
  autoOpen?: boolean;
  children: React.ReactNode;
}

/** Một dòng thu gọn trên Trang chủ: bấm để xem đầy đủ. Nội dung chỉ tải khi mở. */
export function HomeFoldRow({ icon: Icon, iconColor, title, summary, highlight = false, autoOpen = false, children }: HomeFoldRowProps) {
  const [picked, setPicked] = useState<boolean | null>(null);
  const open = picked ?? autoOpen;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={() => setPicked(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}. ${summary}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Icon size={18} color={iconColor} />
        <Text numberOfLines={1} style={styles.title}>{title}</Text>
        <Text numberOfLines={1} style={[styles.summary, highlight && styles.summaryHot]}>{summary}</Text>
        <Chevron size={16} color="#64748B" />
      </Pressable>
      {open ? children : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pressed: { opacity: 0.85 },
  title: { flexShrink: 0, fontSize: 14, fontWeight: '800', color: '#0F172A' },
  summary: { flex: 1, minWidth: 0, textAlign: 'right', fontSize: 12, fontWeight: '600', color: '#64748B' },
  summaryHot: { color: '#B91C1C', fontWeight: '800' },
});
