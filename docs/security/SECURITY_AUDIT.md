# Kiểm toán lỗ hổng

Mỗi mục có vị trí mã. Chưa khai thác trên dữ liệu khách.

## SEC-RATE-001 — HIGH

- Thành phần: API, Socket, CAPTCHA.
- Cách thấy: `apiRateLimitUnlessAuth` trả `next()` ngay khi `NODE_ENV !== 'production'`. Các limiter không truyền `store` Redis. `socketHandshakeMap` là `Map` trong process.
- Thực tế: một process production có giới hạn. Nhiều process hoặc môi trường quên `NODE_ENV` thì bộ đếm không chung, hoặc không bật.
- Tác động: dò mật khẩu và flood dễ hơn khi có nhiều instance hoặc cấu hình sai.
- Khắc phục: bật limiter ở mọi môi trường public; store Redis khi có hơn một process. Giữ trần cao cho admin đang mở nhiều GET.
- File: `middleware/apiRateLimit.js` khoảng dòng 114–117; `middleware/socketAuth.js` khoảng dòng 57–59.
- Kiểm lại: chưa, vì chưa sửa.

## SEC-DEVICE-002 — HIGH

- Thành phần: phiên học viên và giảng viên.
- Cách thấy: `middleware/auth.js` không nhắc `deviceKey` hay `DEVICE_PROOF`. Giới hạn thiết bị nằm ở luồng đăng nhập.
- Thực tế: JWT còn hạn dùng được trên máy khác cho đến khi hết hạn hoặc bị blacklist.
- Tác động: đánh cắp token qua XSS hoặc máy chung bỏ qua trần 2 thiết bị cho đến hết hạn token.
- Khắc phục: access token ngắn, refresh xoay vòng đã có thì siết thêm; cân nhắc kiểm device proof trên refresh, không trên mọi GET (tránh làm chậm học viên).
- File: `middleware/auth.js`, `services/registeredDeviceService.js`.
- Kiểm lại: chưa.

## SEC-TOKEN-001 — MEDIUM

- Thành phần: web.
- Cách thấy: `client/src/services/api.js` ghi `*_access_token` và `*_refresh_token` vào `localStorage`.
- Thực tế: script chạy trên trang đọc được token. Cookie phiên `qcms.sid` thì HttpOnly, nhưng API chính dùng Bearer.
- Tác động: XSS thành chiếm phiên.
- Khắc phục: chuyển refresh sang cookie HttpOnly khi sửa auth, có rollback. Không làm trong đợt này.
- File: `client/src/services/api.js` khoảng 468–481.

## SEC-LIST-001 — MEDIUM

- Thành phần: `GET /api/students`.
- Cách thấy: `limit` bị kẹp tối đa 5000 (`studentRoutes.js` khoảng 349). Route từ chối role không phải admin, staff, teacher (khoảng 316–319). Teacher bị lọc theo `teacherId`.
- Thực tế: học viên không gọi được danh sách. Admin hoặc giảng viên bị chiếm token có thể kéo một trang rất lớn.
- Tác động: rút dữ liệu học viên trong phạm vi quyền của token đó.
- Khắc phục: hạ trần trang (ví dụ 100) và tách export có audit. Chưa sửa.

## SEC-QUERY-001 — MEDIUM

- Thành phần: tải file.
- Cách thấy: `uploadsAuth.js` nhận `access_token` trên query string.
- Thực tế: token có thể dính log proxy và lịch sử trình duyệt.
- Tác động: lộ phiên nếu log bị đọc.
- Khắc phục: chỉ Bearer, hoặc URL ký hạn ngắn không phải JWT đầy đủ.
- File: `middleware/uploadsAuth.js` khoảng 49–52.

## SEC-HEALTH-001 — LOW

- Thành phần: `GET /healthz`.
- Cách thấy: trả `db`, `redis`, `queue`, RSS và heap (`server.js` khoảng 221–232).
- Tác động: lộ sức khỏe máy, không lộ URI.
- Khắc phục: probe nội bộ trả mỗi `ok`.

## SEC-CAPTCHA-001 — HIGH nếu server public không phải production, còn lại INFORMATIONAL

- Cách thấy: `allowCaptchaHint = process.env.NODE_ENV !== 'production'` (`authRoutes.js` khoảng 769). Đã dùng đáp án JSON trên database test.
- Production đặt đúng thì nhánh này tắt.
- Khắc phục: xác nhận process khách. Không tắt nhánh dev trong repo khi chưa có môi trường test riêng.

## SEC-DOC-001 — LOW

- Báo cáo tin nhắn cũ nói SUPPORT kéo mọi học viên. `messagingContactsService.js` hiện không còn `Student.find({})`. Không tính là lỗ đang sống.

## Không ghi là lỗ đã chứng minh

SQL injection: không có SQL trên luồng chính. NoSQL operator trong body bị `mongoSanitize`. RCE và path `..` trên upload công khai bị chặn ở `isPublicUploadPath`. Mass assignment `accountType` bị gán cứng `center` khi tạo học viên trung tâm. Chưa đọc hết mọi `findByIdAndUpdate(req.body)`.
