import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bot, ChevronRight, ExternalLink, Headphones, Lock, MessageCircle, Phone, Sparkles, Users, X } from 'lucide-react-native';
import { AppHeader, AppScreen, Card } from '../components/ui';
import { DuoButton } from '../components/duo/DuoButton';
import { DewButton } from '../components/dewskill/DewButton';
import { DewCard } from '../components/dewskill/DewCard';
import { DewGradientFill } from '../components/dewskill/DewGradientFill';
import { DewScreenBackdrop } from '../components/dewskill/DewScreenBackdrop';
import { useAuth } from '../app/AuthContext';
import { isFreePortalLocked } from '../utils/freePortalHelper';
import { useIsDewSkillAccount } from '../utils/dewskillTheme';
import { dewGradients } from '../theme/dewskillTokens';
import { colors, spacing, typography, theme } from '../theme/tokens';
import type { AppStackParamList } from '../navigation/types';
import { openAiSupportConversation } from '../services/aiSupportApi';
import { messageService } from '../services/mockService';
import type { Conversation } from '../types';

type Navigation = NativeStackNavigationProp<AppStackParamList>;

function findDesignatedSupportContact(contacts: Conversation[]) {
  return [...contacts]
    .filter((contact) => ['SUPPORT', 'SUPPORT_AGENT'].includes(String(contact.adminRole || '').toUpperCase()))
    .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online))
      || String(a.name || '').localeCompare(String(b.name || ''), 'vi'))[0] || null;
}

