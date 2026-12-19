import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  Lock,
  MessageSquare,
  Newspaper,
  Sparkles,
} from 'lucide-react';
import { useData } from '../../../context/DataContext';
import { hasRealCourseEnrollment } from '../../../utils/enrollments';
import {
  readStudentSession,
  isFreePortalLocked,
  resolveStudentSession,
  isStudentSchedulesApiBlocked,
} from '../../../utils/freePortalSession';
import { useStudentSubscription } from '../subscription/subscriptionContext';

export { isFreePortalLocked, resolveStudentSession, isStudentSchedulesApiBlocked };
export const FREE_HIDDEN_KEYS = new Set(['news', 'evaluation', 'center-info', 'lesson-practice']);

export function useFreePortalLock(session) {
  const [stored, setStored] = useState(readStudentSession);
  const [unlockOverride, setUnlockOverride] = useState(null);
  const subCtx = useStudentSubscription();
  const sub = subCtx?.subscription;
  const subUnlocked = Boolean(
    sub && (
      sub.hasOwnedClass
      || sub.state === 'course'
      || sub.state === 'active'
      || sub.state === 'expiring'
      || sub.meetLifetime
    ),
  );
  useEffect(() => {
    const onUnlock = () => {
      setUnlockOverride(true);
      setStored(readStudentSession());
    };
    const onLock = () => {
      setUnlockOverride(false);
      setStored(readStudentSession());
    };
    const onSubUpdated = (e) => {
      if (typeof e?.detail?.freeUnlocked === 'boolean') {
        setUnlockOverride(e.detail.freeUnlocked);
      }
      setStored(readStudentSession());
    };
    window.addEventListener('free-portal-unlocked', onUnlock);
    window.addEventListener('free-portal-locked', onLock);
    window.addEventListener('cms:subscription-updated', onSubUpdated);
    return () => {
      window.removeEventListener('free-portal-unlocked', onUnlock);
      window.removeEventListener('free-portal-locked', onLock);
      window.removeEventListener('cms:subscription-updated', onSubUpdated);
    };
  }, []);
  useEffect(() => {
    setStored(readStudentSession());
    if (typeof session?.freeUnlocked === 'boolean') {
      setUnlockOverride(null);
    }
  }, [session?.freePortal, session?.freeUnlocked]);
  const source = session?.freePortal === true ? session : (stored || session);
  if (subUnlocked && source?.role === 'student') {
    return false;
  }
  if (typeof unlockOverride === 'boolean' && source?.role === 'student' && source?.freePortal === true) {
    return !unlockOverride;
  }
  return isFreePortalLocked(source);
}

/** Tài khoản miễn phí chưa được admin thêm khóa 1 kèm 1. */
export function useFreePortalMenu(session) {
  const { students } = useData();
  const stored = readStudentSession();
  const source = session?.freePortal === true ? session : (stored || session);
  const sid = source?.id || source?._id;
  const me = sid && Array.isArray(students)
    ? students.find((student) => String(student?.id || student?._id) === String(sid))
    : null;
  const target = me || source;
  if (source?.accountType === 'dewskill' || me?.accountType === 'dewskill') return true;
  if (source?.freePortal !== true && me?.freePortal !== true) return false;
  return !hasRealCourseEnrollment(target);
}

export function FreeHiddenRoute({ session, children }) {
  const hidden = useFreePortalMenu(session);
  if (hidden) return <Navigate to="/student" replace />;
  return children;
}

