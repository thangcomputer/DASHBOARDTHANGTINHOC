# AUDIT QUY TẮC DANH BẠ, PHÂN CÔNG GIẢNG VIÊN & VÒNG ĐỜI THU HỒI QUYỀN

**Trạng thái:** Đã chuẩn hóa Giai đoạn 3–4 (Bảo toàn lịch sử chỉ đọc khi đổi/hủy GV + ẩn khung nhập cho cả HV & GV; đồng bộ `refund` / `DELETE enrollment` / `assign-teacher` / thu hồi tức thì qua Socket & `tokenVersion`)

> **Quyết định nghiệp vụ đã áp dụng trong Code:**
> - **Khi đổi hoặc hủy phân công Giảng viên (`TEACHER ↔ STUDENT`):** KHÔNG xóa tin nhắn lịch sử trong DB; thu hồi quyền nhắn mới/gọi/typing/pin/reaction tức thì; `GET /messages/conversations/:userId` & `GET /messages/:conversationId` trả cờ `readOnly: true` và `readOnlyReason`; Web (`Inbox.jsx`, `FloatingMessenger.jsx`) & Mobile (`MessageScreens.tsx`, `messageApi.ts`) giữ lịch sử ở chế độ **Chỉ đọc** và **ẩn hoàn toàn khung nhập cho cả Học viên lẫn Giảng viên**.
> - **Hoàn học phí (`refund`) & Hủy ghi danh (`DELETE /enrollments`):** `studentMatchesTeacher` kiểm tra trạng thái `enrollments` hợp lệ (loại bỏ `cancelled`/`refunded` kể cả khi còn `student.teacherId` cũ), pull `Teacher.assignedStudents` và phát `CONTACT_LIST_UPDATED` đúng đối tượng.

---

## 1. NGUYÊN TẮC DANH BẠ VS HỘI THOẠI VS LỊCH SỬ (MỤC 4 & MỤC 5)

### 1.1 Hiện trạng sinh Danh bạ (`GET /api/messages/contacts`)
- **Backend (`services/messagingContactsService.js:285-496`):**
  - **Học viên GiaSuTinHoc24h** (`THANH NHÀN`, đã kiểm chứng live DB): `GET /contacts` chỉ trả về `[HỖ TRỢ TIN HỌC (SUPPORT)]` + các giảng viên có `student.teacherId` hoặc `enrollments[].teacherId`. Các bạn đã xác nhận: khi HV GiaSuTinHoc24h chưa được phân công GV, không còn tự kéo GV cùng nhóm lớp hay `STAFF` chi nhánh vào danh bạ 1-1.
  - **Tuy nhiên danh bạ backend vẫn còn 4 lỗ hổng nghiệp vụ:**
    1. `SUPPORT` (`L307-317`) gọi `Student.find({})` — thấy **100% học viên** cả GiaSuTinHoc24h lẫn Thắng Tin Học, tất cả chi nhánh.
    2. `STAFF` có `branchId: null` (`L319-327`) gọi `Student.find({})` (Center) và `Teacher.find({ role: 'teacher' })` — thấy **100% học viên Center & 100% GV mọi chi nhánh/tenant**. Ngược lại, học viên/GV có `branchId: null` cũng thấy toàn bộ `STAFF` (`L354, 377`).
    3. Học viên hoặc Giảng viên có bản ghi `enrollments` đã `cancelled` hoặc `refunded` vẫn lọt vào danh bạ (`L345, L371`), vì query chỉ khớp `'enrollments.teacherId': userId` và không kiểm tra `status` của enrollment hay trạng thái `active` của Teacher (`L390`).
    4. `Teacher.assignedStudents` (`L342, L347`) bị **lệch đồng bộ** ở nhiều API (không xóa khi hủy/hoàn phí/sửa hồ sơ), tiếp tục ép `{ assigned: true }` (`L362`) cho HV không còn học với GV đó.
- **Nhóm & API phụ trợ (`GET /api/messages/dewskill-class-group-options`, `routes/messageRoutes.js:137-245`):**
  - Mọi tài khoản không phải `student` (kể cả 1 giảng viên chi nhánh hoặc 1 staff chi nhánh) gọi endpoint này đều nhận về **toàn bộ danh sách học viên GiaSuTinHoc24h kèm SĐT & Email** và **toàn bộ giảng viên toàn hệ thống**.
