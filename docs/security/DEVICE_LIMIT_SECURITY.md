# Giới hạn hai thiết bị

## Quy tắc trong mã

`decideRegisteredDeviceAccess` (`services/registeredDeviceService.js`):

- Đúng `deviceKey` và proof khớp secret thì cho vào lại.
- Proof sai thì `DEVICE_PROOF_INVALID`.
- Đã có 2 bản ghi chưa revoke và key mới thì `DEVICE_NOT_REGISTERED_LIMIT_REACHED`.
- Logout không xóa bản ghi. Hết hạn token không xóa bản ghi.

Secret lưu `secretHash` (SHA-256), so sánh `timingSafeEqual`. Có lịch sử tối đa 15 hash. Model `RegisteredDevice`: `deviceKey`, `platform`, slot.

Thông báo hiện tại:

“Tài khoản này đã được đăng ký trên 2 thiết bị cố định. Bạn không thể đăng nhập bằng thiết bị khác. Vui lòng liên hệ trung tâm nếu cần thay đổi thiết bị.”

Câu chữ khác câu được yêu cầu trong đề bài. Nội dung không liệt kê thiết bị đang gắn. Mức LOW về nội dung thông báo.

## Nhận diện

Không chỉ User-Agent. Cần device key và secret. `samePhysicalWebDevice` cho phép trình duyệt khác trên cùng máy web nếu cùng họ hệ điều hành và cùng `deviceKey`. App native không được nới như web. IP không phải chìa khóa.

Đổi Wi-Fi không tạo thiết bị mới nếu key và secret còn. Đổi máy là key mới và bị chặn khi đã đủ 2 slot.

## Khoảng trống

SEC-DEVICE-002: middleware xác thực mỗi request không kiểm device. Token bị chép sang máy thứ ba vẫn gọi API được cho đến khi hết hạn.

Chưa chạy các tình huống: hai máy, máy thứ ba, xóa cookie, cài lại app, thu hồi bởi admin. Những mục này **NOT TESTED** trong đợt này. Logic thuần `decideRegisteredDeviceAccess` có thể test không cần database; chưa chạy file test hôm nay.

Admin có màn thiết bị. Chưa mở lại để xem nhật ký thu hồi.

## Khôi phục

Slot chỉ nên đổi khi admin revoke. Chưa đọc hết route reset thiết bị để xác nhận mọi nhánh đều ghi audit. Để **NOT TESTED** phần UI reset.
