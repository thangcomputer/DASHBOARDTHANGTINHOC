const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const VI_DIACRITIC_RE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

test('Admin log actions and export feedback translate to English', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const cases = [
    ['Tùy chọn', 'Options'],
    ['Đang xóa…', 'Deleting…'],
    ['Không tải được nhật ký', 'Could not load system logs'],
    ['Đã xuất 3 dòng nhật ký ra Excel', 'Exported 3 log entries to Excel'],
    ['Lưu ý: Bạn vẫn có thể cấu hình Google Authenticator (TOTP) song song trong tab Cài đặt hệ thống.', 'Note: You can configure Google Authenticator (TOTP) in System Settings.'],
  ];

  for (const [source, expected] of cases) {
    assert.equal(translateText(source, 'en'), expected, source);
  }
});

test('Previously mixed Admin route labels translate completely to English', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const cases = [
    ['Lưu giá', 'Save Pricing'],
    ['Thêm bộ câu hỏi mẫu', 'Add Sample Question Set'],
    ['Tài khoản & Phân quyền nội bộ', 'Internal Accounts & Permissions'],
    ['Quản lý Nhân sự & Lương', 'HR & Payroll Management'],
    ['KPI điều hành · so sánh kỳ trước · cache 90s', 'Management KPIs · vs previous period · 90s cache'],
    ['Tỷ lệ TT 100%', 'Paid Rate 100%'],
    ['Giám sát hệ thống, Lỗi (Sentry) & Web Vitals', 'System Monitoring, Errors (Sentry) & Web Vitals'],
    ['Tạo: 21/11/2026', 'Created: 21/11/2026'],
    ['2/2 thiết bị', '2/2 devices'],
    ['Chọn tenant để xem chi tiết', 'Select a tenant to view details'],
  ];

  for (const [source, expected] of cases) {
    assert.equal(translateText(source, 'en'), expected, source);
  }
});

test('Admin monitoring and dynamic dashboard labels translate completely to English', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const cases = [
    ['3 đang mở · duyệt GV / mở khóa thi / chi lương', '3 open · teacher approvals / exam unlocks / payroll'],
    ['Biểu đồ doanh thu - 3 tháng', 'Revenue Chart - 3 months'],
    ['Core Web Vitals người dùng thực tế (24h)', 'Real-user Core Web Vitals (24h)'],
    ['Tổng 12 mẫu đo thực tế từ trình duyệt học viên / giảng viên / admin (ngưỡng Google p75)', '12 real-user measurements from student / teacher / Admin browsers (Google p75 threshold)'],
    ['5 issue chưa xử lý · Tổng 8 sự kiện lỗi trong 24h qua', '5 unresolved issues · 8 error events in the past 24h'],
    ['2 lần · Cuối: 11/21/2026, 9:15:00 AM · Chrome · Windows · Role: admin', '2 occurrences · Last: 11/21/2026, 9:15:00 AM · Chrome · Windows · Role: admin'],
    ['Ngày: 4/7-14 · Mục tiêu ≥ 200', 'Days: 4/7-14 · Target ≥ 200'],
    ['5 mục', '5 items'],
    ['Chưa xử lý', 'Unresolved'],
    ['+3 quyền khác', '+3 more permissions'],
    ['QR mẫu · 500.000đ', 'Sample QR · 500,000 VND'],
    ['hoạt động', 'activities'],
    ['bài tập tự nhập', 'custom exercises'],
    ['Thêm hoạt động', 'Add Activity'],
    ['Soạn bài', 'Edit Lesson Content'],
    ['Mở sẵn', 'Unlocked'],
    ['Tự động (theo tài khoản)', 'Automatic (based on account)'],
    ['Giám sát lỗi ứng dụng (Sentry Issue Tracker)', 'Application Error Monitoring (Sentry Issue Tracker)'],
    ['Xem thêm bút toán (40/128)', 'Load more ledger entries (40/128)'],
    ['Tổng phải trả (3 kỳ)', 'Total payable (3 periods)'],
    ['5 buổi hợp lệ · 2 buổi chưa trả', '5 valid sessions · 2 unpaid sessions'],
    ['2 bảng lương · 1 phiếu chi treo', '2 payroll statements · 1 pending payout slip'],
    ['Bảng lương', 'Payroll'],
    ['Tạo / Đồng bộ bảng lương', 'Create / Sync Payroll'],
    ['Đã trả đủ', 'Paid in Full'],
    ['Từ chối', 'Reject'],
    ['Đã từ chối', 'Rejected'],
    ['Điều chỉnh', 'Adjustment'],
    ['Tháng lương', 'Payroll Month'],
    ['Quản trị Lương GV, Đối soát 4 nguồn & Duyệt Điểm danh bù', 'Teacher Payroll, 4-Way Reconciliation & Makeup Attendance Review'],
    ['Xuất báo cáo doanh thu', 'Export Revenue Report'],
    ['Đã từ chối', 'Rejected'],
    ['Đã tạo/cập nhật bảng lương tháng 2026-12', 'Payroll statement created/updated for 2026-12'],
    ['Đang xác nhận thanh toán...', 'Confirming payment...'],
    ['Thanh toán thất bại', 'Payment failed'],
    ['3 đang mở', '3 open'],
  ];

  for (const [source, expected] of cases) {
    assert.equal(translateText(source, 'en'), expected, source);
  }
});

