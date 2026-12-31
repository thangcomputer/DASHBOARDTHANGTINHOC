# BÁO CÁO AUDIT REALTIME SOCKET.IO, PRESENCE, CUỘC GỌI & KHỬ TRÙNG TIN NHẮN

**Trạng thái:** Audit Giai đoạn 1–2 (Chỉ đọc — chưa sửa code)  
**Tài liệu kiểm tra:** `server.js`, `middleware/socketAuth.js`, `config/presenceStore.js`, `utils/realtimeEmit.js`, `utils/callSignalingPolicy.js`, `services/classRoomSocket.js`, `services/directMessageService.js`, `client/src/context/SocketContext.jsx`, `client/src/context/useDataMessaging.js`, `thang-tin-hoc-mobile/src/services/socketService.ts`, `thang-tin-hoc-mobile/src/app/AuthContext.tsx`.

---

## 1. SƠ ĐỒ LUỒNG REALTIME & CÁC ĐIỂM HỎNG HIỆN TẠI

```mermaid
sequenceDiagram
    participant U as "Client (Web / Mobile)"
    participant SA as "socketAuthMiddleware"
    participant SV as "server.js (Socket.IO)"
    participant DB as "MongoDB / Policy"

    U->>SV: Connect (JWT token)
    SV->>SA: Verify JWT + Blacklist
    Note over SA: BUG: !dbUser -> return true (fail-open)<br/>BUG: Web socket bo qua status/accountLocked/freePortal!<br/>BUG: Khong refresh branchId/adminRole tu DB
    U->>SV: emit register
    SV->>SV: Join userId, role rooms, branch_id, presence_*, group_*
    Note over SV: BUG: SUPPORT join nham ALL_STAFF<br/>BUG: Student/Teacher join branch_id (lo aiPackage:paid)<br/>BUG: ALL_SUPER_ADMIN khong ai join
    SV-->>U: emit users:online & users:lastSeen
    Note over SV,U: CRITICAL: users:lastSeen gui 5000 userId toan cau<br/>presence_none tron tat ca GiaSuTinHoc24h HV + all Admin/Staff!

    U->>SV: emit group:join / call:invite / typing:start / message:send
    Note over SV,DB: BUG: call:invite & typing CHI check chuoi conversationId<br/>BUG: message:send broadcast ALL_USERS khong check quyen<br/>BUG: Kick khoi nhom khong goi socketsLeave!<br/>BUG: Reconnect client khong goi lai group:join
```

---

## 2. AUDIT XÁC THỰC SOCKET (`middleware/socketAuth.js`) & VÒNG ĐỜI PHIÊN

| Hạng mục | Hiện trạng & File/Dòng | Mức độ rủi ro | Phương án sửa |
|---|---|---|---|
| **Fail-open khi tài khoản đã xóa** | `socketAuth.js:28-31`: trong `verifyTokenVersion`, nếu `!dbUser` (user đã bị xóa) thì trả về `true`! | **P0 Critical** | Trả về `false` (từ chối kết nối) ngay khi không tìm thấy `dbUser` (trừ `'admin'` gốc hợp lệ) |
| **Bỏ qua kiểm tra khóa trên Web Socket** | `socketAuth.js:34-45, 158`: hàm `verifySessionAccount` (check `inactive`, `suspended`, `accountLocked`, `isLocked`) **chỉ chạy bên trong `if (decoded.sid)`** (Mobile session). Web socket không kiểm tra status, và **toàn bộ Socket đều không kiểm tra `freePortal && !freeUnlocked`**! | **P0 Critical** | Bắt buộc kiểm tra `status`, `accountLocked`, `freePortal` cho mọi socket (cả Web lẫn Mobile) lúc handshake và định kỳ/trên các sự kiện nhạy cảm |
| **Stale JWT claims trên Socket** | `socketAuth.js:200`: `socket.user = decoded` dùng nguyên JWT cũ, không nạp lại `adminRole`, `branchId`, `branchCode`, `accountType` từ DB | **P1 High** | Gắn `dbUser` mới nhất vào `socket.user` giống `authMiddleware` |
| **Không kiểm tra hết hạn JWT sau handshake** | `socketAuth.js:142`: chỉ verify `exp` 1 lần khi mở kết nối. Kết nối WebSocket giữ hàng ngày không tự ngắt khi token hết hạn | **P1 High** | Kiểm tra `decoded.exp` hoặc cấu hình re-auth khi token hết hạn |
| **Đăng xuất / Khóa / Xóa tài khoản không cắt Web Socket** | `routes/authRoutes.js:2146-2301` chỉ disconnect theo `sid`/`dsid` (bỏ sót token thiếu `dsid` hoặc Root `admin`). `PUT/DELETE /api/staff/:id` (`staffRoutes.js:165-347`), `lock-account` (`studentRoutes.js:4161`), `suspend` (`teacherRoutes.js:1000`), `giaSuTinHoc24hStudentRoutes.js:335-343,506-527` **không gọi `io.in(userId).disconnectSockets(true)`** — chỉ bắn `auth:forceLogout` qua `io.emit` toàn cầu chờ client tự tắt! | **P0 Critical** | Gọi ngay `io.in(String(userId)).disconnectSockets(true)` (hoặc theo session) ở server khi logout/khóa/suspend/xóa |
| **Bug đa tab `presenceKey`** | `config/presenceStore.js:76-81`: lưu 1 `socketId` duy nhất cho `${role}_${userId}` → đóng tab mới nhất sẽ xóa trạng thái online dù tab khác vẫn mở | **P2 Medium** | Đếm `socketsInRoom` (`io.in(userId).fetchSockets()`) hoặc lưu tập `Set<socketId>` |
| **Rate limit tính theo từng Socket** | `server.js:611-631`: `socketRateMap` và `callInviteAttempts` dùng `socket.id` làm key → mở 5 tab tăng giới hạn gấp 5 lần | **P2 Medium** | Giới hạn theo `userId` |

