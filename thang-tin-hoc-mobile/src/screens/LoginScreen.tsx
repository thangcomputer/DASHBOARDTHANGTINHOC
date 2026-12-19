import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { AppStackParamList } from '../navigation/types';
import { StatusBar } from 'expo-status-bar';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { DewGradientFill } from '../components/dewskill/DewGradientFill';
import { DewWaterOrb } from '../components/dewskill/DewWaterOrb';
import { DewSkillMascotAvatar } from '../components/dailyPractice/DewSkillMascotAvatar';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  ScanFace,
  Send,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react-native';
import { useAuth } from '../app/AuthContext';
import { MobileApiError, mobileApiRequest } from '../services/apiClient';
import { authService } from '../services/mockService';
import { getBiometricAvailability, type BiometricAvailability } from '../services/biometricAuth';
import { getBrandAssets, peekCachedBrandAssets, type MobileBrandAssets } from '../services/webSettingsApi';
import { Try30sMiniQuizModal } from '../components/Try30sMiniQuizModal';
import { triggerDewHaptic } from '../utils/dewHaptics';
import { brandScale, ink, semantic, surface } from '../theme/tokens';
import type { UserRole } from '../types';

const ADMIN_ZALO_PHONE = String(process.env.EXPO_PUBLIC_SUPPORT_PHONE || '0935758462').replace(/\D/g, '');
const SUPPORT_HOTLINE_LABEL = '093 5758 462';

const DEWSKILL_LOGO = require('../../assets/logo.webp');
const CENTER_LOGO = require('../../assets/logo-lms.png');

/** Bảng màu DewSkill Emerald & Mint Slate thống nhất với hệ design tokens Web/Mobile. */
const loginPalette = {
  heroBg: brandScale[600],
  heroDeep: brandScale[700],
  heroBorder: brandScale[800],
  canvas: surface.canvas,
  surface: surface.surface0,
  surfaceMuted: surface.surface1,
  trackBg: surface.surface2,
  border: '#E2E8F0',
  mintBorder: '#DCECE5',
  brand: brandScale[600],
  brandBright: brandScale[500],
  brandDark: brandScale[700],
  brandSoft: brandScale[50],
  brandSoftBorder: brandScale[200],
  brandText: brandScale[800],
  ink: ink.ink900,
  inkBody: ink.ink700,
  muted: ink.ink600,
  subtle: ink.ink400,
  errorBg: semantic.dangerSoft,
  errorBorder: '#FECACA',
  errorText: semantic.danger,
  white: '#FFFFFF',
  shadow: brandScale[900],
};

const EMAIL_RE = /^[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}$/;

/** Chuẩn hóa SĐT Việt Nam (0… hoặc +84…, đầu số 3/5/7/8/9) đồng bộ với web validator. */
function normalizePhone(value: string) {
  const raw = String(value || '').trim();
  if (!raw || !/^\+?[\d\s.\-()]+$/.test(raw) || raw.slice(1).includes('+')) return '';
  const compact = raw.replace(/[\s.\-()]/g, '');
  const canonical = compact.startsWith('+84') ? `0${compact.slice(3)}` : compact.startsWith('+') ? '' : compact;
  return /^0[35789]\d{8}$/.test(canonical) ? canonical : '';
}

function roleLabel(role: UserRole) {
  return role === 'teacher' ? 'Giảng viên' : 'Học viên';
}

const isNativeApp = Platform.OS === 'ios' || Platform.OS === 'android';

function openAdminZalo(message = '') {
  const base = `https://zalo.me/${ADMIN_ZALO_PHONE}`;
  void Linking.openURL(message ? `${base}?text=${encodeURIComponent(message)}` : base);
}

function OtpSixBoxInput({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (next: string) => void;
  onSubmit?: () => void;
}) {
  const refs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || '');

  const handleChange = (idx: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const nextArr = [...digits];
      nextArr[idx] = '';
      onChange(nextArr.join(''));
      return;
    }
    if (clean.length > 1) {
      // Paste chuỗi nhiều số -> tự điền đủ cả 6 ô
      const pasted = clean.slice(0, 6);
      onChange(pasted);
      const focusIdx = Math.min(5, pasted.length - 1);
      refs.current[focusIdx]?.focus();
      return;
    }
    const nextArr = [...digits];
    nextArr[idx] = clean;
    const joined = nextArr.join('').slice(0, 6);
    onChange(joined);
    if (idx < 5) {
      refs.current[idx + 1]?.focus();
    }
  };

  const handleKeyPress = (idx: number, key: string) => {
    if (key === 'Backspace' && !digits[idx] && idx > 0) {
      const nextArr = [...digits];
      nextArr[idx - 1] = '';
      onChange(nextArr.join(''));
      refs.current[idx - 1]?.focus();
    }
  };

  return (
    <View style={styles.otpSixRow}>
      {digits.map((digit, idx) => {
        const isFocused = activeIdx === idx;
        return (
          <View
            key={idx}
            style={[
              styles.otpSixCell,
              isFocused && styles.otpSixBoxFocused,
              isFocused && webFocusRingStyle,
            ]}
          >
            <TextInput
              ref={(el) => { refs.current[idx] = el; }}
              value={digit}
              onChangeText={(text) => handleChange(idx, text)}
              onKeyPress={({ nativeEvent }) => handleKeyPress(idx, nativeEvent.key)}
              onFocus={() => setActiveIdx(idx)}
              onBlur={() => setActiveIdx((cur) => (cur === idx ? null : cur))}
              onSubmitEditing={() => { if (value.length === 6) onSubmit?.(); }}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={6}
              selectTextOnFocus
              textContentType={idx === 0 ? 'oneTimeCode' : 'none'}
              returnKeyType={idx === 5 ? 'go' : 'next'}
              accessibilityLabel={`Ô mã xác nhận số ${idx + 1}`}
              style={styles.otpSixBox}
            />
          </View>
        );
      })}
    </View>
  );
}

/**
 * Màn hình Đăng nhập & Phân luồng vai trò - thiết kế hiện đại đồng bộ thương hiệu DewSkill / Thắng Tin Học.
 * Giữ nguyên toàn bộ luồng Đăng nhập (HV/GV), Đăng ký dùng thử Free Portal, Sinh trắc học và Quên mật khẩu.
 */
