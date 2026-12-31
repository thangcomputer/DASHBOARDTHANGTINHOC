import { brandScale } from '../theme/tokens';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  DeviceEventEmitter,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  Calendar,
  ChevronDown,
  Clock,
  ExternalLink,
  Headphones,
  HelpCircle,
  Mail,
  MessageCircle,
  Phone,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react-native';
import { AppHeader, AppScreen } from '../components/ui';
import { DewButton } from '../components/giasutinhoc24h/DewButton';
import { DewCard } from '../components/giasutinhoc24h/DewCard';
import { DewScreenBackdrop } from '../components/giasutinhoc24h/DewScreenBackdrop';
import { useAuth } from '../app/AuthContext';
import { isFreePortalLocked } from '../utils/freePortalHelper';
import { isNativeCompanionMode, isNativeStorePlatform } from '../services/nativeIapService';
import { useAppTheme } from '../theme/ThemeContext';
import { dewGradients } from '../theme/giaSuTinHoc24hTokens';
import type { AppStackParamList } from '../navigation/types';
import { AI_SUPPORT_WELCOME_CHIPS, openAiSupportConversation } from '../services/aiSupportApi';
import { getMobileImageSource, resolveMobilePublicUrl } from '../services/apiClient';
import { hasCustomAvatarUri } from '../utils/contactAvatars';
import { messageService } from '../services/mockService';
import type { Conversation } from '../types';
import { useLanguage } from '../i18n/LanguageContext';
import { getOnlineUsersSnapshot, SOCKET_EVENTS } from '../services/socketService';

type Navigation = NativeStackNavigationProp<AppStackParamList>;

type FaqItem = {
  q: string;
  a: string;
  Icon: typeof Calendar;
};

const TEACHER_FAQS: FaqItem[] = [
  {
    q: 'Tạo hoặc đổi lịch dạy?',
    a: 'Mở "Lịch dạy & điểm danh", chọn ca cần sửa hoặc nhấn "+ Thêm ca dạy", rồi lưu lịch.',
    Icon: Calendar,
  },
  {
    q: 'Gửi yêu cầu điểm danh bù?',
    a: 'Mở ca học, chọn "Yêu cầu điểm danh bù" và ghi lý do để quản trị viên xem xét.',
    Icon: ShieldCheck,
  },
  {
    q: 'Xem bảng kê lương ở đâu?',
    a: 'Mở mục "Tài chính" để xem buổi dạy, thù lao và lịch sử chi trả.',
    Icon: Award,
  },
  {
    q: 'Học viên không vào được phòng học?',
    a: 'Kiểm tra link Google Meet trong ca dạy hoặc nhắn học viên qua "Hộp thư".',
    Icon: BookOpen,
  },
];

const STUDENT_FAQS: FaqItem[] = [
  {
    q: 'Không vào được phòng học?',
    a: 'Kiểm tra mạng và tài khoản Google. Nếu vẫn lỗi, nhắn giảng viên hoặc chuyên viên hỗ trợ.',
    Icon: Calendar,
  },
  {
    q: 'Nộp bài và xem kết quả?',
    a: 'Mở "Bài tập và tài nguyên", chọn bài để nộp hoặc xem nhận xét.',
    Icon: BookOpen,
  },
  {
    q: 'Xin nghỉ hoặc học bù?',
    a: 'Nhắn giảng viên trước buổi học để được hỗ trợ sắp lịch.',
    Icon: ShieldCheck,
  },
  {
    q: 'Đổi mật khẩu hoặc PIN?',
    a: 'Mở "Hồ sơ" để đổi mật khẩu hoặc cập nhật mã PIN.',
    Icon: Award,
  },
];

function getPresenceUserIds(users: unknown[]) {
  return new Set(users.map((item) => {
    if (!item || typeof item !== 'object') return '';
    const user = item as { userId?: string; id?: string };
    return String(user.userId || user.id || '');
  }).filter(Boolean));
}

