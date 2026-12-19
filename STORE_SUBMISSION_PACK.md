# Hồ sơ Copy-Paste Nộp App Store (iOS) & Google Play (CH Play)

Tài liệu tổng hợp toàn bộ nội dung chuẩn để dán trực tiếp lên **App Store Connect** và **Google Play Console** cho bản phát hành **v1.0.0** (chế độ Companion an toàn).

---

## 1. Thông tin định danh & Metadata chung

| Trường | Giá trị copy-paste | Ghi chú giới hạn |
|---|---|---|
| **App Name / Tên ứng dụng** | `Thắng Tin Học` | Đang khớp `app.json` |
| **Bundle ID (iOS) / Package (Android)** | `vn.thangcomputer.thangtinhoc.mobile` | Không thay đổi sau khi tạo |
| **iOS Subtitle** | `Học Tin Học & Luyện Tập AI` | 26 / 30 ký tự |
| **Google Play Short Description** | `Ứng dụng học Tin Học trực tuyến: lịch học, video bài giảng, bài tập & hỏi AI.` | 79 / 80 ký tự |
| **Primary Category** | `Education` (Giáo dục) | Áp dụng cho cả Apple & Google |
| **iOS Keywords** | `tin hoc,word,excel,powerpoint,mos,ic3,lap trinh,luyen thi,hoc truc tuyen,thang tin hoc` | 85 / 100 ký tự |
| **Support Email** | `support@thangtinhoc.edu.vn` | Email hỗ trợ kỹ thuật |

### Mô tả đầy đủ (Full Description — copy-paste cho cả iOS & CH Play)

```text
Thắng Tin Học là ứng dụng học tập và quản lý lớp học trực tuyến toàn diện dành cho Học viên và Giảng viên của Hệ thống Đào tạo Thắng Tin Học.

TÍNH NĂNG DÀNH CHO HỌC VIÊN:
• Lịch học & Nhắc buổi học thông minh: Theo dõi thời khóa biểu, trạng thái điểm danh và nhận thông báo nhắc giờ học trực tiếp.
• Luyện tập hằng ngày & Lộ trình theo chặng: Thực hành câu hỏi trắc nghiệm, kéo thả thao tác và luyện kỹ năng Word, Excel, PowerPoint, Windows cơ bản mỗi ngày.
• Kho bài giảng Video & Tài liệu: Xem video bài giảng, tải tài liệu học tập và theo dõi tiến độ hoàn thành khóa học.
• Bài tập & Phòng thi trực tuyến: Nộp bài tập, làm bài kiểm tra trắc nghiệm và xem kết quả chấm điểm chi tiết.
• Hỏi đáp Trợ lý AI học tập: Giải đáp nhanh các thắc mắc về thao tác tin học văn phòng và kiến thức bài học.
• Trao đổi trực tiếp với Giảng viên: Nhắn tin, gửi ảnh bài làm, gọi thoại hỗ trợ học tập và bảng tin cập nhật thông báo lớp học.

TÍNH NĂNG DÀNH CHO GIẢNG VIÊN:
• Quản lý lịch dạy và danh sách học viên phụ trách.
• Xác nhận điểm danh, giao bài và theo dõi tiến độ học viên mọi lúc, mọi nơi.
• Nhắn tin, gửi tài liệu và gọi thoại trao đổi trực tiếp với học viên.

LƯU Ý TÀI KHOẢN:
• Phiên bản hiện tại hỗ trợ học viên và giảng viên đăng nhập bằng tài khoản được cấp hoặc đồng bộ quyền khóa học hiện có trên hệ thống.
```

### Release Notes (What's New — v1.0.0)

```text
Phiên bản chính thức 1.0.0 của Thắng Tin Học LMS:
• Đồng bộ lịch học, video bài giảng, bài tập và tiến độ luyện tập theo thời gian thực.
• Hỗ trợ nhắn tin, gọi thoại với giảng viên và nhận thông báo nhắc lịch học.
• Tích hợp khôi phục quyền khóa học đã đăng ký và quản lý tài khoản ngay trong ứng dụng.
```

---

## 2. Đường dẫn Pháp lý & Xóa tài khoản (Public HTTPS)

| Mục trên Store Console | URL chính xác |
|---|---|
| **Privacy Policy URL** *(Apple & Google Play)* | `https://dashboard.thangtinhoc.edu.vn/privacy-policy` |
| **Terms of Service URL** *(Apple Support / EULA)* | `https://dashboard.thangtinhoc.edu.vn/terms-of-service` |
| **Support URL** *(Apple)* | `https://dashboard.thangtinhoc.edu.vn/terms-of-service` |
| **Delete Account URL** *(Google Play Data Safety)* | `https://dashboard.thangtinhoc.edu.vn/delete-account` |

---

## 3. Tài khoản Xét duyệt & App Review Notes (Copy-Paste nguyên văn)