test('All reported login, free-portal, lockout, textarea, and notification strings translate cleanly to English', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');

  const cases = [
    // Login portals shared by all account roles
    ['Nền tảng Học Tin Học Văn Phòng Chuyên Nghiệp', 'Professional Office IT Learning Platform'],
    ['VD: 0912345678', 'e.g. 0912345678'],
    ['Trung tâm điều hành nền tảng Đào tạo Tin học văn phòng.', 'Center operations platform for professional Office IT training.'],
    ['Kiểm soát dữ liệu, phân quyền giảng viên và theo dõi tăng trưởng doanh thu theo thời gian thực.', 'Control data, manage teacher permissions, and track revenue growth in real time.'],
    ['Tìm tên / SĐT giảng viên...', 'Search teacher name / phone...'],
    ['Thêm giảng viên', 'Add Teacher'],
    ['Tất cả trạng thái', 'All Statuses'],
    ['Thông tin cá nhân', 'Personal Information'],
    ['SĐT / Zalo (đăng nhập)', 'Phone / Zalo (Login)'],
    ['Chuyên môn & chi nhánh', 'Specialty & Branch'],
    ['Thanh toán lương', 'Pay Salary'],
    ['Tạm ngưng quyền giảng dạy', 'Suspend Teaching Access'],
    ['Lịch sử sắp lịch', 'Scheduling History'],
    ['Chỉnh sửa hồ sơ & mức lương', 'Edit Profile & Pay Rate'],
    ['Xóa giảng viên', 'Delete Teacher'],
    ['Tạo giảng viên', 'Create Teacher'],
    ['Tổng học viên', 'Total Students'],
    ['30 đã hoàn tất học phí', '30 tuition payments completed'],
    ['4 đang trực tiếp giảng dạy', '4 actively teaching'],
    ['0 chờ nộp · 0 chờ chấm', '0 pending submission · 0 pending review'],
    ['VNĐ doanh thu thực tế', 'Actual revenue (VND)'],
    ['Tỷ lệ đóng góp', 'Revenue Contribution'],
    ['Chưa có doanh thu Ledger trong kỳ', 'No Ledger revenue for this period'],
    ['Chi tiết từng chi nhánh', 'Branch Details'],
    ['Tab này là ops đăng ký (HV mới theo createdAt + học phí trên enrollment). KPI doanh thu phía trên và tab chi nhánh dùng Ledger - hai nguồn không bắt buộc bằng nhau.', 'This tab reports enrollment operations (new students by createdAt + tuition on enrollment). The revenue KPIs above and the branch tab use Ledger; these two sources do not necessarily match.'],
    ['HV có enrollment đã đóng', 'Students with paid enrollments'],
    ['Học phí enrollment (ops)', 'Enrollment tuition (ops)'],
    ['Đăng ký theo thời gian - 1 month', 'Enrollments over time - 1 month'],
    ['Số liệu ops theo ngày đăng ký HV (không phải Ledger)', 'Enrollment operations by student registration date (not Ledger)'],
    ['Lỗi kết nối server. Vui lòng thử lại.', 'Server connection error. Please try again.'],
    ['Doanh thu thuần Ledger trong kỳ đã chọn (1 month)', 'Net Ledger revenue for the selected period (1 month)'],
    ['30 giao dịch thu', '30 collection transactions'],
    ['50% tổng kỳ', '50% of period total'],
    ['0 lượt', '0 enrollments'],
    ['Doanh thu 1 year', 'Revenue 1 year'],
    ['Doanh thu thuần từ sổ cái (Ledger: thu − hoàn)', 'Net revenue from the ledger (Ledger: collections − refunds)'],
    ['Học viên vừa đăng ký', 'Recently Registered Students'],
    ['Hồ sơ mới', 'New Profiles'],
    ['Đội ngũ Giảng viên', 'Teacher Team'],
    ['Cảnh báo học viên có nguy cơ bỏ học', 'At-risk Student Alerts'],
    ['Tự động hóa nhắc học · Gia hạn gói · Sinh nhật', 'Study Reminders · Renewals · Birthdays'],
    ['Thiết bị & Bảo mật phiên', 'Device & Session Security'],
    ['Giao diện Sáng', 'Light Appearance'],
    ['Gói hiện tại', 'Current Plan'],
    ['Gia hạn thêm theo gói', 'Renew by Plan'],
    ['Cập nhật gói', 'Update Plan'],
    ['Tổng quan', 'Overview'],
    ['Lịch học', 'Schedule'],
    ['Bài tập', 'Assignments'],
    ['Điểm số', 'Score'],
    ['Sửa thông tin', 'Edit Details'],
    ['Học viên chưa tham gia kỳ thi nào', 'Student hasn’t taken any exams yet'],
    ['Tiến độ bài tập & Điểm danh', 'Assignments & Attendance Progress'],
    ['Khóa học MOS/IC3', 'MOS/IC3 Courses'],
    ['Khóa học', 'Course'],
    ['Liên kết khóa học', 'Course Links'],
    ['Ngân hàng câu hỏi', 'Question Bank'],
    ['Kết quả thi', 'Exam Results'],
    ['Tài liệu & Phần mềm', 'Materials & Software'],
    ['Chưa có nội dung nào', 'No content yet'],
    ['Luyện tập tự do', 'Free Practice'],
    ['Trắc nghiệm 1 đáp án', 'Single-answer Quiz'],
    ['Chọn nhiều đáp án', 'Multiple-answer Quiz'],
    ['Ghép cặp', 'Matching'],
    ['Phân loại', 'Categorization'],
    ['Kéo thả thứ tự', 'Drag to Sort'],
    ['Tự ghi AI chấm', 'Self-written · AI Graded'],
    ['Chọn vùng ảnh', 'Image Region Selection'],
    ['Reset thiết bị', 'Reset Devices'],
    ['Lock Login', 'Lock Login'],
    ['Đã bật giám sát webcam khi thi', 'Exam webcam monitoring enabled'],
    ['Đã tắt giám sát webcam khi thi', 'Exam webcam monitoring disabled'],
    ['Bật webcam khi thi', 'Enable Exam Webcam'],
    ['Tắt webcam khi thi', 'Disable Exam Webcam'],
    ['Thêm khóa học', 'Add Course'],
    ['Chưa phân công', 'Not Assigned'],
    ['Quét QR & thêm khóa', 'Scan QR & Add Course'],
    ['Nhập Học Viên Từ Excel', 'Import Students from Excel'],
    ['Kéo thả file hoặc Click để tải lên', 'Drag & drop a file or click to upload'],
    ['Tải file mẫu chuẩn', 'Download Standard Template'],
    ['Xuất Excel thành công!', 'Excel export completed!'],
    ['Chưa gắn vào khóa học nào', 'Not linked to any course'],
    ['Khóa > Level > Đề > Câu hỏi', 'Course > Level > Exam > Question'],
    ['Cấp quyền ôn thi', 'Grant Exam Access'],
    ['Chưa cấp quyền cho học viên nào.', 'No students have been granted access.'],
    ['Chọn khóa học', 'Choose Course'],
    ['Chọn chương trình ôn thi', 'Choose Exam Preparation Program'],
    ['Lưu mapping', 'Save Mapping'],
    ['Đồng bộ quyền từ enrollment', 'Sync Access from Enrollment'],
    ['Chưa có liên kết khóa học.', 'No Course Links.'],
    ['Danh sách bài học trong môn', 'Lesson List for This Subject'],
    ['Học viên TT', 'Center Students'],
    ['Chưa có học viên nào vào luyện tập tự do.', 'No students have entered Free Practice.'],
    ['Save giá', 'Save Prices'],
    ['Save cấu hình XP', 'Save XP Configuration'],
    ['Đang tải môn từ khóa học admin…', 'Loading subjects from Admin courses…'],
    ['Mỗi việc chỉ cộng một lần. Video vẫn mở bài khi xem 70%; XP video chỉ cộng khi đạt ngưỡng bên dưới. Điểm XP học bài này được cộng trực tiếp vào điểm tích lũy và XP hôm nay trong Luyện tập (GiaSuTinHoc24h). Riêng chương trình Refer Friends đã chuyển sang ưu đãi giảm học phí (mặc định 50.000đ) - cấu hình tại Activation Codes & Plans → Referral Rewards.', 'Each activity awards XP only once. Videos still unlock lessons after 70% watched; video XP is awarded only when the threshold below is met. Lesson XP is added directly to total XP and today’s XP in Practice (GiaSuTinHoc24h). Refer Friends now provides a tuition discount (50,000 VND by default); configure it under Activation Codes & Plans → Referral Rewards.'],
    ['Ngưỡng xem video để được XP', 'Video Watch Threshold for XP'],
    ['Cancel schedule học: HV THẮNG PHÍ · THVP cơ bản (1 kèm 1)', 'Cancelled class schedule: Student THẮNG PHÍ · THVP cơ bản (1 kèm 1)'],
    ['Cancel schedule HỌC', 'Cancel Class Schedule'],
    ['Check in / xác nhận buổi học: HV THẮNG PHÍ · THVP cơ bản (1 kèm 1)', 'Checked in / confirmed session: Student THẮNG PHÍ · THVP cơ bản (1 kèm 1)'],
    ['Add Student: ÁDFAS (Khóa: Khóa học Word (1 kèm 1)) (đã thu 1.199.000đ)', 'Added Student: ÁDFAS (Course: Khóa học Word (1 kèm 1)) (collected 1.199.000đ)'],
    ['Bỏ phân công GV GV khóa nâng cao cho học viên HV TEST (Khóa "TIN HỌC VĂN PHÒNG NC (1 KÈM 1)")', 'Removed teacher GV khóa nâng cao assignment for student HV TEST (Course "TIN HỌC VĂN PHÒNG NC (1 KÈM 1)")'],
    ['Hoàn tiền khi hủy khóa (Student: HOÀNG THỊ KIM TRỌNG)', 'Refunded after course cancellation (Student: HOÀNG THỊ KIM TRỌNG)'],
    ['Student: Cập nhật: mode, plan, expiresAt, note, customXp', 'Student: Updated: mode, plan, expiresAt, note, customXp'],
    ['#\tNgày tháng\tContent\tPerformed By\tAmount', '#\tDate\tContent\tPerformed By\tAmount'],
    // Screenshot 1 - Notification Center
    ['Trang 1 / 31', 'Page 1 / 31'],
    ['📚 Học viên mới được giao', '📚 New Student Assigned'],
    ['✅ Học viên đã xác nhận điểm danh', '✅ Student Confirmed Attendance'],
    ['❌ Buổi điểm danh bù không được tính', '❌ Makeup Attendance Declined'],
    ['📋 Admin đã điểm danh bù', '📋 Admin Makeup Credited'],
    [
      'Admin (ADMIN HIGHT) đã điểm danh bù buổi thứ 4/10 cho NGUYỄN THỊ TUYẾT NHUNG - TIN HỌC VĂN PHÒNG NC (1 KÈM 1), ngày 19/11/2026. Buổi học được tính vào tiến độ và lương buổi.',
      'Admin (ADMIN HIGHT) marked makeup attendance (Session 4/10) for NGUYỄN THỊ TUYẾT NHUNG - TIN HỌC VĂN PHÒNG NC (1 KÈM 1) on 19/11/2026. Session counts toward progress and session pay.',
    ],
    [
      'Học viên BÙI THỊ DUNG (KHÓA HỌC EXCEL (1 KÈM 1)) đã được giao cho bạn.',
      'Student BÙI THỊ DUNG (KHÓA HỌC EXCEL (1 KÈM 1)) has been assigned to you.',
    ],
    [
      'HV VÕ THỊ NGỌC PHƯƠNG đồng ý buổi 7 - buổi đã được tính.',
      'Student VÕ THỊ NGỌC PHƯƠNG confirmed Session 7 - session credited.',
    ],
    [
      'Admin (ADMIN HIGHT) không tính buổi điểm danh bù của LƯU THỊ KIỀU LINH - TIN HỌC VĂN PHÒNG CB (1 KÈM 1), ngày 19/11/2026 (buổi 2). Buổi này không tính tiến độ/lương. Bạn được xếp thêm 1 ca cho học viên.',
      'Admin (ADMIN HIGHT) declined makeup attendance for LƯU THỊ KIỀU LINH - TIN HỌC VĂN PHÒNG CB (1 KÈM 1) on 19/11/2026 (Session 2). Not counted toward progress/pay; you may schedule 1 extra session.',
    ],
    // Screenshots 2 & 3 - Textarea placeholders
    ['Nhận xét cá nhân, ghi nhận đặc biệt về học viên này...', 'Private notes or observations on this student...'],
    ['Chia sẻ trải nghiệm học của bạn...', 'Share your learning experience...'],
    // Screenshots 4-7 - Login & FreePortal & Lock policy
    [
      'Tài khoản giảng viên không tồn tại. Vui lòng đăng ký hoặc liên hệ Học vụ để được cấp tài khoản.',
      'Teacher account does not exist. Please register or contact Academic Affairs to get an account.',
    ],
    [
      'Tài khoản không tồn tại. Vui lòng đăng ký tài khoản mới để bắt đầu học.',
      'Account does not exist. Please register a new account to start learning.',
    ],
    [
      'Lưu ý: Nhập sai mật khẩu quá 5 lần sẽ tạm khóa đăng nhập 900 giây (15 phút).',
      'Note: Entering the wrong password 5 times will temporarily lock login for 900 seconds (15 minutes).',
    ],
    [
      'Note: Nhập sai mật khẩu quá 5 lần sẽ tạm khóa đăng nhập 900 giây (15 phút).',
      'Note: Entering the wrong password 5 times will temporarily lock login for 900 seconds (15 minutes).',
    ],
    ['Địa chỉ Gmail này đã được sử dụng. Vui lòng đăng nhập.', 'This Gmail address is already in use. Please sign in.'],
    // Concise lockout banners & rate-limit messages
    ['Mật khẩu không đúng.', 'Incorrect password.'],
    ['Sai mật khẩu quá 5 lần.', 'Too many wrong password attempts (5).'],
    ['Còn 2/5 lần thử (khóa 900 giây).', '2/5 attempts left (900s lock).'],
    ['Tạm khóa 900 giây - thử lại sau 845s.', 'Locked 900s - retry in 845s.'],
    ['Còn 2/5 lần thử nữa sẽ bị tạm khóa 900 giây.', '2/5 attempts remaining before a 900-second temporary lock.'],
    ['Đang tạm khóa đăng nhập - còn 845 giây (thời gian khóa 900 giây).', 'Login temporarily locked - 845s remaining (900s lock).'],
    ['Thử lại sau 845s', 'Retry in 845s'],
    [
      'Bạn đã nhập sai mật khẩu quá 5 lần. Tài khoản tạm khóa 900 giây, vui lòng thử lại sau 900 giây.',
      'Too many wrong password attempts (5). Temporarily locked for 900s - please try again in 900s.',
    ],
    ['Quá nhiều yêu cầu từ địa chỉ này. Vui lòng thử lại sau một lúc.', 'Too many requests from this address. Please try again shortly.'],
    ['Phiên thiết bị đã bị đăng xuất từ xa. Vui lòng đăng nhập lại.', 'This device session was signed out remotely. Please sign in again.'],
    ['Nhập mã OTP 6 số đã gửi qua Zalo/Email (đã đăng ký)', 'Enter the 6-digit OTP sent via Zalo/Email (registered)'],
    ['Học viên · Gửi qua Gmail: demo@gmail.com', 'Student: Sent via Gmail: demo@gmail.com'],
    ['Giảng viên · Gửi qua tin nhắn SĐT: 0901234567', 'Teacher: Sent via SMS phone: 0901234567'],
    ['Học viên P*** đã đánh giá', 'Student P*** submitted a review'],
    ['Đã gửi lại mã xác thực tới 0935758462', 'Resent verification code to 0935758462'],
  ];

  for (const [vi, expectedEn] of cases) {
    const out = translateText(vi, 'en');
    assert.equal(out, expectedEn, `Expected "${vi}" -> "${expectedEn}", got "${out}"`);
  }

  const dynamicMessages = [
    'Admin (ADMIN HIGHT) đã điểm danh bù buổi thứ 4/10 cho NGUYỄN THỊ TUYẾT NHUNG - TIN HỌC VĂN PHÒNG NC (1 KÈM 1), ngày 19/11/2026. Buổi học được tính vào tiến độ và lương buổi.',
    'Học viên BÙI THỊ DUNG (KHÓA HỌC EXCEL (1 KÈM 1)) đã được giao cho bạn.',
    'HV VÕ THỊ NGỌC PHƯƠNG đồng ý buổi 7 - buổi đã được tính.',
    'Admin (ADMIN HIGHT) không tính buổi điểm danh bù của LƯU THỊ KIỀU LINH - TIN HỌC VĂN PHÒNG CB (1 KÈM 1), ngày 19/11/2026 (buổi 2). Buổi này không tính tiến độ/lương. Bạn được xếp thêm 1 ca cho học viên.',
    'HV THÁI ANH KIỆT đã hoàn thành khóa PYTHON (12 buổi).',
  ];
  for (const msg of dynamicMessages) {
    const out = translateText(msg, 'en');
    assert.notEqual(out, msg);
    assert.ok(!/buổi|đã được|đồng ý|không tính|đã điểm danh|tiến độ|lương/i.test(out), `Untranslated scaffolding in: ${out}`);
  }
});