function findDesignatedSupportContact(contacts: Conversation[]) {
  return [...contacts]
    .filter((contact) => (
      contact.category === 'support'
      || String(contact.role || '').toLowerCase() === 'support'
      || ['SUPPORT', 'SUPPORT_AGENT'].includes(String(contact.adminRole || '').toUpperCase())
    ))
    .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online))
      || String(a.name || '').localeCompare(String(b.name || ''), 'vi'))[0] || null;
}

export function SupportEntryScreen() {
  const navigation = useNavigation<Navigation>();
  const { user } = useAuth();
  const { t, tr } = useLanguage();
  const { isDark } = useAppTheme();
  const isTeacher = user?.role === 'teacher';

  const [opening, setOpening] = useState<'ai' | 'staff' | null>(null);
  const [choiceError, setChoiceError] = useState('');
  const [designatedAgent, setDesignatedAgent] = useState<Conversation | null>(null);
  const [loadingAgent, setLoadingAgent] = useState(Boolean(user));
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);
  const [onlineSupportIds, setOnlineSupportIds] = useState<string[]>(
    () => [...getPresenceUserIds(getOnlineUsersSnapshot())],
  );

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener(SOCKET_EVENTS.ONLINE_USERS, (users: unknown) => {
      setOnlineSupportIds([...getPresenceUserIds(Array.isArray(users) ? users : [])]);
    });
    return () => subscription.remove();
  }, []);

  const designatedAgentOnline = Boolean(
    designatedAgent?.participantId
    && onlineSupportIds.includes(String(designatedAgent.participantId)),
  );

  const fetchDesignatedAgent = useCallback((isCancelled: () => boolean) => {
    if (!user) {
      setDesignatedAgent(null);
      setLoadingAgent(false);
      return;
    }
    setLoadingAgent(true);
    messageService.supportContacts(user)
      .then((contacts) => {
        if (!isCancelled()) {
        const onlineIds = getPresenceUserIds(getOnlineUsersSnapshot());
        const withPresence = contacts.map((contact) => ({
          ...contact,
          online: onlineIds.has(String(contact.participantId || contact.id)),
        }));
        setDesignatedAgent(findDesignatedSupportContact(withPresence));
          setAvatarFailed(false);
          setChoiceError('');
        }
      })
      .catch((error) => {
        if (!isCancelled()) {
          setDesignatedAgent(null);
          setChoiceError(error instanceof Error ? error.message : 'Không thể tải danh sách hỗ trợ.');
        }
      })
      .finally(() => {
        if (!isCancelled()) {
          setLoadingAgent(false);
        }
      });
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    fetchDesignatedAgent(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [fetchDesignatedAgent]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchDesignatedAgent(() => cancelled);
      return () => {
        cancelled = true;
      };
    }, [fetchDesignatedAgent]),
  );

  const openAiSupport = async (initialPrompt?: string) => {
    if (!user || opening) return;
    setOpening('ai');
    setChoiceError('');
    try {
      const support = await openAiSupportConversation();
      navigation.navigate('Conversation', {
        conversationId: support.conversationId,
        conversationName: 'Trợ lý AI',
        participantId: 'ai_support',
        participantRole: 'system',
        participantOnline: true,
        supportStatus: support.status,
        ...(initialPrompt?.trim() ? { initialPrompt: initialPrompt.trim() } : {}),
      });
    } catch (error) {
      setChoiceError(error instanceof Error ? error.message : 'Không thể mở hỗ trợ. Vui lòng thử lại.');
    } finally {
      setOpening(null);
    }
  };

  const openStaffConversation = (contact: Conversation) => {
    if (!contact.participantId) {
      setChoiceError('Tài khoản hỗ trợ chưa có thông tin nhận cuộc trò chuyện.');
      return;
    }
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

  const loadSupportContacts = async () => {
    if (!user || opening) return;
    setOpening('staff');
    setChoiceError('');
    try {
      const contacts = await messageService.supportContacts(user);
      const onlineIds = getPresenceUserIds(getOnlineUsersSnapshot());
      const contact = findDesignatedSupportContact(contacts.map((item) => ({
        ...item,
        online: onlineIds.has(String(item.participantId || item.id)),
      })));
      setDesignatedAgent(contact);
      if (!contact) {
        setChoiceError('Hiện chưa có chuyên viên hỗ trợ nào được phân công.');
        return;
      }
      openStaffConversation(contact);
    } catch (error) {
      setChoiceError(error instanceof Error ? error.message : 'Không thể tải danh sách hỗ trợ. Vui lòng thử lại.');
    } finally {
      setOpening(null);
    }
  };

  const isFreeLockedStaff = user?.role === 'student' && isFreePortalLocked(user);
  const nativeStore = isNativeStorePlatform();
  const nativeCompanion = isNativeCompanionMode();

  const welcomeChips = AI_SUPPORT_WELCOME_CHIPS[isTeacher ? 'teacher' : 'student'];
  const faqs = isTeacher ? TEACHER_FAQS : STUDENT_FAQS;
  const aiTitle = 'AI Tin Học';
  const showCustomAvatar = Boolean(
    designatedAgent
    && hasCustomAvatarUri(designatedAgent.avatarUri)
    && !avatarFailed,
  );
  const agentInitial = String(designatedAgent?.name || 'H').trim().charAt(0).toUpperCase() || 'H';

  return (
    <AppScreen
      safeAreaStyle={{ backgroundColor: isDark ? '#0B1220' : '#F8FAFC' }}
      contentStyle={{ backgroundColor: 'transparent', gap: 10, paddingBottom: 16 }}
    >
      {/* Hero Header */}
      <View style={styles.heroCard}>
        <View style={styles.heroRow}>
          <View style={styles.heroTextCol}>
            <View style={[styles.heroPill, isDark && styles.heroPillDark]}>
              <View style={styles.heroPillDot} />
              <Text style={[styles.heroPillText, isDark && styles.textDarkSecondary]}>
                {t('Hỗ trợ Tin học 24/7', 'IT Support 24/7')}
              </Text>
            </View>
            <Text style={[styles.heroTitle, isDark && styles.textDarkPrimary]}>
              {t('Trung tâm hỗ trợ', 'Support center')}
            </Text>
            <Text style={[styles.heroSubtitle, isDark && styles.textDarkMuted]}>
              {t('Chọn AI hoặc chuyên viên để được hỗ trợ.', 'Choose AI or a specialist for help.')}
            </Text>
          </View>
          <Image
            source={require('../../assets/avatars/support_female.png')}
            style={styles.heroSupportArt}
            resizeMode="contain"
            accessibilityLabel={t('Nhân viên hỗ trợ', 'Support specialist')}
          />
        </View>
      </View>

      {choiceError ? (
        <View style={[styles.errorBanner, isDark && styles.errorBannerDark]} accessibilityRole="alert">
          <Text style={styles.errorBannerText}>{choiceError}</Text>
        </View>
      ) : null}

      {/* Channel 1: AI Tin Học */}
      <View style={[styles.channelCard, isDark && styles.channelCardDark]}>
        <View style={styles.channelHeaderRow}>
          <Image
            source={require('../../assets/ai-robot-avatar.png')}
            style={styles.aiRobotArt}
            resizeMode="contain"
            accessibilityLabel={t('AI Tin Học', 'IT AI assistant')}
          />
          <View style={styles.channelTitleCol}>
            <Text style={[styles.channelTitle, isDark && styles.textDarkPrimary]}>
              {aiTitle}
            </Text>
            <View style={styles.statusInlineRow}>
              <View style={styles.greenDot} />
              <Text style={styles.greenStatusText}>{t('Trực tuyến 24/7 • Phản hồi ngay', 'Online 24/7 • Instant reply')}</Text>
            </View>
          </View>
        </View>

        <Text style={[styles.channelDescription, isDark && styles.textDarkMuted]}>
          {t(
            'Giải thích kiến thức Tin học, gợi ý cách làm bài và hướng dẫn sử dụng các tính năng trong ứng dụng.',
            'Get IT concepts explained, ideas for solving assignments, and guidance on using app features.',
          )}
        </Text>

        <View style={styles.quickPromptsBlock}>
          <View style={styles.quickPromptsHeader}>
            <Sparkles size={14} color="#F59E0B" />
            <Text style={[styles.quickPromptsLabel, isDark && styles.textDarkMuted]}>
              {t('Gợi ý nhanh', 'Quick prompts')}
            </Text>
          </View>
          <View style={styles.chipsWrap}>
            {welcomeChips.slice(0, 2).map((chip) => (
              <Pressable
                key={chip.id}
                onPress={() => { void openAiSupport(chip.label); }}
                disabled={!user || Boolean(opening)}
                accessibilityRole="button"
                accessibilityLabel={chip.label}
                style={({ pressed }) => [
                  styles.quickChip,
                  isDark && styles.quickChipDark,
                  pressed && styles.quickChipPressed,
                  Boolean(opening) && styles.disabledControl,
                ]}
              >
                <Text style={[styles.quickChipText, isDark && styles.textDarkSecondary]}>
                  {chip.label}
                </Text>
                <ArrowRight size={12} color={isDark ? '#94A3B8' : '#64748B'} />
              </Pressable>
            ))}
          </View>
        </View>

        <DewButton
          variant="primary"
          size="md"
          fullWidth
          disabled={!user || Boolean(opening)}
          icon={opening === 'ai'
            ? <ActivityIndicator size="small" color="#FFFFFF" />
            : <Bot size={18} color="#FFFFFF" strokeWidth={2} />}
          label={t('Hỏi AI', 'Ask AI')}
          onPress={() => { void openAiSupport(); }}
        />
      </View>

      {/* Channel 2: Chuyên viên Hỗ trợ Trực tiếp */}
      <View style={[styles.channelCard, isDark && styles.channelCardDark]}>
        <View style={styles.channelHeaderRow}>
          {designatedAgent ? (
            <View style={styles.agentAvatarWrap}>
              {showCustomAvatar ? (
                <Image
                  source={getMobileImageSource(resolveMobilePublicUrl(designatedAgent.avatarUri || ''))}
                  style={styles.agentAvatarImage}
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <View style={[styles.agentInitialBox, isDark && styles.agentInitialBoxDark]}>
                  <Text style={[styles.agentInitialText, isDark && styles.textDarkSecondary]}>
                    {agentInitial}
                  </Text>
                </View>
              )}
              <View
                style={[
                  styles.agentPresenceDot,
                  { backgroundColor: designatedAgentOnline ? '#22C55E' : '#94A3B8' },
                  isDark && { borderColor: '#111827' },
                ]}
              />
            </View>
          ) : (
            <View style={[styles.staffIconBox, isDark && styles.staffIconBoxDark]}>
              <Users size={24} color="#0284C7" strokeWidth={2} />
            </View>
          )}
          <View style={styles.channelTitleCol}>
            <View style={styles.specialistTitleRow}>
              <Text
                numberOfLines={1}
                style={[styles.channelTitle, isDark && styles.textDarkPrimary]}
              >
                {designatedAgent?.name || t('Chuyên viên hỗ trợ', 'Support specialist')}
              </Text>
              {loadingAgent ? null : designatedAgent ? (
                <View
                  style={[
                    styles.agentStatusPillCompact,
                    designatedAgentOnline
                      ? styles.agentStatusPillOnline
                      : (isDark ? styles.agentStatusPillOfflineDark : styles.agentStatusPillOffline),
                  ]}
                >
                  <View
                    style={[
                      styles.agentStatusPillDot,
                      { backgroundColor: designatedAgentOnline ? '#22C55E' : '#94A3B8' },
                    ]}
                  />
                  <Text style={[styles.agentStatusPillText, { color: designatedAgentOnline ? '#15803D' : (isDark ? '#CBD5E1' : '#475569') }]}>
                    {designatedAgentOnline ? t('Trực tuyến', 'Online') : t('Ngoại tuyến', 'Offline')}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>

        {loadingAgent ? (
          <View style={[styles.agentLoadingBox, isDark && styles.agentLoadingBoxDark]}>
            <ActivityIndicator size="small" color="#0284C7" />
            <Text style={[styles.agentLoadingText, isDark && styles.textDarkMuted]}>
              {t('Đang tải...', 'Loading...')}
            </Text>
          </View>
        ) : null}

        <Text style={[styles.channelDescription, isDark && styles.textDarkMuted]}>
          {t(
            'Tư vấn lộ trình học, hỗ trợ tài khoản và khóa học, đồng hành xử lý các vấn đề cần trao đổi trực tiếp.',
            'Get advice on your learning path, help with your account or courses, and personal support for issues that need a specialist.',
          )}
        </Text>

        {isFreeLockedStaff ? (
          <View style={[styles.agentEmptyBox, isDark && styles.agentEmptyBoxDark, { gap: 10 }]}>
            <Text style={[styles.agentEmptyText, isDark && { color: '#FDE68A' }]}>
              Hỗ trợ 1-1 cùng chuyên viên dành cho học viên các khóa đào tạo chính thức. Bạn có thể hỏi Trợ lý AI 24/7 hoặc gửi email hỗ trợ bên dưới.
            </Text>
            {!nativeCompanion ? (
              <DewButton
                variant="primary"
                size="sm"
                fullWidth
                label="Xem lộ trình khóa học"
                onPress={() => navigation.navigate('StudentCourses')}
              />
            ) : null}
          </View>
        ) : (
          <Pressable
            onPress={() => {
              if (designatedAgent) {
                openStaffConversation(designatedAgent);
              } else {
                void loadSupportContacts();
              }
            }}
            disabled={!user || Boolean(opening)}
            accessibilityRole="button"
            accessibilityLabel="Nhân viên hỗ trợ trực tiếp"
            style={({ pressed }) => [
              styles.staffCtaBtn,
              isDark && styles.staffCtaBtnDark,
              !designatedAgent && (isDark ? styles.staffCtaBtnEmptyDark : styles.staffCtaBtnEmpty),
              pressed && styles.staffCtaBtnPressed,
              Boolean(opening) && styles.disabledControl,
            ]}
          >
            {opening === 'staff' ? (
              <ActivityIndicator size="small" color={brandScale[600]} />
            ) : (
              <MessageCircle
                size={18}
                color={designatedAgent ? (isDark ? '#F8FAFC' : '#0F172A') : '#94A3B8'}
                strokeWidth={2}
              />
            )}
            <Text
              numberOfLines={1}
              style={[
                styles.staffCtaText,
                isDark && designatedAgent && { color: '#FFFFFF' },
                !designatedAgent && { color: '#64748B' },
              ]}
            >
              {designatedAgent
                ? t('Nhắn chuyên viên', 'Message specialist')
                : t('Chưa có chuyên viên', 'No specialist available')}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Quick contacts */}
      <DewCard adaptive contentStyle={styles.contactSummaryContent}>
        <View style={styles.contactSummaryRow}>
          <Pressable
            onPress={() => { void Linking.openURL('tel:0984623486'); }}
            style={styles.contactSummaryPress}
            accessibilityRole="button"
            accessibilityLabel="Gọi Hotline hỗ trợ 0984 623 486"
          >
            <View style={[styles.contactSummaryIcon, isDark && styles.contactIconBoxDark]}>
              <Phone size={18} color={isDark ? '#CBD5E1' : '#334155'} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.contactSummaryLabel, isDark && styles.textDarkMuted]}>
                {t('Gọi hỗ trợ', 'Call support')}
              </Text>
              <Text style={[styles.contactSummaryValue, isDark && styles.textDarkPrimary]} numberOfLines={1}>
                0984 623 486
              </Text>
            </View>
          </Pressable>
          {!nativeStore ? (
            <Pressable
              onPress={() => { void Linking.openURL('https://zalo.me/0984623486'); }}
              style={({ pressed }) => [
                styles.zaloBadgeBtn,
                isDark && styles.zaloBadgeBtnDark,
                pressed && { opacity: 0.8 },
              ]}
              accessibilityRole="button"
              accessibilityLabel="Mở Zalo tư vấn"
            >
              <Text style={[styles.zaloBadgeText, isDark && { color: '#E2E8F0' }]}>Zalo</Text>
              <ExternalLink size={12} color={isDark ? '#E2E8F0' : '#334155'} />
            </Pressable>
          ) : null}
        </View>
        <View style={[styles.contactDivider, isDark && styles.faqHeaderRowDark]} />
        <Pressable
          onPress={() => { void Linking.openURL('mailto:support@giasutinhoc24h.com'); }}
          style={styles.contactSummaryPress}
          accessibilityRole="button"
          accessibilityLabel="Gửi email tới support@giasutinhoc24h.com"
        >
          <View style={[styles.contactSummaryIcon, isDark && styles.contactIconBoxDark]}>
            <Mail size={18} color={isDark ? '#CBD5E1' : '#334155'} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={[styles.contactSummaryLabel, isDark && styles.textDarkMuted]}>
              {t('Email hỗ trợ', 'Support email')}
            </Text>
            <Text style={[styles.contactSummaryValue, isDark && styles.textDarkPrimary]} numberOfLines={1}>
              support@giasutinhoc24h.com
            </Text>
          </View>
        </Pressable>
        <View style={styles.contactHoursRow}>
          <Clock size={16} color={isDark ? '#94A3B8' : '#64748B'} />
          <Text style={[styles.contactHoursText, isDark && styles.textDarkMuted]}>
            {t('08:00 – 21:30 hàng ngày', '08:00 AM – 09:30 PM daily')}
          </Text>
        </View>
      </DewCard>

      {/* Frequently Asked Questions (FAQ) */}
      <DewCard adaptive contentStyle={styles.faqCardContent}>
        <View style={[styles.faqHeaderRow, isDark && styles.faqHeaderRowDark]}>
          <HelpCircle size={20} color="#334155" />
          <Text style={[styles.faqTitle, isDark && styles.textDarkPrimary]}>
            {t('Câu hỏi thường gặp', 'FAQs')}
          </Text>
        </View>

        <View style={styles.faqList}>
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            const Icon = faq.Icon;
            return (
              <View
                key={faq.q}
                style={[styles.faqItem, isDark && styles.faqItemDark]}
              >
                <Pressable
                  onPress={() => setOpenFaqIndex((prev) => (prev === idx ? null : idx))}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  style={({ pressed }) => [
                    styles.faqQuestionBtn,
                    pressed && (isDark ? styles.faqQuestionBtnPressedDark : styles.faqQuestionBtnPressed),
                  ]}
                >
                  <View style={styles.faqQuestionLeft}>
                    <View style={[styles.faqItemIconBox, isDark && styles.faqItemIconBoxDark]}>
                      <Icon size={15} color={isDark ? '#CBD5E1' : '#475569'} />
                    </View>
                    <Text style={[styles.faqQuestionText, isDark && styles.textDarkPrimary]}>
                      {tr(faq.q)}
                    </Text>
                  </View>
                  <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
                    <ChevronDown size={18} color={isOpen ? '#0F172A' : '#94A3B8'} />
                  </View>
                </Pressable>
                {isOpen ? (
                  <View style={[styles.faqAnswerBox, isDark && styles.faqAnswerBoxDark]}>
                    <Text style={[styles.faqAnswerText, isDark && styles.textDarkMuted]}>
                      {tr(faq.a)}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </DewCard>

      {/* Terms and privacy */}
      <DewCard adaptive contentStyle={styles.legalCardContent}>
        <View style={styles.legalTextCol}>
          <Text style={[styles.legalTitle, isDark && styles.textDarkPrimary]}>
            {t('Điều khoản & quyền riêng tư', 'Terms & privacy')}
          </Text>
        </View>
        <View style={styles.legalActionsRow}>
          <Pressable
            onPress={() => navigation.navigate('LegalDocument', { tab: 'terms' })}
            style={({ pressed }) => [
              styles.legalBtnSecondary,
              isDark && styles.legalBtnSecondaryDark,
              pressed && { opacity: 0.85 },
            ]}
            accessibilityRole="button"
          >
            <Scale size={14} color={isDark ? '#CBD5E1' : '#334155'} />
            <Text style={[styles.legalBtnSecondaryText, isDark && styles.textDarkSecondary]}>
              {t('Điều khoản sử dụng', 'Terms of Use')}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => navigation.navigate('LegalDocument', { tab: 'privacy' })}
            style={({ pressed }) => [
              styles.legalBtnPrimary,
              isDark && styles.legalBtnPrimaryDark,
              pressed && { opacity: 0.85 },
            ]}
            accessibilityRole="button"
          >
            <ShieldCheck size={14} color={isDark ? '#E2E8F0' : '#334155'} />
            <Text style={[styles.legalBtnPrimaryText, isDark && { color: '#E2E8F0' }]}>
              {t('Chính sách bảo mật', 'Privacy Policy')}
            </Text>
          </Pressable>
        </View>
      </DewCard>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  textDarkPrimary: { color: '#F8FAFC' },
  textDarkSecondary: { color: '#E2E8F0' },
  textDarkMuted: { color: '#94A3B8' },
  disabledControl: { opacity: 0.6 },

  lockedCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  lockedCardDark: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
  },
  lockedIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  lockedTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  lockedBody: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 6,
    marginBottom: 16,
  },

  heroCard: {
    minHeight: 128,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 100,
  },
  heroAvatarWrap: {
    position: 'relative',
    width: 48,
    height: 48,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroTextCol: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  heroPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 6,
  },
  heroPillDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  heroPillDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  heroPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  heroTitle: {
    fontSize: 16.5,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    marginTop: 4,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#475569',
  },
  heroSupportArt: {
    width: 108,
    height: 108,
    marginRight: -6,
    flexShrink: 0,
  },

  errorBanner: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerDark: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderColor: 'rgba(248, 113, 113, 0.4)',
  },
  errorBannerText: {
    color: brandScale[600],
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },

  channelCard: {
    padding: 14,
    gap: 11,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  channelCardDark: {
    borderColor: 'rgba(148, 163, 184, 0.24)',
    backgroundColor: '#111827',
  },
  channelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  aiRobotArt: {
    width: 54,
    height: 54,
    flexShrink: 0,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  channelTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  specialistTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minWidth: 0,
  },
  channelTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  statusInlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 3,
  },
  greenDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22C55E',
    marginTop: 4.5,
  },
  greenStatusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
    flexShrink: 1,
  },
  aiIconBox: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  aiIconBoxDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderColor: 'rgba(148, 163, 184, 0.28)',
  },
  staffIconBox: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  staffIconBoxDark: {
    backgroundColor: 'rgba(37, 99, 235, 0.2)',
    borderColor: 'rgba(96, 165, 250, 0.35)',
  },
  agentAvatarWrap: {
    position: 'relative',
    width: 46,
    height: 46,
    flexShrink: 0,
  },
  agentAvatarImage: {
    width: 46,
    height: 46,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    backgroundColor: '#EFF6FF',
  },
  agentInitialBox: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  agentInitialBoxDark: {
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    borderColor: 'rgba(96, 165, 250, 0.35)',
  },
  agentInitialText: {
    fontSize: 18,
    fontWeight: '800',
    color: '#334155',
  },
  agentPresenceDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 13,
    height: 13,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  channelDescription: {
    fontSize: 13,
    lineHeight: 20,
    color: '#475569',
  },

  quickPromptsBlock: {
    gap: 8,
  },
  quickPromptsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  quickPromptsLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 7,
  },
  quickChip: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickChipDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  quickChipPressed: {
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },

  agentLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  agentLoadingBoxDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.7)',
    borderColor: 'rgba(148, 163, 184, 0.22)',
  },
  agentLoadingText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  agentStatusPillOnline: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  agentStatusPillOffline: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E2E8F0',
  },
  agentStatusPillOfflineDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(148, 163, 184, 0.3)',
  },
  agentStatusPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  agentStatusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  agentStatusPillCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  agentEmptyBox: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  agentEmptyBoxDark: {
    backgroundColor: 'rgba(217, 119, 6, 0.16)',
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  agentEmptyText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#92400E',
  },

  staffCtaBtn: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#2563EB',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  staffCtaBtnDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  staffCtaBtnEmpty: {
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  staffCtaBtnEmptyDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  staffCtaBtnPressed: {
    backgroundColor: '#F8FAFC',
  },
  staffCtaText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1D4ED8',
    flexShrink: 1,
  },

  contactSummaryContent: {
    padding: 12,
    gap: 10,
  },
  contactSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  contactSummaryPress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
    flex: 1,
  },
  contactSummaryIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  contactIconBoxDark: {
    backgroundColor: '#1E293B',
  },
  contactSummaryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748B',
  },
  contactSummaryValue: {
    marginTop: 1,
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  contactDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  contactHoursRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingLeft: 2,
  },
  contactHoursText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748B',
  },
  zaloBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    flexShrink: 0,
  },
  zaloBadgeBtnDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.9)',
    borderColor: 'rgba(148, 163, 184, 0.3)',
  },
  zaloBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#0F172A',
  },

  faqCardContent: {
    padding: 14,
    gap: 10,
  },
  faqHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  faqHeaderRowDark: {
    borderBottomColor: 'rgba(148, 163, 184, 0.18)',
  },
  faqTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  faqList: {
    gap: 8,
  },
  faqItem: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  faqItemDark: {
    borderColor: 'rgba(148, 163, 184, 0.22)',
  },
  faqQuestionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 9,
    padding: 10,
  },
  faqQuestionBtnPressed: {
    backgroundColor: '#F8FAFC',
  },
  faqQuestionBtnPressedDark: {
    backgroundColor: 'rgba(30, 41, 59, 0.6)',
  },
  faqQuestionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  faqItemIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  faqItemIconBoxDark: {
    backgroundColor: '#1E293B',
  },
  faqQuestionText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '700',
    lineHeight: 19,
    color: '#1E293B',
  },
  faqAnswerBox: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
  },
  faqAnswerBoxDark: {
    borderTopColor: 'rgba(148, 163, 184, 0.16)',
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  faqAnswerText: {
    fontSize: 13,
    lineHeight: 20,
    color: '#475569',
  },

  legalCardContent: {
    padding: 16,
    gap: 12,
  },
  legalTextCol: {
    gap: 4,
  },
  legalTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  legalActionsRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 8,
  },
  legalBtnSecondary: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  legalBtnSecondaryDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  legalBtnSecondaryText: {
    flexShrink: 1,
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '700',
    color: '#334155',
  },
  legalBtnPrimary: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 11,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  legalBtnPrimaryDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  legalBtnPrimaryText: {
    flexShrink: 1,
    fontSize: 10.5,
    lineHeight: 14,
    fontWeight: '700',
    color: '#334155',
  },
});
