# Hiệu năng

Đợt này không đo thời gian, không profile React, không giải thích slow query trên Mongo đang chạy.

## Quan sát từ mã, chưa đo

- Web dùng SWR, `dedupingInterval` 30 giây, không revalidate khi focus (đã ghi ở tài liệu kiến trúc trước).
- GET trùng được gộp inflight ở `client/src/services/inflightGet.js`.
- `GET /students/:id/full-detail` kéo schedule, invoice và ledger của một học viên trong một request. Hữu ích cho hồ sơ, nặng nếu lịch sử dài. Chưa đo.
- Danh bạ tin nhắn load ứng viên rồi lọc policy trong process. Chưa đo với số học viên production.
- Socket và worker BullMQ tồn tại. Redis có thể tắt (`ENABLE_REDIS`). Chưa xem hàng đợi lúc tải.

## Thiết bị yếu

Không có số liệu điện thoại tầm trung hay máy cấu hình thấp.

Trạng thái: **NOT TESTED**. Không chấm FAIL khi chưa có số.
