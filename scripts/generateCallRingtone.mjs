/**
 * Tạo nhạc chuông cuộc gọi đến riêng của GiaSuTinHoc24h (giai điệu tự soạn, tổng hợp bằng code).
 * Chạy: node scripts/generateCallRingtone.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUTS = [
  'thang-tin-hoc-mobile/src/assets/audio/incoming-call-ringtone.wav',
  'client/public/audio/incoming-call-ringtone.wav',
];
const RATE = 24000;
const BEAT = 0.15;
const LENGTH_BEATS = 28;
const TARGET_RMS = 0.33;
const CEILING = 0.96;

// [phách, nốt MIDI, độ mạnh]: câu hỏi đi lên, câu trả lời đi xuống, kết bằng hai tiếng chuông đôi.
const MELODY = [
  [0, 79, 1], [1, 83, 0.9], [2, 86, 1], [4, 91, 1], [5, 88, 0.9], [6, 86, 1],
  [8, 81, 1], [9, 84, 0.9], [10, 88, 1], [12, 93, 1], [13, 91, 0.9], [14, 88, 1],
  [16, 86, 1], [17, 91, 1], [19, 86, 1], [20, 91, 1], [22, 95, 1], [23, 95, 1],
];
const BASS = [[0, 67], [4, 71], [8, 69], [12, 72], [16, 74], [19, 74], [22, 67]];
// Bồi âm 1–5 kHz giúp loa điện thoại nhỏ vẫn nghe rõ.
const PARTIALS = [[1, 1, 5], [2, 0.55, 7], [3, 0.32, 9], [4.02, 0.2, 14]];

const total = Math.round(LENGTH_BEATS * BEAT * RATE);
const mix = new Float64Array(total);
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function strike(beat, midi, level) {
  const start = Math.round(beat * BEAT * RATE);
  for (let i = 0; start + i < total; i += 1) {
    const t = i / RATE;
    let value = 0;
    for (const [ratio, amp, decay] of PARTIALS) {
      const f = hz(midi) * ratio;
      if (f < RATE * 0.45) value += amp * Math.exp(-decay * t) * Math.sin(2 * Math.PI * f * t);
    }
    mix[start + i] += value * level * Math.min(1, t / 0.004);
  }
}
MELODY.forEach(([beat, midi, level]) => strike(beat, midi, level));
BASS.forEach(([beat, midi]) => strike(beat, midi, 0.45));

const fade = Math.round(0.08 * RATE);
for (let i = 0; i < fade; i += 1) mix[total - 1 - i] *= i / fade;

const render = (drive) => mix.map((x) => Math.tanh(x * drive) * CEILING);
const rms = (data) => Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length);
let low = 0.05;
let high = 20;
for (let i = 0; i < 40; i += 1) {
  const mid = (low + high) / 2;
  if (rms(render(mid)) < TARGET_RMS) low = mid; else high = mid;
}
const samples = render(low);

const wav = Buffer.alloc(44 + total * 2);
wav.write('RIFF', 0); wav.writeUInt32LE(36 + total * 2, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28);
wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(total * 2, 40);
samples.forEach((x, i) => wav.writeInt16LE(Math.round(x * 32767), 44 + i * 2));

for (const file of OUTPUTS) fs.writeFileSync(path.join(ROOT, file), wav);
console.log(`Đã tạo ${(total / RATE).toFixed(2)} giây, RMS ${(20 * Math.log10(rms(samples))).toFixed(1)} dBFS, drive ${low.toFixed(2)}`);
