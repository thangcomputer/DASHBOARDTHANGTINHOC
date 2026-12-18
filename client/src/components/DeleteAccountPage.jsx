import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { API_BASE, ensureCsrfToken } from '../services/api';
import { LEGAL_META } from '../../../shared/legal/termsAndPrivacy.mjs';

export default function DeleteAccountPage() {
  const navigate = useNavigate();
  const [role, setRole] = useState('student');
  const [contact, setContact] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    document.title = `Xóa tài khoản | ${LEGAL_META.brandName} · Thắng Tin Học`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  const sendDeletionRequest = async (forceCsrf = false) => {
    const csrfToken = await ensureCsrfToken(forceCsrf);
    const res = await fetch(`${API_BASE}/public/account-deletion-request`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
      },
      body: JSON.stringify({
        role,
        contact: contact.trim(),
        reason: reason.trim(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedContact = contact.trim();
    if (cleanedContact.length < 5) {
      setResult({
        ok: false,
        message: 'Vui lòng nhập số điện thoại hoặc email hợp lệ đã đăng ký.',
      });
      return;
    }

    setSubmitting(true);
    setResult(null);
    try {
      let { res, data } = await sendDeletionRequest(false);
      if (res.status === 403 && data?.code === 'CSRF_INVALID') {
        ({ res, data } = await sendDeletionRequest(true));
      }
      if (!res.ok || data?.success === false) {
        setResult({
          ok: false,
          message: data?.message || 'Không thể tiếp nhận yêu cầu lúc này. Vui lòng thử lại.',
        });
        return;
      }
      setResult({
        ok: true,
        message:
          data?.message ||
          'Nếu thông tin liên hệ khớp với tài khoản đã đăng ký, quản trị viên sẽ xử lý xóa dữ liệu trong vòng 7 ngày làm việc.',
        requestId: data?.requestId || '',
      });
      setContact('');
      setReason('');
    } catch {
      setResult({
        ok: false,
        message: 'Không thể kết nối máy chủ. Vui lòng kiểm tra Internet và thử lại sau.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50/60 hover:text-emerald-800"
            >
              <ArrowLeft size={15} />
              <span>Quay lại</span>
            </button>

            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#15803D] text-white">
                <GraduationCap size={16} />
              </div>
              <div className="leading-tight">
                <p className="text-sm font-bold text-[#0F172A]">{LEGAL_META.brandName}</p>
                <p className="text-[11px] font-medium text-slate-500">{LEGAL_META.operatorName}</p>
              </div>
            </div>
          </div>

          <nav aria-label="Tài liệu pháp lý" className="flex items-center gap-2 text-xs font-semibold">
            <Link
              to="/privacy-policy"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700 transition-colors hover:border-emerald-300 hover:text-[#15803D]"
            >
              Bảo mật
            </Link>
            <Link
              to="/terms-of-service"
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-slate-700 transition-colors hover:border-emerald-300 hover:text-[#15803D]"
            >
              Điều khoản
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-100 bg-gradient-to-br from-rose-50/70 via-white to-slate-50 px-6 py-7 sm:px-10">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
              <Trash2 size={14} />
              <span>Quyền kiểm soát dữ liệu · Thắng Tin Học LMS</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              Xóa tài khoản Thắng Tin Học
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Người dùng có thể xóa tài khoản vĩnh viễn ngay trong ứng dụng di động hoặc gửi yêu cầu xóa dữ liệu qua biểu mẫu công khai dưới đây.
            </p>
          </div>

          <div className="space-y-6 px-6 py-7 sm:px-10">
            <section className="space-y-3">
              <h2 className="text-base font-bold text-[#0F172A]">Hai cách thực hiện</h2>
              <ul className="space-y-2.5 text-sm leading-relaxed text-slate-700">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[#15803D]" />
                  <span>
                    <strong>Cách 1 (Xóa tức thì trong ứng dụng):</strong> Mở ứng dụng Thắng Tin Học → đăng nhập → vào tab{' '}
                    <strong>Hồ sơ</strong> → chọn <strong>Xóa tài khoản vĩnh viễn</strong> → nhập mật khẩu xác nhận.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[#15803D]" />
                  <span>
                    <strong>Cách 2 (Gửi yêu cầu trên web khi đã gỡ ứng dụng):</strong> Điền biểu mẫu bên dưới để bộ phận hỗ trợ xác minh và hoàn tất xóa tài khoản trong vòng{' '}
                    <strong>7 ngày làm việc</strong>.
                  </span>
                </li>
              </ul>
            </section>

            <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50/80 p-4 text-sm leading-relaxed text-rose-900">
              <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-600" />
              <div>
                <strong>Phạm vi dữ liệu được xóa vs lưu giữ:</strong> Hồ sơ cá nhân, ảnh đại diện, phiên đăng nhập, token thông báo đẩy, tin nhắn 1-1 và lịch dạy/học gắn với tài khoản sẽ bị xóa/vô hiệu hóa vĩnh viễn. Hóa đơn và sổ cái thanh toán được giữ lại tối thiểu theo quy định pháp luật về kế toán và tách khỏi định danh đăng nhập.
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6">
              <div>
                <label htmlFor="del-role" className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  Loại tài khoản
                </label>
                <select
                  id="del-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors focus:border-emerald-500"
                >
                  <option value="student">Học viên</option>
                  <option value="teacher">Giảng viên</option>
                </select>
              </div>

              <div>
                <label htmlFor="del-contact" className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  Số điện thoại hoặc Email đăng ký <span className="text-rose-600">*</span>
                </label>
                <input
                  id="del-contact"
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Ví dụ: 09xxxxxxxx hoặc email@domain.com"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors focus:border-emerald-500"
                />
              </div>

              <div>
                <label htmlFor="del-reason" className="mb-1.5 block text-sm font-bold text-[#0F172A]">
                  Lý do (tùy chọn)
                </label>
                <textarea
                  id="del-reason"
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  placeholder="Ghi chú hỗ trợ xóa tài khoản..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors focus:border-emerald-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Trash2 size={15} />
                  <span>{submitting ? 'Đang gửi yêu cầu…' : 'Gửi yêu cầu xóa tài khoản'}</span>
                </button>
              </div>

              {result ? (
                <div
                  role="status"
                  aria-live="polite"
                  className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm font-semibold ${
                    result.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-rose-200 bg-rose-50 text-rose-700'
                  }`}
                >
                  {result.ok ? (
                    <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-600" />
                  )}
                  <div>
                    <p>{result.message}</p>
                    {result.requestId ? (
                      <p className="mt-1 text-xs font-medium text-emerald-700">
                        Mã theo dõi yêu cầu: <span className="font-mono">{result.requestId}</span>
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </form>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
              <div className="text-xs text-slate-500">
                © 2026 {LEGAL_META.brandName} · {LEGAL_META.operatorName}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold">
                <Link
                  to="/privacy-policy"
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 transition-colors hover:border-emerald-300 hover:text-[#15803D]"
                >
                  Chính sách bảo mật
                </Link>
                <Link
                  to="/terms-of-service"
                  className="rounded-lg border border-slate-200 px-3 py-1.5 text-slate-700 transition-colors hover:border-emerald-300 hover:text-[#15803D]"
                >
                  Điều khoản sử dụng
                </Link>
                <Link
                  to="/login"
                  className="rounded-lg bg-[#15803D] px-3.5 py-1.5 text-white transition-colors hover:bg-[#166534]"
                >
                  Đăng nhập học tập
                </Link>
              </div>
            </div>
          </div>
        </article>
      </main>
    </div>
  );
}
