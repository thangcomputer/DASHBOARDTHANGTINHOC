# Điểm danh, số buổi và tiền

## Nguồn số

| Số | Nơi ghi |
|---|---|
| Buổi học trung tâm | `Schedule` |
| Đã trả giảng viên | `Schedule.is_paid_to_teacher` |
| Đơn giá | `salaryRateSnapshot` trên buổi, hoặc `Teacher.baseSalaryPerSession` |
| Giao dịch | `Transaction` với `idempotencyKey` |
| Sổ | `LedgerEntry` |
| Học phí học viên | field học viên + enrollment + `Invoice` |
| Doanh thu báo cáo | analytics loại học viên GiaSuTinHoc24h |
| Bảng lương tháng | `TeacherPayrollStatement`, route `/api/payroll` |
| GiaSuTinHoc24h | mua lớp `DewskillClassPurchaseLog`, không cộng vào doanh thu trung tâm theo filter đã đọc |

## Đối soát đã đọc, chưa chạy số

`payTeacherForStudent` chỉ lấy buổi completed chưa trả của đúng giảng viên. Hai lần gọi cùng key trả về giao dịch cũ. Buổi của giảng viên cũ không bị trả vào giảng viên mới.

`GET full-detail` đọc hóa đơn và ledger refund, comment ghi không tự tạo hóa đơn khi GET (tránh chứng từ mồ côi).

Test tĩnh `tests/unit/lms_ecosystem_financial_reconciliation_audit.test.js` khẳng định analytics/BI/đối soát 4 nhánh loại GiaSuTinHoc24h. **Chưa chạy test trong đợt này.**

## Chưa đối chiếu bằng dữ liệu

Không cộng sổ một học viên thật. Không so số buổi giảng viên với số buổi admin trên production. Không bấm “Xác nhận thu” trên database test (màn Tài chính đã hiện nút và doanh thu 0đ với học viên test chưa nộp).

Trạng thái: logic chống trả trùng có trong mã. Khớp số production = **NOT TESTED**.
