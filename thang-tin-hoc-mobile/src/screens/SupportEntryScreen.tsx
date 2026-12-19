import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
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
  Lock,
  Mail,
  MessageCircle,
  Phone,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react-native';
import { AppHeader, AppScreen } from '../components/ui';
import { DewButton } from '../components/dewskill/DewButton';
import { DewCard } from '../components/dewskill/DewCard';
import { DewGradientFill } from '../components/dewskill/DewGradientFill';
import { DewScreenBackdrop } from '../components/dewskill/DewScreenBackdrop';
import { useAuth } from '../app/AuthContext';
import { isFreePortalLocked } from '../utils/freePortalHelper';
import { useIsDewSkillAccount } from '../utils/dewskillTheme';
import { useAppTheme } from '../theme/ThemeContext';
import { dewGradients } from '../theme/dewskillTokens';
import type { AppStackParamList } from '../navigation/types';
import { AI_SUPPORT_WELCOME_CHIPS, openAiSupportConversation } from '../services/aiSupportApi';
import { getMobileImageSource, resolveMobilePublicUrl } from '../services/apiClient';
import { hasCustomAvatarUri } from '../utils/contactAvatars';
import { messageService } from '../services/mockService';
import type { Conversation } from '../types';

type Navigation = NativeStackNavigationProp<AppStackParamList>;

type FaqItem = {
  q: string;
  a: string;
  Icon: typeof Calendar;
};

const TEACHER_FAQS: FaqItem[] = [
  {
    q: 'Làm sao để tạo hoặc đổi lịch dạy cho học viên?',
    a: 'Vào mục "Lịch dạy & điểm danh" trên thanh menu. Chọn một ca dạy trên lưới tuần để chỉnh sửa, hoặc nhấn nút "+ Thêm ca dạy" để xếp lịch mới. Chọn học viên, môn học và khung giờ, sau đó nhấn "Lưu lịch dạy".',
    Icon: Calendar,
  },
  {
    q: 'Quy trình điểm danh bù và xác nhận ca dạy thế nào?',
    a: 'Nếu ca dạy chưa kịp điểm danh trong giờ hoặc học viên học bù, bấm vào ca học > chọn "Yêu cầu điểm danh bù" và ghi rõ lý do. Quản trị viên (Admin) sẽ kiểm tra và duyệt trong vòng 24 giờ làm việc.',
    Icon: ShieldCheck,
  },
  {
    q: 'Cách xem bảng kê lương và đối soát tài chính?',
    a: 'Truy cập mục "Tài chính" trên thanh điều hướng. Tại đây bạn có thể theo dõi chi tiết số buổi đã dạy, thù lao theo từng buổi, trạng thái thanh toán và lịch sử chi trả theo từng tháng.',
    Icon: Award,
  },
  {
    q: 'Cần làm gì khi học viên không vào được link học trực tuyến?',
    a: 'Kiểm tra link phòng Google Meet trong chi tiết ca dạy. Bạn có thể sao chép link phòng học gửi trực tiếp cho học viên qua mục "Hộp thư" hoặc liên hệ ngay với Chuyên viên hỗ trợ kỹ thuật.',
    Icon: BookOpen,
  },
];

const STUDENT_FAQS: FaqItem[] = [
  {
    q: 'Làm thế nào khi link phòng học trực tuyến (Google Meet) bị lỗi?',
    a: 'Trước tiên hãy kiểm tra lại kết nối mạng và tài khoản Google cá nhân. Nếu vẫn không vào được phòng, hãy nhắn tin ngay cho Giảng viên phụ trách qua Hộp thư hoặc nhấn nút trò chuyện với chuyên viên hỗ trợ ở trên.',
    Icon: Calendar,
  },
  {
    q: 'Cách nộp bài tập và xem kết quả chấm thi?',
    a: 'Vào mục "Bài tập và tài nguyên" > Chọn bài tập của buổi học tương ứng > Tải lên file bài làm (Word/Excel) và nhấn "Nộp bài". Kết quả chấm điểm và nhận xét của thầy cô sẽ hiển thị tại đây.',
    Icon: BookOpen,
  },
  {
    q: 'Quy định xin nghỉ học và xếp lịch học bù?',
    a: 'Học viên cần thông báo xin nghỉ trước giờ học ít nhất 2 tiếng thông qua tin nhắn cho giảng viên hoặc nhân viên hỗ trợ. Giảng viên sẽ chủ động xếp lịch bù phù hợp trong tuần.',
    Icon: ShieldCheck,
  },
  {
    q: 'Tôi muốn đổi mật khẩu hoặc đặt mã PIN bảo mật ở đâu?',
    a: 'Truy cập mục "Hồ sơ" trên thanh menu. Tại đây bạn có thể chọn "Thay đổi mật khẩu" hoặc "Khóa mã PIN" để bảo vệ thông tin học tập của mình.',
    Icon: Award,
  },
];

