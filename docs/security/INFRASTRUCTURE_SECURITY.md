# Hạ tầng

Mã không chứng minh WAF, CDN, hay Cloudflare. Không thấy cấu hình chặn origin trong repo. Không kết luận hệ thống chống DDoS.

Những gì process tự làm:

- Rate limit RAM khi production.
- Body 10mb.
- Helmet một phần.
- Timeout của Node mặc định, chưa thấy slowloris middleware riêng.
- `/healthz` mở cho probe.

Mongo, Redis, cổng public, TLS, firewall: **NOT TESTED** trên máy khách. Lần làm việc trước API test nối `127.0.0.1:27018`. Đó là máy dev, không phải bằng chứng server khách.

Đề xuất khi có duyệt vận hành, không sửa trong repo hôm nay:

- TLS và một reverse proxy.
- Rate limit ở proxy cộng với Redis ở app nếu có hơn một Node.
- Mongo chỉ nghe mạng private, user app không phải root.
- Không public cổng Node ra internet nếu đã có proxy.

Chi phí tối thiểu nếu đang một VPS: thời gian cấu hình firewall và backup off-site. Cloudflare free giúp ẩn IP và chặn flood cơ bản khi origin không bị trỏ thẳng. Chưa biết hạ tầng hiện tại nên không báo giá.
