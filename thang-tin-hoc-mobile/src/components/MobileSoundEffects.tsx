import React, { useEffect, useRef, useState } from 'react';
import { AppState, DeviceEventEmitter } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { SOCKET_EVENTS } from '../services/socketService';
import { getMobileSoundEnabled, subscribeToMobileSoundPreference } from '../services/soundPreferences';
import { hydrateDewNotifSoundPrefs, playDewNotificationSound } from '../utils/dewNotificationSounds';

export const MobileSoundEffects = React.memo(function MobileSoundEffects({ incomingCall }: { incomingCall: boolean }) {
  const ringtonePlayerRef = useRef<AudioPlayer | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean | null>(null);
  const [appIsActive, setAppIsActive] = useState(AppState.currentState === 'active');
  const lastMessageSoundAt = useRef(0);
  const lastNotificationSoundAt = useRef(0);

  useEffect(() => {
    void hydrateDewNotifSoundPrefs();
  }, []);

  useEffect(() => {
    let active = true;
    getMobileSoundEnabled()
      .then((enabled) => {
        if (active) setSoundEnabled(enabled);
      })
      .catch((error: unknown) => {
        console.error('Không thể tải tùy chọn âm thanh thông báo.', error);
        if (active) setSoundEnabled(false);
      });
    const unsubscribe = subscribeToMobileSoundPreference(setSoundEnabled);
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      setAppIsActive(state === 'active');
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    }).catch((error: unknown) => {
      console.warn('Không thể bật chế độ âm thanh thông báo.', error);
    });
  }, []);

  useEffect(() => () => {
    const player = ringtonePlayerRef.current;
    ringtonePlayerRef.current = null;
    if (player) {
      try {
        player.pause();
        player.remove?.();
      } catch {
        // ignore release error
      }
    }
  }, []);

  useEffect(() => {
    if (soundEnabled !== true || !incomingCall || !appIsActive) {
      const player = ringtonePlayerRef.current;
      if (player) {
        player.pause();
        void player.seekTo(0).catch((error: unknown) => {
          console.warn('Không thể dừng nhạc chuông cuộc gọi đến.', error);
        });
      }
      return undefined;
    }

    let stopped = false;
    if (!ringtonePlayerRef.current) {
      ringtonePlayerRef.current = createAudioPlayer(require('../assets/audio/incoming-call-ringtone.wav'));
    }
    const player = ringtonePlayerRef.current;
    player.loop = true;
    player.volume = 1;
    void player.seekTo(0)
      .then(() => {
        if (!stopped) player.play();
      })
      .catch((error: unknown) => {
        console.warn('Không thể phát nhạc chuông cuộc gọi đến.', error);
      });
    return () => {
      stopped = true;
      player.pause();
      void player.seekTo(0).catch((error: unknown) => {
        console.warn('Không thể dừng nhạc chuông cuộc gọi đến.', error);
      });
    };
  }, [appIsActive, incomingCall, soundEnabled]);

  useEffect(() => {
    if (soundEnabled === false) return undefined;
    const playMessageSound = () => {
      if (!appIsActive) return;
      const now = Date.now();
      if (now - lastMessageSoundAt.current < 900) return;
      lastMessageSoundAt.current = now;
      void playDewNotificationSound();
    };
    const playNotificationSound = () => {
      if (!appIsActive) return;
      const now = Date.now();
      if (now - lastNotificationSoundAt.current < 1200) return;
      lastNotificationSoundAt.current = now;
      void playDewNotificationSound();
    };
    const subscriptions = [
      DeviceEventEmitter.addListener(SOCKET_EVENTS.NOTIFICATION, playNotificationSound),
      DeviceEventEmitter.addListener(SOCKET_EVENTS.MESSAGE_RECEIVED, playMessageSound),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [appIsActive, soundEnabled]);

  return null;
});
