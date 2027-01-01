import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHapticGate } from '../../shared/feedback/hapticGate.mjs';
import {
  COMBO_CELEBRATION_TIERS,
  comboHapticEvents,
  comboParticles,
  comboScaleStops,
  comboTier,
  comboTimeline,
  comboVibratePattern,
} from '../../shared/dailyPractice/comboCelebration.mjs';

const read = (file) => fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

test('mỗi mốc đếm đủ số câu, bung ra sau nhịp cuối và kết thúc đúng kích thước', () => {
  for (const tier of COMBO_CELEBRATION_TIERS) {
    const { ticks, hit, end, displayMs } = comboTimeline(tier);
    assert.equal(ticks.length, tier);
    assert.ok(ticks.at(-1) < hit && hit + 720 <= end && end < displayMs && displayMs <= 2500);
    const { at, value } = comboScaleStops(tier);
    assert.ok(at.every((ms, i) => i === 0 || ms > at[i - 1]), 'mốc thời gian phải tăng dần');
    assert.equal(value.at(-1), 1);
    assert.equal(comboParticles(tier).length, comboTier(tier).particles);
  }
});

test('rung khớp nhịp đếm, dập mạnh đúng lúc bung', () => {
  for (const tier of COMBO_CELEBRATION_TIERS) {
    const { ticks, hit } = comboTimeline(tier);
    const events = comboHapticEvents(tier);
    assert.deepEqual(events.slice(0, tier).map((e) => e.at), ticks);
    assert.deepEqual([events[tier].at, events[tier].power], [hit, 'heavy']);
    const pattern = comboVibratePattern(tier);
    assert.ok(pattern.every((ms) => ms >= 0));
    const beforeHit = pattern.slice(0, 2 * (tier + 1)).reduce((sum, ms) => sum + ms, 0);
    assert.equal(beforeHit, hit);
  }
});

test('mốc combo rung ở chỗ chấm câu nên được gộp với nhịp của tiếng "đúng"', () => {
  assert.match(read('client/src/components/student/dailyPractice/DailyPracticePage.jsx'), /triggerDewHaptic\(shouldShowComboCelebration\(comboStep\.nextCombo\)\s*\? `combo\$\{comboStep\.nextCombo\}`/);
  assert.match(read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'), /triggerDewHaptic\(comboMilestone\s*\? \(`combo\$\{nextCombo\}`/);
  const fired = [];
  const queue = [];
  const request = createHapticGate((type) => fired.push(type), { now: () => 1000, defer: (run) => queue.push(run) });
  request('correct');
  request('combo3');
  queue.forEach((run) => run());
  assert.deepEqual(fired, ['combo3']);
});
