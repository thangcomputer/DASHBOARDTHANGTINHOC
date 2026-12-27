# Hồ sơ Copy-Paste Nộp App Store (iOS) & Google Play (CH Play)

Tài liệu tổng hợp toàn bộ nội dung chuẩn để dán trực tiếp lên **App Store Connect** và **Google Play Console** cho bản phát hành **v1.0.0** (chế độ **Companion / Free Mode**), đã đồng bộ sau Đợt 1 (P0) và Đợt 2 (P1).

---

## 1. Thông tin định danh & Metadata chung

| Trường | Giá trị copy-paste | Ghi chú giới hạn |
|---|---|---|
| **App Name / Tên ứng dụng** | `GiaSuTinHoc24h` | Khớp `app.json` |
| **Bundle ID (iOS) / Package (Android)** | `com.giasutinhoc24h.app` | Không thay đổi sau khi tạo |
| **iOS Subtitle** | `Học Tin Học & Luyện Tập AI` | 26 / 30 ký tự |
| **Google Play Short Description** | `Ứng dụng học Tin Học trực tuyến: lịch học, video bài giảng, bài tập & hỏi AI.` | 79 / 80 ký tự |
| **Primary Category** | `Education` (Giáo dục) | Áp dụng cho cả Apple & Google |
| **iOS Keywords** | `tin hoc,tin hoc van phong,word,excel,powerpoint,mos,ic3,luyen thi,giasutinhoc24h` | 80 / 100 ký tự |
| **Website** | `https://giasutinhoc24h.com` | Trang chủ chính thức |
| **Support Email** | `support@giasutinhoc24h.com` | Email hỗ trợ kỹ thuật |
| **Support Hotline** | `0984 623 486` | Hotline / Zalo chính thức duy nhất |

### Mô tả đầy đủ (Full Description — copy-paste cho cả iOS & CH Play)

```text
GiaSuTinHoc24h là ứng dụng học tập, luyện tập hằng ngày và quản lý lớp học trực tuyến dành cho Học viên và Giảng viên của Hệ thống Đào tạo GiaSuTinHoc24h.

TÍNH NĂNG DÀNH CHO HỌC VIÊN:
• Luyện tập hằng ngày & Nhiệm vụ nhận XP: Thực hành câu hỏi trắc nghiệm và kéo thả thao tác Word, Excel, PowerPoint, Windows cơ bản mỗi ngày, giữ chuỗi học tập và nhận thưởng XP sinh động.
• Lịch học & Nhắc buổi học thông minh: Theo dõi thời khóa biểu, trạng thái điểm danh và nhận thông báo nhắc giờ học trực tiếp.
• Kho bài giảng Video & Tài liệu: Xem video bài giảng, tải tài liệu học tập và theo dõi tiến độ hoàn thành khóa học.
• Bài tập & Phòng thi trực tuyến: Nộp bài tập, làm bài kiểm tra và xem kết quả chấm điểm chi tiết.
• Trợ lý AI học tập: Giải đáp nhanh các thắc mắc về thao tác tin học văn phòng và kiến thức bài học.
• Trao đổi trực tiếp với Giảng viên: Nhắn tin, gửi ảnh bài làm, gọi thoại hỗ trợ học tập và bảng tin cập nhật thông báo lớp học.

TÍNH NĂNG DÀNH CHO GIẢNG VIÊN:
• Quản lý lịch dạy và danh sách học viên phụ trách.
• Xác nhận điểm danh, giao bài và theo dõi tiến độ học viên mọi lúc, mọi nơi.
• Nhắn tin, gửi tài liệu và gọi thoại trao đổi trực tiếp với học viên.

LƯU Ý TÀI KHOẢN:
• Phiên bản hiện tại cho phép trải nghiệm luyện tập miễn phí ngay sau khi đăng ký, đồng thời đồng bộ quyền các khóa học hiện có của học viên và giảng viên trên hệ thống.
```

### Release Notes (What's New — v1.0.0)

```text
Phiên bản chính thức 1.0.0 của GiaSuTinHoc24h:
• Đồng bộ lịch học, video bài giảng, bài tập và tiến độ luyện tập hằng ngày theo thời gian thực.
• Hoàn thiện hệ thống Nhiệm vụ hôm nay nhận điểm XP, chuỗi học tập và phản hồi tương tác mượt mà.
• Hỗ trợ nhắn tin, gọi thoại với giảng viên, nhận thông báo nhắc lịch học và quản lý tài khoản an toàn ngay trong ứng dụng.
```

---

## 2. Đường dẫn Pháp lý & Xóa tài khoản (Public HTTPS)

