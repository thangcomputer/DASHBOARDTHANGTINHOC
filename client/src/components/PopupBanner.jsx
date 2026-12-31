/**
 * PopupBanner.jsx
 *
 * Popup thông báo/quảng cáo hiện sau khi đăng nhập.
 * - Gọi API /api/settings/popup để lấy config
 * - Kiểm tra role match
 * - Máy chủ đã lọc thời gian, đối tượng và nơi hiển thị; có thể kèm link khi bấm ảnh
 * - Dùng localStorage để chỉ hiện 1 lần/ngày cho mỗi nội dung
 * - Đợi các overlay ưu tiên hơn (đổi MK, chào mừng, học phí…) đóng xong mới hiện
 */

import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import api, { resolveMediaUrl } from '../services/api';
import {
  setLoginOverlay,
  setLoginOverlayCheckPending,
  hasBlockingLoginOverlay,
  subscribeLoginOverlays,
} from '../utils/loginOverlayGate';

const SEEN_KEY = 'cms_popup_seen_';

function seenStamp(version) {
  return `${new Date().toISOString().slice(0, 10)}_${version || ''}`;
}

export default function PopupBanner({ role }) {
  const [popup, setPopup] = useState(null);
  const [visible, setVisible] = useState(false);
  const ownId = `popup-banner-${role}`;
  const pendingId = `${ownId}-pending`;
  const checkPendingId = `${ownId}-checking`;
  const closedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoginOverlayCheckPending(checkPendingId, true);
    api.settings.getPopup()
      .then((res) => {
        if (cancelled || !res.success) return;
        const { isActive, targetRole, title, content, imageUrl, linkUrl, linkLabel, version } = res.data || {};

        if (!isActive) return;
        if (targetRole !== 'all' && targetRole !== role) return;
        if (!title && !content && !imageUrl) return;

        if (localStorage.getItem(SEEN_KEY + role) === seenStamp(version)) return;

        setPopup({ title, content, imageUrl, linkLabel, version, linkUrl: /^https:\/\//i.test(linkUrl || '') ? linkUrl : '' });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoginOverlayCheckPending(checkPendingId, false);
      });

    return () => {
      cancelled = true;
      setLoginOverlayCheckPending(checkPendingId, false);
    };
  }, [role, checkPendingId]);

  // Giữ chỗ trong hàng đợi khi đã có nội dung nhưng chưa được phép hiện
  useEffect(() => {
    const hold = Boolean(popup) && !visible && !closedRef.current;
    setLoginOverlay(pendingId, hold);
    return () => setLoginOverlay(pendingId, false);
  }, [popup, visible, pendingId]);

  // Chỉ hiện khi không còn overlay ưu tiên hơn
  useEffect(() => {
    if (!popup || closedRef.current || visible) return undefined;

    const tryShow = () => {
      if (closedRef.current || visible) return;
      if (hasBlockingLoginOverlay([ownId, pendingId])) return;
      setVisible(true);
    };

    tryShow();
    return subscribeLoginOverlays(tryShow);
  }, [popup, visible, ownId, pendingId]);

  const handleClose = () => {
    closedRef.current = true;
    localStorage.setItem(SEEN_KEY + role, seenStamp(popup?.version));
    setVisible(false);
    setLoginOverlay(pendingId, false);
  };

  // Ảnh không tải được: vẫn hiện phần chữ, không có chữ thì ẩn hẳn (chưa tính là đã xem).
  const handleImageError = () => {
    if (popup?.title || popup?.content) setPopup({ ...popup, imageUrl: '' });
    else {
      setPopup(null);
      setVisible(false);
    }
  };

  useEffect(() => {
    setLoginOverlay(ownId, visible);
    return () => setLoginOverlay(ownId, false);
  }, [visible, ownId]);

  if (!visible || !popup) return null;

  const image = popup.imageUrl ? (
    <img
      src={resolveMediaUrl(popup.imageUrl) || popup.imageUrl}
      alt={popup.title || 'Thông báo'}
      className="block mx-auto max-w-full w-auto"
      style={{ maxHeight: 'min(62vh, 600px)' }}
      onError={handleImageError}
    />
  ) : null;
  const linkProps = { href: popup.linkUrl, target: '_blank', rel: 'noopener noreferrer', onClick: handleClose };

  return createPortal(
    <div
      className="fixed inset-0 z-[9200] flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.65)' }}
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
      role="presentation"
    >
      <div
        className="relative bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-300"
        style={{ maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        role="dialog"
        aria-modal="true"
        aria-label={popup.title || 'Thông báo'}
      >
        <button aria-label="Đóng"
          type="button"
          onClick={handleClose}
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center transition shadow-lg"
          title="Đóng thông báo"
        >
          <X size={18} strokeWidth={2.5} />
        </button>

        {image && (
          <div className="w-full flex-shrink-0 bg-slate-50">
            {popup.linkUrl ? <a {...linkProps} aria-label={popup.linkLabel || 'Xem chi tiết'}>{image}</a> : image}
          </div>
        )}

        {(popup.title || popup.content) && (
          <div className="p-6 flex-1 overflow-y-auto">
            {popup.title && (
              <h2 className="text-xl font-black text-gray-900 mb-3 leading-tight">
                {popup.title}
              </h2>
            )}
            {popup.content && (
              <p className="text-gray-600 text-sm leading-relaxed whitespace-pre-wrap">
                {popup.content}
              </p>
            )}
          </div>
        )}

        <div className={`px-6 pb-5 flex-shrink-0 space-y-2 ${popup.title || popup.content ? 'pt-2' : 'pt-4'}`}>
          {popup.linkUrl ? (
            <a
              {...linkProps}
              className="block w-full py-3 bg-red-600 !text-white text-center font-bold rounded-2xl hover:bg-red-700 transition"
            >
              {popup.linkLabel || 'Xem chi tiết'}
            </a>
          ) : null}
          <button
            type="button"
            onClick={handleClose}
            className={`w-full py-3 font-bold rounded-2xl transition ${popup.linkUrl
              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              : 'bg-red-600 text-white hover:bg-red-700'}`}
          >
            {popup.linkUrl ? 'Đóng' : 'Đã hiểu, đóng thông báo'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
