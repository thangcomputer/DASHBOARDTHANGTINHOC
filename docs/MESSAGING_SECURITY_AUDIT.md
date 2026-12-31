# BÁO CÁO AUDIT BẢO MẬT API, IDOR, FILE ĐÍNH KÈM, AI VISION & THÔNG BÁO

**Trạng thái:** Audit Giai đoạn 1–2 (Chỉ đọc — chưa sửa code)  
**Cơ chế Cutover hiện tại:** `services/policyShadow/cutoverAuthority.js:16-19, 146-151` mặc định đặt toàn bộ `messagesCutoverGate`, `notificationsCutoverGate`, `filesCutoverGate` ở chế độ **`LEGACY`** (`legacyMessagesGate` trong `middleware/messagesCutoverGate.js:143-145` là pass-through hoàn toàn). `PERMISSIONS.MANAGE_MESSAGES` (`constants/permissions.js:9`) chưa được kiểm tra trên bất kỳ endpoint nào của `routes/messageRoutes.js`.

---

## 1. DANH MỤC ĐẦY ĐỦ TOÀN BỘ API TIN NHẮN & PHỤ TRỢ

### 1.1 `routes/messageRoutes.js` (Prefix `/api/messages`, gắn `authMiddleware` ở dòng 10)

| Method & Endpoint | Dòng | Guard | ACL trong Handler | Lỗ hổng / Độ nghiêm trọng |
|---|---|---|---|---|
| `GET /contacts` | `124` | `messagesGuard('contacts')` | `listDiscoverableContacts` + `canDiscoverContacts` | **HIGH:** `SUPPORT` thấy 100% HV 2 nền tảng; `STAFF` `branchId=null` thấy toàn hệ thống; còn sót `cancelled`/`refunded` & stale `assignedStudents` |
| `GET /dewskill-class-group-options` | `137` | **Không có** | `req.user.role !== 'student'` (`L139`) | **HIGH (F-12):** Trả toàn bộ HV GiaSuTinHoc24h (kèm SĐT/Email) + toàn bộ GV hệ thống cho mọi GV/Staff |
| `GET /conversations/:userId` | `249` | `messagesGuard('conversations')` | `role === 'admin' \|\| id === userId` (`L254`) | **HIGH (F-13, F-15):** `HIGH_ADMIN` / legacy `admin` đọc hộp thư bất kỳ ai (cả `SUPER_ADMIN` & HV); không thu hồi hội thoại sau đổi/hủy GV |
| `POST /purge-orphans` | `368` | `messagesGuard('purge_orphans')` | `isAdminLevelAccount \|\| role === 'admin'` (`L370`) | **MEDIUM:** Xóa tin orphan toàn cầu không yêu cầu `SUPER_ADMIN` / không xóa file trên ổ đĩa |
| `GET /search/:userId` | `386` | `messagesGuard('search')` | `role === 'admin' \|\| id === userId`; nhóm cho `isAdminLevelAccount` | **HIGH (F-13, F-15):** IDOR `role === 'admin'`; `HIGH_ADMIN` search mọi nhóm; **bug `L448` `searchQuery.$and.shift()` xóa nhầm điều kiện!** |
| `GET /hidden`, `GET /pinned-conversations` | `471, 482` | `messagesGuard(...)` | Self `req.user.id` | An toàn |
| `PUT /pin-conversation/:conversationId` | `495` | `messagesGuard('pin_conversation')` | Group member hoặc `canAccessDirectConversation` | **LOW:** Không thu hồi sau đổi GV; không expand alias ID |
| `POST /report` | `539` | **Không có** | Bất kỳ user đăng nhập | **CRITICAL (F-03):** Đọc `Message.findById(messageId)` không check quyền, trả về 500 ký tự đầu của tin nhắn riêng tư bất kỳ trong response `201` |
| `GET /blocks`, `POST /block`, `DELETE /block/:blockedUserId` | `630-721` | **Không có** | Self `blockerId` | **MEDIUM:** Cho chặn cả `HIGH_ADMIN`/`SUPPORT`/`SUPER_ADMIN` ObjectId; `UserBlock` bị bỏ qua ở `call:invite`, `typing`, `pin`, `react`, nhóm |
| `GET /ai-auto-reply/global`, `PUT /global`, `GET /history`, `POST /:convId/admin-disable`, `GET/PUT /:convId` | `724-798` | **Không có** | `role !== 'student'` / `isAdminGovernanceUser` / `assertCanManageConversationAiAutoReply` | **MEDIUM (F-13):** `isAdminGovernanceUser` check `role === 'admin'`, lộ `replyPreview` toàn hệ thống cho `HIGH_ADMIN` & legacy staff |
| `GET /:conversationId` | `802` | `messagesGuard('get_conversation')` | Group member / `isAdminLevelAccount`; DM `canAccessDirectConversation` | **HIGH (F-13, F-15):** GV cũ đọc vĩnh viễn lịch sử HV; `HIGH_ADMIN` đọc mọi group chat HV |
| `GET /sync/:userId` | `875` | `messagesGuard('sync')` | `isSelf \|\| role === 'admin' \|\| role === 'staff' \|\| isAdminLevelAccount` | **CRITICAL (F-02):** Mọi `STAFF`, `SUPPORT`, `HIGH_ADMIN` dump tối đa 1.000 tin DM + toàn bộ tin nhóm của bất kỳ `:userId` nào (kể cả `admin`) |
| `POST /upload` | `971` | `messagesGuard('upload')` | Auth + MIME + ext + magic bytes | **HIGH:** Giới hạn 50MB/req không quota; file tải về ở `/uploads/messages/` không kiểm tra hội thoại |
| `POST /` | `1007` | `messagesGuard('send')` | Broadcast: `admin \| staff`; DM/Nhóm: `sendCanonicalMessage` | **CRITICAL/HIGH (F-01, F-11, F-16):** `fileUrl` không kiểm tra -> xóa file tùy ý; spoof `messageType:'system'` & `payload`; broadcast `ALL_USERS` xuyên nền tảng & chấp nhận client `conversationId`; `HIGH_ADMIN` chat được vào nhóm HV |
| `POST /hide/:conversationId` | `1096` | `messagesGuard('hide')` | Auth | **LOW:** Upsert `ConversationVisibility` cho `conversationId` bất kỳ |
| `PUT /read/:conversationId` | `1113` | `messagesGuard('read')` | Group member/`isAdminLevelAccount`; DM `canAccessDirectConversation` | **MEDIUM:** 1 user (hoặc `HIGH_ADMIN`) mark read làm mất unread của cả nhóm (`isRead` boolean chung) |
| `PUT /:conversationId/pin` | `1171` | `messagesGuard('reaction')` *(sai tên action!)* | Group member/`isAdminLevelAccount`; DM `canAccessDirectConversation` | **MEDIUM:** Guard `'reaction'` đọc sai param; GV cũ/user bị block vẫn pin được |
| `PATCH /:messageId/reaction` | `1237` | `messagesGuard('reaction')` | Group member/`isAdminLevelAccount`; DM participant | **MEDIUM:** Bỏ qua `UserBlock` & thu hồi phân công; ObjectId sai trả `500` |
| `PATCH /:messageId/recall` | `1324` | `messagesGuard('recall')` | `senderId === userId \|\| (isStaffOrAdmin && senderId === 'admin')` + 24h | **CRITICAL (F-01):** `expireMessageFile` → `resolveDiskPath` lỗi **Path Traversal xóa file bất kỳ**; **HIGH:** `STAFF`/`SUPPORT` recall được tin Root `admin` |
| `PATCH /:messageId/soft-delete` | `1397` | `messagesGuard('soft_delete')` | Participant / `isAdminLevelAccount` | **LOW:** `HIGH_ADMIN` tác động `hiddenFor` mọi tin nhóm; ObjectId sai trả `500` |
| `POST /groups` | `1454` | `messagesGuard('group_create')` | `role !== 'student'` (`L1456`) | **CRITICAL (F-04):** Tạo nhóm chứa **bất kỳ userId** nào không check policy, platform, branch, `UserBlock`, hay DB tồn tại |
| `GET /groups/user/:userId` | `1539` | `messagesGuard('group_list')` | `isSelf \|\| role === 'admin' \|\| role === 'staff' \|\| isAdminLevelAccount` | **CRITICAL (F-02):** Mọi `STAFF`/`SUPPORT`/`HIGH_ADMIN` đọc toàn bộ danh sách nhóm, thành viên & tin cuối của bất kỳ ai |
| `POST /groups/:groupId/leave` | `1592` | **Không có** | `participants.userId === req.user.id` | **HIGH (F-06):** Không `socketsLeave`; creator rời vẫn giữ quyền `createdBy` (`group:join`, thêm/xóa thành viên, xóa nhóm) |
| `POST /groups/:groupId/members` | `1628` | **Không có** | Creator, `isAdminLevelAccount`, GV trong nhóm, hoặc **mọi `STAFF`/`SUPPORT` trên mọi `dewskill_class`** | **CRITICAL (F-04):** Thêm user bất kỳ không check policy/platform; mọi `STAFF` chi nhánh sửa được mọi nhóm `dewskill_class` |
| `DELETE /groups/:groupId/members/:memberId` | `1712` | **Không có** | Như trên + `role !== 'student'` | **CRITICAL (F-06):** **Không gọi `socketsLeave`**, người bị kick vẫn nghe lén socket nhóm; GV/Staff kick được cả admin/GV khác trong nhóm lớp |
| `DELETE /groups/:groupId` | `1767` | `messagesGuard('group_delete')` | `role !== 'student'` + `isCreator \|\| isAdminLevelAccount` | **MEDIUM:** Phát `group:deleted` tới `ALL_ADMIN`, `ALL_STAFF`, `ALL_TEACHER` toàn cầu; xóa DB tin nhắn nhưng bỏ lại file trên ổ đĩa |
| `GET /unread/:userId` | `1829` | `messagesGuard('unread')` | Strict self (`req.user.id === userId`) | **LOW:** Đếm cả `recipientRejected: true`; chưa cộng unread của nhóm |
| `POST /broadcast` | `1861` | `messagesGuard('broadcast')` | `role === 'admin' \|\| role === 'staff'`; chặn `HIGH_ADMIN -> student` | **HIGH (F-11):** Thiếu `MANAGE_MESSAGES`; `SUPPORT`/branchless `STAFF` broadcast cả GiaSuTinHoc24h; lộ `lastPayload` (tên/ID người nhận) cho toàn `ALL_STAFF` |

