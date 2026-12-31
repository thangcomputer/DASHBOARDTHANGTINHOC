'use strict';

/** Link phòng học chỉ được là địa chỉ web: chặn javascript:, data:, file:... vì học viên sẽ bấm mở trực tiếp. */
function isSafeMeetingLink(raw) {
  // eslint-disable-next-line no-control-regex
  const link = String(raw ?? '').replace(/[\u0000-\u0020]/g, '');
  if (!/^[a-z][a-z0-9+-]*:/i.test(link)) return true;
  return /^https?:\/\//i.test(link) || /^[a-z0-9-]+:\d/i.test(link);
}

const UNSAFE_MEETING_LINK_MESSAGE = 'Link phòng học phải bắt đầu bằng http:// hoặc https://';

module.exports = { isSafeMeetingLink, UNSAFE_MEETING_LINK_MESSAGE };
