# Socket.IO

## Xác thực

`socketAuthMiddleware` lấy token ở `handshake.auth.token`, kiểm blacklist, `tokenVersion`, tài khoản khóa, học viên free chưa `freeUnlocked`.

Sau khi nối, server tự join room theo user, session, role, chi nhánh (`server.js` khoảng 470–576). Học viên trung tâm có room `CENTER_STUDENTS`.

## Giới hạn

Handshake và số socket theo IP và theo user đếm trong `Map` của process. Không chia sẻ giữa nhiều Node.

## Chưa kiểm

Client có emit được tên room tùy ý không. Payload tối đa. Ngắt socket khi admin thu hồi thiết bị (thiết bị không gắn với middleware HTTP nên thu hồi thiết bị không chắc đã cắt socket đang mở). Khóa tài khoản có nhánh từ chối handshake mới; socket đang mở cần đọc thêm `disconnect` khi `accountLocked`.

Đánh dấu các câu đó **NOT TESTED**, trừ handshake auth đã đọc trong mã.

Không phát hiện event tin nhắn bỏ qua `canSendMessage` trong phần HTTP. Socket chat cần đọc handler `message:send` trước khi kết luận. **NOT TESTED** cho từng tên event.
