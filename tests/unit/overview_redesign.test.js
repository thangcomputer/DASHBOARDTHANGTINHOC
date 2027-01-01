'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = (file) => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');

test('Tổng quan học viên (web): mỗi thông tin một chỗ, việc cần làm bấm thẳng vào việc', () => {
  const overview = read('client/src/components/student/StudentOverviewTab.jsx');
  for (const removed of ['StatCard', 'CourseSwitcher', 'Tin nhắn & Phản hồi', 'Lịch học sắp tới', 'downloadMediaFile']) {
    assert.ok(!overview.includes(removed), `bỏ khối trùng: ${removed}`);
  }
  assert.ok(overview.includes('Khóa học của tôi') && overview.includes('Lịch học hôm nay') && overview.includes('<WelcomeHero'));
  assert.ok(overview.includes("effectiveLastStudy ? 'Học tiếp' : 'Vào học'") && overview.split('{continueCard}').length === 2, 'một thẻ Học tiếp duy nhất');
  assert.ok(overview.includes('Việc cần làm hôm nay') && overview.includes('LearningLeaderboardCard'), 'bảng xếp hạng tuần ở cột phải');
  assert.ok(!overview.includes('LmsGoalMergedCard'), 'ẩn thẻ Học bài gộp trên Tổng quan');
  assert.ok(overview.includes("label: `Buổi tới: Ca ${sessionRange}"), 'buổi học tới ở thẻ chào mừng');
  assert.ok(overview.includes("navigate(`/student#materials-assignments${firstId ? `?assignmentId=${firstId}` : ''}`)"), 'mở thẳng bài tập gần hạn nhất');

  const dashboard = read('client/src/components/StudentDashboard.jsx');
  assert.match(dashboard, /\{currentHash && \(\s*<ClassReminder/, 'không lặp thanh đếm ngược trên Tổng quan');
  assert.ok(dashboard.includes('focusAssignmentId='));
  assert.ok(read('client/src/components/StudentTrainingLMS.jsx').includes('id={`lms-assignment-${aKey}`}'));
  assert.ok(!read('client/src/components/student/LearningLeaderboardCard.jsx').includes('openLearningGoal'), 'bỏ nút Đặt mục tiêu trùng');
});

test('Tổng quan giảng viên (web): cần xử lý chỉ hiện việc tồn, bỏ lịch tháng và chỉ số trùng', () => {
  const overview = read('client/src/components/teacher/TeacherOverviewTab.jsx');
  for (const removed of ['Lịch dạy sắp tới trong tháng', "label: 'Tin nhắn'", "label: 'Xếp lịch'", "label: 'HV mới'", "label: 'Đang dạy'", "label: 'Uy tín'"]) {
    assert.ok(!overview.includes(removed), `bỏ khối trùng: ${removed}`);
  }
  assert.ok(overview.includes('Ca chưa điểm danh (${unmarkedToday.length})'));
  assert.ok(overview.includes("String(s.studentConfirmStatus || 'none') !== 'pending'"), 'ca đã gửi xác nhận không tính là chưa điểm danh');
  assert.ok(overview.includes("String(s?.status || '') === 'completed'"), 'buổi đã dạy = đã xác nhận');
  assert.ok(overview.includes('Lịch dạy hôm nay'));
  assert.ok(overview.includes('xl:grid-cols-2 gap-4 sm:gap-5 items-stretch'), 'khối Học viên phân công và Lịch dạy hôm nay giãn đều chiều cao');
  assert.ok(overview.includes('activeStudents.slice(0, 12)'), 'hiện nhiều học viên hơn với khung cuộn cân chiều cao lịch dạy');
  assert.ok(overview.includes('reviewsScrollLimit={3} wide'), 'Đánh giá từ học viên hiển thị full-width 2 cột review để không dư khoảng trắng');
  const gridCloseIdx = overview.indexOf('Cảnh báo học viên có nguy cơ bỏ học');
  assert.ok(overview.indexOf('reviewsScrollLimit={3} wide') < gridCloseIdx, 'Đánh giá từ học viên nằm ngay trên Cảnh báo bỏ học');
});

test('Trang chủ mobile: cùng bố cục, bỏ khối trùng (thẻ lớp, KPI, tài liệu, truy cập nhanh, hỗ trợ)', () => {
  const home = read('thang-tin-hoc-mobile/src/screens/HomeScreen.tsx');
  for (const removed of ['styles.studentCourseCard}', 'styles.studentKpiGrid}', 'Truy cập nhanh', 'styles.helpCard}', 'styles.liveClassCard}', 'Lịch dạy trong tháng', 'Bài tập cần chấm" action', 'styles.materialPanel}']) {
    assert.ok(!home.includes(removed), `bỏ khối trùng: ${removed}`);
  }
  assert.ok(home.includes('duoStudentContainer') && home.includes('Khóa học của tôi') && home.includes('DuoDailyQuestsCard'));
  assert.ok(home.includes('Cần xử lý') && home.includes('Lịch dạy hôm nay') && home.includes('title="Tháng này"'));
  assert.ok(home.includes("navigation?.navigate('Assignments', { assignmentId: nextHomework.id })"));
  assert.ok(home.includes("navigation?.navigate('Attendance', { scheduleId: first.id })"));
  assert.ok(home.includes('showProgress={false}'), 'chọn khóa không lặp thanh tiến độ');
  assert.ok(home.includes('effectiveLastStudy') && home.includes('<ContinueCard') && !home.includes('<MobileHomeWidgetCard'), 'một thẻ Học tiếp và bỏ widget mobile trùng');

  const leaderboard = read('thang-tin-hoc-mobile/src/components/LearningLeaderboardCard.tsx');
  assert.ok(leaderboard.includes('LEAGUE_TIERS') && leaderboard.includes('Hạng ${myLeague.name}'), 'bảng xếp hạng tuần mobile có cấp hạng như web');

  const courses = read('thang-tin-hoc-mobile/src/screens/CourseVideosScreen.tsx');
  assert.ok(courses.includes('CenterFreePracticePanel') && courses.includes('VideoPlayerFrame') && courses.includes('resumeSubjectId'), 'màn bài học mobile phát video trong khung và hỗ trợ học tiếp theo môn');
  assert.ok(courses.includes('openUnitDetail'), 'hỗ trợ mở thẳng bài học khi bấm Học tiếp ngay');

  const dp = read('thang-tin-hoc-mobile/src/screens/DailyPracticeScreen.tsx');
  assert.ok(dp.includes('pendingResume') && dp.includes('initialAtSec'), 'bấm Học tiếp 1 chạm mở thẳng bài/video/quiz và seek tới mốc đang học');
});