export function LoginScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { signIn, signInWithBiometrics, isSigningIn, authError } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<UserRole>('student');
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState<'ACCOUNT_NOT_FOUND' | 'ACCOUNT_ALREADY_EXISTS' | ''>('');
  const [lockSecondsLeft, setLockSecondsLeft] = useState(0);
  const [lockDurationSeconds, setLockDurationSeconds] = useState(900);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [maxAttempts, setMaxAttempts] = useState(5);
  const [focused, setFocused] = useState<'name' | 'age' | 'phone' | 'password' | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [biometricInfo, setBiometricInfo] = useState<BiometricAvailability | null>(null);
  const [saveBiometric, setSaveBiometric] = useState(true);
  const [registerOtpStep, setRegisterOtpStep] = useState(false);
  const [registerOtpCode, setRegisterOtpCode] = useState('');
  const [registerCooldown, setRegisterCooldown] = useState(0);
  const [registerResending, setRegisterResending] = useState(false);
  const [registerTargetContact, setRegisterTargetContact] = useState<{ type: 'phone' | 'email'; value: string } | null>(null);
  const [registerDeliveryMeta, setRegisterDeliveryMeta] = useState<{
    channel: 'email' | 'sms';
    channelConfigured: boolean;
    devOtp?: string;
  } | null>(null);

  const [brandAssets, setBrandAssets] = useState<MobileBrandAssets | null>(() => peekCachedBrandAssets());
  const [loginLogoFailed, setLoginLogoFailed] = useState(false);
  const [tryDemoOpen, setTryDemoOpen] = useState(false);
  const [demoEarnedXp, setDemoEarnedXp] = useState(0);
  const errorShakeX = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setLoginLogoFailed(false);
  }, [role, mode, brandAssets?.centerMobileLogoUrl, brandAssets?.dewskillMobileLogoUrl]);

  useEffect(() => {
    let alive = true;
    getBiometricAvailability().then((info) => { if (alive) setBiometricInfo(info); }).catch(() => { });
    getBrandAssets()
      .then((assets) => {
        if (alive) {
          setBrandAssets(assets);
          setLoginLogoFailed(false);
        }
      })
      .catch(() => { });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return undefined;
    // Giữ chữ tối rõ và nền slate trung tính khi trình duyệt tự điền (autofill).
    const style = document.createElement('style');
    style.textContent = 'input:-webkit-autofill,input:-webkit-autofill:hover,input:-webkit-autofill:focus,input:-webkit-autofill:active'
      + '{-webkit-text-fill-color:#0F172A;caret-color:#16A34A;-webkit-box-shadow:0 0 0 1000px #F8FAFC inset;'
      + 'transition:background-color 600000s 0s,color 600000s 0s;}';
    document.head.appendChild(style);
    return () => { style.remove(); };
  }, []);

  useEffect(() => {
    if (registerCooldown <= 0) return undefined;
    const timer = setTimeout(() => {
      setRegisterCooldown((sec) => Math.max(0, sec - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [registerCooldown]);

  useEffect(() => {
    if (lockSecondsLeft <= 0) return undefined;
    const timer = setInterval(() => {
      setLockSecondsLeft((sec) => (sec > 1 ? sec - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSecondsLeft]);

  const resetLoginLockHint = () => {
    setLockSecondsLeft(0);
    setRemainingAttempts(null);
  };

  const applyLoginFailureMeta = (reason: unknown) => {
    if (!(reason instanceof MobileApiError)) {
      resetLoginLockHint();
      return;
    }
    if (typeof reason.lockDurationSeconds === 'number' && reason.lockDurationSeconds > 0) {
      setLockDurationSeconds(Math.ceil(reason.lockDurationSeconds));
    }
    if (typeof reason.maxAttempts === 'number' && reason.maxAttempts > 0) {
      setMaxAttempts(reason.maxAttempts);
    }
    if ((reason.status === 403 || reason.status === 429) && typeof reason.retryAfterSeconds === 'number' && reason.retryAfterSeconds > 0) {
      setLockSecondsLeft(Math.ceil(reason.retryAfterSeconds));
      setRemainingAttempts(0);
      return;
    }
    if (typeof reason.remainingAttempts === 'number' && reason.remainingAttempts >= 0) {
      setRemainingAttempts(reason.remainingAttempts);
      setLockSecondsLeft(0);
      return;
    }
    resetLoginLockHint();
  };

  const chooseRole = (nextRole: UserRole) => {
    triggerDewHaptic('selection');
    setRole(nextRole);
    setError('');
    setErrorCode('');
    resetLoginLockHint();
  };

  const switchMode = (nextMode: 'login' | 'register') => {
    triggerDewHaptic('selection');
    setMode(nextMode);
    setError('');
    setErrorCode('');
    resetLoginLockHint();
    setRegisterOtpStep(false);
    setRegisterOtpCode('');
    setRegisterCooldown(0);
    setRegisterTargetContact(null);
    setRegisterDeliveryMeta(null);
    if (nextMode === 'register') setRole('student');
  };

  const verifyRegisterOtp = async () => {
    const cleanOtp = registerOtpCode.replace(/\D/g, '');
    if (!registerTargetContact || cleanOtp.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số mã xác thực');
      return;
    }
    setIsRegistering(true);
    setError('');
    try {
      await mobileApiRequest(
        '/auth/free-portal/verify-otp',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: registerTargetContact.value,
            ...(registerTargetContact.type === 'phone'
              ? { phone: registerTargetContact.value }
              : { email: registerTargetContact.value }),
            otp: cleanOtp,
          }),
        },
        false,
      );
      await signIn('student', registerTargetContact.value, password);
      triggerDewHaptic('correct');
    } catch (reason) {
      triggerDewHaptic('wrong');
      setError(reason instanceof Error ? reason.message : 'Mã xác thực không chính xác hoặc đã hết hạn.');
    } finally {
      setIsRegistering(false);
    }
  };

  const resendRegisterOtp = async () => {
    if (!registerTargetContact || registerCooldown > 0 || registerResending) return;
    setRegisterResending(true);
    setError('');
    try {
      const res = await mobileApiRequest<{
        channel?: 'email' | 'sms';
        channelConfigured?: boolean;
        resendAfterSec?: number;
        devOtp?: string;
      }>(
        '/auth/free-portal/resend-otp',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: registerTargetContact.value,
            ...(registerTargetContact.type === 'phone'
              ? { phone: registerTargetContact.value }
              : { email: registerTargetContact.value }),
          }),
        },
        false,
      );
      setRegisterCooldown(Number(res.resendAfterSec || 45));
      setRegisterDeliveryMeta({
        channel: res.channel || (registerTargetContact.type === 'email' ? 'email' : 'sms'),
        channelConfigured: res.channelConfigured !== false,
        devOtp: res.devOtp,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Chưa thể gửi lại mã xác thực.');
    } finally {
      setRegisterResending(false);
    }
  };

  const submit = async () => {
    setError('');
    setErrorCode('');
    if (mode === 'register' && registerOtpStep) {
      await verifyRegisterOtp();
      return;
    }

    const rawContact = phone.trim();
    const normalizedPhone = normalizePhone(rawContact);
    const normalizedEmail = EMAIL_RE.test(rawContact.toLowerCase()) ? rawContact.toLowerCase() : '';
    const contact = normalizedPhone
      ? { type: 'phone' as const, value: normalizedPhone }
      : normalizedEmail
        ? { type: 'email' as const, value: normalizedEmail }
        : null;

    if (mode === 'register') {
      const trimmedName = fullName.trim();
      const parsedAge = Number.parseInt(age.trim(), 10);
      if (trimmedName.length < 2) {
        setError('Hãy nhập họ và tên (ít nhất 2 ký tự)');
        return;
      }
      if (!Number.isFinite(parsedAge) || parsedAge < 10 || parsedAge > 80) {
        setError('Tuổi hợp lệ từ 10 đến 80');
        return;
      }
      if (!contact) {
        setError('Vui lòng nhập số điện thoại hoặc Gmail hợp lệ');
        return;
      }
      if (password.length < 6) {
        setError('Mật khẩu cần ít nhất 6 ký tự');
        return;
      }
      setIsRegistering(true);
      try {
        const res = await mobileApiRequest<{
          channel?: 'email' | 'sms';
          channelConfigured?: boolean;
          resendAfterSec?: number;
          devOtp?: string;
        }>(
          '/auth/free-portal/send-otp',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: trimmedName,
              age: parsedAge,
              identifier: contact.value,
              ...(contact.type === 'phone' ? { phone: contact.value } : { email: contact.value }),
              password,
            }),
          },
          false,
        );
        setRegisterTargetContact(contact);
        setRegisterDeliveryMeta({
          channel: res.channel || (contact.type === 'email' ? 'email' : 'sms'),
          channelConfigured: res.channelConfigured !== false,
          devOtp: res.devOtp,
        });
        setRegisterCooldown(Number(res.resendAfterSec || 45));
        setRegisterOtpCode('');
        setRegisterOtpStep(true);
      } catch (reason) {
        if (reason instanceof MobileApiError && (reason.code === 'ACCOUNT_ALREADY_EXISTS' || reason.status === 409)) {
          setErrorCode('ACCOUNT_ALREADY_EXISTS');
        }
        setError(reason instanceof Error ? reason.message : 'Không thể gửi mã xác thực đăng ký.');
      } finally {
        setIsRegistering(false);
      }
      return;
    }

    if (!contact) {
      setError('Vui lòng nhập số điện thoại hoặc Gmail hợp lệ');
      return;
    }
    try {
      await signIn(role, contact.value, password, {
        saveBiometric: Boolean(biometricInfo?.enrolled && saveBiometric),
      });
      triggerDewHaptic('correct');
      resetLoginLockHint();
    } catch (reason) {
      triggerDewHaptic('wrong');
      if (reason instanceof MobileApiError && reason.code === 'DEVICE_CONFLICT') {
        Alert.alert(
          'Phát hiện đăng nhập khác',
          'Tài khoản đang hoạt động trên thiết bị khác. Tiếp tục sẽ đăng xuất phiên đó. Thiết bị đã đăng ký vẫn được giữ.',
          [
            { text: 'Hủy bỏ', style: 'cancel' },
            {
              text: 'Đăng xuất máy kia và vào',
              style: 'destructive',
              onPress: () => {
                void signIn(role, contact.value, password, {
                  saveBiometric: Boolean(biometricInfo?.enrolled && saveBiometric),
                  force: true,
                }).catch((retryErr) => {
                  applyLoginFailureMeta(retryErr);
                  setError(retryErr instanceof Error ? retryErr.message : 'Không thể đăng nhập.');
                });
              },
            },
          ],
        );
        return;
      }
      if (reason instanceof MobileApiError && (reason.code === 'ACCOUNT_NOT_FOUND' || reason.status === 404)) {
        setErrorCode('ACCOUNT_NOT_FOUND');
      }
      applyLoginFailureMeta(reason);
      setError(reason instanceof Error ? reason.message : 'Không thể đăng nhập.');
    }
  };

  const submitBiometric = async () => {
    setError('');
    try {
      await signInWithBiometrics();
      triggerDewHaptic('correct');
      resetLoginLockHint();
    } catch (reason) {
      triggerDewHaptic('wrong');
      applyLoginFailureMeta(reason);
      setError(reason instanceof Error ? reason.message : 'Không thể đăng nhập bằng sinh trắc học.');
    }
  };

  const busy = isSigningIn || isRegistering;
  const message = error || authError;

  useEffect(() => {
    if (!message) return undefined;
    errorShakeX.setValue(0);
    const anim = Animated.sequence([
      Animated.timing(errorShakeX, { toValue: -7, duration: 55, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(errorShakeX, { toValue: 7, duration: 55, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(errorShakeX, { toValue: -4, duration: 50, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(errorShakeX, { toValue: 0, duration: 50, useNativeDriver: Platform.OS !== 'web' }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [errorShakeX, message]);
  const heroSubtitle = mode === 'register'
    ? 'Đăng ký 30 giây để học thử Tin học & MOS miễn phí.'
    : role === 'teacher'
      ? 'Quản lý lịch dạy, điểm danh và lớp học của bạn.'
      : 'Tiếp tục lộ trình Tin học & MOS của bạn.';

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <DewGradientFill colors={['#DCF4FF', '#EBFDF5', '#F4FFF9']} direction="vertical" borderRadius={0} />

      {/* ── Giọt sương 3D trong suốt trang trí nền (pointerEvents: none) ── */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <DewWaterOrb size={62} opacity={0.78} style={{ position: 'absolute', top: '24%', left: -20 }} />
        <DewWaterOrb size={18} opacity={0.7} style={{ position: 'absolute', top: '20%', left: 32 }} />
        <DewWaterOrb size={68} opacity={0.75} style={{ position: 'absolute', top: '28%', right: -22 }} />
        <DewWaterOrb size={86} opacity={0.65} style={{ position: 'absolute', bottom: '12%', left: -30 }} />
        <DewWaterOrb size={54} opacity={0.65} style={{ position: 'absolute', bottom: '18%', right: -16 }} />
      </View>

      <SafeAreaView style={styles.topSafeArea} edges={['top']} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.pageContainer}>
            {/* ── 1. TOP BAR: Logo động theo thương hiệu (DewSkill / Trung tâm) | VI EN ── */}
            <View style={styles.topBar}>
              {(() => {
                const isCenterRole = mode === 'login' && role === 'teacher';
                const remoteLogo = isCenterRole
                  ? (brandAssets?.centerMobileLogoUrl || '')
                  : (brandAssets?.dewskillMobileLogoUrl || '');
                const fallbackLogo = isCenterRole ? CENTER_LOGO : DEWSKILL_LOGO;
                return (
                  <View style={styles.topBarBrand}>
                    <Image
                      source={remoteLogo && !loginLogoFailed ? { uri: remoteLogo } : fallbackLogo}
                      style={isCenterRole ? styles.topBarLogoCenter : styles.topBarLogo}
                      resizeMode="contain"
                      accessibilityLabel={isCenterRole ? 'Logo Thắng Tin Học' : 'Logo GiaSuTinHoc24h'}
                      onError={() => setLoginLogoFailed(true)}
                    />
                    {!isCenterRole ? <Text style={styles.topBarSub}>Thắng Tin Học</Text> : null}
                  </View>
                );
              })()}
              <LanguageSwitcher variant="pill" theme="light" />
            </View>

            {/* ── 2. CỤM CHÀO ĐĂNG NHẬP: Quả cầu giọt nước 3D bọc Mascot căn giữa ── */}
            <View style={styles.welcomeCenter}>
              <View
                style={[
                  styles.mascotOrb,
                  Platform.OS === 'web' && ({
                    backgroundImage: 'radial-gradient(circle at 32% 22%, rgba(255, 255, 255, 0.96) 0%, rgba(236, 253, 245, 0.55) 55%, rgba(187, 247, 208, 0.35) 100%)',
                    boxShadow: '0 14px 32px rgba(34, 197, 94, 0.18), inset 0 4px 12px rgba(255, 255, 255, 0.95), inset 0 -6px 14px rgba(34, 197, 94, 0.16)',
                  } as never),
                ]}
              >
                <View pointerEvents="none" style={styles.mascotOrbGleam} />
                <DewSkillMascotAvatar size={82} mascotId="default" />
              </View>
              <Text style={styles.welcomeTitle}>
                {mode === 'register' ? 'Học thử miễn phí' : 'Đăng nhập'}
              </Text>
              <Text style={styles.welcomeSubtitle}>{heroSubtitle}</Text>
            </View>

            {/* ── 3. THẺ FORM ĐĂNG NHẬP KÍNH MỜ ── */}
            <View style={styles.mainStack}>
              <View
                style={[
                  styles.formCard,
                  Platform.OS === 'web' && ({
                    backdropFilter: 'blur(22px) saturate(160%)',
                    WebkitBackdropFilter: 'blur(22px) saturate(160%)',
                    boxShadow: '0 16px 40px rgba(6, 95, 70, 0.10), inset 0 2px 0 rgba(255, 255, 255, 0.98)',
                  } as never),
                ]}
              >
                {mode === 'login' ? (
                  <View
                    style={styles.roleTrack}
                    accessibilityRole="tablist"
                    accessibilityLabel="Chọn vai trò đăng nhập"
                  >
                    {(['student', 'teacher'] as const).map((value) => {
                      const active = role === value;
                      const Icon = value === 'teacher' ? UserRound : GraduationCap;
                      return (
                        <Pressable
                          key={value}
                          onPress={() => chooseRole(value)}
                          style={({ pressed }) => [
                            styles.roleTab,
                            active && styles.roleTabActive,
                            active && Platform.OS === 'web' && ({
                              backgroundImage: 'linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(209, 250, 229, 0.78) 100%)',
                              boxShadow: '0 4px 12px rgba(34, 197, 94, 0.16), inset 0 1.5px 2px rgba(255, 255, 255, 1)',
                            } as never),
                            pressed && !active && styles.roleTabPressed,
                          ]}
                          accessibilityRole="tab"
                          accessibilityState={{ selected: active }}
                        >
                          <Icon size={16} color={active ? loginPalette.brand : loginPalette.muted} />
                          <Text style={[styles.roleTabText, active && styles.roleTabTextActive]}>
                            {roleLabel(value)}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : !registerOtpStep ? (
                  <View style={styles.registerPill}>
                    <Sparkles size={14} color={loginPalette.brandText} />
                    <Text style={styles.registerPillText}>Tài khoản Trải nghiệm Miễn phí · Tự kích hoạt</Text>
                  </View>
                ) : null}

                {message ? (
                  <Animated.View style={[styles.errorStack, { transform: [{ translateX: errorShakeX }] }]} accessibilityRole="alert">
                    <View style={styles.errorBox}>
                      <AlertCircle size={18} color={loginPalette.errorText} />
                      <Text style={styles.errorText}>{message}</Text>
                    </View>
                    {mode === 'login' && lockSecondsLeft > 0 ? (
                      <View style={styles.lockWarnBanner}>
                        <Clock size={14} color="#92400E" />
                        <Text style={styles.lockWarnText}>
                          {`Tạm khóa ${lockDurationSeconds} giây - thử lại sau ${lockSecondsLeft}s.`}
                        </Text>
                      </View>
                    ) : mode === 'login' && remainingAttempts !== null && remainingAttempts > 0 ? (
                      <View style={styles.lockWarnBanner}>
                        <Text style={styles.lockWarnText}>
                          {`Còn ${remainingAttempts}/${maxAttempts} lần thử (khóa ${lockDurationSeconds} giây).`}
                        </Text>
                      </View>
                    ) : null}
                    {errorCode === 'ACCOUNT_NOT_FOUND' && mode === 'login' && role === 'student' ? (
                      <Pressable
                        onPress={() => switchMode('register')}
                        style={({ pressed }) => [styles.errorActionBtn, pressed && { opacity: 0.85 }]}
                        accessibilityRole="button"
                      >
                        <UserPlus size={15} color={loginPalette.white} />
                        <Text style={styles.errorActionText}>Đăng ký tài khoản ngay</Text>
                        <ArrowRight size={14} color={loginPalette.white} />
                      </Pressable>
                    ) : null}
                    {errorCode === 'ACCOUNT_ALREADY_EXISTS' && mode === 'register' ? (
                      <Pressable
                        onPress={() => switchMode('login')}
                        style={({ pressed }) => [styles.errorActionBtn, pressed && { opacity: 0.85 }]}
                        accessibilityRole="button"
                      >
                        <LogIn size={15} color={loginPalette.white} />
                        <Text style={styles.errorActionText}>Chuyển sang Đăng nhập</Text>
                        <ArrowRight size={14} color={loginPalette.white} />
                      </Pressable>
                    ) : null}
                  </Animated.View>
                ) : null}

                {mode === 'register' && registerOtpStep ? (
                  <View style={styles.otpStepWrap}>
                    {/* ── Phần đầu căn giữa: Giọt nước kính mờ + ShieldCheck ── */}
                    <View
                      style={[
                        styles.otpShieldOrb,
                        Platform.OS === 'web' && ({
                          backgroundImage: 'radial-gradient(circle at 32% 22%, rgba(255, 255, 255, 0.96) 0%, rgba(236, 253, 245, 0.55) 55%, rgba(187, 247, 208, 0.35) 100%)',
                          boxShadow: '0 10px 24px rgba(34, 197, 94, 0.18), inset 0 3px 8px rgba(255, 255, 255, 0.95), inset 0 -4px 10px rgba(34, 197, 94, 0.16)',
                        } as never),
                      ]}
                    >
                      <View pointerEvents="none" style={styles.otpShieldGleam} />
                      <ShieldCheck size={28} color="#16A34A" />
                    </View>

                    <Text style={styles.otpHeading}>Nhập mã xác nhận</Text>
                    <Text style={styles.otpSub}>Mã 6 số đã được gửi đến</Text>
                    {registerTargetContact?.value ? (
                      <View style={styles.otpTargetPill}>
                        <Text numberOfLines={1} style={styles.otpTargetPillText}>
                          {registerTargetContact.value}
                        </Text>
                      </View>
                    ) : null}

                    {/* Chỉ hiện Dev test OTP khi có dữ liệu giả lập ở môi trường Dev */}
                    {registerDeliveryMeta?.devOtp ? (
                      <Pressable
                        onPress={() => { setRegisterOtpCode(registerDeliveryMeta.devOtp || ''); setError(''); }}
                        style={styles.devOtpBanner}
                        accessibilityRole="button"
                      >
                        <Text style={styles.devOtpText}>
                          {`Mã thử nghiệm (Dev): ${registerDeliveryMeta.devOtp}  ·  Nhấn để điền`}
                        </Text>
                      </Pressable>
                    ) : null}

                    {/* ── 6 ô nhập mã OTP riêng biệt ── */}
                    <OtpSixBoxInput
                      value={registerOtpCode}
                      onChange={(next) => { setRegisterOtpCode(next); setError(''); }}
                      onSubmit={() => { void verifyRegisterOtp(); }}
                    />

                    {/* ── Nút xác nhận 3D giọt nước ── */}
                    <Pressable
                      onPress={() => { void verifyRegisterOtp(); }}
                      disabled={busy || registerOtpCode.length !== 6}
                      style={({ pressed }) => [
                        styles.submitBtn,
                        styles.otpPrimaryBtn,
                        !(busy || registerOtpCode.length !== 6) && Platform.OS === 'web' && ({
                          backgroundImage: 'linear-gradient(180deg, #4ADE80 0%, #22C55E 46%, #15803D 100%)',
                          boxShadow: '0 8px 20px rgba(22, 163, 74, 0.34), inset 0 2px 3px rgba(255, 255, 255, 0.55), inset 0 -3px 6px rgba(21, 128, 61, 0.38)',
                        } as never),
                        (busy || registerOtpCode.length !== 6) && styles.modalPrimaryDisabled,
                        pressed && !(busy || registerOtpCode.length !== 6) && styles.submitBtnPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Xác nhận và bắt đầu học"
                    >
                      {!(busy || registerOtpCode.length !== 6) && Platform.OS !== 'web' ? (
                        <DewGradientFill colors={['#4ADE80', '#22C55E', '#16A34A']} direction="vertical" borderRadius={999} />
                      ) : null}
                      {!(busy || registerOtpCode.length !== 6) ? <View pointerEvents="none" style={styles.submitBtnGloss} /> : null}
                      {busy ? <ActivityIndicator color={loginPalette.white} /> : (
                        <>
                          <Text style={styles.submitText}>Xác nhận &amp; Bắt đầu học</Text>
                          <ArrowRight size={16} color="#FFFFFF" />
                        </>
                      )}
                    </Pressable>

                    {/* ── Dòng gửi lại mã ── */}
                    <View style={styles.otpResendRow}>
                      <Text style={styles.otpResendMuted}>Chưa nhận được mã?</Text>
                      {registerCooldown > 0 ? (
                        <Text style={styles.otpResendCountdown}>{`Gửi lại sau ${registerCooldown}s`}</Text>
                      ) : (
                        <Pressable
                          onPress={() => { void resendRegisterOtp(); }}
                          disabled={registerResending}
                          hitSlop={8}
                          accessibilityRole="button"
                        >
                          <Text style={styles.otpResendLink}>Gửi lại mã ngay</Text>
                        </Pressable>
                      )}
                    </View>

                    {/* ── Dòng quay lại đổi email / SĐT ── */}
                    <View style={styles.otpBackWrap}>
                      <Pressable
                        onPress={() => { setRegisterOtpStep(false); setRegisterOtpCode(''); setError(''); }}
                        style={({ pressed }) => [styles.otpBackBtn, pressed && { opacity: 0.7 }]}
                        accessibilityRole="button"
                      >
                        <ArrowLeft size={14} color="#64748B" />
                        <Text style={styles.otpBackText}>Đổi email hoặc số điện thoại</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <>
                    {mode === 'register' ? (
                      <View style={styles.rowFields}>
                        <View style={[styles.fieldGroup, styles.nameCol]}>
                          <Text style={styles.label}>Họ và tên</Text>
                          <View
                            style={[
                              styles.inputWrap,
                              focused === 'name' && styles.inputWrapFocused,
                              focused === 'name' && webFocusRingStyle,
                            ]}
                          >
                            <UserRound size={17} color={focused === 'name' ? loginPalette.brand : loginPalette.subtle} />
                            <TextInput
                              value={fullName}
                              onChangeText={setFullName}
                              placeholder="VD: Nguyễn Minh Anh"
                              placeholderTextColor={loginPalette.subtle}
                              autoComplete="name"
                              textContentType="name"
                              onFocus={() => setFocused('name')}
                              onBlur={() => setFocused(null)}
                              style={styles.input}
                              accessibilityLabel="Họ và tên"
                            />
                          </View>
                        </View>
                        <View style={[styles.fieldGroup, styles.ageCol]}>
                          <Text style={styles.label}>Tuổi</Text>
                          <View
                            style={[
                              styles.inputWrap,
                              focused === 'age' && styles.inputWrapFocused,
                              focused === 'age' && webFocusRingStyle,
                            ]}
                          >
                            <TextInput
                              value={age}
                              onChangeText={(value) => setAge(value.replace(/\D/g, '').slice(0, 2))}
                              placeholder="20"
                              placeholderTextColor={loginPalette.subtle}
                              keyboardType="number-pad"
                              maxLength={2}
                              onFocus={() => setFocused('age')}
                              onBlur={() => setFocused(null)}
                              style={styles.input}
                              accessibilityLabel="Tuổi"
                            />
                          </View>
                        </View>
                      </View>
                    ) : null}

                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Số điện thoại hoặc Gmail</Text>
                      <View
                        style={[
                          styles.inputWrap,
                          focused === 'phone' && styles.inputWrapFocused,
                          focused === 'phone' && webFocusRingStyle,
                        ]}
                      >
                        <UserRound size={17} color={focused === 'phone' ? loginPalette.brand : loginPalette.subtle} />
                        <TextInput
                          value={phone}
                          onChangeText={(value) => { setPhone(value); setErrorCode(''); resetLoginLockHint(); }}
                          placeholder="0912345678 hoặc ten@gmail.com"
                          placeholderTextColor={loginPalette.subtle}
                          keyboardType="email-address"
                          autoCapitalize="none"
                          autoCorrect={false}
                          autoComplete="username"
                          textContentType="username"
                          onFocus={() => setFocused('phone')}
                          onBlur={() => setFocused(null)}
                          style={styles.input}
                          accessibilityLabel="Số điện thoại hoặc Gmail"
                        />
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <View style={styles.labelRow}>
                        <Text style={styles.label}>
                          {mode === 'register' ? 'Mật khẩu (tối thiểu 6 ký tự)' : 'Mật khẩu'}
                        </Text>
                        {mode === 'login' ? (
                          <Pressable onPress={() => setForgotOpen(true)} hitSlop={8} accessibilityRole="button">
                            <Text style={styles.forgotInlineLink}>Quên mật khẩu?</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <View
                        style={[
                          styles.inputWrap,
                          focused === 'password' && styles.inputWrapFocused,
                          focused === 'password' && webFocusRingStyle,
                        ]}
                      >
                        <Lock size={17} color={focused === 'password' ? loginPalette.brand : loginPalette.subtle} />
                        <TextInput
                          value={password}
                          onChangeText={setPassword}
                          placeholder="Nhập mật khẩu"
                          placeholderTextColor={loginPalette.subtle}
                          secureTextEntry={!showPassword}
                          autoComplete="password"
                          textContentType="password"
                          onFocus={() => setFocused('password')}
                          onBlur={() => setFocused(null)}
                          onSubmitEditing={() => { void submit(); }}
                          returnKeyType="go"
                          style={styles.input}
                          accessibilityLabel="Mật khẩu"
                        />
                        <Pressable
                          onPress={() => setShowPassword((shown) => !shown)}
                          hitSlop={10}
                          style={({ pressed }) => [styles.eyeBtn, pressed && styles.eyeBtnPressed]}
                          accessibilityRole="button"
                          accessibilityLabel={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                        >
                          {showPassword ? <EyeOff size={18} color="#94A3B8" /> : <Eye size={18} color="#94A3B8" />}
                        </Pressable>
                      </View>
                    </View>

                    {mode === 'login' && biometricInfo?.enrolled ? (
                      <Pressable
                        onPress={() => setSaveBiometric((prev) => !prev)}
                        style={styles.biometricRememberRow}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: saveBiometric }}
                      >
                        <View style={[styles.biometricCheckbox, saveBiometric && styles.biometricCheckboxChecked]}>
                          {saveBiometric ? <CheckCircle2 size={12} color={loginPalette.white} /> : null}
                        </View>
                        <Text style={styles.biometricRememberText}>Lưu đăng nhập bằng {biometricInfo.label}</Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      onPress={() => { void submit(); }}
                      disabled={busy || (mode === 'login' && lockSecondsLeft > 0)}
                      style={({ pressed }) => [
                        styles.submitBtn,
                        Platform.OS === 'web' && ({
                          backgroundImage: 'linear-gradient(180deg, #4ADE80 0%, #22C55E 46%, #15803D 100%)',
                          boxShadow: '0 8px 20px rgba(22, 163, 74, 0.34), inset 0 2px 3px rgba(255, 255, 255, 0.55), inset 0 -3px 6px rgba(21, 128, 61, 0.38)',
                        } as never),
                        (pressed || busy || (mode === 'login' && lockSecondsLeft > 0)) && styles.submitBtnPressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={mode === 'register' ? 'Tạo tài khoản' : 'Đăng nhập'}
                    >
                      {Platform.OS !== 'web' ? (
                        <DewGradientFill colors={['#4ADE80', '#22C55E', '#16A34A']} direction="vertical" borderRadius={999} />
                      ) : null}
                      <View pointerEvents="none" style={styles.submitBtnGloss} />
                      {busy ? <ActivityIndicator color={loginPalette.white} /> : mode === 'register' ? (
                        <Text style={styles.submitText}>Tạo tài khoản</Text>
                      ) : lockSecondsLeft > 0 ? (
                        <Text style={styles.submitText}>{`Thử lại sau ${lockSecondsLeft}s`}</Text>
                      ) : (
                        <Text style={styles.submitText}>Đăng nhập</Text>
                      )}
                    </Pressable>

                    {mode === 'login' && biometricInfo?.hasSavedCredential && biometricInfo.enrolled ? (
                      <Pressable
                        onPress={() => { void submitBiometric(); }}
                        disabled={busy}
                        style={({ pressed }) => [styles.biometricButton, (pressed || busy) && styles.submitBtnPressed]}
                        accessibilityRole="button"
                        accessibilityLabel={`Đăng nhập nhanh bằng ${biometricInfo.label}`}
                      >
                        <ScanFace size={18} color={loginPalette.brand} />
                        <View style={styles.flex}>
                          <Text style={styles.biometricButtonText}>Đăng nhập bằng {biometricInfo.label}</Text>
                          <Text style={styles.biometricButtonSub} numberOfLines={1}>
                            {biometricInfo.savedDisplayName || biometricInfo.savedContact}
                          </Text>
                        </View>
                        <ShieldCheck size={16} color={loginPalette.brand} />
                      </Pressable>
                    ) : null}
                  </>
                )}
              </View>

              {/* ── 4. THANH HỌC THỬ GỌN 1 DÒNG + DEMO 3 CÂU 30S ── */}
              {mode === 'register' && demoEarnedXp > 0 ? (
                <View style={styles.demoRewardPill}>
                  <Sparkles size={14} color="#15803D" />
                  <Text style={styles.demoRewardText}>
                    {`+${demoEarnedXp} XP khởi động đang chờ lưu vào tài khoản mới`}
                  </Text>
                </View>
              ) : null}

              {role !== 'teacher' && !registerOtpStep ? (
                <Pressable
                  onPress={() => setTryDemoOpen(true)}
                  style={({ pressed }) => [styles.tryDemoStrip, pressed && styles.trialStripPressed]}
                  accessibilityRole="button"
                >
                  <Sparkles size={14} color="#D97706" />
                  <Text style={styles.tryDemoLabel}>Thử ngay 3 câu cực dễ (30s)</Text>
                  <Text style={styles.tryDemoXpBadge}>+15 XP</Text>
                </Pressable>
              ) : null}

              {mode === 'register' ? (
                <Pressable
                  onPress={() => switchMode('login')}
                  style={({ pressed }) => [styles.trialStrip, pressed && styles.trialStripPressed]}
                  accessibilityRole="button"
                >
                  <Text style={styles.trialStripText}>Đã có tài khoản?</Text>
                  <Text style={styles.trialStripLink}>Đăng nhập ngay</Text>
                  <ArrowRight size={14} color="#15803D" />
                </Pressable>
              ) : role === 'teacher' ? (
                <Pressable
                  onPress={() => {
                    if (isNativeApp) {
                      Alert.alert(
                        'Cấp tài khoản Giảng viên',
                        'Tài khoản giảng viên được quản trị viên trung tâm cấp trực tiếp. Vui lòng liên hệ support@giasutinhoc24h.com để được hỗ trợ.',
                        [
                          { text: 'Đóng', style: 'cancel' },
                          { text: 'Gửi Email', onPress: () => { void Linking.openURL('mailto:support@giasutinhoc24h.com').catch(() => {}); } },
                        ],
                      );
                      return;
                    }
                    openAdminZalo('[THẮNG TIN HỌC] Yêu cầu cấp tài khoản Giảng viên mới');
                  }}
                  style={({ pressed }) => [styles.trialStrip, pressed && styles.trialStripPressed]}
                  accessibilityRole="button"
                >
                  <Text style={styles.trialStripText}>Giảng viên mới?</Text>
                  <Text style={styles.trialStripLink}>Liên hệ cấp tài khoản</Text>
                  <ArrowRight size={14} color="#15803D" />
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => switchMode('register')}
                  style={({ pressed }) => [styles.trialStrip, pressed && styles.trialStripPressed]}
                  accessibilityRole="button"
                >
                  <Text style={styles.trialStripText}>Chưa có tài khoản?</Text>
                  <Text style={styles.trialStripLink}>Học thử miễn phí</Text>
                  <ArrowRight size={14} color="#15803D" />
                </Pressable>
              )}
            </View>

            {/* ── CHÂN TRANG GỌN ── */}
            <View style={styles.footer}>
              <Pressable
                onPress={() => {
                  if (isNativeApp) {
                    void Linking.openURL('mailto:support@giasutinhoc24h.com').catch(() => {});
                    return;
                  }
                  openAdminZalo();
                }}
                style={({ pressed }) => [styles.supportPill, pressed && styles.supportPillPressed]}
                accessibilityRole="link"
                accessibilityLabel={isNativeApp ? 'Gửi email hỗ trợ support@giasutinhoc24h.com' : `Chat Zalo Admin ${SUPPORT_HOTLINE_LABEL}`}
              >
                <MessageCircle size={14} color="#64748B" />
                <Text style={styles.footerText}>
                  Cần hỗ trợ?{' '}
                  <Text style={styles.footerLink}>{isNativeApp ? 'support@giasutinhoc24h.com' : 'Chat Zalo'}</Text>
                </Text>
              </Pressable>

              <View style={styles.legalRow}>
                <Pressable
                  onPress={() => navigation.navigate('LegalDocument', { tab: 'privacy' })}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Xem Chính sách bảo mật"
                >
                  <Text style={styles.legalLink}>Chính sách bảo mật</Text>
                </Pressable>
                <Text style={styles.legalDot}>·</Text>
                <Pressable
                  onPress={() => navigation.navigate('LegalDocument', { tab: 'terms' })}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Xem Điều khoản sử dụng"
                >
                  <Text style={styles.legalLink}>Điều khoản sử dụng</Text>
                </Pressable>
              </View>
            </View>
          </View>

          <SafeAreaView edges={['bottom']} style={styles.bottomSafeArea} />
        </ScrollView>
      </KeyboardAvoidingView>
      <ForgotPasswordModal
        visible={forgotOpen}
        initialRole={role}
        onClose={() => setForgotOpen(false)}
        onSwitchToRegister={(prefillContact) => {
          setForgotOpen(false);
          switchMode('register');
          if (prefillContact) setPhone(prefillContact);
        }}
      />
      <Try30sMiniQuizModal
        visible={tryDemoOpen}
        onClose={() => setTryDemoOpen(false)}
        onCompleteToRegister={(summary) => {
          setDemoEarnedXp(Number(summary?.earnedXp) || 15);
          setTryDemoOpen(false);
          switchMode('register');
        }}
      />
    </View>
  );
}

function ForgotPasswordModal({
  visible,
  initialRole,
  onClose,
  onSwitchToRegister,
}: {
  visible: boolean;
  initialRole: UserRole;
  onClose: () => void;
  onSwitchToRegister: (prefillContact: string) => void;
}) {
  const { verifyForgotPasswordOtp } = useAuth();
  const [step, setStep] = useState<'contact' | 'otp'>('contact');
  const [role, setRole] = useState<UserRole>(initialRole);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState('');
  const [notFoundAccount, setNotFoundAccount] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [deliveryMeta, setDeliveryMeta] = useState<{
    channel: 'email' | 'sms';
    channelConfigured: boolean;
    fallbackToLinkedEmail?: boolean;
    maskedDeliveryTarget?: string;
  } | null>(null);

  useEffect(() => {
    if (!visible) return;
    setStep('contact');
    setRole(initialRole);
    setPhone('');
    setOtp('');
    setError('');
    setNotFoundAccount(false);
    setResendCooldown(0);
    setDeliveryMeta(null);
  }, [initialRole, visible]);

  useEffect(() => {
    if (!visible || resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => {
      setResendCooldown((sec) => Math.max(0, sec - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [visible, resendCooldown]);

  const rawContact = phone.trim();
  const normalizedPhone = normalizePhone(rawContact);
  const normalizedEmail = EMAIL_RE.test(rawContact.toLowerCase()) ? rawContact.toLowerCase() : '';
  const contact = normalizedPhone
    ? { type: 'phone' as const, value: normalizedPhone }
    : normalizedEmail
      ? { type: 'email' as const, value: normalizedEmail }
      : null;

  const requestOtp = async (isResend = false) => {
    if (!contact) {
      setError('Số điện thoại hoặc Gmail không hợp lệ');
      return;
    }
    if (isResend) setResending(true);
    else setLoading(true);
    setError('');
    setNotFoundAccount(false);
    try {
      const res = await authService.requestForgotPasswordOtp(role, contact.value);
      setDeliveryMeta({
        channel: res.channel || (contact.type === 'email' ? 'email' : 'sms'),
        channelConfigured: res.channelConfigured !== false,
        fallbackToLinkedEmail: Boolean(res.fallbackToLinkedEmail),
        maskedDeliveryTarget: String(res.maskedDeliveryTarget || ''),
      });
      setResendCooldown(Number(res.resendAfterSec || 45));
      setStep('otp');
    } catch (reason) {
      if (reason instanceof MobileApiError && (reason.code === 'ACCOUNT_NOT_FOUND' || reason.status === 404)) {
        setNotFoundAccount(true);
      }
      setError(reason instanceof Error ? reason.message : 'Không gửi được mã xác nhận. Thử lại sau.');
    } finally {
      setLoading(false);
      setResending(false);
    }
  };

  const verifyOtpAndEnter = async () => {
    const cleanOtp = otp.replace(/\D/g, '');
    if (!contact || cleanOtp.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số mã xác nhận.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await verifyForgotPasswordOtp(role, contact.value, cleanOtp);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Mã xác nhận không đúng hoặc đã hết hạn.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={[
          styles.modalBackdrop,
          Platform.OS === 'web' && ({
            backdropFilter: 'blur(12px)',
            WebkitBackdropFilter: 'blur(12px)',
          } as never),
        ]}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalKeyboardWrap}>
          <View
            style={[
              styles.modalCard,
              Platform.OS === 'web' && ({
                backdropFilter: 'blur(22px) saturate(160%)',
                WebkitBackdropFilter: 'blur(22px) saturate(160%)',
                boxShadow: '0 16px 40px rgba(6, 95, 70, 0.14), inset 0 2px 0 rgba(255, 255, 255, 0.98)',
              } as never),
            ]}
          >
            {/* ── Header sáng giọt nước (bỏ dải header xanh đậm) ── */}
            <View style={styles.modalHeader}>
              <View
                style={[
                  styles.modalHeaderIcon,
                  Platform.OS === 'web' && ({
                    backgroundImage: 'radial-gradient(circle at 32% 22%, rgba(255, 255, 255, 0.96) 0%, rgba(236, 253, 245, 0.55) 55%, rgba(187, 247, 208, 0.35) 100%)',
                    boxShadow: '0 8px 20px rgba(34, 197, 94, 0.18), inset 0 3px 8px rgba(255, 255, 255, 0.95), inset 0 -4px 8px rgba(34, 197, 94, 0.16)',
                  } as never),
                ]}
              >
                <View pointerEvents="none" style={styles.modalHeaderIconGleam} />
                <KeyRound size={22} color="#16A34A" />
              </View>
              <View style={styles.flex}>
                <Text style={styles.modalTitle}>Quên mật khẩu</Text>
                <Text style={styles.modalSubtitle}>
                  {step === 'contact' ? 'Nhận mã xác nhận qua Gmail hoặc SĐT' : 'Nhập mã 6 số để vào đặt mật khẩu mới'}
                </Text>
              </View>
              <Pressable
                onPress={onClose}
                style={({ pressed }) => [styles.modalClose, pressed && { opacity: 0.75 }]}
                accessibilityRole="button"
                accessibilityLabel="Đóng"
              >
                <X size={16} color="#64748B" />
              </Pressable>
            </View>

            <View style={styles.modalBody}>
              {step === 'contact' ? (
                <>
                  <Text style={styles.modalLabel}>Vai trò tài khoản</Text>
                  <View style={styles.modalRoleRow}>
                    {(['student', 'teacher'] as const).map((value) => {
                      const active = role === value;
                      return (
                        <Pressable
                          key={value}
                          onPress={() => { setRole(value); setError(''); setNotFoundAccount(false); }}
                          style={[
                            styles.modalRole,
                            active && styles.modalRoleActive,
                            active && Platform.OS === 'web' && ({
                              backgroundImage: 'linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(209, 250, 229, 0.78) 100%)',
                              boxShadow: '0 4px 12px rgba(34, 197, 94, 0.16), inset 0 1.5px 2px rgba(255, 255, 255, 1)',
                            } as never),
                          ]}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                        >
                          <Text style={[styles.modalRoleText, active && styles.modalRoleTextActive]}>{roleLabel(value)}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.modalLabel}>Số điện thoại hoặc Gmail đăng ký</Text>
                  <View style={styles.modalInputWrap}>
                    {contact?.type === 'email' ? (
                      <Mail size={16} color="#16A34A" />
                    ) : (
                      <Phone size={16} color="#64748B" />
                    )}
                    <TextInput
                      value={phone}
                      onChangeText={(value) => { setPhone(value); setError(''); setNotFoundAccount(false); }}
                      placeholder="0912345678 hoặc ten@gmail.com"
                      placeholderTextColor="#94A3B8"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.input}
                      accessibilityLabel="Số điện thoại hoặc Gmail đăng ký"
                    />
                  </View>
                  {contact ? (
                    <View style={styles.confirmBox}>
                      <Text style={styles.confirmLabel}>Kênh nhận mã xác nhận</Text>
                      <Text style={styles.confirmText}>
                        {`${roleLabel(role)} · ${contact.type === 'email' ? 'Gửi Gmail' : 'Gửi tin nhắn SĐT'}: ${contact.value}`}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.hintBox}>
                      <Info size={18} color="#16A34A" style={{ marginTop: 1 }} />
                      <Text style={styles.hintText}>
                        Hệ thống sẽ gửi mã 6 số về Gmail hoặc SĐT đã đăng ký để bạn đặt lại mật khẩu mới.
                      </Text>
                    </View>
                  )}
                  {error ? (
                    <View style={styles.errorStack} accessibilityRole="alert">
                      <View style={styles.errorBox}>
                        <AlertCircle size={15} color={loginPalette.errorText} />
                        <Text style={styles.errorText}>{error}</Text>
                      </View>
                      {notFoundAccount && role === 'student' ? (
                        <Pressable
                          onPress={() => onSwitchToRegister(contact?.value || rawContact)}
                          style={({ pressed }) => [styles.errorActionBtn, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                        >
                          <UserPlus size={15} color={loginPalette.white} />
                          <Text style={styles.errorActionText}>Đăng ký tài khoản ngay</Text>
                          <ArrowRight size={14} color={loginPalette.white} />
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}
                  <Pressable
                    onPress={() => { void requestOtp(false); }}
                    disabled={loading || !contact}
                    style={({ pressed }) => [
                      styles.modalPrimary,
                      !(loading || !contact) && Platform.OS === 'web' && ({
                        backgroundImage: 'linear-gradient(180deg, #4ADE80 0%, #22C55E 46%, #15803D 100%)',
                        boxShadow: '0 8px 20px rgba(22, 163, 74, 0.34), inset 0 2px 3px rgba(255, 255, 255, 0.55), inset 0 -3px 6px rgba(21, 128, 61, 0.38)',
                      } as never),
                      (loading || !contact) && styles.modalPrimaryDisabled,
                      pressed && !(loading || !contact) && { transform: [{ scale: 0.99 }] },
                    ]}
                    accessibilityRole="button"
                  >
                    {!(loading || !contact) && Platform.OS !== 'web' ? (
                      <DewGradientFill colors={['#4ADE80', '#22C55E', '#16A34A']} direction="vertical" borderRadius={999} />
                    ) : null}
                    {!(loading || !contact) ? <View pointerEvents="none" style={styles.submitBtnGloss} /> : null}
                    {loading ? <ActivityIndicator color={loginPalette.white} /> : (
                      <>
                        <Send size={16} color="#FFFFFF" />
                        <Text style={styles.modalPrimaryText}>Gửi mã xác nhận</Text>
                      </>
                    )}
                  </Pressable>
                </>
              ) : (
                <>
                  <View style={deliveryMeta?.channelConfigured ? styles.confirmBox : styles.warnBox}>
                    <Text style={deliveryMeta?.channelConfigured ? styles.confirmLabel : styles.warnLabel}>
                      {`${roleLabel(role)} · ${contact?.value || ''}`}
                    </Text>
                    <Text style={deliveryMeta?.channelConfigured ? styles.confirmSub : styles.warnText}>
                      {deliveryMeta?.channelConfigured
                        ? deliveryMeta.fallbackToLinkedEmail
                          ? `Mã xác nhận 6 số đã được gửi về Gmail liên kết (${deliveryMeta.maskedDeliveryTarget || 'Gmail tài khoản'}). Kiểm tra Hộp thư đến hoặc Spam (hiệu lực 5 phút).`
                          : deliveryMeta.channel === 'email'
                            ? 'Mã xác nhận 6 số đã được gửi tới Gmail (kiểm tra Hộp thư đến hoặc Spam). Hiệu lực 5 phút.'
                            : 'Mã xác nhận 6 số đã được gửi về tin nhắn điện thoại của bạn. Hiệu lực 5 phút.'
                        : deliveryMeta?.channel === 'email'
                          ? 'Máy chủ chưa cấu hình SMTP/Gmail để gửi email tự động. Khi chạy cục bộ có thể xem OTP ở log server hoặc nhắn Zalo Admin.'
                          : 'Máy chủ chưa cấu hình cổng SMS gửi tin nhắn điện thoại. Hãy thử nhập Gmail đã đăng ký (nếu SMTP đã bật), xem log server dev hoặc nhắn Zalo Admin.'}
                    </Text>
                  </View>

                  <Text style={styles.modalLabel}>Mã xác nhận 6 chữ số</Text>
                  <View style={styles.otpInputWrap}>
                    <TextInput
                      value={otp}
                      onChangeText={(value) => { setOtp(value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                      placeholder="••••••"
                      placeholderTextColor={loginPalette.subtle}
                      keyboardType="number-pad"
                      maxLength={6}
                      textContentType="oneTimeCode"
                      onSubmitEditing={() => { void verifyOtpAndEnter(); }}
                      returnKeyType="go"
                      style={styles.otpInput}
                      accessibilityLabel="Mã xác nhận 6 chữ số"
                    />
                  </View>

                  {error ? (
                    <View style={styles.errorStack} accessibilityRole="alert">
                      <View style={styles.errorBox}>
                        <AlertCircle size={15} color={loginPalette.errorText} />
                        <Text style={styles.errorText}>{error}</Text>
                      </View>
                      {notFoundAccount && role === 'student' ? (
                        <Pressable
                          onPress={() => onSwitchToRegister(contact?.value || rawContact)}
                          style={({ pressed }) => [styles.errorActionBtn, pressed && { opacity: 0.85 }]}
                          accessibilityRole="button"
                        >
                          <UserPlus size={15} color={loginPalette.white} />
                          <Text style={styles.errorActionText}>Đăng ký tài khoản ngay</Text>
                          <ArrowRight size={14} color={loginPalette.white} />
                        </Pressable>
                      ) : null}
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => { void verifyOtpAndEnter(); }}
                    disabled={loading || otp.length !== 6}
                    style={[styles.modalPrimary, (loading || otp.length !== 6) && styles.modalPrimaryDisabled]}
                    accessibilityRole="button"
                  >
                    {loading ? <ActivityIndicator color={loginPalette.white} /> : (
                      <>
                        <ShieldCheck size={16} color={loginPalette.white} />
                        <Text style={styles.modalPrimaryText}>Xác nhận mã &amp; Đổi mật khẩu</Text>
                        <ArrowRight size={15} color={loginPalette.white} />
                      </>
                    )}
                  </Pressable>

                  <View style={styles.modalActions}>
                    <Pressable
                      onPress={() => { setStep('contact'); setOtp(''); setError(''); }}
                      style={styles.modalSecondary}
                      accessibilityRole="button"
                    >
                      <Text style={styles.modalSecondaryText}>Đổi SĐT / Gmail</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => { void requestOtp(true); }}
                      disabled={resending || resendCooldown > 0}
                      style={[styles.modalResendBtn, (resending || resendCooldown > 0) && styles.modalPrimaryDisabled]}
                      accessibilityRole="button"
                    >
                      <RefreshCw size={14} color={loginPalette.brandDark} />
                      <Text style={styles.modalResendText}>
                        {resendCooldown > 0 ? `Gửi lại (${resendCooldown}s)` : 'Gửi lại mã'}
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}

              <Pressable
                onPress={() => openAdminZalo('[THẮNG TIN HỌC] Hỗ trợ khôi phục mật khẩu')}
                style={({ pressed }) => [styles.modalSupportLink, pressed && { opacity: 0.75 }]}
                accessibilityRole="link"
              >
                <MessageCircle size={14} color="#64748B" />
                <Text style={styles.modalSupportText}>
                  Cần hỗ trợ? <Text style={styles.modalSupportStrong}>Chat Zalo Admin</Text>
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const webFocusRingStyle = Platform.OS === 'web'
  ? ({ boxShadow: '0 0 0 3px rgba(34, 197, 94, 0.14)' } as object)
  : null;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F2FBF7' },
  topSafeArea: { backgroundColor: 'transparent' },
  bottomSafeArea: { backgroundColor: 'transparent' },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: 'transparent',
  },
  pageContainer: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 24,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  topBarBrand: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 42,
  },
  topBarLogo: {
    width: 102,
    height: 34,
  },
  topBarLogoCenter: {
    width: 128,
    height: 32,
  },
  topBarSub: {
    fontSize: 11,
    fontWeight: '500',
    color: 'rgba(21, 128, 61, 0.8)',
    marginTop: 2,
    textAlign: 'center',
  },
  welcomeCenter: {
    marginTop: 12,
    marginBottom: 16,
    alignItems: 'center',
  },
  mascotOrb: {
    position: 'relative',
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(236, 253, 245, 0.72)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#22C55E',
    shadowOpacity: 0.2,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  mascotOrbGleam: {
    position: 'absolute',
    top: 10,
    left: 20,
    width: 34,
    height: 14,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    transform: [{ rotate: '-20deg' }],
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.4,
    lineHeight: 30,
    textAlign: 'center',
  },
  welcomeSubtitle: {
    fontSize: 13.5,
    color: '#475569',
    marginTop: 4,
    lineHeight: 19,
    textAlign: 'center',
  },
  mainStack: {
    gap: 12,
  },
  formCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderRadius: 28,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    padding: 20,
    gap: 15,
    shadowColor: '#166534',
    shadowOpacity: 0.1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 5,
  },
  roleTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(226, 232, 240, 0.5)',
    borderRadius: 999,
    padding: 4,
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.75)',
  },
  roleTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  roleTabActive: {
    backgroundColor: 'rgba(236, 253, 245, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#22C55E',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  roleTabPressed: {
    opacity: 0.78,
  },
  roleTabText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#64748B',
  },
  roleTabTextActive: {
    color: '#15803D',
    fontWeight: '600',
  },
  registerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: loginPalette.brandSoft,
    borderWidth: 1,
    borderColor: loginPalette.brandSoftBorder,
    paddingHorizontal: 12,
  },
  registerPillText: {
    color: loginPalette.brandText,
    fontSize: 12.5,
    fontWeight: '700',
  },
  errorStack: {
    gap: 8,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: loginPalette.errorBg,
    borderWidth: 1,
    borderColor: loginPalette.errorBorder,
  },
  errorText: {
    flex: 1,
    color: loginPalette.errorText,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  lockWarnBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  lockWarnText: {
    flex: 1,
    color: '#92400E',
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  errorActionBtn: {
    minHeight: 42,
    borderRadius: 12,
    backgroundColor: loginPalette.brand,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  errorActionText: {
    color: loginPalette.white,
    fontSize: 13.5,
    fontWeight: '800',
  },
  rowFields: {
    flexDirection: 'row',
    gap: 10,
  },
  nameCol: {
    flex: 1,
  },
  ageCol: {
    width: 82,
  },
  fieldGroup: {
    gap: 7,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  label: {
    color: '#334155',
    fontSize: 12,
    fontWeight: '600',
  },
  forgotInlineLink: {
    color: '#16A34A',
    fontSize: 12,
    fontWeight: '600',
  },
  inputWrap: {
    height: 48,
    borderRadius: 12,
    backgroundColor: 'rgba(248, 250, 252, 0.7)',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inputWrapFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: '#22C55E',
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '500',
    paddingVertical: 8,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  eyeBtn: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  eyeBtnPressed: {
    opacity: 0.65,
  },
  submitBtn: {
    position: 'relative',
    overflow: 'hidden',
    height: 48,
    borderRadius: 999,
    backgroundColor: '#22C55E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#16A34A',
    shadowOpacity: 0.34,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  submitBtnGloss: {
    position: 'absolute',
    top: 3,
    left: 16,
    right: 16,
    height: '42%',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  submitBtnPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    zIndex: 1,
  },
  biometricRememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  biometricCheckbox: {
    width: 19,
    height: 19,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: loginPalette.brandSoftBorder,
    backgroundColor: loginPalette.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  biometricCheckboxChecked: {
    backgroundColor: loginPalette.brand,
    borderColor: loginPalette.brand,
  },
  biometricRememberText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: loginPalette.muted,
  },
  biometricButton: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: loginPalette.brandSoftBorder,
    backgroundColor: loginPalette.brandSoft,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  biometricButtonText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: loginPalette.brandText,
  },
  biometricButtonSub: {
    fontSize: 12,
    color: loginPalette.brandDark,
    marginTop: 1,
  },
  trialStrip: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#166534',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  trialStripPressed: {
    opacity: 0.85,
  },
  trialStripText: {
    fontSize: 13,
    color: '#334155',
    textAlign: 'center',
  },
  trialStripLink: {
    fontWeight: '600',
    color: '#15803D',
  },
  footer: {
    marginTop: 'auto',
    paddingTop: 24,
    alignItems: 'center',
    gap: 10,
  },
  supportPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.9)',
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    shadowColor: '#0F172A',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  supportPillPressed: {
    opacity: 0.8,
  },
  footerText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '500',
  },
  footerLink: {
    color: '#15803D',
    fontWeight: '700',
  },
  legalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  legalLink: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  legalDot: {
    color: loginPalette.subtle,
    fontSize: 11.5,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.30)',
    justifyContent: 'center',
    padding: 16,
  },
  modalKeyboardWrap: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    padding: 20,
    gap: 16,
    shadowColor: '#166534',
    shadowOpacity: 0.14,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalHeaderIcon: {
    position: 'relative',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(236, 253, 245, 0.78)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: '#22C55E',
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 4,
  },
  modalHeaderIconGleam: {
    position: 'absolute',
    top: 5,
    left: 10,
    width: 14,
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    transform: [{ rotate: '-20deg' }],
  },
  modalTitle: { color: '#0F172A', fontSize: 18, fontWeight: '700', lineHeight: 22 },
  modalSubtitle: { color: '#64748B', fontSize: 12, fontWeight: '500', marginTop: 2 },
  modalClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  modalBody: { gap: 12 },
  modalLabel: { color: '#334155', fontSize: 12, fontWeight: '600' },
  modalRoleRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(226, 232, 240, 0.55)',
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  modalRole: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalRoleActive: {
    backgroundColor: 'rgba(236, 253, 245, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#22C55E',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  modalRoleText: { color: '#64748B', fontSize: 14, fontWeight: '500' },
  modalRoleTextActive: { color: '#15803D', fontWeight: '600' },
  modalInputWrap: {
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.85)',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  confirmBox: {
    padding: 11,
    borderRadius: 12,
    backgroundColor: loginPalette.brandSoft,
    borderWidth: 1,
    borderColor: loginPalette.brandSoftBorder,
    gap: 3,
  },
  confirmLabel: { color: loginPalette.brandText, fontSize: 11.5, fontWeight: '800' },
  confirmText: { color: loginPalette.ink, fontSize: 13.5, fontWeight: '700' },
  confirmSub: { color: loginPalette.brandDark, fontSize: 12.5, lineHeight: 17.5, fontWeight: '600' },
  warnBox: {
    padding: 11,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 3,
  },
  warnLabel: { color: '#92400E', fontSize: 11.5, fontWeight: '800' },
  warnText: { color: '#B45309', fontSize: 12, lineHeight: 17.5, fontWeight: '600' },
  devOtpBanner: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
    alignItems: 'center',
  },
  devOtpText: {
    color: '#92400E',
    fontSize: 12.5,
    fontWeight: '800',
  },
  otpInputWrap: {
    minHeight: 54,
    borderRadius: 14,
    backgroundColor: loginPalette.surfaceMuted,
    borderWidth: 1.5,
    borderColor: loginPalette.mintBorder,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  otpInput: {
    color: loginPalette.ink,
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 10,
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
    paddingVertical: 10,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: 'rgba(236, 253, 245, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(209, 250, 229, 0.9)',
  },
  hintText: { flex: 1, color: '#334155', fontSize: 12, lineHeight: 18, fontWeight: '500' },
  modalPrimary: {
    position: 'relative',
    overflow: 'hidden',
    height: 48,
    borderRadius: 999,
    backgroundColor: '#22C55E',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#16A34A',
    shadowOpacity: 0.34,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  modalPrimaryDisabled: {
    backgroundColor: 'rgba(22, 163, 74, 0.45)',
    shadowOpacity: 0,
    elevation: 0,
  },
  modalPrimaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '600', zIndex: 1 },
  modalActions: { flexDirection: 'row', gap: 8 },
  modalSecondary: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: loginPalette.border,
    backgroundColor: loginPalette.surfaceMuted,
  },
  modalSecondaryText: { color: loginPalette.ink, fontSize: 13, fontWeight: '700' },
  modalResendBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: loginPalette.brandSoftBorder,
    backgroundColor: loginPalette.brandSoft,
  },
  modalResendText: { color: loginPalette.brandDark, fontSize: 13, fontWeight: '800' },
  otpStepWrap: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  otpShieldOrb: {
    position: 'relative',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(236, 253, 245, 0.78)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: '#22C55E',
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  otpShieldGleam: {
    position: 'absolute',
    top: 6,
    left: 11,
    width: 16,
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    transform: [{ rotate: '-20deg' }],
  },
  otpHeading: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  otpSub: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  otpTargetPill: {
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(236, 253, 245, 0.9)',
    borderWidth: 1,
    borderColor: '#DCFCE7',
    maxWidth: '100%',
  },
  otpTargetPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#166534',
  },
  otpSixRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 8,
    marginTop: 20,
  },
  otpSixCell: {
    flex: 1,
    minWidth: 0,
    height: 50,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  otpSixBox: {
    width: '100%',
    minWidth: 0,
    height: '100%',
    paddingHorizontal: 0,
    paddingVertical: 0,
    textAlign: 'center',
    fontSize: 19,
    fontWeight: '700',
    color: '#0F172A',
    backgroundColor: 'transparent',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null),
  },
  otpSixBoxFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: '#22C55E',
    borderWidth: 1.5,
  },
  otpPrimaryBtn: {
    width: '100%',
    marginTop: 20,
  },
  otpResendRow: {
    marginTop: 16,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  otpResendMuted: {
    fontSize: 13,
    color: '#475569',
  },
  otpResendCountdown: {
    fontSize: 13,
    fontWeight: '600',
    color: '#15803D',
  },
  otpResendLink: {
    fontSize: 13,
    fontWeight: '600',
    color: '#16A34A',
  },
  otpBackWrap: {
    width: '100%',
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 232, 240, 0.6)',
    alignItems: 'center',
  },
  otpBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  otpBackText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748B',
  },
  modalSupportLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(226, 232, 240, 0.6)',
  },
  modalSupportText: { color: '#475569', fontSize: 12, fontWeight: '500' },
  modalSupportStrong: { color: '#15803D', fontWeight: '600' },
  demoRewardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  demoRewardText: { flex: 1, color: '#15803D', fontSize: 12, fontWeight: '700' },
  tryDemoStrip: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  tryDemoLabel: { color: '#15803D', fontSize: 13, fontWeight: '800' },
  tryDemoXpBadge: {
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    color: '#B45309',
    fontSize: 11,
    fontWeight: '900',
    paddingHorizontal: 8,
    paddingVertical: 2,
    overflow: 'hidden',
  },
});
