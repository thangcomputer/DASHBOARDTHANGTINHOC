# Kiểm kê chức năng

Nguồn: route mount trong `server.js`, menu `AppSidebar.jsx`, model `models/`. Trạng thái “đã mở UI” chỉ áp dụng các màn Admin đã bấm trên database test ngày 2026-11-29. Còn lại là **đã có mã**, chưa mở lại trong đợt này.

## Admin — một cổng, nhiều phân hệ

| Màn | Hash / path | Mã | Đã mở UI test |
|---|---|---|---|
| Tổng quan | `#dashboard` | Có | Có (phiên trước) |
| Tin tức | `/admin/news` | Có | Chưa |
| Bảng tin | `/admin/feed` | Có | Chưa |
| Hộp thư | `/admin/inbox` | Có | Có |
| Học viên TT | `#students` | Có | Có (phiên trước) |
| Khóa học | `#course-catalog` | Có, cảnh báo nội dung | Có |
| Luyện tập tự do | `#lesson-practice` | Có | Có |
| Tài liệu học viên | `#student-resources` | Có | Chưa |
| Phòng thi học viên | `#student-training` | Có | Có |
| Ôn thi MOS/IC3 | `#cert-prep` | Có | Chưa |
| Học viên GiaSuTinHoc24h | `#dewskill-students` | Có | Chưa |
| Lớp GiaSuTinHoc24h | `#dewskill-classes` | Có, danh sách test trống | Có |
| Luyện tập GiaSuTinHoc24h | `#daily-practice` | Có | Chưa |
| XP | `#lms-xp-settings` | Có | Chưa, và không được đổi công thức |
| Mã kích hoạt | `#subscription-codes` | Có | Chưa |
| Lịch Meet | `#meet-classes` | Có | Có |
| Giảng viên | `#teachers` | Có | Chưa trong đợt hoàn thiện |
| Video đào tạo | `#training-videos` | Có | Có |
| Tài liệu giảng viên | `#training-resources` | Có | Chưa |
| Phòng thi giảng viên | `#training-exam-room` | Có | Có |
| Quy trình & đánh giá | `#training-guides-evaluations` | Có | Chưa |
| Phân quyền NV | `#staff` | Có | Chưa |
| Nhân sự & lương | `#hr` | Có | Chưa |
| Tài chính | `#finance` | Có | Có, không bấm thu |
| Báo cáo doanh thu | `#analytics` | Có | Chưa |
| BI | `/admin/bi` | Có route | Chưa |
| Cài đặt | `#settings` | Có | Có mục giá |
| Thông tin trung tâm | `/admin/center-info` | Có | Chưa |
| Nhật ký, thiết bị, file, backup, monitoring, AI, workflow, form builder, multi-tenant | menu Hệ thống | Có route | Chưa. Backup và tenant giới hạn super admin |

## Học viên

Menu trung tâm (`AppSidebar` nhánh student thường): tổng quan, luyện tập, hộp thư, lịch, bài tập/tài nguyên, phòng thi, bảng tin, tin tức, đánh giá giảng viên, liên hệ trung tâm, hỗ trợ, hồ sơ.

Menu GiaSuTinHoc24h / cổng miễn phí thêm danh mục khóa, cửa hàng XP, và khóa một số mục bằng `requiresLearningAccess` cùng `FreeFeatureLock`.

## Giảng viên

Tổng quan, hộp thư, học viên được gán, lịch dạy và điểm danh, bài tập/kiểm tra, khóa đào tạo, tài chính cá nhân, bảng tin, tin tức, thông tin trung tâm, hỗ trợ, hồ sơ. Không có menu Admin GiaSuTinHoc24h riêng cho giảng viên.

## API sống (prefix)

`/api/auth`, `tts`, `calls`, `class-room`, `communication-preferences`, `students`, `invoices`, `messages`, `schedules`, `courses`, `teachers`, `assignments`, `quizzes`, `evaluations`, `exam-results`, `system-logs`, `training`, `training-lms`, `transactions`, `settings`, `webhooks`, `staff`, `branches`, `analytics`, `employees`, `notifications`, `mobile-push-tokens`, `mobile-billing`, `files`, `backups`, `monitoring`, `proctor`, `ai`, `ai-support`, `bi`, `finance`, `payroll`, `attendance-makeup-requests`, `workflows`, `builder`, `tenants`, `feed`, `blog`, `center-info`, `cert-prep`, `lesson-practice`, `daily-practice`, `dewskill-classes`, `dewskill-students`, `lms-progress`, `subscription`, `meet-classes`.

## Hoàn thiện, mỏng, và trùng

**Luồng có cả UI và service:** học viên trung tâm, điểm danh buổi (`Schedule`), thu học phí, trả lương theo buổi đã hoàn thành (`services/studentFinanceService.js` `payTeacherForStudent`), gói GiaSuTinHoc24h, luyện tập, tin nhắn, thiết bị đăng nhập.

**Có màn nhưng chưa được mở trong kiểm thử này:** BI, workflow, form builder, multi-tenant, backup, monitoring, AI Center, MOS/IC3, mã kích hoạt, nhân sự. Không kết luận chúng là giao diện rỗng; cũng không kết luận chúng đã chạy đúng trên production.

**Trùng có chủ đích:** ba kho nội dung khóa; `modules/*` song song `models/*` và `routes/*`.

**Không tồn tại:** tài khoản “Admin GiaSuTinHoc24h” tách login; tài khoản “Trung tâm” tách khỏi admin trung tâm.
