import React, { useEffect, useState } from 'react';
import { Clock, Flame, Sparkles } from 'lucide-react';
import {
  MICRO_GOAL_CHANGED_EVENT,
  MICRO_GOAL_PRESETS,
  MICRO_GOAL_STORAGE_KEY,
  getMicroGoalPreset,
  normalizeMicroGoalMinutes,
} from '../../../../../shared/dailyPractice/microGoalPresets.mjs';
import { gameSounds } from '../../../utils/sound';
import { triggerDewHaptic } from '../../../utils/dewHaptics';

function readStoredMicroGoal() {
  try {
    if (typeof localStorage === 'undefined') return 10;
    const raw = localStorage.getItem(MICRO_GOAL_STORAGE_KEY);
    return normalizeMicroGoalMinutes(raw || 10);
  } catch {
    return 10;
  }
}

export default function DewMicroGoalCard({ todayXp = 0, dewdropStyle = true, footer = null }) {
  const [minutes, setMinutes] = useState(() => readStoredMicroGoal());
  const preset = getMicroGoalPreset(minutes);
  const safeXp = Math.max(0, Number(todayXp) || 0);
  const pct = Math.min(100, Math.round((safeXp / Math.max(1, preset.xpTarget)) * 100));
  const goalReached = safeXp >= preset.xpTarget;

  useEffect(() => {
    const sync = () => setMinutes(readStoredMicroGoal());
    window.addEventListener(MICRO_GOAL_CHANGED_EVENT, sync);
    return () => window.removeEventListener(MICRO_GOAL_CHANGED_EVENT, sync);
  }, []);

  const chooseMinutes = (nextMin) => {
    const normalized = normalizeMicroGoalMinutes(nextMin);
    setMinutes(normalized);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(MICRO_GOAL_STORAGE_KEY, String(normalized));
      }
      window.dispatchEvent(new CustomEvent(MICRO_GOAL_CHANGED_EVENT, { detail: { minutes: normalized } }));
    } catch { /* ignore storage errors */ }
    gameSounds.tap();
    triggerDewHaptic('tap');
  };

  return (
    <section
      className={dewdropStyle
        ? 'dew-card dew-card-accent-emerald p-4 md:p-5'
        : 'rounded-[24px] border border-emerald-200/80 bg-white p-4 shadow-sm'}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <Clock size={15} className="shrink-0 text-[var(--dew-primary-600)]" aria-hidden="true" />
            <span>Nhịp học mỗi ngày</span>
          </h3>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
            {preset.hint}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black tabular-nums ${
          goalReached
            ? 'bg-emerald-600 text-white'
            : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
        }`}
        >
          {goalReached ? 'Đạt mục tiêu!' : `${safeXp}/${preset.xpTarget} XP`}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5" role="group" aria-label="Chọn nhịp học mỗi ngày">
        {MICRO_GOAL_PRESETS.map((item) => {
          const active = item.minutes === preset.minutes;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => chooseMinutes(item.minutes)}
              aria-pressed={active}
              className={`flex flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center transition cursor-pointer ${
                active
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-xs ring-1 ring-emerald-400/50'
                  : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-emerald-300 hover:bg-white'
              }`}
            >
              <span className="text-xs font-black tabular-nums leading-none">
                {`${item.minutes}p`}
              </span>
              <span className="mt-1 text-[10px] font-bold leading-none truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              goalReached
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                : 'bg-gradient-to-r from-emerald-400 to-emerald-600'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-slate-600 tabular-nums shrink-0">
          {goalReached
            ? <Sparkles size={12} className="text-emerald-600" aria-hidden="true" />
            : <Flame size={12} className="text-orange-500" aria-hidden="true" />}
          {pct}%
        </span>
      </div>
      {footer}
    </section>
  );
}
