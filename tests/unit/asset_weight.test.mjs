import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const kb = (p) => fs.statSync(path.join(ROOT, p)).size / 1024;

test('ảnh dùng chung đủ nhẹ trên web và app', () => {
  for (const dir of [
    'client/public/assets/avatars',
    'client/public/assets/mascots',
    'client/public/assets/mascots/seasonal',
    'client/public/assets/avatar-frames',
    'thang-tin-hoc-mobile/src/assets/mascots/seasonal',
    'thang-tin-hoc-mobile/src/assets/avatar-frames',
  ]) {
    for (const file of fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.png'))) {
      assert.ok(kb(`${dir}/${file}`) <= 100, `${dir}/${file} nặng quá 100 KB`);
    }
  }
});

test('mọi linh vật động web dùng đều có tệp thật', () => {
  const src = read('client/src/components/student/dailyPractice/Mascot.jsx');
  const files = [...src.matchAll(/'(\/mascot\/[^']+)'/g)].map((m) => m[1]);
  assert.ok(files.length > 20);
  for (const file of files) {
    assert.match(file, /\.webp$/);
    assert.ok(fs.existsSync(path.join(ROOT, 'client/public', file)), `thiếu ${file}`);
  }
});

test('mốc combo vẽ bằng code, không tải ảnh trên web và app', () => {
  for (const file of [
    'client/src/components/student/dailyPractice/ComboCelebrationOverlay.jsx',
    'thang-tin-hoc-mobile/src/components/dailyPractice/MobileComboCelebrationOverlay.tsx',
  ]) assert.doesNotMatch(read(file), /\.(webp|png|gif)/);
});

test('trang đăng nhập không tải khung sau đăng nhập ngay từ đầu', () => {
  const app = read('client/src/App.jsx');
  assert.doesNotMatch(app, /^import DashboardLayout from/m);
  assert.match(app, /const DashboardLayout = lazy\(loadDashboardLayout\)/);
});
