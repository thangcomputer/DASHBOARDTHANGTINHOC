import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import {
  DEFAULT_STAGE_BANNER_COLOR,
  STAGE_BANNER_COLOR_PRESETS,
  STAGE_BANNER_MASCOT_PRESETS,
  normalizeStageBannerColor,
  normalizeStageBannerMascot,
  resolveStageBannerPalette,
  resolveUnitBannerMascot,
} from '../../shared/dailyPractice/stageBannerTheme.mjs';

const require = createRequire(import.meta.url);
const cjsTheme = require('../../shared/dailyPractice/stageBannerTheme.cjs');
const ROOT = path.resolve(import.meta.dirname, '../..');

test('stageBannerTheme .mjs and .cjs stay in full sync for presets, colors, contrast, and mascots', () => {
  assert.equal(DEFAULT_STAGE_BANNER_COLOR, '#0B2340');
  assert.equal(STAGE_BANNER_COLOR_PRESETS.length, 8);
  assert.equal(STAGE_BANNER_MASCOT_PRESETS.length, 17);
  assert.deepEqual(STAGE_BANNER_COLOR_PRESETS, cjsTheme.STAGE_BANNER_COLOR_PRESETS);
  assert.deepEqual(STAGE_BANNER_MASCOT_PRESETS, cjsTheme.STAGE_BANNER_MASCOT_PRESETS);

  assert.equal(normalizeStageBannerColor('#abc'), '#AABBCC');
  assert.equal(normalizeStageBannerColor(' #dc2626 '), '#DC2626');
  assert.equal(normalizeStageBannerColor(''), '');
  assert.equal(normalizeStageBannerColor('red'), null);
  assert.equal(normalizeStageBannerColor('javascript:alert(1)'), null);

  assert.equal(normalizeStageBannerMascot(''), '');
  assert.equal(normalizeStageBannerMascot('auto'), '');
  assert.equal(normalizeStageBannerMascot('custom'), 'custom');
  assert.equal(normalizeStageBannerMascot('coder'), 'coder');
  assert.equal(normalizeStageBannerMascot('seasonal:tet'), 'seasonal:tet');
  assert.equal(normalizeStageBannerMascot('unknown_id'), null);

  const darkDefault = resolveStageBannerPalette('');
  assert.equal(darkDefault.baseHex, '#0B2340');
  assert.equal(darkDefault.isLightBg, false);
  assert.equal(darkDefault.textColor, '#FFFFFF');

  const lightCustom = resolveStageBannerPalette('#FEF9C3');
  assert.equal(lightCustom.isLightBg, true);
  assert.equal(lightCustom.textColor, '#0F172A');

  const lockedPalette = resolveStageBannerPalette('#881337', { locked: true });
  assert.equal(lockedPalette.baseHex, '#475569');
  assert.equal(lockedPalette.textColor, '#FFFFFF');

  assert.deepEqual(resolveUnitBannerMascot({}), { mode: 'auto', mascotId: '', customUrl: '' });
  assert.deepEqual(resolveUnitBannerMascot({ bannerMascot: 'gaming' }), {
    mode: 'preset',
    mascotId: 'gaming',
    customUrl: '',
  });
  assert.deepEqual(
    resolveUnitBannerMascot({ bannerMascot: 'custom', imageUrl: '/uploads/training/my-mascot.png' }),
    { mode: 'custom', mascotId: '', customUrl: '/uploads/training/my-mascot.png' },
  );
  assert.deepEqual(
    resolveUnitBannerMascot({ imageUrl: 'https://cdn.example.com/custom.png' }),
    { mode: 'custom', mascotId: '', customUrl: 'https://cdn.example.com/custom.png' },
  );
});

