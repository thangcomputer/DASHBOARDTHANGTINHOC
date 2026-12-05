import React, { useState, useCallback, useRef, useMemo } from 'react';
import { AlertCircle, CheckCircle2, Info, Sparkles, X } from 'lucide-react';
import { ToastContext } from './toastContext';
import { isDewSkillAccount } from './dewskillTheme';

// ═══════════════════════════════════════════════════════════════════════════════
// TOAST CONTEXT - Thông báo nổi toàn cục (không icon, card + typography + shadow)
// ═══════════════════════════════════════════════════════════════════════════════

/** Mỗi loại: thanh accent trái + nền + màu chữ (thiết kế SaaS, không emoji) */
const VARIANT = {
  success: {
    accent: '#059669',
    bg: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
    color: '#0f172a',
    ring: 'rgba(5, 150, 105, 0.12)',
  },
  error: {
    accent: '#dc2626',
    bg: 'linear-gradient(180deg, #fffefe 0%, #fef2f2 100%)',
    color: '#450a0a',
    ring: 'rgba(220, 38, 38, 0.12)',
  },
  warning: {
    accent: '#d97706',
    bg: 'linear-gradient(180deg, #fffefb 0%, #fffbeb 100%)',
    color: '#422006',
    ring: 'rgba(217, 119, 6, 0.15)',
  },
  info: {
    accent: '#2563eb',
    bg: 'linear-gradient(180deg, #ffffff 0%, #eff6ff 100%)',
    color: '#1e3a5f',
    ring: 'rgba(37, 99, 235, 0.12)',
  },
  loading: {
    accent: '#7c3aed',
    bg: 'linear-gradient(180deg, #ffffff 0%, #f5f3ff 100%)',
    color: '#1e1b4b',
    ring: 'rgba(124, 58, 237, 0.15)',
  },
};

let toastId = 0;

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timers = useRef({});
  const toastKeyByIdRef = useRef({});
  const activeToastsRef = useRef(new Map());
  const recentToastsRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    const key = toastKeyByIdRef.current[id];
    if (key) {
      if (activeToastsRef.current.get(key) === id) {
        activeToastsRef.current.delete(key);
      }
      delete toastKeyByIdRef.current[id];
    }
    setToasts(prev => prev.map(t => t.id === id ? { ...t, leaving: true } : t));
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 280);
    if (timers.current[id]) {
      clearTimeout(timers.current[id]);
      delete timers.current[id];
    }
  }, []);

  const show = useCallback((message, type = 'info', durationOrOptions) => {
    const opts = (durationOrOptions && typeof durationOrOptions === 'object')
      ? durationOrOptions
      : {};
    const rawDuration = typeof durationOrOptions === 'number'
      ? durationOrOptions
      : opts.duration;

    const text = String(message || '');
    const normalizedText = text.trim().replace(/\s+/g, ' ');
    const dedupeKey = opts.dedupeKey
      ? String(opts.dedupeKey)
      : (normalizedText ? `${type}:${normalizedText}` : '');
    const dedupeWindowMs = typeof opts.dedupeMs === 'number'
      ? opts.dedupeMs
      : (type === 'error' ? 8000 : 4000);
    const now = Date.now();

    const isDew = isDewSkillAccount();
    const resolvedDuration = rawDuration !== undefined
      ? rawDuration
      : (isDew && type !== 'error' && type !== 'loading' ? 2500 : 4000);

    // Chặn trùng lặp toàn cục cho mọi loại toast (kể cả StrictMode / double event / poll+socket)
    if (dedupeKey) {
      const existingId = activeToastsRef.current.get(dedupeKey);
      if (existingId != null) {
        recentToastsRef.current.set(dedupeKey, { id: existingId, at: now });
        if (resolvedDuration > 0) {
          if (timers.current[existingId]) clearTimeout(timers.current[existingId]);
          timers.current[existingId] = setTimeout(() => dismiss(existingId), resolvedDuration);
        }
        return existingId;
      }
      const recent = recentToastsRef.current.get(dedupeKey);
      if (recent && dedupeWindowMs > 0 && now - recent.at < dedupeWindowMs) {
        return null;
      }
      if (recentToastsRef.current.size > 40) {
        for (const [k, entry] of recentToastsRef.current.entries()) {
          if (now - entry.at >= 10000) recentToastsRef.current.delete(k);
        }
      }
    }

    const id = ++toastId;
    if (dedupeKey) {
      toastKeyByIdRef.current[id] = dedupeKey;
      activeToastsRef.current.set(dedupeKey, id);
      recentToastsRef.current.set(dedupeKey, { id, at: now });
    }

    setToasts(prev => [...prev, { id, message, type, leaving: false }]);

    if (resolvedDuration > 0) {
      timers.current[id] = setTimeout(() => dismiss(id), resolvedDuration);
    }
    return id;
  }, [dismiss]);

  const toast = useMemo(() => ({
    success: (msg, d) => show(msg, 'success', d),
    error: (msg, d) => show(msg, 'error', d ?? 6000),
    warning: (msg, d) => show(msg, 'warning', d),
    info: (msg, d) => show(msg, 'info', d),
    loading: (msg) => show(msg, 'loading', 0),
    dismiss,
  }), [show, dismiss]);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
};

