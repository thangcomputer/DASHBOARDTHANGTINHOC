import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';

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
