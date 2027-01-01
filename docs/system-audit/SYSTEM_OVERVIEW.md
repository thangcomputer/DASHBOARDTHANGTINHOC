# Tổng quan kiến trúc

Ngày đọc mã: 2026-12-05. Phạm vi: mã đang có trong repo. Không ghi database đang chạy. Không sửa nghiệp vụ.

## Hệ thống thực tế

Một backend Express (`server.js`) phục vụ một web Vite/React (`client/`) và một app Expo (`thang-tin-hoc-mobile/`). Landing GiaSuTinHoc24h nằm ở `giasutinhoc24h/`.

Không có ba codebase Admin. Cùng một đăng nhập nội bộ (`POST /api/auth/login/internal`) mở sidebar Admin, trong đó các mục được nhóm **Học viên TT**, **GiaSuTinHoc24h**, **Giảng viên**, **Nhân sự**, **Tài chính**, **Hệ thống** (`client/src/components/AppSidebar.jsx`).

Hai thương hiệu học viên nằm trên cùng collection `Student`:

| Giá trị | Ý nghĩa trong mã |
|---|---|
| `accountType: 'center'` | Học viên trung tâm Thắng Tin Học. Đây là default. |
| `accountType: 'dewskill'` hoặc `freePortal: true` | Học viên GiaSuTinHoc24h / cổng tự đăng ký. |

Bằng chứng: `models/Student.js` khoảng dòng 304–309. Theme giao diện: `[data-theme="center"]` và `[data-theme="giasutinhoc24h"]` trong `client/src/styles/giasutinhoc24h-tokens.css`.

**Trung tâm** trong sản phẩm là mô hình vận hành trung tâm (học viên `center`, học phí, lịch buổi, lương buổi, nhân sự), không phải tenant thứ ba. Model `Tenant` và màn `/admin/tenants` tồn tại; `docs/adr/0004-glossary-and-state-machines.md` ghi tenant “dùng nhẹ”.

## Lớp chạy thật

`server.js` mount khoảng 52 prefix `/api/*` (auth, students, teachers, schedules, courses, finance, payroll, messages, lesson-practice, daily-practice, dewskill-classes, dewskill-students, subscription, meet-classes, …). Đoạn mount bắt đầu khoảng dòng 1419.

`server.js` không `require('./modules/...')`. Cây `modules/` là bản model/route song song (course, finance, chat, lms, …). Collection sống là model ở `models/`. Hai cây model cùng tên là rủi ro lệch schema nếu ai đó sửa nhầm cây không được mount.

## Vai trò đăng nhập

Role JWT đang dùng: `student`, `teacher`, `admin`, `staff`. Admin chi tiết bằng `adminRole` (SUPER_ADMIN và các mức staff) cộng `constants/permissions.js`. Hợp đồng RBAC trong `docs/rbac/enterprise-rbac-contract.md` ghi rõ **không phải thẩm quyền đang chạy**.

Học viên và giảng viên đăng nhập `POST /api/auth/login`. Admin/staff bị từ chối route đó và dùng cổng nội bộ có CAPTCHA.

## Dữ liệu khóa học tách ba chỗ

1. Catalog `Course`: giá, trạng thái, dàn ý `curriculum`.
2. Video giảng viên: `SystemSettings.trainingRawData`.
3. Bài học viên: `LessonSubject` / `LessonUnit`.

Admin có bảng Khóa học cảnh báo khi khóa đã xuất bản mà thiếu một trong ba phần. Ba kho không được gộp.

## Việc đã chạy giao diện và việc chưa chạy

Ngày 2026-11-29, trên database test `thang_tin_hoc_test`, đã đăng nhập Admin test và mở: Khóa học, Luyện tập tự do, Video đào tạo, Tài chính, lớp GiaSuTinHoc24h, Lịch Meet, hai Phòng thi, Hộp thư, Giá và dàn ý. Không thu tiền, không đổi XP, không reset thiết bị.

Ngày 2026-12-05 không đăng nhập lại, không bấm đủ mọi viewport, không chạy suite test, không gọi API production.
