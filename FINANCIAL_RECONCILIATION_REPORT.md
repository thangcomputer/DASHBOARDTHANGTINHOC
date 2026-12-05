# BÁO CÁO ĐỐI SOÁT TÀI CHÍNH & BẢNG LƯƠNG (FINANCIAL RECONCILIATION REPORT)

## 1. Tổng hợp Doanh thu – Chi phí – Lợi nhuận theo Hệ sinh thái (`GET /api/finance/summary`)

Số liệu đối chiếu trực tiếp giữa `sumFinancialRevenue()` (MongoDB `LedgerEntry` `status: "posted"`, loại trừ `status: "void"` và `isSimulated: true`) và API `/api/finance/summary`:

| Chỉ tiêu (VND) | Trung tâm (`ecosystem=center`) | DewSkill (`ecosystem=dewskill`) | Toàn hệ thống (`ecosystem=all`) | Công thức / Nguồn đối chiếu |
|---|---:|---:|---:|---|
| **Tổng Thu gộp (`payments`)** | `10,200,000` | `2,100,000` | `12,300,000` | Tổng bút toán `type: "payment"` (`4` Center + `2` DewSkill) |
| **Tổng Hoàn tiền (`refunds`)** | `3,000,000` | `0` | `3,000,000` | Bút toán `type: "refund"` (`STUDENT_03` hoàn khóa `CENTER_02`) |
| **Giảm giá (`discounts`)** | `0` | `0` | `0` | `type: "discount"` / `"coupon"` |
| **Điều chỉnh (`adjustments`)** | `0` | `0` | `0` | `type: "adjustment"` |
| **Doanh thu Thuần (`net`)** | **`7,200,000`** | **`2,100,000`** | **`9,300,000`** | `payments - refunds - discounts + adjustments` |
| **Tổng Chi (`costs`)** | `1,000,000` | `200,000` | `1,200,000` | Center: `500k` lương GV + `500k` vận hành/tài liệu; DewSkill: `200k` hạ tầng |
| **Lợi nhuận (`profit`)** | **`6,200,000`** | **`1,900,000`** | **`8,100,000`** | `net - costs` |

### Bản ghi Hủy / Nháp được Loại trừ Đúng Quy tắc
1. **Bút toán `LedgerEntry` trạng thái `void`:** `999,000` đ (`seed:expense:voided:demo` — chi phí nháp bị hủy) **không** được cộng vào `costs`.
2. **Phiếu chi `Transaction` trạng thái `cancelled`:** `150,000` đ (`seed:tx:cancelled:demo` — phiếu chi nháp bị hủy của `TEACHER_01`) **không** được cộng vào chi lương hoặc `LedgerEntry`.
3. **Ghi danh trạng thái `cancelled` (`CENTER_03` của `STUDENT_02`):** `3,600,000` đ **không** tính vào `activeCourseValue` hay công nợ phải thu (`outstanding`).

---

## 2. Đối soát Học phí & Công nợ Học viên Trung tâm (`GET /api/finance/students/:id`)

| Học viên | Khóa hiệu lực (`activeCourseValue`) | Khóa hủy / hoàn | Đã thu khóa hiệu lực (`paidCashIn`) | Tổng thu Ledger (`ledgerPayments`) | Đã hoàn (`refundedCashOut`) | Công nợ còn lại (`outstanding`) |
|---|---:|---|---:|---:|---:|---:|
| `STUDENT_01` (`0922000001`) | `2,400,000` | Không | `2,400,000` | `2,400,000` | `0` | **`0`** |
| `STUDENT_02` (`0922000002`) | `5,400,000` (`CENTER_02` + `CENTER_01 pending`) | `CENTER_03 cancelled` (`3.6M`) | `3,000,000` | `3,000,000` | `0` | **`2,400,000`** |
| `STUDENT_03` (`0922000003`) | `3,600,000` (`CENTER_03` thu từng phần) | `CENTER_02 refunded` (`3.0M`) | `1,800,000` | `4,800,000` | `3,000,000` | **`1,800,000`** |
| **Tổng Trung tâm** | **`11,400,000`** | `6,600,000` | **`7,200,000`** | **`10,200,000`** | **`3,000,000`** | **`4,200,000`** |