Sau khi chạy script `node scripts/seed_store_review_accounts.js` trên VPS, thay 2 cặp SĐT/mật khẩu thật in ra ở terminal vào mẫu tiếng Anh bên dưới và dán vào **Apple App Store Connect → App Review Information** và **Google Play Console → App Access**:

- **App Review Notes (update for v1.0.0 — iPhone only `supportsTablet: false`):**

```text
DEMO / REVIEW CREDENTIALS (Production environment):
1. Student Role (Select "Học viên" on Sign-in screen):
   - Phone: <STUDENT_REVIEW_PHONE>
   - Password: <STUDENT_REVIEW_PASSWORD>

2. Teacher Role (Select "Giảng viên" on Sign-in screen):
   - Phone: <TEACHER_REVIEW_PHONE>
   - Password: <TEACHER_REVIEW_PASSWORD>

Note: Sign-in uses standard Phone/Email + Password (no third-party social login). Both accounts are pre-populated with active classes, schedules, and sample learning materials.

RELEASE MODE & COMPLIANCE NOTES (v1.0.0):
- This v1.0.0 native release runs in Companion / Reader mode (`EXPO_PUBLIC_NATIVE_IAP_ENABLED=false`). All external payment links, VietQR transfers, paid upgrade buttons, hotline checkout links, and activation-code inputs are hidden on iOS and Android native builds. Users can browse trial lessons, access courses already granted to their account, and use "Khôi phục giao dịch mua" (Restore Purchases) to resync entitlements.
- In-app Account Deletion (Guideline 5.1.1(v)): Available inside Profile ("Hồ sơ") -> "Xóa tài khoản vĩnh viễn", plus web request fallback at https://dashboard.thangtinhoc.edu.vn/delete-account. (Please avoid deleting the main reviewer credentials above; you may create a temporary student account via registration to test self-deletion.)
- User-Generated Content Safety (Guideline 1.2): Direct chat messages support in-app Violation Reporting ("Báo cáo vi phạm", notifying admins immediately) and two-way User Blocking ("Chặn" / "Bỏ chặn").
- Support Contact: support@thangtinhoc.edu.vn (no external Zalo redirect on native sign-in).
- On-Demand Permissions:
  • Notifications: Requested only when the user taps "Bật thông báo trên thiết bị" in Profile.
  • Camera / Photo Library: Requested only when picking an avatar, sending a chat image, or submitting an assignment.
  • Microphone: Requested only when starting an audio call in chat (no background audio mode).
  • Face ID / Biometrics: Optional quick-unlock after explicit user opt-in.
```

---

## 4. Khai báo Privacy / Data Safety & Độ tuổi

### A. Apple App Privacy (App Store Connect)
- **Tracking:** **No** (Ứng dụng không theo dõi hành vi người dùng qua app/website khác, không gắn SDK quảng cáo/ATT).
- **Data Linked to You** *(chọn mục đích: **App Functionality**)*:
  - **Contact Info:** Name, Phone Number, Email Address
  - **User Content:** Photos or Videos (ảnh đại diện, ảnh chat, tệp bài tập), Other User Content (tin nhắn trao đổi, dữ liệu bài làm/học tập)
  - **Identifiers:** User ID, Device ID (Expo Push Token dùng gửi thông báo lịch học/tin nhắn)

### B. Google Play Data Safety
- **Does your app collect or share any of the required user data types?** → **Yes**
- **Is all of the user data collected by your app encrypted in transit?** → **Yes** (HTTPS/TLS tới `https://dashboard.thangtinhoc.edu.vn`)
- **Account creation & deletion:** Hỗ trợ xóa ngay trong app **và** có Delete account URL `https://dashboard.thangtinhoc.edu.vn/delete-account`.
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
  - Chọn nhóm tuổi phù hợp thực tế (ví dụ **13–15, 16–17, 18+** nếu đối tượng tự dùng ứng dụng học trực tuyến là học sinh THCS/THPT/sinh viên/người đi làm; hoặc nếu anh chủ đích hướng trực tiếp tới học sinh tiểu học **dưới 13 tuổi** tự đăng ký dùng app thì cần bật mục dành cho trẻ em & chuẩn bị luồng xác minh/đồng ý của phụ huynh theo Google Play Families Policy).

---

## 5. Danh mục ảnh & Build Artifacts đi kèm
- **Google Play Icon (`512×512`):** `store-assets/google-play-icon-512x512.png`
- **Google Play Feature Graphic (`1024×500`):** `store-assets/google-play-feature-graphic-1024x500.png`
- **App Store Icon (`1024×1024`, RGB không alpha):** `thang-tin-hoc-mobile/assets/icon.png`
- **Screenshots cần tự chụp trên máy thật / Simulator trước khi Submit:**
  - **iOS:** Tối thiểu 3–5 ảnh màn hình thật cho **iPhone 6.9"/6.5"** (`supportsTablet: false` trong `app.json` nên **không bắt buộc ảnh iPad** ở bản v1.0).
  - **Android:** Tối thiểu 2–4 ảnh màn hình thật trên điện thoại Android.
