# KIẾN TRÚC PHÂN TÁCH NỀN TẢNG DEWSKILL & THẮNG TIN HỌC (HỆ THỐNG TIN NHẮN)

**Trạng thái:** Audit Giai đoạn 1–2 (Chỉ đọc & Đề xuất kiến trúc — **CHƯA chỉnh code, CHƯA migrate DB**)  
**Nguyên tắc cốt lõi:** GiaSuTinHoc24h và Thắng Tin Học là **hai hệ thống nghiệp vụ độc lập** có thể dùng chung hạ tầng kỹ thuật nhưng **không được dùng chung danh bạ, quyền truy cập và luồng dữ liệu nghiệp vụ**.

---

## 1. HIỆN TRẠNG HẠ TẦNG DÙNG CHUNG & RANH GIỚI NỀN TẢNG

### 1.1 Tổng hợp các Schema / Collection đang tham gia hệ thống tin nhắn

| Collection / Model | File | Các trường định danh phạm vi hiện có | Trường / Index đang **THIẾU** hoặc **LỖI** | Đánh giá ranh giới GiaSuTinHoc24h vs Thắng Tin Học |
|---|---|---|---|---|
| `Student` | `models/Student.js` | `accountType` (`'center' \| 'dewskill'`, mặc định `'center'`, có index `L305`), `freePortal` (`Boolean`, `L307`), `freeUnlocked` (`Boolean`, `L309`), `branchId` (`ObjectId -> Branch`, `L150-154`), `branchCode` (`String`, `L155`), `teacherId` (`ObjectId -> Teacher`, `L170`), `enrollments[].teacherId` (`L60`) & `status` (`L82-86`) | **Thiếu:** `tenantId`; thiếu index `freePortal`, `{accountType:1, branchId:1}`, `{accountType:1, freePortal:1}`, `{'enrollments.teacherId':1, 'enrollments.status':1}` | **Nơi duy nhất** có phân biệt GiaSuTinHoc24h và Center, nhưng **không gắn vào JWT** (`authRoutes.js:615, 1037`) và `middleware/auth.js:177` không `select('accountType')`. |
| `Teacher` | `models/Teacher.js` | `role` (`'teacher' \| 'admin' \| 'staff'`, `L101-105`), `adminRole` (`'SUPER_ADMIN' \| 'HIGH_ADMIN' \| 'STAFF' \| 'SUPPORT'`, `L107-111`), `permissions` (`[String]`, `L112-122`), `branchId` (`ObjectId -> Branch`, `L184-188`), `branchCode` (`L189`), `assignedStudents` (`[ObjectId]`, `L139-144`) | **Thiếu hoàn toàn:** `accountType` / `platform` / `tenantId` (lưu ý `messagingPairing.js:176` cố select `tenantId` dù schema không có!). Thiếu index `adminRole`, `{adminRole:1, branchId:1}`, `assignedStudents`, và unique partial index cho singleton `SUPPORT` | **100% trộn chung.** Chứa cả Giảng viên, Staff chi nhánh, Support, High Admin, Super Admin trên cùng một bảng phẳng không có phân tách GiaSuTinHoc24h vs Thắng Tin Học. |
| `Branch` | `models/Branch.js` | `name` (`unique`), `code` (`unique`), `isActive`, `tenantId` (`ObjectId -> Tenant`, `L26-31`) | **Thiếu:** `platform` / `accountType`. **LỖI DỮ LIỆU THỰC TẾ:** trong DB hiện tại, `CS1` lưu `tenantId` dạng `String`, còn `CNONLINE` lưu dạng `ObjectId` | Phục vụ Trung tâm Thắng Tin Học; học viên GiaSuTinHoc24h luôn có `branchId: null`. |
| `Tenant` | `models/Tenant.js` | `name`, `code` (`unique`), `status`, `isDefault`, `maxBranches` | **Thiếu:** `platform` / `accountType`. Hiện DB chỉ có 1 tenant `MAIN` (`ensureDefaultTenant` tại `services/tenantService.js:13-36`) | Tất cả chi nhánh Thắng Tin Học dùng chung 1 `tenantId`; **GiaSuTinHoc24h chưa có `Tenant` riêng**. |
| `Message` | `models/Message.js` | `conversationId` (`String`), `senderId/Role/BranchCode`, `receiverId/Role/BranchCode`, `groupId`, `isGroup`, `isRead`, `isRecalled`, `isPinned`, `recipientRejected`, `hiddenFor`, `senderType`, `aiMetadata` | **Thiếu:** `tenantId`, `platform` / `accountType`, `branchId` (`ObjectId`), `readBy` theo từng user trong group. **Thiếu index:** `groupId`, `'aiMetadata.recipientId'`, `{conversationId:1, isPinned:1}` | Dùng chung collection cho mọi tin nhắn; chỉ dựa vào `conversationId` & `senderId`/`receiverId`. `senderBranchCode` thường rỗng `''`. |
| `Group` | `models/Group.js` | `groupType` (`'general' \| 'dewskill_class'`, indexed `L18-23`), `dewskillClassId` (`ObjectId -> GiaSuTinHoc24hClass`, `L25-30`), `participants[].userId/role`, `createdBy.userId` | **Thiếu:** `tenantId`, `branchId`, `platform`. **Thiếu index:** `'createdBy.userId'`, `{updatedAt:-1}` | Nhóm `general` không có bất kỳ ràng buộc nền tảng/chi nhánh nào; nhóm `dewskill_class` lại kéo trực tiếp GV/Staff trung tâm vào cùng HV GiaSuTinHoc24h. |
| `AiSupportSession` | `models/AiSupportSession.js` | `conversationId` (`unique`), `userId`, `userRole`, `branchId` (`String` — lệch kiểu `ObjectId`, `L8`), `status`, `escalated`, `claimedBy` | **Thiếu:** `tenantId`, `platform` / `accountType`. **Thiếu index:** `{status:1, updatedAt:-1}` | **Trộn chung 1 hàng đợi (handoff queue)** cho cả học viên GiaSuTinHoc24h lẫn học viên/giáo viên Thắng Tin Học. |
| `DewskillClass` & `StudentDewskillClassAccess` | `models/GiaSuTinHoc24hClass.js`, `models/StudentGiaSuTinHoc24hClassAccess.js` | `tier`, `grade`, `visibilityMode`; `studentId`, `classId`, `accessLevel` (`preview \| full`), `expiresAt` | **Thiếu:** không có `teacherId` phụ trách lớp trên `DewskillClass` | Lớp DewSkill hoàn toàn không gán GV; GV chỉ xuất hiện khi Admin/GV tự tạo `Group` và thêm vào `Group.participants`. |
| `Notification` | `models/Notification.js` | `receivers` (`[String]`: `GLOBAL`, `ALL_ADMIN`, `ALL_TEACHER`, `ALL_SUPPORT`, userId), `type`, `path`, `readBy` | **Thiếu:** `tenantId`, `branchId`, `platform` | `GLOBAL`, `ALL_STUDENT`, `ALL_ADMIN`, `ALL_SUPPORT` dùng chung toàn hệ thống. |
| `ConversationVisibility`, `UserBlock`, `ChatReport`, `Employee`, `TeacherAssignmentSegment` | `models/*.js` | `ConversationVisibility` (`conversationId`, `hiddenByUsers`, `pinnedByUsers`); `UserBlock` (`blockerId`, `blockedId`); `ChatReport` (`messageId`, `conversationId`); `Employee` (`branchId: String`, `linkedTeacherId`); `TeacherAssignmentSegment` | `UserBlock`, `ChatReport`, `ConversationVisibility` thiếu `tenantId`/`platform`; `TeacherAssignmentSegment` không được engine tin nhắn đọc tới | `TeacherAssignmentSegment` có sẵn dữ liệu khoảng thời gian GV phụ trách HV (`startedAt`, `endedAt`), chưa được tận dụng. |

