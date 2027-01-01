import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  HOLIDAY_AVATAR_FRAME_IDS,
  HOLIDAY_AVATAR_FRAME_LIST,
  HOLIDAY_AVATAR_FRAMES,
  LUNAR_AVATAR_FRAME_RANGES,
  getActiveHolidayAvatarFrame,
  normalizeHolidayFrameKey,
  resolveActiveHolidayFrameId,
  resolvePreviewFrameFromSearch,
} from '../../shared/holidayAvatarFrames.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');

function vnNoon(ymd) {
  return new Date(`${ymd}T12:00:00+07:00`);
}

test('HOLIDAY_AVATAR_FRAME_IDS defines exact 9 official Vietnamese holiday frames with drop-in paths', () => {
  assert.deepEqual(HOLIDAY_AVATAR_FRAME_IDS, [
    'tet-duong-lich',
    'tet-nguyen-dan',
    'gio-to-hung-vuong',
    'giai-phong-mien-nam',
    'quoc-te-lao-dong',
    'thuong-binh-liet-si',
    'quoc-khanh',
    'nha-giao-viet-nam',
    'van-hoa-viet-nam',
  ]);
  assert.equal(HOLIDAY_AVATAR_FRAME_LIST.length, 9);

  const fileNames = new Set();
  for (const frame of HOLIDAY_AVATAR_FRAME_LIST) {
    assert.equal(frame.fileName, `frame-${frame.id}.png`);
    assert.equal(frame.imagePath, `/assets/avatar-frames/frame-${frame.id}.png`);
    assert.equal(frame.hasCustomAsset, true);
    assert.ok(frame.frameScale >= 1.35 && frame.frameScale <= 1.7);
    assert.ok(frame.palette.ringStart && frame.palette.ringMid && frame.palette.ringEnd);
    assert.ok(frame.palette.trimLight && frame.palette.trimDark);
    fileNames.add(frame.fileName);
  }
  assert.equal(fileNames.size, 9);
});

test('getActiveHolidayAvatarFrame detects all 9 Vietnamese holidays across 2026-2030 and returns null on normal days', () => {
  assert.equal(LUNAR_AVATAR_FRAME_RANGES['tet-nguyen-dan'].length, 5);
  assert.equal(LUNAR_AVATAR_FRAME_RANGES['gio-to-hung-vuong'].length, 5);

  // 1. Tết Dương lịch
  for (const d of ['2026-12-31', '2027-01-01', '2027-01-02']) {
    assert.equal(resolveActiveHolidayFrameId(vnNoon(d)), 'tet-duong-lich');
  }

  // 2. Tết Nguyên Đán (2026–2030)
  for (const d of ['2026-02-17', '2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03']) {
    assert.equal(resolveActiveHolidayFrameId(vnNoon(d)), 'tet-nguyen-dan');
  }

  // 3. Giỗ Tổ Hùng Vương (10/3 ÂL, 2026–2030)
  for (const d of ['2026-04-26', '2027-04-16', '2028-04-04', '2029-04-23', '2030-04-12']) {
    assert.equal(resolveActiveHolidayFrameId(vnNoon(d)), 'gio-to-hung-vuong');
  }

  // 4. Ngày Giải phóng miền Nam (30/4)
  for (const d of ['2026-04-29', '2026-04-30']) {
    assert.equal(resolveActiveHolidayFrameId(vnNoon(d)), 'giai-phong-mien-nam');
  }

  // 5. Ngày Quốc tế Lao động (1/5)
  assert.equal(resolveActiveHolidayFrameId(vnNoon('2026-05-01')), 'quoc-te-lao-dong');

  // 6. Ngày Thương binh Liệt sĩ (27/7)
  for (const d of ['2026-07-26', '2026-07-27']) {
    assert.equal(resolveActiveHolidayFrameId(vnNoon(d)), 'thuong-binh-liet-si');
  }

  // 7. Ngày Quốc khánh (2/9)
  for (const d of ['2026-09-01', '2026-09-02', '2026-09-03']) {
    assert.equal(resolveActiveHolidayFrameId(vnNoon(d)), 'quoc-khanh');
  }

  // 8. Ngày Nhà giáo Việt Nam (20/11)
  for (const d of ['2026-11-19', '2026-11-20']) {
    assert.equal(resolveActiveHolidayFrameId(vnNoon(d)), 'nha-giao-viet-nam');
  }

  // 9. Ngày Văn hóa Việt Nam (24/11)
  for (const d of ['2026-11-23', '2026-11-24']) {
    assert.equal(resolveActiveHolidayFrameId(vnNoon(d)), 'van-hoa-viet-nam');
  }

  // Normal day returns null
  assert.equal(resolveActiveHolidayFrameId(vnNoon('2026-06-15')), null);
  assert.equal(getActiveHolidayAvatarFrame(vnNoon('2026-06-15')), null);
});

