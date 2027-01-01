/** Cửa rung duy nhất: một thao tác dù bị nhiều nơi gọi cũng chỉ rung một lần, giữ kiểu rung mạnh nhất. */
const STRENGTH = {
  selection: 0,
  tap: 1,
  medium: 2,
  correct: 3,
  wrong: 3,
  combo: 4,
  complete: 5,
  combo3: 5,
  combo5: 5,
  combo10: 5,
  celebration: 5,
};

const strengthOf = (type) => STRENGTH[type] ?? STRENGTH.tap;

export function createHapticGate(fire, {
  windowMs = 160,
  now = () => Date.now(),
  defer = (run) => setTimeout(run, 0),
} = {}) {
  let pending = null;
  let lastType = null;
  let lastAt = -Infinity;

  return function requestHaptic(type = 'tap') {
    if (pending !== null) {
      if (strengthOf(type) > strengthOf(pending)) pending = type;
      return;
    }
    if (now() - lastAt < windowMs && strengthOf(type) <= strengthOf(lastType)) return;
    pending = type;
    defer(() => {
      const next = pending;
      pending = null;
      lastType = next;
      lastAt = now();
      fire(next);
    });
  };
}
