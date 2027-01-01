import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Eye, EyeOff, AlertCircle, BookOpen, Lock, User, MonitorX, UserPlus, Award, Headphones, Clock,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { setTokens, clearOtherRoleSessions, ensureCsrfToken, getWebSettingsCached, API_BASE, SOCKET_BASE } from '../services/api';
import { unlockAudio } from '../utils/sound';
import NavArrow from './ui/NavArrow';
import { getDeviceAuthFields, rememberDeviceSecret } from '../utils/deviceFingerprint';
import { isValidEmail, isValidVNPhone, normalizePhone } from '../utils/validators';
import ForgotPasswordModal from './ForgotPasswordModal';
import LanguageSwitcher from './LanguageSwitcher';
import { useLanguage } from '../context/LanguageContext';
import { formatLoginErrorText, formatRetryButtonText, useLoginLockCountdown } from '../hooks/useLoginLockCountdown';
import { LoginLockStatusBanner } from './ui/LoginLockNotice';
import { keepPhrases } from '../utils/keepPhrases';
import BlinkingMascot from './ui/BlinkingMascot';
import '../styles/loginPage.css';

const LOGIN_HIGHLIGHTS = [
  { label: 'Học mọi lúc', desc: 'Lộ trình 1-1 & Video', icon: BookOpen },
  { label: 'Thi chứng nhận', desc: 'Chuẩn MOS / IC3', icon: Award },
  { label: 'Hỗ trợ tận tâm', desc: 'Giảng viên đồng hành', icon: Headphones },
];

const LOGIN_GREETINGS = {
  student: {
    title: 'Học tiếp cùng mình nhé',
    text: 'Tiếp tục lộ trình Tin học và MOS của bạn.',
    mascot: 'graduation',
  },
  teacher: {
    title: 'Xin chào thầy cô',
    text: 'Đăng nhập để vào lớp và theo dõi học viên.',
    mascot: 'coder',
  },
};