test('Backend model, Admin editor, Web App, and Mobile App wire custom stage background & mascot symmetrically', () => {
  const unitModel = fs.readFileSync(path.join(ROOT, 'models/DailyPracticeUnit.js'), 'utf8');
  const pathService = fs.readFileSync(path.join(ROOT, 'services/dailyPracticePathService.js'), 'utf8');
  const adminTab = fs.readFileSync(path.join(ROOT, 'client/src/components/admin/tabs/AdminDailyPracticeTab.jsx'), 'utf8');
  const webHeader = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/PathUnitStageHeader.jsx'), 'utf8');
  const webAvatar = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/GiaSuTinHoc24hMascotAvatar.jsx'), 'utf8');
  const mobileScreen = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'), 'utf8');
  const mobileAvatar = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/components/dailyPractice/GiaSuTinHoc24hMascotAvatar.tsx'), 'utf8');
  const mobileMascots = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/constants/giaSuTinHoc24hMascots.ts'), 'utf8');

  assert.match(unitModel, /bannerColor:/);
  assert.match(unitModel, /bannerMascot:/);
  assert.match(pathService, /normalizeStageBannerColor/);
  assert.match(pathService, /normalizeStageBannerMascot/);

  assert.match(adminTab, /UnitBannerAppearanceEditor/);
  assert.match(adminTab, /STAGE_BANNER_COLOR_PRESETS/);
  assert.match(adminTab, /STAGE_BANNER_MASCOT_PRESETS/);
  assert.match(adminTab, /type="color"/);

  assert.match(webHeader, /resolveStageBannerPalette/);
  assert.match(webHeader, /resolveUnitBannerMascot/);
  assert.match(webAvatar, /customUrl/);
  assert.match(webAvatar, /getStageBannerMascotPreset/);

  assert.match(mobileScreen, /resolveStageBannerPalette/);
  assert.match(mobileScreen, /resolveUnitBannerMascot/);
  assert.match(mobileAvatar, /customUrl/);
  assert.match(mobileAvatar, /getStageBannerMascotSource/);
  assert.match(mobileMascots, /STAGE_BANNER_SEASONAL_MASCOT_SOURCES/);

  for (const preset of STAGE_BANNER_MASCOT_PRESETS) {
    const webAsset = path.join(ROOT, 'client/public', preset.image);
    assert.ok(fs.existsSync(webAsset), `Missing Web asset for ${preset.id}: ${webAsset}`);
  }
});

test('subscription unlock actions stay visible inside locked stage cards on Web and Mobile', () => {
  const webHeader = fs.readFileSync(path.join(ROOT, 'client/src/components/student/dailyPractice/PathUnitStageHeader.jsx'), 'utf8');
  const mobileScreen = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx'), 'utf8');

  const webCta = webHeader.indexOf('locked && unit.requiresSubscription && onUpgrade ? (');
  const webProgress = webHeader.indexOf('{/* Hàng dưới: Thanh tiến độ');
  assert.ok(webCta >= 0 && webCta < webProgress, 'Web unlock CTA should be inside the card, above progress');
  assert.match(webHeader, /event\.stopPropagation\(\);\s*onUpgrade\(\);/);
  assert.doesNotMatch(webHeader, /<div className="mt-2 flex justify-center">/);

  const mobileCta = mobileScreen.indexOf("label={companionMode ? 'Liên hệ hỗ trợ khóa học' : `Mở khóa Bài ${unit.index}`}");
  const mobileProgress = mobileScreen.indexOf('<View style={styles.dewUnitHeaderFooter}>');
  assert.ok(mobileCta >= 0 && mobileCta < mobileProgress, 'Mobile unlock CTA should be inside the card, above progress');
  assert.match(mobileScreen, /companionMode \? 'Cần hỗ trợ truy cập' : 'Cần đăng ký gói'/);
  assert.match(mobileScreen, /Nếu bạn đã có quyền truy cập, hãy đồng bộ hoặc liên hệ hỗ trợ khóa học/);
  assert.doesNotMatch(mobileScreen, /onTogglePreview \|\| isLockedExpanded/);
});
