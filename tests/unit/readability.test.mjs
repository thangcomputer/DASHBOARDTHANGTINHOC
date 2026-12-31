import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const app = path.join(root, 'thang-tin-hoc-mobile');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const requireApp = createRequire(path.join(app, 'package.json'));
// Job backend trên CI không cài gói của app: bài cần TypeScript được ghi là bỏ qua.
let ts = null;
try { ts = requireApp('typescript'); } catch { /* chưa cài gói của app */ }
const needsTs = { skip: !ts && 'chưa cài gói của app' };

function load(file) {
  const { outputText } = ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } });
  const mod = { exports: {} };
  new Function('module', 'exports', 'require', outputText)(mod, mod.exports, () => ({ StyleSheet: { flatten: (s) => Object.assign({}, ...[s].flat(9)) } }));
  return mod.exports;
}

const rgb = (hex) => (hex.startsWith('rgb') ? hex.match(/\d+/g).slice(0, 3).map(Number) : [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
const lum = (hex) => rgb(hex).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const dark = ts ? load('thang-tin-hoc-mobile/src/theme/darkAdapt.ts') : null;

test('chế độ tối: nền trắng thành nền tối, chữ đậm thành chữ sáng đủ tương phản', needsTs, () => {
  for (const bg of ['#FFFFFF', '#F8FAFC', '#FEF2F2', '#ECFDF5', '#FFFBEB']) {
    const surface = dark.toDarkColor(bg, 'background');
    assert.ok(surface && lum(surface) < 0.1, `${bg} -> ${surface}`);
    for (const text of ['#0F172A', '#334155', '#64748B', '#C62828', '#15803D', '#B45309', '#0369A1']) {
      const ink = dark.toDarkColor(text, 'text') || text;
      assert.ok(contrast(ink, surface) >= 4.5, `${text} trên ${bg}: ${contrast(ink, surface).toFixed(2)}`);
    }
  }
});

test('chế độ tối: đổi màu lần hai không làm sai màu; màu cố định giữ nguyên', needsTs, () => {
  for (const [c, role] of [['#FFFFFF', 'background'], ['#0F172A', 'text'], ['#FEF2F2', 'background'], ['#E2E8F0', 'border']]) {
    const once = dark.toDarkColor(c, role);
    assert.ok([null, undefined, once].includes(dark.toDarkColor(once, role)), `${c} ${once}`);
  }
  const fixed = dark.fixedColor('#FFFFFF');
  assert.ok([null, undefined, fixed].includes(dark.toDarkColor(fixed, 'background')));
});

test('chế độ tối: nền đỏ thương hiệu dưới chữ trắng vẫn là đỏ đậm', needsTs, () => {
  assert.equal(dark.toDarkColor('#F87171', 'background'), '#C62828');
  assert.equal(dark.toDarkColor('#EF4444', 'background'), '#C62828');
  assert.ok(contrast('#FFFFFF', '#C62828') >= 4.5);
});

test('vùng chạm của nút app đạt 44', needsTs, () => {
  const { touchSlop, MIN_TOUCH } = load('thang-tin-hoc-mobile/src/utils/touchTarget.ts');
  assert.equal(MIN_TOUCH, 44);
  for (const file of ['giasutinhoc24h/DewButton.tsx', 'duo/DuoButton.tsx']) {
    const src = read(`thang-tin-hoc-mobile/src/components/${file}`);
    const heights = [...src.matchAll(/^ {2}(?:xs|sm|md|lg): \{ minHeight: (\d+)/gm)].map((m) => Number(m[1]));
    assert.ok(heights.length >= 3);
    for (const h of heights) { const s = touchSlop(h); assert.ok(h + s.top + s.bottom >= 44, `${file} ${h}`); }
    assert.equal((src.match(/<Pressable\b/g) || []).length, (src.match(/hitSlop=\{touchSlop\(/g) || []).length, file);
  }
});

test('nền nút và nhãn dùng chữ trắng đủ tương phản', () => {
  for (const c of ['#C62828', '#B45309', '#C2410C', '#0369A1', '#047857']) assert.ok(contrast('#FFFFFF', c) >= 4.5, c);
  assert.match(read('thang-tin-hoc-mobile/src/utils/contactAvatars.ts'), /label: 'GV', bg: '#B45309'/);
});

test('web: quy tắc chữ sáng nằm ở một nơi, chừa khung tối và không đổi màu khi rê chuột', () => {
  const css = read('client/src/index.css');
  const block = css.slice(css.indexOf('Độ tương phản chữ ở chế độ sáng'));
  assert.ok(block.length > 500);
  for (const [, color] of block.matchAll(/\n {2}color: (#[0-9a-f]{6});/g)) assert.ok(contrast(color, '#F8FAFC') >= 4.5, color);
  assert.match(block, /:where\(html:not\(\[data-theme="dark"\]\)\)/);
  assert.match(block, /\.cms-dark-panel/);
  for (const f of ['StudentTrainingLMS', 'TeacherTrainingLMS']) assert.match(read(`client/src/components/${f}.jsx`), /cms-dark-panel/);
  assert.match(block, /@media \(pointer: coarse\)/);
});

test('chế độ tối: chữ đậm trên nền vàng, xanh sáng được giữ nguyên', () => {
  const spots = {
    'screens/StudentExamScreen.tsx': ['#082F49'],
    'screens/CertPrepScreens.tsx': ['#14532D', '#062019'],
    'screens/DailyPracticeScreen.tsx': ['#451A03'],
    'components/LearningLeaderboardCard.tsx': ['#451A03'],
    'components/dailyPractice/GiaSuTinHoc24hXPShopModal.tsx': ['#451A03'],
    'components/dailyPractice/AchievementPopup.tsx': ['#78350F'],
  };
  for (const [file, colors] of Object.entries(spots)) {
    const src = read(`thang-tin-hoc-mobile/src/${file}`);
    for (const c of colors) {
      assert.ok(src.includes(`fixedColor('${c}')`), `${file} ${c}`);
      const loose = src.split('\n').filter((l) => new RegExp(`(color: |color=")'?${c}`).test(l) && !l.includes('fixedColor'));
      assert.deepEqual(loose, [], file);
    }
  }
});

test('đổi sáng/tối không làm mất nội dung đang nhập', () => {
  const nav = read('thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx');
  const keeps = nav.match(/keepsState = (\/.*\/)\.test/)[1];
  const re = new RegExp(keeps.slice(1, -1));
  for (const s of ['Feed', 'Evaluations', 'Assignments', 'TeacherQuizzes', 'DailyPractice', 'StudentExam', 'CertPrepPlayer', 'Conversation', 'Call']) assert.ok(re.test(`${s}Screen`), s);
});
