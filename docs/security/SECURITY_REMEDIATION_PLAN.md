# Kế hoạch xử lý

Đã làm trong mã ngày 2026-12-05. Chưa đụng Mongo, Redis, Argon2, localStorage và MFA học viên. Mỗi mục hoàn tác được bằng git.

## Tuần 1 — không đổi trải nghiệm học viên

1. Xác nhận process khách là `NODE_ENV=production` và có `SEPAY_*` nếu nhận webhook.
2. Xác nhận Mongo không lắng nghe public. User app không phải root.
3. Đã hạ trần `GET /api/students` còn 100. Giảng viên tải nhiều trang 100 dòng. `?export=1` chỉ admin có `manage_students`, mỗi lần ghi audit `student.list_export`. Rollback: trả trần 5000.

## Tuần 2 — phiên

4. Access token mặc định vẫn 8 giờ (`JWT_EXPIRES_IN`). Không rút thêm để khỏi ngắt buổi học. Refresh vẫn xoay vòng.
5. Đã kiểm thiết bị lúc refresh cho học viên và giảng viên đã có máy đăng ký. Không kiểm trên từng GET. Refresh không mở slot mới.
6. Đã đổi câu thông báo đủ 2 thiết bị. Không liệt kê máy đang gắn.

## Khi có Redis

7. Đưa rate limit API, auth và socket sang store chung nếu chạy hơn một Node. Một process thì RAM vẫn chấp nhận được sau khi production đã bật limiter.

## Không làm ngay

- Argon2 thay bcrypt trên mọi user (phải có kế hoạch login lại).
- Bỏ localStorage trong một ngày (gãy web và mobile nếu làm nửa vời).
- MFA bắt buộc cho mọi học viên.
- WAF tự viết trong Node.

## Kiểm lại

Trên staging, với tài khoản test:

- Học viên GET id người khác nhận 403.
- Token học viên GET `/api/students` nhận 403.
- Đăng nhập thiết bị thứ ba nhận thông báo giới hạn. Đăng xuất không mở slot.
- Refresh sau khi thu hồi thiết bị bị từ chối.
- 6 lần sai mật khẩu thì lần sau bị khóa, mở lại sau 15 phút.
- Upload file `.exe` đổi đuôi bị từ chối.
- Webhook sai chữ ký nhận 401 khi đã cấu hình khóa.

Ghi kết quả vào `SECURITY_TEST_RESULTS.md`.