const LoginPage = ({ onLogin }) => {
  const { language, tr } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [role, setRole] = useState('student');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notFoundError, setNotFoundError] = useState(false);
  const [reEnrollError, setReEnrollError] = useState(false);
  const [deviceConflict, setDeviceConflict] = useState(false); // cảnh báo máy khác
  const pendingLoginRef = useRef(null); // lưu payload để force login
  const [dynamicLogo, setDynamicLogo] = useState('');
  const {
    lockSecondsLeft,
    lockDurationSeconds,
    remainingAttempts,
    maxAttempts,
    applyLoginFailure,
    resetLockHint,
  } = useLoginLockCountdown();

  // Hiển thị thông báo nếu bị đăng xuất do không hoạt động hoặc do nơi khác đăng nhập
  const urlMsg = new URLSearchParams(location.search).get('msg');
  const inactivityMsg = urlMsg === 'inactivity';
  const sessionReplacedMsg = urlMsg === 'session_replaced';


  // ── Forgot Password State ──
  const [showForgot, setShowForgot] = useState(false);
  const [forgotRole, setForgotRole] = useState('student');

  const API = SOCKET_BASE;

  useEffect(() => {
    getWebSettingsCached()
      .then(res => {
        if (res.success && res.data?.logoUrl) {
          const url = res.data.logoUrl;
          setDynamicLogo(url.startsWith('http') ? url : `${API}${url}`);
        }
      }).catch(() => { });
  }, [API]);

  const doLogin = async (forceDevice = false) => {
    setLoading(true); setError(null); setNotFoundError(false); setReEnrollError(false);
    const rawContact = String(phone || '').trim();
    const normalized = normalizePhone(rawContact);
    const trimmedEmail = rawContact.toLowerCase();
    const isPhoneOk = Boolean(normalized && isValidVNPhone(normalized));
    const isEmailOk = isValidEmail(trimmedEmail);
    if (!isPhoneOk && !isEmailOk) {
      setError('Số điện thoại hoặc Gmail không hợp lệ'); setLoading(false); return;
    }
    const id = isPhoneOk ? normalized : trimmedEmail;
    try {
      const deviceScope = { role, identifier: id };
      const deviceAuth = getDeviceAuthFields(deviceScope);
      const csrf = await ensureCsrfToken();
      const response = await fetch(`${API_BASE}/auth/login/public`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
        body: JSON.stringify({ identifier: id, phone: id, password, role, force: forceDevice, ...deviceAuth }),
      });
      const data = await response.json();
      if (data.code === 'DEVICE_NOT_REGISTERED_LIMIT_REACHED' || data.code === 'DEVICE_PROOF_INVALID' || data.code === 'DEVICE_KEY_REQUIRED') {
        setError(data.message || 'Không xác minh được thiết bị đã đăng ký.');
        toast.error(data.title || 'Không xác minh được thiết bị');
        return;
      }
      if (response.status === 409 && data.code === 'DEVICE_CONFLICT') {
        // Tài khoản đang dùng ở máy khác → hiện cảnh báo
        pendingLoginRef.current = { phone, password, role };
        setDeviceConflict(true);
        return;
      }
      if (data.success) {
        resetLockHint();
        rememberDeviceSecret(data.data?.deviceSecret, deviceScope);
        setDeviceConflict(false);
        const user = data.data.user ? { ...data.data.user } : { ...data.data };
        const accessToken = data.data.accessToken || user.accessToken;
        const refreshToken = data.data.refreshToken || user.refreshToken;

        user.accessToken = accessToken;
        user.token = accessToken; // Ensure compatibility with SocketProvider
        user.refreshToken = refreshToken;

        if (!user.id && user._id) user.id = user._id;
        clearOtherRoleSessions(role);
        localStorage.setItem(`${role}_user`, JSON.stringify(user));
        setTokens(accessToken, refreshToken, role);
        unlockAudio();
        onLogin(user);
        toast.success(`Chào mừng ${role === 'teacher' ? 'Giảng viên' : 'Học viên'}: ${user.name}!`);
        const teacherHome = role === 'teacher'
          && String(user.status || '').toLowerCase() !== 'active'
          ? '/teacher/test'
          : role === 'teacher'
            ? '/teacher'
            : '/student';
        navigate(teacherHome);
      } else if (data.code === 'NEEDS_RE_ENROLL' || data.redirect === '/dangkykhoahoc') {
        const p = String(data.phone || phone || '').trim();
        setReEnrollError(true);
        setError(data.message || 'Bạn cần đăng ký và thanh toán khóa học mới để đăng nhập.');
        const q = new URLSearchParams({ reEnroll: '1' });
        if (p) q.set('phone', p);
        // Cho HV bấm ngay sang form đăng ký
        setTimeout(() => navigate(`/dangkykhoahoc?${q.toString()}`), 600);
      } else if (response.status === 404 || data.code === 'ACCOUNT_NOT_FOUND') {
        resetLockHint();
        setNotFoundError(true);
        setError(data.message || 'Tài khoản không tồn tại. Vui lòng đăng ký tài khoản mới.');
      } else {
        applyLoginFailure(response.status, data);
        setError(data.message || 'Số điện thoại/Gmail hoặc mật khẩu không đúng');
      }
    } catch { setError('Không thể kết nối đến máy chủ'); }
    finally { setLoading(false); }
  };

  const handleLogin = (e) => { e.preventDefault(); doLogin(false); };
  const handleForceLogin = () => { setDeviceConflict(false); doLogin(true); };

  const handleRecoveredSession = (payload, recoveredRole) => {
    const activeRole = recoveredRole === 'teacher' ? 'teacher' : 'student';
    const user = payload.user ? { ...payload.user } : { ...payload };
    const accessToken = payload.accessToken || user.accessToken;
    const refreshToken = payload.refreshToken || user.refreshToken;
    user.accessToken = accessToken;
    user.token = accessToken;
    user.refreshToken = refreshToken;
    if (!user.id && user._id) user.id = user._id;
    clearOtherRoleSessions(activeRole);
    localStorage.setItem(`${activeRole}_user`, JSON.stringify(user));
    setTokens(accessToken, refreshToken, activeRole);
    unlockAudio();
    setShowForgot(false);
    onLogin(user);
    const teacherHome = activeRole === 'teacher'
      && String(user.status || '').toLowerCase() !== 'active'
      ? '/teacher/test'
      : activeRole === 'teacher'
        ? '/teacher'
        : '/student';
    navigate(teacherHome);
  };

  const greeting = LOGIN_GREETINGS[role];

  const switchRole = (nextRole) => {
    setRole(nextRole);
    resetLockHint();
    setError(null);
    setNotFoundError(false);
    setReEnrollError(false);
  };

  return (
    <div className="ttl-login font-sans">
      <div className="ttl-login__lang">
        <LanguageSwitcher variant="pill" theme="light" showIcon={false} />
      </div>

      <section className="ttl-login__hero">
        <div className="ttl-login__circle" aria-hidden="true" />
        <div className="ttl-login__logo">
          <img
            src={dynamicLogo || "/logo-thang-tin-hoc.svg"}
            alt="Thắng Tin Học"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/logo-thang-tin-hoc.svg';
            }}
          />
        </div>

        {/* Điện thoại: lời chào ngắn. Máy tính: phần giới thiệu trung tâm. */}
        <div className="ttl-login__greeting">
          <p className="ttl-login__greeting-title">{keepPhrases(tr(greeting.title))}</p>
          <p className="ttl-login__greeting-text">{tr(greeting.text)}</p>
        </div>
        <div className="ttl-login__pitch">
          <p className="ttl-login__pitch-title">{keepPhrases(tr('Nền tảng học tin học văn phòng chuyên nghiệp'))}</p>
          <p className="ttl-login__pitch-text">
            {tr('Tổ chức đào tạo, luyện thi và cấp chứng nhận tin học văn phòng thực chiến với lộ trình cá nhân hóa.')}
          </p>
          <ul className="ttl-login__points">
            {LOGIN_HIGHLIGHTS.map((item) => (
              <li key={item.label}>
                <i aria-hidden="true"><item.icon size={21} /></i>
                <span><b>{tr(item.label)}</b><small>{tr(item.desc)}</small></span>
              </li>
            ))}
          </ul>
        </div>
        <BlinkingMascot id={greeting.mascot} />
      </section>

      <main className="ttl-login__panel">
        <div className="ttl-login__box">
          <div className="ttl-login__heading">
            <h1>{tr('Đăng nhập tài khoản')}</h1>
            <p>{tr('Chào mừng trở lại! Vui lòng nhập thông tin của bạn.')}</p>
          </div>

          <div className="ttl-login__roles" role="tablist" aria-label={tr('Chọn vai trò đăng nhập')}>
            {[
              { value: 'student', label: tr('Học viên') },
              { value: 'teacher', label: tr('Giảng viên') },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={role === item.value}
                onClick={() => switchRole(item.value)}
                className="ttl-login__role"
              >
                {item.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleLogin} className="ttl-login__form" noValidate>
            {inactivityMsg && (
              <div role="status" className="ttl-login__notice ttl-login__notice--warn">
                <div className="ttl-login__notice-row">
                  <Clock size={16} aria-hidden="true" />
                  <span>Phiên làm việc đã hết hạn do không hoạt động. Vui lòng đăng nhập lại.</span>
                </div>
              </div>
            )}
            {sessionReplacedMsg && (
              <div role="alert" className="ttl-login__notice ttl-login__notice--warn">
                <div className="ttl-login__notice-row">
                  <MonitorX size={16} aria-hidden="true" />
                  <span>Phiên đăng nhập đã kết thúc do tài khoản vừa được đăng nhập ở trình duyệt hoặc thiết bị khác.</span>
                </div>
              </div>
            )}
            {error && (
              <div role="alert" className="ttl-login__notice ttl-login__notice--error">
                <div className="ttl-login__notice-row">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{formatLoginErrorText(error, language, tr)}</span>
                </div>
                <LoginLockStatusBanner
                  className="ttl-lock-note"
                  lockSecondsLeft={lockSecondsLeft}
                  lockDurationSeconds={lockDurationSeconds}
                  remainingAttempts={remainingAttempts}
                  maxAttempts={maxAttempts}
                />
                {notFoundError && role === 'student' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const contactVal = String(phone || '').trim();
                      navigate(`/DANGNHAPMIENPHI?mode=register${contactVal ? `&contact=${encodeURIComponent(contactVal)}` : ''}`);
                    }}
                    className="ttl-login__small"
                  >
                    <UserPlus size={16} aria-hidden="true" />
                    Đăng ký tài khoản ngay
                  </button>
                ) : reEnrollError && (
                  <button
                    type="button"
                    onClick={() => {
                      const q = new URLSearchParams({ reEnroll: '1' });
                      if (phone) q.set('phone', normalizePhone(phone) || phone);
                      navigate(`/dangkykhoahoc?${q.toString()}`);
                    }}
                    className="ttl-login__small"
                  >
                    Đăng ký / thanh toán khóa học
                  </button>
                )}
              </div>
            )}

            <div>
              <div className="ttl-login__label-row">
                <label htmlFor="login-identifier" className="ttl-login__label">Số điện thoại hoặc Gmail</label>
              </div>
              <div className="ttl-login__field">
                <User size={18} aria-hidden="true" />
                <input id="login-identifier" type="text" inputMode="email" required value={phone} onChange={(e) => { setPhone(e.target.value); setNotFoundError(false); resetLockHint(); }} autoComplete="username"
                  className="ttl-login__input"
                  placeholder={tr('Nhập số điện thoại hoặc Gmail')} />
              </div>
            </div>
            <div>
              <div className="ttl-login__label-row">
                <label htmlFor="login-password" className="ttl-login__label">Mật khẩu</label>
                <button type="button" onClick={() => { setShowForgot(true); setForgotRole(role); }} className="ttl-login__link cms-touch">
                  Quên mật khẩu?
                </button>
              </div>
              <div className="ttl-login__field">
                <Lock size={18} aria-hidden="true" />
                <input id="login-password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password"
                  className="ttl-login__input"
                  placeholder={tr('Nhập mật khẩu')} />
                <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} className="ttl-login__eye">
                  {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading || lockSecondsLeft > 0} className="ttl-login__submit">
              {loading
                ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" role="status" aria-label={tr('Đang đăng nhập')} />
                : lockSecondsLeft > 0
                  ? <><Clock size={17} aria-hidden="true" /><span>{formatRetryButtonText(lockSecondsLeft, language)}</span></>
                  : tr('Đăng nhập')}
            </button>
          </form>

          {/* Giữ sẵn chiều cao để form không nhảy khi đổi vai trò */}
          <div className="ttl-login__register">
            {role === 'student' && (
              <>
                <span>Chưa có tài khoản? </span>
                <Link to="/DANGNHAPMIENPHI?mode=register" className="ttl-login__link cms-touch">Đăng ký học thử miễn phí</Link>
              </>
            )}
          </div>
        </div>

        <footer className="ttl-login__legal">
          <span>{tr('Hỗ trợ kỹ thuật:')} <b>0984 623 486</b></span>
          <Link to="/dieu-khoan" className="cms-touch">Điều khoản sử dụng</Link>
          <Link to="/bao-mat" className="cms-touch">Chính sách bảo mật</Link>
        </footer>
      </main>

      {/* ═══ MODAL: QUÊN MẬT KHẨU QUA OTP EMAIL / SMS ═══ */}
      <ForgotPasswordModal
        open={showForgot}
        initialRole={forgotRole}
        onClose={() => setShowForgot(false)}
        onRecovered={handleRecoveredSession}
        onSwitchToRegister={(val) => {
          setShowForgot(false);
          navigate(`/DANGNHAPMIENPHI?mode=register${val ? `&contact=${encodeURIComponent(val)}` : ''}`);
        }}
      />

      {/* ═══ DIALOG: CẢNH BÁO THIẾT BỊ KHÁC ═══ */}
      {deviceConflict && (
        <div className="ttl-login__overlay">
          <div className="ttl-login__dialog" role="alertdialog" aria-modal="true" aria-labelledby="device-conflict-title">
            <h2 id="device-conflict-title">Phát hiện đăng nhập khác</h2>
            <p>Tài khoản <strong>{phone}</strong> hiện đang đăng nhập trên một máy tính khác.</p>
            <p>Nếu bạn tiếp tục, phiên đăng nhập trên máy kia sẽ bị đăng xuất ngay lập tức.</p>
            <div className="ttl-login__actions">
              <button
                type="button"
                onClick={() => { setDeviceConflict(false); pendingLoginRef.current = null; }}
                className="ttl-login__small ttl-login__small--ghost"
              >
                Hủy bỏ
              </button>
              <button type="button" onClick={handleForceLogin} disabled={loading} className="ttl-login__small">
                Đăng nhập, đăng xuất máy kia
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LoginPage;