const LOCK_CONTEXTS = {
  exam: {
    badge: 'Phòng thi & Luyện đề MOS / IC3',
    defaultTitle: 'Phòng thi đang khóa',
    defaultDesc: 'Trải nghiệm phòng thi mô phỏng 50 phút sát đề thật cùng bảng chấm điểm chi tiết từng thao tác.',
    benefits: [
      'Đề thi thử MOS Word, Excel, PowerPoint sát chuẩn 95%',
      'Đồng hồ bấm giờ thật 50 phút & thang điểm 1000',
      'Xem lại đáp án từng bước ngay sau khi nộp bài',
    ],
  },
  schedule: {
    badge: 'Lịch học 1-1 cùng Giảng viên',
    defaultTitle: 'Lịch học đang khóa',
    defaultDesc: 'Đặt lịch học trực tuyến Google Meet linh hoạt theo khung giờ rảnh với giảng viên hướng dẫn riêng.',
    benefits: [
      'Kèm trực tiếp 1-1 thực hành ngay trên bài của bạn',
      'Nhắc lịch tự động & lưu lại biên bản từng buổi học',
      'Linh hoạt đổi ca tối hoặc cuối tuần cho người bận rộn',
    ],
  },
  materials: {
    badge: 'Kho Bài tập thực hành & Tài liệu',
    defaultTitle: 'Bài tập và tài nguyên đang khóa',
    defaultDesc: 'Mở khóa toàn bộ file bài tập Excel/Word thực tế kèm file mẫu đối chiếu và hướng dẫn giải chi tiết.',
    benefits: [
      'Tải trọn bộ file mẫu & file thực hành thực tế doanh nghiệp',
      'Nộp bài trực tiếp để giảng viên kiểm tra công thức & định dạng',
      'Cập nhật liên tục bộ tài liệu chuẩn mới nhất',
    ],
  },
  inbox: {
    badge: 'Hộp thư Giảng viên & Giải đáp nhanh',
    defaultTitle: 'Hộp thư đang khóa',
    defaultDesc: 'Gửi ảnh chụp màn hình hoặc file bài vướng mắc để được giảng viên phụ trách phản hồi trực tiếp.',
    benefits: [
      'Nhắn tin trực tiếp với giảng viên hướng dẫn riêng',
      'Hỗ trợ sửa lỗi công thức Excel & căn lề Word qua ảnh/file',
      'Lưu giữ toàn bộ lịch sử hỏi đáp để ôn lại bất cứ lúc nào',
    ],
  },
  feed: {
    badge: 'Bảng tin Cộng đồng GiaSuTinHoc24h',
    defaultTitle: 'Bảng tin đang khóa',
    defaultDesc: 'Cập nhật mẹo tin học văn phòng mới mỗi tuần, thông báo lịch thi và thành tích của học viên.',
    benefits: [
      'Đọc mẹo hay Word, Excel, PowerPoint chọn lọc mỗi tuần',
      'Theo dõi lịch thi chứng chỉ & ưu đãi học viên nội bộ',
      'Trao đổi kinh nghiệm học tập cùng cộng đồng lớp học',
    ],
  },
  support: {
    badge: 'Kênh Hỗ trợ Học viên Ưu tiên',
    defaultTitle: 'Hỗ trợ đang khóa',
    defaultDesc: 'Gửi yêu cầu hỗ trợ kỹ thuật, cài đặt phần mềm hoặc tư vấn lộ trình thi chứng chỉ nhanh chóng.',
    benefits: [
      'Hỗ trợ cài đặt & kích hoạt phần mềm học tập chuẩn',
      'Theo dõi trạng thái xử lý yêu cầu theo thời gian thực',
      'Ưu tiên phản hồi trực tiếp từ bộ phận chuyên môn',
    ],
  },
  default: {
    badge: 'Tính năng GiaSuTinHoc24h Pro',
    defaultTitle: 'Mục này đang khóa',
    defaultDesc: 'Tính năng này chỉ dành cho học viên chính thức hoặc đã đăng ký gói khóa học.',
    benefits: [
      'Mở toàn bộ lộ trình các chặng thực hành chuyên sâu',
      'Học kèm Google Meet cùng giảng viên & phòng thi mô phỏng',
      'Lưu giữ toàn bộ tài liệu, bài tập và chứng nhận hoàn thành',
    ],
  },
};

function resolveLockContextKey(pathname = '', hash = '') {
  const p = String(pathname || '').toLowerCase();
  const h = String(hash || '').toLowerCase();
  if (p.includes('/student/exam') || p.includes('/student/cert-prep')) return 'exam';
  if (p.includes('/student/inbox')) return 'inbox';
  if (p.includes('/student/feed')) return 'feed';
  if (p.includes('/student/support')) return 'support';
  if (h.includes('schedule')) return 'schedule';
  if (h.includes('materials') || h.includes('assignments') || h.includes('training')) return 'materials';
  return 'default';
}

