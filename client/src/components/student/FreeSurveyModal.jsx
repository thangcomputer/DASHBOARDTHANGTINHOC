import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Compass,
  Lightbulb,
  MessageCircleQuestion,
  ShieldCheck,
  Smile,
  Sparkles,
  Users,
} from 'lucide-react';
import api, { ensureCsrfToken } from '../../services/api';
import GiaSuTinHoc24hMascotAvatar from './dailyPractice/GiaSuTinHoc24hMascotAvatar';

export const SURVEY_SOURCE_LABELS = {
  google: 'Google',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  referral: 'Người quen giới thiệu',
  other: 'Khác',
};

export const SURVEY_LEVEL_LABELS = {
  beginner: 'Mới bắt đầu',
  some: 'Đã biết một chút',
  advanced: 'Đã có kiến thức',
};

export const SURVEY_FEAR_LABELS = {
  scam: 'Lo ngại chất lượng không như kỳ vọng',
  no_guidance: 'Sợ đóng tiền rồi không được hướng dẫn',
  not_understand: 'Sợ học online mà không hiểu bài',
  no_support: 'Sợ bí thì không có ai kèm',
  none: 'Chưa lo gì, muốn học thử trước',
};

const FEAR_NOTES = {
  scam: 'An tâm nhé: bạn đang trải nghiệm học thử miễn phí hoàn toàn, chưa cần đóng bất kỳ khoản phí nào.',
  no_guidance: 'Phần luyện tập luôn mở sẵn. Khi đăng ký khóa chính thức, giảng viên sẽ đồng hành hướng dẫn sát sao.',
  not_understand: 'Mỗi video đều có điểm dừng tương tác, bài tập thực hành và gợi ý từng bước khi bạn làm chưa đúng.',
  no_support: 'Bạn luôn có Trợ lý AI hỗ trợ trong bài học, và có thể đăng ký lớp 1 kèm 1 bất cứ lúc nào cần.',
  none: 'Tuyệt vời! Chúc bạn có những giờ học thật hứng khởi - khi nào cần người kèm riêng, tụi mình luôn sẵn sàng.',
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z" />
      <path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1C3.4 21.3 7.4 24 12 24z" />
      <path fill="#FBBC05" d="M5.4 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.7.4-2.4V6.5H1.4C.5 8.3 0 10.1 0 12s.5 3.7 1.4 5.5l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.7 0 3.3.6 4.5 1.8l3.4-3.4C17.9 1.1 15.2 0 12 0 7.4 0 3.4 2.7 1.4 6.5l4 3.1C6.3 6.8 8.9 4.8 12 4.8z" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#1877F2" d="M24 12.1C24 5.4 18.6 0 12 0S0 5.4 0 12.1C0 18.1 4.4 23.1 10.1 24v-8.4H7.1v-3.5h3V9.4c0-3 1.8-4.6 4.5-4.6 1.3 0 2.6.2 2.6.2v2.9h-1.5c-1.5 0-1.9.9-1.9 1.8v2.2h3.3l-.5 3.5h-2.8V24C19.6 23.1 24 18.1 24 12.1z" />
    </svg>
  );
}

function TikTokIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path fill="#25F4EE" d="M14.2 3.2c.5 2.5 1.9 4.2 4.2 4.6v2.4c-1.5 0-2.9-.5-4.1-1.3v6.6c0 3.4-2.6 6.1-6.1 6.1S2 18.9 2 15.5c0-3.3 2.5-6 5.8-6.1v2.5c-1.8.1-3.2 1.6-3.2 3.6 0 2 1.6 3.6 3.6 3.6s3.5-1.6 3.5-3.6V3.2h2.5z" />
      <path fill="#FE2C55" d="M15 3.2c.5 2.5 1.9 4.2 4.2 4.6v2.4c-1.5 0-2.9-.5-4.1-1.3v6.6c0 3.4-2.6 6.1-6.1 6.1-.6 0-1.1-.1-1.6-.2 1.7.8 3.5.4 4.8-.8 1.3-1.2 1.9-2.9 1.9-4.6V8.8c1.2.8 2.6 1.3 4.1 1.3V7.8c-2.3-.4-3.7-2.1-4.2-4.6H15z" />
      <path fill="#111" d="M14.4 3.6c.4 2.2 1.6 3.8 3.6 4.3v2c-1.3-.1-2.5-.5-3.6-1.2v6.2c0 3.1-2.3 5.6-5.4 5.6-1.1 0-2.2-.3-3.1-1 1 .9 2.3 1.4 3.7 1.4 3.1 0 5.5-2.5 5.5-5.6V6.6c1.1.7 2.4 1.1 3.7 1.2v-2c-1.8-.3-3.2-1.7-3.8-3.6h-.6z" />
    </svg>
  );
}