function findDesignatedSupportContact(contacts: Conversation[]) {
  return [...contacts]
    .filter((contact) => ['SUPPORT', 'SUPPORT_AGENT'].includes(String(contact.adminRole || '').toUpperCase()))
    .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online))
      || String(a.name || '').localeCompare(String(b.name || ''), 'vi'))[0] || null;
}

export function SupportEntryScreen() {
  const navigation = useNavigation<Navigation>();
  const { user } = useAuth();
  const { isDark } = useAppTheme();
  const { width } = useWindowDimensions();
  const isDewStudent = useIsDewSkillAccount();
  const isTeacher = user?.role === 'teacher';
  const isWideContacts = width >= 560;

  const [opening, setOpening] = useState<'ai' | 'staff' | null>(null);
  const [choiceError, setChoiceError] = useState('');
  const [designatedAgent, setDesignatedAgent] = useState<Conversation | null>(null);
  const [loadingAgent, setLoadingAgent] = useState(Boolean(user));
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(null);

  const fetchDesignatedAgent = useCallback((isCancelled: () => boolean) => {
    if (!user) {
      setDesignatedAgent(null);
      setLoadingAgent(false);
      return;
    }
    setLoadingAgent(true);
    messageService.conversations(user.role, user)
      .then((contacts) => {
        if (!isCancelled()) {
          setDesignatedAgent(findDesignatedSupportContact(contacts));
          setAvatarFailed(false);
        }
      })
      .catch(() => {
        if (!isCancelled()) {
          setDesignatedAgent(null);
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
      const contacts = await messageService.conversations(user.role, user);
      const contact = findDesignatedSupportContact(contacts);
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

  if (user?.role === 'student' && isFreePortalLocked(user)) {
    return (
      <AppScreen
        safeAreaStyle={{ backgroundColor: isDark ? '#0B1220' : '#F0FDF4' }}
        contentStyle={{ backgroundColor: 'transparent' }}
      >
        <DewScreenBackdrop />
        <AppHeader title="Hỗ trợ" subtitle="Chọn kênh hỗ trợ nhanh 24/7" showBackButton={false} centered compact />
        <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 24 }}>
          <View
            style={[
              styles.lockedCard,
              isDark && styles.lockedCardDark,
            ]}
          >
            <View style={styles.lockedIconWrap}>
              <Lock size={34} color="#D97706" strokeWidth={2.4} />
            </View>
            <Text style={[styles.lockedTitle, isDark && styles.textDarkPrimary]}>
              Hỗ trợ đang khóa
            </Text>
            <Text style={[styles.lockedBody, isDark && styles.textDarkMuted]}>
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

  const welcomeChips = AI_SUPPORT_WELCOME_CHIPS[isTeacher ? 'teacher' : 'student'];
  const faqs = isTeacher ? TEACHER_FAQS : STUDENT_FAQS;
  const aiTitle = isDewStudent ? 'Trợ lý AI GiaSuTinHoc24h' : 'Trợ lý AI Thắng Tin Học';
  const showCustomAvatar = Boolean(
    designatedAgent
    && hasCustomAvatarUri(designatedAgent.avatarUri)
    && !avatarFailed,
  );
  const agentInitial = String(designatedAgent?.name || 'H').trim().charAt(0).toUpperCase() || 'H';

  return (
    <AppScreen
      safeAreaStyle={{ backgroundColor: isDark ? '#0B1220' : '#F0FDF4' }}
      contentStyle={{ backgroundColor: 'transparent', gap: 14, paddingBottom: 16 }}
    >
      <DewScreenBackdrop />

      {/* Hero Header Card */}
      <DewCard accent="emerald" contentStyle={styles.heroCardContent}>
        <View style={styles.heroRow}>
          <View style={styles.heroAvatarWrap}>
            <DewGradientFill colors={dewGradients.primary} direction="diagonal" borderRadius={28} />
            <View pointerEvents="none" style={{ zIndex: 2 }}>
              <Headphones size={28} color="#FFFFFF" strokeWidth={2.3} />
            </View>
          </View>
          <View style={styles.heroTextCol}>
            <View style={[styles.heroPill, isDark && styles.heroPillDark]}>
              <View style={styles.heroPillDot} />
              <Text style={[styles.heroPillText, isDark && styles.textDarkSecondary]}>
                Trung tâm Chăm sóc &amp; Hỗ trợ Tin học
              </Text>
            </View>
            <Text style={[styles.heroTitle, isDark && styles.textDarkPrimary]}>
              Trung tâm Hỗ trợ Thắng Tin Học
            </Text>
            <Text style={[styles.heroSubtitle, isDark && styles.textDarkMuted]}>
              Bạn cần giúp đỡ về bài học, bài tập, lịch dạy hay gặp khó khăn kỹ thuật? Chúng tôi luôn sẵn sàng hỗ trợ bạn 24/7 qua trợ lý AI thông minh hoặc chuyên viên hỗ trợ trực tiếp.
            </Text>
          </View>
        </View>
      </DewCard>

      {choiceError ? (
        <View style={[styles.errorBanner, isDark && styles.errorBannerDark]} accessibilityRole="alert">
          <Text style={styles.errorBannerText}>{choiceError}</Text>
        </View>
      ) : null}

      {/* Channel 1: Trợ lý AI */}
      <DewCard accent="emerald" contentStyle={styles.channelCardContent}>
        <View style={styles.channelHeaderRow}>
          <View style={[styles.aiIconBox, isDark && styles.aiIconBoxDark]}>
            <Bot size={24} color="#16A34A" strokeWidth={2.2} />
          </View>
          <View style={styles.channelTitleCol}>
            <Text style={[styles.channelTitle, isDark && styles.textDarkPrimary]}>
              {aiTitle}
            </Text>
            <View style={styles.statusInlineRow}>
              <View style={styles.greenDot} />
              <Text style={styles.greenStatusText}>Trực tuyến 24/7 • Phản hồi ngay</Text>
            </View>
          </View>
        </View>

        <Text style={[styles.channelDescription, isDark && styles.textDarkMuted]}>
          Giải đáp nhanh mọi kiến thức về Word, Excel, PowerPoint, chứng nhận MOS, IC3, cách giải bài tập và hướng dẫn thao tác trên hệ thống.
        </Text>

        <View style={styles.quickPromptsBlock}>
          <View style={styles.quickPromptsHeader}>
            <Sparkles size={13} color="#F59E0B" />
            <Text style={[styles.quickPromptsLabel, isDark && styles.textDarkMuted]}>
              Gợi ý câu hỏi nhanh:
            </Text>
          </View>
          <View style={styles.chipsWrap}>
            {welcomeChips.map((chip) => (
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
            : <Bot size={18} color="#FFFFFF" strokeWidth={2.3} />}
          label="Hỏi Trợ lý AI ngay"
          onPress={() => { void openAiSupport(); }}
        />
      </DewCard>

      {/* Channel 2: Chuyên viên Hỗ trợ Trực tiếp */}
      <DewCard accent="blue" contentStyle={styles.channelCardContent}>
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
                  { backgroundColor: designatedAgent.online ? '#22C55E' : '#94A3B8' },
                  isDark && { borderColor: '#111827' },
                ]}
              />
            </View>
          ) : (
            <View style={[styles.staffIconBox, isDark && styles.staffIconBoxDark]}>
              <Users size={24} color="#0284C7" strokeWidth={2.2} />
            </View>
          )}
          <View style={styles.channelTitleCol}>
            <Text style={[styles.channelTitle, isDark && styles.textDarkPrimary]}>
              Chuyên viên Hỗ trợ Trực tiếp
            </Text>
            <View style={styles.statusInlineRow}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: designatedAgent?.online ? '#22C55E' : '#2563EB' },
                ]}
              />
              <Text
                style={[
                  styles.staffStatusText,
                  { color: designatedAgent?.online ? '#16A34A' : '#2563EB' },
                ]}
              >
                {designatedAgent
                  ? (designatedAgent.online
                    ? 'Đang trực tuyến • Sẵn sàng hỗ trợ'
                    : 'Chuyên viên phụ trách • Giờ làm việc & ca tối')
                  : 'Đội ngũ nhân sự • Giờ làm việc & ca tối'}
              </Text>
            </View>
          </View>
        </View>

        {loadingAgent ? (
          <View style={[styles.agentLoadingBox, isDark && styles.agentLoadingBoxDark]}>
            <ActivityIndicator size="small" color="#0284C7" />
            <Text style={[styles.agentLoadingText, isDark && styles.textDarkMuted]}>
              Đang tải thông tin chuyên viên hỗ trợ...
            </Text>
          </View>
        ) : designatedAgent ? (
          <View style={[styles.agentInfoBox, isDark && styles.agentInfoBoxDark]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.agentInfoEyebrow, isDark && { color: '#7DD3FC' }]}>
                CHUYÊN VIÊN PHỤ TRÁCH
              </Text>
              <Text style={[styles.agentInfoName, isDark && styles.textDarkPrimary]} numberOfLines={1}>
                {designatedAgent.name}
              </Text>
            </View>
            <View
              style={[
                styles.agentStatusPill,
                designatedAgent.online
                  ? styles.agentStatusPillOnline
                  : (isDark ? styles.agentStatusPillOfflineDark : styles.agentStatusPillOffline),
              ]}
            >
              <View
                style={[
                  styles.agentStatusPillDot,
                  { backgroundColor: designatedAgent.online ? '#22C55E' : '#94A3B8' },
                ]}
              />
              <Text
                style={[
                  styles.agentStatusPillText,
                  {
                    color: designatedAgent.online
                      ? '#15803D'
                      : (isDark ? '#CBD5E1' : '#475569'),
                  },
                ]}
              >
                {designatedAgent.online ? 'Trực tuyến' : 'Ngoại tuyến'}
              </Text>
            </View>
          </View>
        ) : (
          <View style={[styles.agentEmptyBox, isDark && styles.agentEmptyBoxDark]}>
            <Text style={[styles.agentEmptyText, isDark && { color: '#FDE68A' }]}>
              Hiện chưa có chuyên viên hỗ trợ nào được phân công.
            </Text>
          </View>
        )}

        <Text style={[styles.channelDescription, isDark && styles.textDarkMuted]}>
          Trò chuyện trực tiếp 1-1 với nhân viên trung tâm để xử lý các vấn đề tài khoản, học phí, lịch học, lỗi phòng học trực tuyến hoặc khiếu nại đào tạo.
        </Text>

        <View style={styles.bulletsList}>
          {[
            'Hỗ trợ bảo lưu, chuyển lịch và mở khóa tài khoản',
            'Giải đáp thắc mắc về học phí và hóa đơn thanh toán',
            'Thời gian phản hồi thông thường: dưới 5 phút',
          ].map((item) => (
            <View key={item} style={styles.bulletRow}>
              <ShieldCheck size={15} color="#22C55E" />
              <Text style={[styles.bulletText, isDark && styles.textDarkMuted]}>
                {item}
              </Text>
            </View>
          ))}
        </View>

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
            <ActivityIndicator size="small" color="#15803D" />
          ) : (
            <MessageCircle size={17} color={designatedAgent ? '#15803D' : '#94A3B8'} strokeWidth={2.3} />
          )}
          <Text
            numberOfLines={1}
            style={[
              styles.staffCtaText,
              isDark && designatedAgent && { color: '#4ADE80' },
              !designatedAgent && { color: '#94A3B8' },
            ]}
          >
            {designatedAgent ? `Trò chuyện với ${designatedAgent.name}` : 'Chưa có chuyên viên phụ trách'}
          </Text>
        </Pressable>
      </DewCard>

      {/* Quick Contact Cards */}
      <View style={isWideContacts ? styles.contactsGridWide : styles.contactsGridStack}>
        <DewCard
          style={isWideContacts ? styles.contactCardFlex : undefined}
          contentStyle={styles.contactCardContent}
        >
          <Pressable
            onPress={() => { void Linking.openURL('tel:0984623486'); }}
            style={styles.contactMainPress}
            accessibilityRole="button"
            accessibilityLabel="Gọi Hotline hỗ trợ 0984 623 486"
          >
            <View style={[styles.contactIconBox, isDark && styles.contactIconBoxDark]}>
              <Phone size={18} color={isDark ? '#CBD5E1' : '#334155'} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.contactLabel, isDark && styles.textDarkMuted]}>
                Hotline / Zalo hỗ trợ
              </Text>
              <Text style={[styles.contactValue, isDark && styles.textDarkPrimary]} numberOfLines={1}>
                0984 623 486
              </Text>
            </View>
          </Pressable>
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
            <Text style={[styles.zaloBadgeText, isDark && { color: '#4ADE80' }]}>Zalo</Text>
            <ExternalLink size={11} color={isDark ? '#4ADE80' : '#15803D'} />
          </Pressable>
        </DewCard>

        <DewCard
          style={isWideContacts ? styles.contactCardFlex : undefined}
          contentStyle={styles.contactCardContent}
        >
          <Pressable
            onPress={() => { void Linking.openURL('mailto:support@giasutinhoc24h.com'); }}
            style={styles.contactMainPress}
            accessibilityRole="button"
            accessibilityLabel="Gửi email tới support@giasutinhoc24h.com"
          >
            <View style={[styles.contactIconBox, isDark && styles.contactIconBoxDark]}>
              <Mail size={18} color={isDark ? '#CBD5E1' : '#334155'} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.contactLabel, isDark && styles.textDarkMuted]}>
                Email liên hệ
              </Text>
              <Text style={[styles.contactValue, isDark && styles.textDarkPrimary]} numberOfLines={1}>
                support@giasutinhoc24h.com
              </Text>
            </View>
          </Pressable>
        </DewCard>

        <DewCard
          style={isWideContacts ? styles.contactCardFlex : undefined}
          contentStyle={styles.contactCardContent}
        >
          <View style={styles.contactMainPress}>
            <View style={[styles.contactIconBox, isDark && styles.contactIconBoxDark]}>
              <Clock size={18} color={isDark ? '#CBD5E1' : '#334155'} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.contactLabel, isDark && styles.textDarkMuted]}>
                Thời gian làm việc
              </Text>
              <Text style={[styles.contactValue, isDark && styles.textDarkPrimary]}>
                08:00 – 21:30 hàng ngày
              </Text>
            </View>
          </View>
        </DewCard>
      </View>

      {/* Frequently Asked Questions (FAQ) */}
      <DewCard contentStyle={styles.faqCardContent}>
        <View style={[styles.faqHeaderRow, isDark && styles.faqHeaderRowDark]}>
          <HelpCircle size={20} color="#16A34A" />
          <Text style={[styles.faqTitle, isDark && styles.textDarkPrimary]}>
            Câu hỏi thường gặp (FAQ)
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
                      {faq.q}
                    </Text>
                  </View>
                  <View style={{ transform: [{ rotate: isOpen ? '180deg' : '0deg' }] }}>
                    <ChevronDown size={18} color={isOpen ? '#16A34A' : '#94A3B8'} />
                  </View>
                </Pressable>
                {isOpen ? (
                  <View style={[styles.faqAnswerBox, isDark && styles.faqAnswerBoxDark]}>
                    <Text style={[styles.faqAnswerText, isDark && styles.textDarkMuted]}>
                      {faq.a}
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </DewCard>

      {/* Điều khoản & Bảo mật */}
      <DewCard contentStyle={styles.legalCardContent}>
        <View style={styles.legalTextCol}>
          <Text style={[styles.legalTitle, isDark && styles.textDarkPrimary]}>
            Điều khoản sử dụng &amp; Chính sách bảo mật
          </Text>
          <Text style={[styles.legalSubtitle, isDark && styles.textDarkMuted]}>
            Xem quy định bảo vệ dữ liệu học tập, quyền thiết bị và điều khoản sử dụng tài khoản GiaSuTinHoc24h / Thắng Tin Học.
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
              Điều khoản sử dụng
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
            <ShieldCheck size={14} color={isDark ? '#4ADE80' : '#166534'} />
            <Text style={[styles.legalBtnPrimaryText, isDark && { color: '#4ADE80' }]}>
              Chính sách bảo mật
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
    borderRadius: 24,
    padding: 24,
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
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  lockedTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  lockedBody: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 20,
  },

  heroCardContent: {
    padding: 18,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  heroAvatarWrap: {
    position: 'relative',
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.5)',
    flexShrink: 0,
  },
  heroTextCol: {
    flex: 1,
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
    borderColor: '#BBF7D0',
    marginBottom: 8,
  },
  heroPillDark: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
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
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  heroSubtitle: {
    marginTop: 5,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#475569',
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
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 19,
  },

  channelCardContent: {
    padding: 18,
    gap: 14,
  },
  channelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  channelTitleCol: {
    flex: 1,
    minWidth: 0,
  },
  channelTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  statusInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  greenDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  greenStatusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#16A34A',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  staffStatusText: {
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
  aiIconBox: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#D1FAE5',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  aiIconBoxDark: {
    backgroundColor: 'rgba(22, 163, 74, 0.18)',
    borderColor: 'rgba(74, 222, 128, 0.3)',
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
    fontSize: 13.5,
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
    flexWrap: 'wrap',
    gap: 7,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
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
    backgroundColor: '#ECFDF5',
    borderColor: '#86EFAC',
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
  agentInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  agentInfoBoxDark: {
    backgroundColor: 'rgba(14, 116, 144, 0.18)',
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  agentInfoEyebrow: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
    color: '#0369A1',
  },
  agentInfoName: {
    marginTop: 2,
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  agentStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  agentStatusPillOnline: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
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

  bulletsList: {
    gap: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bulletText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: '#475569',
  },

  staffCtaBtn: {
    minHeight: 46,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#86EFAC',
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  staffCtaBtnDark: {
    backgroundColor: '#0F172A',
    borderColor: 'rgba(74, 222, 128, 0.5)',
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
    backgroundColor: '#F0FDF4',
  },
  staffCtaText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#15803D',
    flexShrink: 1,
  },

  contactsGridWide: {
    flexDirection: 'row',
    gap: 12,
  },
  contactsGridStack: {
    gap: 10,
  },
  contactCardFlex: {
    flex: 1,
  },
  contactCardContent: {
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  contactMainPress: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  contactIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  contactIconBoxDark: {
    backgroundColor: '#1E293B',
  },
  contactLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
  },
  contactValue: {
    marginTop: 2,
    fontSize: 13.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  zaloBadgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    flexShrink: 0,
  },
  zaloBadgeBtnDark: {
    backgroundColor: 'rgba(22, 163, 74, 0.18)',
    borderColor: 'rgba(74, 222, 128, 0.35)',
  },
  zaloBadgeText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#15803D',
  },

  faqCardContent: {
    padding: 18,
    gap: 12,
  },
  faqHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  faqHeaderRowDark: {
    borderBottomColor: 'rgba(148, 163, 184, 0.18)',
  },
  faqTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  faqList: {
    gap: 10,
  },
  faqItem: {
    borderRadius: 14,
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
    gap: 10,
    padding: 13,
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
  legalSubtitle: {
    fontSize: 12,
    lineHeight: 18,
    color: '#64748B',
  },
  legalActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  legalBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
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
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  legalBtnPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  legalBtnPrimaryDark: {
    backgroundColor: 'rgba(22, 163, 74, 0.18)',
    borderColor: 'rgba(74, 222, 128, 0.35)',
  },
  legalBtnPrimaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
  },
});