### 1.2 Sơ đồ Thực thể Quan hệ (ER Diagram) Hiện trạng Database

```mermaid
erDiagram
    TENANT ||--o{ BRANCH : "tenantId (leach String/ObjectId)"
    BRANCH ||--o{ STUDENT : "branchId (Center HV)"
    BRANCH ||--o{ TEACHER : "branchId (GV / STAFF)"
    STUDENT }o--o| TEACHER : "teacherId & enrollments.teacherId"
    STUDENT ||--o{ STUDENT_GIASUTINHOC24H_ACCESS : "studentId"
    GIASUTINHOC24H_CLASS ||--o{ STUDENT_GIASUTINHOC24H_ACCESS : "classId"
    GIASUTINHOC24H_CLASS ||--o{ GROUP : "dewskillClassId (khong co teacherId)"
    GROUP ||--o{ MESSAGE : "groupId / group_id"
    STUDENT ||--o{ AI_SUPPORT_SESSION : "userId (tron chung 1 queue)"
    TEACHER ||--o{ AI_SUPPORT_SESSION : "claimedBy / userId"
    STUDENT ||--o{ TEACHER_ASSIGNMENT_SEGMENT : "lich su phan cong"
    TEACHER ||--o{ TEACHER_ASSIGNMENT_SEGMENT : "khong duoc Messaging doc"
```

