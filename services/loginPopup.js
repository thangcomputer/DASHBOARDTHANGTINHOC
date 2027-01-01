'use strict';

/**
 * Popup sau đăng nhập (web + app). Máy chủ quyết định ai thấy, nên bản app cũ cũng theo đúng lịch và đối tượng.
 * Chính sách App Store / Google Play: nội dung bán hàng không gửi xuống app, link phải là https và không tải file cài đặt.
 */
const crypto = require('crypto');
const { isMessagingLimitedToSupport } = require('./freePortal');

const TARGETS = ['all', 'student', 'student_free', 'student_dewskill', 'student_center', 'teacher', 'staff'];
const PLATFORMS = ['all', 'web', 'app'];
const PURPOSES = ['info', 'sale'];
const POPUP_FIELDS = [
  'popupIsActive', 'popupTitle', 'popupContent', 'popupImageUrl', 'popupTargetRole',
  'popupStartAt', 'popupEndAt', 'popupLinkUrl', 'popupLinkLabel', 'popupPlatform', 'popupPurpose',
];

function normalizePopupLink(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password) return null;
  if (/\.(apk|aab|ipa|exe|msi|dmg)$/i.test(url.pathname)) return null;
  return url.href.slice(0, 1000);
}

function parseDate(raw) {
  if (raw === null || raw === '') return null;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Lọc và kiểm tra các trường popup trong body. Trả { updates } hoặc { error }. */
function buildPopupUpdates(body = {}, current = {}) {
  const updates = {};
  for (const key of POPUP_FIELDS) {
    if (body[key] !== undefined) updates[key] = body[key];
  }
  if (updates.popupTargetRole !== undefined && !TARGETS.includes(updates.popupTargetRole)) return { error: 'Đối tượng popup không hợp lệ' };
  if (updates.popupPlatform !== undefined && !PLATFORMS.includes(updates.popupPlatform)) return { error: 'Nơi hiển thị popup không hợp lệ' };
  if (updates.popupPurpose !== undefined && !PURPOSES.includes(updates.popupPurpose)) return { error: 'Loại nội dung popup không hợp lệ' };
  if (updates.popupLinkUrl !== undefined) {
    const link = normalizePopupLink(updates.popupLinkUrl);
    if (link === null) return { error: 'Link popup phải bắt đầu bằng https:// và không trỏ tới file cài đặt' };
    updates.popupLinkUrl = link;
  }
  if (updates.popupLinkLabel !== undefined) updates.popupLinkLabel = String(updates.popupLinkLabel || '').trim().slice(0, 40);
  for (const key of ['popupStartAt', 'popupEndAt']) {
    if (updates[key] === undefined) continue;
    updates[key] = parseDate(updates[key]);
    if (updates[key] === undefined) return { error: 'Thời gian hiển thị popup không hợp lệ' };
  }
  const start = updates.popupStartAt !== undefined ? updates.popupStartAt : current.popupStartAt;
  const end = updates.popupEndAt !== undefined ? updates.popupEndAt : current.popupEndAt;
  if (('popupStartAt' in updates || 'popupEndAt' in updates) && start && end && new Date(end) <= new Date(start)) {
    return { error: 'Thời gian kết thúc phải sau thời gian bắt đầu' };
  }
  return { updates };
}

async function matchesTarget(target, user) {
  if (target === 'all') return true;
  const role = String(user?.role || '').toLowerCase();
  if (!target.startsWith('student')) return role === target;
  if (role !== 'student') return false;
  if (target === 'student') return true;
  const isDewskill = user.freePortal === true || user.accountType === 'dewskill';
  if (target === 'student_center') return !isDewskill;
  if (target === 'student_dewskill') return isDewskill;
  return isMessagingLimitedToSupport({ ...user, _id: user._id || user.id });
}

const HIDDEN = Object.freeze({ isActive: false, title: '', content: '', imageUrl: '', targetRole: 'all', linkUrl: '', linkLabel: '', version: '' });

async function resolveLoginPopup(settings, user, { isApp = false, now = new Date() } = {}) {
  if (!settings?.popupIsActive) return HIDDEN;
  const { popupStartAt: start, popupEndAt: end } = settings;
  if (start && now < new Date(start)) return HIDDEN;
  if (end && now >= new Date(end)) return HIDDEN;
  const platform = settings.popupPlatform || 'all';
  if (platform === (isApp ? 'web' : 'app')) return HIDDEN;
  if (isApp && settings.popupPurpose === 'sale') return HIDDEN;
  if (!await matchesTarget(settings.popupTargetRole || 'all', user)) return HIDDEN;

  const popup = {
    isActive: true,
    title: settings.popupTitle || '',
    content: settings.popupContent || '',
    imageUrl: settings.popupImageUrl || '',
    // Đã lọc đối tượng ở trên; bản web/app cũ vẫn so sánh trường này nên trả 'all'.
    targetRole: 'all',
    linkUrl: normalizePopupLink(settings.popupLinkUrl) || '',
    linkLabel: settings.popupLinkLabel || '',
  };
  const version = crypto.createHash('sha1')
    .update(JSON.stringify([popup, start || '', end || '']))
    .digest('hex').slice(0, 10);
  return { ...popup, version };
}

module.exports = { POPUP_FIELDS, buildPopupUpdates, resolveLoginPopup, normalizePopupLink };
