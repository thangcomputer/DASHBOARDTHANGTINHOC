import { Check, Loader2 } from 'lucide-react';

const VARIANT = {
  primary: 'cms-btn-primary',
  secondary: 'cms-btn-outline',
  ghost: 'cms-btn-ghost',
  success: 'cms-btn-success',
  warning: 'cms-btn-warning',
  danger: 'cms-btn-brand',
};
const SIZE = { sm: 'cms-btn-sm', md: '', lg: 'cms-btn-lg' };
const ICON_SIZE = { sm: 16, md: 18, lg: 18 };

/**
 * Nút dùng chung trên web, dựng trên lớp .cms-btn; kích thước và màu lấy từ styles/ui-system.css.
 * `icon` nhận component Lucide, ví dụ <Button icon={Save}>Lưu</Button>.
 */
export default function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon = null,
  iconRight: IconRight = null,
  loading = false,
  success = false,
  fullWidth = false,
  disabled = false,
  className = '',
  type = 'button',
  children,
  ...rest
}) {
  const Lead = loading ? Loader2 : success ? Check : Icon;
  const px = ICON_SIZE[size] || ICON_SIZE.md;
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={['cms-btn', VARIANT[variant] || VARIANT.primary, SIZE[size], fullWidth && 'w-full', className].filter(Boolean).join(' ')}
    >
      {Lead ? <Lead size={px} className={loading ? 'animate-spin' : undefined} aria-hidden="true" /> : null}
      {children}
      {IconRight ? <IconRight size={px} aria-hidden="true" /> : null}
    </button>
  );
}

/** Nút chỉ có biểu tượng; `label` bắt buộc để trình đọc màn hình đọc được. */
export function IconButton({ label, className = '', ...rest }) {
  return <Button variant="ghost" {...rest} aria-label={label} title={label} className={`cms-btn-icon ${className}`.trim()} />;
}
