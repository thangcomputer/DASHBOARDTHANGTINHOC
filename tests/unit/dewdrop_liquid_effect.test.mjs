import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEWDROP_BUBBLES,
  DEWDROP_MINI_BUBBLES,
  TEARDROP_PATH,
  WAVE_PERIOD,
  buildPeriodicWavePath,
  clampLiquidPercent,
  computeBubbleBounds,
  computeVisualDropPct,
  computeWaveY,
  sampleWaterFrame,
} from '../../shared/dailyPractice/dewdropLiquid.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');

test('dewdropLiquid math: tính mực nước, đường sóng 4 chu kỳ và bọt khí nổi mượt', () => {
  assert.ok(TEARDROP_PATH.startsWith('M 64 14'));
  assert.equal(clampLiquidPercent(120), 100);
  assert.equal(clampLiquidPercent(-5), 0);

  // Tỷ lệ mực nước hiển thị cho từng trạng thái
  assert.equal(computeVisualDropPct(50, { isLocked: true }), 0);
  assert.equal(computeVisualDropPct(100), 100);
  assert.equal(computeVisualDropPct(33), 33);
  assert.equal(computeVisualDropPct(5), 12);
  assert.equal(computeVisualDropPct(5, { mini: true }), 18);
  assert.equal(computeVisualDropPct(0), 16);
  assert.equal(computeVisualDropPct(0, { isMilestone: true }), 24);

  // Tọa độ mực sóng
  assert.equal(computeWaveY(100), 21);
  assert.ok(computeWaveY(33) > 75 && computeWaveY(33) < 85);
  assert.ok(computeWaveY(100) < computeWaveY(33));

  // Đường sóng SVG khép kín đáy không hở khi tịnh tiến ±64
  const closed = buildPeriodicWavePath(81, 4.2, true);
  assert.ok(closed.startsWith(`M -${WAVE_PERIOD} 81.0`));
  assert.ok(closed.includes('126 Z'));
  const crest = buildPeriodicWavePath(81, 4.2, false);
  assert.ok(!crest.includes('126 Z'));

  // Biên bọt khí từ đáy (107) lên mặt nước
  const bounds33 = computeBubbleBounds(computeWaveY(33));
  assert.equal(bounds33.startY, 107);
  assert.equal(bounds33.visible, true);
  assert.ok(bounds33.endY < bounds33.startY);

  // Frame động trôi ngược chiều (backX <= 0, frontX >= 0) và bọt khí đổi vị trí theo thời gian
  const f0 = sampleWaterFrame(0, { seed: 2, waveY: 81, visualPct: 33 });
  const f1 = sampleWaterFrame(0.6, { seed: 2, waveY: 81, visualPct: 33 });
  assert.ok(f1.backX <= 0 && f1.backX >= -WAVE_PERIOD);
  assert.ok(f1.frontX >= 0 && f1.frontX <= WAVE_PERIOD);
  assert.notEqual(f0.frontX, f1.frontX);
  assert.notEqual(f0.bobY, f1.bobY);
  assert.equal(f0.bubbles.length, DEWDROP_BUBBLES.length);
  assert.equal(sampleWaterFrame(0.3, { waveY: 81, visualPct: 33, mini: true }).bubbles.length, DEWDROP_MINI_BUBBLES.length);
});

test('Web DewdropStepper: giữ CSS theme dewskill, sóng kép 2 lớp ở cả Desktop & Mobile + Reduce Motion', () => {
  const webJourney = fs.readFileSync(
    path.join(ROOT, 'client/src/components/student/dailyPractice/DewdropHorizontalJourney.jsx'),
    'utf8',
  );
  const webStepper = fs.readFileSync(
    path.join(ROOT, 'client/src/components/student/dailyPractice/DewdropStageStepper.jsx'),
    'utf8',
  );

  assert.ok(webJourney.includes('data-theme="giasutinhoc24h"'));
  assert.ok(webStepper.includes('shared/dailyPractice/dewdropLiquid.mjs'));
  assert.ok(webStepper.includes('liquidMid'));
  assert.ok(webStepper.includes('DewdropMiniLiquidSvg'));
  assert.ok(webStepper.includes('backCrestPath') && webStepper.includes('frontCrestPath'));
  assert.ok(webStepper.includes('DEWDROP_MINI_BUBBLES'));
  assert.ok(webStepper.includes('!reducedMotion'));
  // Phải có ít nhất 2 cặp animateTransform (Desktop + Mobile mini)
  assert.ok((webStepper.match(/<animateTransform/g) || []).length >= 4);
});