| Mục trên Store Console | URL chính xác |
|---|---|
| **Privacy Policy URL** *(Apple & Google Play)* | `https://dashboard.giasutinhoc24h.com/privacy-policy` |
| **Terms of Service URL** *(Apple Support / EULA)* | `https://dashboard.giasutinhoc24h.com/terms-of-service` |
| **Support URL** *(Apple)* | `https://dashboard.giasutinhoc24h.com/terms-of-service` |
| **Delete Account URL** *(Google Play Data Safety)* | `https://dashboard.giasutinhoc24h.com/delete-account` |

---

## 3. Tài khoản Xét duyệt & App Review Notes (Copy-Paste nguyên văn)

Sau khi chạy script `node scripts/seed_store_review_accounts.js` trên VPS, thay 2 cặp SĐT/mật khẩu thật in ra ở terminal vào mẫu tiếng Anh bên dưới và dán vào **Apple App Store Connect → App Review Information** và **Google Play Console → App Access**:

- **App Review Notes (v1.0.0 — iPhone only `supportsTablet: false`, `ITSAppUsesNonExemptEncryption: false`):**

```text
DEMO / REVIEW CREDENTIALS (Production environment):
1. Student Role (Default form on Sign-in screen):
   - Phone: <STUDENT_REVIEW_PHONE>
   - Password: <STUDENT_REVIEW_PASSWORD>

2. Teacher Role (Tap "Đăng nhập dành cho Giảng viên" link at the bottom of the Sign-in screen):
   - Phone: <TEACHER_REVIEW_PHONE>
   - Password: <TEACHER_REVIEW_PASSWORD>

Note: Sign-in uses standard Phone/Email + Password (no third-party social login and no age input required during registration). Both accounts are pre-populated with active classes, schedules, and sample learning materials.

RELEASE MODE & COMPLIANCE NOTES (v1.0.0):
- This v1.0.0 native release runs in Companion / Free mode (`EXPO_PUBLIC_NATIVE_IAP_ENABLED=false`). All external payment links, VietQR transfers, paid upgrade buttons, and activation-code inputs are hidden on iOS and Android native builds. Users can complete free daily practice/quests immediately, access courses already granted to their account, and use "Khôi phục giao dịch mua" (Restore Purchases) to resync entitlements.
- In-app Account Deletion (Guideline 5.1.1(v)): Available at top level inside Profile ("Hồ sơ") -> "Xóa tài khoản vĩnh viễn", plus web request fallback at https://dashboard.giasutinhoc24h.com/delete-account. (Please avoid deleting the main reviewer credentials above; you may create a temporary student account via registration to test self-deletion.)
- User-Generated Content Safety (Guideline 1.2): Direct chat messages support in-app Violation Reporting ("Báo cáo vi phạm", notifying admins immediately) and two-way User Blocking ("Chặn" / "Bỏ chặn").
- Device & Export Compliance: iPhone-only build (`supportsTablet: false`), `ITSAppUsesNonExemptEncryption: false`, `NSPrivacyTracking: false`.
- Support Contact: support@giasutinhoc24h.com | Hotline: 0984 623 486.
- On-Demand Permissions:
  • Notifications: Requested only when the user taps "Bật thông báo trên thiết bị" in Profile.
  • Camera / Photo Library: Requested only when picking an avatar, sending a chat image, or submitting an assignment.
  • Microphone: Requested only when starting or answering an audio call in chat (no background audio mode).
  • Face ID / Biometrics: Optional quick-unlock after explicit user opt-in.
```

---

## 4. Khai báo Privacy / Data Safety & Độ tuổi

### A. Apple App Privacy (App Store Connect)
- **Tracking:** **No** (Ứng dụng không theo dõi hành vi người dùng qua app/website khác, `NSPrivacyTracking: false`, không gắn SDK quảng cáo/ATT).
- **Data Linked to You** *(chọn mục đích: **App Functionality**)*:
  - **Contact Info:** Name, Phone Number, Email Address
  - **User Content:** Photos or Videos (ảnh đại diện, ảnh chat, tệp bài tập), Other User Content (tin nhắn trao đổi, dữ liệu bài làm/học tập)
  - **Identifiers:** User ID, Device ID (Expo Push Token dùng gửi thông báo lịch học/tin nhắn)

### B. Google Play Data Safety
- **Does your app collect or share any of the required user data types?** → **Yes**
- **Is all of the user data collected by your app encrypted in transit?** → **Yes** (HTTPS/TLS tới `https://dashboard.giasutinhoc24h.com`)
- **Account creation & deletion:** Hỗ trợ xóa ngay trong app **và** có Delete account URL `https://dashboard.giasutinhoc24h.com/delete-account`.
- **Các loại dữ liệu cần tích (Collected = Yes, Shared = No, Required/Optional, Purpose = App functionality):**
  - *Personal info:* Name, Email address, Phone number, User IDs
  - *Messages:* Other in-app messages
  - *Photos and videos:* Photos (khi người dùng gửi ảnh chat / đổi avatar / nộp bài)
  - *Files and docs:* Files and docs (khi giảng viên/học viên gửi tài liệu bài tập)
  - *Device or other IDs:* Device push token (FCM/Expo Push)

