export function isDoubleTap(prev, cur, ms = 300, px = 30) {
  if (!prev) return false;
  return cur.t - prev.t <= ms && Math.hypot(cur.x - prev.x, cur.y - prev.y) <= px;
}

export function createDoubleTap(onDouble, ms = 300, px = 30) {
  let prev = null;
  return (cur) => {
    if (isDoubleTap(prev, cur, ms, px)) {
      prev = null;
      onDouble();
    } else {
      prev = cur;
    }
  };
}
