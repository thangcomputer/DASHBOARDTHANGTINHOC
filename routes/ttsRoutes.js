const express = require('express');
const axios = require('axios');
const crypto = require('crypto');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');

const router = express.Router();

const TTS_CACHE = new Map();
const MAX_CACHE_ENTRIES = 320;
const INFLIGHT = new Map();
const TTS_VERSION = 'v8';
const DISK_CACHE_DIR = path.join(os.tmpdir(), `dewskill-mascot-tts-${TTS_VERSION}`);
const LEGACY_CACHE_VERSIONS = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7'];

// Dọn các thư mục cache cũ (có thể chứa WAV bị model đọc nhầm prompt tiếng Anh)
void Promise.allSettled(
  LEGACY_CACHE_VERSIONS.map((ver) => fs.rm(path.join(os.tmpdir(), `dewskill-mascot-tts-${ver}`), { recursive: true, force: true })),
);

let diskDirReady = false;
async function ensureDiskCacheDir() {
  if (diskDirReady) return true;
  try {
    await fs.mkdir(DISK_CACHE_DIR, { recursive: true });
    diskDirReady = true;
    return true;
  } catch {
    return false;
  }
}

function diskCachePath(cacheKey) {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  return path.join(DISK_CACHE_DIR, `${hash}.wav`);
}

function getMaxReasonableDurationSec(text) {
  // Giọng đọc tự nhiên ~12-20 ký tự/giây (~0.05-0.08s/ký tự).
  // Nếu audio dài bất thường (model bịa thêm câu hoặc đọc lọt nội dung khác) -> từ chối, không phát & không cache.
  const len = String(text || '').trim().length;
  return Math.max(4.5, Math.min(13, Math.ceil(len * 0.12) + 2.4));
}

function parseWavPcm(wavBuffer) {
  if (!Buffer.isBuffer(wavBuffer) || wavBuffer.length <= 44) return null;
  if (wavBuffer.toString('ascii', 0, 4) !== 'RIFF' || wavBuffer.toString('ascii', 8, 12) !== 'WAVE') {
    return null;
  }
  let offset = 12;
  let audioFormat = 1;
  let channels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;
    const bodyEnd = Math.min(wavBuffer.length, bodyStart + chunkSize);
    if (chunkId === 'fmt ' && bodyStart + 16 <= wavBuffer.length) {
      audioFormat = wavBuffer.readUInt16LE(bodyStart);
      channels = wavBuffer.readUInt16LE(bodyStart + 2) || 1;
      sampleRate = wavBuffer.readUInt32LE(bodyStart + 4) || 24000;
      bitsPerSample = wavBuffer.readUInt16LE(bodyStart + 14) || 16;
    } else if (chunkId === 'data') {
      const pcm = wavBuffer.subarray(bodyStart, bodyEnd);
      const bytesPerSec = sampleRate * channels * (bitsPerSample / 8);
      const durationSec = bytesPerSec > 0 ? pcm.length / bytesPerSec : 0;
      return { audioFormat, channels, sampleRate, bitsPerSample, pcm, durationSec };
    }
    offset = bodyStart + chunkSize + (chunkSize % 2);
  }
  return null;
}

async function readDiskCache(cacheKey, text = '') {
  try {
    const buf = await fs.readFile(diskCachePath(cacheKey));
    if (buf && buf.length > 44) {
      const parsed = parseWavPcm(buf);
      if (parsed && text && parsed.durationSec > getMaxReasonableDurationSec(text)) {
        void fs.unlink(diskCachePath(cacheKey)).catch(() => {});
        return null;
      }
      return {
        buffer: buf,
        contentType: 'audio/wav',
        engine: 'disk-cache',
        cacheable: true,
      };
    }
  } catch {
    // cache miss
  }
  return null;
}

async function writeDiskCache(cacheKey, buffer) {
  try {
    if (!buffer || buffer.length <= 44) return;
    if (!(await ensureDiskCacheDir())) return;
    await fs.writeFile(diskCachePath(cacheKey), buffer);
  } catch {
    // ignore disk cache write errors
  }
}

// Chỉ giữ các model neural TTS nhận diện chuẩn chỉ dẫn vùng miền Bắc/Nam & giới tính Nam/Nữ.
const GEMINI_TTS_MODELS = [
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-pro-preview-tts',
];

let cachedGenAiClient = null;
function getGenAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedGenAiClient) {
    cachedGenAiClient = new GoogleGenAI({ apiKey });
  }
  return cachedGenAiClient;
}