- Kiểm tra phương trình cân bằng Trung tâm:
  - `activeCourseValue (11,400,000) - paidCashIn (7,200,000) = outstanding (4,200,000)` — **KHỚP 100%**.
  - `ledgerPayments (10,200,000) - refundedCashOut (3,000,000) = net (7,200,000) = paidCashIn (7,200,000)` — **KHỚP 100%**.

### Chi tiết Hệ sinh thái DewSkill
- `STUDENT_04`: Đã thanh toán `DEWSKILL_01` (`900,000` đ) + `DEWSKILL_02` (`1,200,000` đ) = **`2,100,000` đ** (ghi `ecosystem: "dewskill"`, `businessLine: "dewskill_class"`). Có 1 `PaymentSession` `pending` cho `DEWSKILL_03` (`1,500,000` đ) chưa ghi vào doanh thu.
- `STUDENT_05`: Chưa phát sinh thanh toán (`0` đ).
- Hai học viên DewSkill bị **loại trừ hoàn toàn** khỏi KPI Trung tâm trên `/api/analytics/revenue?ecosystem=center` (`newStudentsCount=3`, `totalRevenue=7,200,000`) và `/api/bi/overview?ecosystem=center` (`studentsTotal=3`, `revenuePeriod=7,200,000`).

---

## 3. Đối soát Hóa đơn (`Invoice`) & Phiếu hoàn (`CreditNote`)

- **`Invoice` (`status: "issued"`, `docType: "invoice"`):** 4 hóa đơn = `2,400,000 + 3,000,000 + 1,800,000 + 3,000,000` = **`10,200,000` đ** (khớp 100% tổng `payments` Center).
- **`CreditNote` (`status: "issued"`):** 2 chứng từ ghi có (`3,000,000` đ mỗi chứng từ) được tạo trong DB do script seed vừa gọi `ledgerService.postRefund(...)` (tự động phát hành 1 `CreditNote` gắn bút toán hoàn) vừa khởi tạo thêm 1 `CreditNote` minh họa lý do chuyển khóa. Trên sổ cái `LedgerEntry`, chỉ có **01 bút toán hoàn `3,000,000` đ** nên doanh thu thuần (`7,200,000` đ) không bị trừ trùng.

---

## 4. Đối soát Bảng lương Giảng viên Tháng `2026-12` (`GET /api/payroll?month=2026-12`)

| Giảng viên | Đơn giá / buổi | Buổi tính lương (T12/2026) | Buổi loại trừ | Tổng lương (`netPayableAmount`) | Đã chi (`paidAmount`) | Còn phải trả (`remainingAmount`) | Trạng thái (`status`) |
|---|---:|---|---|---:|---:|---:|---|
| `TEACHER_01` | `150,000` đ | 2 buổi (`present`, `late`) | 1 `absent_excused`, 1 `cancelled`, 1 `scheduled` tương lai | `300,000` | `300,000` | `0` | `paid` |
| `TEACHER_02` | `200,000` đ | 2 buổi (`present`, `present`) | 1 `no_show`, 1 `scheduled` tương lai | `400,000` | `200,000` | `200,000` | `partially_paid` |
| `TEACHER_03` | `250,000` đ | 3 buổi (`present`, `makeup`, `present`) | 1 `scheduled` tương lai | `750,000` | `0` | `750,000` | `approved` |
| **Tổng cộng** | — | **7 buổi hợp lệ** | **6 buổi không tính** | **`1,450,000`** | **`500,000`** | **`950,000`** | — |

- **Đối soát chi lương giữa Payroll – Transaction – Ledger:**
  - Tổng đã trả trên `TeacherPayrollStatement`: `300,000 + 200,000 + 0 = 500,000` đ.
  - Tổng `Transaction` `confirmed`: `300,000 + 200,000 = 500,000` đ (loại trừ `150,000` đ `cancelled`).
  - Tổng `LedgerEntry` `type: "salary", ecosystem: "center"`: `500,000` đ.
  - Cộng chi phí vận hành + tài liệu Center (`350,000 + 150,000 = 500,000` đ) = **`1,000,000` đ** `costs` Center — **KHỚP 100%**.
- **Kiểm tra đối soát 4 chiều (`GET /api/finance/reconciliation-4-way?month=2026-12`):** HTTP `200`, xác nhận không còn rò rỉ học viên DewSkill vào tập đối soát Center.