- **Frontend Web & Mobile:**
  - Web `Inbox.jsx:1357-1406` (`groupCandidatePool`) tự ý gộp mảng `students`, `teachers`, `staffs` của `DataContext` + toàn bộ `dewGroupOptions.students/teachers` vào danh sách chọn thành viên Tạo nhóm / Thêm thành viên — bất chấp học viên đó có thuộc quyền hay chi nhánh của người tạo nhóm không!
  - Web `Inbox.jsx:1158-1165` (`isAliveMessagingPeer`) dùng mảng local `DataContext` để **giữ sống hội thoại 1-1 cũ** trên danh sách bên trái ngay cả khi Backend `/contacts` đã gỡ người đó khỏi danh bạ.
  - Mobile `MessageScreens.tsx:508-548, 1454-1496` cũng tự trộn toàn bộ `dewGroupOptions.students` (kèm SĐT ở `L1168`) vào modal Tạo nhóm / Thêm thành viên của Giảng viên kể cả ở chế độ `"Nhóm thường"`. Ngược lại, `messageApi.ts:377-406` lại âm thầm bỏ qua mọi hội thoại lịch sử nếu người kia không nằm trong `/contacts`.

### 1.2 Phân biệt Danh bạ – Hội thoại – Lịch sử hiện tại
| Khái niệm | Hiện trạng code | Lỗ hổng |
|---|---|---|
| **Danh bạ (`GET /contacts`)** | Trả người được phép liên hệ, nhưng trộn cả nhóm/thông tin thừa ở frontend (`groupCandidatePool`) và bị dính `cancelled`/`refunded`/`branchId=null` | Chưa tách nền tảng cho `SUPPORT`; chưa loại hết enrollment đã hủy/hoàn phí |
| **Hội thoại (`GET /conversations/:userId`)** | Quét thẳng collection `Message` theo `senderId`/`receiverId` (`routes/messageRoutes.js:264-360`), chỉ chạy `filterAliveConversationPeers` kiểm tra user còn tồn tại trong DB (`L45-99`) | **Không kiểm tra quan hệ phân công hiện tại hay `status: suspended`**; GV bị thu hồi phân công vẫn thấy hội thoại trong inbox |
| **Lịch sử (`GET /:conversationId`, `/sync/:id`, `/search/:id`)** | Kiểm tra `canAccessDirectConversation` — chỉ đối chiếu `conversationId` có chứa `<role>_<userId>` hay không | **Hoàn toàn không kiểm tra lại DB!** Ai bị thu hồi phân công hoặc từng nhắn 1 tin đều xem/search/pin/react lịch sử vĩnh viễn |

---

## 2. AUDIT ĐẦY ĐỦ 12 ĐIỂM MUTATION PHÂN CÔNG, CHUYỂN CHI NHÁNH, KHÓA & XÓA TÀI KHOẢN

