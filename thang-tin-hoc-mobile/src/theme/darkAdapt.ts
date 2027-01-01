/**
 * Chế độ tối dùng chung cho cả app.
 * Các màn hình viết màu cho nền sáng; ở chế độ tối, từng màu được đổi theo vai trò (nền, chữ, viền) lúc dựng giao diện.
 * Màu đã hợp nền tối (chữ trắng, nút đỏ, nền tối, lớp phủ mờ) được giữ nguyên, nên đổi hai lần vẫn ra một kết quả.
 */
export type ColorRole = 'background' | 'text' | 'border';

type Rgb = [number, number, number];

const SURFACE: Rgb = [17, 24, 39]; // #111827
const RAISED: Rgb = [30, 41, 59]; // #1E293B
const TINTED: Rgb = [58, 56, 44]; // nền nhạt màu nhất mà chữ có thể nằm lên
const WHITE: Rgb = [255, 255, 255];

/** Màu phải giữ nguyên ở cả hai chế độ, ví dụ nền trắng của mã QR hoặc chữ đậm trên nút vàng. */
export const fixedColor = (hex: `#${string}`) => `${hex}FF`;

function parseColor(value: string): { rgb: Rgb; alpha: number } | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? hex.replace(/./g, '$&$&') : hex;
    const n = parseInt(full, 16);
    return { rgb: [n >> 16, (n >> 8) & 255, n & 255], alpha: 1 };
  }
  if (/^white$/i.test(value)) return { rgb: WHITE, alpha: 1 };
  const parts = /^rgba?\(([^)]+)\)$/i.exec(value)?.[1]?.split(/[\s,/]+/).filter(Boolean).map(Number);
  if (!parts || parts.length < 3 || parts.some(Number.isNaN)) return null;
  return { rgb: [parts[0], parts[1], parts[2]], alpha: parts[3] ?? 1 };
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
const css = (c: Rgb, alpha = 1) => (alpha >= 1 ? `rgb(${c.join(', ')})` : `rgba(${c.join(', ')}, ${alpha})`);

function luminance(c: Rgb) {
  const [r, g, b] = c.map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a: Rgb, b: Rgb) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** Màu thuần của sắc nhạt: #FEF3C7 cho ra vàng đậm, #F1F5F9 (gần xám) cho ra null. */
function pureHue(c: Rgb): Rgb | null {
  const max = Math.max(...c);
  const min = Math.min(...c);
  if (max - min < 14) return null;
  return c.map((v) => Math.round(((v - min) / (max - min)) * 200 + 40)) as Rgb;
}

function adaptBackground(c: Rgb, alpha: number): string | null {
  // Màu thương hiệu bản tối dành cho chữ; làm nền dưới chữ trắng thì phải là đỏ đậm.
  if (alpha === 1 && c[0] === 248 && c[1] === 113 && c[2] === 113) return '#C62828';
  if (alpha === 1 && c[0] === 239 && c[1] === 68 && c[2] === 68) return '#C62828';
  // Lớp trắng mờ trên nền màu (nút kính trên thẻ đỏ) vẫn đúng ở chế độ tối.
  if (alpha < 0.55 || luminance(c) < 0.6) return null;
  const hue = pureHue(c);
  if (hue && Math.min(...c) < 250) return css(mix(SURFACE, hue, Math.min(...c) > 232 ? 0.12 : 0.18), alpha);
  const l = luminance(c);
  // Trắng là mặt thẻ; càng xám thì càng nổi lên trên mặt thẻ.
  const t = l > 0.97 ? 0 : l > 0.93 ? 0.35 : l > 0.88 ? 0.9 : 1;
  return css(l > 0.8 ? mix(SURFACE, RAISED, t) : [51, 65, 85], alpha);
}

function adaptText(c: Rgb, alpha: number): string | null {
  if (alpha < 0.3 || contrast(c, TINTED) >= 4.6) return null;
  const spread = Math.max(...c) - Math.min(...c);
  const neutral = spread < 48 && luminance(c) < 0.4;
  if (neutral) {
    const l = luminance(c);
    return css(l < 0.03 ? [248, 250, 252] : l < 0.1 ? [203, 213, 225] : [168, 180, 198], alpha);
  }
  let out = c;
  for (let t = 0.1; t < 0.95 && contrast(out, TINTED) < 4.8; t += 0.05) out = mix(c, WHITE, t);
  return css(out, alpha);
}

