# Upload và tải file

## Tải xuống

`/uploads` đi qua `uploadsAuthMiddleware` rồi `express.static`. Path có `..` không được coi là public.

Public không cần đăng nhập: logo, favicon, popup, images, avatars, invoice logo, feed, blog, center-info. Ảnh đại diện và ảnh tin cố ý public vì thẻ img không gửi Bearer.

File còn lại cần JWT. JWT được phép nằm trên query `access_token` (SEC-QUERY-001).

Một nhánh đọc thêm `FileAsset` và quyền hội thoại (`canAccessDirectConversation`). Chưa thử đoán URL thư mục `messages`. **NOT TESTED**.

## Tải lên

`routes/settingsRoutes.js` có multer cho logo, favicon, âm thanh phòng thi, tài liệu đào tạo. Filter theo MIME và phần mở rộng do client khai. MIME khai báo không phải magic-byte. Chưa thấy quét malware.

File nằm trong thư mục `uploads` cạnh app, không phải thư mục thực thi route. Vẫn cùng máy chủ.

Giới hạn dung lượng từng uploader (`LIMIT_FILE_SIZE`). Chưa đo số file mỗi phút.

## Khắc phục khi được duyệt

Kiểm tra magic byte với ảnh và pdf. Bỏ JWT trên query. Giữ avatar public nếu sản phẩm cần thẻ img, chấp nhận ảnh đại diện không bí mật.
