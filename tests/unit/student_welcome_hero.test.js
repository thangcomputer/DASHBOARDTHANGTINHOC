'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

test('thẻ chào mừng dùng chung (web): hỗ trợ ngày lễ cho học viên + giảng viên và nút vào lớp khi bật showJoin', () => {
  const hero = read('client/src/components/WelcomeHero.jsx');
  assert.ok(hero.includes("import studentHero from '../assets/student-hero.png';"));
  assert.ok(hero.includes("import teacherHero from '../assets/teacher-hero.png';"));
  assert.ok(hero.includes("joinLabel: 'Vào học ngay'"));
  assert.ok(hero.includes("joinLabel: 'Vào dạy ngay'"));
  assert.ok(hero.includes('showJoin && (onJoin || joinUrl)'), 'chỉ hiện nút vào lớp khi có link hoặc handler');
  assert.ok(hero.includes('joinHint') || hero.includes('bg-white/35'), 'giữ prop joinHint tương thích');
  assert.ok(hero.includes('useSeasonalBannerTheme'), 'dùng theme ngày lễ đồng bộ cho cả học viên và giảng viên');
  assert.ok(hero.includes('heroArtworkSrc'), 'hiển thị artwork ngày lễ hoặc ảnh nhân vật');
  for (const img of ['student-hero.png', 'teacher-hero.png']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'client/src/assets', img)));
  }
});

test('Tổng quan học viên + giảng viên (web): dùng thẻ chào mừng theo mùa và banner quảng cáo tự lọc theo ngày', () => {
  const student = read('client/src/components/student/StudentOverviewTab.jsx');
  assert.ok(student.includes('<WelcomeHero') && student.includes('role="student"'));
  assert.ok(student.includes('DashboardAdBannerCarousel'), 'hiển thị carousel banner admin cấu hình');
  assert.ok(student.includes('showJoin={false}'), 'học viên: vào lớp chỉ ở Lịch học hôm nay');

  const teacher = read('client/src/components/teacher/TeacherOverviewTab.jsx');
  assert.ok(teacher.includes('<WelcomeHero') && teacher.includes('role="teacher"'));
  assert.ok(teacher.includes('DashboardAdBannerCarousel'), 'giảng viên hiển thị banner quảng cáo admin cấu hình');
  assert.ok(!teacher.includes('th-dashboard-overview__live-card'), 'thông tin ca đang dạy chuyển vào nhãn trên thẻ chào mừng');
  assert.ok(teacher.includes('showJoin={false}'), 'giảng viên: không hiện nút vào Meet trên banner chào mừng khi đến giờ');
  assert.ok(!teacher.includes('openClassRoom'), 'giảng viên: bỏ handler vào phòng trên banner chào mừng');
});

test('trang chủ mobile: giáo viên & học viên đồng bộ thẻ chào mừng theo mùa + banner quảng cáo admin', () => {
  const home = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  assert.ok(home.includes('role="teacher"'));
  assert.ok(home.includes('showJoin={false}'), 'giảng viên mobile: không hiện nút vào Meet trên banner chào mừng khi đến giờ');
  assert.ok(home.includes('duoStudentContainer'), 'học viên mobile dùng bố cục trang chủ gọn mới');
  assert.ok(home.includes('DashboardAdBannerCarousel'), 'hiển thị banner quảng cáo admin đồng bộ cho mobile');
  const hero = read('thang-tin-hoc-mobile/src/components/WelcomeHero.tsx');
  assert.ok(hero.includes("require('../assets/student-hero.png')"));
  assert.ok(hero.includes("require('../assets/teacher-hero.png')"));
  assert.ok(hero.includes('useSeasonalBannerTheme'), 'WelcomeHero mobile đồng bộ theme ngày lễ');
  assert.ok(hero.indexOf('<View style={styles.joinSlot}>') < hero.indexOf('<View style={styles.heroBox}>'), 'nút đặt trên đầu, trước hình');
  for (const img of ['student-hero.png', 'teacher-hero.png']) {
    assert.ok(fs.existsSync(path.join(ROOT, 'thang-tin-hoc-mobile/src/assets', img)));
  }
});