test('previewFrame & previewHoliday query params resolve all 9 holidays and allow disabling via none/normal', () => {
  assert.equal(normalizeHolidayFrameKey('Tết Nguyên Đán'), 'tet-nguyen-dan');
  assert.equal(normalizeHolidayFrameKey('10-3'), 'gio-to-hung-vuong');
  assert.equal(normalizeHolidayFrameKey('30-4'), 'giai-phong-mien-nam');
  assert.equal(normalizeHolidayFrameKey('1-5'), 'quoc-te-lao-dong');
  assert.equal(normalizeHolidayFrameKey('27-7'), 'thuong-binh-liet-si');
  assert.equal(normalizeHolidayFrameKey('2-9'), 'quoc-khanh');
  assert.equal(normalizeHolidayFrameKey('20-11'), 'nha-giao-viet-nam');
  assert.equal(normalizeHolidayFrameKey('24-11'), 'van-hoa-viet-nam');
  assert.equal(normalizeHolidayFrameKey('1-1'), 'tet-duong-lich');

  assert.equal(resolvePreviewFrameFromSearch('?previewFrame=gio-to-hung-vuong'), 'gio-to-hung-vuong');
  assert.equal(resolvePreviewFrameFromSearch('?previewHoliday=2-9'), 'quoc-khanh');
  assert.equal(resolvePreviewFrameFromSearch('?previewHoliday=tet&previewFrame=27-7'), 'thuong-binh-liet-si');

  const previewed = getActiveHolidayAvatarFrame(vnNoon('2026-06-15'), { previewFrame: 'van-hoa-viet-nam' });
  assert.equal(previewed?.id, 'van-hoa-viet-nam');

  // Explicit none turns frame off even on a holiday date
  const forcedOff = getActiveHolidayAvatarFrame(vnNoon('2026-02-17'), { previewFrame: 'none' });
  assert.equal(forcedOff, null);
});

