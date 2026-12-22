import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Rocket,
  ShieldCheck,
  Smile,
  Sparkles,
  Zap,
} from 'lucide-react-native';
import { DewGradientFill } from './dewskill/DewGradientFill';
import { DewSkillMascotAvatar } from './dailyPractice/DewSkillMascotAvatar';
import { useGameSounds } from './dailyPractice/useGameSounds';
import { triggerDewHaptic } from '../utils/dewHaptics';
import { isDewRecordingQuiet } from '../utils/dewRecordingMode';
import { mobileApiRequest } from '../services/apiClient';
import { DuoButton } from './duo/DuoButton';

import {
  FREE_PORTAL_COURSE_NAME,
  hasRealCourseEnrollment,
  isFreePortalLocked,
  isFreePortalMenu,
} from '../utils/freePortalHelper';

export {
  FREE_PORTAL_COURSE_NAME,
  hasRealCourseEnrollment,
  isFreePortalLocked,
  isFreePortalMenu,
};

export function FreeFeatureLockModal({
  visible: _visible,
  onClose: _onClose,
  onUnlocked: _onUnlocked,
}: {
  visible: boolean;
  onClose: () => void;
  onUnlocked?: () => void;
}) {
  return null;
}

const SURVEY_SOURCES = [
  { id: 'google', label: 'Tìm kiếm Google', hint: 'Qua tìm kiếm trên mạng' },
  { id: 'tiktok', label: 'TikTok', hint: 'Qua video ngắn & chia sẻ mẹo hay' },
  { id: 'facebook', label: 'Facebook', hint: 'Qua fanpage, bài viết hoặc nhóm' },
  { id: 'referral', label: 'Bạn bè / Người thân', hint: 'Được người quen giới thiệu' },
  { id: 'other', label: 'Nguồn khác', hint: 'YouTube, hội thảo, diễn đàn...' },
];

const SURVEY_LEVELS = [
  { id: 'beginner', label: 'Mới bắt đầu từ con số 0', hint: 'Chưa quen thao tác máy tính, muốn học từng bước.' },
  { id: 'some', label: 'Đã biết cơ bản, muốn học cho vững', hint: 'Dùng được Word/Excel sơ sơ nhưng vẫn hay lúng túng.' },
  { id: 'advanced', label: 'Đã có nền tảng, muốn luyện nâng cao', hint: 'Muốn tăng tốc và chuẩn hóa kỹ năng văn phòng.' },
];

const SURVEY_FEARS = [
  { id: 'scam', label: 'Lo ngại về độ uy tín & chất lượng khóa học' },
  { id: 'no_guidance', label: 'Ngại đăng ký xong lại phải tự học một mình' },
  { id: 'not_understand', label: 'Sợ học online xem video xong không hiểu bài' },
  { id: 'no_support', label: 'Sợ gặp chỗ khó không có người giải đáp ngay' },
  { id: 'none', label: 'Mình rất hào hứng, chỉ muốn học thử ngay!' },
];

const FEAR_NOTES: Record<string, string> = {
  scam: 'An tâm nhé: bạn đang trải nghiệm học thử miễn phí hoàn toàn, chưa cần đóng bất kỳ khoản phí nào.',
  no_guidance: 'Phần luyện tập luôn mở sẵn. Khi đăng ký khóa chính thức, giảng viên sẽ đồng hành hướng dẫn sát sao.',
  not_understand: 'Mỗi video đều có điểm dừng tương tác, bài tập thực hành và gợi ý từng bước khi bạn làm chưa đúng.',
  no_support: 'Bạn luôn có Trợ lý AI hỗ trợ trong bài học, và có thể đăng ký lớp 1 kèm 1 bất cứ lúc nào cần.',
  none: 'Tuyệt vời! Chúc bạn có những giờ học thật hứng khởi - khi nào cần người kèm riêng, tụi mình luôn sẵn sàng.',
};