### C. Google Play Ads, Content Rating & Target Audience
- **Ads:** **No, my app does not contain ads.**
- **Content Rating (IARC):** Ứng dụng giáo dục, cho phép người dùng trao đổi/gửi tin nhắn & ảnh có kiểm duyệt (Báo cáo vi phạm + Chặn người dùng); không có bạo lực/cờ bạc/nội dung người lớn.
- **Target Audience and Content:**
  - Chọn nhóm tuổi phù hợp thực tế (ví dụ **13–15, 16–17, 18+** nếu đối tượng tự dùng ứng dụng học trực tuyến là học sinh THCS/THPT/sinh viên/người đi làm; nếu chủ đích hướng trực tiếp tới học sinh **dưới 13 tuổi** tự đăng ký thì cần bật mục dành cho trẻ em theo Google Play Families Policy).

---

## 5. Danh mục ảnh & Build Artifacts đi kèm

### A. Icons & Graphic đã xác minh đạt chuẩn (RGB, không alpha)
- **App Store Icon (`1024×1024`, RGB không alpha):** `thang-tin-hoc-mobile/assets/icon.png` *(Verified)*
- **Google Play Icon (`512×512`, RGB không alpha):** `store-assets/google-play-icon-512x512.png` *(Verified)*
- **Google Play Feature Graphic (`1024×500`, RGB không alpha):** `store-assets/google-play-feature-graphic-1024x500.png` *(Verified)*

### B. Build Binary & Screenshots — BẮT BUỘC LÀM MỚI
> **CẢNH BÁO:** File `store-assets/giasutinhoc24h-v1.0.0-vc2.aab` và các ảnh chụp trong `store-assets/screenshots/*` được tạo **trước** đợt chỉnh sửa P0 + P1. **KHÔNG tải các file cũ này lên Store.** Hãy build lại `.aab` / `.ipa` bằng EAS Production và chụp lại **5 ảnh màn hình mới** từ máy thật / Simulator:
>
> 1. **Đăng nhập gọn & Trải nghiệm 30s** *(form Học viên mặc định, nút thử 3 câu cực dễ, không còn tab 50/50 ở trên)*
> 2. **Trang chủ + Nhiệm vụ hôm nay + Chuỗi ngày** *(tiến độ XP & Streak sinh động)*
> 3. **Luyện tập tương tác & Thưởng XP** *(thanh tiến độ 3D bóng, phản hồi đúng/sai kiểu Duolingo + confetti)*
> 4. **Khóa học & Video bài giảng** *(lộ trình bài học trực quan)*
> 5. **Trợ lý AI học tập hoặc Hồ sơ & Bảo mật** *(nút Xóa tài khoản, Khôi phục giao dịch mua, icon vector đồng nhất)*

- **iOS:** Tối thiểu 3–5 ảnh màn hình thật cho **iPhone 6.9"/6.5"** (`supportsTablet: false` trong `app.json` nên **không bắt buộc ảnh iPad** ở bản v1.0).
- **Android:** Tối thiểu 2–4 ảnh (khuyến nghị đủ 5 ảnh trên) từ điện thoại Android.

---

## 6. Lộ trình Giai đoạn 2 — Khi mở bán trực tiếp qua Apple IAP / Google Play Billing

Khi bạn sẵn sàng chuyển từ chế độ Companion sang bán khóa học/gói AI trực tiếp trên Store (v1.1.0):

1. **Cấu hình SKU trên Store:** Tạo sản phẩm In-App Purchase / Subscriptions tương ứng trên **App Store Connect** và **Google Play Console** khớp với `storeSkuCatalog.ts`.
2. **Nạp biến môi trường Backend (`.env` VPS):** Điền đầy đủ `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_PRIVATE_KEY`, `APPLE_BUNDLE_ID=com.giasutinhoc24h.app`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `GOOGLE_PLAY_PACKAGE_NAME=com.giasutinhoc24h.app`, `MOBILE_BILLING_WEBHOOK_SECRET`, và đặt `MOBILE_STORE_BILLING_MODE=sandbox` khi test → `production` khi phát hành.
3. **Bật 1 cờ duy nhất trên Mobile (`eas.json`):** Đổi `EXPO_PUBLIC_NATIVE_IAP_ENABLED` từ `"false"` sang `"true"` trong `build.production.env` — nội dung công bố tự động gia hạn chuẩn **Apple Guideline 3.1.2** cùng liên kết Điều khoản / Chính sách quyền riêng tư đã được gắn sẵn trong `CoursePaymentModal.tsx`.
4. **Kiểm thử & Nộp bản v1.1.0:** Test giao dịch qua **Apple Sandbox** & **Google Play License Testers** (gồm cả mua mới, hủy, và **Khôi phục giao dịch mua**), sau đó cập nhật App Review Notes và submit bản v1.1.0.
