# 04. APP STORE & GOOGLE PLAY RELEASE CHECKLIST

Tài liệu rà soát điều kiện phát hành cho **Apple App Store (iOS)** và **Google Play (Android)** đối với ứng dụng **GiaSuTinHoc24h** (`com.giasutinhoc24h.app`), đã đồng bộ đầy đủ sau khi hoàn tất **Đợt 1 (P0)** và **Đợt 2 (P1)**.

> [!NOTE]
> **Ghi chú QA trình duyệt trực tiếp:** Kiểm tra visual tự động trên `http://localhost:5173` và `http://localhost:8081` qua `browser` subagent bị chặn tạm thời do Chrome chưa bật Remote Debugging (`DevToolsActivePort` không tồn tại tại `C:\Users\thang\AppData\Local\Google\Chrome\User Data\DevToolsActivePort`). Có thể bật tại `chrome://inspect/#remote-debugging` nếu muốn kiểm tra trực quan thêm trước khi chụp ảnh màn hình Store.

---

## 1. Bảng Checklist Tuân thủ Kỹ thuật & Chính sách

| Hạng mục | Apple App Store | Google Play | Trạng thái hiện tại | Hành động xác minh / Thao tác thủ công bắt buộc |
|---|---|---|---|---|
| **Bundle ID / Package Name** | `com.giasutinhoc24h.app` | `com.giasutinhoc24h.app` | **PASS** (Đồng nhất trong `app.json`) | Không thay đổi identifier khi tạo app trên App Store Connect / Play Console. |
| **Versioning & Auto-increment** | `version: 1.0.0`, `eas.json` `autoIncrement: true` | `app-bundle` + `autoIncrement: true` | **PARTIAL** | Chạy `eas build --platform all --profile production` để xác minh `buildNumber` / `versionCode` được EAS gán mới nhất. |
| **Target API & 16 KB Page Size (Android)** | N/A | Bắt buộc nhắm mục tiêu API 36 (Android 16) theo mốc 31/08/2026 & hỗ trợ page size 16 KB | **BLOCKED / NOT TESTED** | Xuất bản `.aab` mới từ Expo SDK 58 (`eas build -p android --profile production`) và kiểm tra `targetSdkVersion` + native `.so` alignment trên Play Console / APK Analyzer. |
| **Privacy Manifest (`PrivacyInfo.xcprivacy`) & Export Compliance** | Bắt buộc cho API nhạy cảm (`UserDefaults`/SecureStore/File timestamp) & mã hóa xuất khẩu | N/A | **PASS (In-code)** | `app.json` đã khai báo `NSPrivacyTracking: false`, `NSPrivacyAccessedAPICategoryUserDefaults` (`CA92.1`), `ITSAppUsesNonExemptEncryption: false` và `NSAllowsArbitraryLoads: false`. Chỉ cần xác nhận không có cảnh báo Xcode Archive khi chạy `eas build -p ios`. |
| **Xóa tài khoản (In-app & Web URL)** | Bắt buộc **xóa ngay trong app** (Guideline 5.1.1(v)) | Bắt buộc xóa trong app **và URL xóa trên Web** (Data Safety) | **PASS (In-code)** | Đã đặt nút **Xóa tài khoản vĩnh viễn** ngay cấp cao trong Mobile **Hồ sơ**, Web `StudentProfileTab` và biểu mẫu công khai `https://dashboard.giasutinhoc24h.com/delete-account` (`POST /api/public/account-deletion-request`). Cần deploy Backend mới lên VPS và kiểm tra HTTP 200 live. |
| **Privacy Policy & Terms of Service** | Bắt buộc trong metadata & trong app | Bắt buộc trong Store Listing & trong app | **PASS (In-code)** | Đã đồng nhất thương hiệu **GiaSuTinHoc24h**, Hotline **0984 623 486**, Email `support@giasutinhoc24h.com`, ngày hiệu lực `20/12/2026`. Cần deploy & kiểm tra HTTP 200 trên HTTPS production. |
| **UGC Chat Safety (Report & Block)** | Bắt buộc báo cáo nội dung + chặn người dùng + cơ chế duyệt (Guideline 1.2) | Bắt buộc kiểm duyệt & báo cáo nội dung UGC | **PASS (In-code)** | Kiểm tra admin nhận được thông báo khi user mobile bấm **Báo cáo vi phạm**; test **Chặn người dùng** trên server staging/production. |
| **Companion / Free Release Mode & Thanh toán (Guideline 3.1.1 & 3.1.2)** | Cấm link/QR thanh toán ngoài cho nội dung số (Guideline 3.1.1); cho phép **Companion/Reader** + **Restore Purchases** hoặc Apple IAP | Bắt buộc Play Billing cho nội dung số bán trong app | **PASS (In-code — Companion Mode)** | `EXPO_PUBLIC_NATIVE_IAP_ENABLED="false"` trong `eas.json`. Toàn bộ VietQR/Zalo/nút nâng cấp trả phí/ô nhập mã kích hoạt đã được ẩn/chặn an toàn trên iOS & Android native (`DewAiPlanCard`, `QuickAiPopupModal`, `DailyPracticeScreen`, `SupportEntryScreen`, `LoginScreen`, `FeatureScreens`, `ParityScreens`, `SubscriptionRenew`, `StudentCoursesScreen`, `CoursePaymentModal`, `DewCourseEnrollmentModal`). **Khôi phục giao dịch mua** đang hoạt động; thông báo tự động gia hạn chuẩn Apple 3.1.2 + liên kết Terms/Privacy đã gắn sẵn trong `CoursePaymentModal.tsx` để sẵn sàng cho Giai đoạn 2. |
| **Brand Hygiene, Copywriting & UX Polish (P0 + P1)** | Không chứa copy cờ bạc, lộ dev/env, lỗi thương hiệu hay giao diện thiếu chuyên nghiệp | Không chứa nội dung gây hiểu lầm, biểu tượng thô hoặc luồng đăng ký rườm rà | **PASS (Automated 12/12 + 61/61 + 29/29)** | Đồng nhất thương hiệu **GiaSuTinHoc24h** & Hotline **0984 623 486**; loại bỏ lộ dev/SMTP/Rickroll/từ ngữ cá cược; bỏ ô **Tuổi** & tab 50/50 Học viên/Giảng viên ở màn hình Đăng nhập; đồng bộ icon vector Lucide, phản hồi 3D/haptics/confetti kiểu Duolingo. |
| **Đăng nhập Xét duyệt (App Review Account)** | Bắt buộc cung cấp tài khoản demo còn hạn cho **Học viên** & **Giảng viên** | Bắt buộc cung cấp **App Access** credentials cho Play Reviewer | **BLOCKED (Thủ công)** | Chạy `node scripts/seed_store_review_accounts.js` trên VPS production/review để tạo 1 tài khoản Học viên + 1 tài khoản Giảng viên sạch; điền vào **App Review Information**. |
| **Push Notifications (APNs & FCM)** | Cần APNs Auth Key (`.p8`) trên EAS | Cần Firebase Service Account / `google-services.json` trên EAS | **BLOCKED (Thủ công)** | Chạy `eas credentials`, upload APNs key + `google-services.json`, sau đó test thực tế trên 2 máy thật (Foreground, Background, Killed). |
| **Deep Link Verification (Universal / App Links)** | Cần file `/.well-known/apple-app-site-association` trên domain | Cần file `/.well-known/assetlinks.json` trên domain | **BLOCKED (Domain)** | Cấu hình 2 tệp xác minh tên miền chứa App ID (`TeamID.bundleId`) & SHA-256 certificate fingerprint trên reverse proxy của `dashboard.giasutinhoc24h.com` và `giasutinhoc24h.com`. |
| **Expo Package Consistency** | `expo-doctor` | `expo-doctor` | **PARTIAL** | Chạy `npx expo install --check` trong `thang-tin-hoc-mobile` để khớp phiên bản patch/minor của SDK 58; kiểm tra `react-native-webrtc` trên New Architecture. |
| **Store Assets & Screenshots** | Icon 1024×1024 (không alpha), Screenshots iPhone 6.9"/6.5" (`supportsTablet: false` → không bắt buộc iPad) | Icon 512×512, Feature Graphic 1024×500, Screenshots Phone/Tablet | **PARTIAL (Icons READY / Screenshots & Binaries STALE)** | **Icons & Feature Graphic đã đạt chuẩn (RGB không alpha):** `thang-tin-hoc-mobile/assets/icon.png` (1024×1024), `store-assets/google-play-icon-512x512.png` (512×512), `store-assets/google-play-feature-graphic-1024x500.png` (1024×500). **CẢNH BÁO:** File `store-assets/giasutinhoc24h-v1.0.0-vc2.aab` và bộ ảnh cũ `store-assets/screenshots/*` được tạo *trước* đợt P0+P1 — **KHÔNG dùng để nộp**; bắt buộc build mới `.aab`/`.ipa` và chụp lại bộ ảnh màn hình mới. |

