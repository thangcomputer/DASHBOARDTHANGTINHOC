# Gói miễn phí và trả phí

## Backend là nơi quyết

Luyện tập ngày và lớp GiaSuTinHoc24h đọc `Student` từ id trong token, không nhận `accountType` từ body để tự nâng quyền (`routes/dailyPracticeRoutes.js`, `giaSuTinHoc24hClassService.js`).

Tạo học viên trung tâm ghi đè `accountType` thành `center`.

`freeUnlocked` mở tin nhắn, phòng thi, bài tập. Comment schema: mua XP không mở các mục đó. Chưa gửi request giả lập đổi `freeUnlocked`.

Học viên cũ thiếu `subscription` được mã coi là lifetime. Đó là rủi ro nghiệp vụ hơn là bypass request (SYS-SUB-001).

## Tiền

Webhook SePay: production thiếu API key và HMAC thì 503. Có khóa thì `verifySepayRequest`. Ngoài production, thiếu khóa thì bỏ qua chữ ký. Không được chạy server public với `NODE_ENV` khác production.

Một số nhánh ghi `idempotencyKey` (`payment:sepay:session:...`). Trả lương buổi cũng có idempotency. Chưa replay webhook trên staging.

Giá khóa catalog do admin lưu. Chưa tìm request học viên tự gửi `price` để ghi đè học phí. `PATCH /students/:id/price` yêu cầu `MANAGE_FINANCE`.

## Chưa thử

Tài khoản free gọi API phòng thi, sửa `expiresAt`, gửi lại webhook, đổi gói bằng body. Tất cả **NOT TESTED**.
