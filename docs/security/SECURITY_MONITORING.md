# Giám sát

## Đang có

- Pino HTTP.
- `SystemLog` và màn nhật ký admin (chưa mở lại hôm nay).
- `AuditLog` model.
- `requestMetrics` gắn trong `server.js`.
- Monitoring service dùng cho `/healthz` và route `/api/monitoring`.
- Khóa đăng nhập ghi trên document user.

## Chưa có trong mã đã đọc

Dashboard một trang cho: đăng nhập sai theo IP, tải list bất thường, spam tin, đổi quyền, lệch tenant. Cảnh báo đẩy cho admin khi có các việc đó. **NOT TESTED** / chưa thấy bộ rule.

## Cách ghi log an toàn

Webhook không log giá trị token. Quy ước: không log mật khẩu, JWT đầy đủ, cookie, nội dung tin nhắn. Cần một lượt grep `logger` gần auth trước khi gọi là đạt. Đợt này chỉ xác nhận vài chỗ.

Không xây dashboard mới trong đợt audit.
