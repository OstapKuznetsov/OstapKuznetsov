// Drawing strokes, text and images on a canvas.
const R = (() => {
  const TEXT_FONT = '-apple-system, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif';
  const LH = 1.3;
  const bbCache = new WeakMap();

  function drawStroke(ctx, s) {
    const p = s.pts, n = p.length / 3;
    if (!n) return;
    ctx.save();
    ctx.strokeStyle = s.c; ctx.fillStyle = s.c;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (s.tool === 'hl') { ctx.globalAlpha = 0.38; ctx.globalCompositeOperation = 'multiply'; }
    if (n === 1) {
      const r = (s.kind === 'fountain' ? s.w * (0.35 + 1.3 * p[2]) : s.w) / 2;
      ctx.beginPath(); ctx.arc(p[0], p[1], Math.max(r, 0.6), 0, Math.PI * 2); ctx.fill();
    } else if (s.kind !== 'fountain' || s.tool === 'hl' || s.sharp) {
      ctx.lineWidth = s.w;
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
      // fountain pen: width follows pressure
      let px = p[0], py = p[1];
      for (let i = 1; i < n; i++) {
        const x = p[i * 3], y = p[i * 3 + 1];
        const last = i === n - 1;
        const mx = last ? x : (x + p[i * 3 + 3]) / 2, my = last ? y : (y + p[i * 3 + 4]) / 2;
        ctx.lineWidth = s.w * (0.35 + 1.3 * p[i * 3 + 2]);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(x, y, mx, my); ctx.stroke();
        px = mx; py = my;
      }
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
    const pad = s.w * (s.kind === 'fountain' ? 0.9 : 0.5);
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
  function drawText(ctx, it) {
    ctx.save();
    ctx.font = `${it.size}px ${TEXT_FONT}`; ctx.fillStyle = it.c; ctx.textBaseline = 'middle';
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
    Paper.draw(ctx, page.paper);
    for (const it of page.items) if (it.t === 'img') { const im = await loadImg(it.src); if (im) ctx.drawImage(im, it.x, it.y, it.w, it.h); }
    for (const it of page.items) if (it.t === 'text') drawText(ctx, it);
    for (const it of page.items) if (it.t === 'stroke') drawStroke(ctx, it);
    return cv;
  }

  return { drawStroke, strokeBBox, drawText, textHeight, renderPage, loadImg, TEXT_FONT, LH };
})();
