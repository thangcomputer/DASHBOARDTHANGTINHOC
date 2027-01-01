import { prefersReducedMotion } from './motionPreference.js';

/** Lúc bắt đầu phóng (cũng là lúc mở bài) và tổng thời gian; giữ khớp với DropletRocketHost.tsx của app. */
const LAUNCH_MS = 400;
const TOTAL_MS = 950;
const SIZE = 104;
const MASCOT_SRC = '/assets/mascots/mascot-graduation.png';

let active = false;

export function preloadDropletRocket() {
  if (prefersReducedMotion()) return;
  new Image().src = MASCOT_SRC;
}

/**
 * Hạt nước bật ra từ nút, nhún lấy đà rồi phóng lên như tên lửa.
 * onLaunch chạy đúng một lần, lúc bắt đầu phóng; chạm để bỏ qua. Giảm chuyển động: chạy ngay, không hiệu ứng.
 */
export function launchDropletRocket(origin, onLaunch) {
  if (active) return;
  if (!origin || typeof Element.prototype.animate !== 'function' || prefersReducedMotion()) {
    onLaunch?.();
    return;
  }
  active = true;

  const rect = origin.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + 8;
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.dropletRocket = 'true';
  layer.style.cssText = 'position:fixed;inset:0;z-index:4000;overflow:hidden;cursor:pointer';
  const drops = Array.from({ length: 14 }, (_, i) => {
    const size = 8 + (i % 4) * 4;
    return `<i style="position:absolute;left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;border-radius:50%;background:${i % 3 ? '#38A9EC' : '#7CC8F5'}"></i>`;
  }).join('');
  layer.innerHTML = `${drops}
    <div style="position:absolute;left:${x - SIZE / 2}px;top:${y - SIZE}px;width:${SIZE}px;height:${SIZE}px;transform-origin:50% 100%;will-change:transform">
      <svg viewBox="0 0 104 200" style="position:absolute;left:0;top:0;width:104px;max-width:none;height:200px">
        <g><path d="M34 92 Q52 220 70 92Z" fill="#7CC8F5" /><path d="M42 92 Q52 176 62 92Z" fill="#E0F2FE" /></g>
        <path d="M30 58 L6 98 L36 90Z M74 58 L98 98 L68 90Z" fill="#C62828" />
      </svg>
      <img src="${MASCOT_SRC}" alt="" style="position:absolute;inset:0;width:${SIZE}px;height:${SIZE}px;max-width:none;object-fit:contain" />
    </div>`;
  document.body.appendChild(layer);

  const launch = LAUNCH_MS / TOTAL_MS;
  const timing = { duration: TOTAL_MS, fill: 'both' };
  const rocket = layer.lastElementChild;
  rocket.animate([
    { transform: 'translateY(56px) scale(.2)', opacity: 0, offset: 0, easing: 'cubic-bezier(.2,.8,.4,1.3)' },
    { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.22, easing: 'ease-in-out' },
    { transform: 'translateY(6px) scale(1.16,.82)', opacity: 1, offset: launch, easing: 'cubic-bezier(.55,.05,.9,.55)' },
    { transform: `translateY(${-(y + 160)}px) scale(.92,1.12)`, opacity: 1, offset: 1 },
  ], timing);
  rocket.querySelector('g').animate([{ opacity: 0 }, { opacity: 0, offset: launch }, { opacity: 1, offset: launch + 0.03 }, { opacity: 1 }], timing);
  [...layer.querySelectorAll('i')].forEach((drop, i) => {
    const dx = ((i % 7) - 3) * 26;
    drop.animate([
      { transform: 'none', opacity: 0, offset: 0 },
      { transform: 'none', opacity: 0, offset: launch, easing: 'ease-out' },
      { transform: `translate(${dx * 0.4}px, 12px)`, opacity: 1, offset: launch + 0.08, easing: 'ease-out' },
      { transform: `translate(${dx}px, ${34 + (i % 5) * 12}px) scale(.3)`, opacity: 0, offset: 0.95 },
      { transform: `translate(${dx}px, ${34 + (i % 5) * 12}px) scale(.3)`, opacity: 0, offset: 1 },
    ], timing);
  });

  let launched = false;
  const runLaunch = () => {
    if (launched) return;
    launched = true;
    onLaunch?.();
  };
  const launchTimer = window.setTimeout(runLaunch, LAUNCH_MS);
  const finish = () => {
    window.clearTimeout(launchTimer);
    window.clearTimeout(endTimer);
    layer.remove();
    active = false;
    runLaunch();
  };
  const endTimer = window.setTimeout(finish, TOTAL_MS);
  layer.addEventListener('click', finish);
}