### 1.2 Các Router Liên Quan Khác (`aiSupportRoutes.js`, `notificationRoutes.js`, `fileRoutes.js`, `callRoutes.js`, `uploadsAuth`)

- **`routes/aiSupportRoutes.js`**:
  - `POST /message` (`L197`): **HIGH (F-08)** — Truyền `fileUrl` chưa validate vào `loadInlineImage` (`services/aiSupportService.js:952-973`) dùng `resolveDiskPath`, cho phép học viên/GV cho Gemini Vision đọc file ảnh ở thư mục khác (`..`) hoặc ảnh chat riêng tư của người khác! *(Lưu ý: hàm HTTP fallback `fetchInlineImageFromUrl` ở L979-1075 đã chặn IP nội bộ, redirect & kiểm tra allowlist host — rủi ro nằm ở nhánh đọc disk cục bộ `loadInlineImage`.)*
  - `POST /escalate`, `/reset`, `/end` (`L310, 372, 399`): **HIGH (F-14)** — Không check `isAiSupportConversationId(conversationId)` → cho phép user escalate một hội thoại DM GV–HV thông thường vào hàng đợi `SUPPORT`.
  - `POST /claim` (`L486`, `aiSupportService.js:3152-3178`): **HIGH (F-14)** — `SUPPORT` có thể claim bất kỳ `student_<uid>__system_ai_support` nào kể cả khi đang `AI_ACTIVE` (chưa escalate) để đọc toàn bộ lịch sử AI riêng tư.
  - `GET /admin/rag-*`, `GET/PUT /admin/model-policy` (`L748-922`): **MEDIUM** — Check `role === 'admin'` không yêu cầu `MANAGE_MESSAGES`/`system_settings`.
