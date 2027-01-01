# Gói miễn phí, trả phí và giới hạn

Không đổi giá, không tạo giao dịch.

## Những gì schema đang mô tả

`models/Student.js`:

- `freePortal`: tự đăng ký cổng miễn phí.
- `freeUnlocked`: gói Meet còn hạn thì mở hỗ trợ, tin nhắn, phòng thi, bài tập. Comment trong schema: mua XP không mở các mục này.
- `subscription.plan`: `1m | 3m | 6m | 12m | lifetime`. Comment: học viên cũ thiếu trường được coi là vĩnh viễn. `expiresAt` null = không hết hạn; quá hạn thì chỉ còn màn gia hạn.
- `aiPlan`: gói hỏi AI, comment ghi dùng chung GiaSuTinHoc24h và trung tâm.

Khóa học catalog có `price` bắt buộc. Học viên trung tâm có học phí riêng (`paid`, `paidAmount`, enrollment). Đó là học phí buổi/khóa, không phải gói thời hạn GiaSuTinHoc24h.

## Ba lớp quyền

| Lớp | Bằng chứng | Lỗ chưa chứng minh |
|---|---|---|
| Giao diện | `FreeFeatureLock`, `requiresLearningAccess` trên menu học viên | Ẩn nút không chứng minh API từ chối |
| API luyện tập ngày và lớp GiaSuTinHoc24h | Từ chối tài khoản không phải GiaSuTinHoc24h/freePortal | Chưa gửi request giả lập hết hạn |
| Học phí trung tâm | `PUT /students/:id/pay` có `MANAGE_FINANCE` | Chưa thử gọi bằng token học viên trong đợt này |

## Câu hỏi bắt buộc

| Câu hỏi | Kết quả đợt này |
|---|---|
| Miễn phí có vào chức năng trả phí không? | Giao diện có khóa. API tương ứng chưa được gọi bằng tài khoản miễn phí hết hạn |
| Trả phí có mất quyền sau đăng nhập lại không? | Không thử |
| Hết hạn có cập nhật đúng không? | Chỉ thấy comment schema, không thấy job chạy trong đợt này |
| Sửa body request để vượt gói? | Không thử |
| Gói GiaSuTinHoc24h áp nhầm học viên trung tâm? | API lớp GiaSuTinHoc24h và luyện tập ngày có kiểm `accountType`/`freePortal`. Analytics loại GiaSuTinHoc24h khỏi doanh thu trung tâm |
| UI, API, DB khớp sau nâng cấp? | Không tạo giao dịch nên không đối chiếu |

## Rủi ro ghi nhận

SYS-SUB-001: học viên cũ không có `subscription` bị coi là lifetime. Nếu dữ liệu thật có hồ sơ thiếu field, họ không bị khóa hạn. Cần đối soát dữ liệu trên bản sao, không sửa production trong đợt audit.

Không có giới hạn dung lượng file theo gói trong các field đã đọc trên `Student`. Không kết luận là không tồn tại ở chỗ khác; chưa thấy field quota trong schema học viên.