function LevelBarsIcon({ bars = 1, active = false }) {
  return (
    <span className="inline-flex items-end gap-0.5 h-4" aria-hidden="true">
      {[1, 2, 3].map((n) => (
        <span
          key={n}
          className={`w-1.5 rounded-full transition-colors ${n <= bars
              ? active ? 'bg-red-600' : 'bg-red-500'
              : 'bg-slate-300'
            }`}
          style={{ height: n === 1 ? 7 : n === 2 ? 11 : 16 }}
        />
      ))}
    </span>
  );
}

const SOURCES = [
  { id: 'google', label: 'Tìm kiếm Google', hint: 'Qua tìm kiếm trên mạng', icon: <GoogleIcon /> },
  { id: 'tiktok', label: 'TikTok', hint: 'Qua video ngắn & chia sẻ mẹo hay', icon: <TikTokIcon /> },
  { id: 'facebook', label: 'Facebook', hint: 'Qua fanpage, bài viết hoặc nhóm', icon: <FacebookIcon /> },
  { id: 'referral', label: 'Bạn bè / Người thân', hint: 'Được người quen giới thiệu', icon: <Users size={18} className="text-amber-600" aria-hidden="true" /> },
  { id: 'other', label: 'Nguồn khác', hint: 'YouTube, hội thảo, diễn đàn...', icon: <Sparkles size={18} className="text-red-600" aria-hidden="true" /> },
];

const LEVELS = [
  {
    id: 'beginner',
    label: 'Mới bắt đầu từ con số 0',
    desc: 'Chưa quen thao tác máy tính, muốn được hướng dẫn từng bước.',
    bars: 1,
  },
  {
    id: 'some',
    label: 'Đã biết cơ bản, muốn học cho vững',
    desc: 'Dùng được Word/Excel sơ sơ nhưng hay lúng túng khi làm thực tế.',
    bars: 2,
  },
  {
    id: 'advanced',
    label: 'Đã có nền tảng, muốn luyện nâng cao',
    desc: 'Muốn tăng tốc độ làm việc và chuẩn hóa kỹ năng văn phòng.',
    bars: 3,
  },
];

const FEARS = [
  {
    id: 'scam',
    label: 'Lo ngại về độ uy tín & chất lượng khóa học',
    icon: <ShieldCheck size={18} className="text-red-600" aria-hidden="true" />,
  },
  {
    id: 'no_guidance',
    label: 'Ngại đăng ký xong lại phải tự học một mình',
    icon: <Compass size={18} className="text-sky-600" aria-hidden="true" />,
  },
  {
    id: 'not_understand',
    label: 'Sợ học online xem video xong không hiểu bài',
    icon: <Lightbulb size={18} className="text-amber-600" aria-hidden="true" />,
  },
  {
    id: 'no_support',
    label: 'Sợ gặp chỗ khó không có người giải đáp ngay',
    icon: <MessageCircleQuestion size={18} className="text-violet-600" aria-hidden="true" />,
  },
  {
    id: 'none',
    label: 'Mình rất hào hứng, muốn học thử ngay!',
    icon: <Smile size={18} className="text-red-600" aria-hidden="true" />,
  },
];

