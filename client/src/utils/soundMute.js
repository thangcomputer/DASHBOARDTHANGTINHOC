import { isGiaSuTinHoc24hAccount } from './giaSuTinHoc24hTheme';

/**
 * Một trạng thái tắt/bật âm cho toàn bộ web.
 * Hai khóa lưu cũ (Trung tâm và GiaSuTinHoc24h) được ghi cùng lúc để tắt ở đâu cũng có tác dụng ở mọi nơi.
 */
export const SOUND_MUTE_STORAGE_KEY = 'thvp_muted';
export const SOUND_MUTE_CHANGED_EVENT = 'thvp-sound-muted-changed';
export const GIASUTINHOC24H_SOUND_MUTE_KEY = 'dewskill_sound_muted';
export const GIASUTINHOC24H_SOUND_MUTE_EVENT = 'dewskill-sound-muted-changed';

let memoryMuted = false;

export function isSoundMuted() {
  try {
    if (typeof localStorage === 'undefined') return memoryMuted;
    const keys = [SOUND_MUTE_STORAGE_KEY, GIASUTINHOC24H_SOUND_MUTE_KEY];
    if (isGiaSuTinHoc24hAccount()) keys.reverse();
    // Mặc định bật âm thanh trừ khi người dùng tự tắt
    const saved = localStorage.getItem(keys[0]) ?? localStorage.getItem(keys[1]);
    return saved === null ? memoryMuted : saved === 'true';
  } catch {
    return memoryMuted;
  }
}

export function setSoundMuted(value) {
  const muted = Boolean(value);
  memoryMuted = muted;
  try {
    localStorage.setItem(SOUND_MUTE_STORAGE_KEY, String(muted));
    localStorage.setItem(GIASUTINHOC24H_SOUND_MUTE_KEY, String(muted));
  } catch {
    /* ignore storage error */
  }
  if (typeof window !== 'undefined') {
    [SOUND_MUTE_CHANGED_EVENT, GIASUTINHOC24H_SOUND_MUTE_EVENT].forEach((name) => {
      window.dispatchEvent(new CustomEvent(name, { detail: { muted } }));
    });
  }
  return muted;
}