---

## 2. SƠ ĐỒ HIỆN TRẠNG CÁC ĐIỂM RÒ RỈ XUYÊN NỀN TẢNG & CHI NHÁNH

```mermaid
flowchart TD
    DEW_S["Hoc vien GiaSuTinHoc24h (accountType=dewskill, branchId=null)"]
    CEN_S["Hoc vien Thang Tin Hoc (accountType=center, branchId=CNONLINE)"]
    TCH["Giang vien (models/Teacher - khong co platform)"]
    STF["Admin Staff (branchId=CNONLINE hoac null)"]
    SUP["Support (SUPPORT, branchId=null)"]
    HIGH["High Admin (role=admin, branchId=null)"]

    DEW_S -->|"1-1 bi chan GV/STAFF (tot)"| LOCK1["Da khoa o contactsService & pairing"]
    DEW_S -->|"Qua /api/ai-support & SUPPORT chung"| SUP
    CEN_S -->|"Qua /api/ai-support & SUPPORT chung"| SUP
    SUP -->|"Thay 100% HV GiaSuTinHoc24h + Center + all Tenants"| DEW_S
    SUP -->|"Claim ca AI chua escalate"| DEW_S

    TCH -->|"GET /dewskill-class-group-options (lo SDT/Email)"| DEW_S
    TCH -->|"POST /groups (khong check policy/branch)"| DEW_S
    STF -->|"GET /sync/:userId & /groups/user/:id"| HIGH
    STF -->|"branchId=null -> thay all GV & HV Center"| CEN_S
    STF -->|"POST /api/messages (ALL_USERS) & /notifications"| DEW_S

    DEW_S -->|"Socket room: presence_none, ALL_STUDENT, users:lastSeen"| CEN_S
    CEN_S -->|"Socket room: branch_id (nhan su kien tai chinh/lich)"| TCH
    DEW_S -->|"call:invite (chi check cu phap chuoi conversationId)"| TCH
```

### Phân tích các điểm "chạm chéo" hiện tại:

1. **Tài khoản Nhân sự/Quản trị chưa định danh nền tảng**: Không thể phân biệt từ DB hoặc JWT đâu là "GiaSuTinHoc24h Admin Staff / Teacher" vs "Thắng Tin Học Center Staff / Teacher" (`models/Teacher.js`, `routes/authRoutes.js:615,1037`).
2. **`SUPPORT` là vai trò xuyên hệ thống không biên giới**: `services/messagingPolicy.js:154-159, 232-273` (`isOrgWideMessagingProduct` + `alignMessagingTenants`) vô hiệu hóa cách ly tenant; `services/messagingContactsService.js:307-317` query `Student.find({})`; `services/aiSupportService.js:3101-3123` hiển thị chung hàng đợi AI Support của GiaSuTinHoc24h và Thắng Tin Học.
3. **Nhóm chat (`Group`) bỏ qua toàn bộ chính sách liên hệ**: `routes/messageRoutes.js:1454-1536, 1628-1709` và UI (`Inbox.jsx:1357-1406`, `MessageScreens.tsx:508-548`) cho phép kéo học viên GiaSuTinHoc24h, học viên chưa phân công, học viên chi nhánh khác và giảng viên bất kỳ vào chung nhóm chat.
4. **Hạ tầng Broadcast, Notification & Presence dùng chung phòng (`room`)**:
   - `ALL_STUDENT` và `presence_none` trộn học viên GiaSuTinHoc24h với học viên Thắng Tin Học (`server.js:374-391, 470-486, 573`).
   - `branch_<branchId>` nhận cả `Student` và `Teacher` (`server.js:568`), làm rò rỉ sự kiện `aiPackage:paid`, `data:refresh` và lịch/điểm danh sang toàn bộ học viên chi nhánh (`utils/realtimeEmit.js:27-95`).
   - `users:lastSeen` bắn bảng tối đa 5.000 `userId` toàn cầu tới mọi phòng vai trò (`server.js:411-423`).
