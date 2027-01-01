import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import CtaArrowBadge from './ui/CtaArrowBadge';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Lock,
  Mail,
  MonitorX,
  Phone,
  RefreshCw,
  Sparkles,
  User,
  UserPlus,
  Zap,
} from 'lucide-react';
import { ensureCsrfToken, getWebSettingsCached, API_BASE, setTokens, clearOtherRoleSessions, resolveMediaUrl } from '../services/api';
import { getDeviceFingerprint, getDeviceAuthFields, rememberDeviceSecret } from '../utils/deviceFingerprint';
import { isValidVNPhone, isValidEmail, limitPhoneInput, normalizePhone } from '../utils/validators';
import { unlockAudio } from '../utils/sound';
import ForgotPasswordModal from './ForgotPasswordModal';
import LanguageSwitcher from './LanguageSwitcher';
import { useLanguage } from '../context/LanguageContext';
import { formatLoginErrorText, formatRetryButtonText, useLoginLockCountdown } from '../hooks/useLoginLockCountdown';
import { LoginLockStatusBanner } from './ui/LoginLockNotice';
import Try30sMiniQuizModal from './Try30sMiniQuizModal';
import { keepPhrases } from '../utils/keepPhrases';
import BlinkingMascot from './ui/BlinkingMascot';
import '../styles/loginPage.css';
import { TRY_DEMO_PENDING_XP_KEY } from '../../../shared/dailyPractice/tryDemoQuestions.mjs';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1C3.4 21.3 7.4 24 12 24z" />
      <path fill="#FBBC05" d="M5.4 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4V6.5H1.4C.5 8.3 0 10.1 0 12s.5 3.7 1.4 5.5l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4C17.9 1.1 15.2 0 12 0 7.4 0 3.4 2.7 1.4 6.5l4 3.1C6.3 6.8 8.9 4.8 12 4.8z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path fill="#1877F2" d="M24 12.1C24 5.4 18.6 0 12 0S0 5.4 0 12.1C0 18.1 4.4 23.1 10.1 24v-8.4H7.1v-3.5h3V9.4c0-3 1.8-4.6 4.5-4.6 1.3 0 2.6.2 2.6.2v2.9h-1.5c-1.5 0-1.9.9-1.9 1.8v2.2h3.3l-.5 3.5h-2.8V24C19.6 23.1 24 18.1 24 12.1z" />
    </svg>
  );
}

const PORTAL_POINTS = [
  { icon: <BookOpen size={20} />, label: 'Bài tập tình huống thực tế chuẩn văn phòng' },
  { icon: <Flame size={20} />, label: 'Tích lũy XP, giữ chuỗi Streak & thi thử chứng nhận' },
  { icon: <CheckCircle2 size={20} />, label: 'Miễn phí 100%, bắt đầu học ngay trong 60 giây' },
];

function CompactField({ label, icon: Icon, type = 'text', value, onChange, placeholder, inputMode, name, autoComplete, action, children }) {
  const id = useId();
  return (
    <div>
      <div className="ttl-login__label-row">
        <label htmlFor={id} className="ttl-login__label">{label}</label>
        {action}
      </div>
      <div className="ttl-login__field">
        <Icon size={18} aria-hidden="true" />
        <input
          id={id}
          type={type}
          name={name}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          inputMode={inputMode}
          className="ttl-login__input"
        />
        {children}
      </div>
    </div>
  );
}

