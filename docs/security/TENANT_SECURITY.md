# Cách ly thương hiệu

Không có `tenant_id` do học viên gửi lên để chọn database. Backend lấy học viên từ token rồi đọc `accountType` và `freePortal`.

## Kiểm soát đã đọc

- Danh sách học viên admin bỏ GiaSuTinHoc24h trừ query đặc biệt.
- Analytics, BI, đối soát loại `accountType: dewskill` và `freePortal: true`.
- Luyện tập ngày và lớp GiaSuTinHoc24h từ chối học viên trung tâm.
- Nhóm chat lớp GiaSuTinHoc24h từ chối học viên không phải GiaSuTinHoc24h.
- `GET /students/:id` admin/staff qua `canAccessBranch`.

## Điểm yếu kiến trúc

Hai cờ GiaSuTinHoc24h có thể lệch (đã ghi SYS-ISO-001 ở audit hệ thống). Giảng viên không có cờ thương hiệu. Socket join `branch_${id}` và `CENTER_STUDENTS` theo dữ liệu user lúc kết nối (`server.js` khoảng 470–576). Chưa thử emit sự kiện giả từ client.

Cache SWR nằm trên trình duyệt từng user. Chưa thấy cache server dùng chung trả nhầm thương hiệu. **NOT TESTED** với hai tài khoản đăng nhập song song.

Đổi `tenantId` trên header không được coi là lỗ cho đến khi một route tin header hơn token. Chưa grep hết mọi route đọc `X-Tenant-Id`. Client có gửi header này. Nếu một route dùng header để lọc dữ liệu mà không khớp token, đó là lỗ. Đánh dấu **NOT TESTED** cho từng handler.
