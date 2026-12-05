# Khung Avatar Ngày Lễ (Web App Drop-In PNG Assets)

Thư mục này chứa 9 ảnh khung viền tròn ngày lễ (PNG RGBA `512x512` nền trong suốt) cho Web App (`/assets/avatar-frames/<fileName>`).
Tất cả 9 khung đã được cài đặt sẵn và kích hoạt (`hasCustomAsset: true` trong `shared/holidayAvatarFrames.mjs`). Khi cần thay mẫu mới, chỉ cần ghi đè file đúng tên bên dưới.

## Quy chuẩn ảnh PNG đề xuất
- Kích thước vuông: `512x512` px (hoặc `1024x1024` px), định dạng **PNG RGBA nền trong suốt**.
- Lỗ tròn giữa khung (vùng hiển thị avatar): **~78% đường kính khung** (~`400px` trên canvas `512px`, khớp với `frameScale: 1.28`).
- Chi tiết trang trí nổi (hoa mai, cờ đỏ sao vàng, nón lá, bó hoa, v.v.) nằm ở phần rìa góc ngoài `11%`.

## Danh sách 9 tên file chuẩn
1. `frame-tet-duong-lich.png` — Tết Dương lịch (`31/12 – 02/01`)
2. `frame-tet-nguyen-dan.png` — Tết Nguyên Đán (`26 Tết – Mùng 7 ÂL`)
3. `frame-gio-to-hung-vuong.png` — Giỗ Tổ Hùng Vương (`09/03 – 10/03 ÂL`)
4. `frame-giai-phong-mien-nam.png` — Ngày Giải phóng miền Nam (`29/04 – 30/04`)
5. `frame-quoc-te-lao-dong.png` — Ngày Quốc tế Lao động (`01/05`)
6. `frame-thuong-binh-liet-si.png` — Ngày Thương binh Liệt sĩ (`26/07 – 27/07`)
7. `frame-quoc-khanh.png` — Ngày Quốc khánh (`01/09 – 03/09`)
8. `frame-nha-giao-viet-nam.png` — Ngày Nhà giáo Việt Nam (`19/11 – 20/11`)
9. `frame-van-hoa-viet-nam.png` — Ngày Văn hóa Việt Nam (`23/11 – 24/11`)
