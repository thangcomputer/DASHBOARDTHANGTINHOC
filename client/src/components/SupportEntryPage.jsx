import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Bot,
  Headphones,
  Mail,
  MessageCircle,
  Phone,
  Clock,
  Sparkles,
  Users,
  HelpCircle,
  ArrowRight,
  Scale,
  ShieldCheck,
  Calendar,
  BookOpen,
  Award,
  Loader2,
} from 'lucide-react';
import AiRobotAvatar from './ui/AiRobotAvatar';
import { TEACHER_WELCOME_CHIPS, STUDENT_WELCOME_CHIPS } from '../utils/aiSupport';
import { messagesAPI } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { useLanguage } from '../context/LanguageContext';
import { findDesignatedSupportAgent } from '../utils/supportPresence';
import { resolveAvatarUrl } from '../utils/defaultAvatars';
import { dewClass } from '../utils/giaSuTinHoc24hTheme';

const TEACHER_FAQS = [
  {
    q: 'Tạo hoặc đổi lịch dạy?',
    a: 'Mở "Lịch dạy & điểm danh", chọn ca cần sửa hoặc nhấn "+ Thêm ca dạy", rồi lưu lịch.',
    icon: Calendar,
  },
  {
    q: 'Gửi yêu cầu điểm danh bù?',
    a: 'Mở ca học, chọn "Yêu cầu điểm danh bù" và ghi lý do để quản trị viên xem xét.',
    icon: ShieldCheck,
  },
  {
    q: 'Xem bảng kê lương ở đâu?',
    a: 'Mở mục "Tài chính" để xem buổi dạy, thù lao và lịch sử chi trả.',
    icon: Award,
  },
  {
    q: 'Học viên không vào được phòng học?',
    a: 'Kiểm tra link Google Meet trong ca dạy hoặc nhắn học viên qua "Hộp thư".',
    icon: BookOpen,
  },
];

const STUDENT_FAQS = [
  {
    q: 'Không vào được phòng học?',
    a: 'Kiểm tra mạng và tài khoản Google. Nếu vẫn lỗi, nhắn giảng viên hoặc chuyên viên hỗ trợ.',
    icon: Calendar,
  },
  {
    q: 'Nộp bài và xem kết quả?',
    a: 'Mở "Bài tập và tài nguyên", chọn bài để nộp hoặc xem nhận xét.',
    icon: BookOpen,
  },
  {
    q: 'Xin nghỉ hoặc học bù?',
    a: 'Nhắn giảng viên trước buổi học để được hỗ trợ sắp lịch.',
    icon: ShieldCheck,
  },
  {
    q: 'Đổi mật khẩu hoặc PIN?',
    a: 'Mở "Hồ sơ" để đổi mật khẩu hoặc cập nhật mã PIN.',
    icon: Award,
  },
];