---

## 3. AUDIT PHÒNG (ROOMS) & RÒ RỈ PRESENCE / BROADCAST (`server.js:350-607`)

| Sự kiện / Room | Hiện trạng & Dòng code | Lỗi rò rỉ dữ liệu |
|---|---|---|
| **Room `branch_<branchId>`** | `server.js:568` cho **cả `student` và `teacher`** join `branch_<id>`. Trong khi `utils/realtimeEmit.js:27-95` và `aiPackageService.js:472` bắn sự kiện `aiPackage:paid` (số tiền, gói, sessionId), `data:refresh`, sự kiện học viên/GV vào `branch_<id>` | **P0 Critical:** Học viên trong chi nhánh nhận được thông báo thanh toán & biến động dữ liệu của học viên/GV khác trong chi nhánh! |
| **Room `ALL_STAFF`** | `server.js:542`: `if (adminRole === 'STAFF' \|\| getMessagingRole(u) === 'staff') socket.join('ALL_STAFF')`. Vì `SUPPORT` có `transportRole === 'staff'` nên **`SUPPORT` bị kéo vào `ALL_STAFF`** | **P1 High:** `SUPPORT` nhận nhầm mọi broadcast & notification nội bộ của giáo vụ chi nhánh |
| **Room `ALL_SUPER_ADMIN`** | `NotificationService.js:78, 163` gửi tới `ALL_SUPER_ADMIN`, nhưng `server.js` chưa từng cho `SUPER_ADMIN` join room này | **P2 Medium:** Dead room — `SUPER_ADMIN` bỏ lỡ thông báo gửi tới `ALL_SUPER_ADMIN` |
| **Broadcast `users:online`** | `server.js:350-393`: (1) `ALL_STAFF`, `ALL_SUPPORT`, `ALL_ADMIN` nhận toàn bộ user online mọi nền tảng & chi nhánh; (2) mọi user thiếu `branchId` (**100% HV GiaSuTinHoc24h** + GV tự do) vào chung `presence_none` và thấy nhau + thấy toàn bộ admin/staff/support online; (3) HV cùng chi nhánh vào `presence_<bid>` thấy toàn bộ HV khác trong chi nhánh | **P0 Critical:** Lộ trạng thái online giữa HV ↔ HV, GiaSuTinHoc24h ↔ Center, và xuyên chi nhánh |
| **Broadcast `users:lastSeen`** | `server.js:411-423, 606`: phát `lastSeenMap` (tối đa **5.000 userId** toàn hệ thống) vào cả 5 room vai trò (`ALL_ADMIN`, `ALL_STAFF`, `ALL_SUPPORT`, `ALL_TEACHER`, `ALL_STUDENT`) | **P0 Critical:** Mọi học viên đều nhận `lastSeen` timestamp của toàn bộ người dùng GiaSuTinHoc24h & Thắng Tin Học |
| **Global `io.emit(...)`** | `routes/authRoutes.js:456`, `studentRoutes.js:1476, 4161` (`auth:forceLogout`); `authRoutes.js:3002`, `staffRoutes.js:25` (`CONTACT_LIST_UPDATED`); `messageRoutes.js:1046`, `server.js:980` (`ALL_USERS`) | **P0 Critical:** Phát công khai `userId`, lý do khóa tài khoản, avatar mới cho tất cả user đang online toàn cầu + gây bão gọi lại API `/groups/user/:uid` mỗi lần có ai đổi avatar |

---

## 4. AUDIT TOÀN BỘ `socket.on(...)` HANDLERS

