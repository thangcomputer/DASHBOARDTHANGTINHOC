export const POPUP_FIELDS = [
  'popupIsActive', 'popupTitle', 'popupContent', 'popupImageUrl', 'popupTargetRole',
  'popupStartAt', 'popupEndAt', 'popupLinkUrl', 'popupLinkLabel', 'popupPlatform', 'popupPurpose',
];

export const POPUP_IMAGE_HINT = 'Nên dùng 1080 × 1350 px (dọc 4:5) hoặc 1080 × 1080 px (vuông). JPG, PNG, WEBP, GIF; tối đa 5 MB, tốt nhất dưới 1 MB. Ảnh hiện trọn vẹn, không bị cắt.';

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Giá trị cho ô datetime-local, luôn theo giờ Việt Nam. */
export function toVietnamInput(value) {
  const time = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(time) ? '' : new Date(time + VN_OFFSET_MS).toISOString().slice(0, 16);
}

export function fromVietnamInput(value) {
  return value ? new Date(`${value}:00+07:00`).toISOString() : null;
}

function formatVietnam(value) {
  return new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric',
  });
}

export function popupStatusText(settings, now = Date.now()) {
  if (!settings.popupIsActive) return 'Đang tắt - không hiện khi đăng nhập';
  const { popupStartAt: start, popupEndAt: end } = settings;
  if (end && new Date(end).getTime() <= now) return `Đã hết hạn lúc ${formatVietnam(end)}`;
  if (start && new Date(start).getTime() > now) return `Đã hẹn giờ - bắt đầu hiện từ ${formatVietnam(start)}`;
  if (end) return `Đang hiện khi đăng nhập, đến ${formatVietnam(end)}`;
  return 'Đang bật - hiện khi đăng nhập theo đối tượng đã chọn';
}

const SALE_WORDS = /giảm giá|khuyến mãi|ưu đãi|chuyển khoản|thanh toán|mua ngay|mua khóa|mua gói|nâng cấp|đăng ký (gói|khóa)|\d+\s?(k|đ|vnđ|%)(?![\p{L}\d])/iu;

/** Nội dung nghe giống bán hàng nhưng đang được gửi xuống app. */
export function looksLikeSaleOnApp(settings) {
  if (settings.popupPlatform === 'web' || settings.popupPurpose === 'sale') return false;
  return SALE_WORDS.test([settings.popupTitle, settings.popupContent, settings.popupLinkLabel].join(' '));
}
