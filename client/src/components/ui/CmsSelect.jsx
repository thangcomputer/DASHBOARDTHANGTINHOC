import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  Children,
  Fragment,
  isValidElement,
} from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';

function flattenOptionElements(children, currentGroup = '') {
  const opts = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    // React.Fragment / <>...</> - duyệt tiếp children bên trong
    if (child.type === Fragment) {
      flattenOptionElements(child.props?.children, currentGroup).forEach((o) => opts.push(o));
      return;
    }
    if (child.type === 'optgroup') {
      const groupLabel = String(child.props?.label || '').trim();
      flattenOptionElements(child.props?.children, groupLabel).forEach((o) => opts.push(o));
      return;
    }
    if (child.type !== 'option') return;
    opts.push({
      value: (() => {
        const v = child.props.value;
        if (v == null) return '';
        if (typeof v === 'object') return String(v._id || v.id || '');
        const s = String(v);
        return s === '[object Object]' ? '' : s;
      })(),
      label: child.props.children,
      disabled: Boolean(child.props.disabled),
      group: currentGroup || '',
    });
  });
  return opts;
}

const VARIANT_TRIGGER = {
  default: '',
  pill: '',
  ghost:
    'bg-transparent border-0 shadow-none p-0 min-h-0 h-auto hover:border-transparent focus-visible:ring-0',
};

