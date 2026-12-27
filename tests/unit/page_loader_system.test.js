const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

test('hệ thống loader xịn xò: LoadingScreen, TopLoadingBar, HTML preloader & TabFallback', () => {
  // 1. Kiểm tra LoadingScreen.jsx
  const loadingScreenCode = fs.readFileSync(path.join(root, 'client/src/components/LoadingScreen.jsx'), 'utf8');
  assert.ok(loadingScreenCode.includes('export default function LoadingScreen'), 'LoadingScreen phải xuất default');
  assert.ok(loadingScreenCode.includes('export function LoadingIcon3D'), 'LoadingScreen phải xuất LoadingIcon3D');
  assert.ok(loadingScreenCode.includes('export function TabFallback'), 'LoadingScreen phải xuất TabFallback');
  assert.ok(loadingScreenCode.includes('loading-laser-beam'), 'Phải có hiệu ứng laser scanning progress');
  assert.ok(loadingScreenCode.includes('Thắng Tin Học'), 'Phải có thương hiệu Thắng Tin Học');

  // 2. Kiểm tra TopLoadingBar.jsx
  const topLoadingBarCode = fs.readFileSync(path.join(root, 'client/src/components/ui/TopLoadingBar.jsx'), 'utf8');
  assert.ok(topLoadingBarCode.includes('cms:api-loading'), 'TopLoadingBar phải lắng nghe sự kiện cms:api-loading');
  assert.ok(topLoadingBarCode.includes('linear-gradient(90deg, #DC2626'), 'TopLoadingBar phải dùng gradient đỏ thương hiệu');

  // 3. Kiểm tra api.js bắt sự kiện mạng
  const apiCode = fs.readFileSync(path.join(root, 'client/src/services/api.js'), 'utf8');
  assert.ok(apiCode.includes("window.dispatchEvent(new CustomEvent('cms:api-loading'"), 'api.js phải phát sự kiện cms:api-loading');

  // 4. Kiểm tra index.html có preloader tức thì
  const indexHtml = fs.readFileSync(path.join(root, 'client/index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="app-preloader"'), 'index.html phải có preloader tức thì');
  assert.ok(indexHtml.includes('kdot-ball') || indexHtml.includes('htmlGravBounce'), 'index.html phải hiển thị các dấu chấm nhảy');

  // 5. Kiểm tra các Lazy Tab Shell sử dụng TabFallback
  const adminShell = fs.readFileSync(path.join(root, 'client/src/components/admin/AdminLazyTabShell.jsx'), 'utf8');
  assert.ok(adminShell.includes('TabFallback') && adminShell.includes('../LoadingScreen'), 'AdminLazyTabShell phải dùng TabFallback');

  const studentShell = fs.readFileSync(path.join(root, 'client/src/components/student/StudentLazyTabShell.jsx'), 'utf8');
  assert.ok(studentShell.includes('TabFallback') && studentShell.includes('../LoadingScreen'), 'StudentLazyTabShell phải dùng TabFallback');

  const teacherShell = fs.readFileSync(path.join(root, 'client/src/components/teacher/TeacherLazyTabShell.jsx'), 'utf8');
  assert.ok(teacherShell.includes('TabFallback') && teacherShell.includes('../LoadingScreen'), 'TeacherLazyTabShell phải dùng TabFallback');

  // 6. Kiểm tra App.jsx
  const appCode = fs.readFileSync(path.join(root, 'client/src/App.jsx'), 'utf8');
  assert.ok(appCode.includes('<TopLoadingBar />'), 'App.jsx phải render TopLoadingBar');
  assert.ok(appCode.includes('<LoadingScreen') && !appCode.includes("borderTop: '3px solid #3b82f6'"), 'App.jsx không còn spinner xám cũ');

  // 7. Kiểm tra kinetic-dots-loader.tsx
  const kineticDotsCode = fs.readFileSync(path.join(root, 'client/src/components/ui/kinetic-dots-loader.tsx'), 'utf8');
  assert.ok(kineticDotsCode.includes('gravity-bounce'), 'KineticDotsLoader phải có animation gravity-bounce');
  assert.ok(kineticDotsCode.includes('rubber-morph'), 'KineticDotsLoader phải có animation rubber-morph');
  assert.ok(kineticDotsCode.includes('ripple-expand'), 'KineticDotsLoader phải có shockwave ripple-expand');
  assert.ok(kineticDotsCode.includes('shadow-breathe'), 'KineticDotsLoader phải có shadow-breathe');
  assert.ok(kineticDotsCode.includes("tone = 'emerald'"), 'KineticDotsLoader phải mặc định tone xanh lá');
  assert.ok(kineticDotsCode.includes('from-emerald-300'), 'KineticDotsLoader phải có gradient màu xanh emerald');

  // 8. Kiểm tra index.html dùng tone xanh lá
  assert.ok(indexHtml.includes('#DC2626') || indexHtml.includes('#EF4444'), 'index.html preloader phải dùng màu đỏ thương hiệu');

  // 9. Kiểm tra mobile app đồng bộ KineticDotsLoader tone xanh lá
  const mobileLoaderCode = fs.readFileSync(path.join(root, 'thang-tin-hoc-mobile/src/components/KineticDotsLoader.tsx'), 'utf8');
  assert.ok(mobileLoaderCode.includes('export function KineticDotsLoader'), 'Mobile phải có KineticDotsLoader');
  assert.ok(mobileLoaderCode.includes('colors.brand') || mobileLoaderCode.includes('#059669'), 'Mobile KineticDotsLoader phải dùng tone xanh lá brand');

  const mobileNavCode = fs.readFileSync(path.join(root, 'thang-tin-hoc-mobile/src/navigation/RootNavigator.tsx'), 'utf8');
  assert.ok(mobileNavCode.includes('<KineticDotsLoader'), 'Mobile RootNavigator phải dùng KineticDotsLoader');
});

