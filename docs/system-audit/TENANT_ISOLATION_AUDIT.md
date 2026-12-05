# Tách Thắng Tin Học, DewSkill và Trung tâm

## Kết luận kiến trúc

Ba tên trong yêu cầu kiểm toán không phải ba database.

- **Thắng Tin Học / Trung tâm:** học viên `accountType: 'center'`, học phí, buổi học `Schedule`, lương buổi, sidebar “Học viên TT”.
- **DewSkill:** học viên `accountType: 'dewskill'` hoặc `freePortal: true`, lớp `DewskillClass`, Meet, luyện tập ngày, XP, mã gói. Sidebar “DEWSKILL”.
- **Giảng viên:** một collection `Teacher`. Không thấy `accountType` trên giảng viên. Một giảng viên có thể đứng ở lịch trung tâm và được gán cho học viên DewSkill nếu dữ liệu phân công nói vậy.

Admin là một người, nhiều permission (`manage_students`, `manage_dewskill_students`, …). Không có đăng nhập “chỉ DewSkill” tách process.

## Chỗ mã đang lọc thương hiệu

| Chỗ | Cách lọc |
|---|---|
| Danh sách học viên admin | Bỏ DewSkill trừ query đặc biệt |
| Analytics / BI / đối soát 4 nhánh | `accountType != dewskill` và `freePortal != true` (`routes/analyticsRoutes.js`, `services/biService.js`, `services/fourWayReconciliationService.js`). Có test tĩnh `tests/unit/lms_ecosystem_financial_reconciliation_audit.test.js`. Test này **chưa được chạy** trong đợt 2026-12-05 |
| API luyện tập ngày | Từ chối nếu không phải DewSkill/freePortal (`routes/dailyPracticeRoutes.js`) |
| Mua / vào lớp DewSkill | Cùng điều kiện (`services/dewskillClassService.js`) |
| Tạo học viên trung tâm | Gán cứng `accountType: 'center'` |
| Nhóm chat lớp DewSkill | Từ chối học viên không phải DewSkill (`routes/messageRoutes.js` khoảng 214–222) |

## Rủi ro tách dữ liệu

1. Hai cờ `accountType` và `freePortal` cùng nghĩa thương hiệu. Một bản ghi lệch hai cờ sẽ lọt một API và bị chặn API kia. Mã lỗi SYS-ISO-001.
2. Giảng viên không mang thương hiệu. Cách ly học viên DewSkill với học viên trung tâm dựa vào phân công và `studentMatchesTeacher`, không dựa vào “giảng viên DewSkill”.
3. `Tenant` chưa phải biên dữ liệu chính. Chi nhánh (`branchId`) mới là biên admin/staff trên `GET /students/:id`.
4. Báo cáo tin nhắn cũ `docs/MESSAGING_CONTACT_ASSIGNMENT_RULES.md` mô tả `Student.find({})` cho SUPPORT. Trong `services/messagingContactsService.js` ngày 2026-12-05 không còn lệnh đó. Danh bạ đi qua `listDiscoverableContacts`. Không được dùng báo cáo cũ làm lỗi đang sống nếu chưa đối chiếu lại từng dòng.

## UI test

Trên database test, khóa “Tin học văn phòng test” hiện ở Khóa học (trung tâm) và môn Kiểm thử. Màn lớp DewSkill mở riêng và đang 0 khóa. Không thấy danh sách học viên trung tâm nằm trong màn lớp DewSkill ở lần mở đó. Chưa đăng nhập học viên DewSkill và học viên trung tâm song song để xác nhận từng ô dữ liệu.