| Event | File & Dòng | Đánh giá AuthZ & Bảo mật |
|---|---|---|
| `register` | `server.js:493-607` | Lấy `userId`/`role` từ JWT (an toàn hơn client), nhưng tin claims cũ chưa refresh DB và join sai phòng (`branch_<id>`, `ALL_STAFF`) |
| `call:invite`, `call:accept`, `call:reject`, `call:offer`, `call:answer`, `call:ice`, `call:end` | `server.js:632-637, 710-928`; `utils/callSignalingPolicy.js:5-21` | **P1 High:** `call:invite` chỉ kiểm tra `canViewConversation` + `resolveCallPeer` (chỉ kiểm tra cấu trúc chuỗi `student_<id>__teacher_<id>`!). **Đã kiểm chứng thực tế:** `resolveCallPeer(user, conv)` cho phép HV GiaSuTinHoc24h chưa phân công gọi điện/làm phiền (khóa máy 45s + push call) bất kỳ GV Thắng Tin Học nào, bỏ qua luôn `UserBlock` |
| `message:send` | `server.js:930-1035` | **P1 High:** (1) Nhánh broadcast `isAdminSocketUser` (`L958-989`) cho phép mọi `STAFF`/`SUPPORT`/`HIGH_ADMIN` phát `ALL_USERS`/`ALL_STUDENTS` **mà không lưu DB, không check block `HIGH_ADMIN → STUDENT`, không scope chi nhánh**! (2) Luồng 1-1/nhóm phát **`message:sent` 2 lần** (`directMessageService.js:406` + `server.js:1025`). (3) Thừa hưởng lỗi `fileUrl`, `messageType: 'system'`, thiếu check `freePortal` |
| `message:read` | `server.js:1038-1064` | **P2 Medium:** Nhóm chỉ kiểm tra `socket.rooms.has('group_' + gid)` (bị xóa khỏi nhóm vẫn gửi `read_ack` được); DM dùng `canMarkRead` (chỉ check chuỗi, không check phân công/block) |
| `typing:start` & `typing:stop` | `server.js:1067-1109` | **P2 Medium:** Chỉ kiểm tra `canViewConversation` (ghép chuỗi `conversationId`), cho phép gửi `typing:show` tới GV/HV chưa phân công hoặc tới `ALL_ADMIN` kèm **`userName` giả mạo từ client (`L1081`)** |
| `group:join` & `group:leave` | `server.js:1220-1242` | **P0/P1:** Kiểm tra DB tốt cho người lạ ngoài nhóm, nhưng: (1) Cho phép `HIGH_ADMIN` join mọi nhóm; (2) Cho phép `createdBy.userId` join lại dù đã tự rời nhóm; (3) Rời/bị xóa khỏi nhóm qua REST **không gọi `socketsLeave`** |
| `exam:violation` | `server.js:1112-1171` | **P2 Medium:** Không kiểm tra phiên thi đang mở, không giới hạn tốc độ → HV có thể spam DB thông báo tới admin/staff; GV có thể chỉ định bất kỳ `studentId` nào để gửi thông báo giả `"Bài thi bị hủy"` |
| `teacher:join`, `student:join`, `admin:join`, `feed:join`, `join` | `server.js:1174-1218` | `join` generic đã vô hiệu hóa (tốt); `HIGH_ADMIN` vào được `student_<id>`; `feed_room` dùng chung toàn hệ thống |
| `class-room:join`, `class-room:signal`, `class-room:leave` | `services/classRoomSocket.js:6-65` | **Tốt (cần giữ nguyên):** Dùng ticket server-side 1 lần gắn `userId` và xác minh thành viên phòng |

---

## 5. AUDIT RECONNECT, THỨ TỰ & KHỬ TRÙNG TIN NHẮN (DEDUPLICATION)

1. **Server chưa hỗ trợ `clientMessageId` cho tin nhắn người dùng:**
   - Chỉ AI Auto-Reply có `aiMetadata.idempotencyKey` (unique sparse index, `models/Message.js:108-111`).
   - Khi mạng chập chờn lúc gửi `POST /api/messages`, `POST /api/ai-support/message`, hoặc `socket.emit('message:send')`, client gửi lại (retry) sẽ **tạo 2 bản ghi trùng trong DB** và trừ 2 lần lượt AI.
2. **Phát trùng `message:sent`:** `directMessageService.js:406` emit `message:sent`, ngay sau đó `server.js:1025` lại `socket.emit('message:sent')` thêm một lần nữa.
3. **Web & Mobile mất realtime Nhóm sau khi rớt mạng kết nối lại:**
   - Khi mất mạng rồi tự nối lại, `SocketContext.jsx:196-217` (Web) và `socketService.ts:160-163` (Mobile) chỉ gửi lại `register`.
   - Cả `Inbox.jsx:1444-1458` và `MessageScreens.tsx:2572-2575` chỉ gọi `group:join` theo `activeConv`/`conversationId` thay đổi — **không lắng nghe sự kiện socket kết nối lại (`isConnected` / `CONNECTED`) để `group:join` lại các phòng nhóm và `syncMessages` tức thì**!
