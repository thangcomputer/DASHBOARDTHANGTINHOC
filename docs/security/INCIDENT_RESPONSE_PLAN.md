# Phản ứng sự cố

Chưa kích hoạt. Đây là quy trình để dùng khi có việc thật.

## Mức

- Mất admin hoặc lộ JWT admin: cô lập ngay.
- Lộ danh sách học viên hoặc học phí: cao.
- Spam làm chậm, chưa lộ dữ liệu: trung bình.
- Dò mật khẩu bị khóa 15 phút: theo dõi.

## Việc làm trong 30 phút

1. Xác định route và tài khoản từ log, không copy token vào chat.
2. Tăng `tokenVersion` hoặc blacklist token của tài khoản bị lộ. Đăng xuất các phiên.
3. Không xóa học viên để “xóa dấu”. Giữ log.
4. Nếu nghi mất máy chủ: ngắt origin khỏi internet sau khi có bản sao disk, rồi đổi mật khẩu Mongo và JWT trên kênh riêng.
5. Nếu nghi mã hóa dữ liệu: dừng ghi, phục hồi từ backup ngoài máy. Không ghi đè backup còn tốt.

## Việc làm sau

- Thu hồi thiết bị đã đăng ký nếu secret thiết bị lộ.
- Đổi mật khẩu tài khoản bị dính. Không đổi hàng loạt học viên khi chưa biết phạm vi.
- Ghi thời điểm, route, số bản ghi bị đọc nếu biết.
- Vá lỗ đã dùng, rồi kiểm trên staging.

## Liên hệ

Người vận hành LMS quyết định báo phụ huynh hoặc học viên. Kỹ thuật không tự gửi tin hàng loạt.