| # | API / Thao tác | File & Dòng | Cập nhật `Student.teacherId` & `enrollments[].teacherId` | Cập nhật `Teacher.assignedStudents` | Phát `CONTACT_LIST_UPDATED` | Thu hồi Socket / Phiên / Auto-Reply |
|---|---|---|---|---|---|---|
| 1 | `PUT /api/students/:id/assign-teacher` | `routes/studentRoutes.js:3507-3980` | **CÓ** (`L3640-3684`), ghi `TeacherAssignmentSegment`, đổi `Schedule` tương lai | **CÓ** (`L3695-3717`: `$addToSet` mới, `$pull` cũ nếu không dạy khóa nào khác của HV) | **CÓ** (`L3904-3913, 3932` tới GV mới, GV cũ, HV) | **KHÔNG** — GV cũ vẫn giữ lịch sử, call, typing, group, AI auto-reply đang chờ |
| 2 | `POST /api/students` (tạo mới có `teacherId`) | `routes/studentRoutes.js:863-1161` (`L984-1004`) | **CÓ** | **KHÔNG** (không `$addToSet` vào `assignedStudents`) | **CÓ** (`notifyTeacherAssignedOnEnroll`) | N/A |
| 3 | `POST /api/students/import` (import hàng loạt) | `routes/studentRoutes.js:644-838` (`L754-788`) | **MỘT PHẦN** (chỉ set `student.teacherId` gốc, không tạo `enrollments[]`) | **KHÔNG** | **KHÔNG** | N/A |
| 4 | `POST /api/students/:id/enrollments` (thêm khóa có `teacherId`) | `routes/studentRoutes.js:2807-3014` (`L2883-2929`) | **CÓ** (`syncStudentFromPrimaryEnrollment`) | **CÓ** (`$addToSet`) | **CÓ** (`notifyTeacherAssignedOnEnroll`) | N/A |
| 5 | `PUT /api/students/:id` (sửa tổng quát `teacherId` hoặc `branchId`) | `routes/studentRoutes.js:1165-1760` (`L1449-1556`) | **MỘT PHẦN** (sửa `teacherId` & primary enrollment, **bỏ qua check cùng chi nhánh**, không tạo `TeacherAssignmentSegment`, không đổi lịch tương lai) | **KHÔNG** (cả GV cũ lẫn mới đều bị lệch!) | **KHÔNG** | **KHÔNG** — đổi `branchId` vẫn giữ socket ở `branch_<cũ>` & `presence_<cũ>`! |
| 6 | `DELETE /api/students/:id/enrollments/:enrollmentId` (hủy ghi danh) | `routes/studentRoutes.js:3301-3503` (`L3388-3411`) | **LỆCH** — đổi `enr.status = 'cancelled'`, giữ nguyên `enr.teacherId`, chỉ xóa `student.teacherId` gốc nếu không còn active | **KHÔNG** (không `$pull` khỏi `Teacher.assignedStudents`!) | **KHÔNG** | **KHÔNG** — GV cũ vẫn thấy HV trong `/contacts` qua `assignedStudents` & `enrollments.teacherId`! |
| 7 | `PUT /api/students/:id/refund` (`refundStudentTuition`) | `routes/studentRoutes.js:2482-2544`; `services/studentFinanceService.js:95-106` | **LỆCH NGHIÊM TRỌNG** — hoàn 100% đặt `enr.status = 'refunded'` nhưng **KHÔNG xóa `student.teacherId` và `enr.teacherId`** | **KHÔNG** | **KHÔNG** | **KHÔNG** — `studentMatchesTeacher` (`enrollmentService.js:536`) trả **`true`**, cho phép **vẫn nhắn tin 1-1**! |
| 8 | `PUT /api/teachers/:id` (sửa `assignedStudents`, `branchId`, `status`) | `routes/teacherRoutes.js:819-1010` (`L859, 912, 955-1005`) | **KHÔNG** — ghi đè `assignedStudents` không đồng bộ `Student`; đổi `branchId` không rà lại HV | Chỉ ghi đè trực tiếp 1 chiều | **KHÔNG** | Khi khóa: bump `tokenVersion` + revoke Mobile + `auth:forceLogout`, nhưng **không `disconnectSockets` trên Web** |
| 9 | `PUT /api/teachers/:id/suspend` & `/reject` | `routes/teacherRoutes.js:1374-1417, 1583-1634` | Giữ nguyên phân công | Giữ nguyên | **KHÔNG** | `/suspend`: chỉ bump `tokenVersion` (**không revoke Mobile, không `auth:forceLogout`, không ngắt Socket**); `/reject`: **không làm gì cả!** |
| 10 | `DELETE /api/teachers/:id` & `DELETE /api/staff/:id` | `teacherRoutes.js:1638-1670`; `staffRoutes.js:307-347`; `userCascadeCleanup.js:63-113` | `purgeTeacherSideEffects` xóa `teacherId`/`Message`/`Schedule`, nhưng **không xóa khỏi `Group.participants`**! | Xóa GV | `staffRoutes` emit `io.emit` toàn cục; **`teacherRoutes` không emit** | `teacherRoutes` revoke Mobile; **`staffRoutes` không revoke Mobile & không ngắt Socket**! |
| 11 | `DELETE /api/students/:id` vs `DELETE /api/dewskill-students/:id` | `studentRoutes.js:4021-4055` vs `giaSuTinHoc24hStudentRoutes.js:506-527` | `studentRoutes` chạy `purgeStudentSideEffects` (**sót `Group.participants`**); **`giaSuTinHoc24hStudentRoutes` không dọn gì cả!** | `giaSuTinHoc24hStudentRoutes` không `$pull` `assignedStudents` | **KHÔNG** | `giaSuTinHoc24hStudentRoutes` không revoke phiên / không ngắt Socket! |
| 12 | `POST /students/:id/lock-account`, `PATCH /dewskill-students/:id`, `PUT /staff/:id` | `studentRoutes.js:4141-4182`; `giaSuTinHoc24hStudentRoutes.js:335-343`; `staffRoutes.js:165-304` | N/A | N/A | Chỉ `staffRoutes` emit `io.emit` toàn cục | `studentRoutes:4161` phát `io.emit('auth:forceLogout')` lộ toàn cầu nhưng không `disconnectSockets(true)` và không revoke Mobile; **`PUT /staff/:id` không bump `tokenVersion` và không ngắt phiên (staff bị suspended vẫn dùng HTTP + Socket bình thường!)** |

---

## 3. PHÂN TÍCH 5 KỊCH BẢN VÒNG ĐỜI PHÂN CÔNG (MỤC 5.1–5.5)

