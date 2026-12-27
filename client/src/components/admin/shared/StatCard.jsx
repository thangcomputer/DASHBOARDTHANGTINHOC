import React from 'react';

/**
 * KPI card - MD3 / HIG compact metric tile (≈88–92px).
 * Props giữ nguyên: icon, label, value, sub, color, trend.
 */
export default function StatCard({ icon: Icon, label, value, sub, color, trend }) {
  const boxClass = color || 'bg-slate-100 text-slate-700';
  const isSolidDark = /\bbg-(?:red|emerald|green|amber|sky|blue|slate)-[56789]00\b/.test(boxClass);
  return (
    <div className="cms-kpi-card group">
      <div className={`cms-kpi-icon ${boxClass}`}>
        <Icon size={22} className={isSolidDark ? 'text-white' : 'text-current'} strokeWidth={2.0} aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs sm:text-[13px] font-bold text-slate-600 leading-tight line-clamp-2">
            {label}
          </p>
          {trend != null && (
            <span
              className={`text-xs font-bold px-2 py-0.5 rounded-md flex-shrink-0 ${trend > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                }`}
            >
              {trend > 0 ? '↑' : '↓'} {Math.abs(trend)}%
            </span>
          )}
        </div>
        <p className="cms-kpi-value">{value}</p>
        {sub && (
          <p className="text-[11px] text-slate-500 mt-1 leading-snug line-clamp-2 font-medium">
            {sub}
          </p>
        )}
      </div>
    </div>
  );
}