5. **Tài nguyên tĩnh & Trình duyệt dùng chung**:
   - `/uploads/messages/*` không kiểm tra người tải có thuộc hội thoại hay thuộc nền tảng nào (`middleware/uploadsAuth.js:31-71`).
   - Web App lưu toàn bộ tin nhắn/nhóm vào khóa dùng chung `thvp_messages`, `thvp_groups`, `cms_floating_messenger_v2` và không xóa khi chuyển đổi giữa tài khoản GiaSuTinHoc24h và Thắng Tin Học (`client/src/App.jsx:806-828`).

---

## 3. KIẾN TRÚC MỤC TIÊU ĐỀ XUẤT (10 THÀNH PHẦN LOGIC — MỤC 14)

Dựa trên code sẵn có để **tái sử dụng tối đa, không viết lại từ đầu**, hệ thống tin nhắn chuẩn hóa được tổ chức thành 10 thành phần logic chạy thống nhất cho mọi kênh (HTTP REST, Socket.IO, Static Files, Audio Call, Notification, AI Support):

```mermaid
flowchart LR
    REQ["HTTP / Socket / File / Call Request"] --> C1["1. Platform Context (dewskill vs center vs global)"]
    C1 --> C2["2. Tenant & Branch Context (tenantId, branchId tu DB)"]
    C2 --> C3["3. User Identity (middleware/auth + socketAuth + messagingIdentity)"]
    C3 --> C4["4. Permission Engine (MessagingPolicy + PERMISSIONS.MANAGE_MESSAGES)"]
    C4 --> C5["5. Assignment & Relationship Engine (enrollmentService + Group + SupportScope)"]
    C5 --> C6["6. Contact Resolver (messagingContactsService - chi doc DB theo C1..C5)"]
    C4 --> C7["7. Conversation Service (Direct, Group, AI Support, Historical Policy)"]
    C7 --> C8["8. Message Service (directMessageService + clientMessageId + FileACL)"]
    C8 --> C9["9. Realtime Gateway (server.js Socket rooms + socketsLeave + isolated presence)"]
    C8 --> C10["10. Notification Service (NotificationService + notificationCenter scoped)"]
```

### Ánh xạ 10 thành phần vào codebase hiện tại:

| Thành phần mục tiêu | Module hiện có để kế thừa / mở rộng | Thay đổi kiến trúc cần thực hiện (ở Giai đoạn 3 sau khi duyệt) |
|---|---|---|
| **1. Platform Context** | `models/Student.js` (`accountType`), `models/Group.js` (`groupType`) | Chuẩn hóa hàm `resolvePlatformScope(actor)` (trả `'dewskill' \| 'center' \| 'global'`). Đề xuất bổ sung trường tùy chọn `platformScope` / `allowedPlatforms` trên `Teacher`, `AiSupportSession`, `Branch`/`Tenant` (mặc định tương thích ngược cho bản ghi cũ). |
| **2. Tenant / Organization Context** | `models/Tenant.js`, `models/Branch.js`, `services/messagingPolicy.js` (`resolveAuthoritativeTenantId`) | Chuẩn hóa kiểu `Branch.tenantId` về một kiểu nhất quán; tạo 1 `Tenant` logic/DB cho GiaSuTinHoc24h để không phải dùng chuỗi `'legacy:org'` / `'legacy:branch-soft'` vô hiệu hóa cách ly tenant. |
| **3. User Identity** | `middleware/auth.js`, `middleware/socketAuth.js`, `services/messagingIdentity.js`, `utils/messagingRoles.js` | Luôn ưu tiên dữ liệu tươi từ DB (kể cả khi `branchId`/`adminRole` bị xóa về `null`), thống nhất xử lý legacy `role: 'admin'` không có `adminRole`, kiểm tra `status` cho cả `staff`/`admin` và `freePortal` trên cả HTTP lẫn Socket; fail-closed khi `!dbUser`. |
| **4. Permission Engine** | `services/messagingPolicy.js`, `services/policyShadow/cutoverAuthority.js`, `constants/permissions.js` | Hợp nhất 1 cổng kiểm tra duy nhất (`MessagingPolicy`) cho: Discover, Start/Create Group, Add Member, Send, Call Invite, Typing, Pin/React, View History, Read File, Escalate/Claim AI, Broadcast. Tích hợp kiểm tra `PERMISSIONS.MANAGE_MESSAGES`. |
| **5. Assignment / Relationship Engine** | `services/enrollmentService.js` (`studentMatchesTeacher`), `models/TeacherAssignmentSegment.js`, `models/UserBlock.js` | Loại bỏ enrollment `cancelled`/`refunded` và `assignedStudents` mồ côi khỏi quan hệ còn hiệu lực; dọn `Student.teacherId` khi hoàn học phí; kiểm tra `UserBlock` đồng bộ trên tin nhắn, cuộc gọi và nhóm. |
| **6. Contact Resolver** | `services/messagingContactsService.js`, `routes/messageRoutes.js` (`/contacts`, `/dewskill-class-group-options`) | **Backend là nguồn chân lý duy nhất.** Xóa bỏ hoàn toàn việc trộn mảng `students`/`teachers`/`staffs` nội bộ trong `Inbox.jsx` và `MessageScreens.tsx`; lọc `/dewskill-class-group-options` theo đúng `platformScope` và quyền được phân công. |
| **7. Conversation Service** | `routes/messageRoutes.js`, `services/aiSupportService.js` | Tách rõ quyền **gửi tin mới** vs **xem lịch sử cũ**; khóa IDOR `/sync/:userId`, `/groups/user/:id`, `/conversations/:id`, `/search/:id`; phân tách queue `AiSupportSession` giữa GiaSuTinHoc24h và Thắng Tin Học; chỉ `claim` phiên đã `WAITING_FOR_SUPPORT`. |
| **8. Message Service** | `services/directMessageService.js`, `utils/messageFileRetention.js`, `middleware/uploadsAuth.js` | Canonicalize `fileUrl` + xác minh `FileAsset`; thêm kiểm tra membership hội thoại khi tải `/uploads/messages/*`; hỗ trợ `clientMessageId` chống trùng; bỏ client `messageType: 'system'` giả mạo; chuyển `isRead` nhóm sang theo dõi theo user (`readBy` / watermark). |
| **9. Realtime Gateway** | `server.js`, `middleware/socketAuth.js`, `utils/realtimeEmit.js`, `config/presenceStore.js` | Rút Student/Teacher khỏi `branch_<id>`; tách room presence/broadcast giữa GiaSuTinHoc24h & Thắng Tin Học; gọi `socketsLeave` khi xóa/rời nhóm và `disconnectSockets` khi khóa/xóa tài khoản; tự động rejoin nhóm & resync trên client khi reconnect. |
| **10. Notification Service** | `services/NotificationService.js`, `services/notificationCenter.js`, `routes/notificationRoutes.js` | Ràng buộc `receivers` và `path` trên `POST /api/notifications` theo scope + `PERMISSIONS.MANAGE_MESSAGES`; nối đúng room `ALL_SUPER_ADMIN` hoặc bỏ phát thừa; sửa `SUPPORT` không join `ALL_STAFF`. |

---

## 4. THIẾT KẾ PHÂN TÁCH DEWSKILL VS THẮNG TIN HỌC (ĐỀ XUẤT CHỜ DUYỆT)

1. **Kênh hỗ trợ chính thức tách biệt (Mục 8 Master Prompt):**
   - **Phía GiaSuTinHoc24h:** Kênh chính thức gồm `GiaSuTinHoc24h AI Assistant` (`ai_support`, đánh dấu `platformScope: 'dewskill'` trên `AiSupportSession`) và tài khoản **GiaSuTinHoc24h Support** (hoặc Support được gán `allowedPlatforms: ['dewskill']`), chỉ hiện trong danh bạ GiaSuTinHoc24h và chỉ nhận handoff từ phiên GiaSuTinHoc24h. Chỉ khi GiaSuTinHoc24h Student được Admin phân công **Giảng viên GiaSuTinHoc24h** (hoặc gói có kèm GV 1-1) thì giảng viên đó mới xuất hiện trong danh bạ.
   - **Phía Thắng Tin Học / Trung tâm:** Giữ kênh **Hỗ trợ Trung tâm** (gắn `platformScope: 'center'` + `branchId` nếu theo chi nhánh), **Giáo vụ (`STAFF`) đúng chi nhánh**, và **Giảng viên được phân công** (`enrollments` trạng thái `active` / chưa hủy, chưa hoàn phí).
2. **Chiến lược bổ sung Schema không phá dữ liệu (Additive & Rollback-safe):**
   - Chỉ **thêm** field tùy chọn (`platformScope`, `allowedPlatforms`, `clientMessageId`, `readByMap`), không xóa/đổi tên field đang chạy, không sửa chuỗi `conversationId` của 37 tin nhắn hiện tại.
   - Rollback chỉ cần hoàn tác PR code và giữ nguyên dữ liệu bổ sung (vốn không phá vỡ schema cũ).