- **`routes/notificationRoutes.js`**:
  - `POST /api/notifications` (`L126-151`): **HIGH (F-11)** — Legacy gate chỉ check `role === 'admin' \|\| role === 'staff'`, cho phép mọi `STAFF` chi nhánh phát thông báo + Mobile Push tới `'GLOBAL'`, `'ALL_STUDENT'`, `'ALL_TEACHER'` kèm `path` tùy ý.
  - `services/notificationCenter.js:60-67`: `STAFF` không có `branchId` rơi về `ALL_ADMIN`; lọc hộp thư hỗ trợ dựa vào regex tiếng Việt theo `title`.
- **`routes/fileRoutes.js` & `middleware/uploadsAuth.js` & `server.js:109-146`**:
  - **CRITICAL (F-05):** `uploadsAuthMiddleware` không kiểm tra ai thuộc hội thoại nào (`canReadCertificationSubmission` trả `true` cho mọi file không phải `certification_submission`), không check `tokenVersion` / `status` / `accountLocked` / `freePortal`, nhận JWT qua query `?access_token=`; `services/fileService.js:100-128` (`POST /api/files/upload?category=messages`) chỉ kiểm tra đuôi file, bỏ qua hoàn toàn MIME & magic bytes.
- **`routes/callRoutes.js` & `routes/communicationPreferencesRoutes.js`**:
  - `GET /api/calls/history` & `GET/PUT /api/communication-preferences`: Khóa chặt theo `req.user.id` và `student | teacher` → **An toàn**.