// Giới hạn đồng thời + phân luồng ưu tiên để bấm đáp án (high) không bao giờ bị prefetch nền (low) làm nghẽn
const MAX_CONCURRENT_GEMINI = 4;
const MAX_LOW_CONCURRENT_GEMINI = 3;
const MIN_LOW_GEMINI_GAP_MS = 180;
const GEMINI_MODEL_TIMEOUT_MS = {
  'gemini-3.1-flash-tts-preview': 9000,
  'gemini-2.5-pro-preview-tts': 12000,
};
let activeGeminiCalls = 0;
let lastLowGeminiStartAt = 0;
const highPriorityQueue = [];
const lowPriorityQueue = [];

function withTimeout(promise, ms, label = 'timeout') {
  let timer = null;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

function drainGeminiQueues() {
  while (highPriorityQueue.length > 0 && activeGeminiCalls < MAX_CONCURRENT_GEMINI) {
    const next = highPriorityQueue.shift();
    if (next) next();
  }
  while (lowPriorityQueue.length > 0 && activeGeminiCalls < MAX_LOW_CONCURRENT_GEMINI) {
    const next = lowPriorityQueue.shift();
    if (next) next();
  }
}

function withGeminiSlot(fn, priority = 'high') {
  const isLow = priority === 'low';
  return new Promise((resolve, reject) => {
    const run = async () => {
      activeGeminiCalls += 1;
      try {
        if (isLow) {
          const waitMs = Math.max(0, MIN_LOW_GEMINI_GAP_MS - (Date.now() - lastLowGeminiStartAt));
          if (waitMs > 0) {
            await new Promise((r) => setTimeout(r, waitMs));
          }
          lastLowGeminiStartAt = Date.now();
        }
        resolve(await fn());
      } catch (err) {
        reject(err);
      } finally {
        activeGeminiCalls -= 1;
        drainGeminiQueues();
      }
    };
    const cap = isLow ? MAX_LOW_CONCURRENT_GEMINI : MAX_CONCURRENT_GEMINI;
    if (activeGeminiCalls < cap) {
      void run();
    } else if (isLow) {
      lowPriorityQueue.push(() => { void run(); });
    } else {
      highPriorityQueue.push(() => { void run(); });
    }
  });
}

/**
 * Cắt gọn khoảng lặng đầu/cuối PCM16 (giữ đệm siêu gọn 20ms đầu & 50ms cuối)
 * để bấm đáp án là phát âm thanh tức thì 0ms và kết thúc câu gọn gàng.
 */
function trimPcm16Silence(pcmBuffer, sampleRate = 24000, threshold = 280) {
  const totalSamples = Math.floor(pcmBuffer.length / 2);
  if (totalSamples < sampleRate * 0.2) return pcmBuffer;

  let startSample = 0;
  while (startSample < totalSamples && Math.abs(pcmBuffer.readInt16LE(startSample * 2)) < threshold) {
    startSample += 1;
  }
  let endSample = totalSamples - 1;
  while (endSample > startSample && Math.abs(pcmBuffer.readInt16LE(endSample * 2)) < threshold) {
    endSample -= 1;
  }

  if (endSample <= startSample) return pcmBuffer;

  const leadPad = Math.floor(sampleRate * 0.02);
  const trailPad = Math.floor(sampleRate * 0.05);
  const safeStart = Math.max(0, startSample - leadPad);
  const safeEnd = Math.min(totalSamples, endSample + trailPad);
  return pcmBuffer.subarray(safeStart * 2, safeEnd * 2);
}

function pcm16ToWav(pcmBuffer, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const trimmed = trimPcm16Silence(pcmBuffer, sampleRate);
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const dataSize = trimmed.length;
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, trimmed]);
}

function setCachedAudio(key, entry) {
  if (TTS_CACHE.has(key)) TTS_CACHE.delete(key);
  TTS_CACHE.set(key, entry);
  while (TTS_CACHE.size > MAX_CACHE_ENTRIES) {
    const oldestKey = TTS_CACHE.keys().next().value;
    if (oldestKey === undefined) break;
    TTS_CACHE.delete(oldestKey);
  }
}

function isRetryableRateLimitError(err) {
  const msg = String(err?.message || err || '');
  const status = Number(err?.status || err?.code || 0);
  const isRateLimited = status === 429 || /429|RESOURCE_EXHAUSTED/i.test(msg);
  if (!isRateLimited) return false;
  return !/per_day|RequestsPerDay/i.test(msg);
}

