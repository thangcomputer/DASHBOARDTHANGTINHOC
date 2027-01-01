import * as runtime from 'react/jsx-runtime';
import * as devRuntime from 'react/jsx-dev-runtime';
import { themeState } from '../theme/tokens';
import { adaptDarkProps } from '../theme/darkAdapt';

/**
 * metro.config.js cho mọi JSX trong src/ đi qua đây, nên chế độ tối không phải sửa từng màn hình.
 * Chế độ sáng chỉ tốn một phép so sánh, không đổi gì.
 */
type JsxFn = (type: unknown, props: Record<string, unknown>, ...rest: unknown[]) => unknown;

let icons: Set<unknown> | null = null;
const isIcon = (type: unknown) => {
  icons ??= new Set(Object.values(require('lucide-react-native') as Record<string, unknown>));
  return icons.has(type);
};

const themed = (create: JsxFn): JsxFn => (type, props, ...rest) =>
  create(type, themeState.dark && props ? adaptDarkProps(props, isIcon(type)) : props, ...rest);

export const Fragment = runtime.Fragment;
export const jsx = themed(runtime.jsx as unknown as JsxFn);
export const jsxs = themed(runtime.jsxs as unknown as JsxFn);
export const jsxDEV = themed((devRuntime as unknown as { jsxDEV: JsxFn }).jsxDEV);
