# Chống spam và bot

## Đăng nhập

5 lần sai thì khóa tài khoản 15 phút. Không khóa vĩnh viễn vì một IP. CAPTCHA trên cổng admin. Limiter đăng nhập tồn tại trong code auth. Ngoài production, rate limit API chung tắt (SEC-RATE-001).

## Đăng ký

Cổng miễn phí có mã riêng (`freePortalSocial`, auth). Chưa đo số đăng ký liên tiếp và câu trả lời “số đã tồn tại”. **NOT TESTED**.

## Tin nhắn

Gửi tin bị chặn khi không còn quyền phân công (`canSendMessage`). Chưa thấy trần số tin mỗi phút cho user thường trong đoạn đã đọc. Socket có hạn handshake và số socket theo IP/user trong RAM (`socketAuth.js`). Nhiều instance thì hạn này không cộng dồn.

Chưa gửi tin liên tục trên staging.

## Nhóm API

| Nhóm | Trong mã | Dùng chung nhiều máy |
|---|---|---|
| API thường | Có, chỉ production, RAM | Không |
| Auth / CAPTCHA | Có limiter | Chưa xác nhận Redis |
| Upload | Giới hạn kích thước multer từng route | Không phải rate theo user tập trung |
| Thanh toán webhook | Xác thực chữ ký khi có khóa | Idempotency một số nhánh SePay |
| Socket | Map trong process | Không |

Không dùng bộ đếm RAM làm cơ chế duy nhất nếu chạy nhiều process. Hiện tại bộ đếm đang là RAM.
