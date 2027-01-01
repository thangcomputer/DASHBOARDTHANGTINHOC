import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { DEFAULT_EFFECT_VOLUME, normalizeEffectVolume } from '../../../shared/feedback/effectVolume.mjs';

const soundPreferenceKey = 'mobile_sound_enabled';
const soundPreferenceEvent = 'mobile:sound-preference-changed';
let cachedSoundEnabled: boolean | null = null;

export async function getMobileSoundEnabled() {
  if (cachedSoundEnabled !== null) return cachedSoundEnabled;
  try {
    const enabled = (await AsyncStorage.getItem(soundPreferenceKey)) !== 'false';
    cachedSoundEnabled = enabled;
    return enabled;
  } catch (error) {
    console.error('Không thể tải tùy chọn âm thanh.', error);
    throw error;
  }
}

export async function setMobileSoundEnabled(enabled: boolean) {
  try {
    cachedSoundEnabled = enabled;
    await AsyncStorage.setItem(soundPreferenceKey, String(enabled));
    DeviceEventEmitter.emit(soundPreferenceEvent, enabled);
  } catch (error) {
    console.error('Không thể lưu tùy chọn âm thanh.', error);
    throw error;
  }
}

export function subscribeToMobileSoundPreference(listener: (enabled: boolean) => void) {
  const subscription = DeviceEventEmitter.addListener(soundPreferenceEvent, listener);
  return () => subscription.remove();
}

const effectVolumeKey = 'mobile_effect_volume';
const effectVolumeEvent = 'mobile:effect-volume-changed';
let effectVolume = DEFAULT_EFFECT_VOLUME;

void AsyncStorage.getItem(effectVolumeKey)
  .then((saved) => {
    effectVolume = normalizeEffectVolume(saved);
    DeviceEventEmitter.emit(effectVolumeEvent, effectVolume);
  })
  .catch(() => {});

/** Âm lượng hiệu ứng theo phần trăm; không áp dụng cho chuông cuộc gọi. */
export const getEffectVolume = () => effectVolume;

/** Hệ số 0..1 để nhân vào âm lượng của từng tiếng. */
export const getEffectGain = () => effectVolume / 100;

export function setEffectVolume(level: number) {
  effectVolume = normalizeEffectVolume(level);
  DeviceEventEmitter.emit(effectVolumeEvent, effectVolume);
  void AsyncStorage.setItem(effectVolumeKey, String(effectVolume)).catch(() => {});
}

export function subscribeToEffectVolume(listener: (level: number) => void) {
  const subscription = DeviceEventEmitter.addListener(effectVolumeEvent, listener);
  return () => subscription.remove();
}
