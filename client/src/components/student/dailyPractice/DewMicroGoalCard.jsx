import React, { useEffect, useState } from 'react';
import { Clock, Flame, Sparkles } from 'lucide-react';
import {
  MICRO_GOAL_CHANGED_EVENT,
  MICRO_GOAL_PRESETS,
  MICRO_GOAL_STORAGE_KEY,
  getMicroGoalPreset,
  normalizeMicroGoalMinutes,
} from '../../../../../shared/dailyPractice/microGoalPresets.mjs';
import dailyPracticeApi from '../../../services/dailyPracticeApi';
import { gameSounds } from '../../../utils/sound';
import { triggerDewHaptic } from '../../../utils/dewHaptics';
import { useLanguage } from '../../../context/LanguageContext';

function readStoredMicroGoal() {
  try {
    if (typeof localStorage === 'undefined') return 10;
    const raw = localStorage.getItem(MICRO_GOAL_STORAGE_KEY);
    return normalizeMicroGoalMinutes(raw || 10);
  } catch {
    return 10;
  }
}

function writeStoredMicroGoal(minutes) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MICRO_GOAL_STORAGE_KEY, String(minutes));
    }
  } catch { /* ignore storage errors */ }
}

export default function DewMicroGoalCard({
  todayXp = 0,
  microGoalMinutes = null,
  dewdropStyle = true,
  footer = null,
}) {
  const { t } = useLanguage();
  const [minutes, setMinutes] = useState(() => (
    [5, 10, 15, 20].includes(Number(microGoalMinutes))
      ? Number(microGoalMinutes)
      : readStoredMicroGoal()
  ));
  const preset = getMicroGoalPreset(minutes);
  const safeXp = Math.max(0, Number(todayXp) || 0);
  const pct = Math.min(100, Math.round((safeXp / Math.max(1, preset.xpTarget)) * 100));
  const goalReached = safeXp >= preset.xpTarget;
  const presetCopyById = {
    casual: {
      label: t('Thong thả', 'Easygoing'),
      hint: t('Nhẹ nhàng tạo thói quen mỗi ngày', 'Build a daily habit at a comfortable pace'),
    },
    regular: {
      label: t('Đều đặn', 'Steady'),
      hint: t('Phổ biến nhất · Giữ chuỗi siêu dễ', 'Most popular · Keep your streak with ease'),
    },
    serious: {
      label: t('Nghiêm túc', 'Focused'),
      hint: t('Tăng tốc kỹ năng văn phòng nhanh', 'Build office skills faster'),
    },
    intense: {
      label: t('Siêu tốc', 'Intensive'),
      hint: t('Bứt phá Top giải đấu mỗi tuần', 'Climb the weekly leaderboard'),
    },
  };
  const presetCopy = presetCopyById[preset.id] || {
    label: t(preset.label),
    hint: t(preset.hint),
  };

  useEffect(() => {
    if ([5, 10, 15, 20].includes(Number(microGoalMinutes))) {
      const normalized = Number(microGoalMinutes);
      setMinutes(normalized);
      writeStoredMicroGoal(normalized);
    }
  }, [microGoalMinutes]);

  useEffect(() => {
    const sync = () => setMinutes(readStoredMicroGoal());
    window.addEventListener(MICRO_GOAL_CHANGED_EVENT, sync);
    return () => window.removeEventListener(MICRO_GOAL_CHANGED_EVENT, sync);
  }, []);

  const chooseMinutes = (nextMin) => {
    const normalized = normalizeMicroGoalMinutes(nextMin);
    setMinutes(normalized);
    writeStoredMicroGoal(normalized);
    try {
      window.dispatchEvent(new CustomEvent(MICRO_GOAL_CHANGED_EVENT, { detail: { minutes: normalized } }));
    } catch { /* ignore event errors */ }
    void dailyPracticeApi.student.updatePreferences({ microGoalMinutes: normalized }).catch(() => {});
    gameSounds.tap();
    triggerDewHaptic('tap');
  };

  return (
    <section
      className={dewdropStyle
        ? 'dew-card p-4 md:p-5'
        : 'rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm'}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
            <Clock size={15} className="shrink-0 text-slate-700" aria-hidden="true" />
            <span>{t('Nhịp học mỗi ngày', 'Daily study pace')}</span>
          </h3>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
            {presetCopy.hint}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black tabular-nums ${
          goalReached
            ? 'bg-emerald-600 text-white'
            : 'bg-slate-100 text-slate-900 border border-slate-200'
        }`}
        >
          {goalReached ? t('Đạt mục tiêu!', 'Goal reached!') : `${safeXp}/${preset.xpTarget} XP`}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 min-[340px]:flex min-[340px]:items-stretch gap-1 sm:gap-1.5" role="group" aria-label={t('Chọn nhịp học mỗi ngày', 'Choose your daily study pace')}>
        {MICRO_GOAL_PRESETS.map((item) => {
          const active = item.minutes === preset.minutes;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => chooseMinutes(item.minutes)}
              aria-pressed={active}
              className={`min-[340px]:flex-auto flex flex-col items-center justify-center rounded-xl border px-1.5 sm:px-2 py-2 text-center transition cursor-pointer ${
                active
                  ? 'border-red-600 bg-red-600 text-white shadow-xs'
                  : 'border-slate-200 bg-slate-50/70 text-slate-600 hover:border-slate-300 hover:bg-white'
              }`}
            >
              <span className="text-xs font-black tabular-nums leading-none">
                {`${item.minutes}p`}
              </span>
              <span className="mt-1 text-[10px] font-bold leading-tight whitespace-nowrap">
                {(presetCopyById[item.id] || { label: item.label }).label}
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
                ? 'bg-emerald-600'
                : 'bg-red-600'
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