---

## 2. PHÂN TÍCH CHUYÊN SÂU 16 LỖ HỔNG BẢO MẬT (`F-01` – `F-16`)

| Mã | Mức độ | Tóm tắt kỹ thuật & Bằng chứng xác minh | Phương án vá & Khả năng tương thích ngược |
|---|---|---|---|
| **F-01** | **CRITICAL** | **Xóa file tùy ý qua Path Traversal:** `resolveDiskPath('/uploads/messages/../../.env')` đã kiểm chứng thực tế trả thẳng về `...\DASHBOARDTHANGTINHOC-fresh\.env`, sau đó `expireMessageFile` gọi `fs.unlinkSync`. | Bắt buộc khớp chỉ 1 tên file (`/^\/uploads\/messages\/[a-zA-Z0-9._-]+$/`), `path.resolve` nằm trong `MESSAGES_ROOT`, và xác minh `FileAsset` thuộc `senderId`. Không ảnh hưởng file hợp lệ. |
| **F-02** | **CRITICAL** | **IDOR Dump toàn bộ tin nhắn & nhóm (`GET /sync/:userId`, `GET /groups/user/:userId`):** Bất kỳ `STAFF`/`SUPPORT`/`HIGH_ADMIN` nào đều đọc được hộp thư `admin` và toàn bộ người dùng khác. | Khóa `req.user.id === userId` (nếu admin kiểm toán đọc phải qua endpoint kiểm soát riêng có audit log & cùng tenant/platform). |
| **F-03** | **CRITICAL** | **IDOR `POST /api/messages/report`:** Không check membership trên `messageId`, trả về 500 ký tự `messageExcerpt` trong response `201`. | Bắt buộc kiểm tra người báo cáo đang có quyền xem `msg.conversationId` trước khi tạo report; chỉ trả metadata `reportId`/`status`. |
| **F-04** | **CRITICAL** | **Tạo nhóm & Thêm thành viên tự do (`POST /groups`, `POST /groups/:id/members`):** Thêm bất kỳ user nào xuyên GiaSuTinHoc24h/Chi nhánh/bị Block không kiểm tra DB; tin vai trò từ client. | Resolve toàn bộ `participants` từ DB; áp policy không cho phép trộn HV GiaSuTinHoc24h ↔ Trung tâm hoặc GV/Staff tự kéo người ngoài phạm vi vào nhóm. |
| **F-05** | **CRITICAL** | **Truy cập file `/uploads/messages/*` không kiểm tra hội thoại + Upload bỏ qua Magic Bytes:** Bất kỳ user đăng nhập nào (kể cả đã bị khóa) đều tải được ảnh/file chat riêng; `POST /api/files/upload?category=messages` bỏ qua magic byte. | Gắn kiểm tra membership hội thoại + trạng thái account ở `/uploads/messages/*`; thay `?access_token=` bằng token tải file ngắn hạn 60s; bật magic bytes cho `fileService` hoặc chặn upload category `messages` qua `/api/files/upload`. |
| **F-06** | **CRITICAL** | **Không đuổi khỏi Socket room khi kích/rời nhóm:** `DELETE /groups/:id/members/:mId` & `POST /leave` không gọi `io.in(uid).socketsLeave('group_' + gid)`. | Gọi `socketsLeave` ngay sau khi cập nhật DB; chặn creator đã rời nhóm gọi `group:join`. |
| **F-07** | **CRITICAL** | **Rò rỉ Broadcast & Presence:** Student/Teacher ở room `branch_<id>` nhận sự kiện thanh toán/chi nhánh; `users:lastSeen` (5.000 id) & `users:online` (`presence_none`, `presence_<bid>`) phát xuyên nền tảng; `io.emit` toàn cầu. | Tách `branch_<id>` chỉ cho nhân sự quản lý chi nhánh; lọc `users:online` & `users:lastSeen` chỉ trả các peer nằm trong danh bạ hợp lệ; thay `io.emit` bằng phát đích danh `userId` liên quan. |
| **F-08** | **HIGH** | **AI Vision đọc lén ảnh cục bộ (`loadInlineImage`):** Kết hợp với `F-01`, user gửi `fileUrl` của người khác hoặc `../` để Gemini OCR nội dung ảnh riêng tư. | Chỉ đọc ảnh trong `MESSAGES_ROOT` mà user có quyền xem trong hội thoại / do user đó upload. |
| **F-09** | **HIGH** | **Auth Bypass `STAFF`/`admin` bị khóa & Web Socket Auth:** `auth.js:264` bỏ qua `status` của `staff`/`admin`; `socketAuth.js:28-31` fail-open khi `!dbUser`; Web socket bỏ qua `status`/`accountLocked`/`freePortal` và không bị cắt khi khóa/xóa/đổi mật khẩu. | Kiểm tra `status` & `accountLocked` & `freePortal` thống nhất cho mọi role trên cả HTTP và Socket; fail-closed khi `!dbUser`; gọi `disconnectSockets(true)` ngay khi khóa/xóa. |
| **F-10** | **HIGH** | **WebRTC Call & Typing không check phân công/Block:** `call:invite` cho phép HV GiaSuTinHoc24h gọi GV bất kỳ; `typing:start` giả tên người gửi & bắn sang người chưa phân công. | Bắt buộc gọi `assertMessagingPairAllowed` + `UserBlock` trong `call:invite`, `typing:start`, `message:read`; lấy tên hiển thị từ DB. |
| **F-11** | **HIGH** | **Broadcast & Notification không khóa phạm vi:** `POST /api/messages`, Socket `message:send`, `POST /broadcast`, `POST /notifications` cho phép `STAFF` / `SUPPORT` / `HIGH_ADMIN` phát toàn cầu (`ALL_USERS`, `ALL_STUDENTS`, `GLOBAL`). | Yêu cầu `PERMISSIONS.MANAGE_MESSAGES`; khóa phạm vi theo `platformScope` & `branchId`; bỏ nhánh `ALL_USERS` unpersisted trên Socket. |
| **F-12** | **HIGH** | **Lộ PII qua `GET /dewskill-class-group-options`:** Trả toàn bộ HV GiaSuTinHoc24h (SĐT, Email) + GV cho bất kỳ GV/Staff nào. | Giới hạn endpoint chỉ dành cho tài khoản có quyền quản lý lớp GiaSuTinHoc24h (`manage_dewskill_classes` / đúng GV được gán lớp GiaSuTinHoc24h). |
| **F-13** | **HIGH** | **Nhầm lẫn `role === 'admin'` và `adminRole`:** Khiến `HIGH_ADMIN` đọc mọi chat HV & nhóm, legacy staff recall tin `admin`, bất đối xứng `STAFF ↔ SUPER`. | Xóa kiểm tra `role === 'admin'` đơn lẻ; dùng duy nhất `resolveProductRole`; chuẩn hóa `SUPER_ADMIN ↔ STAFF`. |
| **F-14** | **HIGH** | **AI Support Handoff Hijack:** `POST /ai-support/claim` chiếm phiên đang `AI_ACTIVE`; `POST /ai-support/escalate` đẩy DM thường GV–HV vào hàng đợi Support. | Validate `status === WAITING_FOR_SUPPORT` trước khi `claim`, và `isAiSupportConversationId` trên `escalate`/`reset`/`end`. |
| **F-15** | **HIGH** | **Truy cập sau thu hồi phân công & hoàn phí:** `GET /:conversationId`, `conversations`, `search`, `pin`, `reaction`, `contacts` không loại HV đã hoàn học phí (`PUT /refund`) hoặc hủy ghi danh. | Loại `cancelled`/`refunded` khỏi `studentMatchesTeacher` & `loadCandidateDocs`; dọn `Student.teacherId` & `assignedStudents`; áp dụng chính sách readonly/thu hồi lịch sử nhất quán. |
| **F-16** | **MEDIUM** | **Toàn vẹn tin nhắn & Client Web Leak:** Client spoof `messageType: 'system'` & `payload`; thiếu `clientMessageId` idempotency; phát trùng `message:sent`; `isRead` nhóm dùng chung 1 boolean; Web không xóa `localStorage` khi chuyển tài khoản. | Khóa `messageType` hợp lệ từ client (`text\|image\|file\|sticker\|gif`); hỗ trợ `clientMessageId`; bỏ double emit; thêm `readBy`; xóa storage/RAM triệt để khi đổi/khóa tài khoản. |