test('Mobile DewdropStepper: có Clock chung ~30fps, mực nước dâng mượt, sóng kép & bọt khí cho cả Phone và Tablet', () => {
  const mobJourney = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/components/dailyPractice/DewdropHorizontalJourney.tsx'),
    'utf8',
  );
  const mobStepper = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/components/dailyPractice/DewdropStageStepper.tsx'),
    'utf8',
  );

  assert.ok(mobJourney.includes('progressKey:'));
  assert.ok(mobStepper.includes('shared/dailyPractice/dewdropLiquid.mjs'));
  assert.ok(mobStepper.includes('useSharedWaterClock'));
  assert.ok(mobStepper.includes('AppState'));
  assert.ok(mobStepper.includes('const reducedMotion = useReducedMotion()'));
  assert.ok(mobStepper.includes('useMobileWaterRiseProgress'));
  assert.ok(mobStepper.includes('DewdropCrystalLiquid'));
  // Cả DewdropNode và DewdropMiniIcon đều dùng DewdropCrystalLiquid
  assert.ok((mobStepper.match(/<DewdropCrystalLiquid/g) || []).length >= 2);
  assert.ok(mobStepper.includes('frame.backX') && mobStepper.includes('frame.frontX') && mobStepper.includes('frame.bobY'));
  assert.ok(mobStepper.includes('frame.bubbles.map'));
  // Vỏ ngoài giọt nước lớn/nhỏ phải đứng yên như Web App (không còn floatAnim/Animated.loop rung lắc vỏ ngoài)
  assert.ok(!/floatAnim|Animated\.loop/.test(mobStepper));
});

test('Web Desktop Stepper & StageNodePopover: nhãn bước phẳng theo màu nước, không icon + popover 3 nấc Ôn lại / Làm ngay', () => {
  const webStepper = fs.readFileSync(
    path.join(ROOT, 'client/src/components/student/dailyPractice/DewdropStageStepper.jsx'),
    'utf8',
  );
  const webPopover = fs.readFileSync(
    path.join(ROOT, 'client/src/components/student/dailyPractice/StageNodePopover.jsx'),
    'utf8',
  );

  assert.ok(webStepper.includes('isDesktop'), 'DewdropStageStepper must switch cleanly between desktop horizontal stepper and mobile vertical timeline');
  assert.ok(webStepper.includes('isPillHighlighted'), 'DewdropNode must highlight selected/current step');
  assert.ok(webStepper.includes('style={{ backgroundColor: theme.liquidMid }}'), 'selected step label must match the droplet water color');
  assert.ok(!webStepper.includes('ActivePillIcon'), 'selected step label must not include an icon');
  assert.ok(!webStepper.includes('activePillClass'), 'selected step label must not use a raised 3D style');
  assert.ok(webStepper.includes('shrink-0') && webStepper.includes('whitespace-nowrap'), 'selected step label must stay on one line');
  assert.ok(webStepper.includes('DewdropMiniLiquidSvg'), 'DewdropStageStepper must retain DewdropMiniLiquidSvg on narrow mobile');

  assert.ok(webPopover.includes('nấc chinh phục'), 'StageNodePopover must render 3-tier chinh phuc heading');
  assert.ok(webPopover.includes('Ôn lại'), 'StageNodePopover must render 1-click Ôn lại button on completed tiers');
  assert.ok(webPopover.includes('Làm ngay'), 'StageNodePopover must render 1-click Làm ngay button on active tier');

  const tokensCss = fs.readFileSync(path.join(ROOT, 'client/src/styles/giasutinhoc24h-tokens.css'), 'utf8');
  assert.ok(tokensCss.includes('.dew-water-orb::before') && tokensCss.includes('.dew-water-orb::after'), 'dew-water-orb must define 3D crystal specular highlights');
  const finishOverlay = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/PracticeFinishOverlay.jsx'), 'utf8');
  assert.ok(finishOverlay.includes('dew-water-orb'), 'PracticeFinishOverlay must render translucent 3D crystal droplets');
  const feedback = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/AnswerFeedbackBanner.jsx'), 'utf8');
  assert.ok(feedback.includes('dew-water-orb'), 'AnswerFeedbackBanner must render crystal droplets along banner border');

  const mobPopover = fs.readFileSync(
    path.join(ROOT, 'thang-tin-hoc-mobile/src/components/dailyPractice/StageNodePopover.tsx'),
    'utf8',
  );
  assert.ok(mobPopover.includes('nấc chinh phục'), 'Mobile StageNodePopover must match Web 3-tier nấc chinh phục layout');
  assert.ok(mobPopover.includes('Làm ngay') && mobPopover.includes('Ôn lại'), 'Mobile StageNodePopover must provide 1-tap Làm ngay / Ôn lại actions');
});
