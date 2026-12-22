import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Flame, Loader2, LogOut, Play, ShieldCheck, Sparkles, Target, X } from 'lucide-react';
import { gameSounds } from '../../../utils/sound';
import { dewSound } from '../../../utils/dewSound';
import { dewClass, getDewSkillThemeAttr, isDewSkillAccount } from '../../../utils/dewskillTheme';
import Mascot from './Mascot';

/**
 * Popup cảnh báo thoát bài luyện tập đồng bộ với thiết kế Duolingo-grade của PracticeReadyModal.
 */
export default function ExitPracticeWarningModal({
  answered = 0,
  total = 0,
  remainingCount,
  stakeXp = 0,
  quitLossXp = 0,
  maxPenaltyXP,
  mandatory: _mandatory = false,
  quitting = false,
  mode = 'quit',
  onStay,
  onQuit,
}) {
  const remaining = typeof remainingCount === 'number'
    ? Math.max(0, remainingCount)
    : Math.max(0, (Number(total) || 0) - (Number(answered) || 0));
  const maxPenalty = typeof maxPenaltyXP === 'number'
    ? Math.max(0, maxPenaltyXP)
    : Math.max(0, Number(stakeXp) || 0, Number(quitLossXp) || 0);
  const loseXp = maxPenalty > 0;
  const isReload = mode === 'reload';

  const safeTotal = Math.max(0, Number(total) || 0);
  const safeAnswered = Math.min(safeTotal, Math.max(0, Number(answered) || (safeTotal - remaining)));
  const progressPct = safeTotal > 0 ? Math.min(100, Math.round((safeAnswered / safeTotal) * 100)) : 0;

  useEffect(() => {
    if (isDewSkillAccount()) dewSound.popup();
    else gameSounds.sad();
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !quitting) {
        event.preventDefault();
        onStay?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [quitting, onStay]);

  if (typeof document === 'undefined') return null;

  const titleText = isReload
    ? (loseXp ? 'Tải lại trang sẽ mất XP!' : 'Tải lại trang lúc này?')
    : (loseXp ? 'Bạn sẽ mất chuỗi hôm nay!' : 'Thoát lượt luyện tập này?');

  const descText = isReload
    ? (loseXp
      ? 'Tải lại trang lúc này sẽ hủy tiến độ bài đang làm và trừ XP của các câu chưa hoàn thành.'
      : 'Tải lại trang lúc này sẽ làm mất tiến độ câu vừa làm. Chỉ còn vài câu nữa là xong!')
    : (loseXp
      ? 'Cố thêm chút nữa để giữ vững chuỗi học và nhận trọn XP thưởng hôm nay nhé.'
      : 'Thoát bây giờ sẽ không trừ XP, nhưng tiến độ lượt này sẽ không được lưu.');

  const eyebrowLabel = isReload
    ? 'CẢNH BÁO TẢI LẠI'
    : (loseXp ? 'ĐỪNG ĐỂ ĐỨT CHUỖI!' : 'SẮP HOÀN THÀNH RỒI!');

  return createPortal(
    <div
      data-theme={getDewSkillThemeAttr()}
      className="dew-backdrop-in fixed inset-0 z-[9500] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-md"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !quitting) onStay?.();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="dp-exit-practice-title"
        className={`dew-modal dew-modal-in dew-student-theme cms-goal-in relative w-full max-w-[380px] overflow-hidden rounded-[28px] border bg-white text-center shadow-[0_24px_60px_-12px_rgba(15,23,42,0.28)] ${
          loseXp ? 'border-rose-200/80' : 'border-slate-200/90'
        }`}
      >
        {/* Khu vực Hero phủ tràn mép trên nền gradient dịu */}
        <div
          className="relative overflow-hidden px-6 pt-6 pb-4 bg-gradient-to-b from-slate-50 to-white border-b border-slate-100"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-9 -left-8 h-28 w-28 rounded-full bg-rose-400/10"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-7 -bottom-6 h-24 w-24 rounded-full bg-amber-400/10"
          />

          <button
            type="button"
            disabled={quitting}
            onClick={onStay}
            aria-label="Đóng"
            className="outline-none focus:outline-none absolute top-3.5 right-3.5 z-[3] flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-slate-200/80 bg-white/85 text-slate-500 transition hover:bg-white hover:text-slate-800 disabled:opacity-50"
          >
            <X size={16} aria-hidden="true" />
          </button>

          <div
            className={`relative z-[1] mb-3.5 inline-flex items-center gap-1.5 rounded-full border bg-white px-3 py-1 text-[10.5px] font-extrabold uppercase tracking-wider shadow-xs ${
              loseXp || isReload
                ? 'border-rose-200 text-rose-600'
                : 'border-amber-200 text-amber-700'
            }`}
          >
            {loseXp || isReload ? (
              <Flame size={12} aria-hidden="true" />
            ) : (
              <Sparkles size={12} aria-hidden="true" />
            )}
            <span>{eyebrowLabel}</span>
          </div>

          {/* Khung Mascot kèm vòng nét đứt & huy hiệu trạng thái */}
          <div className="relative mx-auto flex h-[108px] w-[108px] items-center justify-center">
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-0 rounded-full border-2 border-dashed ${
                loseXp ? 'border-rose-200/80' : 'border-amber-200/80'
              }`}
            />
            <div className="relative flex h-[94px] w-[94px] items-center justify-center rounded-full bg-white shadow-[0_10px_26px_rgba(244,63,94,0.14)]">
              {isDewSkillAccount() ? (
                <Mascot mood="sad" size={76} className="mx-auto" />
              ) : (
                <img
                  src="/mascot/Buon_Wifi.gif"
                  alt="Linh vật GiaSuTinHoc24h đang mếu ôm máy tính"
                  className="h-[72px] w-[72px] object-contain"
                />
              )}
            </div>
            <span
              aria-hidden="true"
              className={`absolute right-0.5 bottom-0.5 z-10 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white shadow-sm ${
                loseXp ? 'bg-rose-500' : 'bg-amber-500'
              }`}
            >
              {loseXp ? (
                <Flame size={13} className="fill-amber-200 text-white" />
              ) : (
                <Sparkles size={13} className="text-white" />
              )}
            </span>
          </div>
        </div>

        {/* Nội dung chính */}
        <div className="px-6 pt-1 pb-6">
          <h3 id="dp-exit-practice-title" className="text-[21px] font-extrabold tracking-tight text-slate-900">
            {titleText}
          </h3>
          <p className="mx-auto mt-1.5 max-w-[285px] text-[13.5px] leading-relaxed text-slate-600 [text-wrap:balance]">
            {descText}
          </p>

          {/* Thanh tiến độ bài học đang làm */}
          {safeTotal > 0 && (
            <div className="mt-4 px-0.5">
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-500">Tiến độ bài học</span>
                <span className="font-extrabold tabular-nums text-slate-900">
                  {safeAnswered}/{safeTotal} câu
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-slate-900 transition-all duration-300"
                  style={{ width: `${Math.max(safeAnswered > 0 ? 8 : 0, progressPct)}%` }}
                />
              </div>
            </div>
          )}

          {/* 2 Thẻ Bento tóm tắt ngắn gọn */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="flex flex-col items-center rounded-2xl border border-amber-200/75 bg-amber-50/85 px-3 py-2.5">
              <span className="mb-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <Target size={13} aria-hidden="true" />
              </span>
              <p className="text-[13.5px] font-black text-amber-800 tabular-nums">
                {remaining > 0 ? `Còn ${remaining} câu` : 'Câu cuối cùng'}
              </p>
              <p className="mt-0.5 text-[10.5px] font-semibold text-slate-600">
                Sắp về đích rồi!
              </p>
            </div>

            {loseXp ? (
              <div className="flex flex-col items-center rounded-2xl border border-rose-200/75 bg-rose-50/85 px-3 py-2.5">
                <span className="mb-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-rose-100 text-rose-600">
                  <Flame size={13} aria-hidden="true" />
                </span>
                <p className="text-[13.5px] font-black text-rose-700 tabular-nums">
                  {`-${maxPenalty} XP`}
                </p>
                <p className="mt-0.5 text-[10.5px] font-semibold text-slate-600">
                  Mất tối đa nếu thoát
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-center rounded-2xl border border-emerald-200/75 bg-emerald-50/85 px-3 py-2.5">
                <span className="mb-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <ShieldCheck size={13} aria-hidden="true" />
                </span>
                <p className="text-[13.5px] font-black text-emerald-700 tabular-nums">
                  0 XP
                </p>
                <p className="mt-0.5 text-[10.5px] font-semibold text-slate-600">
                  An toàn, không trừ XP
                </p>
              </div>
            )}
          </div>

          {/* Cụm nút hành động */}
          <div className="mt-5 space-y-2">
            <button
              type="button"
              disabled={quitting}
              onClick={() => {
                gameSounds.tap();
                onStay?.();
              }}
              className={dewClass(
                'dew-btn-primary inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border-b-4 border-[#991B1B] bg-[#DC2626] hover:bg-[#B91C1C] text-[15px] font-extrabold text-white shadow-[0_8px_18px_-4px_rgba(185,28,28,0.32)] transition active:translate-y-[2px] active:border-b-2 disabled:opacity-60',
                'inline-flex h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border-b-4 border-[#991B1B] bg-[#DC2626] hover:bg-[#B91C1C] text-[15px] font-extrabold text-white shadow-md transition active:translate-y-[2px] active:border-b-2 disabled:opacity-60',
              )}
            >
              <Play size={16} fill="currentColor" aria-hidden="true" />
              <span>Ở lại luyện tiếp</span>
            </button>

            <button
              type="button"
              disabled={quitting}
              onClick={onQuit}
              className={dewClass(
                'dew-btn-ghost-danger inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full py-2.5 text-[13.5px] font-bold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 !shadow-none',
                'inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full py-2.5 text-[13.5px] font-bold text-rose-600 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50 !shadow-none',
              )}
            >
              {quitting ? (
                <Loader2 size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <LogOut size={14} aria-hidden="true" />
              )}
              <span>
                {isReload
                  ? (loseXp ? `Tải lại & mất tối đa ${maxPenalty} XP` : 'Vẫn tải lại trang')
                  : (loseXp ? `Thoát và mất tối đa ${maxPenalty} XP` : 'Vẫn thoát')}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
