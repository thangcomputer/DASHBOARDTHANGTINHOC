# API

## Đã thấy

- JSON tối đa `JSON_BODY_LIMIT` hoặc 10mb.
- `mongoSanitize` đổi key `$` trước khi vào route.
- `hpp` chống trùng query.
- Helmet bật CSP `default-src 'none'` chỉ khi production (API). CSP của web Vite là việc của bản build, chưa xem header site khách.
- Lỗi route học viên thường trả `error.message`, không thấy trả `stack` ở các nhánh đã đọc.
- `GET /api/students/:id` và `full-detail`: 403 nếu không phải chính chủ, giảng viên được gán, hoặc admin/staff đúng chi nhánh.
- `PUT /students/:id/pay` yêu cầu `MANAGE_FINANCE`.
- Tạo học viên trung tâm gán `accountType = 'center'`, không tin body.

## IDOR chưa đọc hết

Đã đọc học viên và một phần upload. Chưa đọc từng id của invoice, payroll, file bài tập, export Excel. Những API đó **NOT TESTED**.

## Trần danh sách

`limit` học viên tối đa 5000 (SEC-LIST-001). Học viên role student bị 403 ở list. Giảng viên chỉ thấy học viên có `teacherId` hoặc enrollment trùng id, kể cả enrollment không lọc status ở đoạn query này.

## Rate limit

Xem SEC-RATE-001. Auth có limiter riêng (file auth import `captchaLimiter`). Bộ đếm auth chưa được xác nhận là Redis.

## Thông tin thừa

`/healthz` trả tình trạng DB và RAM (SEC-HEALTH-001).
