import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

/**
 * Một dòng thu gọn trên Tổng quan học viên: bấm để xem đầy đủ. Nội dung chỉ tải khi mở.
 * autoOpen: tự mở sẵn cho tới khi học viên tự bấm đóng/mở.
 */
export default function HomeFoldRow({
  icon: Icon, iconClass = 'text-slate-700', title, summary, highlight = false, autoOpen = false, className = '', children,
}) {
  const [picked, setPicked] = useState(null);
  const open = picked ?? autoOpen;
  return (
    <div className={`flex min-w-0 flex-col gap-2 ${className}`}>
      <button
        type="button"
        onClick={() => setPicked(!open)}
        aria-expanded={open}
        className="flex min-h-[50px] w-full min-w-0 items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-left transition hover:border-slate-300 cursor-pointer"
      >
        <Icon size={18} className={`shrink-0 ${iconClass}`} aria-hidden="true" />
        <span className="shrink-0 text-sm font-extrabold text-slate-900">{title}</span>
        <span className={`min-w-0 flex-1 truncate text-right text-xs ${highlight ? 'font-extrabold text-red-700' : 'font-semibold text-slate-500'}`}>
          {summary}
        </span>
        <ChevronDown size={16} className={`shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open ? children : null}
    </div>
  );
}