test('domAutoTranslator translates textarea attributes while skipping user-typed textarea text nodes', async () => {
  const makeEl = (tag, attrs = {}) => {
    const attrMap = new Map(Object.entries(attrs));
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      parentElement: null,
      parentNode: null,
      childNodes: [],
      dataset: {},
      className: '',
      isConnected: true,
      get attributes() {
        return Array.from(attrMap.entries()).map(([name, value]) => ({ name, value }));
      },
      hasAttribute(name) {
        return attrMap.has(name);
      },
      getAttribute(name) {
        return attrMap.has(name) ? attrMap.get(name) : null;
      },
      setAttribute(name, val) {
        attrMap.set(name, String(val));
      },
      removeAttribute(name) {
        attrMap.delete(name);
      },
      matches(selector) {
        const parts = String(selector || '').split(',').map((s) => s.trim().toLowerCase());
        return parts.includes(el.tagName.toLowerCase());
      },
      closest(selector) {
        const parts = String(selector || '').split(',').map((s) => s.trim().toLowerCase());
        let cur = el;
        while (cur) {
          if (cur.tagName && parts.includes(cur.tagName.toLowerCase())) return cur;
          if (parts.some((p) => p.startsWith('[') && cur.hasAttribute && cur.hasAttribute(p.slice(1, -1).split('=')[0]))) {
            return cur;
          }
          cur = cur.parentElement;
        }
        return null;
      },
      append(child) {
        child.parentElement = el;
        child.parentNode = el;
        el.childNodes.push(child);
      },
    };
    return el;
  };

  const makeText = (val) => ({
    nodeType: 3,
    nodeValue: val,
    parentElement: null,
    parentNode: null,
  });

  const container = makeEl('div');
  const ta1 = makeEl('textarea', {
    placeholder: 'Nhận xét cá nhân, ghi nhận đặc biệt về học viên này...',
    title: 'Ghi chú học viên',
  });
  const ta1UserText = makeText('Học viên làm bài tốt, giữ nguyên nội dung này');
  ta1.append(ta1UserText);

  const ta2 = makeEl('textarea', {
    placeholder: 'Chia sẻ trải nghiệm học của bạn...',
    'aria-label': 'Đánh giá khóa học',
  });

  const pager = makeEl('span');
  const pagerText = makeText('Trang 1 / 31');
  pager.append(pagerText);

  container.append(ta1);
  container.append(ta2);
  container.append(pager);

  const walkNodes = (node, list = []) => {
    list.push(node);
    for (const ch of node.childNodes || []) walkNodes(ch, list);
    return list;
  };

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevNodeFilter = globalThis.NodeFilter;
  try {
    globalThis.NodeFilter = { SHOW_ELEMENT: 1, SHOW_TEXT: 4, FILTER_ACCEPT: 1 };
    globalThis.document = {
      title: 'Đăng nhập',
      documentElement: { lang: 'vi', setAttribute() {} },
      body: container,
      createTreeWalker(root, whatToShow) {
        const all = walkNodes(root, []);
        const filtered = all.filter((n) => {
          if (n === root) return false;
          if (n.nodeType === 1 && (whatToShow & 1)) return true;
          if (n.nodeType === 3 && (whatToShow & 4)) return true;
          return false;
        });
        let idx = -1;
        return {
          nextNode() {
            idx += 1;
            return idx < filtered.length ? filtered[idx] : null;
          },
        };
      },
    };
    globalThis.window = globalThis;

    const { translateSubtree } = await import('../../client/src/i18n/domAutoTranslator.js');
    translateSubtree(container, 'en');

    assert.equal(ta1.getAttribute('placeholder'), 'Private notes or observations on this student...');
    assert.equal(ta1.getAttribute('title'), 'Student Notes');
    assert.equal(ta1UserText.nodeValue, 'Học viên làm bài tốt, giữ nguyên nội dung này');
    assert.equal(ta2.getAttribute('placeholder'), 'Share your learning experience...');
    assert.equal(ta2.getAttribute('aria-label'), 'Course Review');
    assert.equal(pagerText.nodeValue, 'Page 1 / 31');

    translateSubtree(container, 'vi');
    assert.equal(ta1.getAttribute('placeholder'), 'Nhận xét cá nhân, ghi nhận đặc biệt về học viên này...');
    assert.equal(ta2.getAttribute('placeholder'), 'Chia sẻ trải nghiệm học của bạn...');
    assert.equal(pagerText.nodeValue, 'Trang 1 / 31');
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.NodeFilter = prevNodeFilter;
  }
});