function adaptBorder(c: Rgb, alpha: number): string | null {
  if (alpha < 0.5 || luminance(c) < 0.45) return null;
  const hue = pureHue(c);
  if (hue && Math.max(...c) - Math.min(...c) > 24) return css(mix(SURFACE, hue, 0.42), alpha);
  return css([51, 65, 85], alpha);
}

const adapters = { background: adaptBackground, text: adaptText, border: adaptBorder };
const colorMemo = new Map<string, string>();

/** Đổi một màu sang bản cho nền tối. Không nhận ra hoặc đã hợp nền tối thì trả lại nguyên. */
export function toDarkColor(value: string, role: ColorRole): string {
  const key = `${role}|${value}`;
  const cached = colorMemo.get(key);
  if (cached !== undefined) return cached;
  const parsed = parseColor(value);
  const out = (parsed && adapters[role](parsed.rgb, parsed.alpha)) || value;
  colorMemo.set(key, out);
  return out;
}

const STYLE_ROLES: Record<string, ColorRole> = {
  backgroundColor: 'background',
  color: 'text',
  borderColor: 'border',
  borderTopColor: 'border',
  borderBottomColor: 'border',
  borderLeftColor: 'border',
  borderRightColor: 'border',
};

/**
 * Dải màu CSS: chỉ đổi các mốc gần trắng (mặt thẻ sáng làm chữ trắng biến mất).
 * Dải màu đậm và lớp bóng trong suốt giữ nguyên.
 */
function adaptGradient(value: string): string {
  return value.replace(/#[0-9a-f]{6}\b/gi, (hex) => {
    const parsed = parseColor(hex);
    return parsed && luminance(parsed.rgb) > 0.8 ? toDarkColor(hex, 'background') : hex;
  });
}

const styleMemo = new WeakMap<object, unknown>();

function adaptStyle(style: unknown): unknown {
  if (!style || typeof style !== 'object') return style;
  const cached = styleMemo.get(style);
  if (cached !== undefined) return cached;
  let out: unknown = style;
  if (Array.isArray(style)) {
    const next = style.map(adaptStyle);
    if (next.some((item, i) => item !== style[i])) out = next;
  } else {
    let copy: Record<string, unknown> | null = null;
    const source = style as Record<string, unknown>;
    for (const name in source) {
      const role = STYLE_ROLES[name];
      const value = source[name];
      const isGradient = name === 'backgroundImage';
      if ((!role && !isGradient) || typeof value !== 'string') continue;
      const next = isGradient ? adaptGradient(value) : toDarkColor(value, role);
      if (next !== value) {
        copy ??= { ...source };
        copy[name] = next;
      }
    }
    if (copy) out = copy;
  }
  styleMemo.set(style, out);
  return out;
}

type Props = Record<string, unknown>;

/** Đổi màu trong thuộc tính của một phần tử. `isIcon`: biểu tượng Lucide, `color` là màu nét. */
export function adaptDarkProps(props: Props, isIcon: boolean): Props {
  let copy: Props | null = null;
  const put = (name: string, value: unknown) => {
    if (value === props[name]) return;
    copy ??= { ...props };
    copy[name] = value;
  };
  for (const name of ['style', 'contentContainerStyle']) {
    const style = props[name];
    if (typeof style === 'function') {
      put(name, (...args: unknown[]) => adaptStyle((style as (...a: unknown[]) => unknown)(...args)));
    } else if (style) {
      put(name, adaptStyle(style));
    }
  }
  if (typeof props.placeholderTextColor === 'string') put('placeholderTextColor', toDarkColor(props.placeholderTextColor, 'text'));
  if (isIcon && typeof props.color === 'string') put('color', toDarkColor(props.color, 'text'));
  if (Array.isArray(props.colors) && props.colors.every((c) => typeof c === 'string')) {
    put('colors', props.colors.map((c: string) => toDarkColor(c, 'background')));
  }
  return copy ?? props;
}
