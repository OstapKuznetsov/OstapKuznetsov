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

// Свайп: достаточно длинное в основном горизонтальное движение.
export function classifySwipe(start, end, minDist = 80) {
  const dx = end.x - start.x, dy = end.y - start.y;
  if (Math.abs(dx) < minDist || Math.abs(dx) < 2 * Math.abs(dy)) return null;
  return dx < 0 ? 'left' : 'right';
}
