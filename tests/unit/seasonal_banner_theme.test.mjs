import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LUNAR_HOLIDAY_RANGES,
  SEASONAL_THEMES,
  getSeasonalBannerTheme,
  normalizePreviewHolidayKey,
  resolvePreviewHolidayFromSearch,
} from '../../shared/seasonalBannerTheme.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

const SEASONAL_MASCOT_FILES = [
  'mascot-tet.png',
  'mascot-new-year.png',
  'mascot-8-3.png',
  'mascot-flag.png',
  'mascot-trung-thu.png',
  'mascot-19-11.png',
  'mascot-20-11.png',
  'mascot-noel.png',
  'mascot-van-hoa.png',
];

function vnNoon(ymd) {
  return new Date(`${ymd}T12:00:00+07:00`);
}

test('getSeasonalBannerTheme detects all lunar and solar holidays across 2026-2030 and Normal Day', () => {
  assert.equal(LUNAR_HOLIDAY_RANGES.tet.length, 5);
  assert.equal(LUNAR_HOLIDAY_RANGES['trung-thu'].length, 5);

  // Tết Nguyên Đán (2026–2030)
  for (const d of ['2026-02-17', '2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03']) {
    const t = getSeasonalBannerTheme(vnNoon(d));
    assert.equal(t.id, 'tet', `Expected tet for ${d}`);
    assert.equal(t.isHoliday, true);
    assert.equal(t.badgeText, 'Chúc Mừng Năm Mới · Tết Nguyên Đán');
    assert.equal(t.greetingQuote, 'Năm mới bứt phá kỹ năng Tin học cùng Thắng Tin Học!');
  }

  // Tết Trung Thu (2026–2030)
  for (const d of ['2026-09-25', '2027-09-15', '2028-10-03', '2029-09-22', '2030-09-12']) {
    const t = getSeasonalBannerTheme(vnNoon(d));
    assert.equal(t.id, 'trung-thu', `Expected trung-thu for ${d}`);
    assert.equal(t.badgeText, 'Vui Tết Trung Thu');
  }

  // Tết Dương Lịch (31/12 - 02/01)
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-12-31')).id, 'new-year');
  assert.equal(getSeasonalBannerTheme(vnNoon('2027-01-01')).id, 'new-year');
  assert.equal(getSeasonalBannerTheme(vnNoon('2027-01-02')).id, 'new-year');

  // Quốc tế Phụ nữ (07/03 - 08/03)
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-03-07')).id, '8-3');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-03-08')).badgeText, 'Chúc Mừng Ngày Quốc Tế Phụ Nữ 8/3');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-03-08')).textColor, '#831843');

  // Lễ 30/4 & 2/9
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-04-30')).id, '30-4');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-04-30')).badgeText, 'Mừng Đại Lễ 30/4');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-09-02')).id, '2-9');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-09-02')).badgeText, 'Mừng Quốc Khánh 2/9');

  // Ngày Văn hóa 21/05
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-05-21')).id, 'van-hoa');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-05-21')).badgeText, 'Ngày Hội Văn Hóa');

  // 19/11 & 20/11 (ưu tiên 20/11)
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-11-19')).id, '19-11');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-11-20')).id, '20-11');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-11-20')).badgeText, 'Tri Ân Ngày Nhà Giáo Việt Nam 20/11');

  // Giáng Sinh 18/12 - 26/12
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-12-18')).id, 'noel');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-12-25')).badgeText, 'Giáng Sinh An Lành');

  // Ngày bình thường (05/12/2026) — xóa emoji ✨
  const normalCenter = getSeasonalBannerTheme(vnNoon('2026-12-05'));
  assert.equal(normalCenter.id, 'normal');
  assert.equal(normalCenter.isHoliday, false);
  assert.equal(normalCenter.badgeText, 'Trung tâm Thắng Tin Học');
  assert.equal(normalCenter.greetingQuote, 'Kiến thức là hành trang theo bạn suốt đời.');
  assert.ok(!normalCenter.greetingQuote.includes('✨'));

  const normalDew = getSeasonalBannerTheme(vnNoon('2026-12-05'), { isDewSkill: true });
  assert.equal(normalDew.badgeText, 'DewSkill');
});

test('previewHoliday query param resolves aliases and overrides date safely', () => {
  assert.equal(normalizePreviewHolidayKey('tet'), 'tet');
  assert.equal(normalizePreviewHolidayKey('NOEL'), 'noel');
  assert.equal(normalizePreviewHolidayKey('20-11'), '20-11');
  assert.equal(normalizePreviewHolidayKey('8-3'), '8-3');
  assert.equal(normalizePreviewHolidayKey('trung-thu'), 'trung-thu');
  assert.equal(normalizePreviewHolidayKey('30-4'), '30-4');
  assert.equal(normalizePreviewHolidayKey('normal'), 'normal');
  assert.equal(normalizePreviewHolidayKey('invalid_holiday'), null);

  assert.equal(resolvePreviewHolidayFromSearch('?tab=overview&previewHoliday=noel'), 'noel');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-12-05'), { previewHoliday: 'tet' }).id, 'tet');
  assert.equal(getSeasonalBannerTheme(vnNoon('2026-12-24'), { previewHoliday: 'normal' }).id, 'normal');
  assert.equal(Object.keys(SEASONAL_THEMES).length, 11);
});

test('all 9 transparent RGBA seasonal mascot PNGs exist on both Web and Mobile', () => {
  for (const file of SEASONAL_MASCOT_FILES) {
    const webPath = path.join(ROOT, 'client/public/assets/mascots/seasonal', file);
    const mobPath = path.join(ROOT, 'thang-tin-hoc-mobile/src/assets/mascots/seasonal', file);
    for (const p of [webPath, mobPath]) {
      assert.ok(fs.existsSync(p), `Missing seasonal mascot asset: ${p}`);
      const buf = fs.readFileSync(p);
      assert.ok(buf.length > 5000, `Seasonal mascot too small: ${p}`);
      assert.equal(buf[25], 6, `Seasonal mascot must be RGBA (colorType 6): ${p}`);
    }
  }
});

test('Web and Mobile student home banners wire seasonalBannerTheme and SeasonalBannerDecor without ✨ emoji', () => {
  const webHero = fs.readFileSync(path.join(ROOT, 'client/src/components/WelcomeHero.jsx'), 'utf8');
  assert.match(webHero, /getSeasonalBannerTheme/);
  assert.match(webHero, /SeasonalBannerDecor/);
  assert.match(webHero, /data-seasonal-holiday/);
  assert.ok(!webHero.includes('✨'));

  const webOverview = fs.readFileSync(path.join(ROOT, 'client/src/components/student/StudentOverviewTab.jsx'), 'utf8');
  assert.match(webOverview, /getSeasonalBannerTheme/);
  assert.match(webOverview, /SeasonalBannerDecor/);
  assert.match(webOverview, /data-seasonal-holiday/);
  assert.ok(!webOverview.includes('✨'));

  const mobHome = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/HomeScreen.tsx'), 'utf8');
  assert.match(mobHome, /getSeasonalBannerTheme/);
  assert.match(mobHome, /SeasonalBannerDecor/);
  assert.match(mobHome, /seasonalTheme\.isHoliday/);
  assert.ok(!mobHome.includes('✨'));
});
