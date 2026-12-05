# BÁO CÁO LỖI PHÁT HIỆN VÀ KHẮC PHỤC (BUG REPORT)

Tổng số lỗi nghiêm trọng thực tế phát hiện trong quá trình kiểm toán mã nguồn và kiểm thử toàn diện: **04 lỗi** (`3 CRITICAL`, `1 HIGH`). Tất cả **04/04 lỗi đã được vá triệt để**, có unit test hồi quy và đã xác minh qua lần chạy Live E2E `16/16 PASS`.

---

## BUG-01 — Doanh thu gói/lớp DewSkill bị phân loại nhầm sang Trung tâm (`center`)

- **Mức độ:** `CRITICAL` (Sai lệch báo cáo tài chính giữa hai hệ sinh thái)
- **Tệp & dòng liên quan:**
  - [ledgerService.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/services/ledgerService.js#L25-L49)
  - [dewskillClassService.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/services/dewskillClassService.js#L1510-L1520)
  - [subscriptionService.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/services/subscriptionService.js#L669-L678)
- **Nguyên nhân gốc:**
  - `inferLedgerClassification()` trong `ledgerService.js` chỉ nhận dạng `purchaseType === 'lesson_practice_course'` và `source === 'dewskill_class'`, nhưng bỏ sót `purchaseType === 'dewskill_class'` và `purchaseType === 'subscription_renewal'` khi thanh toán qua `sepay` / `sepay_session`.
  - Đồng thời, `fulfillClassPurchase` (`dewskillClassService.js`) và `fulfillSubscriptionPayment` (`subscriptionService.js`) không truyền tường minh `ecosystem: 'dewskill'` và `businessLine: 'dewskill_class'` khi gọi `settlePayment()`, khiến bút toán rơi vào nhánh `tuition` (`ecosystem: 'center'`).
- **Tác động:** Tiền bán lớp DewSkill / gia hạn gói DewSkill bị cộng nhầm vào doanh thu Trung tâm trên `/api/finance/summary?ecosystem=center`.
- **Cách khắc phục:**
  - Bổ sung `purchaseType === 'dewskill_class'` và `purchaseType === 'subscription_renewal'` vào điều kiện `businessLine = 'dewskill_class'` (`ecosystem = 'dewskill'`) trong `inferLedgerClassification()`.
  - Truyền tường minh `ecosystem: 'dewskill', businessLine: 'dewskill_class'` trong `dewskillClassService.js` và `subscriptionService.js`.
- **Xác minh sau sửa:** Live E2E Test #5 (`DewSkill self-register -> checkout -> simulate-paid`) xác nhận `LedgerEntry` ghi đúng `ecosystem: 'dewskill'`, `businessLine: 'dewskill_class'`; Test `BUG-01` trong `lms_ecosystem_financial_reconciliation_audit.test.js` PASS.

---

## BUG-02 — Học viên DewSkill rò rỉ vào thống kê Analytics, BI & Đối soát 4 chiều của Trung tâm

- **Mức độ:** `CRITICAL` (Sai lệch số lượng học viên và doanh thu Trung tâm)
- **Tệp & dòng liên quan:**
  - [analyticsRoutes.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/routes/analyticsRoutes.js#L133), [L235](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/routes/analyticsRoutes.js#L235), [L351](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/routes/analyticsRoutes.js#L351)
  - [biService.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/services/biService.js#L118)
  - [fourWayReconciliationService.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/services/fourWayReconciliationService.js#L96-L99)
  - [phase2_p1_accounting_payroll_parity.test.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/tests/unit/phase2_p1_accounting_payroll_parity.test.js#L295)
- **Nguyên nhân gốc:** Bộ lọc loại trừ học viên DewSkill tại các file trên sử dụng hai trường không tồn tại trong schema `Student` (`appSource: { $ne: 'dewskill' }` và `registrationType: { $ne: 'dewskill_free' }`) thay vì hai trường chuẩn của model là `accountType` và `freePortal`.
- **Tác động:** Mọi học viên DewSkill đều vượt qua bộ lọc `$ne` (vì trường không tồn tại nên luôn khác giá trị loại trừ) và bị đếm nhầm vào `newStudentsCount`, `studentsTotal`, và tập đối soát 4 chiều của Trung tâm.
- **Cách khắc phục:** Thay thế toàn bộ bộ lọc bằng chuẩn schema: `{ accountType: { $ne: 'dewskill' }, freePortal: { $ne: true } }` và cập nhật unit test `phase2_p1_accounting_payroll_parity.test.js`.
- **Xác minh sau sửa:** Live E2E Test #11 xác nhận `/api/analytics/revenue?ecosystem=center` trả `newStudentsCount=3` (loại bỏ `STUDENT_04..05`), `/api/bi/overview?ecosystem=center` trả `studentsTotal=3`; `BUG-02` unit test PASS.

---

## BUG-03 — `getStudentFinanceCard` bỏ qua khoản thu từng phần và giảm giá khi tính công nợ

- **Mức độ:** `HIGH` (Sai lệch công nợ học viên trên Thẻ Tài chính)
- **Tệp & dòng liên quan:**
  - [ledgerService.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/services/ledgerService.js#L781-L814)
- **Nguyên nhân gốc:** `getStudentFinanceCard()` trước đây chỉ cộng vào `paidCashIn` những enrollment có cờ `paid === true` (hoặc tương đương), đồng thời không trừ `discounts` trong công thức `outstanding`. Vì vậy, học viên đã đóng học phí từng phần (ví dụ đóng `1,800,000` / `3,600,000` đ, `paid` vẫn là `false`) bị hiển thị `paidCashIn = 0` và `outstanding = 3,600,000` đ.
- **Tác động:** Nhân viên/Kế toán thu dư nợ sai hoặc hiển thị công nợ không khớp với sổ cái `LedgerEntry`.
- **Cách khắc phục:**
  - Tổng hợp số tiền đã thu thực tế theo `enrollmentId` từ `LedgerEntry` (bù trừ `payment - refund`, bỏ qua `void` & `isSimulated`), kết hợp với `e.paidAmount` (hoặc `student.paidAmount` cho khóa đơn lẻ active) nếu enrollment chưa bật `paid === true`, vẫn giữ nguyên quy tắc loại trừ khóa `cancelled` / `refunded`.
  - Áp dụng công thức `outstanding = Math.max(0, activeCourseValue - activePaidCash - discounts)`.
- **Xác minh sau sửa:** Live E2E Test #10 (`STUDENT_03` đóng `1.8M` / `3.6M` -> `outstanding = 1,800,000`) và `BUG-03` unit test (full, partial, combo active+pending+cancelled+refunded, discount) đều PASS.

---

## BUG-04 — Lỗ hổng RBAC trên `GET /api/payroll`: Học viên / Nhân viên thường truy cập được bảng lương (`200` thay vì `403`)

- **Mức độ:** `CRITICAL` (Lộ dữ liệu bảng lương toàn trung tâm cho tài khoản `student` / `staff` không có quyền)
- **Tệp & dòng liên quan:**
  - [payrollRoutes.js](file:///d:/web/WEB%20T%E1%BB%94NG%20H%E1%BB%A2P/DASHBOARDTHANGTINHOC-fresh/routes/payrollRoutes.js#L28-L43)
  - API phát hiện: `GET /api/payroll?month=2026-12` (và các endpoint payroll dùng `hasFinanceReadAuthority` / `hasFinanceWriteAuthority`)
- **Nguyên nhân gốc:**
  - `userHasPermission()` trong `middleware/auth.js` là hàm **`async`** trả về một `Promise<boolean>`.
  - Trong `routes/payrollRoutes.js`, `hasFinanceReadAuthority(req)` và `hasFinanceWriteAuthority(req)` gọi `if (userHasPermission(...)) return true;` **mà thiếu `await`**! Trong JavaScript, một `Promise` object luôn là *truthy*, khiến `if (userHasPermission(...))` **luôn luôn trả về `true`** ngay cả khi `Promise` resolve thành `false`!
  - Ngoài ra, `hasFinanceReadAuthority(req)` không chặn sớm vai trò ngoài `['admin', 'staff']`, nên khi `STUDENT_01` (`role: 'student'`) gọi `GET /api/payroll?month=2026-12`, hàm trả về `true` -> HTTP `200` kèm toàn bộ danh sách bảng lương!
- **Tác động:** Bất kỳ học viên hoặc nhân viên không có quyền tài chính nào cũng có thể đọc (hoặc vượt qua gate kiểm tra read authority trên) API `/api/payroll`.
- **Cách khắc phục:**
  - Thêm `await` trước mọi lời gọi `userHasPermission(...)` trong `hasFinanceWriteAuthority` và `hasFinanceReadAuthority`.
  - Bổ sung chặn vai trò đầu hàm `hasFinanceReadAuthority`: `const role = String(req.user?.role || '').toLowerCase(); if (!['admin', 'staff'].includes(role)) return false;`.
- **Xác minh sau sửa:**
  - Live E2E Test #12 xác nhận `STUDENT_01` gọi `GET /api/payroll?month=2026-12` và `GET /api/payroll/:id` đều trả **`403`**; `TEACHER_01` chỉ xem được đúng 1 bảng lương của chính mình và bị `403` khi xem bảng lương `TEACHER_02`.
  - Unit test `BUG-04` trong `lms_ecosystem_financial_reconciliation_audit.test.js` xác nhận `student`, `teacher`, `staff` rỗng quyền đều nhận `false` cho cả read & write.
