import tailwindcss from 'tailwindcss';
import autoprefixer from 'autoprefixer';

const CHOSEN = "html[data-reduce-motion='true']";

const withChosen = (selector) => {
  if (/^(html|:root)\b/.test(selector)) return [selector.replace(/^(html|:root)/, CHOSEN)];
  // .dark và [data-theme] có thể nằm ngay trên thẻ html
  if (/^(\.dark|\[data-)/.test(selector)) return [`${CHOSEN}${selector}`, `${CHOSEN} ${selector}`];
  return [`${CHOSEN} ${selector}`];
};

/** Công tắc "Giảm chuyển động" trong ứng dụng dùng lại đúng các luật prefers-reduced-motion đã viết. */
const reduceMotionSwitch = () => ({
  postcssPlugin: 'reduce-motion-switch',
  OnceExit(root) {
    root.walkAtRules('media', (media) => {
      if (!/^\(prefers-reduced-motion:\s*reduce\)$/.test(media.params)) return;
      const copy = media.clone();
      copy.walkRules((rule) => {
        rule.selectors = rule.selectors.flatMap(withChosen);
      });
      media.after(copy.nodes);
    });
  },
});
reduceMotionSwitch.postcss = true;

export default {
  plugins: [tailwindcss(), autoprefixer(), reduceMotionSwitch()],
};