export function SupportEntryScreen() {
  const navigation = useNavigation<Navigation>();
  const { user } = useAuth();
  const isDewStudent = useIsDewSkillAccount();
  const [choiceVisible, setChoiceVisible] = useState(false);
  const [opening, setOpening] = useState<'ai' | 'staff' | null>(null);
  const [choiceError, setChoiceError] = useState('');
  const [designatedAgent, setDesignatedAgent] = useState<Conversation | null>(null);

  useEffect(() => {
    if (!user) {
      setDesignatedAgent(null);
      return;
    }
    let cancelled = false;
    messageService.conversations(user.role, user)
      .then((contacts) => {
        if (!cancelled) {
          setDesignatedAgent(findDesignatedSupportContact(contacts));
        }
      })
      .catch(() => {
        if (!cancelled) setDesignatedAgent(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const openAiSupport = async () => {
    if (!user || opening) return;
    setOpening('ai');
    setChoiceError('');
    try {
      const support = await openAiSupportConversation();
      setChoiceVisible(false);
      navigation.navigate('Conversation', {
        conversationId: support.conversationId,
        conversationName: 'Trợ lý AI',
        participantId: 'ai_support',
        participantRole: 'system',
        participantOnline: true,
        supportStatus: support.status,
      });
    } catch (error) {
      setChoiceError(error instanceof Error ? error.message : 'Không thể mở hỗ trợ. Vui lòng thử lại.');
    } finally {
      setOpening(null);
    }
  };

  const loadSupportContacts = async () => {
    if (!user || opening) return;
    setOpening('staff');
    setChoiceError('');
    try {
      const contacts = await messageService.conversations(user.role, user);
      const contact = findDesignatedSupportContact(contacts);
      setDesignatedAgent(contact);
      if (!contact) {
        setChoiceError('Hiện chưa có Chuyên viên Hỗ trợ nào được phân công.');
        return;
      }
      openStaffConversation(contact);
    } catch (error) {
      setChoiceError(error instanceof Error ? error.message : 'Không thể tải danh sách hỗ trợ. Vui lòng thử lại.');
    } finally {
      setOpening(null);
    }
  };

  const openStaffConversation = (contact: Conversation) => {
    if (!contact.participantId) {
      setChoiceError('Tài khoản hỗ trợ chưa có thông tin nhận cuộc trò chuyện.');
      return;
    }
    setChoiceVisible(false);
    navigation.navigate('Conversation', {
      conversationId: contact.id,
      conversationName: contact.name,
      participantId: contact.participantId,
      participantRole: contact.participantRole || 'staff',
      participantAdminRole: contact.adminRole,
      participantOnline: Boolean(contact.online),
      ...(contact.avatarUri ? { participantAvatarUri: contact.avatarUri } : {}),
    });
  };

  if (user?.role === 'student' && isFreePortalLocked(user)) {
    return (
      <AppScreen
        safeAreaStyle={{ backgroundColor: '#EAF9F5' }}
        contentStyle={{ backgroundColor: 'transparent' }}
      >
        <DewScreenBackdrop />
        <AppHeader title="Hỗ trợ" subtitle="Chọn kênh hỗ trợ nhanh 24/7" showBackButton={false} centered compact />
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 24 }}>
          <View
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: 24,
              padding: 24,
              alignItems: 'center',
              shadowColor: '#0F172A',
              shadowOpacity: 0.08,
              shadowRadius: 20,
              shadowOffset: { width: 0, height: 8 },
              elevation: 4,
            }}
          >
            <View
              style={{
                width: 68,
                height: 68,
                borderRadius: 34,
                backgroundColor: '#FEF3C7',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 16,
              }}
            >
              <Lock size={34} color="#D97706" strokeWidth={2.4} />
            </View>
            <Text style={{ fontSize: 20, fontWeight: '800', color: '#0F172A', textAlign: 'center' }}>
              Hỗ trợ đang khóa
            </Text>
            <Text style={{ fontSize: 14, color: '#64748B', textAlign: 'center', lineHeight: 20, marginTop: 8, marginBottom: 20 }}>
              Tính năng hỗ trợ trực tiếp cùng đội ngũ Giảng viên chỉ dành cho học viên chính thức hoặc đã đăng ký gói khóa học.
            </Text>
            <DewButton
              variant="primary"
              size="md"
              fullWidth
              icon={<Sparkles size={16} color="#FFFFFF" />}
              label="Đăng ký gói khóa học để mở khóa"
              onPress={() => navigation.navigate('StudentCourses')}
            />
          </View>
        </View>
      </AppScreen>
    );
  }

  if (isDewStudent) {
    return (
      <AppScreen safeAreaStyle={{ backgroundColor: '#EAF9F5' }} contentStyle={{ backgroundColor: 'transparent' }}>
        <DewScreenBackdrop />
        <AppHeader title="Hỗ trợ DewSkill" subtitle="Chọn kênh hỗ trợ nhanh 24/7" showBackButton={false} centered compact />
        {choiceError ? <Text style={styles.choiceError} accessibilityRole="alert">{choiceError}</Text> : null}

        <Pressable
          onPress={() => { void openAiSupport(); }}
          disabled={Boolean(opening)}
          style={({ pressed }) => [pressed && { opacity: 0.94, transform: [{ scale: 0.99 }] }]}
          accessibilityRole="button"
          accessibilityLabel="Mở Trợ lý AI DewSkill"
        >
          <DewCard contentStyle={styles.dewChannelRow}>
            <View style={styles.dewChannelIconWrap}>
              <DewGradientFill colors={dewGradients.primary} direction="diagonal" borderRadius={16} />
              <View pointerEvents="none" style={{ zIndex: 2 }}>
                <Bot size={22} color="#FFFFFF" strokeWidth={2.2} />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={styles.choiceRowTitle}>Trợ lý AI DewSkill</Text>
                <View style={styles.dewOnlineBadge}>
                  <View style={styles.dewOnlineDot} />
                  <Text style={styles.dewOnlineText}>24/7</Text>
                </View>
              </View>
              <Text style={styles.choiceRowDescription}>Giải đáp bài tập, Office, MOS & LMS tức thì.</Text>
            </View>
            {opening === 'ai'
              ? <ActivityIndicator color="#059669" />
              : <ChevronRight size={19} color="#64748B" />}
          </DewCard>
        </Pressable>

        <Pressable
          onPress={() => { void loadSupportContacts(); }}
          disabled={Boolean(opening)}
          style={({ pressed }) => [pressed && { opacity: 0.94, transform: [{ scale: 0.99 }] }]}
          accessibilityRole="button"
          accessibilityLabel="Nhắn tin với nhân viên hỗ trợ trực tiếp"
        >
          <DewCard contentStyle={styles.dewChannelRow}>
            <View style={styles.dewChannelIconWrap}>
              <DewGradientFill colors={dewGradients.blue} direction="diagonal" borderRadius={16} />
              <View pointerEvents="none" style={{ zIndex: 2 }}>
                <Users size={22} color="#FFFFFF" strokeWidth={2.2} />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.choiceRowTitle}>Nhân viên hỗ trợ trực tiếp</Text>
              <Text style={styles.choiceRowDescription}>
                {designatedAgent
                  ? `Chuyên viên phụ trách: ${designatedAgent.name}`
                  : 'Nhắn tin trực tiếp với đội ngũ hỗ trợ học tập.'}
              </Text>
            </View>
            {opening === 'staff'
              ? <ActivityIndicator color="#0284C7" />
              : <ChevronRight size={19} color="#64748B" />}
          </DewCard>
        </Pressable>

        <DewCard accent="emerald">
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={styles.dewHotlineBadge}>
              <Phone size={18} color="#059669" strokeWidth={2.3} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.choiceRowTitle}>Hotline & Zalo hỗ trợ</Text>
              <Text style={styles.dewHotlineNumber}>0984 623 486</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <DewButton
                variant="primary"
                size="sm"
                fullWidth
                icon={<Phone size={14} color="#FFFFFF" />}
                label="Gọi ngay"
                onPress={() => { void Linking.openURL('tel:0984623486'); }}
              />
            </View>
            <View style={{ flex: 1 }}>
              <DewButton
                variant="blue"
                size="sm"
                fullWidth
                icon={<MessageCircle size={14} color="#FFFFFF" />}
                rightIcon={<ExternalLink size={12} color="#FFFFFF" />}
                label="Zalo tư vấn"
                onPress={() => { void Linking.openURL('https://zalo.me/0984623486'); }}
              />
            </View>
          </View>
        </DewCard>
      </AppScreen>
    );
  }

  return (
    <AppScreen safeAreaStyle={{ backgroundColor: '#EAF9F5' }} contentStyle={{ backgroundColor: 'transparent' }}>
      <DewScreenBackdrop />
      <DewCard accent="emerald" contentStyle={{ alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xxl }}>
        <View style={{ width: 58, height: 58, alignItems: 'center', justifyContent: 'center', borderRadius: 29, backgroundColor: '#DCFCE7' }}>
          <Headphones size={27} color="#16A34A" />
        </View>
        <Text style={{ color: colors.ink, fontSize: typography.heading, fontWeight: '800', textAlign: 'center' }}>
          Hỗ trợ Thắng Tin Học
        </Text>
        <Text style={{ color: colors.muted, fontSize: typography.small, lineHeight: 21, textAlign: 'center' }}>
          Hỏi trợ lý AI về tin học và LMS, hoặc trò chuyện trực tiếp với nhân viên hỗ trợ.
        </Text>
        <DewButton
          variant="primary"
          size="md"
          label="Trò chuyện với hỗ trợ"
          onPress={() => {
            setChoiceError('');
            setChoiceVisible(true);
          }}
          disabled={!user}
        />
      </DewCard>
      <Modal
        visible={choiceVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setChoiceVisible(false);
          setChoiceError('');
        }}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => {
              if (!opening) setChoiceVisible(false);
            }}
            accessibilityLabel="Đóng lựa chọn hỗ trợ"
          />
          <View style={styles.choiceCard} accessibilityRole="summary">
            <View style={styles.choiceHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.choiceTitle}>
                  Bạn muốn trò chuyện với ai?
                </Text>
                <Text style={styles.choiceSubtitle}>
                  Chọn kênh hỗ trợ phù hợp.
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  if (!opening) {
                    setChoiceVisible(false);
                  }
                }}
                style={styles.closeButton}
                accessibilityRole="button"
                accessibilityLabel="Đóng lựa chọn hỗ trợ"
              >
                <X size={18} color={colors.muted} />
              </Pressable>
            </View>

            {choiceError ? <Text style={styles.choiceError} accessibilityRole="alert">{choiceError}</Text> : null}

            <View style={{ gap: spacing.sm }}>
              <Pressable
                onPress={() => { void openAiSupport(); }}
                disabled={Boolean(opening)}
                style={({ pressed }) => [styles.choiceRow, pressed && styles.choiceRowPressed, opening && styles.choiceRowDisabled]}
                accessibilityRole="button"
              >
                <View style={styles.choiceIcon}><Bot size={21} color={theme.brand} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.choiceRowTitle}>Trợ lý AI Thắng Tin Học</Text>
                  <Text style={styles.choiceRowDescription}>Hỏi về tin học, Office, MOS và LMS.</Text>
                </View>
                {opening === 'ai'
                  ? <ActivityIndicator color={theme.brand} />
                  : <ChevronRight size={18} color={colors.muted} />}
              </Pressable>
              <Pressable
                onPress={() => { void loadSupportContacts(); }}
                disabled={Boolean(opening)}
                style={({ pressed }) => [styles.choiceRow, pressed && styles.choiceRowPressed, opening && styles.choiceRowDisabled]}
                accessibilityRole="button"
              >
                <View style={styles.choiceIcon}><Users size={21} color={theme.brand} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.choiceRowTitle}>Nhân viên hỗ trợ trực tiếp</Text>
                  <Text style={styles.choiceRowDescription}>
                    {designatedAgent
                      ? `Chuyên viên phụ trách: ${designatedAgent.name}`
                      : 'Chưa có chuyên viên hỗ trợ được phân công.'}
                  </Text>
                </View>
                {opening === 'staff'
                  ? <ActivityIndicator color={theme.brand} />
                  : <ChevronRight size={18} color={colors.muted} />}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </AppScreen>
  );
}

