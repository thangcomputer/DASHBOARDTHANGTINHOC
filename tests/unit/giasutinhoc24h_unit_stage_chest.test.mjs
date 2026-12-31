import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

function extractGiaSuTinHoc24hBranch(source) {
  const start = source.indexOf('Thiết kế riêng cho tài khoản GiaSuTinHoc24h');
  assert.ok(start >= 0, 'Must gate DewSkill UI inside dedicated DewSkill branch');
  const centerMarker = source.indexOf('Giữ nguyên giao diện Tài khoản Trung tâm', start);
  assert.ok(centerMarker > start, 'Must preserve isolated Center branch after if (isGiaSuTinHoc24h)');
  return {
    dewBranch: source.slice(start, centerMarker),
    centerBranch: source.slice(centerMarker),
  };
}

test('Web and Mobile UnitStageChest isolate GiaSuTinHoc24h reward banner and single-frame Vietnamese celebration modal', () => {
  const webSrc = fs.readFileSync(
    path.join(rootDir, 'client/src/components/student/dailyPractice/UnitStageChest.jsx'),
    'utf8',
  );
  const mobileSrc = fs.readFileSync(
    path.join(rootDir, 'thang-tin-hoc-mobile/src/components/dailyPractice/UnitStageChest.tsx'),
    'utf8',
  );

  for (const [label, src] of [['Web', webSrc], ['Mobile', mobileSrc]]) {
    const { dewBranch, centerBranch } = extractGiaSuTinHoc24hBranch(src);

    // 1. Horizontal reward banner + floating green nudge pill + 3D closed chest SVG + collapsed claimed badge
    assert.match(dewBranch, /Chạm để mở rương!/, `${label} DewSkill banner must show floating nudge pill`);
    assert.match(dewBranch, /<ClosedTreasureChest3DSvg/, `${label} DewSkill banner must render 3D treasure chest SVG`);
    assert.match(dewBranch, /<OpenTreasureChestSvg/, `${label} DewSkill modal must render open 3D treasure chest SVG`);
    assert.match(dewBranch, /Hoàn thành .*Rương thưởng/, `${label} DewSkill banner must show completion ratio + Rương thưởng`);
    assert.match(dewBranch, /Bấm nhận quà/, `${label} DewSkill banner must show Bấm nhận quà CTA`);
    assert.match(dewBranch, /<CtaArrowBadge/, `${label} DewSkill CTA must render CtaArrowBadge icon instead of text arrow`);
    assert.match(dewBranch, /Đã nhận \+/, `${label} DewSkill claimed state must collapse to soft green badge`);

    // 2. Single-frame Vietnamese celebration modal
    assert.match(dewBranch, /HOÀN THÀNH CHỦ ĐỀ/, `${label} DewSkill modal must show HOÀN THÀNH CHỦ ĐỀ pill`);
    assert.doesNotMatch(dewBranch, /<Sparkles/, `${label} DewSkill modal must remove Sparkles icon`);
    assert.match(dewBranch, /<DewAnimatedMascot\s+mood="passed"\s+size=\{76\}/, `${label} DewSkill modal must render DewAnimatedMascot`);
    assert.match(dewBranch, /Mở rương thành công!/, `${label} DewSkill modal must show title Mở rương thành công!`);
    assert.match(dewBranch, /Bạn đã chinh phục trọn vẹn/, `${label} DewSkill modal must show stageTitle description`);
    assert.match(dewBranch, /XP đã được cộng vào ví của bạn/, `${label} DewSkill modal must show wallet XP confirmation`);
    assert.match(dewBranch, /Chia sẻ/, `${label} DewSkill modal must use Vietnamese Chia sẻ`);
    assert.doesNotMatch(dewBranch, /\bSHARE\b/, `${label} DewSkill modal must not contain English SHARE`);
    assert.match(dewBranch, /Tuyệt vời, tiếp tục/, `${label} DewSkill modal must show primary CTA Tuyệt vời, tiếp tục`);
    assert.doesNotMatch(dewBranch, /Bấm nhận quà →|Tuyệt vời, tiếp tục →/, `${label} DewSkill CTAs must not use raw text → arrow`);

    // 3. Center branch stays untouched
    assert.match(centerBranch, /PHẦN THƯỞNG HOÀN THÀNH CHỦ ĐỀ/, `${label} Center modal must show PHẦN THƯỞNG HOÀN THÀNH CHỦ ĐỀ`);
  }

  // Web-specific Tailwind class checks
  const { dewBranch: webDew } = extractGiaSuTinHoc24hBranch(webSrc);
  assert.match(webDew, /animate-bounce/, 'Web floating pill must use animate-bounce');
  assert.match(webDew, /dew-btn-droplet-primary/, 'Web primary CTA must use dew-btn-droplet-primary');
  assert.match(webDew, /whitespace-nowrap[\s\S]*Tuyệt vời, tiếp tục/, 'Web primary CTA must enforce whitespace-nowrap');
});