async function synthesizeWithGeminiModel(ai, model, text, lang, gender, region, promptStyle = 'default') {
  const isEn = lang === 'en';
  const isMale = gender === 'male';
  const isNorthern = region === 'bac';
  // Giữ cố định Fenrir (Nam) & Kore (Nữ) trên mọi model và ép chỉ dẫn vùng miền cho tiếng Việt
  const voiceName = isMale ? 'Fenrir' : 'Kore';
  const languageCode = isEn ? 'en-US' : 'vi-VN';
  const promptText = isEn
    ? text
    : promptStyle === 'tag'
      ? (isNorthern
          ? `[Northern Vietnamese accent] ${text}`
          : `[Southern Vietnamese accent] ${text}`)
      : isNorthern
        ? (isMale
            ? `Say in a warm, friendly Northern Vietnamese (Hanoi) accent: ${text}`
            : `Say in a warm, cheerful Northern Vietnamese (Hanoi) accent: ${text}`)
        : (isMale
            ? `Say in a warm, friendly Southern Vietnamese (Saigon) accent: ${text}`
            : `Say in a warm, cheerful Southern Vietnamese (Saigon) accent: ${text}`);

  const timeoutMs = GEMINI_MODEL_TIMEOUT_MS[model] || 10000;
  const res = await withTimeout(
    ai.models.generateContent({
      model,
      contents: [{ parts: [{ text: promptText }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          languageCode,
          voiceConfig: { prebuiltVoiceConfig: { voiceName } },
        },
      },
    }),
    timeoutMs,
    `TTS timeout (${model})`,
  );

  const inlineData = res?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!inlineData?.data) return null;
  const raw = Buffer.from(inlineData.data, 'base64');
  if (!raw.length) return null;

  const maxSec = getMaxReasonableDurationSec(text);
  const mime = String(inlineData.mimeType || '').toLowerCase();

  if (mime.includes('pcm') || mime.includes('l16')) {
    const rateMatch = mime.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
    const wav = pcm16ToWav(raw, sampleRate);
    const durationSec = (wav.length - 44) / (sampleRate * 2);
    if (durationSec <= 0.15 || durationSec > maxSec) return null;
    return {
      buffer: wav,
      contentType: 'audio/wav',
      engine: model,
      cacheable: true,
    };
  }

  if (mime.includes('wav') || (raw.length > 44 && raw.toString('ascii', 0, 4) === 'RIFF')) {
    const parsed = parseWavPcm(raw);
    if (parsed && parsed.audioFormat === 1 && parsed.bitsPerSample === 16 && parsed.channels === 1) {
      const wav = pcm16ToWav(parsed.pcm, parsed.sampleRate, parsed.channels, parsed.bitsPerSample);
      const durationSec = (wav.length - 44) / (parsed.sampleRate * parsed.channels * (parsed.bitsPerSample / 8));
      if (durationSec <= 0.15 || durationSec > maxSec) return null;
      return {
        buffer: wav,
        contentType: 'audio/wav',
        engine: model,
        cacheable: true,
      };
    }
    if (parsed && (parsed.durationSec <= 0.15 || parsed.durationSec > maxSec)) {
      return null;
    }
    return {
      buffer: raw,
      contentType: 'audio/wav',
      engine: model,
      cacheable: true,
    };
  }

  return {
    buffer: raw,
    contentType: inlineData.mimeType || 'audio/mpeg',
    engine: model,
    cacheable: true,
  };
}

async function synthesizeWithGemini(text, lang, gender, region, priority = 'high') {
  const ai = getGenAiClient();
  if (!ai) return null;

  return withGeminiSlot(async () => {
    for (let i = 0; i < GEMINI_TTS_MODELS.length; i += 1) {
      const model = GEMINI_TTS_MODELS[i];
      try {
        const audio = await synthesizeWithGeminiModel(ai, model, text, lang, gender, region, 'default');
        if (audio?.buffer?.length) return audio;
        if (i === 0 && lang !== 'en') {
          const taggedAudio = await synthesizeWithGeminiModel(ai, model, text, lang, gender, region, 'tag');
          if (taggedAudio?.buffer?.length) return taggedAudio;
        }
      } catch (err) {
        if (i === 0 && isRetryableRateLimitError(err)) {
          await new Promise((r) => setTimeout(r, 900));
          try {
            const retried = await synthesizeWithGeminiModel(ai, model, text, lang, gender, region, 'default');
            if (retried?.buffer?.length) return retried;
          } catch {
            // Chuyển sang model vùng miền kế tiếp nếu lần thử lại vẫn gặp lỗi
          }
        }
      }
    }
    return null;
  }, priority);
}