/** Custom dropdown (rounded frosted-glass GiaSuTinHoc24h panel) - drop-in for native select. */
export default function CmsSelect({
  value,
  onChange,
  name,
  id,
  disabled = false,
  required = false,
  className = '',
  wrapperClassName = '',
  style,
  variant = 'default',
  align = 'left',
  headerLabel = '',
  onMouseDown,
  onClick,
  'aria-label': ariaLabel,
  title,
  children,
  options: optionsProp,
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState(null);
  const wrapRef = useRef(null);
  const triggerRef = useRef(null);
  const selectedOptionRef = useRef(null);

  const options = useMemo(() => {
    if (optionsProp?.length) return optionsProp;
    return flattenOptionElements(children);
  }, [children, optionsProp]);

  const strValue = (() => {
    if (value == null || value === '') return '';
    if (typeof value === 'object') {
      const id = value._id ?? value.id;
      return id != null ? String(id) : '';
    }
    const s = String(value);
    return s === '[object Object]' ? '' : s;
  })();

  const selected = options.find((o) => o.value === strValue);
  const placeholderOpt = options.find((o) => o.value === '');
  let displayLabel = selected?.label;
  if (displayLabel == null || displayLabel === '') {
    displayLabel = strValue === ''
      ? (placeholderOpt?.label ?? '')
      : (placeholderOpt?.label && !selected ? placeholderOpt.label : strValue);
  }
  // Tránh hiện chữ kỹ thuật khi value lệch / label là object lạ
  if (typeof displayLabel === 'object' && displayLabel !== null && !isValidElement(displayLabel) && !Array.isArray(displayLabel)) {
    displayLabel = displayLabel.name || displayLabel.label || placeholderOpt?.label || 'Chọn…';
  }
  if (displayLabel === '[object Object]') {
    displayLabel = placeholderOpt?.label || 'Chọn…';
  }

  const updateCoords = () => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 6;
    const spaceBelow = window.innerHeight - rect.bottom - gap - 12;
    const spaceAbove = rect.top - gap - 12;
    const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
    const maxH = Math.min(280, Math.max(120, openUp ? spaceAbove : spaceBelow));
    const minW = variant === 'ghost' ? Math.max(160, rect.width) : 240;
    const maxW = Math.min(360, window.innerWidth - 16);
    const width = Math.min(Math.max(rect.width, minW), maxW);
    let left = align === 'right' ? rect.right - width : rect.left;
    if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
    if (left < 8) left = 8;
    setCoords(
      openUp
        ? {
            top: undefined,
            bottom: window.innerHeight - rect.top + gap,
            left,
            width,
            maxHeight: maxH,
          }
        : {
            top: rect.bottom + gap,
            bottom: undefined,
            left,
            width,
            maxHeight: maxH,
          },
    );
  };

  useLayoutEffect(() => {
    if (!open) {
      setCoords(null);
      return;
    }
    updateCoords();
    const onScrollOrResize = (e) => {
      if (e?.target?.closest?.('[data-cms-select-panel]')) return;
      updateCoords();
    };
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open, align, options.length]);

  useLayoutEffect(() => {
    if (!open || !coords) return;
    const el = selectedOptionRef.current;
    const panel = el?.closest?.('[data-cms-select-panel]');
    if (!el || !panel) return;
    const elTop = el.offsetTop;
    const nextTop = elTop - (panel.clientHeight / 2) + (el.offsetHeight / 2);
    panel.scrollTop = Math.max(0, nextTop);
  }, [open, coords?.top, coords?.bottom, coords?.maxHeight, strValue]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (wrapRef.current?.contains(e.target)) return;
      if (e.target.closest?.('[data-cms-select-panel]')) return;
      setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (nextValue, optDisabled) => {
    if (optDisabled || disabled) return;
    setOpen(false);
    onChange?.({
      target: { value: nextValue, name: name ?? '' },
      currentTarget: { value: nextValue, name: name ?? '' },
      stopPropagation() { },
      preventDefault() { },
    });
  };

  const baseTrigger =
    variant === 'ghost'
      ? 'inline-flex items-center gap-1 min-w-0 flex-1 text-xs font-semibold text-slate-700 outline-none cursor-pointer disabled:cursor-not-allowed disabled:opacity-55'
      : variant === 'pill'
        ? 'inline-flex items-center justify-between gap-2 text-left min-w-0 rounded-full border border-[var(--dew-border,#BBF7D0)] bg-white/95 backdrop-blur-xl px-3.5 py-2 text-xs font-extrabold text-slate-800 shadow-[0_6px_18px_-8px_rgba(15,23,42,0.16)] transition-colors hover:border-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/40 focus-visible:border-emerald-500 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer'
        : 'w-full flex items-center justify-between gap-2 text-left min-w-0 bg-white/95 border border-emerald-200/80 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.12)] rounded-xl px-3 py-2 text-sm font-semibold text-slate-800 transition-colors hover:border-emerald-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/40 focus-visible:border-emerald-500 disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer';

  const panel =
    open &&
    coords &&
    createPortal(
      <div
        data-theme="giasutinhoc24h"
        data-cms-select-panel
        role="listbox"
        id={id ? `${id}-listbox` : undefined}
        aria-label={ariaLabel}
        className="rounded-2xl border border-[var(--dew-border,#BBF7D0)] bg-white/95 p-1.5 shadow-[0_18px_42px_-12px_rgba(15,23,42,0.18)] backdrop-blur-xl overflow-y-auto overscroll-contain space-y-0.5"
        style={{
          position: 'fixed',
          top: coords.top,
          bottom: coords.bottom,
          left: coords.left,
          width: coords.width,
          maxHeight: coords.maxHeight,
          zIndex: 100050,
        }}
      >
        {headerLabel ? (
          <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            {headerLabel}
          </p>
        ) : null}
        {options.length === 0 && (
          <p className="px-3 py-2 text-xs text-slate-400 text-center">Không có lựa chọn</p>
        )}
        {options.map((opt, idx) => {
          const isSelected = opt.value === strValue;
          const prevGroup = idx > 0 ? options[idx - 1]?.group : '';
          const showGroupHeader = Boolean(opt.group && opt.group !== prevGroup);
          return (
            <Fragment key={`${opt.value}-${idx}`}>
              {showGroupHeader && (
                <p className="px-2.5 pt-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  {opt.group}
                </p>
              )}
              <button
                ref={isSelected ? selectedOptionRef : undefined}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onClick={() => pick(opt.value, opt.disabled)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-colors cursor-pointer ${opt.disabled
                  ? 'text-slate-300 bg-slate-50/70 cursor-not-allowed opacity-60 line-through decoration-slate-300'
                  : isSelected
                    ? 'bg-[var(--dew-primary-soft,#DCFCE7)] text-[var(--dew-primary-700,#15803D)] font-bold'
                    : 'text-slate-700 font-semibold hover:bg-[var(--dew-surface-soft,#F0FDF4)] hover:text-[var(--dew-primary-700,#15803D)]'
                  }`}
              >
                <span className="min-w-0 break-words whitespace-normal leading-snug">{opt.label}</span>
                {isSelected && !opt.disabled && (
                  <Check size={14} className="flex-shrink-0 text-[var(--dew-primary-600,#16A34A)]" aria-hidden="true" />
                )}
              </button>
            </Fragment>
          );
        })}
      </div>,
      document.body,
    );

  return (
    <div ref={wrapRef} className={`relative min-w-0 ${wrapperClassName}`}>
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        aria-required={required || undefined}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        title={title}
        style={style}
        onClick={(e) => {
          onClick?.(e);
          if (!disabled) setOpen((o) => !o);
        }}
        onMouseDown={onMouseDown}
        className={`${baseTrigger} ${VARIANT_TRIGGER[variant] || ''} ${className}`.trim()}
      >
        <span className="truncate min-w-0 flex-1">{displayLabel}</span>
        {variant !== 'ghost' && (
          <ChevronDown
            size={15}
            className={`flex-shrink-0 text-slate-500 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        )}
      </button>
      {name && required && strValue === '' && (
        <input tabIndex={-1} aria-hidden="true" className="sr-only" required value="" readOnly />
      )}
      {panel}
    </div>
  );
}

