# Danh sách lỗi

Mỗi mục có bằng chứng mã hoặc một lần nhìn UI. Không có mục nào dựa trên tên thư mục.

## SYS-ISO-001

- Module: học viên
- Thương hiệu: cả hai
- Vai trò: admin, API
- Mô tả: GiaSuTinHoc24h được nhận bởi `accountType === 'dewskill'` hoặc `freePortal === true`. Hai cờ lệch nhau thì một API nhận, API kia loại.
- Tái hiện: đọc `routes/dailyPracticeRoutes.js`, `services/giaSuTinHoc24hClassService.js`, `routes/analyticsRoutes.js`.
- Thực tế: điều kiện OR hoặc loại cả hai field tùy API.
- Mong muốn: một hàm `isGiaSuTinHoc24hStudent(doc)` dùng everywhere, dữ liệu hai field không mâu thuẫn.
- Gốc: hai đợt sản phẩm cùng ghi nhận cổng miễn phí.
- Mức: P1
- Khắc phục: thống nhất helper, rồi đối soát bản sao database. Chưa sửa.
- File: `models/Student.js`, các route đã nêu
- Trạng thái: phát hiện bằng đọc mã

## SYS-SUB-001

- Module: gói hạn
- Thương hiệu: cả hai
- Vai trò: học viên cũ
- Mô tả: thiếu `subscription` được comment là vĩnh viễn.
- Tái hiện: `models/Student.js` khoảng 351–361.
- Thực tế: hồ sơ cũ không hết hạn.
- Mong muốn: chỉ hồ sơ được cấp lifetime mới lifetime.
- Gốc: tương thích dữ liệu cũ.
- Mức: P1 nếu dữ liệu thật thiếu field hàng loạt; chưa đếm được vì không đọc production.
- Khắc phục: đếm trên bản sao. Không backfill production khi chưa duyệt.
- File: `models/Student.js`
- Trạng thái: chưa đếm dữ liệu

## SYS-DS-001

- Module: theme trung tâm
- Thương hiệu: Thắng Tin Học
- Vai trò: mọi màn dùng `index.css`
- Mô tả: token gốc là emerald, một số rule vẫn cam `#f97316`.
- Tái hiện: `client/src/index.css` dòng token `--brand-500` và khoảng dòng 3069, 5487.
- Thực tế: hai sắc cùng hệ trung tâm.
- Mong muốn: một bảng màu trung tâm, GiaSuTinHoc24h giữ xanh lá riêng.
- Gốc: nhiều đợt UI.
- Mức: P2
- Khắc phục: gom accent trung tâm về token, không đụng theme GiaSuTinHoc24h.
- File: `client/src/index.css`
- Trạng thái: đọc CSS, chưa rà hết class Tailwind lẻ

## SYS-DS-002

- Module: chữ GiaSuTinHoc24h
- Thương hiệu: GiaSuTinHoc24h
- Vai trò: học viên theme dewskill
- Mô tả: `--font-size-lg` và `--font-size-xl` cùng 20px.
- Tái hiện: `client/src/styles/giasutinhoc24h-tokens.css` khoảng 39–50.
- Thực tế: hai bậc tiêu đề trùng cỡ.
- Mong muốn: xl lớn hơn lg.
- Gốc: scale 6 bậc bị map đè lên thang 7 biến.
- Mức: P3
- Khắc phục: tách biến. Chưa sửa.
- File: `giasutinhoc24h-tokens.css`
- Trạng thái: đọc CSS

## SYS-RSP-001

- Module: Admin luyện tập tự do
- Thương hiệu: trung tâm
- Vai trò: admin
- Mô tả: dock mobile che nút Soạn.
- Tái hiện: 2026-11-29, `http://localhost:5175/admin#lesson-practice`, cửa sổ hẹp, bấm Soạn bị `cms-mobile-bottom-nav` chặn. Ở 1440×900 thì bấm được.
- Thực tế: không bấm được khi nút nằm dưới dock.
- Mong muốn: hàng thao tác cuối cuộn lên trên dock.
- Gốc: padding đáy chưa đủ với vị trí nút trong list, hoặc vùng không cuộn.
- Mức: P2
- Khắc phục: tăng padding vùng cuộn hoặc đưa cụm Soạn lên. Chưa sửa.
- File: `DashboardLayout.jsx`, màn lesson practice
- Trạng thái: đã nhìn thấy một lần

