# Kiểm toán vai trò và phân quyền

## Vai trò đang chạy

| Vai trò | Cổng vào | Phạm vi đã đọc trong mã |
|---|---|---|
| student | `POST /api/auth/login` | Hồ sơ của chính mình; lịch và bài được gán |
| teacher | cùng route | Học viên `studentMatchesTeacher` |
| admin / staff | `POST /api/auth/login/internal` + CAPTCHA | Theo `adminRole` và permission |
| SUPER_ADMIN | cùng cổng nội bộ | Bỏ qua nhiều permission ở client; backup và tenant là `superAdminOnly` |

`docs/rbac/enterprise-rbac-contract.md` tự ghi LIVE authority là `constants/permissions.js` + `middleware/auth.js`, không phải ma trận enterprise.

## Bằng chứng chặn đọc chéo học viên

`GET /api/students/:id` (`routes/studentRoutes.js` khoảng 541–562):

- Admin/staff phải qua `canAccessBranch`.
- Người còn lại chỉ được xem nếu là chính học viên hoặc giảng viên đang khớp `studentMatchesTeacher`.
- Không khớp thì 403.

`GET /api/students/:id/full-detail` lặp lại cùng ba nhánh (khoảng 589–598) rồi mới trả lịch, hóa đơn, sổ cái.

`GET /api/students` với admin mặc định loại `accountType: 'dewskill'` trừ khi query xin gồm GiaSuTinHoc24h (`studentRoutes.js` khoảng 294).

`studentMatchesTeacher` (`services/enrollmentService.js` khoảng 534–538) bỏ enrollment `cancelled` và `refunded`.

## Thiết bị

`services/registeredDeviceService.js`: hai thiết bị đã đăng ký, thiết bị thứ ba nhận `DEVICE_NOT_REGISTERED_LIMIT_REACHED`. Logout không trả slot. Áp cho học viên và giảng viên. Đợt này không thử đăng nhập thiết bị thứ ba.

## Việc chưa chứng minh bằng request

Chưa gọi lần lượt từng permission staff (chỉ xem doanh thu chi nhánh, không được sửa sổ). Chưa đăng nhập giảng viên test để đối chiếu danh sách học viên với `assignedStudents`. Chưa thử token học viên gọi `PUT /api/students/:id/pay`.

Kết luận đợt này: các route học viên đã đọc có guard. Ma trận đủ mọi permission staff là **chưa kiểm thử**.
