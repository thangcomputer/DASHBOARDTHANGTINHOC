# Responsive

## Cách kiểm

Không chụp đủ 11 bề rộng × mọi module. Kết luận theo mã CSS và một lần quan sát Admin.

## Bằng chứng mã

`client/src/index.css` có media 640, 768, 992, 1024, 1200, 1280, 1440. Sidebar desktop và dock `cms-mobile-bottom-nav` ẩn từ `md` trở lên (`AppSidebar.jsx`). Vùng nội dung mobile có `pb-[calc(7.5rem+env(safe-area-inset-bottom))]` trong `DashboardLayout.jsx` để chừa dock.

## Bằng chứng mắt

| Bề rộng | Màn | Kết quả |
|---|---|---|
| Cửa sổ browser mặc định (hẹp, dock hiện) | Admin Luyện tập tự do | Nút Soạn bị dock chặn. SYS-RSP-001 |
| 1440×900 (CDP) | Cùng màn và các màn Admin đã liệt kê trong UI_UX_AUDIT | Sidebar đủ mục, Soạn bấm được, Video đào tạo không bị Đăng xuất che |

## Chưa kiểm

320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1920 trên học viên, giảng viên, GiaSuTinHoc24h, bảng tài chính, modal thu tiền, biểu đồ. Điện thoại Android, iPhone và app Expo không được mở trong đợt này.

Bảng dữ liệu admin vẫn là bảng desktop. Chưa thấy bằng chứng mọi bảng đã có dạng thẻ trên điện thoại.

Trạng thái hạng mục: **NOT TESTED** cho ma trận đầy đủ, có một lỗi P2 đã nhìn thấy.
