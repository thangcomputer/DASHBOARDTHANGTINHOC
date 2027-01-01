import { Crown, Loader2, UserRound } from 'lucide-react';

/**
 * Hết lượt hỏi AI trong ngày: báo rõ và đưa hai lối đi, thay cho ô nhập
 * (để không ai bấm gửi rồi ngồi chờ câu trả lời không tới).
 */
export default function AiQuotaOutNotice({ onUpgrade, onAskStaff, askingStaff = false, className = '' }) {
  return (
    <div
      role="status"
      className={`rounded-2xl border border-amber-200 bg-amber-50 p-3 text-center dark:border-amber-900/60 dark:bg-amber-950/40 ${className}`.trim()}
    >
      <p className="text-[13px] font-extrabold leading-snug text-amber-900 dark:text-amber-200">
        Bạn đã dùng hết lượt hỏi AI hôm nay.
      </p>
      <p className="mt-0.5 text-[11.5px] font-medium leading-snug text-amber-800 dark:text-amber-300">
        {onUpgrade ? 'Nâng cấp gói hoặc hỏi nhân viên trực tiếp' : 'Bạn có thể hỏi nhân viên trực tiếp'}. Lượt mới mở lại lúc 00:00.
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {onUpgrade ? (
          <button
            type="button"
            onClick={onUpgrade}
            className="flex min-w-[140px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-extrabold text-white transition-colors hover:bg-red-700"
          >
            <Crown size={14} aria-hidden="true" />
            Nâng cấp gói
          </button>
        ) : null}
        <button
          type="button"
          onClick={onAskStaff}
          disabled={askingStaff}
          className="flex min-w-[140px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-extrabold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50 dark:bg-slate-900 dark:text-amber-200"
        >
          {askingStaff ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <UserRound size={14} aria-hidden="true" />}
          Hỏi nhân viên trực tiếp
        </button>
      </div>
    </div>
  );
}