---

## 2. Danh sách Quyền Thiết bị & Giải thích cho Apple / Google Review

| Quyền (`app.json`) | Nền tảng | Mục đích sử dụng thực tế trong app | Cách giải thích cho Reviewer |
|---|---|---|---|
| `NSFaceIDUsageDescription` / `USE_BIOMETRIC` / `USE_FINGERPRINT` | iOS & Android | Đăng nhập nhanh 1 chạm sau khi người dùng chủ động chọn lưu đăng nhập sinh trắc học | Chỉ kích hoạt khi người dùng tự nguyện bật lưu thông tin đăng nhập; dữ liệu xác thực được quản lý bởi SecureStore & Keychain/Keystore của hệ điều hành. |
| `NSMicrophoneUsageDescription` / `RECORD_AUDIO` / `MODIFY_AUDIO_SETTINGS` | iOS & Android | Gọi thoại WebRTC 1-1 trong lớp học / trao đổi học viên – giảng viên | Chỉ yêu cầu quyền khi người dùng bấm nút Gọi điện/Nghe máy; không thu âm nền (`enableBackgroundRecording: false`). |
| `photosPermission` / `cameraPermission` / `microphonePermission` (`expo-image-picker`) | iOS & Android | Đổi ảnh đại diện, chụp/chọn ảnh gửi tin nhắn học tập và nộp bài tập (`expo-image-picker` khai báo kèm `microphonePermission` trong `app.json` phục vụ các tác vụ thoại/gọi của app) | Chỉ hiển thị hộp thoại xin quyền ngay tại lúc người dùng chạm nút chọn ảnh/máy ảnh hoặc gọi thoại. |
| `POST_NOTIFICATIONS` (Android 13+) & Push APNs (iOS) | iOS & Android | Nhắc lịch học (24h/60m/15m), tin nhắn, bài tập mới, kết quả điểm danh & thông báo hệ thống | Không xin quyền ngay lúc mở app lần đầu (`requestPermission = false`); người dùng chủ động bật trong **Hồ sơ → Bật thông báo** hoặc **Cài đặt thông báo**. |

