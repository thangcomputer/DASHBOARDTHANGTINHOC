import { useState } from 'react';
import { Bot } from 'lucide-react';

const AI_ROBOT_AVATAR_SRC = '/brand/ai-robot-avatar.png';

/**
 * Avatar Robot AI Tin Học đồng nhất trên Web App (với fallback vector mượt nếu thiếu ảnh).
 */
export default function AiRobotAvatar({
  size = 44,
  roundedClass = 'rounded-full',
  ringClass = 'border-2 border-white',
  className = '',
  alt = 'AI Tin Học',
}) {
  const [failed, setFailed] = useState(false);

  return (
    <span
      style={{ width: size, height: size }}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-gradient-to-br from-[#1E3A8A] to-[#0F172A] text-white shadow-xs select-none ${roundedClass} ${ringClass} ${className}`.trim()}
    >
      {!failed ? (
        <img
          src={AI_ROBOT_AVATAR_SRC}
          alt={alt}
          draggable={false}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover select-none"
        />
      ) : (
        <Bot size={Math.max(14, Math.round(size * 0.52))} strokeWidth={2.2} aria-hidden="true" />
      )}
    </span>
  );
}
