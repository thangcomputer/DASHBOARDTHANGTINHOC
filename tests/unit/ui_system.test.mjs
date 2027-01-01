import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const walk = (dir, ext) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
  const rel = `${dir}/${e.name}`;
  if (e.isDirectory()) return walk(rel, ext);
  return e.name.endsWith(ext) ? [rel] : [];
});
const css = read('client/src/styles/ui-system.css');
const token = (name) => css.match(new RegExp(`${name}: ([^;]+);`))[1];

test('quy chuẩn nút nạp sau cùng để thắng các quy tắc cũ', () => {
  const imports = [...read('client/src/main.jsx').matchAll(/import '(.+\.css)'/g)].map((m) => m[1]);
  assert.equal(imports.at(-1), './styles/ui-system.css');
});

test('web và app dùng cùng thang cỡ nút, cùng góc bo', () => {
  const heights = (rel) => [...read(rel).matchAll(/^ {2}(?:xs|sm|md|lg): \{ minHeight: (\d+)/gm)].map((m) => Number(m[1]));
  const web = ['s', 'm', 'l'].map((k) => parseInt(token(`--ui-btn-${k}`), 10));
  assert.deepEqual(web, [36, 44, 48]);
  assert.deepEqual(heights('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewButton.tsx'), [36, 40, 44, 48]);
  assert.deepEqual(heights('thang-tin-hoc-mobile/src/components/duo/DuoButton.tsx'), [40, 44, 48]);
  assert.equal(token('--ui-btn-radius'), '12px');
  assert.match(read('thang-tin-hoc-mobile/src/components/giasutinhoc24h/DewButton.tsx'), /pillRadius: \{\s*borderRadius: 12,/);
});

test('biểu tượng Lucide trên app chỉ dùng cỡ chẵn', () => {
  const bad = [];
  for (const file of walk('thang-tin-hoc-mobile/src', '.tsx')) {
    const src = read(file);
    const m = src.match(/import \{([^}]*)\} from 'lucide-react-native'/);
    if (!m) continue;
    const names = m[1].split(',').map((x) => x.split(' as ').at(-1).trim()).filter((x) => /^[A-Z]\w*$/.test(x));
    for (const [tag] of src.matchAll(new RegExp(`<(?:${names.join('|')})\\b[^<>]*?/>`, 'g'))) {
      const size = tag.match(/(?<!\w)size=\{([\d.]+)\}/);
      if (size && Number(size[1]) < 26 && Number(size[1]) % 2) bad.push(`${file}: ${tag}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('mọi nút chia sẻ thành tích đi qua ShareTriggerButton', () => {
  for (const [dir, ext, own] of [['client/src/components/student', '.jsx', 'ShareAchievementModal.jsx'], ['thang-tin-hoc-mobile/src/components/dailyPractice', '.tsx', 'PathVideoPanels.tsx']]) {
    for (const file of walk(dir, ext)) {
      if (file.endsWith(own)) continue;
      assert.doesNotMatch(read(file), /<Share2?\b/, file);
    }
  }
  assert.match(read('client/src/components/student/ShareAchievementModal.jsx'), /<Button variant="secondary"/);
});

test('màu đỏ thương hiệu lấy từ một chỗ trên mỗi nền tảng và khớp nhau', () => {
  const index = read('client/src/index.css');
  const app = read('thang-tin-hoc-mobile/src/theme/tokens.ts');
  const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
  for (const step of [600, 700, 800, 900]) {
    const hex = app.match(new RegExp(`${step}: '(#[0-9A-F]{6})'`))[1];
    assert.ok(index.includes(`--brand-${step}-rgb: ${hexToRgb(hex)};`), `web lệch app ở bậc ${step}`);
  }
  assert.match(index, /--brand-primary: #c62828;/);
  assert.match(read('client/tailwind.config.js'), /600: 'rgb\(var\(--brand-600-rgb\) \/ <alpha-value>\)'/);
  const old = walk('client/src/components', '.jsx').filter((f) => /-\[#(?:DC2626|B91C1C)\]/i.test(read(f)));
  assert.deepEqual(old, []);
});

test('popup dựng riêng theo quy chuẩn: giữa màn hình, nút đóng đủ lớn, ô nhập không bị đen', () => {
  assert.match(css, /:root \{\s*color-scheme: light;/);
  assert.match(read('client/src/styles/darkMode.css'), /html\[data-theme="dark"\] \{\s*color-scheme: dark;/);
  assert.match(css, /\.fixed\.inset-0\.flex\.items-center\.justify-center \{\s*margin: 0 !important;/);
  assert.match(css, /min-width: 40px;\s*min-height: 40px;/);
  const small = [];
  for (const file of walk('thang-tin-hoc-mobile/src', '.tsx')) {
    for (const m of read(file).matchAll(/^\s*(\w*(?:[cC]lose(?:Btn|Button)?)):\s*\{([^{}]*)\}/gm)) {
      const width = Number(m[2].match(/\bwidth: (\d+)/)?.[1]);
      if (width && width < 40) small.push(`${file} ${m[1]} ${width}`);
    }
  }
  assert.deepEqual(small, []);
});