4. **Web `tempId` va chạm & kẹt vĩnh viễn:**
   - `useDataMessaging.js:271` dùng `temp_${Date.now()}` (không có chuỗi ngẫu nhiên → trùng nhau nếu gửi 2 tin/ms).
   - `upsertServerMessage` (`L65-69, 105-113`) khớp `convId` + `content`/`fileUrl` tuyệt đối (lệch alias ID là sinh 2 bong bóng).
   - `syncMessages` (`L476-478`) giữ mọi tin bắt đầu bằng `'temp_'` không nằm trong `serverIds` → tin `temp_` lỗi hoặc đã vào DB ở dạng khác **tồn tại vĩnh viễn** trong `localStorage`.

---

## 6. ĐỐI CHIẾU 12 KỊCH BẢN REALTIME BẮT BUỘC (MỤC 9)

| # | Kịch bản kiểm tra (Mục 9) | Trạng thái | Nguyên nhân & Bằng chứng |
|---|---|---|---|
| 1 | A gửi B, B nhận ngay | **Đạt (khi kết nối ổn)** | `notifyUser` gửi đúng room `<receiverId>` |
| 2 | B trả lời A, A nhận ngay | **Đạt (khi kết nối ổn)** | Gửi về room `<senderId>` |
| 3 | A gửi B nhưng C không nhận được | **Lỗi một phần** | Tin 1-1 riêng phòng `<uid>` (đạt); **nhưng** thành viên C đã bị xóa khỏi nhóm vẫn nằm trong `group_<id>` và tiếp tục nghe được tin nhắn nhóm |
| 4 | HV GiaSuTinHoc24h không nhận tin nhắn của HV Thắng Tin Học | **Lỗi một phần** | Tin 1-1 đúng; **nhưng** broadcast `ALL_STUDENT` / `ALL_USERS`, `presence_none`, `users:lastSeen`, `auth:forceLogout`, `CONTACT_LIST_UPDATED` vẫn phát sang HV GiaSuTinHoc24h |
| 5 | Trung tâm A không nhận sự kiện của Trung tâm B | **Lỗi** | `POST /broadcast` gửi `lastPayload` cho toàn `ALL_STAFF`; `users:online`, `users:lastSeen`, `io.emit` xuyên tâm/chi nhánh; `branch_<id>` lộ cho HV trong chi nhánh |
| 6 | Người chưa được phân công không thể tham gia room | **Lỗi một phần** | `group:join` chặn người lạ và `join` bị khóa (tốt); **nhưng** creator đã rời nhóm & `HIGH_ADMIN` vẫn join được, và `call:invite` / `typing` không cần vào room vẫn bắn thẳng vào room người nhận! |
| 7 | Người bị thu hồi quyền phải mất quyền gửi và nhận theo chính sách | **Lỗi** | Bị đá khỏi nhóm không `socketsLeave`; bị khóa `STAFF`/Web user không `disconnectSockets(true)`; hoàn học phí HV vẫn gửi được |
| 8 | Đăng xuất phải xử lý Socket đúng cách | **Lỗi** | Mobile có ngắt `session:<sid>`; Web logout thiếu `dsid` hoặc Root `admin` không bị server `disconnectSockets`; Mobile `signOut` không gọi `disconnectSocket()` đồng bộ |
| 9 | Token hết hạn phải được xử lý | **Lỗi một phần** | Handshake chặn token hết hạn (đạt); **nhưng** kết nối đang mở không re-check `exp` |
| 10 | Mất mạng rồi kết nối lại không gây trùng tin | **Lỗi** | Không có `clientMessageId`; gửi trùng tin khi retry; mất realtime nhóm sau reconnect |
| 11 | Một tài khoản mở nhiều trình duyệt phải đồng bộ chính xác | **Lỗi** | Bug `presenceKey` làm rớt trạng thái online khi đóng 1 tab; Web `FloatingMessengerContext` / `localStorage` không đồng bộ triệt để |
| 12 | Người dùng không thể giả mạo `conversationId` hoặc `userId` | **Lỗi một phần** | `senderId` & `conversationId` của `sendCanonicalMessage` an toàn (đạt); **nhưng** `call:invite`, `typing:start`, `message:read`, `POST /ai-support/escalate`, và nhánh broadcast `POST /api/messages` cho phép tự ghép/giả mạo `conversationId` |