export default function FreePortalPage({ onLogin }) {
  const { language, tr } = useLanguage();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);
  const sessionReplacedMsg = searchParams.get('msg') === 'session_replaced';
  const initialMode = searchParams.get('mode') === 'login' || searchParams.get('dangnhap') !== null || sessionReplacedMsg ? 'login' : 'register';
  const initialContact = searchParams.get('contact') || '';
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [age] = useState('18');
  const [phone, setPhone] = useState(initialContact);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notFoundAccount, setNotFoundAccount] = useState(false);
  const [deviceConflict, setDeviceConflict] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [socialReady, setSocialReady] = useState({ google: false, facebook: false });
  const [pending, setPending] = useState(null);
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpPopIndex, setOtpPopIndex] = useState(-1);
  const [countdown, setCountdown] = useState(0);
  const [devOtpNotice, setDevOtpNotice] = useState('');
  const [otpSuccessMsg, setOtpSuccessMsg] = useState('');
  const [otpDeliveryInfo, setOtpDeliveryInfo] = useState(null);
  const [dewskillLogoUrl, setGiaSuTinHoc24hLogoUrl] = useState('');
  const [tryDemoOpen, setTryDemoOpen] = useState(false);
  const [demoPendingXp, setDemoPendingXp] = useState(() => {
    try {
      const saved = Number(typeof localStorage !== 'undefined' ? localStorage.getItem(TRY_DEMO_PENDING_XP_KEY) : 0);
      return Number.isFinite(saved) && saved > 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const otpInputsRef = useRef([]);
  const lastAutoSubmittedOtpRef = useRef('');
  const otpSuccessTimerRef = useRef(null);
  const otpPopTimerRef = useRef(null);
  const {
    lockSecondsLeft,
    lockDurationSeconds,
    remainingAttempts,
    maxAttempts,
    applyLoginFailure,
    resetLockHint,
  } = useLoginLockCountdown();

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const m = params.get('mode');
    const c = params.get('contact');
    if (m === 'login' || m === 'dangnhap') {
      setMode('login');
    } else if (m === 'register' || m === 'dangky') {
      setMode('register');
    }
    if (c) setPhone(c);
  }, [location.search]);

  useEffect(() => {
    document.title = 'Vào luyện tập | GiaSuTinHoc24h';
  }, []);

  useEffect(() => {
    let cancelled = false;
    const loadBrand = (force = false) => {
      getWebSettingsCached({ force })
        .then((res) => {
          if (cancelled || !res?.success || !res.data) return;
          const raw = String(res.data.dewskillLogoUrl || '').trim();
          setGiaSuTinHoc24hLogoUrl(raw ? (resolveMediaUrl(raw) || raw) : '');
        })
        .catch(() => { });
    };
    const handleChanged = () => loadBrand(true);
    loadBrand(false);
    window.addEventListener('web-settings-changed', handleChanged);
    return () => {
      cancelled = true;
      window.removeEventListener('web-settings-changed', handleChanged);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/auth/free-portal/social/status`)
      .then((r) => r.json())
      .then((d) => { if (!cancelled && d?.success) setSocialReady(d.data || {}); })
      .catch(() => { });
    const params = new URLSearchParams(window.location.search);
    const socialError = params.get('socialError');
    const ticket = params.get('socialTicket');
    if (socialError) setError(socialError);
    if (ticket || socialError) window.history.replaceState({}, '', window.location.pathname);
    if (!ticket) return () => { cancelled = true; };
    setLoading(true);
    ensureCsrfToken().then(async (csrf) => {
      const response = await fetch(`${API_BASE}/auth/free-portal/social/exchange`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ ticket, deviceFingerprint: getDeviceFingerprint() }),
      });
      const data = await response.json();
      if (cancelled) return;
      if (!data.success) { setError(data.message || 'Phiên mạng xã hội hết hạn'); return; }
      if (data.needsProfile) {
        setPending({ ticket: data.ticket, provider: data.provider });
        setName(data.name || '');
        if (data.email) setEmail(data.email);
        setMode('register');
        return;
      }
      acceptSession(data.data);
    }).catch(() => { if (!cancelled) setError('Không kết nối được máy chủ'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const acceptSession = useCallback((data, scope = null) => {
    rememberDeviceSecret(data?.deviceSecret, scope);
    const user = data.user ? { ...data.user } : { ...data };
    const accessToken = data.accessToken || user.accessToken;
    const refreshToken = data.refreshToken || user.refreshToken;
    user.accessToken = accessToken;
    user.token = accessToken;
    user.refreshToken = refreshToken;
    if (!user.id && user._id) user.id = user._id;
    clearOtherRoleSessions('student');
    localStorage.setItem('student_user', JSON.stringify(user));
    setTokens(accessToken, refreshToken, 'student');
    unlockAudio();
    onLogin(user);
  }, [onLogin]);

  useEffect(() => () => {
    if (otpSuccessTimerRef.current) clearTimeout(otpSuccessTimerRef.current);
    if (otpPopTimerRef.current) clearTimeout(otpPopTimerRef.current);
  }, []);

  const login = async (forceDevice = false) => {
    const isForce = forceDevice === true;
    const rawContact = String(phone || '').trim();
    const normalized = normalizePhone(rawContact);
    const trimmedEmail = rawContact.toLowerCase();
    const isPhoneOk = Boolean(normalized && isValidVNPhone(normalized));
    const isEmailOk = isValidEmail(trimmedEmail);
    if (!isPhoneOk && !isEmailOk) { setError('Số điện thoại hoặc Gmail không hợp lệ'); return; }
    if (!password) { setError('Hãy nhập mật khẩu'); return; }
    const loginId = isPhoneOk ? normalized : trimmedEmail;
    setLoading(true); setError(''); setNotFoundAccount(false);
    try {
      const deviceScope = { role: 'student', identifier: loginId };
      const deviceAuth = getDeviceAuthFields(deviceScope);
      const csrf = await ensureCsrfToken();
      const response = await fetch(`${API_BASE}/auth/login/public`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ identifier: loginId, phone: loginId, password, role: 'student', ...deviceAuth, force: isForce }),
      });
      const data = await response.json();
      if (response.status === 409 && data.code === 'DEVICE_CONFLICT') { setDeviceConflict(true); return; }
      if (!data.success) {
        if (response.status === 404 || data.code === 'ACCOUNT_NOT_FOUND') {
          resetLockHint();
          setNotFoundAccount(true);
        } else {
          applyLoginFailure(response.status, data);
        }
        setError(data.message || 'Số điện thoại/Gmail hoặc mật khẩu không đúng');
        return;
      }
      resetLockHint();
      acceptSession(data.data, deviceScope);
    } catch { setError('Không kết nối được máy chủ'); } finally { setLoading(false); }
  };

  const handleLoginSubmit = (e) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    login(false);
  };

  const finishSocial = async (event) => {
    event.preventDefault();
    const id = normalizePhone(phone);
    const parsedAge = Number(age);
    const trimmedEmail = email.trim().toLowerCase();
    if (name.trim().length < 2) { setError('Hãy nhập họ tên'); return; }
    if (trimmedEmail && !isValidEmail(trimmedEmail)) { setError('Địa chỉ email không đúng định dạng'); return; }
    if (!Number.isInteger(parsedAge) || parsedAge < 10 || parsedAge > 80) { setError('Tuổi từ 10 đến 80'); return; }
    if (!id || !isValidVNPhone(id)) { setError('Số điện thoại không hợp lệ'); return; }
    setLoading(true); setError('');
    try {
      const csrf = await ensureCsrfToken();
      const response = await fetch(`${API_BASE}/auth/free-portal/social/complete`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({ ticket: pending.ticket, name: name.trim(), age: parsedAge, phone: id, email: trimmedEmail || undefined, deviceFingerprint: getDeviceFingerprint() }),
      });
      const data = await response.json();
      if (!data.success) { setError(data.message || 'Chưa hoàn tất đăng ký'); return; }
      acceptSession(data.data);
    } catch { setError('Không kết nối được máy chủ'); } finally { setLoading(false); }
  };

  const handleRequestOtp = async (event) => {
    if (event) event.preventDefault();
    if (pending) { await finishSocial(event); return; }
    if (mode === 'login') { await login(false); return; }

    const rawContact = String(phone || '').trim();
    const id = normalizePhone(rawContact);
    const isPhoneOk = Boolean(id && isValidVNPhone(id));
    const trimmedEmail = rawContact.toLowerCase();
    const isEmailOk = isValidEmail(trimmedEmail);

    const trimmedName = name.trim();
    if (trimmedName.length < 2) { setError('Hãy nhập họ và tên'); return; }
    if (trimmedName.includes('@') || /^[\d\s+\-()._]+$/.test(trimmedName) || !/\p{L}/u.test(trimmedName)) {
      setError('Họ và tên không được là số điện thoại hoặc email (VD: Nguyễn Văn Thắng)');
      return;
    }
    if (!isPhoneOk && !isEmailOk) {
      setError('Hãy nhập số điện thoại hoặc Gmail hợp lệ (VD: 0912345678 hoặc vidu@gmail.com)');
      return;
    }
    if (password.length < 6) { setError('Mật khẩu cần ít nhất 6 ký tự'); return; }

    setLoading(true); setError(''); setDevOtpNotice(''); setOtpSuccessMsg('');
    lastAutoSubmittedOtpRef.current = '';
    setOtpVerified(false); setOtpDeliveryInfo(null);
    const targetIdentifier = isEmailOk ? trimmedEmail : id;
    try {
      const csrf = await ensureCsrfToken();
      setEmail(targetIdentifier);
      const response = await fetch(`${API_BASE}/auth/free-portal/send-otp`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({
          name: name.trim(),
          age: Number(age) || 18,
          identifier: targetIdentifier,
          ...(isEmailOk ? { email: trimmedEmail } : { phone: id }),
          password,
        }),
      });
      const data = await response.json();
      if (!data.success) {
        if (response.status === 409) {
          setMode('login');
          setPhone(targetIdentifier);
          setOtpStep(false);
        }
        setError(data.message || 'Chưa gửi được mã xác thực');
        return;
      }
      setOtpStep(true);
      setOtpCode('');
      setOtpVerified(false);
      lastAutoSubmittedOtpRef.current = '';
      setCountdown(Number(data.resendAfterSec || 45));
      if (data.devOtp) setDevOtpNotice(data.devOtp);
      setOtpDeliveryInfo({
        channel: data.channel || (isEmailOk ? 'email' : 'sms'),
        channelConfigured: data.channelConfigured !== false,
      });
      setOtpSuccessMsg(data.message || `Mã xác thực đã được gửi tới ${targetIdentifier}`);
    } catch {
      setError('Không kết nối được máy chủ');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0 || loading) return;
    const targetIdentifier = email.trim();
    const isEmailTarget = isValidEmail(targetIdentifier.toLowerCase());
    setLoading(true); setError(''); setDevOtpNotice(''); setOtpSuccessMsg('');
    lastAutoSubmittedOtpRef.current = '';
    setOtpVerified(false);
    try {
      const csrf = await ensureCsrfToken();
      const response = await fetch(`${API_BASE}/auth/free-portal/resend-otp`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({
          identifier: targetIdentifier,
          ...(isEmailTarget ? { email: targetIdentifier.toLowerCase() } : { phone: targetIdentifier }),
        }),
      });
      const data = await response.json();
      if (!data.success) { setError(data.message || 'Chưa gửi lại được mã'); setLoading(false); return; }
      setCountdown(Number(data.resendAfterSec || 45));
      if (data.devOtp) setDevOtpNotice(data.devOtp);
      setOtpDeliveryInfo({
        channel: data.channel || (isEmailTarget ? 'email' : 'sms'),
        channelConfigured: data.channelConfigured !== false,
      });
      setOtpSuccessMsg(data.message || `Đã gửi lại mã mới tới ${targetIdentifier}`);
    } catch {
      setError('Không kết nối được máy chủ');
    } finally {
      setLoading(false);
    }
  };

  const submitVerifyOtp = useCallback(async (codeOverride) => {
    const targetIdentifier = email.trim();
    const isEmailTarget = isValidEmail(targetIdentifier.toLowerCase());
    const cleanOtp = String(codeOverride ?? otpCode).trim().replace(/\D/g, '').slice(0, 6);
    if (!cleanOtp || cleanOtp.length < 6) {
      setError('Vui lòng nhập đủ 6 chữ số mã xác thực');
      return;
    }
    setLoading(true); setError('');
    try {
      const csrf = await ensureCsrfToken();
      const response = await fetch(`${API_BASE}/auth/free-portal/verify-otp`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
        body: JSON.stringify({
          identifier: targetIdentifier,
          ...(isEmailTarget ? { email: targetIdentifier.toLowerCase() } : { phone: targetIdentifier }),
          otp: cleanOtp,
          deviceFingerprint: getDeviceFingerprint(),
        }),
      });
      const data = await response.json();
      if (!data.success) {
        setOtpVerified(false);
        setError(data.message || 'Mã xác thực không chính xác');
        return;
      }
      setOtpVerified(true);
      if (otpSuccessTimerRef.current) clearTimeout(otpSuccessTimerRef.current);
      otpSuccessTimerRef.current = setTimeout(() => {
        otpSuccessTimerRef.current = null;
        acceptSession(data.data);
      }, 350);
    } catch {
      setOtpVerified(false);
      setError('Không kết nối được máy chủ');
    } finally {
      setLoading(false);
    }
  }, [acceptSession, email, otpCode]);

  const handleVerifyOtp = async (event) => {
    if (event) event.preventDefault();
    await submitVerifyOtp(otpCode);
  };

  useEffect(() => {
    if (!otpStep) {
      lastAutoSubmittedOtpRef.current = '';
      setOtpVerified(false);
      return;
    }
    if (otpCode.length < 6) {
      if (lastAutoSubmittedOtpRef.current && otpCode.length < 6) {
        lastAutoSubmittedOtpRef.current = '';
      }
      return;
    }
    if (otpCode.length === 6 && !loading && !otpVerified && lastAutoSubmittedOtpRef.current !== otpCode) {
      lastAutoSubmittedOtpRef.current = otpCode;
      void submitVerifyOtp(otpCode);
    }
  }, [loading, otpCode, otpStep, otpVerified, submitVerifyOtp]);

  const triggerOtpPop = (idx) => {
    setOtpPopIndex(idx);
    if (otpPopTimerRef.current) clearTimeout(otpPopTimerRef.current);
    otpPopTimerRef.current = setTimeout(() => {
      otpPopTimerRef.current = null;
      setOtpPopIndex(-1);
    }, 240);
  };

  const handleOtpDigitChange = (idx, rawValue) => {
    const digits = String(rawValue || '').replace(/\D/g, '');
    if (!digits) {
      const chars = Array.from({ length: 6 }, (_, i) => otpCode[i] || '');
      chars[idx] = '';
      setOtpCode(chars.join('').replace(/\s/g, ''));
      setError('');
      return;
    }
    if (digits.length > 1) {
      const next = digits.slice(0, 6);
      setOtpCode(next);
      setError('');
      triggerOtpPop(Math.min(5, next.length - 1));
      const focusIdx = Math.min(5, next.length - 1);
      otpInputsRef.current[focusIdx]?.focus?.();
      return;
    }
    const chars = Array.from({ length: 6 }, (_, i) => otpCode[i] || '');
    chars[idx] = digits;
    const nextCode = chars.join('').slice(0, 6);
    setOtpCode(nextCode);
    setError('');
    triggerOtpPop(idx);
    if (idx < 5) {
      otpInputsRef.current[idx + 1]?.focus?.();
    }
  };

  const handleOtpKeyDown = (idx, event) => {
    if (event.key === 'Backspace') {
      const chars = Array.from({ length: 6 }, (_, i) => otpCode[i] || '');
      if (chars[idx]) {
        chars[idx] = '';
        setOtpCode(chars.join(''));
        setError('');
        event.preventDefault();
        return;
      }
      if (idx > 0) {
        chars[idx - 1] = '';
        setOtpCode(chars.join(''));
        setError('');
        otpInputsRef.current[idx - 1]?.focus?.();
        event.preventDefault();
      }
      return;
    }
    if (event.key === 'ArrowLeft' && idx > 0) {
      event.preventDefault();
      otpInputsRef.current[idx - 1]?.focus?.();
      return;
    }
    if (event.key === 'ArrowRight' && idx < 5) {
      event.preventDefault();
      otpInputsRef.current[idx + 1]?.focus?.();
    }
  };

  const handleOtpPaste = (event) => {
    const pasted = String(event.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    setOtpCode(pasted);
    setError('');
    triggerOtpPop(Math.min(5, pasted.length - 1));
    otpInputsRef.current[Math.min(5, pasted.length - 1)]?.focus?.();
  };

  const startSocial = (provider) => {
    if (!socialReady[provider]) {
      setError(provider === 'google' ? 'Chưa cấu hình đăng nhập Google.' : 'Chưa cấu hình đăng nhập Facebook.');
      return;
    }
    const origin = API_BASE.startsWith('http')
      ? API_BASE.replace(/\/api$/, '')
      : (window.location.port === '5173' ? 'http://127.0.0.1:5000' : window.location.origin);
    window.location.href = `${origin}/api/auth/free-portal/${provider}`;
  };

  const landingUrl = window.location.port === '5173' ? 'http://localhost:3100' : 'https://giasutinhoc24h.com';
  const isRegister = mode === 'register';

  const isStep = otpStep || Boolean(pending); // bước nhập mã hoặc bổ sung hồ sơ
  const heading = otpStep
    ? 'Nhập mã xác thực'
    : pending
      ? 'Hoàn tất hồ sơ'
      : isRegister
        ? 'Tạo tài khoản ngay'
        : 'Đăng nhập học tập';
  const subheading = otpStep
    ? (otpDeliveryInfo?.channel === 'sms'
      ? 'Mã bảo mật 6 chữ số đã được gửi qua SMS tới SĐT của bạn'
      : 'Mã bảo mật 6 chữ số đã được gửi về Gmail của bạn')
    : pending
      ? 'Liên kết mạng xã hội thành công! Vui lòng bổ sung thông tin.'
      : isRegister
        ? 'Đăng ký miễn phí nhanh trong 60 giây'
        : 'Tiếp tục chuỗi học tập và luyện thi của bạn';

  return (
    <>
      <div className="ttl-login ttl-portal font-sans">
        <div className="ttl-login__lang">
          <LanguageSwitcher variant="pill" theme="light" showIcon={false} />
        </div>

        <section className="ttl-login__hero">
          <div className="ttl-login__circle" aria-hidden="true" />
          <div className="ttl-portal__top">
            <a href={landingUrl} className="ttl-portal__home">
              <ArrowLeft size={16} aria-hidden="true" />
              <span>Trang chủ</span>
            </a>
            <a href={landingUrl} className="ttl-login__logo" title="Về trang chủ GiaSuTinHoc24h">
              <img
                src={dewskillLogoUrl || '/brand/logo.webp'}
                alt="GiaSuTinHoc24h"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/brand/logo.png';
                }}
              />
            </a>
          </div>

          {/* Điện thoại: lời chào ngắn. Máy tính: phần giới thiệu. */}
          <div className="ttl-login__greeting">
            <p className="ttl-login__greeting-title">{isRegister ? 'Học thử miễn phí' : keepPhrases(tr('Học tiếp cùng mình nhé'))}</p>
            <p className="ttl-login__greeting-text">
              {isRegister ? 'Đăng ký miễn phí nhanh trong 60 giây' : 'Tiếp tục chuỗi học tập và luyện thi của bạn'}
            </p>
          </div>
          <div className="ttl-login__pitch">
            <p className="ttl-login__pitch-title">
              <span>Luyện tin học mỗi ngày,</span>{' '}
              <span>nâng trình vượt bậc.</span>
            </p>
            <p className="ttl-login__pitch-text">
              Chỉ 5–10 phút mỗi ngày với bài tập tình huống Word, Excel, PowerPoint thực tế để tích lũy XP và làm chủ kỹ năng văn phòng.
            </p>
            <ul className="ttl-login__points">
              {PORTAL_POINTS.map((item) => (
                <li key={item.label}>
                  <i aria-hidden="true">{item.icon}</i>
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
            <div className="ttl-portal__try">
              <button type="button" onClick={() => setTryDemoOpen(true)} className="ttl-portal__try-btn">
                <Sparkles size={17} aria-hidden="true" />
                <span>Thử ngay 3 câu cực dễ (30s)</span>
                <b>+15 XP</b>
              </button>
              <span>Không cần đăng nhập</span>
            </div>
          </div>
          <BlinkingMascot id="graduation" />
        </section>

        <main className="ttl-login__panel">
          <div className="ttl-login__box">
            <div className={`ttl-login__heading ${isStep ? 'ttl-login__heading--show' : ''}`}>
              <h1>{heading}</h1>
              <p>{subheading}</p>
            </div>

            {/* Tab Đăng ký / Đăng nhập và mạng xã hội: ẩn khi đang xác thực OTP hoặc bổ sung hồ sơ */}
            {!isStep && (
              <>
                <div className="ttl-login__roles" role="tablist" aria-label="Đăng ký hoặc đăng nhập">
                  {[
                    { id: 'register', label: 'Đăng ký mới' },
                    { id: 'login', label: 'Đăng nhập' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={mode === tab.id}
                      onClick={() => { setMode(tab.id); setError(''); setNotFoundAccount(false); resetLockHint(); }}
                      className="ttl-login__role"
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {demoPendingXp > 0 && isRegister ? (
                  <div className="ttl-login__notice ttl-login__notice--warn ttl-portal__gap">
                    <div className="ttl-login__notice-row">
                      <Zap size={16} aria-hidden="true" />
                      <span>{`Tuyệt vời! +${demoPendingXp} XP đang chờ lưu vào tài khoản mới`}</span>
                    </div>
                  </div>
                ) : null}
                <div className="ttl-portal__social">
                  <button type="button" onClick={() => startSocial('google')} className="ttl-login__small ttl-login__small--ghost">
                    <GoogleIcon />
                    <span>Google</span>
                  </button>
                  <button type="button" onClick={() => startSocial('facebook')} className="ttl-login__small ttl-login__small--ghost">
                    <FacebookIcon />
                    <span>Facebook</span>
                  </button>
                </div>
                <div className="ttl-portal__or"><span>hoặc dùng số điện thoại / Gmail</span></div>
              </>
            )}

            {otpStep ? (
              /* Màn nhập mã OTP 6 số */
              <form onSubmit={handleVerifyOtp} className="ttl-login__form ttl-portal__form">
                <div className="ttl-forgot__info">
                  <p>
                    {otpDeliveryInfo?.channel === 'sms'
                      ? 'Mã xác thực 6 chữ số qua tin nhắn SĐT tới:'
                      : 'Mã xác thực 6 chữ số đã được gửi tới:'}
                  </p>
                  <p className="ttl-forgot__strong">{email}</p>
                  {otpDeliveryInfo && otpDeliveryInfo.channelConfigured === false ? (
                    <p className="ttl-forgot__warn">
                      {otpDeliveryInfo.channel === 'sms'
                        ? 'Hệ thống tạm thời chưa gửi được tin nhắn SMS tự động. Bạn vui lòng thử lại bằng Gmail hoặc liên hệ hỗ trợ.'
                        : 'Hệ thống tạm thời chưa gửi được email tự động. Bạn vui lòng thử lại sau hoặc liên hệ hỗ trợ.'}
                    </p>
                  ) : null}
                </div>

                {/* Mã thử nghiệm chỉ hiện trong môi trường DEV, bấm để điền tự động */}
                {import.meta.env.DEV && devOtpNotice && (
                  <button
                    type="button"
                    onClick={() => setOtpCode(devOtpNotice)}
                    className="ttl-login__small ttl-login__small--ghost"
                    title="Nhấn để tự động điền mã thử nghiệm"
                  >
                    <span>Mã thử nghiệm (Dev): <strong>{devOtpNotice}</strong></span>
                  </button>
                )}

                {/* 6 ô mã tách rời, hỗ trợ dán và tự động xác thực */}
                <div role="group" aria-label="Nhập mã 6 chữ số">
                  <div className="ttl-login__label-row"><span className="ttl-login__label">Nhập mã 6 chữ số</span></div>
                  <div className="ttl-portal__otp" onPaste={handleOtpPaste}>
                    {Array.from({ length: 6 }, (_, idx) => {
                      const digit = otpCode[idx] || '';
                      return (
                        <input
                          key={idx}
                          ref={(el) => { otpInputsRef.current[idx] = el; }}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={1}
                          autoFocus={idx === 0}
                          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                          aria-label={`Chữ số mã xác thực thứ ${idx + 1}`}
                          disabled={loading || otpVerified}
                          value={digit}
                          onChange={(e) => handleOtpDigitChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          onFocus={(e) => e.target.select()}
                          className={`ttl-portal__digit ${otpVerified ? 'is-ok' : digit ? 'is-filled' : ''} ${otpPopIndex === idx ? 'dew-otp-pop' : ''}`}
                        />
                      );
                    })}
                  </div>
                </div>

                {otpVerified ? (
                  <div role="status" className="dew-otp-verified-pop ttl-login__notice ttl-login__notice--ok">
                    <div className="ttl-login__notice-row">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>Xác thực thành công! Đang vào không gian học...</span>
                    </div>
                  </div>
                ) : null}

                {otpSuccessMsg && !error && !otpVerified && (
                  <div role="status" className="ttl-login__notice ttl-login__notice--ok">
                    <div className="ttl-login__notice-row">
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>{otpSuccessMsg}</span>
                    </div>
                  </div>
                )}

                {error && (
                  <div role="alert" className="ttl-login__notice ttl-login__notice--error">
                    <div className="ttl-login__notice-row">
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>{error}</span>
                    </div>
                  </div>
                )}

                <button type="submit" disabled={loading || otpVerified || otpCode.length < 6} className="ttl-login__submit">
                  {otpVerified
                    ? 'Đã xác thực thành công'
                    : loading
                      ? 'Đang xác thực…'
                      : 'Xác nhận & Vào học ngay'}
                </button>

                <div className="ttl-login__actions ttl-forgot__actions">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStep(false);
                      setOtpVerified(false);
                      lastAutoSubmittedOtpRef.current = '';
                      setError('');
                    }}
                    className="ttl-login__small ttl-login__small--ghost"
                  >
                    <ArrowLeft size={16} aria-hidden="true" />
                    <span>Sửa SĐT / Gmail</span>
                  </button>
                  <button
                    type="button"
                    disabled={countdown > 0 || loading}
                    onClick={handleResendOtp}
                    className="ttl-login__small ttl-login__small--ghost"
                  >
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                    {countdown > 0 ? <span>Gửi lại sau ({countdown}s)</span> : <span>Gửi lại mã</span>}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={isRegister ? handleRequestOtp : handleLoginSubmit} className="ttl-login__form ttl-portal__form" noValidate>
                {sessionReplacedMsg && (
                  <div role="alert" className="ttl-login__notice ttl-login__notice--warn">
                    <div className="ttl-login__notice-row">
                      <MonitorX size={16} aria-hidden="true" />
                      <span>Phiên đăng nhập đã kết thúc do tài khoản vừa được đăng nhập ở trình duyệt hoặc thiết bị khác.</span>
                    </div>
                  </div>
                )}

                {(isRegister || pending) && (
                  <CompactField
                    label="Họ và tên"
                    icon={User}
                    name="fullName"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                  />
                )}

                {pending && (
                  <CompactField
                    label="Gmail / Email"
                    icon={Mail}
                    type="email"
                    name="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vidu@gmail.com"
                  />
                )}

                <CompactField
                  label={pending ? 'Số điện thoại' : 'Số điện thoại hoặc Gmail'}
                  icon={Phone}
                  name={pending ? 'tel' : 'username'}
                  autoComplete={pending ? 'tel' : 'username'}
                  inputMode={pending ? 'numeric' : 'email'}
                  value={phone}
                  onChange={(e) => {
                    setPhone(pending ? limitPhoneInput(e.target.value) : e.target.value);
                    setNotFoundAccount(false);
                    resetLockHint();
                  }}
                  placeholder={pending ? '0912 345 678' : 'Nhập số điện thoại hoặc Gmail'}
                />

                {!pending && (
                  <CompactField
                    label="Mật khẩu"
                    icon={Lock}
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isRegister ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu'}
                    action={mode === 'login' ? (
                      <button type="button" onClick={() => setShowForgot(true)} className="ttl-login__link cms-touch">
                        Quên mật khẩu?
                      </button>
                    ) : null}
                  >
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="ttl-login__eye"
                      aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                    </button>
                  </CompactField>
                )}

                {error && (
                  <div role="alert" className="ttl-login__notice ttl-login__notice--error">
                    <div className="ttl-login__notice-row">
                      <AlertCircle size={16} aria-hidden="true" />
                      <span>{formatLoginErrorText(error, language, tr)}</span>
                    </div>
                    {mode === 'login' && (
                      <LoginLockStatusBanner
                        className="ttl-lock-note"
                        lockSecondsLeft={lockSecondsLeft}
                        lockDurationSeconds={lockDurationSeconds}
                        remainingAttempts={remainingAttempts}
                        maxAttempts={maxAttempts}
                      />
                    )}
                    {notFoundAccount && mode === 'login' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setOtpStep(false);
                          setError('');
                          setNotFoundAccount(false);
                        }}
                        className="ttl-login__small"
                      >
                        <UserPlus size={16} aria-hidden="true" />
                        Đăng ký tài khoản ngay
                      </button>
                    ) : null}
                  </div>
                )}

                {deviceConflict && (
                  <button type="button" onClick={() => login(true)} className="ttl-login__small ttl-login__small--ghost">
                    Tài khoản mở ở máy khác - đăng nhập tại đây
                  </button>
                )}

                <button
                  type="submit"
                  disabled={loading || (mode === 'login' && !pending && lockSecondsLeft > 0)}
                  className="ttl-login__submit"
                >
                    {mode === 'login' && !pending && lockSecondsLeft > 0
                      ? <Clock size={14} />
                      : isRegister && !pending
                        ? <Sparkles size={14} />
                        : null}
                  <span>
                    {loading
                      ? (isRegister && !pending ? 'Đang gửi mã…' : 'Đang xử lý…')
                      : pending
                        ? 'Hoàn tất hồ sơ'
                        : isRegister
                          ? 'Tạo tài khoản miễn phí'
                          : lockSecondsLeft > 0
                            ? formatRetryButtonText(lockSecondsLeft, language)
                            : 'Đăng nhập'}
                  </span>
                </button>
              </form>
            )}

            <p className="ttl-portal__terms">
              <span>Khi tiếp tục, bạn đồng ý với </span>
              <Link to="/dieu-khoan" className="ttl-login__link">Điều khoản sử dụng</Link>
              <span> &amp; </span>
              <Link to="/bao-mat" className="ttl-login__link">Chính sách bảo mật</Link>
            </p>

            {!isStep && (
              <button type="button" onClick={() => setTryDemoOpen(true)} className="ttl-login__small ttl-login__small--ghost ttl-portal__try-mobile">
                <Sparkles size={16} aria-hidden="true" />
                <span>Thử ngay 3 câu (30s)</span>
              </button>
            )}
          </div>

          {/* Lối vào của học viên đăng ký theo khóa chính thức */}
          <footer className="ttl-login__legal ttl-portal__foot">
            <span>Học viên học theo khóa?</span>
            <a href="/login" className="ttl-login__link ttl-portal__course cms-touch">
              <span>Đã có tài khoản? Đăng nhập ngay</span>
              <CtaArrowBadge size="xs" tone="red" />
            </a>
          </footer>
        </main>

        <ForgotPasswordModal
          open={showForgot}
          initialRole="student"
          lockRole
          onClose={() => setShowForgot(false)}
          onRecovered={(payload) => {
            setShowForgot(false);
            acceptSession(payload);
          }}
          onSwitchToRegister={(val) => {
            setShowForgot(false);
            setMode('register');
            setOtpStep(false);
            setError('');
            setNotFoundAccount(false);
            if (val) setPhone(val);
          }}
        />
      </div>
      <Try30sMiniQuizModal
        open={tryDemoOpen}
        onClose={() => setTryDemoOpen(false)}
        onCompleteToRegister={(summary) => {
          setDemoPendingXp(Number(summary?.earnedXp) || 15);
          setTryDemoOpen(false);
          setMode('register');
          setError('');
          setNotFoundAccount(false);
        }}
      />
    </>
  );
}
