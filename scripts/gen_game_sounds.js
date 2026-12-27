'use strict';
// Sinh các file WAV native còn thiếu cho bộ âm thanh game (offline, không cần thư viện).
const fs = require('fs');
const path = require('path');

const RATE = 22050;
const OUT = path.join(__dirname, '../thang-tin-hoc-mobile/src/assets/audio');

function render(notes, total, type, volume) {
  const n = Math.ceil(total * RATE);
  const buf = new Float32Array(n);
  for (const { freq, at = 0, dur = 0.14, slideTo } of notes) {
    const s = Math.floor(at * RATE);
    const len = Math.floor(dur * RATE);
    let phase = 0;
    for (let i = 0; i < len && s + i < n; i += 1) {
      const t = i / len;
      const f = slideTo ? freq * Math.pow(slideTo / freq, t) : freq;
      phase += (2 * Math.PI * f) / RATE;
      let v;
      if (type === 'saw') v = 2 * ((phase / (2 * Math.PI)) % 1) - 1;
      else if (type === 'tri') v = (2 / Math.PI) * Math.asin(Math.sin(phase));
      else v = Math.sin(phase);
      const attack = Math.min(1, i / (RATE * 0.012));
      const env = attack * Math.pow(1 - t, 1.6);
      buf[s + i] += v * env * volume;
    }
  }
  return buf;
}

function writeWav(name, samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32767, i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  fs.writeFileSync(path.join(OUT, name), Buffer.concat([h, data]));
  console.log('wrote', name, data.length + 44, 'bytes');
}

writeWav('game-streak.wav', render([{ freq: 587.33, dur: 0.12 }, { freq: 783.99, at: 0.08, dur: 0.12 }, { freq: 1174.66, at: 0.16, dur: 0.3 }], 0.5, 'tri', 0.35));
writeWav('game-lightning.wav', render([
  { freq: 1400, dur: 0.14, slideTo: 180 }, { freq: 523, at: 0.1, dur: 0.14 }, { freq: 659, at: 0.18, dur: 0.14 },
  { freq: 784, at: 0.26, dur: 0.16 }, { freq: 1046, at: 0.36, dur: 0.35 }, { freq: 1319, at: 0.46, dur: 0.45 },
], 0.95, 'tri', 0.3));
writeWav('game-mascot-victory.wav', render([
  { freq: 523, dur: 0.18 }, { freq: 659, at: 0.14, dur: 0.18 }, { freq: 784, at: 0.28, dur: 0.18 },
  { freq: 1046, at: 0.42, dur: 0.26 }, { freq: 1318, at: 0.58, dur: 0.3 }, { freq: 1568, at: 0.74, dur: 0.6 },
], 1.35, 'tri', 0.32));
writeWav('game-chest.wav', render([
  { freq: 180, dur: 0.18, slideTo: 120 }, { freq: 392, at: 0.2, dur: 0.12 }, { freq: 523, at: 0.3, dur: 0.12 },
  { freq: 659, at: 0.4, dur: 0.14 }, { freq: 784, at: 0.5, dur: 0.16 }, { freq: 1046, at: 0.62, dur: 0.5 },
  { freq: 1568, at: 0.7, dur: 0.45 },
], 1.25, 'tri', 0.3));