export default function SupportEntryPage() {
  const { t } = useLanguage();
  const [openFaqIndex, setOpenFaqIndex] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loadingAgent, setLoadingAgent] = useState(true);
  const { onlineUsers, onContactListUpdated } = useSocket();

  const isTeacher = (() => {
    try {
      if (typeof window !== 'undefined' && (
        window.location.pathname.startsWith('/teacher')
        || localStorage.getItem('teacher_token')
        || localStorage.getItem('teacher_user')
      )) return true;
    } catch {
      /* ignore */
    }
    return false;
  })();

  const loadSupportContacts = useCallback(async (isCancelled = () => false) => {
    try {
      const res = await messagesAPI.getContacts();
      if (!isCancelled()) {
        setContacts(res?.success && Array.isArray(res.data) ? res.data : []);
      }
    } catch {
      if (!isCancelled()) setContacts([]);
    } finally {
      if (!isCancelled()) setLoadingAgent(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const isCancelled = () => cancelled;
    void loadSupportContacts(isCancelled);
    const unsub = onContactListUpdated ? onContactListUpdated(() => {
      void loadSupportContacts(isCancelled);
    }) : null;
    return () => {
      cancelled = true;
      if (typeof unsub === 'function') unsub();
    };
  }, [loadSupportContacts, onContactListUpdated]);

  const designatedAgent = useMemo(
    () => findDesignatedSupportAgent(contacts, onlineUsers),
    [contacts, onlineUsers],
  );

  const chooseSupport = (mode, prompt = '', contact = null) => {
    window.dispatchEvent(new CustomEvent('cms:open-support-choice', { detail: { mode, prompt, contact } }));
  };

  // Đến từ nút "Hỏi nhân viên trực tiếp": mở luôn khung chat khi đã biết chuyên viên.
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!location.state?.openStaffChat || !designatedAgent) return;
    navigate(location.pathname, { replace: true, state: null });
    chooseSupport('staff', '', designatedAgent);
  }, [location, navigate, designatedAgent]);

  const toggleFaq = (index) => {
    setOpenFaqIndex((prev) => (prev === index ? null : index));
  };

  const welcomeChips = isTeacher ? TEACHER_WELCOME_CHIPS : STUDENT_WELCOME_CHIPS;
  const faqs = isTeacher ? TEACHER_FAQS : STUDENT_FAQS;

  return (
    <div className="mx-auto w-full max-w-5xl lg:max-w-none pt-4 pb-12 px-3 sm:px-6 lg:px-0 lg:py-0 space-y-6">
      {/* ─── Hero Header ─── */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs relative overflow-hidden transition-all">
        <div className="relative z-10 flex items-center justify-center gap-4 text-center">
          <div className="w-14 h-14 shrink-0 rounded-2xl flex items-center justify-center shadow-xs bg-red-600 text-white">
            <Headphones size={28} strokeWidth={2.2} />
          </div>
          <div className="min-w-0 text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold mb-1.5 bg-slate-50 border border-slate-200 text-slate-700">
              <span className="w-2 h-2 rounded-full animate-ping bg-emerald-500" />
              Hỗ trợ Tin học 24/7
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Trung tâm hỗ trợ
            </h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl leading-relaxed">
              Chọn AI hoặc chuyên viên để được hỗ trợ.
            </p>
          </div>
        </div>
      </section>

      {/* ─── 2 Main Support Channels ─── */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Card 1: Trợ lý AI */}
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <AiRobotAvatar size={48} roundedClass="rounded-full" ringClass="border border-slate-100 shadow-xs overflow-hidden bg-transparent" />
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    AI Tin Học
                  </h2>
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    Trực tuyến 24/7
                  </span>
                </div>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              {t(
                'Giải thích kiến thức Tin học, gợi ý cách làm bài và hướng dẫn sử dụng các tính năng trong ứng dụng.',
                'Get IT concepts explained, ideas for solving assignments, and guidance on using app features.',
              )}
            </p>

            {/* Quick Prompt Chips */}
            <div className="mb-5">
              <p className="text-xs font-bold text-slate-500 mb-2 flex items-center gap-1.5">
                <Sparkles size={13} className="text-amber-500" />
                Gợi ý nhanh
              </p>
              <div className="flex flex-wrap gap-1.5">
                {welcomeChips.slice(0, 2).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => chooseSupport('ai', chip.label)}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-900 transition cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    <ArrowRight size={11} className="opacity-50" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => chooseSupport('ai')}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-red-600 hover:bg-red-700 px-5 py-3 text-sm font-black text-white shadow-sm transition cursor-pointer"
          >
            <Bot size={18} strokeWidth={2.4} />
            <span>Hỏi AI</span>
          </button>
        </div>

        {/* Card 2: Chuyên viên Hỗ trợ Trực tiếp */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs transition-all flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                {designatedAgent ? (
                  <div className="relative shrink-0">
                    <img
                      src={resolveAvatarUrl({ ...designatedAgent, role: 'support' })}
                      alt={designatedAgent.name}
                      className="w-12 h-12 rounded-2xl object-cover border border-blue-200 bg-blue-50"
                    />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${
                        designatedAgent.online ? 'bg-emerald-500' : 'bg-slate-400'
                      }`}
                    />
                  </div>
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center shrink-0">
                    <Users size={26} strokeWidth={2.2} />
                  </div>
                )}
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                  <h2
                    className="min-w-0 truncate text-base font-extrabold text-slate-900"
                    title={designatedAgent?.name || undefined}
                  >
                    {designatedAgent?.name || t('Chuyên viên hỗ trợ', 'Support specialist')}
                  </h2>
                  {designatedAgent ? (
                    <span className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      designatedAgent.online
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${designatedAgent.online ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                      {designatedAgent.online ? 'Trực tuyến' : 'Ngoại tuyến'}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {loadingAgent ? (
              <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-slate-500">
                <Loader2 size={14} className="animate-spin text-blue-600 shrink-0" />
                <span>Đang tải...</span>
              </div>
            ) : null}

            <p className="mb-4 text-sm text-slate-600 leading-relaxed">
              {t(
                'Tư vấn lộ trình học, hỗ trợ tài khoản và khóa học, đồng hành xử lý các vấn đề cần trao đổi trực tiếp.',
                'Get advice on your learning path, help with your account or courses, and personal support for issues that need a specialist.',
              )}
            </p>

          </div>

          <button
            type="button"
            disabled={!designatedAgent}
            onClick={() => chooseSupport('staff', '', designatedAgent)}
            className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold transition-all ${
              designatedAgent
                ? 'bg-white border-2 border-blue-500 text-blue-700 hover:bg-blue-50 shadow-xs cursor-pointer'
                : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            <MessageCircle size={18} strokeWidth={2.4} />
            <span className="truncate">
              {designatedAgent ? 'Nhắn chuyên viên' : 'Chưa có chuyên viên'}
            </span>
          </button>
        </div>
      </section>

      {/* ─── Quick contacts ─── */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
        <a
          href="tel:0984623486"
          className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center gap-3 hover:bg-slate-50 transition"
        >
          <span className="w-9 h-9 rounded-lg bg-white text-slate-700 flex items-center justify-center shrink-0">
            <Phone size={18} />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold text-slate-500">Hotline / Zalo</span>
            <span className="block text-sm font-extrabold text-slate-800">0984 623 486</span>
          </span>
        </a>

        <a
          href="mailto:support@giasutinhoc24h.com"
          className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center gap-3 hover:bg-slate-50 transition"
        >
          <span className="w-9 h-9 rounded-lg bg-white text-slate-700 flex items-center justify-center shrink-0">
            <Mail size={18} />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold text-slate-500">Email hỗ trợ</span>
            <span className="block text-sm font-extrabold text-slate-800 truncate">support@giasutinhoc24h.com</span>
          </span>
        </a>

        <div className="sm:col-span-2 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs font-semibold text-slate-500">
          <Clock size={15} />
          <span>08:00 – 21:30 hàng ngày</span>
        </div>
      </section>

      {/* ─── Frequently Asked Questions (FAQ) ─── */}
      <section className="rounded-3xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex items-center gap-2.5 mb-4 pb-3 border-b border-slate-100">
          <HelpCircle size={22} className="text-slate-700" />
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
            Câu hỏi thường gặp
          </h2>
        </div>

        <div className="space-y-2">
          {faqs.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            const Icon = faq.icon;
            return (
              <div
                key={faq.q}
                className="rounded-2xl border border-slate-200 overflow-hidden transition-colors"
              >
                <button
                  type="button"
                  onClick={() => toggleFaq(idx)}
                  className="w-full flex items-center justify-between gap-3 p-3 text-left font-bold text-slate-800 hover:bg-slate-50 transition cursor-pointer"
                  aria-expanded={isOpen}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                      <Icon size={16} />
                    </span>
                    <span className="text-sm sm:text-base font-bold text-slate-800">
                      {faq.q}
                    </span>
                  </span>
                  <ChevronDown
                    size={18}
                    className={`text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180 text-slate-700' : ''
                      }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 text-sm text-slate-600 leading-relaxed border-t border-slate-100 bg-slate-50/50">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ─── Điều khoản & Bảo mật ─── */}
      <section className={dewClass(
        'dew-card p-3 sm:p-4 flex flex-wrap items-center justify-between gap-2',
        'rounded-3xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm flex flex-wrap items-center justify-between gap-2',
      )}>
        <p className="text-sm font-extrabold text-slate-900">{t('Điều khoản & quyền riêng tư', 'Terms & privacy')}</p>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:shrink-0">
          <Link
            to="/dieu-khoan"
            className="inline-flex min-w-0 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] leading-4 whitespace-nowrap font-bold text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 transition"
          >
            <Scale size={14} />
            <span>{t('Điều khoản sử dụng', 'Terms of Use')}</span>
          </Link>
          <Link
            to="/bao-mat"
            className="inline-flex min-w-0 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] leading-4 whitespace-nowrap font-bold text-slate-800 hover:bg-slate-50 transition"
          >
            <ShieldCheck size={14} />
            <span>{t('Chính sách bảo mật', 'Privacy Policy')}</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
