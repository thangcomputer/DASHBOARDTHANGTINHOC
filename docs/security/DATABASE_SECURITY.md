# Database và backup

## Những gì mã cho thấy

Ứng dụng nối Mongo bằng `MONGODB_URI`. Không có username/password trong repo ở các file đã mở. Không in URI trong báo cáo này.

Production session dùng `connect-mongo` khi có URI. Thiếu `connect-mongo` thì process production dừng (`server.js` khoảng 178–191).

## Chưa xác minh trên máy đang chạy

- Cổng 27017/27018 có lắng nghe ra internet hay chỉ loopback.
- Tài khoản Mongo của app có phải root không.
- TLS tới Mongo.
- Backup có mã hóa và có máy thứ hai không.
- Đã thử restore chưa.

Các mục trên là **NOT TESTED**. Không xóa và không ghi đè backup.

## Nhật ký

Có `AuditLog`, `SystemLog`, route nhật ký admin. Chưa đối chiếu một thao tác đổi học phí với một dòng log.

## Least privilege

Không thấy connection string trong mã đã đọc nên không kết luận quyền user Mongo. Cần xem user trên server, không đoán.
