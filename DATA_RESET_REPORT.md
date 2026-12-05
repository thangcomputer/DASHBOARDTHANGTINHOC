# BÁO CÁO RESET VÀ KHỞI TẠO DỮ LIỆU MẪU (DATA RESET REPORT)

## 1. Xác nhận Môi trường An toàn (Pre-Flight Safety Gate)

- **Môi trường (`NODE_ENV`):** `development`
- **Cơ sở dữ liệu kết nối (`MONGODB_URI`):** `mongodb://127.0.0.1:27018/dashboardthangtinhoc?replicaSet=rs0` (local replica set)
- **Trạng thái kiểm tra:** Đạt điều kiện an toàn (Local Development). Không chạy trên Production hoặc URI không xác định.
- **Script thực thi:** [reset_and_seed_lms_audit.cjs](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/scripts/reset_and_seed_lms_audit.cjs)

---

## 2. Sao lưu Trước khi Xóa (Phase 1 Backup)

- **Thư mục sao lưu:** `backups/pre-reset-2026-12-04/`
- **Thời điểm tạo manifest:** `2026-12-04T07:58:11.141Z`
- **Tệp manifest:** [manifest.json](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/backups/pre-reset-2026-12-04/manifest.json)
- **Tệp tổng hợp sau seed:** [seed_summary.json](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/backups/pre-reset-2026-12-04/seed_summary.json)
- **Phạm vi sao lưu:** Toàn bộ **37 collection có dữ liệu** đã được xuất ra định dạng MongoDB Extended JSON (`.ejson.json`), đảm bảo khả năng rollback nguyên vẹn.
- **Lệnh rollback (nếu cần khôi phục nguyên trạng trước reset):** Sử dụng các file `.ejson.json` trong `backups/pre-reset-2026-12-04/` hoặc `mongoimport` theo danh sách trong [manifest.json](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/backups/pre-reset-2026-12-04/manifest.json).

---

## 3. Tài nguyên & Tài khoản Quản trị được Bảo toàn (Preserved Assets)

Không xóa cấu hình hệ thống, quyền hạn, tài khoản Admin/Staff, tenant, chi nhánh, hoặc tài nguyên dùng chung:

| Thành phần bảo toàn | Số lượng | Chi tiết |
|---|---:|---|
| `tenants` | 1 | `6a775e1d2f33f25fb4d0e83f` |
| `branches` | 2 | `online` (`CNON`, `6a775ec367c11b383f5f940c`), `TRỰC TIẾP` (`CNTT`, `6a7af607535c0ba2b1dfb0bf`) |
| `systemsettings` | 1 | Cấu hình toàn hệ thống (không bị ghi đè) |
| Internal `teachers` (`admin`/`staff`) | 4 | `HIGHT ADMIN` (`0900000000` / `HIGH_ADMIN`), `NHÂN VIÊN ONLINE` (`0700000000` / `STAFF`), `NHÂN VIÊN SUPPORT` (`0600000000` / `SUPPORT`), `NV TRỰC TIẾP` (`0800000000` / `STAFF`) |
| `employees` | 1 | Giữ nguyên hồ sơ nhân sự nội bộ |
| `counters` | 4 | Bộ đếm mã hóa đơn/chứng từ |
| `fileassets` | 169 | Kho tệp upload dùng chung |
| `blogposts` | 2 | Bài viết tin tức |
| `certprepcourses` / `levels` / `tests` / `questions` | 3 / 7 / 2 / 3 | Ngân hàng cấu hình chứng chỉ dùng chung |
| `lessonquizzes` | 11 | Quiz mẫu cấu hình |

---

## 4. Đối soát Số lượng Bản ghi Trước Reset – Sau Reset – Sau Seed – Sau E2E

| Collection | Trước Reset | Sau Reset (Trước Seed) | Sau Seed (Chuẩn) | Sau E2E Audit | Ghi chú |
|---|---:|---:|---:|---:|---|
| `students` | 3 | 0 | 5 | 5 | 3 Center (`STUDENT_01..03`) + 2 DewSkill (`STUDENT_04..05`) |
| `teachers` (tổng) | 5 | 4 | 7 | 7 | 4 Admin/Staff bảo toàn + 3 GV mới (`TEACHER_01..03`) |
| `courses` (Center) | 9 | 0 | 3 | 3 | `CENTER_01`, `CENTER_02`, `CENTER_03` |
| `dewskillclasses` | 0 | 0 | 3 | 3 | `DEWSKILL_01`, `DEWSKILL_02`, `DEWSKILL_03` |
| `schedules` | 6 | 0 | 13 | 13 | Lịch quá khứ & tương lai `2026-12` (đã dọn probe E2E) |
| `schedulehistories` | 135 | 0 | 13 | - | Lịch sử tạo/điểm danh/hủy khớp 13 lịch |
| `teacherassignmentsegments` | 45 | 0 | 4 | - | Lịch sử phân công GV theo enrollment |
| `teacherpayrollstatements` | 0 | 0 | 3 | 3 | `paid` (`T1`), `partially_paid` (`T2`), `approved` (`T3`) |
| `ledgerentries` | 15 | 0 | 13 | 13 | 12 `posted` + 1 `void` (`999,000` VND) |
| `transactions` | 1 | 0 | 3 | - | 2 `confirmed` (`300k`, `200k`) + 1 `cancelled` (`150k`) |
| `invoices` | 12 | 0 | 4 | - | Tổng 4 HĐ `issued` = `10,200,000` VND |
| `creditnotes` | 2 | 0 | 2 | - | Hoàn tiền `3,000,000` VND cho `STUDENT_03` |
| `paymentsessions` | 0 | 0 | 3 | - | 2 `paid` (`DS-01`, `DS-02`) + 1 `pending` (`DS-03`) |
| `studentdewskillclassaccesses` | 0 | 0 | 3 | - | 2 `full` (`STUDENT_04`) + 1 `preview` (`STUDENT_05`) |
| `meetclasses` | 0 | 0 | 1 | - | Lớp Meet DewSkill cho `STUDENT_04` |
| `groups` | 0 | 0 | 1 | - | Group lớp DewSkill |
| `messages` | 159 | 0 | 9 | - | 8 DM + 1 group message (`9` bản ghi sau seed) |
| `notifications` | 41 | 0 | 3 | 17 | 3 sau seed + 14 thông báo phát sinh tự nhiên khi E2E chạy |
| `aisupportsessions` | 21 | 0 | 0 | - | Đã dọn dữ liệu AI thử nghiệm cũ |
| `auditlogs` | 162 | 0 | 12 | - | Log thanh toán/hoàn tiền/duyệt lương trong quá trình seed |

---

## 5. Kiểm tra Toàn vẹn Tham chiếu & Dữ liệu Mồ côi (Integrity Check)

- **Kiểm tra sau Reset (Trước Seed):**
  - `schedules`: `0`
  - `payrolls`: `0`
  - `dewskillAccesses`: `0`
  - `messages`: `0`
  - `ledgerEntries`: `0`
- **Kiểm tra sau E2E Audit (`16/16 PASS`):**
  - Không còn học viên probe (`0988990001`: `0`, `0988990002`: `0`).
  - Không có `Schedule`, `LedgerEntry`, `TeacherAssignmentSegment`, hay `TeacherPayrollStatement` mồ côi.
  - `students=5`, `teachersTeacher=3`, `courses=3`, `dewskillclasses=3`, `schedules=13`, `payrolls=3`, `ledgerTotal=13` (`ledgerPosted=12`).