test('Static UI copy across Login, FreePortal, AdminLogin, ForgotPassword, and NotificationCenter has zero untranslated Vietnamese strings', async () => {
  const { translateText } = await import('../../shared/i18n/translate.mjs');
  const rootDir = path.resolve(__dirname, '..', '..');
  const files = [
    'client/src/components/LoginPage.jsx',
    'client/src/components/FreePortalPage.jsx',
    'client/src/components/AdminLoginPage.jsx',
    'client/src/components/ForgotPasswordModal.jsx',
    'client/src/components/NotificationCenterPage.jsx',
    'client/src/components/student/StudentNoActiveCoursePage.jsx',
    'client/src/components/ui/LoginLockNotice.jsx',
  ];

  const literalRe = /(['"`])((?:\\.|(?!\1).)+)\1/g;
  const leftover = [];
  const allowedSystemCopy = new Set([
    'Hệ thống tạm thời chưa gửi được tin nhắn SMS tự động. Bạn vui lòng thử lại bằng Gmail hoặc liên hệ hỗ trợ.',
    'Hệ thống tạm thời chưa gửi được email tự động. Bạn vui lòng thử lại sau hoặc liên hệ hỗ trợ.',
    'Hệ thống tạm thời chưa gửi được email xác nhận tự động. Vui lòng thử lại sau hoặc liên hệ bộ phận hỗ trợ bên dưới.',
    'Hệ thống tạm thời chưa gửi được tin nhắn SMS tự động. Hãy thử nhập Gmail đã đăng ký hoặc liên hệ bộ phận hỗ trợ bên dưới.',
    '[GiaSuTinHoc24h] Hỗ trợ khôi phục mật khẩu',
  ]);

  for (const rel of files) {
    const src = fs.readFileSync(path.join(rootDir, rel), 'utf8');
    src.split(/\r?\n/).forEach((line, idx) => {
      const t = line.trim();
      if (!t || t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return;
      let m;
      while ((m = literalRe.exec(line)) !== null) {
        const val = m[2].trim();
        if (!VI_DIACRITIC_RE.test(val) || val.includes('${')) continue;
        if (allowedSystemCopy.has(val)) continue;
        const tr = translateText(val, 'en');
        if (VI_DIACRITIC_RE.test(tr)) {
          leftover.push(`${rel}:${idx + 1}: "${val}" -> "${tr}"`);
        }
      }
    });
  }

  assert.deepEqual(leftover, []);
});
