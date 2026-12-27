import { useEffect, useState } from 'react';
import { Check, Lock, Volume2, VolumeX } from 'lucide-react';
import { GameSoundManager, SOUND_MUTE_CHANGED_EVENT } from '../../../utils/sound';
import { DEWSKILL_SOUND_MUTE_EVENT } from '../../../utils/dewSound';
import { DEWSKILL_ANIMATION } from './animationConstants';

const VARIANT_STYLES = {
  primary: {
    bg: 'bg-red-600 hover:bg-red-700 text-white border-red-600',
    shadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
    activeShadow: 'none',
  },
  completed: {
    bg: 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-600',
    shadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
    activeShadow: 'none',
  },
  active: {
    bg: 'bg-red-600 hover:bg-red-700 text-white border-red-600',
    shadow: '0 1px 3px rgba(185, 28, 28, 0.22)',
    activeShadow: 'none',
  },
  locked: {
    bg: 'bg-slate-200 text-slate-400 border-slate-300 cursor-not-allowed',
    shadow: 'none',
    activeShadow: 'none',
  },
  amber: {
    bg: 'bg-amber-400 hover:bg-amber-500 text-amber-950 border-amber-400',
    shadow: '0 1px 2px rgba(15, 23, 42, 0.06)',
    activeShadow: 'none',
  },
  danger: {
    bg: 'bg-red-600 hover:bg-red-700 text-white border-red-600',
    shadow: '0 1px 2px rgba(15, 23, 42, 0.08)',
    activeShadow: 'none',
  },
  outline: {
    bg: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 hover:border-slate-400',
    shadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
    activeShadow: 'none',
  },
};

/**
 * GameButton - Nút bấm phẳng hiện đại đồng bộ hệ thống thiết kế:
 * - Không viền dày 3D / không bóng giọt nước
 * - Trạng thái active/primary dùng đỏ thương hiệu #DC2626
 * - Trạng thái completed dùng xanh lá ngữ nghĩa #16A34A
 */
export default function GameButton({
  children,
  state = 'default',
  variant = 'primary',
  disabled = false,
  showStateIcon = false,
  playSoundOnClick = true,
  onClick,
  type = 'button',
  className = '',
  style,
  ...rest
}) {
  const isLocked = state === 'locked' || disabled;
  const isCompleted = state === 'completed';
  const isActiveLearning = state === 'active';

  const resolvedKey = state === 'locked'
    ? 'locked'
    : isCompleted
      ? 'completed'
      : isActiveLearning
        ? 'active'
        : (VARIANT_STYLES[variant] ? variant : 'primary');

  const preset = VARIANT_STYLES[resolvedKey] || VARIANT_STYLES.primary;

  const handleClick = (event) => {
    if (isLocked) return;
    if (playSoundOnClick) {
      GameSoundManager.click();
    }
    onClick?.(event);
  };

  return (
    <button
      type={type}
      disabled={isLocked}
      onClick={handleClick}
      data-game-btn-state={state}
      className={`dp-game-btn relative inline-flex select-none items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-black tracking-wide ${preset.bg} ${
        !isLocked ? 'hover:scale-[1.02] active:translate-y-px' : 'opacity-85'
      } ${className}`}
      style={{
        '--dp-btn-shadow': preset.shadow,
        '--dp-btn-active-shadow': preset.activeShadow,
        transition: `transform ${DEWSKILL_ANIMATION.BUTTON_MS}ms ${DEWSKILL_ANIMATION.EASE_SPRING}, box-shadow ${DEWSKILL_ANIMATION.BUTTON_MS}ms ease, filter ${DEWSKILL_ANIMATION.BUTTON_MS}ms ease`,
        ...style,
      }}
      {...rest}
    >
      {showStateIcon && isCompleted && (
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/25 text-white">
          <Check size={13} strokeWidth={3.2} aria-hidden="true" />
        </span>
      )}
      {showStateIcon && state === 'locked' && (
        <Lock size={14} className="shrink-0 text-slate-400" aria-hidden="true" />
      )}
      {children}
    </button>
  );
}

/**
 * Nút bật/tắt âm thanh hiệu ứng Game Hóa (mặc định tắt, lưu qua GameSoundManager).
 */
export function SoundToggleButton({ compact = false, className = '' }) {
  const [muted, setMuted] = useState(() => GameSoundManager.isMuted());

  useEffect(() => {
    const sync = () => setMuted(GameSoundManager.isMuted());
    window.addEventListener(SOUND_MUTE_CHANGED_EVENT, sync);
    window.addEventListener(DEWSKILL_SOUND_MUTE_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(SOUND_MUTE_CHANGED_EVENT, sync);
      window.removeEventListener(DEWSKILL_SOUND_MUTE_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const handleToggle = () => {
    const nextMuted = GameSoundManager.toggleMuted();
    setMuted(nextMuted);
    if (!nextMuted) {
      GameSoundManager.click();
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={muted ? 'Bật âm thanh hiệu ứng' : 'Tắt âm thanh hiệu ứng'}
      title={muted ? 'Âm thanh đang tắt · Bấm để bật âm thanh' : 'Âm thanh đang bật · Bấm để tắt âm thanh'}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border transition !shadow-none ${
        muted
          ? 'border-slate-200 bg-slate-50/90 text-slate-500 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-700'
          : 'border-emerald-200 bg-emerald-50/90 text-emerald-700 hover:border-emerald-300 hover:bg-emerald-100'
      } ${compact ? 'h-10 w-10 p-0' : 'h-9 px-3 text-xs font-extrabold'} ${className}`}
    >
      {muted ? <VolumeX size={16} aria-hidden="true" /> : <Volume2 size={16} aria-hidden="true" />}
      {!compact && <span>{muted ? 'Tắt tiếng' : 'Âm thanh'}</span>}
    </button>
  );
}

