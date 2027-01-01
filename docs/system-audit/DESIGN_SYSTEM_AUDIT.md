# Màu, chữ và component

## Font

`client/src/index.css` đặt `--font-family-sans: 'Be Vietnam Pro', system-ui, …`. GiaSuTinHoc24h lặp lại cùng họ font trong `giasutinhoc24h-tokens.css`. Tiếng Việt có fallback Segoe UI / Arial. Không thấy trang đổi sang một họ font khác trong token gốc.

Thang chữ gốc dùng `clamp` từ khoảng 14px đến 40px. Trong `[data-theme="giasutinhoc24h"]`, `--font-size-xl` và `--font-size-lg` cùng trỏ `--dew-fs-title` (20px). Bậc H2 và H3 của GiaSuTinHoc24h bị dồn một cỡ. SYS-DS-002.

## Màu

| Vùng | Token đã đọc |
|---|---|
| Gốc / trung tâm | `--brand-500: #10b981`, `--brand-600: #059669` |
| GiaSuTinHoc24h | đè `--brand-500: #22C55E`, `--brand-600: #16A34A`, nền `#F0FDF4` |
| Điểm cam | `#f97316` vẫn còn trong `index.css` (khoảng dòng 3069 và gradient 5487) |

GiaSuTinHoc24h được cô lập bằng selector `[data-theme="giasutinhoc24h"]`. Trung tâm không có một file token cam/xanh duy nhất: emerald ở `:root` và cam ở rule lẻ. SYS-DS-001.

Trạng thái thành công/cảnh báo/lỗi đi theo class Tailwind (`emerald`, `amber`, `red`) rải trong từng màn, chưa thấy một bộ semantic token `--status-success` dùng toàn app.

## Component

Có class chung `cms-*` (gutter, mobile dock, card). Nhiều màn vẫn tự viết nút Tailwind (`rounded-2xl`, chiều cao không chung). Nút “chính” không cùng một component.

Khoảng cách GiaSuTinHoc24h có `--dew-space-1` đến `--dew-space-8` và radius 12/16/20. Trung tâm không dùng cùng bộ biến đó.

## Đề xuất token (chưa áp dụng)

Giữ hai theme. Chuẩn hóa tên, không gộp màu thương hiệu.

- Color: `--brand-*` theo theme; `--status-success|warning|danger|info` dùng chung.
- Type: Display 32, H1 24, H2 20, H3 18, Body 16, Small 14, Caption 12. GiaSuTinHoc24h không gán xl = lg.
- Space: 4, 8, 12, 16, 24, 32.
- Radius: 8 input, 12 card, 16 modal.
- Shadow: một mức card, một mức modal.
- Button: chiều cao 40 (desktop) và 44 (chạm).
- Breakpoint đã có trong CSS: 640, 768, 1024, 1280, 1440. Thêm quy ước 320 chỉ để không tràn, không thiết kế layout riêng cho từng số trong danh sách 11 cỡ.

Không sửa CSS trong đợt audit này.
