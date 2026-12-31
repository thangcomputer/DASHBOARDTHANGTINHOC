import { Flame, Sparkles } from 'lucide-react';
import { isGiaSuTinHoc24hAccount } from '../../../utils/giaSuTinHoc24hTheme';

/**
 * Pill nổi hiển thị chuỗi trả lời đúng liên tiếp (Combo >= 3) phía trên card câu hỏi GiaSuTinHoc24h.
 */
export default function ComboBadge({ correctCombo = 0, bonusXp = 0, className = '' }) {
  const combo = Math.max(0, Number(correctCombo) || 0);
  if (!isGiaSuTinHoc24hAccount() || combo < 3) return null;

  return (
    <div className={`relative z-10 mb-3 flex justify-center ${className}`}>
      <div
        role="status"
        aria-live="polite"
        data-combo-badge={combo}
        className="relative inline-flex items-center gap-1.5 rounded-full border border-white/60 bg-gradient-to-r from-[#10B981] via-[#059669] to-[#F59E0B] px-4 py-1.5 text-xs font-extrabold text-white shadow-lg animate-[dew-pop_260ms_ease-out]"
      >
        <Flame size={14} className="shrink-0 fill-amber-200 text-amber-100 drop-shadow-xs" aria-hidden="true" />
        <span>Combo ×{combo} · Chuỗi đúng liên tiếp!</span>
        {bonusXp > 0 ? (
          <span className="ml-0.5 inline-flex items-center gap-0.5 rounded-full border border-amber-200/70 bg-amber-300/95 px-2 py-0.5 text-[11px] font-black text-amber-950 shadow-xs">
            +{bonusXp} XP
          </span>
        ) : null}
        <Sparkles size={12} className="shrink-0 fill-amber-200 text-amber-100 opacity-90" aria-hidden="true" />
      </div>
    </div>
  );
}
