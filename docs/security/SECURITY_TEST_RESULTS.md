# Kết quả kiểm thử bảo mật

Phương pháp: đọc mã, rồi sửa ba mục đã duyệt. `node --test tests/unit/registered_device_limit.test.js` ngày 2026-12-05: 7 bài, đều pass. Cùng ngày, checklist dưới đây chạy trên API thử cổng 5098 nối `thang_tin_hoc_test`. Database runtime không bị ghi.

| Tình huống đề bài | Kết quả |
|---|---|
| Học viên xem học viên khác qua GET /students/:id | 403 trên database thử, ngày 2026-12-05 |
| Học viên gọi API admin | GET /api/students trả 403. Chưa thử hết route admin |
| Giảng viên lớp không được gán | Mã lọc teacherId trên list và studentMatchesTeacher trên chi tiết. NOT TESTED thực nghiệm |
| GiaSuTinHoc24h gọi dữ liệu trung tâm và ngược lại | Một số API có lọc. NOT TESTED bằng hai token |
| Trung tâm ngoài chi nhánh | canAccessBranch trên chi tiết học viên. NOT TESTED |
| Free dùng tính năng trả phí | API luyện tập và lớp có check. NOT TESTED bằng token free |
| Hàng nghìn request | Không chạy |
| Thiết bị thứ ba | Đăng nhập tài khoản đã đủ 2 máy trả 403 `DEVICE_NOT_REGISTERED_LIMIT_REACHED` |
| Spam tin | NOT TESTED |
| Upload file lạ | File exe đổi đuôi `.png` vào `/api/messages/upload` trả 400 `MAGIC_MISMATCH` |
| Tải file không quyền | Middleware yêu cầu JWT trừ prefix public. NOT TESTED |
| Token hết hạn / thu hồi | Blacklist và tokenVersion có trong socket auth. NOT TESTED |
| Token trên máy không đăng ký | Mã không kiểm device mỗi request. Kết luận từ mã, chưa gửi token đi |
| Đổi id tài nguyên | Đã đọc học viên. Phần còn lại NOT TESTED |
| Cảnh báo bất thường | Chưa thấy dashboard. NOT TESTED |

## Tiêu chí nghiệm thu

| Tiêu chí | Đánh giá |
|---|---|
| Không còn CRITICAL mở | Không có CRITICAL đã chứng minh |
| HIGH đã có phương án | SEC-RATE-001 và SEC-DEVICE-002 có hướng xử lý, chưa vá |
| API có authz | Đạt trên route đã đọc. Phần còn NOT TESTED |
| Tenant | PASS WITH WARNING trên mã đã đọc |
| Không xem dữ liệu người khác | Học viên xem học viên khác: 403 trên database thử |
| Không vượt gói | NOT TESTED thực nghiệm |
| Không vượt 2 thiết bị | Logic đăng nhập có. Token bị đánh cắp thì chưa chặn |
| Chống brute force | Tài khoản thử: 4 lần sai trả 401, lần 5 và lần 6 trả 403. Khóa 15 phút theo mã |
| Rate limit | Có trên một process production |
| Upload | File exe đổi đuôi bị từ chối ở nháp tin nhắn |
| Socket auth | Có ở handshake |
| Mongo không public | Cổng 27017 và 27018 trên máy này chỉ lắng nghe 127.0.0.1. Chưa kiểm server khách |
| Backup restore | NOT TESTED |
| Log cảnh báo | Một phần |
| Không làm hỏng LMS | Checklist chỉ đọc và đăng nhập trên database thử |

Webhook: hàm kiểm chữ ký trả `invalid_signature` khi đã có secret và chữ ký sai. Process dev không có khóa SePay vẫn bỏ qua kiểm tra. Hồ sơ học viên trên database thử mất 13ms, danh bạ 5ms. Đây là bộ dữ liệu nhỏ, chưa phải số production.

Đếm đọc trên database runtime của máy này: 4 học viên, 0 thiếu gói, 3 GiaSuTinHoc24h và cả 3 đều có `freePortal`, không có bản ghi lệch hai cờ. Database thử: 11 học viên, 0 thiếu gói, 1 GiaSuTinHoc24h, không lệch cờ.

Chưa phục hồi backup. Chưa đo điện thoại tầm trung.
