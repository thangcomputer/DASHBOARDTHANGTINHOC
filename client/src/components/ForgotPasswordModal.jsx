import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { API_BASE, ensureCsrfToken } from '../services/api';
import { getDeviceFingerprint } from '../utils/deviceFingerprint';
import { openAdminZalo } from '../utils/adminZaloContact';
import { isValidEmail, isValidVNPhone, normalizePhone } from '../utils/validators';
import NavArrow from './ui/NavArrow';

function resolveContact(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  if (isValidEmail(trimmed)) {
    return { type: 'email', value: trimmed.toLowerCase(), label: 'Gmail' };
  }
  const normalizedPhone = normalizePhone(trimmed);
  if (normalizedPhone && isValidVNPhone(normalizedPhone)) {
    return { type: 'phone', value: normalizedPhone, label: 'SĐT' };
  }
  return null;
}

/**
 * Đặt bên trong khối .ttl-login (dùng màu và kiểu của styles/loginPage.css).
 * Modal Quên mật khẩu qua OTP (Gmail hoặc SĐT SMS).
 * Sau khi xác minh đúng mã 6 số sẽ tạo phiên đăng nhập tạm (mustChangePassword=true)
 * để vào thẳng Web App đặt lại mật khẩu mới.
 */
export default function ForgotPasswordModal({
  open,
  initialRole = 'student',
  lockRole = false,
  onClose,
  onRecovered,
  onSwitchToRegister,
}) {
  const [step, setStep] = useState(1); // 1 = nhập SĐT/Gmail, 2 = nhập mã OTP 6 số
  const [role, setRole] = useState(initialRole);
  const [contactInput, setContactInput] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState('');
  const [notFoundAccount, setNotFoundAccount] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [deliveryMeta, setDeliveryMeta] = useState(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setRole(initialRole);
    setContactInput('');
    setOtp('');
    setError('');
    setNotFoundAccount(false);
    setResendCooldown(0);
    setDeliveryMeta(null);
  }, [initialRole, open]);

  useEffect(() => {
    if (!open || resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => {
      setResendCooldown((sec) => Math.max(0, sec - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [open, resendCooldown]);

  if (!open) return null;

  const parsedContact = resolveContact(contactInput);
  const roleName = role === 'teacher' ? 'Giảng viên' : 'Học viên';

  const requestOtp = async (isResend = false) => {
    if (!parsedContact) {
      setError('Vui lòng nhập số điện thoại Việt Nam (0…) hoặc Gmail hợp lệ');
      return;
    }
    if (isResend) setResending(true);
    else setLoading(true);
    setError('');
    setNotFoundAccount(false);

    try {
      const csrf = await ensureCsrfToken();
      const res = await fetch(`${API_BASE}/auth/forgot-password/request`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
        body: JSON.stringify({
          identifier: parsedContact.value,
          ...(parsedContact.type === 'phone' ? { phone: parsedContact.value } : { email: parsedContact.value }),
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 404 || data.code === 'ACCOUNT_NOT_FOUND') {
          setNotFoundAccount(true);
        }
        setError(data.message || 'Không gửi được mã xác nhận. Vui lòng thử lại.');
        return;
      }

      setDeliveryMeta({
        channel: data.channel || (parsedContact.type === 'email' ? 'email' : 'sms'),
        channelConfigured: data.channelConfigured !== false,
        fallbackToLinkedEmail: Boolean(data.fallbackToLinkedEmail),
        maskedDeliveryTarget: String(data.maskedDeliveryTarget || ''),
        hasLinkedEmail: Boolean(data.hasLinkedEmail),
        emailConfigured: Boolean(data.emailConfigured),
        smsConfigured: Boolean(data.smsConfigured),
      });
      setResendCooldown(Number(data.resendAfterSec || 45));
      setStep(2);
      toast.success(isResend ? 'Đã gửi lại mã xác nhận' : 'Đã tạo yêu cầu mã xác nhận');
    } catch {
      setError('Không thể kết nối đến máy chủ');
    } finally {
      setLoading(false);
      setResending(false);
    }
  };

  const verifyOtpAndEnter = async () => {
    const cleanOtp = String(otp || '').replace(/\D/g, '');
    if (!parsedContact || cleanOtp.length !== 6) {
      setError('Vui lòng nhập đủ 6 chữ số mã xác nhận');
      return;
    }
    setLoading(true);
    setError('');

    try {
      const csrf = await ensureCsrfToken();
      const res = await fetch(`${API_BASE}/auth/forgot-password/verify`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
        },
        body: JSON.stringify({
          identifier: parsedContact.value,
          role,
          otp: cleanOtp,
          deviceFingerprint: getDeviceFingerprint(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.data?.accessToken) {
        setError(data.message || 'Mã xác nhận không đúng hoặc đã hết hạn.');
        return;
      }

      toast.success('Xác thực thành công! Vui lòng đặt lại mật khẩu mới.');
      onRecovered(data.data, role);
    } catch {
      setError('Không thể kết nối đến máy chủ');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ttl-login__overlay">
      <div className="ttl-login__dialog ttl-forgot">
        <div className="ttl-forgot__head">
          <div className="ttl-forgot__title">
            <div className="ttl-forgot__icon">
              <KeyRound size={20} aria-hidden="true" />
            </div>
            <div>
              <h3 className="ttl-forgot__h">Quên mật khẩu</h3>
              <p className="ttl-forgot__sub">
                {step === 1 ? 'Nhận mã xác nhận qua Gmail hoặc SĐT' : 'Nhập mã 6 số để vào đặt mật khẩu mới'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ttl-login__eye"
            aria-label="Đóng"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="ttl-forgot__body">
          {step === 1 ? (
            <>
              {!lockRole ? (
                <div>
                  <label className="ttl-login__label">Vai trò tài khoản</label>
                  <div className="ttl-login__roles ttl-forgot__roles">
                    <button
                      type="button"
                      onClick={() => { setRole('student'); setError(''); setNotFoundAccount(false); }}
                      aria-pressed={role === 'student'}
                      className="ttl-login__role"
                    >
                      Học viên
                    </button>
                    <button
                      type="button"
                      onClick={() => { setRole('teacher'); setError(''); setNotFoundAccount(false); }}
                      aria-pressed={role === 'teacher'}
                      className="ttl-login__role"
                    >
                      Giảng viên
                    </button>
                  </div>
                </div>
              ) : null}

              <div>
                <label htmlFor="forgot-identifier" className="ttl-login__label">
                  Số điện thoại hoặc Gmail đăng ký
                </label>
                <div className="ttl-login__field ttl-forgot__field">
                  {parsedContact?.type === 'email' ? (
                    <Mail size={16} />
                  ) : (
                    <Phone size={16} />
                  )}
                  <input
                    id="forgot-identifier"
                    type="text"
                    inputMode="email"
                    autoComplete="username"
                    value={contactInput}
                    onChange={(e) => { setContactInput(e.target.value); setError(''); setNotFoundAccount(false); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') void requestOtp(false); }}
                    className="ttl-login__input"
                    placeholder="0912345678 hoặc ten@gmail.com"
                  />
                </div>
              </div>

              {parsedContact ? (
                <div className="ttl-forgot__info">
                  <p>Kênh nhận mã xác nhận</p>
                  <p className="ttl-forgot__strong">
                    {`${roleName} · ${parsedContact.type === 'email' ? 'Gửi qua Gmail' : 'Gửi qua tin nhắn SĐT'}: ${parsedContact.value}`}
                  </p>
                </div>
              ) : (
                <div className="ttl-forgot__info">
                  <p>
                    Nhập Gmail hoặc Số điện thoại đã đăng ký để nhận mã xác nhận 6 số.
                  </p>
                </div>
              )}

              {error ? (
                <div className="ttl-login__notice ttl-login__notice--error">
                  <div className="flex items-center gap-2">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                  {notFoundAccount && role === 'student' ? (
                    <button
                      type="button"
                      onClick={() => {
                        const val = parsedContact?.value || contactInput.trim();
                        if (typeof onSwitchToRegister === 'function') {
                          onSwitchToRegister(val);
                        } else {
                          window.location.assign(`/DANGNHAPMIENPHI?mode=register${val ? `&contact=${encodeURIComponent(val)}` : ''}`);
                        }
                      }}
                      className="ttl-login__small"
                    >
                      <UserPlus size={14} />
                      Đăng ký tài khoản ngay
                      <ArrowRight size={14} />
                    </button>
                  ) : null}
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => { void requestOtp(false); }}
                disabled={loading || !parsedContact}
                className="ttl-login__submit"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    Gửi mã xác nhận
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <div className="ttl-forgot__info">
                <p>
                  Tài khoản {roleName} · <span className="ttl-forgot__strong">{parsedContact?.value}</span>
                </p>
                {deliveryMeta?.channelConfigured ? (
                  <p>
                    {deliveryMeta.fallbackToLinkedEmail
                      ? `Mã xác nhận 6 số đã được gửi về Gmail liên kết (${deliveryMeta.maskedDeliveryTarget || 'Gmail tài khoản'}). Kiểm tra Hộp thư đến hoặc Spam (hiệu lực 5 phút).`
                      : deliveryMeta.channel === 'email'
                        ? 'Mã xác nhận 6 số đã được gửi tới Gmail (kiểm tra Hộp thư đến hoặc Spam). Hiệu lực 5 phút.'
                        : 'Mã xác nhận 6 số đã được gửi về tin nhắn điện thoại của bạn. Hiệu lực 5 phút.'}
                  </p>
                ) : (
                  <p className="ttl-forgot__warn">
                    {deliveryMeta?.channel === 'email'
                      ? 'Hệ thống tạm thời chưa gửi được email xác nhận tự động. Vui lòng thử lại sau hoặc liên hệ bộ phận hỗ trợ bên dưới.'
                      : 'Hệ thống tạm thời chưa gửi được tin nhắn SMS tự động. Hãy thử nhập Gmail đã đăng ký hoặc liên hệ bộ phận hỗ trợ bên dưới.'}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="forgot-otp-input" className="ttl-login__label">
                  Mã xác nhận 6 chữ số
                </label>
                <input
                  id="forgot-otp-input"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => { setOtp(e.target.value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') void verifyOtpAndEnter(); }}
                  placeholder="• • • • • •"
                  className="ttl-forgot__otp"
                />
              </div>

              {error ? (
                <div className="ttl-login__notice ttl-login__notice--error ttl-forgot__err">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{error}</span>
                </div>
              ) : null}

              <button
                type="button"
                onClick={() => { void verifyOtpAndEnter(); }}
                disabled={loading || otp.length !== 6}
                className="ttl-login__submit"
              >
                {loading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <ShieldCheck size={16} />
                    Xác nhận mã &amp; Đặt mật khẩu mới
                  </>
                )}
              </button>

              <div className="ttl-login__actions ttl-forgot__actions">
                <button
                  type="button"
                  onClick={() => { setStep(1); setOtp(''); setError(''); }}
                  className="ttl-login__small ttl-login__small--ghost"
                >
                  <NavArrow size={14} direction="back" />
                  Đổi SĐT / Gmail
                </button>
                <button
                  type="button"
                  onClick={() => { void requestOtp(true); }}
                  disabled={resending || resendCooldown > 0}
                  className="ttl-login__small ttl-login__small--ghost"
                >
                  <RefreshCw size={13} className={resending ? 'animate-spin' : ''} />
                  {resendCooldown > 0 ? `Gửi lại (${resendCooldown}s)` : 'Gửi lại mã'}
                </button>
              </div>
            </>
          )}

          <div className="ttl-forgot__foot">
            <button
              type="button"
              onClick={() => openAdminZalo('[GiaSuTinHoc24h] Hỗ trợ khôi phục mật khẩu')}
              className="ttl-login__link ttl-forgot__help"
            >
              <MessageCircle size={13} />
              Cần Admin hỗ trợ? Chat Zalo Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
