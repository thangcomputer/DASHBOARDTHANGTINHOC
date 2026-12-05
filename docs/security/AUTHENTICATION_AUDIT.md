# Xác thực

## Mật khẩu

`models/Student.js` và `models/Teacher.js` hash bcrypt cost 10 trước khi save. So sánh bằng `bcrypt.compare`. API đã đọc không trả field password (schema thường `select: false` trên refresh token). Không thấy Argon2id. Bcrypt cost 10 là chấp nhận được; nâng cost hoặc Argon2 là cải tiến, không phải lỗ đang mở.

## Đăng nhập

- Học viên và giảng viên: `POST /api/auth/login`. Admin/staff bị từ chối route này.
- Admin: `POST /api/auth/login/internal`, CAPTCHA, rồi TOTP nếu bật (`mfaRequired` trong `authRoutes.js`).
- Sai mật khẩu: `loginAttemptService` tăng `loginAttempts`, khóa 15 phút sau 5 lần. Khóa theo tài khoản, không khóa vĩnh viễn theo IP. Master admin đếm lỗi trong RAM theo IP+phone.

## Phiên

- Access JWT và refresh token. Refresh lưu hash phía server (`select: false`).
- `tokenVersion` lệch thì socket và một số luồng từ chối.
- Blacklist token đã thu hồi.
- Cookie `qcms.sid`: HttpOnly, Secure khi production, SameSite lax, 15 phút. Store Mongo khi production.
- Web vẫn giữ JWT trong `localStorage` (SEC-TOKEN-001).

## Quên mật khẩu và đăng ký

Có model `PasswordResetOtp`. Chưa đọc hết thông báo “số điện thoại không tồn tại” và trần gửi lại OTP trong đợt này. Mục đó **NOT TESTED**.

## MFA

TOTP có mã (`utils/totp.js`) cho admin. Chưa chứng minh mọi admin bắt buộc bật MFA. Staff thường chưa thấy nhánh MFA riêng.

## Việc chưa làm

Không dò mật khẩu, không thử refresh reuse, không đăng xuất rồi dùng token cũ trên production.