## SYS-CRS-001

- Module: khóa học
- Thương hiệu: trung tâm
- Vai trò: admin, học viên
- Mô tả: giá, video giảng viên và bài học viên là ba kho. Khóa published có thể trống nội dung.
- Tái hiện: database test, khóa “Lập trình test” vẫn 0 chương, 0 video sau khi khóa văn phòng đã đủ. Cảnh báo trên Giá và dàn ý còn 1 khóa.
- Thực tế: xuất bản không bị chặn. Đúng quyết định sản phẩm hiện tại.
- Mong muốn: giữ không chặn, nhưng admin không phải nhớ ba màn. Bảng Khóa học đã làm một phần.
- Gốc: schema Course không chứa video.
- Mức: P2 vận hành
- Khắc phục: chỉ sau khi duyệt mới gộp hoặc siết publish.
- File: `models/Course.js`, `AdminCourseHub.jsx`, `SystemSettings.trainingRawData`, `LessonUnit`
- Trạng thái: đã thấy trên UI test

## SYS-ARCH-001

- Module: cấu trúc repo
- Thương hiệu: cả hệ
- Vai trò: người sửa mã
- Mô tả: `modules/**` trùng model với `models/**` nhưng `server.js` không mount `modules`.
- Tái hiện: tìm `require('./modules/` trong `server.js` không có kết quả.
- Thực tế: sửa file trong `modules` không đổi API đang chạy.
- Mong muốn: một cây model.
- Gốc: cắt CQRS dở.
- Mức: P2 bảo trì
- Khắc phục: không xóa hàng loạt. Ghi trong hướng dẫn là cây nào sống. Đã có trong tài liệu kiến trúc trước.
- File: `server.js`, `modules/`
- Trạng thái: đọc mã

## SYS-SEC-001

- Module: đăng nhập admin
- Thương hiệu: cả hệ
- Vai trò: admin
- Mô tả: ngoài production, API captcha có thể trả đáp án trong JSON.
- Tái hiện: đã dùng để đăng nhập admin trên database test.
- Thực tế: tiện cho dev, nguy hiểm nếu server public không đặt production.
- Mong muốn: process khách chỉ chạy `NODE_ENV=production`.
- Gốc: hỗ trợ dev.
- Mức: P1 vận hành
- Khắc phục: kiểm tra env server đang phục vụ khách. Không tắt cơ chế dev trong repo khi chưa duyệt.
- File: `routes/authRoutes.js`
- Trạng thái: đã thấy trên môi trường test

## SYS-DOC-001

- Module: tin nhắn
- Thương hiệu: cả hai
- Vai trò: người đọc audit cũ
- Mô tả: `docs/MESSAGING_CONTACT_ASSIGNMENT_RULES.md` vẫn mô tả SUPPORT `Student.find({})`. Service danh bạ hiện không còn lệnh đó.
- Tái hiện: grep `Student.find({})` trong `messagingContactsService.js` không khớp.
- Thực tế: báo cáo cũ không còn là ảnh của file service.
- Mong muốn: đối chiếu lại báo cáo tin nhắn với service hiện tại trước khi sửa danh bạ.
- Gốc: mã đã đổi sau báo cáo.
- Mức: P2 tài liệu
- Khắc phục: viết lại mục danh bạ từ `listDiscoverableContacts`. Chưa sửa file cũ trong đợt này.
- File: `services/messagingContactsService.js`, `docs/MESSAGING_CONTACT_ASSIGNMENT_RULES.md`
- Trạng thái: đọc mã

Không ghi lỗi tài chính P0. Chưa có số liệu lệch trên dữ liệu thật.
