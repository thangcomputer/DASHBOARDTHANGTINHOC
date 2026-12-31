/** Vùng chạm tối thiểu trên điện thoại. */
export const MIN_TOUCH = 44;

/** Phần nới thêm trên và dưới để nút cao `height` vẫn chạm được đủ MIN_TOUCH mà không đổi bố cục. */
export function touchSlop(height: number) {
  const extra = Math.max(0, Math.ceil((MIN_TOUCH - height) / 2));
  return { top: extra, bottom: extra, left: 0, right: 0 };
}
