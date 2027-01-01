# Bảo mật

Đọc mã và tài liệu đóng băng `docs/SECURITY_CONTRACT_FREEZE.md`. Không dò phá production, không đổi quyền tài khoản thật.

## Đang có

| Hạng mục | Bằng chứng |
|---|---|
| Đăng nhập tách cổng | Học viên/giảng viên và admin nội bộ |
| CAPTCHA admin | Route login internal; môi trường không production có thể trả đáp án trong JSON |
| CSRF | `app.use('/api', csrfProtection)`. Bearer và một số Origin localhost ngoài production được bỏ qua |
| Rate limit | `apiRateLimitUnlessAuth` |
| IDOR hồ sơ học viên | `GET /students/:id` và `full-detail` trả 403 nếu không phải chính chủ, giảng viên được gán, hoặc admin/staff đúng chi nhánh |
| Thiết bị | Tối đa 2, slot không trả khi logout |
| Mật khẩu | Hash trước save trên Student |
| Token | `tokenVersion` tăng khi cần đá phiên |
| Upload / XSS / CORS | Chưa đọc hết middleware file và header trong đợt này |

## Rủi ro

SYS-SEC-001 (P1, chưa khai thác): CAPTCHA trả lời trong JSON khi không phải production. Đúng cho dev. Nếu một máy public để `NODE_ENV` khác production, cổng admin yếu đi. Cần xác nhận process đang chạy là production. Không in secret.

SYS-SEC-002 (P2): `modules/` không được mount nhưng chứa bản sao route. Sửa nhầm file đó không có hiệu lực, hoặc sau này mount nhầm sẽ lệch quyền.

Không kết luận “không IDOR” cho mọi resource. Mới đọc học viên, nhóm chat GiaSuTinHoc24h, và lọc danh sách. Chưa đọc file download theo id, invoice theo id, payroll theo id.

Trạng thái bảo mật tổng: **PASS WITH WARNING** trên các route đã đọc; phần còn lại **NOT TESTED**.
