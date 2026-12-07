// Paper types. A page is 1000 × 1414 world units (A4 proportions).
const PW = 1000, PH = 1414;
const Paper = (() => {
  const LINE = 42, TOP = 126, MARGIN = 104, CELL = 25, DOT = 32;
  const LIGHT = { bg: '#fff', line: '#cddbe9', margin: '#f2b3b8', grid: '#dbe3ec', dot: '#b9c1cb' };
  const DARK = { bg: '#1e1f23', line: '#566074', margin: '#8a4a52', grid: '#525b6d', dot: '#727b8c' };
  // a paper id is a type, optionally followed by "-dark" (black page)
  const isDark = (id) => /-dark$/.test(id || '');
  const base = (id) => (id || 'lined').replace(/-dark$/, '');
  const withDark = (id, dark) => base(id) + (dark ? '-dark' : '');
  const types = [
    { id: 'lined', name: 'Linie' },
    { id: 'grid', name: 'Kratka' },
    { id: 'dots', name: 'Kropki' },
    { id: 'blank', name: 'Czysta kartka' },
  ];
  // k < 1 draws a small preview: spacing shrinks but lines stay visible
  function css(el, id, k = 1) {
    const s = el.style, C = isDark(id) ? DARK : LIGHT, type = base(id);
    const LINE = 42 * k, TOP = 126 * k, MARGIN = 104 * k, CELL = 25 * k, DOT = 32 * k, PW = 1000 * k, PH = 1414 * k;
    const lw = Math.max(1, 1.5 * k), gw = Math.max(1, 1.3 * k), dr = Math.max(1, 1.7 * k);
    s.backgroundColor = C.bg;
    s.backgroundImage = ''; s.backgroundSize = ''; s.backgroundPosition = ''; s.backgroundRepeat = '';
    if (type === 'lined') {
      s.backgroundImage = `linear-gradient(to right, transparent ${MARGIN - 1}px, ${C.margin} ${MARGIN - 1}px, ${C.margin} ${MARGIN - 1 + lw}px, transparent ${MARGIN - 1 + lw}px),` +
        `repeating-linear-gradient(to bottom, transparent 0, transparent ${LINE - lw}px, ${C.line} ${LINE - lw}px, ${C.line} ${LINE}px)`;
      s.backgroundSize = `100% 100%, 100% ${PH - TOP}px`;
      s.backgroundPosition = `0 0, 0 ${TOP}px`;
      s.backgroundRepeat = 'no-repeat';
    } else if (type === 'grid') {
      s.backgroundImage = `linear-gradient(to right, ${C.grid} ${gw}px, transparent ${gw}px), linear-gradient(to bottom, ${C.grid} ${gw}px, transparent ${gw}px)`;
      s.backgroundSize = `${CELL}px ${CELL}px`;
      s.backgroundPosition = `${(PW % CELL) / 2}px ${(PH % CELL) / 2}px`;
    } else if (type === 'dots') {
      s.backgroundImage = `radial-gradient(circle, ${C.dot} ${dr}px, transparent ${dr + 0.5}px)`;
      s.backgroundSize = `${DOT}px ${DOT}px`;
      s.backgroundPosition = `${(PW % DOT) / 2 - DOT / 2}px ${(PH % DOT) / 2 - DOT / 2}px`;
    }
  }
  // The same paper drawn on a canvas (for PDF, PNG and thumbnails).
  // px: size of one device pixel in page units (keeps lines at least one pixel wide)
  function draw(ctx, id, px = 0) {
    const C = isDark(id) ? DARK : LIGHT, type = base(id);
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, PW, PH);
    if (type === 'lined') {
      const lw = Math.max(1.5, px);
      ctx.fillStyle = C.line;
      for (let y = TOP + LINE - 1.5; y < PH; y += LINE) ctx.fillRect(0, y, PW, lw);
      ctx.fillStyle = C.margin; ctx.fillRect(MARGIN - 1, 0, Math.max(2, px), PH);
    } else if (type === 'grid') {
      const lw = Math.max(1.3, px);
      ctx.fillStyle = C.grid;
      for (let x = (PW % CELL) / 2; x < PW; x += CELL) ctx.fillRect(x, 0, lw, PH);
      for (let y = (PH % CELL) / 2; y < PH; y += CELL) ctx.fillRect(0, y, PW, lw);
    } else if (type === 'dots') {
      const r = Math.max(1.9, px * 0.8);
      ctx.fillStyle = C.dot;
      ctx.beginPath();
      for (let x = (PW % DOT) / 2; x < PW; x += DOT) for (let y = (PH % DOT) / 2; y < PH; y += DOT) { ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); }
      ctx.fill();
    }
  }
  // all choices for the "new notebook" picker: every type on white and on black paper
  const all = [...types, ...types.map((t) => ({ id: t.id + '-dark', name: t.name + ' (czarna)' }))];
  return { types, all, css, draw, isDark, base, withDark, name: (id) => (all.find((t) => t.id === id) || types[0]).name };
})();
