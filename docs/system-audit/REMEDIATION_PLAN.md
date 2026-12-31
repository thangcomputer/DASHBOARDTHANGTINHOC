# Thứ tự khắc phục

Chưa sửa mã trong đợt này. Làm sau khi được duyệt từng mục.

## P0

Không có mục P0 đã chứng minh (mất tiền, lộ dữ liệu đã khai thác, sai số đã cộng sổ).

## Làm trước

1. Xác nhận process khách đang `NODE_ENV=production` (SYS-SEC-001). Việc vận hành, không cần sửa nghiệp vụ.
2. Trên bản sao database, đếm học viên thiếu `subscription` và đếm bản ghi `accountType`/`freePortal` lệch nhau (SYS-SUB-001, SYS-ISO-001). Chưa backfill.
3. Đọc lại danh bạ tin nhắn từ `listDiscoverableContacts` rồi cập nhật báo cáo cũ (SYS-DOC-001) trước khi sửa quyền chat.

## Làm khi duyệt giao diện

4. Dock không che nút Soạn (SYS-RSP-001).
5. Một accent cho trung tâm, giữ theme GiaSuTinHoc24h (SYS-DS-001).
6. Tách cỡ xl/lg GiaSuTinHoc24h (SYS-DS-002).

## Không làm nếu chưa đổi quyết định sản phẩm

- Chặn xuất bản khóa trống.
- Gộp ba kho nội dung khóa.
- Đổi công thức XP, SePay, hai thiết bị.
- Xóa cây `modules/`.
- Gộp màu GiaSuTinHoc24h vào màu trung tâm.

## Lộ trình chất lượng

1. Bản sao staging, cùng mã, database không phải bản đang dạy.
2. Ba tài khoản test: học viên trung tâm, học viên GiaSuTinHoc24h, giảng viên được gán đúng một phía. Đối chiếu danh bạ, lịch, học phí, lương buổi.
3. Chạy test đối soát tài chính đã có trong repo và lưu log vào `TEST_RESULTS`.
4. Sau khi số khớp, mới chuẩn hóa token và component.
5. Rồi mới tính đến siết publish hoặc gộp nội dung khóa.
