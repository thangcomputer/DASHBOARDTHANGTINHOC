const activeMobileOverlays = new Set<string>();
const pendingMobileChecks = new Set<string>();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // ignore subscriber errors
    }
  });
}

export function setMobileOverlay(id: string, open: boolean): void {
  if (!id) return;
  const key = String(id);
  const had = activeMobileOverlays.has(key);
  if (open && !had) {
    activeMobileOverlays.add(key);
    notifyListeners();
  } else if (!open && had) {
    activeMobileOverlays.delete(key);
    notifyListeners();
  }
}

export function setMobileOverlayCheckPending(id: string, pending: boolean): void {
  if (!id) return;
  const key = String(id);
  const had = pendingMobileChecks.has(key);
  if (pending && !had) {
    pendingMobileChecks.add(key);
    notifyListeners();
  } else if (!pending && had) {
    pendingMobileChecks.delete(key);
    notifyListeners();
  }
}

export function isMobileOverlayOpen(id: string): boolean {
  return activeMobileOverlays.has(id);
}

export function hasAnyMobileOverlayOrCheck(): boolean {
  return activeMobileOverlays.size > 0 || pendingMobileChecks.size > 0;
}

/** Có popup nào khác đang mở không (bỏ qua chính mình). */
export function hasOtherMobileOverlay(ownId: string): boolean {
  return [...activeMobileOverlays].some((id) => id !== ownId);
}

export function subscribeMobileOverlays(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetMobileOverlayGate(): void {
  activeMobileOverlays.clear();
  pendingMobileChecks.clear();
  notifyListeners();
}
