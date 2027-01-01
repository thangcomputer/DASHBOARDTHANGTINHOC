import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import { Mic, Square } from 'lucide-react-native';

import { transcribeSpeech } from '../../services/aiSupportApi';

const MAX_SECONDS = 60;
const TICK_MS = 100;
// Giọng nói thường trên -35 dBFS, phòng im dưới -50. Cần khoảng 0,3 giây có tiếng.
const VOICE_DBFS = -40;
const MIN_VOICED_TICKS = 3;

const RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  numberOfChannels: 1,
  bitRate: 64000,
  isMeteringEnabled: true,
};

type Props = {
  onText: (text: string) => void;
  onNotice: (message: string) => void;
  disabled?: boolean;
  lang?: 'vi' | 'en';
  size?: number;
  /** Báo đang ghi hoặc đang chép, để nơi dùng không gỡ nút giữa chừng. */
  onActiveChange?: (active: boolean) => void;
};

const setRecordingMode = (allowsRecording: boolean) => setAudioModeAsync({
  playsInSilentMode: true,
  allowsRecording,
  interruptionMode: 'mixWithOthers',
}).catch(() => {});

async function readRecording(uri: string) {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    return { audioBase64: dataUrl.split(',')[1] || '', mimeType: blob.type || 'audio/webm' };
  }
  const audioBase64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
  // Đoạn ghi chỉ cần để chép lời, xóa ngay sau khi đọc.
  await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
  return { audioBase64, mimeType: 'audio/mp4' };
}

/** Bấm để nói, bấm lần nữa để dừng. Chữ chép được trả qua onText, không tự gửi. */
export function VoiceInputButton({ onText, onNotice, disabled = false, lang = 'vi', size = 32, onActiveChange }: Props) {
  const recorder = useAudioRecorder(RECORDING_OPTIONS);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'recording' | 'sending'>('idle');
  const [seconds, setSeconds] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingRef = useRef(false);
  const aliveRef = useRef(true);
  const levelRef = useRef({ samples: 0, voiced: 0 });
  const handlersRef = useRef({ onText, onNotice });
  handlersRef.current = { onText, onNotice };
  const isEn = lang === 'en';

  const clearTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const active = phase !== 'idle';
  useEffect(() => {
    onActiveChange?.(active);
    return () => onActiveChange?.(false);
  }, [active, onActiveChange]);

  // Layout effect để dừng ghi trước khi expo-audio giải phóng recorder.
  useLayoutEffect(() => () => {
    clearTimer();
    if (!recordingRef.current) return;
    recordingRef.current = false;
    void Promise.resolve()
      .then(() => recorder.stop())
      .catch(() => {})
      .then(() => setRecordingMode(false));
  }, [recorder]);

  const stop = async () => {
    if (!recordingRef.current) return;
    recordingRef.current = false;
    clearTimer();
    setPhase('sending');
    try {
      await recorder.stop();
      await setRecordingMode(false);
      const { samples, voiced } = levelRef.current;
      if (samples > 0 && voiced < MIN_VOICED_TICKS) {
        handlersRef.current.onNotice(isEn
          ? "I couldn't hear you. Please speak a bit louder or check the microphone."
          : 'Mình chưa nghe thấy bạn nói. Bạn thử nói to hơn hoặc kiểm tra micro nhé.');
        return;
      }
      if (!recorder.uri) throw new Error('');
      const text = await transcribeSpeech({ ...(await readRecording(recorder.uri)), lang });
      if (!aliveRef.current) return;
      if (text) handlersRef.current.onText(text);
      else handlersRef.current.onNotice(isEn ? "I didn't catch that. Please say it again." : 'Mình chưa nghe rõ. Bạn nói lại giúp mình nhé.');
    } catch (error) {
      if (!aliveRef.current) return;
      handlersRef.current.onNotice(error instanceof Error && error.message
        ? error.message
        : (isEn ? 'Could not transcribe. Please try again.' : 'Chưa chép được đoạn ghi âm. Bạn thử lại nhé.'));
    } finally {
      if (aliveRef.current) setPhase('idle');
    }
  };

  const start = async () => {
    setPhase('starting');
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        handlersRef.current.onNotice(isEn
          ? 'Please allow microphone access in Settings to use voice input.'
          : 'Bạn cho phép micro trong Cài đặt của máy để dùng ghi âm nhé.');
        setPhase('idle');
        return;
      }
      await setRecordingMode(true);
      await recorder.prepareToRecordAsync();
      if (!aliveRef.current) return;
      recorder.record();
    } catch {
      await setRecordingMode(false);
      if (!aliveRef.current) return;
      handlersRef.current.onNotice(isEn ? 'Could not open the microphone.' : 'Chưa mở được micro. Bạn thử lại nhé.');
      setPhase('idle');
      return;
    }
    recordingRef.current = true;
    levelRef.current = { samples: 0, voiced: 0 };
    let ticks = 0;
    setSeconds(0);
    setPhase('recording');
    timerRef.current = setInterval(() => {
      const { metering } = recorder.getStatus();
      if (typeof metering === 'number') {
        levelRef.current.samples += 1;
        if (metering > VOICE_DBFS) levelRef.current.voiced += 1;
      }
      ticks += 1;
      setSeconds(Math.floor((ticks * TICK_MS) / 1000));
      if (ticks * TICK_MS >= MAX_SECONDS * 1000) void stop();
    }, TICK_MS);
  };

  const recording = phase === 'recording';
  const busy = phase === 'starting' || phase === 'sending';
  const label = recording
    ? (isEn ? 'Stop recording' : 'Dừng ghi âm')
    : (isEn ? 'Speak to type' : 'Nói để nhập chữ');

  return (
    <View style={styles.wrap}>
      {recording ? <Text style={styles.time}>{`0:${String(seconds).padStart(2, '0')}`}</Text> : null}
      <Pressable
        onPress={() => void (recording ? stop() : start())}
        disabled={busy || (disabled && !recording)}
        style={[styles.button, { width: size, height: size, borderRadius: size / 2 }, recording && styles.buttonRecording, disabled && !recording && styles.buttonDisabled]}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: busy || disabled, busy, selected: recording }}
      >
        {busy ? (
          <ActivityIndicator size="small" color="#64748B" />
        ) : recording ? (
          <Square size={12} color="#FFFFFF" fill="#FFFFFF" />
        ) : (
          <Mic size={17} color="#475569" />
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 0 },
  time: { color: '#DC2626', fontSize: 11, fontWeight: '700', fontVariant: ['tabular-nums'] },
  button: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#F1F5F9' },
  buttonRecording: { backgroundColor: '#DC2626' },
  buttonDisabled: { opacity: 0.5 },
});
