import React, { useEffect, useRef, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { MESSAGE_REACTIONS } from '../../utils/chatReactions';

export function ReactionPicker({
  msgId,
  onReact,
  myReactions = [],
  align = 'right',
  showAllOnHover = true,
}) {
  const hoverItems = showAllOnHover
    ? MESSAGE_REACTIONS
    : MESSAGE_REACTIONS.filter(({ type }) => type !== 'like');
  const [pickerOpen, setPickerOpen] = useState(false);
  const closeTimerRef = useRef(null);

  const openPicker = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPickerOpen(true);
  };
  const closePickerSoon = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => setPickerOpen(false), 300);
  };

  useEffect(() => () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
  }, []);

  return (
    <div
      className="cms-chat-reaction-action group/reaction relative z-0 shrink-0 hover:z-40 focus-within:z-40"
      onMouseEnter={openPicker}
      onMouseLeave={closePickerSoon}
    >
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onReact?.(msgId, 'like');
        }}
        onMouseEnter={openPicker}
        className={`flex h-[22px] w-[22px] items-center justify-center rounded-full border shadow-sm transition hover:scale-105 cursor-pointer ${myReactions?.includes('like')
          ? 'border-amber-300 bg-amber-100 text-amber-500 hover:bg-amber-200 hover:text-amber-600'
          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700'
          }`}
        title="Thích"
        aria-label="Thích"
        aria-pressed={myReactions?.includes('like') || false}
      >
        <ThumbsUp
          size={13}
          strokeWidth={1.8}
          fill={myReactions?.includes('like') ? 'currentColor' : 'none'}
        />
      </button>
      <div
        className={`absolute bottom-full mb-1 ${align === 'left' ? 'left-0' : 'right-0'} z-40 flex items-center gap-0.5 rounded-full border border-slate-200 bg-white/95 px-1.5 py-1 shadow-[0_8px_24px_rgba(15,23,42,0.18)] transition-all duration-150 ${pickerOpen ? 'visible translate-y-0 opacity-100 pointer-events-auto' : 'invisible translate-y-1 opacity-0 pointer-events-none'}`}
        role="group"
        aria-label="Chọn cảm xúc"
        onClick={(event) => event.stopPropagation()}
        onMouseEnter={openPicker}
        onMouseLeave={closePickerSoon}
      >
        {hoverItems.map(({ type, emoji, label }) => (
          <button
            key={type}
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onReact?.(msgId, type);
              event.currentTarget.blur();
            }}
            className={`flex h-7 w-7 items-center justify-center rounded-full text-base transition-transform hover:scale-125 hover:bg-slate-100 cursor-pointer ${myReactions?.includes(type) ? 'bg-blue-50 ring-1 ring-blue-200' : ''
              }`}
            title={label}
            aria-label={label}
            aria-pressed={myReactions?.includes(type) || false}
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Thanh hiển thị cảm xúc hiện có + nút thả cảm xúc 6 biểu tượng (👍 ❤️ 😂 😮 😭 😡)
 * neo ở góc dưới bong bóng tin nhắn, dùng chung cho Inbox và FloatingMessenger.
 */
export function MessageReactionCorner({
  msgId,
  reactions = [],
  currentUserId,
  readOnly = false,
  onReact,
  align = 'right',
  className = 'right-1',
}) {
  const safeList = Array.isArray(reactions) ? reactions : [];
  const reactionCounts = MESSAGE_REACTIONS
    .map((reaction) => ({
      ...reaction,
      count: safeList.filter((item) => item.type === reaction.type).length,
    }))
    .filter((reaction) => reaction.count > 0);
  const myReactions = safeList
    .filter((item) => String(item.userId) === String(currentUserId))
    .map((item) => item.type);

  if (readOnly && reactionCounts.length === 0) return null;

  return (
    <div className={`cms-chat-reaction-corner ${className}`}>
      {reactionCounts.length > 0 ? (
        <div className="cms-bubble-reactions z-10">
          {reactionCounts.map(({ type, emoji, count }) => (
            <button
              key={type}
              type="button"
              disabled={readOnly}
              onClick={(event) => {
                event.stopPropagation();
                onReact?.(msgId, type);
              }}
              className="inline-flex items-center gap-0.5 rounded-full px-0.5 transition hover:bg-slate-100 cursor-pointer disabled:cursor-default disabled:hover:bg-transparent"
              aria-label={`Cảm xúc ${type}, ${count}`}
            >
              <span>{emoji}</span>
              {count > 1 ? <span className="font-bold text-gray-500">{count}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      {!readOnly ? (
        <ReactionPicker
          msgId={msgId}
          onReact={onReact}
          myReactions={myReactions}
          align={align}
        />
      ) : null}
    </div>
  );
}
