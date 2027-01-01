# Luồng nghiệp vụ

Đối chiếu mã và tài liệu ADR `docs/adr/0004-glossary-and-state-machines.md`. Không chạy lại từng bước trên dữ liệu thật.

## Tài khoản

Đăng nhập học viên/giảng viên và đăng nhập nội bộ là hai route. Đăng nhập web mới thay phiên web cũ (`SESSION_REVOKED`). Quên mật khẩu có model `PasswordResetOtp`. Khóa tài khoản có `accountLocked`, tách khỏi trạng thái học vụ. Chưa bấm quên mật khẩu và khóa tài khoản trong đợt này.

## Khóa và ghi danh

Tạo khóa không bắt buộc bài học. Trạng thái mặc định có thể là published. Admin được cảnh báo chứ không bị chặn. Ghi danh học viên trung tâm nằm trên `Student.enrollments`. Lớp GiaSuTinHoc24h là `DewskillClass` + `StudentDewskillClassAccess`, không dùng `Schedule` của trung tâm.

## Điểm danh tới lương

Chuỗi trong mã (`payTeacherForStudent`):

1. Buổi `Schedule` status `completed`, đúng `teacherId`, chưa `is_paid_to_teacher`, đúng `studentConfirmStatus`.
2. Cộng tiền theo `salaryRateSnapshot` hoặc `teacher.baseSalaryPerSession`.
3. Đánh dấu từng buổi đã trả, có `idempotencyKey` trên `Transaction`.
4. Buổi completed của giảng viên khác không bị trả nhầm vào sổ giảng viên hiện tại; API trả 409 và nói rõ.

Buổi không ở trạng thái `completed` không vào query trả lương. Buổi đã trả không bị cộng lần hai nhờ cờ `is_paid_to_teacher`.

Chưa chứng minh trên dữ liệu thật: điểm danh trùng hai dòng, buổi hủy vẫn completed, số buổi admin khác số buổi giảng viên. Có API bảng lương `/api/payroll` (generate, submit, approve, pay, lock). Chưa mở màn Nhân sự.

## Khóa học ba kho

Một khóa xuất bản có thể có giá mà không có video. Đã thấy trên database test trước khi gắn mẫu, và còn thấy ở khóa “Lập trình test” sau khi khóa kia đã đủ. Đó là hành vi đang chốt, được cảnh báo trên UI.

## Tin nhắn

Xem `MESSAGING_AUDIT.md`.
