export const LOGIN_OVERLAY_EVENT = 'cms:login-overlay';

/** id → đang mở (module-level để PopupBanner / LoginInbox cùng đọc). */
const activeOverlays = new Map();
/** id → kiểm tra bất đồng bộ đầu phiên chưa quyết định (tránh giọng nói phát trước khi popup hiện). */
const pendingOverlayChecks = new Map();

function emit(id, open) {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(LOGIN_OVERLAY_EVENT, {
      detail: { id: String(id), open: Boolean(open) },
    }));
  } catch { /* ignore */ }
}

/** Overlay đăng nhập đang mở - popup tin/lịch / QC đợi xong mới hiện. */
export function setLoginOverlay(id, open) {
  if (!id) return;
  const key = String(id);
  if (open) activeOverlays.set(key, true);
  else activeOverlays.delete(key);
  emit(key, open);
}

/** Đánh dấu một kiểm tra popup đầu phiên đang chạy (chỉ chặn giọng nói/nhân vật chào, không khóa chéo các popup khác). */
export function setLoginOverlayCheckPending(id, pending) {
  if (!id) return;
  const key = String(id);
  if (pending) pendingOverlayChecks.set(key, true);
  else pendingOverlayChecks.delete(key);
  emit(`pending:${key}`, pending);
}

export function getActiveLoginOverlayIds() {
  return Array.from(activeOverlays.keys());
}

export function getPendingLoginOverlayCheckIds() {
  return Array.from(pendingOverlayChecks.keys());
}

/** Có overlay đang chặn không? (bỏ qua exceptIds - vd. chính PopupBanner). */
export function hasBlockingLoginOverlay(exceptIds = []) {
  const except = new Set((exceptIds || []).map(String).filter(Boolean));
  for (const id of activeOverlays.keys()) {
    if (!except.has(id)) return true;
  }
  return false;
}

export function hasVisibleAriaModal() {
  if (typeof document === 'undefined') return false;
  try {
    const modals = document.querySelectorAll('[aria-modal="true"]');
    for (const el of modals) {
      if (!(el instanceof Element)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) return true;
    }
  } catch { /* ignore */ }
  return false;
}

export function hasAnyBlockingStartupOverlay() {
  return activeOverlays.size > 0 || pendingOverlayChecks.size > 0 || hasVisibleAriaModal();
}

export function subscribeLoginOverlays(onChange) {
  if (typeof window === 'undefined') return () => { };
  const handler = () => {
    try { onChange(getActiveLoginOverlayIds()); } catch { /* ignore */ }
  };
  window.addEventListener(LOGIN_OVERLAY_EVENT, handler);
  return () => window.removeEventListener(LOGIN_OVERLAY_EVENT, handler);
}