function ChoiceCard({ selected, onClick, icon, label, hint, isLevel = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group w-full text-left px-3.5 py-3 rounded-2xl border transition-all flex items-center justify-between gap-3 active:scale-[0.99] cursor-pointer ${selected
          ? 'bg-red-50/85 border-red-500 ring-2 ring-red-500/15 text-slate-900 shadow-xs'
          : 'bg-white/80 border-slate-200/85 hover:bg-white hover:border-red-300 text-slate-800'
        }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {icon ? (
          <span
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${isLevel
                ? selected ? 'bg-red-100/80 text-red-700' : 'bg-slate-100/90 text-slate-600'
                : selected ? 'bg-white border border-red-200/80 shadow-xs' : 'bg-slate-100/80 group-hover:bg-white'
              }`}
          >
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <p className={`text-sm font-semibold leading-snug ${selected ? 'text-slate-900' : 'text-slate-800'}`}>
            {label}
          </p>
          {hint ? (
            <p className="mt-0.5 text-xs text-slate-500 leading-snug">{hint}</p>
          ) : null}
        </div>
      </div>
      <span
        className={`w-5 h-5 rounded-full border shrink-0 flex items-center justify-center transition-all ${selected
            ? 'bg-red-600 border-red-600 text-white'
            : 'border-slate-300 bg-white group-hover:border-red-400'
          }`}
        aria-hidden="true"
      >
        {selected ? <Check size={12} strokeWidth={3} /> : null}
      </span>
    </button>
  );
}

export default function FreeSurveyModal({ open, studentId = '', onDone }) {
  const [step, setStep] = useState(0);
  const [source, setSource] = useState('');
  const [sourceNote, setSourceNote] = useState('');
  const [level, setLevel] = useState('');
  const [fear, setFear] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  if (!open) return null;

  const canAdvance = step === 0
    ? Boolean(source) && (source !== 'other' || sourceNote.trim().length >= 2)
    : step === 1
      ? Boolean(level)
      : Boolean(fear);

  const goNext = () => {
    if (step === 0) {
      if (!source) {
        setError('Vui lòng chọn một kênh bạn biết đến chúng tôi nhé.');
        return;
      }
      if (source === 'other' && sourceNote.trim().length < 2) {
        setError('Bạn ghi giúp tụi mình nguồn bạn biết đến nhé (ví dụ: YouTube...).');
        return;
      }
    }
    if (step === 1 && !level) {
      setError('Hãy chọn mức độ hiện tại để hệ thống gợi ý bài học phù hợp.');
      return;
    }
    setError('');
    setStep((current) => Math.min(2, current + 1));
  };

  const submit = async () => {
    if (!source || !level || !fear) {
      setError('Bạn chọn giúp mình đầy đủ cả 3 bước nhé.');
      return;
    }
    if (source === 'other' && sourceNote.trim().length < 2) {
      setError('Bạn ghi giúp tụi mình nguồn bạn biết đến nhé.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        source,
        sourceNote: sourceNote.trim(),
        level,
        fear,
      };
      let res = await api.auth.saveFreeSurvey(payload);
      if (!res?.success && (res?.code === 'CSRF_INVALID' || res?.status === 401)) {
        await ensureCsrfToken(true);
        res = await api.auth.saveFreeSurvey(payload);
      }
      if (!res?.success) {
        setError(res?.message || 'Chưa lưu được thông tin. Bạn thử lại giúp nhé.');
        return;
      }
      try {
        localStorage.setItem('dewskill_survey_level', level);
      } catch { /* ignore */ }
      onDone();
    } catch {
      setError('Chưa lưu được thông tin. Bạn thử lại giúp nhé.');
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = () => {
    try {
      localStorage.setItem(`dewskill_free_survey_skipped:${studentId || 'guest'}`, '1');
    } catch { /* ignore */ }
    onDone?.();
  };

  return (
    <div
      className="fixed inset-0 z-[10050] flex items-start justify-center overflow-x-hidden overflow-y-auto bg-slate-900/35 p-3 backdrop-blur-md sm:items-center sm:p-4"
      data-theme="giasutinhoc24h"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Cá nhân hóa lộ trình học"
        className="dew-login-glass-card my-auto w-full max-w-[440px] max-h-[min(92dvh,720px)] overflow-x-hidden overflow-y-auto rounded-[28px]"
      >
        {/* ── Phần đầu sáng giọt nước (thay header đen cũ) ── */}
        <div className="px-5 pt-4 pb-3.5 bg-white/55 border-b border-white/80">
          <div className="grid grid-cols-3 gap-2 mb-3.5" aria-hidden="true">
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-300 ${idx <= step
                    ? 'bg-gradient-to-r from-red-400 to-red-600'
                    : 'bg-slate-200/80'
                  }`}
              />
            ))}
          </div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="dew-mascot-orb w-11 h-11 p-1.5 shrink-0 flex items-center justify-center">
                <GiaSuTinHoc24hMascotAvatar size="sm" className="w-full h-full object-contain" />
              </div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                Cá nhân hóa lộ trình · {step + 1}/3
              </h2>
            </div>
            <button
              type="button"
              onClick={handleSkip}
              className="shrink-0 rounded-full px-3 py-1 text-xs font-bold text-slate-500 hover:bg-red-50 hover:text-red-700 transition cursor-pointer"
            >
              Bỏ qua
            </button>
          </div>
        </div>

        {/* ── Thân modal & lựa chọn ── */}
        <div className="p-5 space-y-2.5">
          {step === 0 && (
            <>
              <h3 className="text-[15px] font-bold text-slate-900 mb-3 leading-snug">
                Cơ duyên nào đưa bạn đến với GiaSuTinHoc24h?
              </h3>
              <div className="space-y-2.5">
                {SOURCES.map((item) => (
                  <ChoiceCard
                    key={item.id}
                    selected={source === item.id}
                    onClick={() => { setSource(item.id); setError(''); }}
                    icon={item.icon}
                    label={item.label}
                    hint={item.hint}
                  />
                ))}
              </div>
              {source === 'other' && (
                <input
                  value={sourceNote}
                  maxLength={80}
                  onChange={(event) => { setSourceNote(event.target.value); if (error) setError(''); }}
                  placeholder="Ví dụ: YouTube, nhóm học tập, hội thảo..."
                  className="mt-2.5 w-full rounded-2xl border border-red-200 bg-white/85 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none focus:border-red-500 focus:bg-white focus:ring-2 focus:ring-red-500/20 transition"
                />
              )}
            </>
          )}

          {step === 1 && (
            <>
              <h3 className="text-[15px] font-bold text-slate-900 mb-3 leading-snug">
                Kỹ năng Tin học của bạn đang ở mức nào?
              </h3>
              <div className="space-y-2.5">
                {LEVELS.map((item) => (
                  <ChoiceCard
                    key={item.id}
                    selected={level === item.id}
                    onClick={() => { setLevel(item.id); setError(''); }}
                    icon={<LevelBarsIcon bars={item.bars} active={level === item.id} />}
                    label={item.label}
                    hint={item.desc}
                    isLevel
                  />
                ))}
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <h3 className="text-[15px] font-bold text-slate-900 mb-3 leading-snug">
                Điều gì khiến bạn băn khoăn nhất khi học online?
              </h3>
              <div className="space-y-2.5">
                {FEARS.map((item) => (
                  <ChoiceCard
                    key={item.id}
                    selected={fear === item.id}
                    onClick={() => { setFear(item.id); setError(''); }}
                    icon={item.icon}
                    label={item.label}
                  />
                ))}
              </div>
              {fear && (
                <div className="mt-3 flex items-start gap-2 rounded-2xl border border-red-200/80 bg-red-50/80 px-3.5 py-2.5 text-xs font-medium text-red-900">
                  <ShieldCheck size={16} className="mt-0.5 shrink-0 text-red-600" aria-hidden="true" />
                  <p className="leading-relaxed">{FEAR_NOTES[fear]}</p>
                </div>
              )}
            </>
          )}

          {error && (
            <p className="mt-2.5 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700">
              {error}
            </p>
          )}
        </div>

        {/* ── Hàng nút chân modal (không có nút đóng / bỏ qua) ── */}
        <div className="px-5 pb-5 pt-1 flex items-center gap-2.5">
          {step > 0 && (
            <button
              type="button"
              onClick={() => { setError(''); setStep((current) => Math.max(0, current - 1)); }}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-11 rounded-full bg-white/85 hover:bg-white border border-slate-200/90 text-slate-700 text-sm font-semibold whitespace-nowrap shrink-0 transition cursor-pointer"
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Quay lại</span>
            </button>
          )}

          {step < 2 ? (
            <button
              type="button"
              onClick={goNext}
              disabled={!canAdvance}
              className={`flex-1 h-11 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition ${canAdvance
                  ? 'dew-btn-droplet-primary text-white active:scale-[0.99] cursor-pointer'
                  : 'bg-red-600/45 text-white/90 cursor-not-allowed'
                }`}
            >
              <span>Tiếp tục</span>
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={submit}
              disabled={saving || !canAdvance}
              className={`flex-1 h-11 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition ${!saving && canAdvance
                  ? 'dew-btn-droplet-primary text-white active:scale-[0.99] cursor-pointer'
                  : 'bg-red-600/45 text-white/90 cursor-not-allowed'
                }`}
            >
              <span>{saving ? 'Đang thiết lập...' : 'Bắt đầu học ngay'}</span>
              {!saving && <ArrowRight size={15} aria-hidden="true" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