async function synthesizeWithGoogleFallback(text, lang) {
  const res = await axios.get('https://translate.googleapis.com/translate_tts', {
    params: {
      ie: 'UTF-8',
      q: text,
      tl: lang === 'en' ? 'en' : 'vi',
      client: 'gtx',
    },
    responseType: 'arraybuffer',
    timeout: 7000,
    headers: { 'User-Agent': 'Mozilla/5.0' },
  });
  const buf = Buffer.from(res.data);
  if (!buf.length) return null;
  return {
    buffer: buf,
    contentType: 'audio/mpeg',
    engine: 'fallback',
    cacheable: false,
  };
}

// GET /api/tts/mascot?text=...&lang=vi|en&gender=female|male&region=nam|bac
router.get('/mascot', async (req, res) => {
  try {
    const rawText = String(req.query.text || '').trim().replace(/\s+/g, ' ');
    if (!rawText) {
      return res.status(400).json({ success: false, message: 'Thiếu nội dung text' });
    }
    const text = rawText.slice(0, 220);
    const lang = String(req.query.lang || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const gender = String(req.query.gender || 'female').toLowerCase() === 'male' ? 'male' : 'female';
    const region = String(req.query.region || 'nam').toLowerCase() === 'bac' ? 'bac' : 'nam';
    const priority = String(req.query.priority || 'high').toLowerCase() === 'low' ? 'low' : 'high';
    const cacheKey = `${TTS_VERSION}:${lang}:${region}:${gender}:${text}`;

    const cached = TTS_CACHE.get(cacheKey);
    if (cached) {
      res.set('Content-Type', cached.contentType);
      res.set('Cache-Control', 'public, max-age=86400');
      res.set('Access-Control-Expose-Headers', 'X-TTS-Engine, X-TTS-Cache, X-TTS-Region, X-TTS-Gender');
      res.set('X-TTS-Engine', cached.engine || 'gemini');
      res.set('X-TTS-Cache', 'HIT');
      res.set('X-TTS-Region', region);
      res.set('X-TTS-Gender', gender);
      return res.send(cached.buffer);
    }

    const fromDisk = await readDiskCache(cacheKey, text);
    if (fromDisk) {
      setCachedAudio(cacheKey, fromDisk);
      res.set('Content-Type', fromDisk.contentType);
      res.set('Cache-Control', 'public, max-age=86400');
      res.set('Access-Control-Expose-Headers', 'X-TTS-Engine, X-TTS-Cache, X-TTS-Region, X-TTS-Gender');
      res.set('X-TTS-Engine', fromDisk.engine);
      res.set('X-TTS-Cache', 'DISK');
      res.set('X-TTS-Region', region);
      res.set('X-TTS-Gender', gender);
      return res.send(fromDisk.buffer);
    }

    let pending = INFLIGHT.get(cacheKey);
    if (!pending) {
      pending = (async () => {
        let result = null;
        try {
          result = await synthesizeWithGemini(text, lang, gender, region, priority);
        } catch {
          result = null;
        }
        // Tuyệt đối KHÔNG fallback sang Google Translate TTS cho tiếng Việt (vì luôn phát giọng Nữ miền Bắc)
        if (!result && lang === 'en') {
          result = await synthesizeWithGoogleFallback(text, lang);
        }
        if (result && result.cacheable) {
          setCachedAudio(cacheKey, result);
          if (result.contentType === 'audio/wav') {
            void writeDiskCache(cacheKey, result.buffer);
          }
        }
        return result;
      })().finally(() => {
        INFLIGHT.delete(cacheKey);
      });
      INFLIGHT.set(cacheKey, pending);
    }

    const audio = await pending;
    if (!audio?.buffer?.length) {
      return res.status(503).json({ success: false, message: 'Không thể tạo giọng đọc đúng vùng miền lúc này' });
    }

    res.set('Content-Type', audio.contentType);
    res.set('Cache-Control', audio.cacheable ? 'public, max-age=86400' : 'no-store');
    res.set('Access-Control-Expose-Headers', 'X-TTS-Engine, X-TTS-Cache, X-TTS-Region, X-TTS-Gender');
    res.set('X-TTS-Engine', audio.engine || 'fallback');
    res.set('X-TTS-Cache', 'MISS');
    res.set('X-TTS-Region', region);
    res.set('X-TTS-Gender', gender);
    return res.send(audio.buffer);
  } catch (err) {
    return res.status(503).json({
      success: false,
      message: err?.message || 'Lỗi tạo giọng đọc',
    });
  }
});

module.exports = router;
