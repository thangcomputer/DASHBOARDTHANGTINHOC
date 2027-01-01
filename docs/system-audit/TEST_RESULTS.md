# Kết quả kiểm thử và bảng đánh giá

Ngày báo cáo: 2026-12-05.

## Việc đã làm

- Đọc `server.js` (mount API), `models/Student.js`, `AppSidebar.jsx`, token CSS, guard `GET /students/:id`, lọc GiaSuTinHoc24h ở analytics, trả lương buổi trong `studentFinanceService.js`, kiểm tra thành viên nhóm GiaSuTinHoc24h trong `messageRoutes.js`, danh bạ `listDiscoverableContacts`.
- Dùng kết quả mở UI Admin trên database test ngày 2026-11-29 cho các màn liệt kê trong `UI_UX_AUDIT.md`.
- Không reset database, không thu tiền, không gửi tin, không đổi quyền, không chạy migration, không chạy suite test hôm nay.

## Việc chưa làm

Ma trận 11 viewport, app điện thoại, đăng nhập học viên và giảng viên song song, cộng sổ một hồ sơ thật, đo tốc độ.

## Bảng

Cột **Trung tâm** là mô hình vận hành trung tâm trên cùng ứng dụng admin, không phải sản phẩm đăng nhập thứ ba.

| Hạng mục | Thắng Tin Học | GiaSuTinHoc24h | Trung tâm |
|---|---|---|---|
| Admin | PASS WITH WARNING | PASS WITH WARNING | PASS WITH WARNING |
| Giảng viên | NOT TESTED | NOT TESTED | NOT TESTED |
| Học viên | NOT TESTED | NOT TESTED | NOT TESTED |
| Miễn phí/có phí | PASS WITH WARNING | PASS WITH WARNING | PASS WITH WARNING |
| UI/UX | PASS WITH WARNING | NOT TESTED | PASS WITH WARNING |
| Design System | PASS WITH WARNING | PASS WITH WARNING | PASS WITH WARNING |
| Responsive | NOT TESTED | NOT TESTED | NOT TESTED |
| Phân quyền | PASS WITH WARNING | PASS WITH WARNING | PASS WITH WARNING |
| Nghiệp vụ | PASS WITH WARNING | PASS WITH WARNING | PASS WITH WARNING |
| Tài chính | NOT TESTED | NOT TESTED | NOT TESTED |
| Tin nhắn | NOT TESTED | PASS WITH WARNING | NOT TESTED |
| Bảo mật | PASS WITH WARNING | PASS WITH WARNING | PASS WITH WARNING |
| Hiệu năng | NOT TESTED | NOT TESTED | NOT TESTED |

Giải thích ngắn:

- Admin Thắng và Trung tâm dùng chung các màn đã mở (học viên, khóa, tài chính, phòng thi). GiaSuTinHoc24h admin mới mở lớp và Meet, chưa mở danh sách học viên GiaSuTinHoc24h, XP, mã gói.
- Miễn phí/có phí: schema và vài API có khóa; chưa thử hết hạn.
- Design: token đọc được, còn lệch cam/xanh và bậc chữ GiaSuTinHoc24h.
- Phân quyền: guard hồ sơ học viên đã đọc; chưa thử hết permission staff.
- Nghiệp vụ: chuỗi lương buổi có chống trả trùng trong mã; chưa đối chiếu số.
- Tin nhắn GiaSuTinHoc24h: có nhánh từ chối học viên trung tâm trong nhóm lớp. Chưa gửi tin.
- Responsive để NOT TESTED vì mới có một lỗi dock, chưa có ma trận.

Không có ô PASS thuần. Chưa đủ bằng chứng để gọi một hạng mục sạch trên cả ba bề mặt.
