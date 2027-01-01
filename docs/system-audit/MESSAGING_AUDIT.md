# Tin nhắn và realtime

## Đang chạy

Prefix `/api/messages`, model `Message`, `Group`, `ConversationVisibility`, Socket.IO (tài liệu `docs/SOCKET_IO_DOCUMENTATION.md`). Web `Inbox.jsx`, mobile có màn tin nhắn. Admin đã mở `/admin/inbox` trên database test: thấy khung chọn hội thoại và nút gửi toàn bộ. Không gửi tin.

## Quy tắc đã thấy trong mã ngày 2026-12-05

`resolveAndValidateGroupParticipants` (`routes/messageRoutes.js`):

- Nhóm lớp GiaSuTinHoc24h từ chối học viên không phải `accountType === 'dewskill'` và không phải `freePortal`.
- Học viên thêm vào nhóm lớp phải có quyền lớp còn hạn, trừ admin GiaSuTinHoc24h.
- Người không phải admin GiaSuTinHoc24h chỉ thêm được người nằm trong `listDiscoverableContacts`.

`listDiscoverableContacts` lọc theo policy danh bạ, chi nhánh và tenant suy ra từ chi nhánh. Không còn `Student.find({})` trong file này. Báo cáo `docs/MESSAGING_CONTACT_ASSIGNMENT_RULES.md` mô tả lỗ SUPPORT thấy mọi học viên là **lệch so với file service hiện tại**. Cần coi báo cáo đó là lịch sử cho đến khi đọc lại từng hàm một.

`studentMatchesTeacher` không tính enrollment đã hủy hoặc đã hoàn phí. Sau khi thu hồi phân công, gửi tin mới bị chặn và hội thoại chuyển chỉ đọc (nhánh `canSend: false` khoảng dòng 145–149). Lịch sử vẫn đọc được. Đó là quyết định nghiệp vụ đã ghi ở đầu file contact rules, không phải lỗi mất tin.

## Chưa thử

Gửi tin hai chiều, file đính kèm, đã đọc, gọi thoại, học viên GiaSuTinHoc24h không thấy học viên trung tâm trong danh bạ, staff chi nhánh này không thấy học viên chi nhánh kia. Những câu này cần tài khoản test, không dùng khách thật.

Socket: chưa đo rò phòng `branch_*` khi đổi chi nhánh. Mục này để **NOT TESTED**, không chép lại lỗi cũ nếu dòng mã đã đổi.
