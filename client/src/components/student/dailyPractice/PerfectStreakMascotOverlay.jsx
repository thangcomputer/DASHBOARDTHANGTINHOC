import React, { useEffect, useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Trophy, Crown, Sparkles, Award, Star, CheckCircle } from 'lucide-react';
import { gameSounds } from '../../../utils/sound';
import Mascot from './Mascot';

const CONFETTI_COLORS = ['#F59E0B', '#EF4444', '#10B981', '#0EA5E9', '#A855F7', '#EC4899', '#FACC15'];

function MascotBurstConfetti({ count = 36 }) {
  const pieces = useMemo(() => Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * Math.PI * 2;
    const distance = 160 + (i % 5) * 28;
    return {
      dx: `${Math.round(Math.cos(angle) * distance)}px`,
      dy: `${Math.round(Math.sin(angle) * distance - 30)}px`,
      rot: `${(i * 65) % 720 - 360}deg`,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: `${(i * 25) % 250}ms`,
    };
  }), [count]);

  return pieces.map((piece, index) => (
    <span
      key={index}
      className="cms-goal-confetti"
      style={{
        background: piece.color,
        '--dx': piece.dx,
        '--dy': piece.dy,
        '--rot': piece.rot,
        animationDelay: piece.delay,
      }}
      aria-hidden="true"
    />
  ));
}

/**
 * Hiệu ứng toàn màn hình chúc mừng linh vật khi người học làm đúng hết liên tiếp (100% chính xác liên tục).
 * Tự biến mất trong vài giây hoặc bấm để tiếp tục ngay.
 * Có âm thanh khải hoàn chiến thắng hoành tráng.
 */
export default function PerfectStreakMascotOverlay({ total = 0, onDone }) {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    // Phát âm thanh khúc khải hoàn linh vật
    gameSounds.mascotVictory();

    const fadeTimer = setTimeout(() => {
      setFading(true);
    }, 3000);

    const closeTimer = setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, 3400);

    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(closeTimer);
    };
  }, [onDone]);

  const handleDismiss = () => {
    setFading(true);
    setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, 200);
  };

  if (!visible) return null;

  return createPortal(
    <div
      onClick={handleDismiss}
      className={`fixed inset-0 z-[9995] flex items-center justify-center p-4 cursor-pointer select-none overflow-hidden transition-all duration-300 ${
        fading ? 'opacity-0 scale-95' : 'opacity-100 scale-100'
      }`}
      aria-live="assertive"
      role="status"
    >
      {/* 1. Màn nền mờ ấm áp với các tia sáng quay tròn (Radiant Sunburst) */}
      <div className="absolute inset-0 bg-gradient-to-b from-amber-950/85 via-slate-950/90 to-emerald-950/85 backdrop-blur-sm" />
      
      {/* Tia sáng hào quang xoay tròn */}
      <div className="pointer-events-none absolute h-[480px] w-[480px] rounded-full bg-gradient-to-r from-amber-300/15 via-yellow-200/20 to-amber-400/15 blur-2xl animate-ray-spin" />

      {/* Pháo hoa confetti rực rỡ */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <MascotBurstConfetti count={40} />
      </div>

      {/* 2. Thẻ chúc mừng linh vật trung tâm */}
      <div className="relative z-20 flex w-full max-w-md flex-col items-center rounded-[20px] border border-amber-200 bg-white p-6 text-center shadow-xl animate-mascot-burst sm:p-8">
        
        {/* Vương miện vàng lơ lửng phía trên */}
        <div className="absolute -top-7 flex items-center justify-center">
          <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-amber-400 shadow-md border-2 border-white animate-bounce">
            <Crown size={26} strokeWidth={2} className="fill-amber-600 text-amber-800" />
          </div>
        </div>

        {/* Huy hiệu đỉnh cao */}
        <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-100/90 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-900 shadow-2xs">
          <Sparkles size={14} strokeWidth={2} className="fill-amber-500 text-amber-600" />
          <span>BÁCH PHÁT BÁCH TRÚNG 100%</span>
          <Sparkles size={14} strokeWidth={2} className="fill-amber-500 text-amber-600" />
        </div>

        {/* Linh vật ăn mừng vui vẻ (Mascot celebration GIF) */}
        <div className="relative mt-4 flex items-center justify-center">
          <div className="absolute -inset-2 rounded-full bg-amber-200/35 blur-md animate-pulse" />
          <div className="relative transform hover:scale-105 transition duration-300">
            <Mascot mood="celebrate" size={130} />
          </div>
        </div>

        {/* Các ngôi sao vinh quang */}
        <div className="mt-2 flex items-center gap-1.5 justify-center">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star key={s} size={20} strokeWidth={2} className="fill-amber-400 text-amber-500 drop-shadow-2xs animate-pulse" style={{ animationDelay: `${s * 100}ms` }} />
          ))}
        </div>

        {/* Tiêu đề chúc mừng */}
        <h2 className="mt-3 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Xuất sắc tuyệt đối
        </h2>

        {/* Dòng trạng thái đúng hết liên tiếp */}
        <p className="mt-1.5 text-sm sm:text-base font-bold text-amber-700">
          ĐÚNG HẾT TẤT CẢ CÁC CÂU LIÊN TIẾP!
        </p>

        <p className="mt-1 text-xs text-slate-600 font-semibold tabular-nums max-w-xs">
          Bạn đã hoàn thành trọn vẹn {total ? `${total}/${total}` : '100%'} câu hỏi mà không hề sai một câu nào. Phong độ đỉnh cao!
        </p>

        {/* Nút bấm tiếp tục hoặc tự biến mất */}
        <button
          type="button"
          onClick={handleDismiss}
          className="dp-3d-btn mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-700 py-3 text-sm font-bold uppercase tracking-wider text-white shadow-sm active:translate-y-px cursor-pointer"
        >
          <CheckCircle size={18} strokeWidth={2} />
          <span>Tuyệt vời, tiếp tục thôi!</span>
        </button>
      </div>
    </div>,
    document.body
  );
}

