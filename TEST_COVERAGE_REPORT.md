# BÁO CÁO ĐỘ PHỦ KIỂM THỬ (TEST COVERAGE REPORT)

## 1. Ma trận Độ phủ theo Module & Vai trò

| Giai đoạn / Module | Phạm vi đã kiểm thử | Kênh xác minh | Trạng thái |
|---|---|---|---|
| **Xác thực đa vai trò & Single-session** | `SUPER_ADMIN`, `HIGH_ADMIN`, `STAFF` (2 chi nhánh), `SUPPORT`, `TEACHER_01..03`, `STUDENT_01..05`; web + mobile (`/auth/login/internal`, `/public`, `/mobile`); captcha; khóa tài khoản; chặn sai mật khẩu & chéo cổng | Live E2E (#1–#3, #16), `test:phase15:unit` | **PASS 100%** |
| **Tách biệt khóa học DewSkill vs Center** | 3 lớp DewSkill (`DEWSKILL_01..03`) với bài học, DailyPractice, Meet, XP vs 3 khóa Center (`CENTER_01..03`); `/api/courses` vs `/api/dewskill-classes/my-visible` (`full` vs `preview`) | Live E2E (#4, #15) | **PASS 100%** |
| **Đăng ký & Luồng kích hoạt quyền học** | DewSkill tự đăng ký -> thanh toán -> simulate -> tự mở khóa + ghi Ledger `dewskill`; Center admin tạo HV -> chặn HV chưa nộp phí (`403`) -> thu phí -> gán GV -> đăng nhập `200` + Ledger `center` | Live E2E (#5, #6) | **PASS 100%** |
| **Phân công GV & Kiểm tra chuyên môn** | Gán đúng chuyên môn, từ chối sai chuyên môn (`400`), điều chuyển GV bảo toàn buổi `completed` cho GV cũ (`oldCompleted=2`), cô lập HV ngoài lớp | Live E2E (#6, #16) | **PASS 100%** |
| **Điểm danh & Khóa buổi đã trả lương** | `present`, `late`, `makeup`, `absent_excused`, `absent_unexcused` (`no_show`), `cancelled`, `scheduled` tương lai; GV chấm -> HV xác nhận -> snapshot `150k`; chặn GV khác (`403`); chặn sửa buổi đã trả lương (`409`); chặn chấm buổi tương lai & trùng slot | Live E2E (#7, #8) | **PASS 100%** |
| **Tài chính, Công nợ & Đối soát** | `/api/finance/summary` (`center`, `dewskill`, `all`); thu đủ / thu từng phần / chờ thanh toán / hủy / hoàn tiền + `CreditNote`; loại bỏ `void` (`999k`) & `cancelled` (`150k`); `/analytics/revenue`, `/bi/overview`, `/reconciliation-4-way` | Live E2E (#9–#11), Audit & Parity unit tests | **PASS 100%** |
| **Bảng lương Giảng viên & RBAC** | 3 mức đơn giá (`150k`, `200k`, `250k`); trạng thái `paid`, `partially_paid`, `approved`; GV chỉ xem lương của mình, bị `403` khi xem GV khác; HV bị `403` (BUG-04 fix) | Live E2E (#12), `lms_ecosystem_financial_reconciliation_audit.test.js` | **PASS 100%** |
| **Tin nhắn, Nhóm & Socket.IO Realtime** | Ma trận danh bạ RBAC (`STUDENT_04` không thấy `STAFF`/`HIGH_ADMIN`, `STUDENT_05` bị `403`, `STUDENT_01` thấy đúng GV phụ trách & `STAFF online`); chặn trộn Center vào nhóm DewSkill; WebSocket `message:send` -> `message:receive` + HTTP `PUT /read` | Live E2E (#13, #14) | **PASS 100%** |
| **Bộ Unit Tests hiện hữu + Mới + Lint/Build** | 11/11 Audit+Parity unit; 885/885 unit suite (29 suites); 28/28 Phase 15 security unit; Backend ESLint (`0` errors); Client ESLint + `vite build` (`2,575` modules); Mobile `npx tsc --noEmit` (`0` errors) | CLI automated runs | **PASS 100%** |

---

## 2. Minh bạch Giới hạn Phạm vi (Chưa Tự động hóa Hoàn toàn bằng Browser/Device Thật)

Để đảm bảo trung thực tuyệt đối trong báo cáo kiểm thử:
1. Các bài kiểm thử E2E trong đợt reset/audit này xác minh trực tiếp **HTTP API thực, MongoDB thật và WebSocket Socket.IO thật** kèm `vite build` (web) và `tsc --noEmit` (mobile).
2. Các thao tác **tương tác UI trực quan trên thiết bị di động Expo Go thật / trình duyệt sau lần seed mới** (ví dụ: hiển thị push notification trên phần cứng Android/iOS, cổng thanh toán SePay webhook ngân hàng thật thay cho `simulate-paid`, hoặc kiểm tra giao diện pixel trên từng tab sau khi dữ liệu vừa reset) cần người dùng mở trình duyệt (`http://localhost:5173`) và ứng dụng Expo để nghiệm thu trực quan bằng bộ tài khoản trong `TEST_DATA_CREDENTIALS.md`.
3. Bộ dữ liệu hiện đang có 2 `CreditNote` cho tình huống `STUDENT_03` (`1` do `postRefund` tự sinh gắn sổ cái và `1` bản ghi minh họa bổ sung từ script seed) — đây là chủ đích minh họa trên DB mẫu, không ảnh hưởng tới `LedgerEntry` hoàn tiền chuẩn (`3,000,000` đ).
