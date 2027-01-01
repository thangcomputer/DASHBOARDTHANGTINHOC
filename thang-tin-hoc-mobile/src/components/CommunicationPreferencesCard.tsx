import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Switch, Text, View } from 'react-native';
import { Card, SectionHeading } from './ui';
import { brandScale, colors, spacing, typography, theme } from '../theme/tokens';
import { useAppTheme } from '../theme/ThemeContext';
import {
  getCommunicationPreferences,
  updateCommunicationPreferences,
  type CommunicationPreferences,
} from '../services/communicationPreferencesApi';

const callPreference = {
  key: 'rejectCalls',
  title: 'Từ chối cuộc gọi',
  description: 'Khi bật, học viên và giảng viên khác không thể gọi cho bạn.',
  inlineDescription: 'Chặn cuộc gọi đến từ người này',
} as const;
const messagePreferenceByRole = {
  student: {
    key: 'rejectMessagesFromTeachers',
    title: 'Từ chối tin nhắn từ giảng viên',
    inlineTitle: 'Từ chối tin nhắn',
    description: 'Người gửi sẽ được báo rằng bạn từ chối tin nhắn.',
    inlineDescription: 'Ẩn tin nhắn mới từ giảng viên',
  },
  teacher: {
    key: 'rejectMessagesFromStudents',
    title: 'Từ chối tin nhắn từ học viên',
    inlineTitle: 'Từ chối tin nhắn',
    description: 'Người gửi sẽ được báo rằng bạn từ chối tin nhắn.',
    inlineDescription: 'Ẩn tin nhắn mới từ học viên',
  },
} as const;

const defaultPreferences: CommunicationPreferences = {
  rejectCalls: false,
  rejectMessagesFromStudents: false,
  rejectMessagesFromTeachers: false,
};

export function CommunicationPreferencesCard({
  role,
  variant = 'card',
}: {
  role: 'student' | 'teacher';
  variant?: 'card' | 'inline';
}) {
  const { isDark } = useAppTheme();
  const preferenceRows = [callPreference, messagePreferenceByRole[role]];
  const [preferences, setPreferences] = useState<CommunicationPreferences>(defaultPreferences);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<keyof CommunicationPreferences | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getCommunicationPreferences()
      .then((value) => {
        if (active) setPreferences(value);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Không thể tải tùy chọn liên lạc.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const togglePreference = async (key: keyof CommunicationPreferences, value: boolean) => {
    setSavingKey(key);
    setError('');
    try {
      setPreferences(await updateCommunicationPreferences({ [key]: value }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể lưu tùy chọn liên lạc.');
    } finally {
      setSavingKey(null);
    }
  };

  if (variant === 'inline') {
    return (
      <View
        style={{
          marginTop: 16,
          paddingTop: 14,
          borderTopWidth: 1,
          borderTopColor: isDark ? '#1E293B' : '#F1F5F9',
          gap: 12,
        }}
      >
        <Text
          style={{
            color: isDark ? '#F1F5F9' : '#0F172A',
            fontSize: 14,
            fontWeight: '700',
          }}
        >
          Quyền riêng tư liên lạc
        </Text>
        {preferenceRows.map((row) => {
          const title = 'inlineTitle' in row ? row.inlineTitle : row.title;
          const description = row.inlineDescription;
          return (
            <View
              key={row.key}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Text
                  style={{
                    color: isDark ? '#E2E8F0' : '#1E293B',
                    fontSize: 13,
                    fontWeight: '600',
                  }}
                >
                  {title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{
                    color: isDark ? '#94A3B8' : '#64748B',
                    fontSize: 11,
                  }}
                >
                  {description}
                </Text>
              </View>
              <Switch
                value={preferences[row.key]}
                onValueChange={(value) => { void togglePreference(row.key, value); }}
                disabled={savingKey !== null || loading}
                trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: '#FCA5A5' }}
                thumbColor={preferences[row.key] ? '#C62828' : '#FFFFFF'}
                {...(Platform.OS === 'web' ? ({ activeThumbColor: brandScale[600] } as Record<string, string>) : {})}
                accessibilityLabel={title}
              />
            </View>
          );
        })}
        {error ? (
          <Text accessibilityRole="alert" style={{ color: colors.red, fontSize: typography.micro }}>
            {error}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <Card style={{ gap: spacing.sm }}>
      <SectionHeading title="Quyền riêng tư liên lạc" />
      {loading ? <ActivityIndicator color={theme.brand} /> : null}
      {preferenceRows.map((row) => (
        <View
          key={row.key}
          style={{
            minHeight: 60,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingVertical: spacing.xs,
            borderBottomWidth: 1,
            borderBottomColor: '#F1F5F9',
          }}
        >
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: '#1E293B', fontSize: typography.small, fontWeight: '700' }}>{row.title}</Text>
            <Text style={{ color: '#64748B', fontSize: typography.micro }}>{row.description}</Text>
          </View>
          <Switch
            value={preferences[row.key]}
            onValueChange={(value) => { void togglePreference(row.key, value); }}
            disabled={savingKey !== null || loading}
            trackColor={{ false: '#CBD5E1', true: '#FCA5A5' }}
            thumbColor={preferences[row.key] ? '#C62828' : '#FFFFFF'}
            {...(Platform.OS === 'web' ? ({ activeThumbColor: brandScale[600] } as Record<string, string>) : {})}
            accessibilityLabel={row.title}
          />
        </View>
      ))}
      {error ? <Text accessibilityRole="alert" style={{ color: colors.red, fontSize: typography.micro }}>{error}</Text> : null}
    </Card>
  );
}