---

## 3. Biến môi trường & Khóa dịch vụ Chủ dự án cần cấu hình trước Build Release

### 3.1. Biến môi trường Backend (`.env` Server Production)
- `MOBILE_MULTI_SESSION_AUTH=true` (Bật luồng đăng nhập đa thiết bị chuẩn bảo mật cho mobile).
- Kiểm tra cấu hình SMTP / SMS OTP production đang hoạt động ổn định cho luồng quên mật khẩu & xác thực đăng ký (không để lộ `devOtp` trên production).
- **Khi kích hoạt Apple IAP / Google Play Billing thật ở Giai đoạn 2** (khi chuyển từ chế độ Companion sang bán trực tiếp trong app):
  - `MOBILE_STORE_BILLING_MODE=sandbox` (lúc test) → `production` (khi phát hành)
  - `APPLE_IAP_ISSUER_ID=...`
  - `APPLE_IAP_KEY_ID=...`
  - `APPLE_IAP_PRIVATE_KEY=...`
  - `APPLE_BUNDLE_ID=com.giasutinhoc24h.app`
  - `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON=...`
  - `GOOGLE_PLAY_PACKAGE_NAME=com.giasutinhoc24h.app`
  - `MOBILE_BILLING_WEBHOOK_SECRET=...`

