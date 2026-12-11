// "Ładne pismo": tidies handwriting after it is written.
//  - stroke(): every stroke is rebuilt as clean curves (no hand tremor), straight
//    parts such as the stems of l, t, d become really straight, near-circles
//    such as o or 0 become clean ellipses, sharp corners (v, w, k) stay sharp.
//  - group(): a word or line is made upright (even slant) and its baseline level.
// All functions are pure: points in, points out ([x, y, pressure, x, y, pressure, ...]).
const Beautify = (() => {
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  function pointsOf(flat) { const P = []; for (let i = 0; i < flat.length; i += 3) P.push([flat[i], flat[i + 1], flat[i + 2]]); return P; }
  function pathLen(P) { let l = 0; for (let i = 1; i < P.length; i++) l += dist(P[i], P[i - 1]); return l; }

  // Ramer–Douglas–Peucker, iterative (long strokes must not overflow the call stack)
  function rdp(P, eps) {
    const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
    const stack = [[0, P.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      let md = 0, mi = -1;
      const ax = P[a][0], ay = P[a][1], dx = P[b][0] - ax, dy = P[b][1] - ay, L = Math.hypot(dx, dy) || 1e-9;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs((P[i][0] - ax) * dy - (P[i][1] - ay) * dx) / L;
        if (d > md) { md = d; mi = i; }
      }
      if (md > eps && mi > 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
    }
    const out = []; for (let i = 0; i < P.length; i++) if (keep[i]) out.push(P[i]);
    return out;
  }

  // open Chaikin corner cutting: endpoints stay, everything between becomes a smooth curve
  function chaikin(V, iters) {
    let P = V;
    for (let k = 0; k < iters; k++) {
      if (P.length < 3) return P;
      const Q = [P[0]];
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1];
        Q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
      }
      Q.push(P[P.length - 1]);
      P = Q;
    }
    return P;
  }

  // a (nearly) closed stroke that is clearly an ellipse → a clean ellipse, else null
  function asEllipse(P, w) {
    const n = P.length, len = pathLen(P);
    if (n < 12) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    const size = Math.max(x1 - x0, y1 - y0);
    if (size < 5 * w || size > 140) return null;                       // letters only, not big drawings
    if (dist(P[0], P[n - 1]) > size * 0.38) return null;               // must (almost) close
    let cx = 0, cy = 0; for (const q of P) { cx += q[0]; cy += q[1]; } cx /= n; cy /= n;
    let sxx = 0, syy = 0, sxy = 0; for (const q of P) { const dx = q[0] - cx, dy = q[1] - cy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    sxx /= n; syy /= n; sxy /= n;
    const tr = sxx + syy, det = sxx * syy - sxy * sxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const l1 = tr / 2 + disc, l2 = Math.max(tr / 2 - disc, 1e-6);
    const a = Math.sqrt(2 * l1), b = Math.sqrt(2 * l2);
    if (b / a < 0.3) return null;                                      // too flat: not an "o"
    let ang = 0.5 * Math.atan2(2 * sxy, sxx - syy), ca = Math.cos(ang), sa = Math.sin(ang);
    let err = 0;
    for (const q of P) { const dx = q[0] - cx, dy = q[1] - cy, u = (dx * ca + dy * sa) / a, v = (-dx * sa + dy * ca) / b; err += Math.abs(Math.hypot(u, v) - 1); }
    err /= n;
    const perim = Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
    if (err > 0.13 || len < perim * 0.8 || len > perim * 1.3) return null;   // an "a" or "e" (tail, extra turns) is left alone
    // an "o" that is nearly upright (or nearly level) becomes exactly upright (level)
    const q = ((ang % Math.PI) + Math.PI) % Math.PI;                    // 0..π
    if (Math.abs(q - Math.PI / 2) < 0.45) ang = Math.PI / 2; else if (q < 0.25 || q > Math.PI - 0.25) ang = 0;
    ca = Math.cos(ang); sa = Math.sin(ang);
    // start where the stroke started, so it still reads like the same pen movement
    const t0 = Math.atan2((-(P[0][0] - cx) * sa + (P[0][1] - cy) * ca) / b, ((P[0][0] - cx) * ca + (P[0][1] - cy) * sa) / a);
    let dir = 0; for (let i = 1; i < n; i++) { const t = Math.atan2((-(P[i][0] - cx) * sa + (P[i][1] - cy) * ca) / b, ((P[i][0] - cx) * ca + (P[i][1] - cy) * sa) / a); let d = t - Math.atan2((-(P[i - 1][0] - cx) * sa + (P[i - 1][1] - cy) * ca) / b, ((P[i - 1][0] - cx) * ca + (P[i - 1][1] - cy) * sa) / a); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; dir += d; }
    const sgn = dir >= 0 ? 1 : -1, N = Math.max(24, Math.round(perim / 1.4));
    const avgP = P.reduce((s, q) => s + q[2], 0) / n, out = [];
    for (let i = 0; i <= N; i++) {
      const t = t0 + sgn * (i / N) * Math.PI * 2, u = a * Math.cos(t), v = b * Math.sin(t);
      out.push(cx + u * ca - v * sa, cy + u * sa + v * ca, avgP);
    }
    return out;
  }

  function stroke(flat, w) {
    const P = pointsOf(flat), n = P.length;
    if (n < 6) return flat;
    const len = pathLen(P);
    if (len < 3 * w) return flat;                                      // dots and tiny ticks stay as they are
    const el = asEllipse(P, w);
    if (el) return el;
    // already (nearly) straight → one straight line
    {
      const a0 = P[0], b0 = P[n - 1], dx = b0[0] - a0[0], dy = b0[1] - a0[1], ch = Math.hypot(dx, dy) || 1e-9;
      let md = 0; for (let i = 1; i < n - 1; i++) md = Math.max(md, Math.abs((P[i][0] - a0[0]) * dy - (P[i][1] - a0[1]) * dx) / ch);
      if (ch > len * 0.7 && md <= Math.max(2.0, 0.06 * ch)) return [a0[0], a0[1], P[0][2], b0[0], b0[1], P[n - 1][2]];
    }
    // control polygon: only where the pen really turned
    const V = rdp(P, Math.max(1.0, w * 0.5));
    if (V.length < 3) {
      // a straight stroke: exactly straight
      const a = V[0], b = V[V.length - 1];
      return [a[0], a[1], P[0][2], b[0], b[1], P[n - 1][2]];
    }
    // corners (cusps) stay sharp; everything between them is smoothed
    const runs = []; let cur = [V[0]];
    for (let i = 1; i < V.length - 1; i++) {
      cur.push(V[i]);
      const a = V[i - 1], b = V[i], c = V[i + 1];
      let t = Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
      if (t > 1.15) { runs.push(cur); cur = [V[i]]; }                  // > ~66° turn = a real corner
    }
    cur.push(V[V.length - 1]); runs.push(cur);
    let S = [];
    runs.forEach((r, k) => { const c = chaikin(r, 3); S = S.concat(k ? c.slice(1) : c); });
    // resample evenly and carry the pressure over by distance along the stroke
    const total = pathLen(S), step = 1.2, m = Math.max(2, Math.ceil(total / step));
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + dist(P[i], P[i - 1]));
    const pAt = (f) => { const d = f * len; let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid; } const span = cum[hi] - cum[lo] || 1; return P[lo][2] + (P[hi][2] - P[lo][2]) * ((d - cum[lo]) / span); };
    const out = []; let seg = 1, acc = 0, segLen = dist(S[1], S[0]);
    const scum = [0]; for (let i = 1; i < S.length; i++) scum.push(scum[i - 1] + dist(S[i], S[i - 1]));
    for (let i = 0; i <= m; i++) {
      const d = Math.min(total, i * total / m);
      while (seg < S.length - 1 && scum[seg] < d) seg++;
      const a = S[seg - 1], b = S[seg], span = (scum[seg] - scum[seg - 1]) || 1, f = clamp01((d - scum[seg - 1]) / span);
      out.push(Math.round((a[0] + (b[0] - a[0]) * f) * 10) / 10, Math.round((a[1] + (b[1] - a[1]) * f) * 10) / 10, Math.round(pAt(total ? d / total : 0) * 100) / 100);
    }
    return out;
  }
  const clamp01 = (x) => Math.max(0, Math.min(1, x));

  // ---------- a whole word / line ----------
  // The baseline is levelled first (rotation), then the remaining slant of the letters is removed (shear).
  // strokes: [{ pts }], returns { shear (tan of the slant to remove), rot (radians), cx, cy } or null
  function rotated(flat, rot, cx, cy) {
    const out = flat.slice(), c = Math.cos(rot), s = Math.sin(rot);
    for (let i = 0; i < out.length; i += 3) { const x = flat[i] - cx, y = flat[i + 1] - cy; out[i] = cx + x * c - y * s; out[i + 1] = cy + x * s + y * c; }
    return out;
  }
  function analyse(strokes) {
    let cx = 0, cy = 0, n = 0; for (const s of strokes) for (let i = 0; i < s.pts.length; i += 3) { cx += s.pts[i]; cy += s.pts[i + 1]; n++; }
    if (!n) return null;
    cx /= n; cy /= n;
    // baseline: least squares through the bottoms of ordinary letters (tails of g, y, p are left out)
    const bottoms = [], heights = [];
    for (const s of strokes) {
      const P = pointsOf(s.pts); if (P.length < 2) continue;
      let y1 = -Infinity, y0 = Infinity, bx = 0; for (const q of P) { if (q[1] > y1) { y1 = q[1]; bx = q[0]; } y0 = Math.min(y0, q[1]); }
      bottoms.push([bx, y1]); heights.push(y1 - y0);
    }
    let rot = 0;
    const hs = heights.slice().sort((a, b) => a - b), med = hs[hs.length >> 1] || 0;
    const B = bottoms.filter((_, i) => heights[i] <= med * 1.35 && heights[i] > 2);
    if (B.length >= 3) {
      const mx = B.reduce((s, q) => s + q[0], 0) / B.length, my = B.reduce((s, q) => s + q[1], 0) / B.length;
      let sxx = 0, sxy = 0; for (const q of B) { sxx += (q[0] - mx) ** 2; sxy += (q[0] - mx) * (q[1] - my); }
      if (sxx > 400) rot = -Math.max(-0.17, Math.min(0.17, Math.atan(sxy / sxx))) * 0.9;
    }
    // slant of the near-vertical stretches, measured after levelling
    let wsum = 0, asum = 0;
    for (const s of strokes) {
      const P = pointsOf(rotated(s.pts, rot, cx, cy));
      if (P.length < 2) continue;
      const V = rdp(P, 1.0);
      for (let i = 1; i < V.length; i++) {
        const dx = V[i][0] - V[i - 1][0], dy = V[i][1] - V[i - 1][1], l = Math.hypot(dx, dy);
        if (l < 10) continue;
        const a = Math.atan2(dx, -dy), av = a > Math.PI / 2 ? a - Math.PI : a < -Math.PI / 2 ? a + Math.PI : a;   // angle from vertical
        if (Math.abs(av) < 0.62) { wsum += l; asum += av * l; }
      }
    }
    let shear = 0;
    if (wsum >= 30) { const th = Math.max(-0.35, Math.min(0.35, asum / wsum)); shear = Math.tan(th * 0.9); }
    if (Math.abs(shear) < 0.02 && Math.abs(rot) < 0.01) return null;
    return { shear, rot, cx, cy };
  }
  function apply(flat, t) {
    const out = rotated(flat, t.rot, t.cx, t.cy);
    for (let i = 0; i < out.length; i += 3) {
      out[i] = Math.round((out[i] + (out[i + 1] - t.cy) * t.shear) * 10) / 10;
      out[i + 1] = Math.round(out[i + 1] * 10) / 10;
    }
    return out;
  }
  return { stroke, analyse, apply };
})();
