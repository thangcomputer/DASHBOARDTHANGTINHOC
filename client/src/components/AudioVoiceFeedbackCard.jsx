import React, { useEffect, useState } from 'react';
import { Bell, Music, Sparkles, User, Vibrate, Volume2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  DEW_VOICE_CHANGED_EVENT,
  DEW_VOICE_GENDER_CHANGED_EVENT,
  DEW_VOICE_REGION_CHANGED_EVENT,
  getDewVoiceGender,
  getDewVoiceRegion,
  getLearnerCallName,
  hasRealLearnerName,
  isDewVoiceEnabled,
  setDewVoiceGender,
  setDewVoiceRegion,
  toggleDewVoiceEnabled,
} from '../utils/dewMascotVoice';
import {
  DEW_HAPTICS_CHANGED_EVENT,
  isHapticsEnabled,
  toggleHapticsEnabled,
} from '../utils/dewHaptics';
import {
  DEW_NOTIFICATION_SOUNDS,
  DEW_NOTIF_SOUND_CHANGED_EVENT,
  getSelectedNotifSoundId,
  isNotifSoundEnabled,
  playDewNotificationSound,
  setNotifSoundEnabled,
  setSelectedNotifSoundId,
} from '../utils/dewNotificationSounds';
import { SOUND_MUTE_CHANGED_EVENT, isSoundMuted, setSoundMuted } from '../utils/sound';
import { EFFECT_VOLUME_CHANGED_EVENT, getEffectVolume, setEffectVolume } from '../utils/audioEngine';
import {
  deviceReducesMotion,
  prefersReducedMotion,
  setReduceMotionChosen,
  subscribeReducedMotion,
} from '../utils/motionPreference';
import { EFFECT_VOLUME_LEVELS } from '../../../shared/feedback/effectVolume.mjs';

/**
 * Bảng cài đặt Âm thanh, Giọng đọc & Rung phản hồi dùng chung cho cả tài khoản GiaSuTinHoc24h và Trung tâm
 * (Học viên, Giảng viên, Admin/Nhân viên).
 */