### 3.2. Biến môi trường Mobile (`thang-tin-hoc-mobile/eas.json` → `build.production.env`)
Tất cả **7 biến `EXPO_PUBLIC_*` production** đã được cấu hình sẵn và kiểm tra sạch trong `thang-tin-hoc-mobile/eas.json`:
- `EXPO_PUBLIC_MOBILE_API_BASE_URL="https://dashboard.giasutinhoc24h.com"`
- `EXPO_PUBLIC_WEB_BASE_URL="https://dashboard.giasutinhoc24h.com"`
- `EXPO_PUBLIC_PRIVACY_POLICY_URL="https://dashboard.giasutinhoc24h.com/privacy-policy"`
- `EXPO_PUBLIC_TERMS_OF_SERVICE_URL="https://dashboard.giasutinhoc24h.com/terms-of-service"`
- `EXPO_PUBLIC_DELETE_ACCOUNT_URL="https://dashboard.giasutinhoc24h.com/delete-account"`
- `EXPO_PUBLIC_EAS_PROJECT_ID="63dc6f6a-3364-4638-b926-79d5484efdee"`
- `EXPO_PUBLIC_NATIVE_IAP_ENABLED="false"` *(Giữ `false` cho bản v1.0.0 Companion; chỉ đổi sang `"true"` ở Giai đoạn 2 sau khi đã cấu hình SKU & secrets backend.)*

---

## 4. Hướng dẫn kiểm thử TestFlight (iOS) & Internal Testing (Google Play)

1. **Chuẩn bị trước build (không dùng lại `store-assets/giasutinhoc24h-v1.0.0-vc2.aab` cũ):**
   ```bash
   cd thang-tin-hoc-mobile
   npx expo install --check
   npm install --package-lock-only
   npx eas login
   npx eas credentials
   ```
2. **Build bản kiểm thử nội bộ & Store mới sau P0 + P1:**
   - **Android Internal Testing (AAB):** `npx eas build --platform android --profile production`
     - Tải tệp `.aab` mới lên **Google Play Console → Testing → Internal testing**.
     - Thêm Gmail người kiểm thử, tải ứng dụng qua link Play Store (không cài APK ngoài để test đúng App Signing + Push + Play Billing).
   - **iOS TestFlight (IPA):** `npx eas build --platform ios --profile production`
     - Nộp bản build lên TestFlight (`npx eas submit --platform ios --latest`).
     - Mời tester nội bộ cài qua app TestFlight trên iPhone thật.
3. **Kịch bản nghiệm thu bắt buộc trên 2 máy thật trước khi bấm Submit for Review:**
   - **(a) Đăng nhập gọn sau P1:** Màn hình mở đầu hiển thị mặc định form **Học viên** (không còn tab 50/50 ở trên, không còn ô **Tuổi** khi đăng ký). Chạm liên kết **"Đăng nhập dành cho Giảng viên"** ở cuối màn hình để đăng nhập tài khoản Giảng viên.
   - **(b) Nhiệm vụ hôm nay & Hiệu ứng Duolingo:** Hoàn thành nhiệm vụ trong ngày → bấm nhận XP thật → kiểm tra cộng điểm XP từ backend, hiệu ứng nút 3D spring, haptics, confetti, streak modal & âm thanh.
   - **(c) Companion Mode sạch 100%:** Duyệt qua toàn bộ AI Plan, Luyện tập, Khóa học, Học phí và Hỗ trợ để xác nhận **không xuất hiện** VietQR, link thanh toán ngoài, ô nhập mã kích hoạt hay nút mua trả phí trên iOS/Android native.
   - **(d) Push Notification & Chat UGC:** Thử Push ở 3 trạng thái (Foreground, Background, Terminated — chạm thông báo phải nhảy đúng màn hình đích); thử **Bật/tắt từng loại thông báo** và đối chiếu badge Web/Mobile; thử **Báo cáo vi phạm** (Admin Web thấy thông báo), **Chặn người dùng** rồi **Bỏ chặn**.
   - **(e) Khôi phục giao dịch mua (Restore Purchases):** Thử nút **Khôi phục giao dịch mua** trên tab Học phí & Hồ sơ.
   - **(f) Xóa tài khoản vĩnh viễn:** Tạo 1 tài khoản phụ → vào *Hồ sơ → Xóa tài khoản vĩnh viễn* và xác nhận phiên bị thu hồi, không đăng nhập lại được bằng tài khoản đó.