test('Web & Mobile drop-in asset folders and avatar wiring exist', () => {
  const webReadme = fs.readFileSync(path.join(ROOT, 'client/public/assets/avatar-frames/README.md'), 'utf8');
  const mobileReadme = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/assets/avatar-frames/README.md'), 'utf8');
  const mobileHelper = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/utils/holidayAvatarFrames.ts'), 'utf8');

  for (const id of HOLIDAY_AVATAR_FRAME_IDS) {
    const fileName = HOLIDAY_AVATAR_FRAMES[id].fileName;
    assert.ok(webReadme.includes(fileName), `Web README missing ${fileName}`);
    assert.ok(mobileReadme.includes(fileName), `Mobile README missing ${fileName}`);
    assert.ok(
      new RegExp(`^\\s*'${id}':\\s*require\\('\\.\\./assets/avatar-frames/${fileName}'\\)`, 'm').test(mobileHelper),
      `Mobile holidayAvatarFrames.ts missing active require() for ${fileName}`,
    );

    for (const dir of ['client/public/assets/avatar-frames', 'thang-tin-hoc-mobile/src/assets/avatar-frames']) {
      const pngPath = path.join(ROOT, dir, fileName);
      assert.ok(fs.existsSync(pngPath), `Missing PNG ${pngPath}`);
      const buf = fs.readFileSync(pngPath);
      assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Invalid PNG signature in ${pngPath}`);
      // RGBA (6), hoặc bảng màu có kênh trong suốt (3 + tRNS) sau khi nén.
      assert.ok(buf[25] === 6 || (buf[25] === 3 && buf.includes('tRNS')), `PNG must be transparent in ${pngPath}`);
    }
  }

  const webFrameComp = fs.readFileSync(path.join(ROOT, 'client/src/components/HolidayAvatarFrame.jsx'), 'utf8');
  const mobileFrameComp = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/components/HolidayAvatarFrame.tsx'), 'utf8');
  assert.ok(webFrameComp.includes('data-holiday-avatar-frame'));
  assert.ok(webFrameComp.includes('pointer-events-none'));
  assert.ok(mobileFrameComp.includes('pointerEvents="none"'));

  const editableWeb = fs.readFileSync(path.join(ROOT, 'client/src/components/EditableAvatar.jsx'), 'utf8');
  const studentProfileWeb = fs.readFileSync(path.join(ROOT, 'client/src/components/student/StudentProfileTab.jsx'), 'utf8');
  const editableMobile = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/components/EditableMobileAvatar.tsx'), 'utf8');
  const featureScreensMobile = fs.readFileSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/screens/FeatureScreens.tsx'), 'utf8');

  assert.ok(editableWeb.includes('HolidayAvatarFrame'));
  assert.ok(editableWeb.includes('overflow-visible'));
  assert.ok(studentProfileWeb.includes('z-20'));
  assert.ok(editableMobile.includes('HolidayAvatarFrame'));
  assert.ok(editableMobile.includes('zIndex: 20'));
  assert.ok(editableMobile.includes('onHoverIn'));
  assert.ok(editableMobile.includes('Đổi ảnh'));
  assert.ok(!editableMobile.includes('cameraBadge:'));
  assert.ok(featureScreensMobile.includes('HolidayAvatarFrame'));
  assert.ok(featureScreensMobile.includes('zIndex: 20'));
  assert.ok(featureScreensMobile.includes('onHoverIn'));
  assert.ok(featureScreensMobile.includes('Đổi ảnh'));
  assert.ok(!featureScreensMobile.includes('editableAvatarCamera:'));
});

test('Avatar frame synchronizes seamlessly with active seasonal banner config and companion frames', () => {
  // Chế độ tự động (mặc định trước 2 ngày): 06/03/2026 là trước 8/3 đúng 2 ngày -> đồng bộ khung 8/3
  const autoCfg = { mode: 'auto', syncAvatarFrame: true, defaultDaysBefore: 2 };
  assert.equal(resolveActiveHolidayFrameId(vnNoon('2026-03-06'), null, autoCfg), 'quoc-te-phu-nu-8-3');
  assert.equal(resolveActiveHolidayFrameId(vnNoon('2026-12-24'), null, autoCfg), 'giang-sinh-noel');
  assert.equal(resolveActiveHolidayFrameId(vnNoon('2026-09-25'), null, autoCfg), 'trung-thu');
  assert.equal(resolveActiveHolidayFrameId(vnNoon('2026-11-19'), null, autoCfg), 'quoc-te-dan-ong-19-11');

  // Chế độ thủ công chọn lễ -> khung avatar tự khớp theo lễ đang chọn
  const manualNoel = { mode: 'manual', manualHolidayId: 'noel', syncAvatarFrame: true };
  assert.equal(resolveActiveHolidayFrameId(vnNoon('2026-06-15'), null, manualNoel), 'giang-sinh-noel');

  // Tắt khung bằng manualFrameId: 'none' hoặc mode: 'normal'
  assert.equal(
    resolveActiveHolidayFrameId(vnNoon('2026-12-24'), null, { mode: 'auto', syncAvatarFrame: true, manualFrameId: 'none' }),
    null,
  );
  assert.equal(
    resolveActiveHolidayFrameId(vnNoon('2026-12-24'), null, { mode: 'normal', syncAvatarFrame: true }),
    null,
  );

  // Sự kiện tự thêm có gắn frameId
  const customCfg = {
    mode: 'auto',
    syncAvatarFrame: true,
    customEvents: [{
      id: 'su-kien-he',
      name: 'Lễ hội mùa hè',
      enabled: true,
      startDate: '2026-06-10',
      endDate: '2026-06-12',
      themePreset: 'van-hoa',
      frameId: 'van-hoa-viet-nam',
      targets: ['student', 'teacher'],
    }],
  };
  assert.equal(resolveActiveHolidayFrameId(vnNoon('2026-06-11'), null, customCfg), 'van-hoa-viet-nam');
});