function ContextualMockPreview({ contextKey }) {
  if (contextKey === 'exam') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200/80 bg-white/90 px-5 py-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <GraduationCap size={20} />
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">MOS Excel 365 · Đề thi mẫu số 01</p>
              <p className="text-sm font-black text-slate-800">Phần 2/5 · Hàm SUMIFS & PivotTable tổng hợp</p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full bg-amber-50 px-3.5 py-1.5 text-xs font-black text-amber-700 ring-1 ring-amber-200">
            <Clock size={14} /> 49:58
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2 rounded-2xl border border-slate-200/80 bg-white/90 p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500">
              <span>Câu hỏi 12 / 35</span>
              <span className="text-emerald-700">Mục tiêu đạt: 700 / 1000 điểm</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-400" />
            </div>
            <div className="rounded-xl bg-slate-50 p-4 space-y-2 border border-slate-100">
              <div className="h-3.5 w-3/4 rounded bg-slate-200" />
              <div className="h-3 w-2/3 rounded bg-slate-200/80" />
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {['A. =SUMIFS(...)', 'B. =XLOOKUP(...)', 'C. =COUNTIFS(...)', 'D. PivotChart'].map((opt) => (
                <div key={opt} className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-600">
                  {opt}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 space-y-3 shadow-sm">
            <p className="text-xs font-black text-slate-700">Bảng câu hỏi (35 câu)</p>
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 15 }, (_, idx) => (
                <span
                  key={idx}
                  className={`flex h-7 items-center justify-center rounded-lg text-[11px] font-bold ${idx < 5 ? 'bg-emerald-500 text-white' : idx === 5 ? 'bg-sky-100 text-sky-700 ring-1 ring-sky-400' : 'bg-slate-100 text-slate-500'}`}
                >
                  {idx + 1}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (contextKey === 'schedule') {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200/80 bg-white/90 px-5 py-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
              <CalendarDays size={20} />
            </div>
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-sky-700">Lịch học Google Meet 1-1</p>
              <p className="text-sm font-black text-slate-800">Tuần 08/12 – 14/12 · Ca tối linh hoạt</p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white">Vào phòng Meet</span>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {['Thứ 3 · 19:30 – 21:00', 'Thứ 5 · 19:30 – 21:00', 'Thứ 7 · 09:00 – 10:30'].map((slot, i) => (
            <div key={slot} className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 space-y-2 shadow-sm">
              <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                Buổi {i + 1} · Kèm 1-1
              </span>
              <p className="text-sm font-black text-slate-800">{slot}</p>
              <p className="text-xs font-semibold text-slate-500">Thực hành trực tiếp & sửa bài ngay tại lớp</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const Icon = contextKey === 'materials'
    ? FileSpreadsheet
    : contextKey === 'inbox'
      ? MessageSquare
      : contextKey === 'feed'
        ? Newspaper
        : HelpCircle;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between rounded-2xl border border-emerald-200/80 bg-white/90 px-5 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <Icon size={20} />
          </div>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">Không gian GiaSuTinHoc24h Pro</p>
            <p className="text-sm font-black text-slate-800">Tài liệu mẫu, bài tập chấm điểm & đồng hành cùng Giảng viên</p>
          </div>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {[1, 2, 3, 4].map((card) => (
          <div key={card} className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 space-y-2.5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="h-3.5 w-1/2 rounded bg-slate-200" />
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">Chuẩn thực chiến</span>
            </div>
            <div className="h-3 w-5/6 rounded bg-slate-100" />
            <div className="h-3 w-2/3 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  );
}

function LockCard({ title, description, contextKey = 'default', showBackPractice = false, onBackPractice, onBuy }) {
  const ctx = LOCK_CONTEXTS[contextKey] || LOCK_CONTEXTS.default;
  const resolvedTitle = title || ctx.defaultTitle;
  const resolvedDesc = description || ctx.defaultDesc;

  return (
    <div className="dew-modal-in w-[min(100vw-2rem,27rem)] rounded-[28px] border border-white/80 bg-white/92 px-6 py-7 text-center shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)] ring-1 ring-emerald-200/70 backdrop-blur-xl">
      <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50/90 px-3 py-1 text-[11px] font-extrabold text-emerald-700">
        <Sparkles size={12} className="text-emerald-600" aria-hidden="true" />
        <span>{ctx.badge}</span>
      </div>
      <div className="mx-auto mt-3.5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-100 to-emerald-100 text-amber-600 shadow-inner ring-1 ring-amber-200/60">
        <Lock size={28} strokeWidth={2.4} aria-hidden="true" />
      </div>
      <h1 className="mt-4 text-xl font-extrabold tracking-tight text-slate-900">{resolvedTitle}</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{resolvedDesc}</p>

      <ul className="mt-4 space-y-2 rounded-2xl border border-emerald-100/90 bg-emerald-50/50 p-3.5 text-left">
        {ctx.benefits.map((benefit) => (
          <li key={benefit} className="flex items-start gap-2 text-xs font-semibold text-slate-700">
            <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{benefit}</span>
          </li>
        ))}
      </ul>

      <div className="mt-5 space-y-2.5">
        <button
          type="button"
          onClick={onBuy}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-emerald-500 px-4 py-3 text-sm font-bold text-white shadow-[0_10px_24px_rgba(16,185,129,0.34)] transition-all hover:from-emerald-700 hover:to-emerald-600 cursor-pointer border-0"
        >
          <Sparkles size={16} aria-hidden="true" />
          Đăng ký gói khóa học để mở khóa
        </button>
        {showBackPractice ? (
          <button
            type="button"
            onClick={onBackPractice}
            className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50/50 hover:text-emerald-800 cursor-pointer"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Quay về Luyện tập miễn phí</span>
          </button>
        ) : null}
      </div>
    </div>
  );
}

export default function FreeFeatureLock({ session, children, onClose, title, description }) {
  const navigate = useNavigate();
  const location = useLocation();
  const restricted = useFreePortalMenu(session);
  const locked = useFreePortalLock(session) && restricted;
  if (!locked) return children || null;

  const contextKey = resolveLockContextKey(location.pathname, location.hash);

  const card = (
    <LockCard
      title={title}
      description={description}
      contextKey={contextKey}
      showBackPractice={!onClose}
      onBackPractice={() => navigate('/student/daily-practice')}
      onBuy={() => {
        onClose?.();
        navigate('/student/courses');
      }}
    />
  );

  return onClose ? card : (
    <div className="dew-lock-surface relative flex min-h-[68vh] items-center justify-center overflow-hidden rounded-3xl px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 sm:p-8 select-none"
      >
        <div className="w-full max-w-4xl blur-[3.5px] opacity-75">
          <ContextualMockPreview contextKey={contextKey} />
        </div>
      </div>
      <div
        aria-hidden="true"
        className="dew-lock-scrim pointer-events-none absolute inset-0 bg-gradient-to-b from-white/35 via-emerald-50/45 to-white/60"
      />
      <div className="relative z-10">{card}</div>
    </div>
  );
}