const TRACK_BADGES: Record<string, { badge: string; title: string; subtitle: string }> = {
  beginner: {
    badge: 'LỘ TRÌNH KHỞI ĐỘNG TỪ CON SỐ 0',
    title: 'Làm chủ thao tác & Word/Excel nền tảng',
    subtitle: 'Bắt đầu với bài tập tương tác 5 phút/ngày, giải thích từng bước dễ hiểu.',
  },
  some: {
    badge: 'LỘ TRÌNH CHUẨN HÓA VĂN PHÒNG',
    title: 'Hệ thống lại Word · Excel · PowerPoint',
    subtitle: 'Luyện phím tắt, công thức thực chiến và sửa lỗi ngay trong lúc làm bài.',
  },
  advanced: {
    badge: 'LỘ TRÌNH TĂNG TỐC & CHỨNG CHỈ',
    title: 'Thực chiến nâng cao & Chinh phục MOS',
    subtitle: 'Thử thách các bài mô phỏng Ribbon, hàm nâng cao và chuỗi ngày bứt phá.',
  },
};

const STARTER_PERKS = [
  { key: 'xp', title: '+60 XP mỗi ngày', sub: 'Nạp mới lúc 00:00 để luyện tập mỗi ngày', bg: '#FEF9C3', border: '#FDE68A', accent: '#D97706' },
  { key: 'quiz', title: 'Bài tập tương tác 3D', sub: 'Chạm chọn, ghép nối, mô phỏng Ribbon trực quan', bg: '#DCFCE7', border: '#BBF7D0', accent: '#15803D' },
  { key: 'ai', title: 'Trợ lý AI giải đáp', sub: 'Hỗ trợ gợi ý nhanh khi gặp câu hỏi khó', bg: '#E0F2FE', border: '#BAE6FD', accent: '#0284C7' },
  { key: 'streak', title: 'Chuỗi học & Bảng xếp hạng', sub: 'Mở rương thưởng & nhận phụ kiện Mascot', bg: '#FCE7F3', border: '#FBCFE8', accent: '#BE185D' },
] as const;

