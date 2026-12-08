// Drawing strokes, text and images on a canvas.
const R = (() => {
  const TEXT_FONT = '-apple-system, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif';
  const LH = 1.3;
  const bbCache = new WeakMap();

  // On a black page very dark ink (black, dark grey) is shown white, so the
  // same notes stay readable; all other colours are kept.
  function inkColor(c, dark) {
    if (!dark || typeof c !== 'string' || c[0] !== '#' || c.length !== 7) return c;
    const r = parseInt(c.slice(1, 3), 16), g = parseInt(c.slice(3, 5), 16), b = parseInt(c.slice(5, 7), 16);
    return 0.299 * r + 0.587 * g + 0.114 * b < 70 ? '#f3f3f1' : c;
  }
  // minW: thinnest allowed line (in page units) so lines never vanish when zoomed out
  // dark: the stroke is drawn on a black page
  function drawStroke(ctx, s, minW = 0, dark = false) {
    const p = s.pts, n = p.length / 3;
    if (!n) return;
    ctx.save();
    const col = inkColor(s.c, dark);
    ctx.strokeStyle = col; ctx.fillStyle = col;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (s.tool === 'hl') { ctx.globalAlpha = dark ? 0.55 : 0.38; if (!dark) ctx.globalCompositeOperation = 'multiply'; }
    if (s.kind === 'stamp' && s.tool !== 'hl') { drawStamps(ctx, s); ctx.restore(); return; }
    const fountain = s.kind === 'fountain' && s.tool !== 'hl' && !s.sharp;
    if (n === 1) {
      const r = Math.max(fountain ? s.w * (0.5 + 1.0 * p[2]) : s.w, minW) / 2;
      ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(r, 0.6), 0, Math.PI * 2); ctx.fill();
    } else if (!fountain) {
      ctx.lineWidth = Math.max(s.w, minW);
      ctx.beginPath(); ctx.moveTo(p[0], p[1]);
      if (s.sharp || n === 2) {
        for (let i = 1; i < n; i++) ctx.lineTo(p[i * 3], p[i * 3 + 1]);
      } else {
        for (let i = 1; i < n - 1; i++) {
          const x = p[i * 3], y = p[i * 3 + 1];
          ctx.quadraticCurveTo(x, y, (x + p[i * 3 + 3]) / 2, (y + p[i * 3 + 4]) / 2);
        }
        ctx.lineTo(p[(n - 1) * 3], p[(n - 1) * 3 + 1]);
      }
      ctx.stroke();
    } else {
      fountainPath(ctx, s, minW);
      ctx.fill();
    }
    ctx.restore();
  }

  // "Naklejki" pen: the line is painted with small stickers placed along the path.
  // Every sticker stays a vector (SVG) and is rasterized at the size it is shown
  // at (cached per size), so it is as sharp as the pen at every zoom level.
  const stampCache = new Map();
  const STEPS = [48, 64, 96, 128, 192, 256, 384, 512, 768, 1024];
  function stampEntry(url) {
    let e = stampCache.get(url);
    if (!e) {
      e = { img: null, bySize: new Map() };
      stampCache.set(url, e);
      const im = new Image();
      im.onload = () => { e.img = im; if (R.onStampLoad) R.onStampLoad(); };
      im.src = url;
    }
    return e;
  }
  function stampAt(e, px) {
    if (!e.img) return null;
    const res = STEPS.find((v) => v >= px) || STEPS[STEPS.length - 1];
    let c = e.bySize.get(res);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = res;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(e.img, 0, 0, res, res);
      e.bySize.set(res, c);
      if (e.bySize.size > 5) { const old = e.bySize.keys().next().value; const oc = e.bySize.get(old); oc.width = oc.height = 0; e.bySize.delete(old); }
    }
    return c;
  }
  const preloadStamps = (id) => StickerArt.brush(id).urls.forEach(stampEntry);
  function drawStamps(ctx, s) {
    const B = StickerArt.brush(s.brush), ents = B.urls.map(stampEntry), size = s.w, tf = ctx.getTransform(), px = size * Math.hypot(tf.a, tf.b) * 1.05, gap = Math.max(2, size * B.gap), p = s.pts, n = p.length / 3;
    let k = 0;
    const put = (x, y) => {
      const im = stampAt(ents[k % ents.length], px); const tilt = (k % 2 ? 7 : -7) * Math.PI / 180; k++;
      if (!im) return;
      ctx.save(); ctx.translate(x, y); ctx.rotate(tilt); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(im, -size / 2, -size / 2, size, size); ctx.restore();
    };
    put(p[0], p[1]);
    let carry = 0;
    for (let i = 1; i < n; i++) {
      const ax = p[i * 3 - 3], ay = p[i * 3 - 2], bx = p[i * 3], by = p[i * 3 + 1], d = Math.hypot(bx - ax, by - ay);
      let t = gap - carry;
      while (t <= d) { put(ax + (bx - ax) * t / d, ay + (by - ay) * t / d); t += gap; }
      carry = d - (t - gap);
    }
  }

  // Fountain pen: the whole stroke is ONE filled outline whose width follows the
  // pressure (cheap to draw, edges stay smooth at every zoom). On very tight
  // turns, where an offset outline would fold over itself and leave dots or
  // holes, a round stamp is added at that spot to fill them.
  function fountainPath(ctx, s, minW) {
    const p = s.pts, P = [];
    for (let i = 0; i < p.length; i += 3) {
      const last = P[P.length - 1];
      if (last && Math.hypot(p[i] - last[0], p[i + 1] - last[1]) < 0.4) continue;
      P.push([p[i], p[i + 1], Math.max(s.w * (0.5 + 1.0 * p[i + 2]), minW) / 2]);
    }
    ctx.beginPath();
    if (P.length < 2) { const q = P[0] || [p[0], p[1], s.w / 2]; ctx.arc(q[0], q[1], q[2], 0, Math.PI * 2); return; }
    const n = P.length, L = [], Rt = [], ang = [], tight = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const d = Math.hypot(tx, ty) || 1; tx /= d; ty /= d;
      const nx = -ty, ny = tx, r = P[i][2];
      L.push([P[i][0] + nx * r, P[i][1] + ny * r]); Rt.push([P[i][0] - nx * r, P[i][1] - ny * r]); ang.push(Math.atan2(ny, nx));
      if (i > 0 && i < n - 1) {   // how sharply the path turns here compared with the pen's width
        const ux = P[i][0] - a[0], uy = P[i][1] - a[1], vx = b[0] - P[i][0], vy = b[1] - P[i][1];
        const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
        if (lu && lv) { const turn = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)); if (turn > 0.05 && Math.min(lu, lv) / turn < r * 1.4) tight.push(i); }
      }
    }
    const side = (pts) => {
      for (let i = 1; i < pts.length - 1; i++) ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
      ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    };
    ctx.moveTo(L[0][0], L[0][1]);
    side(L);
    ctx.arc(P[n - 1][0], P[n - 1][1], P[n - 1][2], ang[n - 1], ang[n - 1] - Math.PI, true);   // round end
    side(Rt.slice().reverse());
    ctx.arc(P[0][0], P[0][1], P[0][2], ang[0] + Math.PI, ang[0], true);                       // round start
    ctx.closePath();
    if (tight.length) {
      // the stamps must wind the same way as the outline, or they would cut holes
      let area = 0;
      for (let i = 0; i < n; i++) { const a = L[i], b = L[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
      for (let i = n - 1; i >= 0; i--) { const a = Rt[i], b = Rt[(i + n - 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
      const ccw = area < 0;
      for (const i of tight) { const q = P[i]; ctx.moveTo(q[0] + q[2], q[1]); ctx.arc(q[0], q[1], q[2], 0, Math.PI * 2, ccw); }
    }
  }

  // "Zasłona": a rectangle that hides what is under it (to learn words); when
  // opened only a thin dashed outline stays. Always drawn above the ink.
  function drawCover(ctx, it, dark = false, minW = 0) {
    const { x, y, w, h } = it, r = Math.min(14, w / 4, h / 4);
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
    if (!it.open) {
      ctx.fillStyle = it.c || '#4263eb'; ctx.fill();
      ctx.lineWidth = Math.max(2, minW); ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.stroke();
      // a small "?" so you can tell there is something hidden
      const fs = Math.min(h * 0.6, w * 0.6, 56);
      if (fs >= 14) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `800 ${fs}px ${TEXT_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', x + w / 2, y + h / 2 + fs * 0.04); }
    } else {
      ctx.lineWidth = Math.max(2, minW * 1.2); ctx.strokeStyle = it.c || '#4263eb'; ctx.globalAlpha = dark ? 0.8 : 0.55;
      ctx.setLineDash([10, 8]); ctx.stroke();
    }
    ctx.restore();
  }

  function strokeBBox(s) {
    let b = bbCache.get(s);
    if (b) return b;
    const p = s.pts; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i] < x0) x0 = p[i]; if (p[i] > x1) x1 = p[i];
      if (p[i + 1] < y0) y0 = p[i + 1]; if (p[i + 1] > y1) y1 = p[i + 1];
    }
    const pad = s.w * (s.kind === 'fountain' ? 0.9 : s.kind === 'stamp' ? 0.75 : 0.5);
    b = { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
    bbCache.set(s, b);
    return b;
  }

  // Line wrapping that matches the HTML (pre-wrap + break-word).
  let mctx = null;
  function wrap(it) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = `${it.size}px ${TEXT_FONT}`;
    const out = [];
    for (const para of it.text.split('\n')) {
      const words = para.split(/(\s+)/);
      let line = '';
      for (const w of words) {
        const t = line + w;
        if (mctx.measureText(t).width <= it.w || !line) {
          if (mctx.measureText(t).width > it.w && !line) {
            // a single long word: break it by letters
            let chunk = '';
            for (const ch of w) { if (mctx.measureText(chunk + ch).width > it.w && chunk) { out.push(chunk); chunk = ch; } else chunk += ch; }
            line = chunk;
          } else line = t;
        } else { out.push(line.replace(/\s+$/, '')); line = w.trimStart(); }
      }
      out.push(line);
    }
    return out;
  }
  function textHeight(it) { return Math.max(1, wrap(it).length) * it.size * LH; }
  function drawText(ctx, it, dark = false) {
    ctx.save();
    ctx.font = `${it.size}px ${TEXT_FONT}`; ctx.fillStyle = inkColor(it.c, dark); ctx.textBaseline = 'middle';
    wrap(it).forEach((ln, i) => ctx.fillText(ln, it.x, it.y + it.size * LH * (i + 0.5)));
    ctx.restore();
  }

  const imgCache = new Map();
  function loadImg(src) {
    let pr = imgCache.get(src);
    if (!pr) {
      pr = new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
      imgCache.set(src, pr);
    }
    return pr;
  }

  // Full page: paper + images + text + ink.
  async function renderPage(page, scale) {
    const cv = document.createElement('canvas');
    cv.width = Math.round(PW * scale); cv.height = Math.round(PH * scale);
    const ctx = cv.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    const dark = Paper.isDark(page.paper);
    Paper.draw(ctx, page.paper);
    for (const it of page.items) if (it.t === 'img') { const im = await loadImg(it.src); if (im) ctx.drawImage(im, it.x, it.y, it.w, it.h); }
    for (const it of page.items) if (it.t === 'text') drawText(ctx, it, dark);
    for (const it of page.items) if (it.t === 'stroke') drawStroke(ctx, it, 0, dark);
    for (const it of page.items) if (it.t === 'cover') drawCover(ctx, it, dark);
    return cv;
  }

  return { drawStroke, preloadStamps, drawCover, inkColor, strokeBBox, drawText, textHeight, renderPage, loadImg, TEXT_FONT, LH };
})();
