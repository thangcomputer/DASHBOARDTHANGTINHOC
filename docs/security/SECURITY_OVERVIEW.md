# Tổng quan bảo mật

Ngày đọc mã: 2026-12-05. Không tấn công production, không sửa mã, không đọc secret.

Hệ thống là một API Express (`server.js`) cho web React và app Expo. Thắng Tin Học, GiaSuTinHoc24h và Trung tâm dùng chung process. Cách ly là `accountType` / `freePortal` / `branchId`, không phải ba máy chủ.

## Lớp đang có trong mã

- Helmet, CORS có kiểm origin, cookie `httpOnly` + `secure` khi production, `SameSite=lax`.
- CSRF trên `/api`.
- `mongoSanitize` và `hpp`.
- Mật khẩu bcrypt cost 10 trên Student và Teacher.
- JWT, blacklist, `tokenVersion`.
- Khóa đăng nhập 5 lần / 15 phút (`services/loginAttemptService.js`).
- CAPTCHA và TOTP cho admin (`routes/authRoutes.js`, `utils/totp.js`).
- Giới hạn 2 thiết bị lúc đăng nhập (`services/registeredDeviceService.js`).
- Rate limit API chỉ khi `NODE_ENV=production` (`middleware/apiRateLimit.js`).
- Upload riêng tư qua `uploadsAuthMiddleware`.
- Webhook SePay từ chối khi production mà thiếu khóa.
- Socket xác thực JWT (`middleware/socketAuth.js`).

## Lớp chưa chứng minh hoặc còn hở

- Rate limit và bộ đếm Socket nằm trong RAM của một process.
- Token web nằm ở `localStorage`. Mỗi request API không kiểm lại thiết bị.
- Danh sách học viên cho phép tới 5000 bản ghi một lần với admin hoặc giảng viên.
- `/healthz` công khai trạng thái DB, Redis, RAM.
- Chưa đo cổng Mongo, WAF, backup restore, hay chạy bộ test phá quyền.

Không có cơ sở để nói hệ thống an toàn tuyệt đối. Chi tiết từng mục ở các file cùng thư mục. Bảng PASS / NOT TESTED ở `SECURITY_TEST_RESULTS.md`.