1. **Khi chưa phân công (5.1):**
   - *Đạt:* `GET /contacts` & `canSendMessage` đã chặn 1-1 cho cả HV GiaSuTinHoc24h lẫn HV Center.
   - *Chưa đạt:* Lọt ở `GET /dewskill-class-group-options`, modal tạo/thêm nhóm (`POST /groups`), `call:invite`, `typing:start`, và `canViewConversation`.
2. **Khi được phân công (5.2):**
   - *Đạt:* Khi dùng `PUT /assign-teacher` hoặc `POST /enrollments`, cả hai xuất hiện trong danh bạ của nhau, gửi nhận realtime 2 chiều và phát `CONTACT_LIST_UPDATED` tới đúng 2 người.
   - *Chưa đạt:* Nếu Admin gắn `teacherId` qua `POST /students`, `POST /students/import`, hoặc `PUT /students/:id` thì `Teacher.assignedStudents` và sự kiện cập nhật danh bạ bị thiếu.
3. **Khi phân công nhiều giáo viên (5.3):**
   - *Đạt:* Mỗi cặp HV–GV có `conversationId` riêng (`student_<sid>__teacher_<tid>`), không trộn lịch sử giữa GV A và GV B.
   - *Chưa đạt:* Các hàm đồng bộ chỉ xóa `student.teacherId` gốc ở primary enrollment, nhưng nhiều chỗ lại không xét `enrollments[].status === 'active'`.
4. **Khi thay đổi giáo viên (GV A → GV C) (5.4):**
   - *Đạt:* GV C nhắn được ngay; lịch sử cũ không bị xóa và **không** bị chuyển sang GV C.
   - *Chưa đạt:* GV A bị chặn gửi tin 1-1 mới, **nhưng** vẫn đọc/search/pin/react lịch sử cũ vĩnh viễn, vẫn gọi `call:invite` & `typing` tới HV, vẫn có thể chung `Group`, và `AiAutoReplyTask` đang chờ chạy của thread cũ không bị hủy.
5. **Khi hủy phân công / hoàn học phí / khóa tài khoản (5.5):**
   - *Đang mở màn hình chat:* Web UI giữ nguyên cuộc trò chuyện qua `isAliveMessagingPeer`; khi gửi bị từ chối nhưng `Inbox.jsx:4543` lại báo sai thành `"Chưa gửi được (Kết nối yếu)"` thay vì báo hết quyền.
   - *Đang online / nhiều trình duyệt / nhiều thiết bị / token cũ:* `PUT /staff/:id`, `PUT /teachers/:id/suspend`, `PUT /students/:id/refund`, `DELETE /enrollments` không cắt kết nối Socket server-side (`disconnectSockets(true)`) và không đuổi khỏi room nhóm (`socketsLeave`); `middleware/auth.js:264` không chặn `STAFF` bị suspended dù token mới hay cũ.

---

## 4. CHÍNH SÁCH XỬ LÝ LỊCH SỬ SAU KHI ĐỔI / HỦY GIÁO VIÊN (ĐỀ XUẤT CHỜ DUYỆT)

Theo Mục 4.3, Mục 5.4 và Nguyên tắc 8 (không làm mất dữ liệu lịch sử):
1. **Không xóa bản ghi `Message` trong MongoDB.**
2. **Tách bạch 2 quyền:**
   - **Quyền gửi tin mới & tương tác realtime (`canSendMessage`, `call:invite`, `typing`, `pin`, `reaction`, `markRead`):** **THU HỒI NGAY LẬP TỨC** khi hủy phân công / đổi GV / hoàn phí / hủy ghi danh.
   - **Quyền xem lịch sử cũ (`canViewHistoricalConversation`):** Đề xuất quản lý phê duyệt 1 trong 2 phương án chuẩn:
     - *Phương án khuyến nghị (An toàn nghiệp vụ):* Học viên có thể xem lại lịch sử (chế độ **Chỉ đọc — Readonly**, có banner `"Giảng viên không còn phụ trách lớp"`); **Giảng viên cũ** chỉ được giữ chế độ **Chỉ đọc trong thời gian bảo lưu ngắn (hoặc ẩn/khóa ngay sau khi chuyển GV)** để tránh GV cũ tiếp tục tra cứu thông tin cá nhân/học tập của học viên đã bàn giao, trong khi Admin kiểm toán vẫn truy xuất được theo quy trình kiểm soát.
3. **Đồng bộ tự động:** Mỗi thao tác phân công / hủy / hoàn phí / đổi chi nhánh bắt buộc đi qua **1 hàm chuẩn `syncTeacherAssignmentState`** cập nhật cả `Student`, `Teacher.assignedStudents`, `TeacherAssignmentSegment`, hủy `AiAutoReplyTask` cũ, cập nhật socket room (`CONTACT_LIST_UPDATED` gửi đúng đối tượng, không `io.emit` toàn cục).
