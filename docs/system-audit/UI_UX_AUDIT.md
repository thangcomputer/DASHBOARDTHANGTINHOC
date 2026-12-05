# Trải nghiệm giao diện

## Đã nhìn thấy

Database test, Admin, khoảng 2026-11-29, desktop sau khi đặt viewport 1440×900:

- Đăng nhập cổng Admin thành công.
- Sidebar có nhóm Học viên TT và DewSkill. Badge học viên ghi số chưa thu học phí, không phải tổng học viên.
- Khóa học báo đủ nội dung sau khi gắn dàn ý, video học viên và video giảng viên cho một khóa test.
- Giá và dàn ý cảnh báo đúng khóa còn thiếu dàn ý.
- Tài chính, lớp DewSkill, Meet, hai phòng thi, hộp thư mở được và có nút thao tác.
- Footer sidebar không còn che mục Video đào tạo ở desktop.

Viewport hẹp trước khi chỉnh 1440: thanh dưới mobile che nút Soạn bài ở Luyện tập tự do (SYS-RSP-001). Bấm được sau khi sang desktop.

## Chưa nhìn thấy

Học viên trung tâm, học viên DewSkill, giảng viên, đăng nhập công khai, dark mode từng màn, popup thu tiền, bảng lương, mobile app thật. Những màn đó không được chấm PASS.

## Việc dùng hàng ngày

Admin trung tâm và DewSkill dùng chung khung: sidebar trái, tiêu đề, nút tìm, thông báo. Học viên DewSkill có theme xanh lá riêng (`data-theme="dewskill"`). Học viên trung tâm dùng token gốc và một số mảng cam (`#f97316` trong `client/src/index.css`).

Ba chỗ sửa nội dung khóa (giá, video giảng viên, bài học viên) buộc admin nhớ ba màn. Bảng Khóa học chỉ cảnh báo và dẫn link, đúng quyết định đã chốt, vẫn là ma sát vận hành.
