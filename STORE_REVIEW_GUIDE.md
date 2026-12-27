# Store Review Guide

This guide intentionally contains no passwords or private credentials. Run `node scripts/seed_store_review_accounts.js` on the production/review VPS to generate active reviewer accounts and never commit real credentials to this repository or app bundle.

## Release Mode (v1.0.0 — Companion / Free Mode)

- Native iOS and Android builds run in **Companion / Free Mode** (`EXPO_PUBLIC_NATIVE_IAP_ENABLED=false` in `thang-tin-hoc-mobile/eas.json`).
- There is **no in-app checkout**, **no external payment links**, **no VietQR transfer screens**, **no paid upgrade buttons**, and **no activation-code prompts** on native iOS/Android builds.
- Free trial lessons and daily practice are available immediately. Users can access courses already granted to their account and tap **"Khôi phục giao dịch mua"** (Restore Purchases) to resync entitlements.

## Sign-in

- The app supports two roles: **Student** and **Teacher**. Admin is not a supported mobile review role.
- **Student sign-in (default screen):** The app opens directly to the standard Student sign-in form (Phone/Email + Password; no social login, no age input box on registration).
- **Teacher sign-in:** Tap the discreet **"Đăng nhập dành cho Giảng viên"** footer link at the bottom of the Sign-in screen.
- **Review accounts:** Provisioned securely via `node scripts/seed_store_review_accounts.js` on the review/production server and supplied in App Store Connect → App Review Information and Google Play Console → App Access.

## Student Review Flow

After signing in with the Student review account, reviewers can verify:
- **Daily Practice (`Luyện tập hằng ngày`) & Daily Quests (`Nhiệm vụ hôm nay`):** Interactive questions with tactile 3D feedback, real backend XP claims, streak milestones, and progress bars.
- **Courses & Video Lessons:** Pre-granted sample courses, video playback, and study materials.
- **Schedule, Assignments & Notifications:** Upcoming class schedule, attendance status, assignments, and synchronized notification preferences.
- **AI Learning Assistant & Chat:** In-app study Q&A plus direct messaging/calling with the assigned Teacher review account.
- **Profile & Account Management:** Biometric quick-unlock opt-in, **Khôi phục giao dịch mua** (Restore Purchases), Legal links, and top-level **Xóa tài khoản vĩnh viễn** (In-app Account Deletion).

## Teacher Review Flow

After tapping **"Đăng nhập dành cho Giảng viên"** and signing in with the Teacher review account, reviewers can verify:
- Teacher dashboard, upcoming schedule, assigned students list, attendance actions, notifications, chat with the assigned Student review account, and profile management.

## Permission-dependent Features (On-Demand Only)

- **Notifications:** Requested only after the reviewer explicitly selects **"Bật thông báo trên thiết bị"** in Profile.
- **Photo library / Camera:** Requested only when the reviewer chooses an avatar image, sends a chat image, or submits an assignment photo.
- **Microphone:** Requested only when the reviewer initiates or answers an audio call in chat (no background audio recording).
- **Face ID / Biometrics:** Optional quick-unlock after explicit user opt-in.
- Reviewers may decline any optional permission; core sign-in and non-permission-dependent screens remain fully usable.

## Chat Safety & User-Generated Content (Guideline 1.2)

- Message, image, file, and call testing uses the paired Student and Teacher review accounts.
- **Reporting & Blocking are fully implemented end-to-end:** Direct chat messages provide **"Báo cáo vi phạm"** (immediately notifies admins in the backend) and two-way **"Chặn" / "Bỏ chặn"** (enforced server-side via `MESSAGING_USER_BLOCKED`).
- Push notification testing requires an installed EAS native build with APNs (`.p8`) and FCM (`google-services.json`) credentials configured via `eas credentials`.
- Standard push alerts do not provide continuous native VoIP ringing.

## In-App Account Deletion & Public Legal URLs (Guideline 5.1.1(v))

- **In-app Account Deletion (implemented end-to-end):** Available at top level in **Hồ sơ → Xóa tài khoản vĩnh viễn** (requires password confirmation and immediately revokes active sessions and side effects). Please avoid deleting the main reviewer credentials; create a temporary student account via registration to test self-deletion.
- **Web Account Deletion URL:** `https://dashboard.giasutinhoc24h.com/delete-account`
- **Privacy Policy URL:** `https://dashboard.giasutinhoc24h.com/privacy-policy`
- **Terms of Service URL:** `https://dashboard.giasutinhoc24h.com/terms-of-service`
- **Support Contact:** `support@giasutinhoc24h.com` | Hotline: `0984 623 486`