const styles = {
  modalRoot: {
    flex: 1,
    justifyContent: 'center' as const,
    alignItems: 'center' as const,
    padding: spacing.lg,
  },
  modalBackdrop: {
    ...({ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const),
    backgroundColor: colors.overlay,
  },
  choiceCard: {
    width: '100%' as const,
    maxWidth: 420,
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.15,
    shadowRadius: 24,
    elevation: 10,
  },
  choiceHeader: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    gap: spacing.sm,
  },
  choiceTitle: { color: colors.ink, fontSize: typography.heading, fontWeight: '800' as const },
  choiceSubtitle: { marginTop: spacing.xs, color: colors.muted, fontSize: typography.caption, lineHeight: 20 },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
  },
  choiceError: {
    padding: spacing.sm,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    color: '#059669',
    fontSize: typography.caption,
    lineHeight: 19,
    fontWeight: '700' as const,
  },
  choiceRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing.md,
    minHeight: 74,
    padding: spacing.md,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
  },
  choiceRowPressed: {
    backgroundColor: '#F0FDF4',
    borderColor: '#10B981',
  },
  choiceRowDisabled: { opacity: 0.6 },
  choiceIcon: {
    width: 46,
    height: 46,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderRadius: 14,
    backgroundColor: '#ECFDF5',
  },
  choiceRowTitle: { color: '#0F172A', fontSize: 15, fontWeight: '800' as const },
  choiceRowDescription: { marginTop: 3, color: '#64748B', fontSize: 13, lineHeight: 18 },
  dewChannelRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 14,
  },
  dewChannelIconWrap: {
    position: 'relative' as const,
    width: 48,
    height: 48,
    borderRadius: 16,
    overflow: 'hidden' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    flexShrink: 0,
  },
  dewOnlineBadge: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  dewOnlineDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  dewOnlineText: {
    fontSize: 10,
    fontWeight: '800' as const,
    color: '#047857',
  },
  dewHotlineBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: '#ECFDF5',
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  dewHotlineNumber: {
    marginTop: 2,
    fontSize: 14.5,
    fontWeight: '900' as const,
    color: '#047857',
    letterSpacing: 0.3,
  },
};
