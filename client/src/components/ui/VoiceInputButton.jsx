import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Square } from 'lucide-react';
import { aiSupportAPI } from '../../services/api';
import { useToast } from '../../utils/useToast';

const MAX_SECONDS = 60;
// Giọng nói thường có RMS 0.05–0.2; phòng im dưới 0.005. Cần khoảng 0.3 giây có tiếng.
const VOICE_RMS = 0.015;
const MIN_VOICED_TICKS = 3;
const TICK_MS = 100;

const isSupported = () => typeof window !== 'undefined'
  && typeof window.MediaRecorder === 'function'
  && Boolean(navigator.mediaDevices?.getUserMedia)
  && Boolean(window.AudioContext || window.webkitAudioContext);

const pickMimeType = () => ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
  .find((type) => window.MediaRecorder.isTypeSupported?.(type)) || '';

const blobToBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

/** Bấm để nói, bấm lần nữa để dừng. Chữ chép được trả qua onText, không tự gửi. */
export default function VoiceInputButton({ onText, disabled = false, size = 34, className = '' }) {
  const toast = useToast();
  const [phase, setPhase] = useState('idle');
  const [seconds, setSeconds] = useState(0);
  const sessionRef = useRef(null);
  const aliveRef = useRef(true);
  const onTextRef = useRef(onText);
  useEffect(() => { onTextRef.current = onText; }, [onText]);

  const release = () => {
    const session = sessionRef.current;
    sessionRef.current = null;
    if (!session) return;
    clearInterval(session.timer);
    session.stream.getTracks().forEach((track) => track.stop());
    session.context.close().catch(() => {});
  };

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      // Đóng hộp hỏi khi đang ghi: bỏ đoạn ghi và tắt micro ngay.
      aliveRef.current = false;
      const recorder = sessionRef.current?.recorder;
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      release();
    };
  }, []);

  const finish = async (blob, voicedTicks) => {
    if (!aliveRef.current) return;
    if (voicedTicks < MIN_VOICED_TICKS) {
      setPhase('idle');
      toast.info('Mình chưa nghe thấy bạn nói. Bạn thử nói to hơn hoặc kiểm tra micro nhé.');
      return;
    }
    setPhase('sending');
    try {
      const result = await aiSupportAPI.transcribe({
        audioBase64: await blobToBase64(blob),
        mimeType: blob.type,
      });
      if (!result?.success) throw new Error(result?.message || '');
      const text = String(result.data?.text || '').trim();
      if (!aliveRef.current) return;
      if (text) onTextRef.current(text);
      else toast.info('Mình chưa nghe rõ. Bạn nói lại giúp mình nhé.');
    } catch (error) {
      if (aliveRef.current) toast.error(error?.message || 'Chưa chép được đoạn ghi âm. Bạn thử lại nhé.');
    } finally {
      if (aliveRef.current) setPhase('idle');
    }
  };

  const stop = () => {
    const recorder = sessionRef.current?.recorder;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
  };

  const start = async () => {
    setPhase('starting');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      setPhase('idle');
      toast.error('Chưa dùng được micro. Bạn cho phép micro trong trình duyệt rồi thử lại nhé.');
      return;
    }
    if (!aliveRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const context = new AudioContextClass();
    context.resume?.().catch(() => {});
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);

    const mimeType = pickMimeType();
    const recorder = new window.MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks = [];
    let voicedTicks = 0;
    let ticks = 0;
    recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data); };
    recorder.onstop = () => {
      release();
      const type = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
      void finish(new Blob(chunks, { type }), voicedTicks);
    };

    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i += 1) sum += samples[i] * samples[i];
      if (Math.sqrt(sum / samples.length) > VOICE_RMS) voicedTicks += 1;
      ticks += 1;
      setSeconds(Math.floor((ticks * TICK_MS) / 1000));
      if (ticks * TICK_MS >= MAX_SECONDS * 1000) stop();
    }, TICK_MS);

    sessionRef.current = { recorder, stream, context, timer };
    setSeconds(0);
    recorder.start();
    setPhase('recording');
  };

  if (!isSupported()) return null;

  const recording = phase === 'recording';
  const busy = phase === 'starting' || phase === 'sending';
  const label = recording ? 'Dừng ghi âm' : 'Nói để nhập chữ';

  return (
    <span className={`relative inline-flex shrink-0 items-center gap-1.5 ${className}`}>
      {recording ? (
        <span aria-live="polite" className="text-[11px] font-bold tabular-nums text-red-600 dark:text-red-400">
          {`0:${String(seconds).padStart(2, '0')}`}
        </span>
      ) : null}
      <button
        type="button"
        onClick={recording ? stop : start}
        disabled={busy || (disabled && !recording)}
        aria-label={label}
        aria-pressed={recording}
        title={label}
        style={{ width: size, height: size }}
        className={`flex items-center justify-center rounded-full transition cursor-pointer disabled:cursor-wait disabled:opacity-60 ${recording
          ? 'bg-red-600 text-white ring-4 ring-red-200 dark:ring-red-900/60 motion-safe:animate-pulse'
          : 'bg-[#F1F5F9] dark:bg-slate-800 text-[#475569] dark:text-slate-300 hover:bg-slate-200 hover:text-[#0F172A] dark:hover:bg-slate-700'
          }`}
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : recording ? <Square size={13} className="fill-current" /> : <Mic size={16} />}
      </button>
    </span>
  );
}