---

## 3. CHECKLIST BẢO MẬT OWASP API / MULTI-TENANT

| Nguy cơ | Trạng thái | Điểm phát sinh chính |
|---|---|---|
| **BOLA / IDOR (API1)** | **BỊ LỘ (CRITICAL)** | `GET /sync/:userId`, `GET /groups/user/:userId`, `POST /report`, `GET /conversations/:userId`, `GET /search/:userId`, `/uploads/messages/*` |
| **Broken Authentication (API2)** | **BỊ LỘ (CRITICAL)** | `middleware/auth.js:264` (`STAFF` suspended), `socketAuth.js:28-31` (`!dbUser` fail-open, Web socket bỏ qua khóa/freePortal), `?access_token=` query JWT |
| **Broken Object Property / Mass Spoofing (API3)** | **BỊ LỘ (HIGH)** | `POST /groups` tin `participants[].role/name`, `directMessageService` tin `fileUrl`/`messageType: 'system'`/`payload`/`receiverName` |
| **Broken Function Level Authorization (API5)** | **BỊ LỘ (HIGH)** | `PERMISSIONS.MANAGE_MESSAGES` không kiểm tra; `POST /notifications`, `POST /broadcast`, `POST /ai-support/claim`, `GET /dewskill-class-group-options` |
| **Cross-Platform / Cross-Tenant Leak** | **BỊ LỘ (CRITICAL)** | `SUPPORT` & `AiSupportSession` trộn GiaSuTinHoc24h–Center, `STAFF` `branchId=null`, Socket `branch_<id>`, `users:online`, `users:lastSeen`, `io.emit`, `localStorage` Web |
| **Path Traversal & File Deletion** | **BỊ LỘ (CRITICAL)** | `utils/messageFileRetention.js:14-27` (`resolveDiskPath` trên `recall` & AI Vision `loadInlineImage`) |
| **Missing Idempotency / Replay** | **BỊ LỘ (MEDIUM)** | Thiếu `clientMessageId` trên tin nhắn người dùng |