export default function AudioVoiceFeedbackCard({
  user = null,
  callName = '',
  hasRealName = undefined,
  onEditName = null,
  showCallName = true,
  className = '',
}) {
  const { language } = useLanguage();
  const [voiceEnabled, setVoiceEnabled] = useState(() => isDewVoiceEnabled());
  const [voiceGender, setVoiceGender] = useState(() => getDewVoiceGender());
  const [voiceRegion, setVoiceRegionState] = useState(() => getDewVoiceRegion());
  const [hapticsEnabled, setHapticsEnabled] = useState(() => isHapticsEnabled());
  const [soundOn, setSoundOn] = useState(() => !isSoundMuted());
  const [effectVolume, setEffectVolumeState] = useState(() => getEffectVolume());
  const [reduceMotion, setReduceMotion] = useState(() => prefersReducedMotion());
  const [notifSoundEnabled, setNotifSoundEnabledState] = useState(() => isNotifSoundEnabled());
  const [notifSoundId, setNotifSoundIdState] = useState(() => getSelectedNotifSoundId());

  useEffect(() => {
    const syncPrefs = () => {
      setVoiceEnabled(isDewVoiceEnabled());
      setVoiceGender(getDewVoiceGender());
      setVoiceRegionState(getDewVoiceRegion());
      setHapticsEnabled(isHapticsEnabled());
      setSoundOn(!isSoundMuted());
      setEffectVolumeState(getEffectVolume());
      setReduceMotion(prefersReducedMotion());
      setNotifSoundEnabledState(isNotifSoundEnabled());
      setNotifSoundIdState(getSelectedNotifSoundId());
    };
    window.addEventListener(DEW_VOICE_CHANGED_EVENT, syncPrefs);
    window.addEventListener(DEW_VOICE_GENDER_CHANGED_EVENT, syncPrefs);
    window.addEventListener(DEW_VOICE_REGION_CHANGED_EVENT, syncPrefs);
    window.addEventListener(DEW_HAPTICS_CHANGED_EVENT, syncPrefs);
    window.addEventListener(DEW_NOTIF_SOUND_CHANGED_EVENT, syncPrefs);
    window.addEventListener(SOUND_MUTE_CHANGED_EVENT, syncPrefs);
    window.addEventListener(EFFECT_VOLUME_CHANGED_EVENT, syncPrefs);
    const unsubscribeMotion = subscribeReducedMotion(syncPrefs);
    return () => {
      window.removeEventListener(DEW_VOICE_CHANGED_EVENT, syncPrefs);
      window.removeEventListener(DEW_VOICE_GENDER_CHANGED_EVENT, syncPrefs);
      window.removeEventListener(DEW_VOICE_REGION_CHANGED_EVENT, syncPrefs);
      window.removeEventListener(DEW_HAPTICS_CHANGED_EVENT, syncPrefs);
      window.removeEventListener(DEW_NOTIF_SOUND_CHANGED_EVENT, syncPrefs);
      window.removeEventListener(SOUND_MUTE_CHANGED_EVENT, syncPrefs);
      window.removeEventListener(EFFECT_VOLUME_CHANGED_EVENT, syncPrefs);
      unsubscribeMotion();
    };
  }, []);

  const resolvedHasRealName = typeof hasRealName === 'boolean'
    ? hasRealName
    : hasRealLearnerName(user);
  const resolvedCallName = callName || getLearnerCallName(user, language);

  return (
    <div
      className={`rounded-[16px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2.5 ${className}`}
    >
      <p className="text-[11px] font-extrabold uppercase tracking-[0.04em] text-slate-900 dark:text-slate-100">
        ÂM THANH, GIỌNG ĐỌC &amp; RUNG PHẢN HỒI
      </p>

      {showCallName ? (
        <div className="flex items-center justify-between gap-2.5 rounded-[12px] bg-white dark:bg-slate-900/95 px-3 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <User size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-[#0F172A] dark:text-slate-100 leading-snug">
                Tên gọi:{' '}
                <span
                  data-no-translate={resolvedHasRealName ? 'true' : undefined}
                  className={
                    resolvedHasRealName
                      ? 'font-extrabold text-slate-900 dark:text-white'
                      : 'font-extrabold text-[#D97706] dark:text-amber-300'
                  }
                >
                  {resolvedCallName}
                </span>
              </p>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                {resolvedHasRealName
                  ? 'Hạt Nước gọi đúng tên này khi khen & động viên'
                  : 'Tài khoản đang lưu SĐT/email - bấm để đặt tên thật'}
              </p>
            </div>
          </div>
          {typeof onEditName === 'function' ? (
            <button
              type="button"
              onClick={onEditName}
              className="shrink-0 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-[11.5px] font-extrabold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer !shadow-none"
            >
              {resolvedHasRealName ? 'Đổi tên' : 'Đặt tên'}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5 rounded-[12px] bg-white dark:bg-slate-900/95 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Volume2 size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-[#0F172A] dark:text-slate-100">Giọng đọc Hạt Nước</p>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                Đọc khen &amp; động viên · giọng {voiceRegion === 'bac' ? 'miền Bắc' : 'miền Nam'}
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={voiceEnabled}
            aria-label="Bật hoặc tắt giọng đọc Hạt Nước"
            onClick={() => setVoiceEnabled(toggleDewVoiceEnabled())}
            className={`relative inline-flex !h-6 !w-11 !min-h-0 !min-w-0 !p-0 shrink-0 items-center rounded-full transition-colors cursor-pointer !shadow-none ${
              voiceEnabled ? 'bg-red-600' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                voiceEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {voiceEnabled ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
            <div className="inline-flex items-center gap-1.5" role="group" aria-label="Chọn vùng miền giọng đọc">
              {[
                { id: 'nam', label: 'Miền Nam' },
                { id: 'bac', label: 'Miền Bắc' },
              ].map((opt) => {
                const active = voiceRegion === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setVoiceRegionState(setDewVoiceRegion(opt.id))}
                    className={`rounded-full border px-2.5 py-1 text-[11.5px] font-extrabold transition cursor-pointer !shadow-none ${
                      active
                        ? 'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600 dark:text-white'
                        : 'border-slate-200 bg-slate-100 text-slate-900 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex items-center gap-1.5" role="group" aria-label="Chọn giới tính giọng đọc">
              {[
                { id: 'female', label: 'Nữ' },
                { id: 'male', label: 'Nam' },
              ].map((opt) => {
                const active = voiceGender === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setVoiceGender(setDewVoiceGender(opt.id))}
                    className={`rounded-full border px-2.5 py-1 text-[11.5px] font-extrabold transition cursor-pointer !shadow-none ${
                      active
                        ? 'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600 dark:text-white'
                        : 'border-slate-200 bg-slate-100 text-slate-900 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-2.5 rounded-[12px] bg-white dark:bg-slate-900/95 px-3 py-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Music size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-[#0F172A] dark:text-slate-100">Âm thanh hiệu ứng</p>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                Tiếng đúng, sai, thưởng &amp; thông báo. Tắt âm không tắt rung
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={soundOn}
            aria-label="Bật hoặc tắt âm thanh hiệu ứng"
            onClick={() => {
              setSoundMuted(soundOn);
              if (!soundOn) playDewNotificationSound(notifSoundId);
            }}
            className={`relative inline-flex !h-6 !w-11 !min-h-0 !min-w-0 !p-0 shrink-0 items-center rounded-full transition-colors cursor-pointer !shadow-none disabled:cursor-not-allowed disabled:opacity-60 ${
              soundOn ? 'bg-red-600' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                soundOn ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {soundOn ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 pt-2">
            <span className="text-[11.5px] font-bold text-slate-700 dark:text-slate-300">Âm lượng hiệu ứng</span>
            <div className="inline-flex items-center gap-1.5" role="group" aria-label="Chọn âm lượng hiệu ứng">
              {EFFECT_VOLUME_LEVELS.map((level) => {
                const active = effectVolume === level;
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setEffectVolume(level);
                      playDewNotificationSound(notifSoundId);
                    }}
                    className={`rounded-full border px-2.5 py-1 text-[11.5px] font-extrabold transition cursor-pointer !shadow-none ${
                      active
                        ? 'border-red-600 bg-red-600 text-white dark:border-red-500 dark:bg-red-600 dark:text-white'
                        : 'border-slate-200 bg-slate-100 text-slate-900 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {level}%
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2.5 rounded-[12px] bg-white dark:bg-slate-900/95 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            <Vibrate size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-bold text-[#0F172A] dark:text-slate-100">Rung phản hồi</p>
            <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
              Rung nhẹ khi chọn đáp án đúng, combo &amp; hoàn thành
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={hapticsEnabled}
          aria-label="Bật hoặc tắt rung phản hồi"
          onClick={() => setHapticsEnabled(toggleHapticsEnabled())}
          className={`relative inline-flex !h-6 !w-11 !min-h-0 !min-w-0 !p-0 shrink-0 items-center rounded-full transition-colors cursor-pointer !shadow-none ${
            hapticsEnabled ? 'bg-red-600' : 'bg-slate-300 dark:bg-slate-600'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
              hapticsEnabled ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>

      <div className="rounded-[12px] bg-white dark:bg-slate-900/95 px-3 py-2.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
              <Bell size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-[13.5px] font-bold text-[#0F172A] dark:text-slate-100">Âm thanh thông báo</p>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                Tiếng giọt nước khi có thông báo, tin nhắn &amp; thưởng XP
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={notifSoundEnabled}
            aria-label="Bật hoặc tắt âm thanh thông báo"
            onClick={() => {
              const next = setNotifSoundEnabled(!notifSoundEnabled);
              setNotifSoundEnabledState(next);
              if (next) {
                if (isSoundMuted()) setSoundMuted(false);
                playDewNotificationSound(notifSoundId);
              }
            }}
            className={`relative inline-flex !h-6 !w-11 !min-h-0 !min-w-0 !p-0 shrink-0 items-center rounded-full transition-colors cursor-pointer !shadow-none ${
              notifSoundEnabled ? 'bg-red-600' : 'bg-slate-300 dark:bg-slate-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                notifSoundEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className={`flex flex-col gap-2 transition-opacity ${notifSoundEnabled ? 'opacity-100' : 'opacity-60'}`}>
          {DEW_NOTIFICATION_SOUNDS.map((sound) => {
            const selected = notifSoundId === sound.id;
            return (
              <div
                key={sound.id}
                role="button"
                tabIndex={0}
                aria-pressed={selected}
                onClick={() => {
                  const saved = setSelectedNotifSoundId(sound.id);
                  setNotifSoundIdState(saved);
                  playDewNotificationSound(saved);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    const saved = setSelectedNotifSoundId(sound.id);
                    setNotifSoundIdState(saved);
                    playDewNotificationSound(saved);
                  }
                }}
                className={`flex items-center justify-between gap-2.5 rounded-full border-[1.5px] px-3.5 py-2.5 text-left transition-all cursor-pointer select-none ${
                  selected
                    ? 'border-red-600 bg-red-50/80 dark:border-red-500 dark:bg-red-950/30'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-[12.5px] font-extrabold leading-tight truncate ${
                      selected
                        ? 'text-slate-900 dark:text-slate-100'
                        : 'text-[#0F172A] dark:text-slate-100'
                    }`}
                  >
                    {sound.name}
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-tight truncate mt-0.5">
                    {sound.description}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Nghe thử ${sound.name}`}
                  title={`Nghe thử ${sound.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    playDewNotificationSound(sound.id);
                  }}
                  className={`flex !h-[30px] !w-[30px] !min-h-0 !min-w-0 !p-0 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer !shadow-none ${
                    selected
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  <Volume2 size={14} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2.5 rounded-[12px] bg-white dark:bg-slate-900/95 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
            <Sparkles size={16} />
          </span>
          <div className="min-w-0">
            <p className="text-[13.5px] font-bold text-[#0F172A] dark:text-slate-100">Giảm chuyển động</p>
            <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
              {deviceReducesMotion()
                ? 'Thiết bị của bạn đang bật sẵn'
                : 'Tắt hiệu ứng bay, nhấp nháy & pháo giấy'}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={reduceMotion}
          aria-label="Bật hoặc tắt giảm chuyển động"
          disabled={deviceReducesMotion()}
          onClick={() => setReduceMotionChosen(!reduceMotion)}
          className={`relative inline-flex !h-6 !w-11 !min-h-0 !min-w-0 !p-0 shrink-0 items-center rounded-full transition-colors cursor-pointer !shadow-none disabled:cursor-not-allowed disabled:opacity-60 ${
            reduceMotion ? 'bg-red-600' : 'bg-slate-300 dark:bg-slate-600'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
              reduceMotion ? 'translate-x-6' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
    </div>
  );
}
