# Bảo vệ dữ liệu

## Ai được kéo danh sách

`GET /api/students` trả 403 với role khác admin, staff, teacher. Học viên không tải cả danh sách bằng API này (đã đọc nhánh else khoảng dòng 318).

Giảng viên bị thêm điều kiện teacherId. Admin bị lọc chi nhánh khi `branchFilter` có giá trị. Trần 5000 bản ghi vẫn lớn (SEC-LIST-001).

Export Excel và PDF chưa được gọi thử. **NOT TESTED**.

## Trường nhạy cảm

Điện thoại, học phí, lương nằm trong hồ sơ học viên và payroll. `full-detail` trả hóa đơn cho đúng người đã qua guard. Chưa kiểm response có thừa hash mật khẩu không. Schema password thường không select. Cần một response mẫu trên staging để chắc.

## Log

Pino được dùng. Đợt đọc không thấy log mật khẩu. Webhook log chỉ ghi có hay không có header, không ghi giá trị token (`webhookRoutes.js` khoảng 33–36). Vẫn cần rà logger auth một lượt trước khi kết luận sạch.

## Source map và git

Chưa kiểm bản build production có source map công khai không. **NOT TESTED**. Không quét toàn bộ git history tìm secret trong đợt này.