export function FreeSurveyModal({
  visible,
  userName,
  onDone,
}: {
  visible: boolean;
  userName?: string;
  onDone: () => void;
}) {
  const playGameSound = useGameSounds();
  const [step, setStep] = useState<'survey' | 'celebration'>('survey');
  const [surveyStep, setSurveyStep] = useState(0);
  const [source, setSource] = useState('');
  const [sourceNote, setSourceNote] = useState('');
  const [level, setLevel] = useState('');
  const [fear, setFear] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const useNative = Platform.OS !== 'web';
  const stepOpacity = useRef(new Animated.Value(1)).current;
  const stepRise = useRef(new Animated.Value(0)).current;
  const mascotScale = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(1 / 3)).current;
  const celebScale = useRef(new Animated.Value(0.84)).current;
  const celebHalo = useRef(new Animated.Value(1)).current;

  const firstName = String(userName || '').trim().split(/\s+/).filter(Boolean).pop() || 'bạn';

  useEffect(() => {
    if (!visible) return;
    setStep('survey');
    setSurveyStep(0);
    setError('');
  }, [visible]);

  useEffect(() => {
    if (!visible || step !== 'survey') return undefined;
    stepOpacity.setValue(0);
    stepRise.setValue(12);
    const anim = Animated.parallel([
      Animated.timing(stepOpacity, { toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: useNative }),
      Animated.spring(stepRise, { toValue: 0, friction: 8, tension: 95, useNativeDriver: useNative }),
    ]);
    const barAnim = Animated.timing(progressAnim, {
      toValue: (surveyStep + 1) / 3,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    barAnim.start();
    return () => {
      anim.stop();
      barAnim.stop();
    };
  }, [progressAnim, step, stepOpacity, stepRise, surveyStep, useNative, visible]);

  useEffect(() => {
    if (!visible || step !== 'celebration') return undefined;
    celebScale.setValue(0.84);
    celebHalo.setValue(1);
    const enter = Animated.spring(celebScale, { toValue: 1, friction: 6, tension: 100, useNativeDriver: useNative });
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(celebHalo, { toValue: 1.08, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: useNative }),
        Animated.timing(celebHalo, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: useNative }),
      ]),
    );
    enter.start();
    pulse.start();
    return () => {
      enter.stop();
      pulse.stop();
    };
  }, [celebHalo, celebScale, step, useNative, visible]);

  const bounceMascot = () => {
    mascotScale.setValue(0.88);
    Animated.spring(mascotScale, { toValue: 1, friction: 5, tension: 160, useNativeDriver: useNative }).start();
  };

  const handleSelectChoice = (setter: () => void) => {
    triggerDewHaptic('selection');
    if (!isDewRecordingQuiet()) playGameSound('tap');
    setter();
    setError('');
    bounceMascot();
  };

  const handleNext = () => {
    if (surveyStep === 0) {
      if (!source) {
        triggerDewHaptic('wrong');
        setError('Vui lòng chọn một kênh bạn biết đến chúng tôi nhé.');
        return;
      }
      if (source === 'other' && sourceNote.trim().length < 2) {
        triggerDewHaptic('wrong');
        setError('Bạn ghi giúp tụi mình nguồn bạn biết đến nhé (ví dụ: YouTube...).');
        return;
      }
    }
    if (surveyStep === 1 && !level) {
      triggerDewHaptic('wrong');
      setError('Hãy chọn mức độ hiện tại để hệ thống gợi ý bài học phù hợp.');
      return;
    }
    triggerDewHaptic('medium');
    if (!isDewRecordingQuiet()) playGameSound('correct');
    setError('');
    setSurveyStep((cur) => Math.min(2, cur + 1));
  };

  const handleSubmit = async () => {
    if (!source || !level || !fear) {
      triggerDewHaptic('wrong');
      setError('Bạn chọn giúp mình đầy đủ cả 3 bước nhé.');
      return;
    }
    if (source === 'other' && sourceNote.trim().length < 2) {
      triggerDewHaptic('wrong');
      setError('Bạn ghi giúp tụi mình nguồn bạn biết đến nhé.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await mobileApiRequest('/auth/free-survey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source,
          sourceNote: sourceNote.trim(),
          level,
          fear,
        }),
      });
      await AsyncStorage.setItem('dewskill_survey_level', level).catch(() => {});
      if (Platform.OS === 'web') {
        try { globalThis.localStorage?.setItem('dewskill_survey_level', level); } catch { /* ignore */ }
      }
      triggerDewHaptic('celebration');
      if (!isDewRecordingQuiet()) playGameSound('win');
      setStep('celebration');
    } catch (err: unknown) {
      triggerDewHaptic('wrong');
      setError(err instanceof Error ? err.message : 'Không thể lưu thông tin. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  if (!visible) return null;

  const canAdvance = surveyStep === 0
    ? Boolean(source) && (source !== 'other' || sourceNote.trim().length >= 2)
    : surveyStep === 1
      ? Boolean(level)
      : Boolean(fear);

  const trackMeta = TRACK_BADGES[level] || TRACK_BADGES.beginner;
  const progressBarWidth = progressAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  if (step === 'celebration') {
    return (
      <Modal visible={visible} transparent animationType="fade">
        <View
          style={[
            styles.surveyBackdrop,
            Platform.OS === 'web' && ({
              backdropFilter: 'blur(12px)',
              WebkitBackdropFilter: 'blur(12px)',
            } as never),
          ]}
        >
          <Animated.View
            style={[
              styles.surveyGlassCard,
              styles.celebCard,
              { transform: [{ scale: celebScale }] },
              Platform.OS === 'web' && ({
                backdropFilter: 'blur(22px) saturate(160%)',
                WebkitBackdropFilter: 'blur(22px) saturate(160%)',
                boxShadow: '0 20px 48px rgba(15, 23, 42, 0.14), inset 0 2px 0 rgba(255, 255, 255, 0.98)',
              } as never),
            ]}
          >
            <DewGradientFill colors={['#F8FAFC', '#F8FAFC', '#FFFFFF']} direction="vertical" borderRadius={28} />
            <ScrollView contentContainerStyle={styles.celebContent} showsVerticalScrollIndicator={false}>
              <View style={styles.celebPodiumWrap}>
                <Animated.View style={[styles.celebHaloOuter, { transform: [{ scale: celebHalo }] }]} />
                <View style={styles.celebHaloInner}>
                  <DewSkillMascotAvatar size={84} mascotId="default" />
                </View>
                <View style={styles.celebXpBadge}>
                  <Zap size={12} color="#78350F" fill="#FDE047" />
                  <Text style={styles.celebXpBadgeText}>+60 XP Sẵn Sàng</Text>
                </View>
              </View>

              <View style={styles.celebTrackPill}>
                <Sparkles size={12} color="#334155" />
                <Text style={styles.celebTrackPillText}>{trackMeta.badge}</Text>
              </View>

              <Text style={styles.celebTitle}>{`Chào mừng ${firstName} đến với GiaSuTinHoc24h!`}</Text>
              <Text style={styles.celebTrackName}>{trackMeta.title}</Text>
              <Text style={styles.celebDesc}>{trackMeta.subtitle}</Text>

              <View style={styles.celebPerksGrid}>
                {STARTER_PERKS.map((perk) => (
                  <View key={perk.key} style={[styles.celebPerkCard, { backgroundColor: perk.bg, borderColor: perk.border }]}>
                    <Text style={[styles.celebPerkTitle, { color: perk.accent }]} numberOfLines={1}>
                      {perk.title}
                    </Text>
                    <Text style={styles.celebPerkSub} numberOfLines={2}>
                      {perk.sub}
                    </Text>
                  </View>
                ))}
              </View>

              <DuoButton
                variant="primary"
                size="lg"
                fullWidth
                icon={<Rocket size={17} color="#FFFFFF" />}
                text="Khám phá bài học đầu tiên ngay"
                rightIcon={<ArrowRight size={17} color="#FFFFFF" />}
                onPress={() => {
                  triggerDewHaptic('complete');
                  if (!isDewRecordingQuiet()) playGameSound('tap');
                  onDone();
                }}
              />
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View
        style={[
          styles.surveyBackdrop,
          Platform.OS === 'web' && ({
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
          } as never),
        ]}
      >
        <View
          style={[
            styles.surveyGlassCard,
            Platform.OS === 'web' && ({
              backdropFilter: 'blur(22px) saturate(160%)',
              WebkitBackdropFilter: 'blur(22px) saturate(160%)',
              boxShadow: '0 16px 40px rgba(15, 23, 42, 0.12), inset 0 2px 0 rgba(255, 255, 255, 0.98)',
            } as never),
          ]}
        >
          {/* ── Phần đầu sáng giọt nước ── */}
          <View style={styles.surveyLightHeader}>
            <View style={styles.surveyProgressTrackAnimated}>
              <Animated.View style={[styles.surveyProgressFillAnimated, { width: progressBarWidth }]} />
            </View>
            <View style={styles.surveyTitleRow}>
              <Animated.View
                style={[
                  styles.surveyMascotOrb,
                  { transform: [{ scale: mascotScale }] },
                  Platform.OS === 'web' && ({
                    backgroundImage: 'radial-gradient(circle at 32% 22%, rgba(255, 255, 255, 0.96) 0%, rgba(240, 253, 244, 0.55) 55%, rgba(187, 247, 208, 0.35) 100%)',
                    boxShadow: '0 8px 20px rgba(15, 23, 42, 0.10), inset 0 3px 8px rgba(255, 255, 255, 0.95)',
                  } as never),
                ]}
              >
                <DewSkillMascotAvatar size={34} mascotId="default" />
              </Animated.View>
              <View style={{ flex: 1 }}>
                <Text style={styles.surveyHeaderTitle}>
                  {`Cá nhân hóa lộ trình · ${surveyStep + 1}/3`}
                </Text>
                <Text style={styles.surveyHeaderSub}>
                  {`Thiết lập trải nghiệm cho ${firstName}`}
                </Text>
              </View>
            </View>
          </View>

          <ScrollView style={styles.meetBody} contentContainerStyle={styles.surveyBodyContent}>
            <Animated.View style={{ opacity: stepOpacity, transform: [{ translateY: stepRise }], gap: 10 }}>
            {error ? (
              <View style={[styles.errorBox, { borderColor: '#FECDD3', backgroundColor: '#FFF1F2' }]}>
                <Text style={[styles.errorText, { color: '#BE123C' }]}>{error}</Text>
              </View>
            ) : null}

            {surveyStep === 0 ? (
              <View style={styles.surveySection}>
                <Text style={styles.surveyQuestion}>Cơ duyên nào đưa bạn đến với GiaSuTinHoc24h?</Text>
                <View style={styles.surveyOptionsList}>
                  {SURVEY_SOURCES.map((item) => {
                    const active = source === item.id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => handleSelectChoice(() => setSource(item.id))}
                        style={({ pressed }) => [
                          styles.surveyChoiceCard,
                          active && styles.surveyChoiceCardActive,
                          pressed && { transform: [{ scale: 0.985 }] },
                        ]}
                      >
                        <View style={styles.surveyChoiceLeft}>
                          <Text style={[styles.surveyChoiceLabel, active && styles.surveyChoiceLabelActive]}>
                            {item.label}
                          </Text>
                          {item.hint ? <Text style={styles.surveyChoiceHint}>{item.hint}</Text> : null}
                        </View>
                        <View style={[styles.surveyRadio, active && styles.surveyRadioActive]}>
                          {active ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                {source === 'other' ? (
                  <TextInput
                    value={sourceNote}
                    onChangeText={(t) => { setSourceNote(t); if (error) setError(''); }}
                    placeholder="Ví dụ: YouTube, nhóm học tập, hội thảo..."
                    placeholderTextColor="#94A3B8"
                    style={[styles.input, { marginTop: 8, borderRadius: 16 }]}
                  />
                ) : null}
              </View>
            ) : surveyStep === 1 ? (
              <View style={styles.surveySection}>
                <Text style={styles.surveyQuestion}>Kỹ năng Tin học của bạn đang ở mức nào?</Text>
                <View style={styles.surveyOptionsList}>
                  {SURVEY_LEVELS.map((item, idx) => {
                    const active = level === item.id;
                    const bars = idx + 1;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => handleSelectChoice(() => setLevel(item.id))}
                        style={({ pressed }) => [
                          styles.surveyChoiceCard,
                          active && styles.surveyChoiceCardActive,
                          pressed && { transform: [{ scale: 0.985 }] },
                        ]}
                      >
                        <View style={styles.surveyChoiceRow}>
                          <View style={[styles.surveyLevelIconBox, active && styles.surveyLevelIconBoxActive]}>
                            <View style={styles.surveyLevelBars}>
                              {[1, 2, 3].map((n) => (
                                <View
                                  key={n}
                                  style={[
                                    styles.surveyLevelBar,
                                    { height: n === 1 ? 6 : n === 2 ? 10 : 15 },
                                    n <= bars
                                      ? { backgroundColor: active ? '#16A34A' : '#22C55E' }
                                      : { backgroundColor: '#CBD5E1' },
                                  ]}
                                />
                              ))}
                            </View>
                          </View>
                          <View style={styles.surveyChoiceLeft}>
                            <Text style={[styles.surveyChoiceLabel, active && styles.surveyChoiceLabelActive]}>
                              {item.label}
                            </Text>
                            {item.hint ? <Text style={styles.surveyChoiceHint}>{item.hint}</Text> : null}
                          </View>
                        </View>
                        <View style={[styles.surveyRadio, active && styles.surveyRadioActive]}>
                          {active ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : (
              <View style={styles.surveySection}>
                <Text style={styles.surveyQuestion}>Điều gì khiến bạn băn khoăn nhất khi học online?</Text>
                <View style={styles.surveyOptionsList}>
                  {SURVEY_FEARS.map((item) => {
                    const active = fear === item.id;
                    const isExcited = item.id === 'none';
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => handleSelectChoice(() => setFear(item.id))}
                        style={({ pressed }) => [
                          styles.surveyChoiceCard,
                          active && styles.surveyChoiceCardActive,
                          pressed && { transform: [{ scale: 0.985 }] },
                        ]}
                      >
                        <View style={styles.surveyChoiceRow}>
                          {isExcited ? <Smile size={18} color="#16A34A" /> : null}
                          <View style={styles.surveyChoiceLeft}>
                            <Text style={[styles.surveyChoiceLabel, active && styles.surveyChoiceLabelActive]}>
                              {item.label}
                            </Text>
                          </View>
                        </View>
                        <View style={[styles.surveyRadio, active && styles.surveyRadioActive]}>
                          {active ? <Check size={12} color="#FFFFFF" strokeWidth={3} /> : null}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
                {fear && FEAR_NOTES[fear] ? (
                  <View style={styles.surveyFearNoteBox}>
                    <ShieldCheck size={16} color="#334155" style={{ marginTop: 1 }} />
                    <Text style={styles.surveyFearNoteText}>{FEAR_NOTES[fear]}</Text>
                  </View>
                ) : null}
              </View>
            )}
            </Animated.View>
          </ScrollView>

          {/* ── Hàng nút chân modal (có Quay lại + Bỏ qua + Tiếp tục) ── */}
          <View style={styles.surveyFooter}>
            {surveyStep > 0 ? (
              <Pressable
                onPress={() => {
                  triggerDewHaptic('tap');
                  setError('');
                  setSurveyStep((cur) => Math.max(0, cur - 1));
                }}
                style={({ pressed }) => [styles.surveyBackBtn, pressed && { opacity: 0.8 }]}
              >
                <ArrowLeft size={15} color="#334155" />
                <Text style={styles.surveyBackBtnText}>Quay lại</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  if (saving) return;
                  triggerDewHaptic('tap');
                  onDone();
                }}
                style={({ pressed }) => [styles.surveyBackBtn, pressed && { opacity: 0.8 }]}
                accessibilityRole="button"
                accessibilityLabel="Bỏ qua khảo sát"
              >
                <Text style={styles.surveyBackBtnText}>Bỏ qua</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => { if (surveyStep < 2) handleNext(); else void handleSubmit(); }}
              disabled={saving || !canAdvance}
              style={({ pressed }) => [
                styles.surveyPrimaryBtn,
                !(saving || !canAdvance) && Platform.OS === 'web' && ({
                  backgroundImage: 'linear-gradient(180deg, #DC2626 0%, #B91C1C 46%, #991B1B 100%)',
                  boxShadow: '0 8px 20px rgba(153, 27, 27, 0.28), inset 0 2px 3px rgba(255, 255, 255, 0.35), inset 0 -3px 6px rgba(127, 29, 29, 0.36)',
                } as never),
                (saving || !canAdvance) && styles.surveyPrimaryBtnDisabled,
                pressed && !(saving || !canAdvance) && { transform: [{ scale: 0.99 }] },
              ]}
            >
              {!(saving || !canAdvance) && Platform.OS !== 'web' ? (
                <DewGradientFill colors={['#DC2626', '#B91C1C', '#991B1B']} direction="vertical" borderRadius={999} />
              ) : null}
              {!(saving || !canAdvance) ? <View pointerEvents="none" style={styles.surveyBtnGloss} /> : null}
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.surveyPrimaryBtnText}>
                    {surveyStep < 2 ? 'Tiếp tục' : 'Bắt đầu học ngay'}
                  </Text>
                  <ArrowRight size={15} color="#FFFFFF" />
                </>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  surveyBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  surveyGlassCard: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#0F172A',
    shadowOpacity: 0.14,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  surveyLightHeader: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.85)',
  },
  surveyProgressRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  surveyProgressSeg: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(226, 232, 240, 0.85)',
  },
  surveyProgressSegActive: {
    backgroundColor: '#22C55E',
  },
  surveyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  surveyMascotOrb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(240, 253, 244, 0.78)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  surveyHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  surveyHeaderSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803D',
    marginTop: 2,
  },
  surveyProgressTrackAnimated: {
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(226, 232, 240, 0.9)',
    overflow: 'hidden',
    marginBottom: 14,
  },
  surveyProgressFillAnimated: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#22C55E',
  },
  celebCard: {
    position: 'relative',
  },
  celebContent: {
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  celebPodiumWrap: {
    width: '100%',
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  celebHaloOuter: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(187, 247, 208, 0.55)',
  },
  celebHaloInner: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#86EFAC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebXpBadge: {
    position: 'absolute',
    bottom: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FDE047',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  celebXpBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    color: '#78350F',
  },
  celebTrackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    marginTop: 4,
  },
  celebTrackPillText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#15803D',
    letterSpacing: 0.4,
  },
  celebTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0F172A',
    textAlign: 'center',
    lineHeight: 26,
  },
  celebTrackName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#15803D',
    textAlign: 'center',
  },
  celebDesc: {
    fontSize: 12.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 4,
  },
  celebPerksGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  celebPerkCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 2,
  },
  celebPerkTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  celebPerkSub: {
    fontSize: 11,
    fontWeight: '500',
    color: '#334155',
    lineHeight: 15,
  },
  surveyBodyContent: {
    padding: 20,
    gap: 10,
  },
  surveySection: {
    gap: 10,
  },
  surveyQuestion: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    lineHeight: 21,
    marginBottom: 4,
  },
  surveyOptionsList: {
    gap: 10,
  },
  surveyChoiceCard: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.85)',
  },
  surveyChoiceCardActive: {
    backgroundColor: 'rgba(240, 253, 244, 0.88)',
    borderColor: '#22C55E',
    borderWidth: 1.5,
  },
  surveyChoiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  surveyChoiceLeft: {
    flex: 1,
    minWidth: 0,
  },
  surveyChoiceLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    lineHeight: 19,
  },
  surveyChoiceLabelActive: {
    color: '#0F172A',
  },
  surveyChoiceHint: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  surveyRadio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  surveyRadioActive: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  surveyLevelIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(241, 245, 249, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  surveyLevelIconBoxActive: {
    backgroundColor: 'rgba(220, 252, 231, 0.85)',
  },
  surveyLevelBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    height: 16,
  },
  surveyLevelBar: {
    width: 5,
    borderRadius: 3,
  },
  surveyFearNoteBox: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(240, 253, 244, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(187, 247, 208, 0.8)',
  },
  surveyFearNoteText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: '#166534',
    lineHeight: 18,
  },
  surveyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 4,
  },
  surveyBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    flexShrink: 0,
  },
  surveyBackBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  surveyPrimaryBtn: {
    position: 'relative',
    overflow: 'hidden',
    flex: 1,
    height: 44,
    borderRadius: 999,
    backgroundColor: '#22C55E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#991B1B',
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  surveyPrimaryBtnDisabled: {
    backgroundColor: 'rgba(148, 163, 184, 0.55)',
    shadowOpacity: 0,
    elevation: 0,
  },
  surveyBtnGloss: {
    position: 'absolute',
    top: 3,
    left: 14,
    right: 14,
    height: '42%',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  surveyPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    zIndex: 1,
  },
  meetBody: {
    maxHeight: 500,
  },
  errorBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
});