const DEW_TOAST_META = {
  success: { Icon: CheckCircle2, iconCls: 'text-emerald-600', pillCls: 'bg-emerald-50 border-emerald-200' },
  error: { Icon: AlertCircle, iconCls: 'text-rose-600', pillCls: 'bg-rose-50 border-rose-200' },
  warning: { Icon: AlertCircle, iconCls: 'text-amber-600', pillCls: 'bg-amber-50 border-amber-200' },
  info: { Icon: Info, iconCls: 'text-sky-600', pillCls: 'bg-sky-50 border-sky-200' },
  loading: { Icon: Sparkles, iconCls: 'text-violet-600', pillCls: 'bg-violet-50 border-violet-200' },
};

function ToastContainer({ toasts, onDismiss }) {
  if (!toasts.length) return null;

  if (isDewSkillAccount()) {
    return (
      <div
        data-theme="dewskill"
        className="toast-portal pointer-events-none fixed top-3 left-1/2 z-[100100] flex w-[min(calc(100vw-1.5rem),380px)] -translate-x-1/2 flex-col items-center gap-2 md:left-auto md:right-5 md:top-5 md:translate-x-0 md:items-end"
      >
        {toasts.map((t) => {
          const meta = DEW_TOAST_META[t.type] || DEW_TOAST_META.info;
          const StatusIcon = meta.Icon;
          return (
            <div
              key={t.id}
              role="status"
              className={`dew-toast ${t.leaving ? 'dew-toast--leaving' : 'dew-toast-in'} pointer-events-auto rounded-full bg-white/95 backdrop-blur-xl border border-white shadow-xl px-4 py-2.5 flex items-center gap-2 max-w-full`}
            >
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${meta.pillCls}`}>
                <StatusIcon size={14} className={meta.iconCls} aria-hidden="true" />
              </span>
              <p className="min-w-0 flex-1 text-xs sm:text-sm font-bold text-slate-800 leading-snug">
                {t.message}
              </p>
              <button
                type="button"
                aria-label="Đóng thông báo"
                onClick={(e) => {
                  e.stopPropagation();
                  onDismiss(t.id);
                }}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="toast-portal"
      style={{
        position: 'fixed',
        top: '1.25rem',
        right: '1.25rem',
        zIndex: 100100,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.65rem',
        maxWidth: 'min(420px, calc(100vw - 2rem))',
        width: 'min(420px, calc(100vw - 2rem))',
        pointerEvents: 'none',
      }}
    >
      {toasts.map(t => (
        <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
      <style>{`
        @keyframes toastIn {
          from { opacity: 0; transform: translateX(16px) translateY(-6px) scale(0.98); }
          to { opacity: 1; transform: translateX(0) translateY(0) scale(1); }
        }
        @keyframes toastOut {
          from { opacity: 1; transform: translateX(0) scale(1); }
          to { opacity: 0; transform: translateX(12px) scale(0.98); }
        }
        @keyframes toastShimmer {
          0% { background-position: 0% 50%; }
          100% { background-position: 200% 50%; }
        }
      `}</style>
    </div>
  );
}

function ToastItem({ toast: t, onDismiss }) {
  const v = VARIANT[t.type] || VARIANT.info;

  return (
    <div
      role="status"
      style={{
        position: 'relative',
        background: v.bg,
        color: v.color,
        borderRadius: '14px',
        padding: '12px 12px 12px 16px',
        pointerEvents: 'all',
        border: `1px solid ${v.ring}`,
        boxShadow: `
          0 22px 50px -12px rgba(15, 23, 42, 0.18),
          0 12px 24px -8px rgba(15, 23, 42, 0.12),
          0 0 0 1px rgba(255, 255, 255, 0.6) inset
        `,
        animation: t.leaving
          ? 'toastOut 0.28s ease forwards'
          : 'toastIn 0.38s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        overflow: 'hidden',
        fontFamily: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
        display: 'flex',
        alignItems: 'flex-start',
        gap: '8px',
      }}
    >
      <span
        aria-hidden
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: '4px',
          background: v.accent,
          borderRadius: '14px 0 0 14px',
        }}
      />

      <div style={{ paddingLeft: '10px', flex: 1, minWidth: 0 }}>
        <p
          style={{
            margin: 0,
            fontSize: '0.9375rem',
            fontWeight: 600,
            letterSpacing: '-0.02em',
            lineHeight: 1.5,
            fontFeatureSettings: '"kern" 1, "liga" 1',
          }}
        >
          {t.message}
        </p>
        {t.type === 'loading' && (
          <div
            aria-hidden
            style={{
              marginTop: '10px',
              height: '3px',
              borderRadius: '999px',
              background: `linear-gradient(90deg, ${v.accent}33, ${v.accent}, ${v.accent}33)`,
              backgroundSize: '200% 100%',
              animation: 'toastShimmer 1.2s ease-in-out infinite',
            }}
          />
        )}
      </div>

      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss(t.id);
        }}
        style={{
          flexShrink: 0,
          width: 36,
          height: 36,
          border: 0,
          borderRadius: 10,
          background: 'transparent',
          color: v.color,
          opacity: 0.55,
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 18,
          lineHeight: 1,
          fontWeight: 500,
        }}
      >
        ×
      </button>
    </div>
  );
}

export default ToastProvider;
