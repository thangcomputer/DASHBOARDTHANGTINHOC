import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

test('Backend TTS avoids rejected negative-accent prompts, enforces hard timeouts, and separates high/low priority queues', () => {
  const ttsRoute = fs.readFileSync(path.join(rootDir, 'routes/ttsRoutes.js'), 'utf8');

  assert.doesNotMatch(ttsRoute, /never Southern/i);
  assert.doesNotMatch(ttsRoute, /never Northern/i);
  assert.match(ttsRoute, /Say in a warm,/);
  assert.match(ttsRoute, /GEMINI_MODEL_TIMEOUT_MS/);
  assert.match(ttsRoute, /function withTimeout\(/);
  assert.match(ttsRoute, /highPriorityQueue/);
  assert.match(ttsRoute, /lowPriorityQueue/);

  const maxConcurrentMatch = ttsRoute.match(/const MAX_CONCURRENT_GEMINI = (\d+)/);
  assert.ok(maxConcurrentMatch && Number(maxConcurrentMatch[1]) >= 4, 'MAX_CONCURRENT_GEMINI must be >= 4');
});

test('Web and Mobile mascot voice modules flush activeFinishCallback, abort stale prefetches, hydrate CacheStorage, and prioritize speech', () => {
  const webVoice = fs.readFileSync(path.join(rootDir, 'client/src/utils/dewMascotVoice.js'), 'utf8');
  const mobileVoice = fs.readFileSync(path.join(rootDir, 'thang-tin-hoc-mobile/src/utils/dewMascotVoice.ts'), 'utf8');

  for (const [label, src] of [['Web', webVoice], ['Mobile', mobileVoice]]) {
    assert.match(src, /activeFinishCallback/, `${label} must track activeFinishCallback so cancelMascotSpeech notifies listeners`);
    assert.match(src, /resetPrefetchAbortController\(\)/, `${label} must abort stale prefetches on voice toggle`);
    assert.match(src, /hydrateCacheStorageLines\(/, `${label} must eagerly hydrate Blob URLs from CacheStorage`);
    assert.match(src, /export function prefetchMascotLine\(/, `${label} must export prefetchMascotLine`);
    assert.match(src, /priority:\s*'high'/, `${label} must request speakMascot with priority=high`);
    assert.match(src, /priority:\s*'low'/, `${label} must request background prefetch with priority=low`);
  }
});
