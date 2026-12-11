// Editor: pages, drawing, gestures, tools.
const Editor = (() => {
  const GAP = 40;
  const $ = (id) => document.getElementById(id);
  let vp, world, ov, octx, dpr = 1;
  let nb = null, pages = [], pe = [];
  let v = { x: 0, y: 0, z: 1 };
  let tool = 'pen';
  let undoStack = [], redoStack = [];
  const dirty = new Set(); const removed = new Set();
  let saveT = 0;

  // ---------- tool settings (remembered between sessions) ----------
  const DEF = {
    pen: { kind: 'fountain', c: '#1c1c1e', w: 3.2, custom: '#8a5a2b', brush: 'stars', bw: 26, neat: false },
    cover: { c: '#4263eb' },
    smooth: 2,   // hand-writing smoothing: 0 off, 1 medium, 2 strong
    hl: { c: '#ffd43b', w: 24, custom: '#ff8fb1' },
    eraser: { mode: 'part', size: 14 },
    shape: { type: 'line', c: '#1c1c1e', w: 3.2, custom: '#8a5a2b' },
    text: { c: '#1c1c1e', size: 30, custom: '#8a5a2b' },
  };
  let O = (() => { try { const s = JSON.parse(localStorage.getItem('zeszyt-tools')); return s ? { ...DEF, ...s } : structuredClone(DEF); } catch (e) { return structuredClone(DEF); } })();
  const saveOpts = () => localStorage.setItem('zeszyt-tools', JSON.stringify(O));
  const PEN_COLORS = ['#1c1c1e', '#2453c6', '#d2343c', '#1e8a4c', '#6b3fc4'];
  const HL_COLORS = ['#ffd43b', '#8ce99a', '#ff8fb1', '#74c0fc', '#ffa94d'];
  // your own colours, picked from the spectrum: one list for pen/shapes/text, one for the highlighter
  // Palettes you can edit: every colour (also the default ones) can be removed,
  // and your own colours are added from the spectrum. One palette for
  // pen/shapes/text, one for the highlighter.
  const uniq = (a) => [...new Set(a)];
  if (!Array.isArray(O.palInk)) O.palInk = uniq([...PEN_COLORS, ...(O.myInk || [])]);
  if (!Array.isArray(O.palHl)) O.palHl = uniq([...HL_COLORS, ...(O.myHl || [])]);
  delete O.myInk; delete O.myHl;
  [O.pen, O.shape, O.text].forEach((o) => { if (!O.palInk.includes(o.c)) O.palInk.push(o.c); });
  if (!O.palHl.includes(O.hl.c)) O.palHl.push(O.hl.c);
  const MAX_PAL = 14;
  const PEN_SIZES = [1.8, 3.2, 5.5], HL_SIZES = [14, 24, 36], ER_SIZES = [8, 14, 26], TEXT_SIZES = [22, 30, 44];

  const TOOLS = [
    ['pen', 'pen', 'Pióro (P)'], ['hl', 'highlighter', 'Zakreślacz (H)'], ['eraser', 'eraser', 'Gumka (E)'], ['lasso', 'lasso', 'Lasso (L)'],
    ['shape', 'shapes', 'Kształty (S)'], ['text', 'text', 'Tekst (T)'], '-', ['image', 'image', 'Wstaw obraz'], ['sticker', 'sticker', 'Naklejki'], ['laser', 'laser', 'Wskaźnik laserowy (K)'],
    '-', ['ruler', 'ruler', 'Linijka'], ['cover', 'cover', 'Zasłona: zakryj i ucz się'], ['calc', 'calc', 'Kalkulator'], ['timer', 'timer', 'Zegar i minutnik'], ['translate', 'translate', 'Tłumacz'],
  ];

  const top = (i) => i * (PH + GAP);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const r1 = (x) => Math.round(x * 10) / 10;

  // ======================= open / close =======================
  function init() {
    vp = $('viewport'); world = $('world'); ov = $('overlay'); octx = ov.getContext('2d'); ink = $('ink'); ictx = ink.getContext('2d'); paperCv = $('paperCv'); pctx = paperCv.getContext('2d');
    UI.fillIcons($('editor'));
    renderTools();
    $('edBack').onclick = close;
    $('edTitle').onclick = async () => { const t = await UI.prompt('Zmień nazwę', nb.title, 'Nazwa zeszytu'); if (t) { nb.title = t; $('edTitle').textContent = t; saveNb(nb); } };
    $('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
    $('btnPages').onclick = () => togglePanel();
    $('ppClose').onclick = () => togglePanel(false);
    $('btnAddPage').onclick = () => addPage(currentPage());
    $('btnMore').onclick = (e) => moreMenu(e.currentTarget);
    $('fileImage').onchange = (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) insertImages(fs); };
    bindInput();
    let lastW = 0;
    window.addEventListener('resize', refreshRect);
    new ResizeObserver(() => {
      refreshRect();
      if (!nb) return;
      resizeOverlay();
      if (Math.abs(vp.clientWidth - lastW) > 2) { lastW = vp.clientWidth; fitWidth(currentPage()); } else { clampView(); applyView(); }
    }).observe(vp);
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    window.addEventListener('pagehide', flush);
    window.addEventListener('pagehide', flush);
  }

  async function open(n) {
    nb = n;
    const loaded = await DB.getMany('pages', nb.pages);
    pages = loaded.map((p, i) => p || { id: nb.pages[i], nb: nb.id, paper: nb.paper, items: [] });
    if (!pages.length) { const p = { id: uid(), nb: nb.id, paper: nb.paper || 'lined', items: [] }; pages.push(p); nb.pages = [p.id]; dirty.add(p); }
    undoStack = []; redoStack = []; sel = null; editing = null;
    nb.opened = Date.now(); saveNb(nb);
    Widgets.clock.attach();
    $('library').hidden = true; $('editor').hidden = false;
    $('edTitle').textContent = nb.title;
    setTool(tool === 'image' ? 'pen' : tool);
    buildPages();
    resizeOverlay();
    fitWidth(0);
    updateUndoBtns();
    if (!$('pagesPanel').hidden) renderPanel();
  }
  function close() {
    commitText(); clearSel(); neatFinish(); flush();
    Widgets.closeAll(); document.querySelectorAll('.tool.live').forEach((b) => b.classList.remove('live'));
    pe.forEach(releaseCanvas);
    world.innerHTML = ''; pe = []; pages = []; nb = null;
    drawInk(false);
    $('editor').hidden = true; $('library').hidden = false;
    Library.render();
    if (App.reloadOnClose) setTimeout(() => location.reload(), 400);
  }

  // ======================= saving =======================
  function markDirty(page) { dirty.add(page); nb.updated = Date.now(); clearTimeout(saveT); saveT = setTimeout(flush, 1200); }
  function flush() {
    clearTimeout(saveT);
    if (!nb) return;
    const list = [...dirty]; dirty.clear();
    const gone = [...removed]; removed.clear();
    if (list.length) DB.putMany('pages', list).catch((e) => { console.error(e); UI.toast('Błąd zapisu — brak miejsca?'); });
    if (gone.length) DB.delMany('pages', gone);
    nb.pages = pages.map((p) => p.id);
    saveNb(nb);
  }

  // ======================= layout & view =======================
  function buildPages() {
    pe.forEach(releaseCanvas);
    world.innerHTML = '';
    pe = pages.map((p, i) => {
      const el = document.createElement('div'); el.className = 'page';
      el.style.cssText = `top:${top(i)}px;width:${PW}px;height:${PH}px`;
      const imgs = document.createElement('div'); imgs.className = 'layer-img';
      const txts = document.createElement('div'); txts.className = 'layer-txt';
      el.append(imgs, txts);
      world.appendChild(el);
      const rec = { el, imgs, txts, cache: null, cacheOk: false, ver: 0, page: p, nodes: new Map() };
      renderDom(rec);
      return rec;
    });
    const add = UI.h(`<button class="add-page">${ICON('plus')}<span>Dodaj stronę</span></button>`);
    add.style.cssText = `top:${top(pages.length)}px;width:${PW}px`;
    add.addEventListener('pointerup', (e) => { if (!gesture && !action) addPage(pages.length - 1); });
    world.appendChild(add);
    applyView();
    updateCanvases();
  }
  const contentH = () => top(pages.length) + 150;

  function fitWidth(pageIdx = currentPage()) {
    const W = vp.clientWidth;
    v.z = clamp((W - 36) / PW, 0.2, 3);
    if (W > 900 && PW * v.z > 980) v.z = 980 / PW;
    v.x = -(W / v.z - PW) / 2;
    v.y = top(pageIdx) - 16 / v.z;
    clampView(); applyView(); updateCanvases();
  }
  function clampView() {
    const W = vp.clientWidth, H = vp.clientHeight;
    const fit = (W - 36) / PW;
    v.z = clamp(v.z, fit * 0.35, Math.max(fit * 6, 4));
    if (PW * v.z <= W) v.x = -(W / v.z - PW) / 2;
    else v.x = clamp(v.x, -30 / v.z, PW - W / v.z + 30 / v.z);
    v.y = clamp(v.y, -60 / v.z, Math.max(-60 / v.z, contentH() - H / v.z + 40 / v.z));
  }
  function applyView() {
    world.style.transform = `translate(${-v.x * v.z}px, ${-v.y * v.z}px) scale(${v.z})`;
    const cur = currentPage();
    $('pageInd').textContent = `${cur + 1} / ${pages.length}`;
    drawOverlay();
    Widgets.ruler.setZoom(v.z);
    requestInk('fast');
    clearTimeout(sharpT);
    sharpT = setTimeout(() => requestInk('sharp'), gesture ? 160 : 70);
    if (sel) placeSelMenu();
  }
  function currentPage() {
    if (!vp) return 0;
    const cy = v.y + vp.clientHeight / v.z / 2.6;
    return clamp(Math.floor(cy / (PH + GAP)), 0, pages.length - 1);
  }
  function resizeOverlay() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    ov.width = ink.width = paperCv.width = Math.round(vp.clientWidth * dpr); ov.height = ink.height = paperCv.height = Math.round(vp.clientHeight * dpr);
    lastPaperKey = null; drawOverlay(); updateCanvases();
  }

  // ======================= ink =======================
  // Finished ink is drawn on one canvas that matches the screen pixel for pixel,
  // so it stays exactly as sharp as while writing. While panning or zooming we
  // show cheap cached page pictures and redraw sharp lines once movement stops.
  let paperCv = null, pctx = null;
  let ink = null, ictx = null, inkRaf = 0, inkWant = null, sharpT = 0;
  function pageTf(ctx, i) { ctx.setTransform(dpr * v.z, 0, 0, dpr * v.z, -v.x * v.z * dpr, (top(i) - v.y) * v.z * dpr); }
  // How long a full sharp redraw takes (smoothed). While it is cheap, the ink is
  // redrawn sharp on every frame, even while panning or pinching, so it never
  // shows a stretched picture. Only heavy pages fall back to cached pictures.
  const stats = { ink: 0, inkMs: 0, ovl: 0, ovlMs: 0, blit: 0, vec: 0, build: 0 };
  let sharpCost = 0;
  function requestInk(mode) {
    if (mode === 'fast' && sharpCost < 10) mode = 'sharp';
    inkWant = inkWant === 'sharp' || mode === 'sharp' ? 'sharp' : 'fast';
    if (!inkRaf) inkRaf = requestAnimationFrame(() => { inkRaf = 0; const m = inkWant; inkWant = null; drawInk(m === 'fast'); });
  }
  function updateCanvases() { clearTimeout(sharpT); requestInk('sharp'); }
  const minW = () => 1.25 / (dpr * v.z);   // never thinner than ~1 screen pixel
  // ---- finished ink ----
  // Light pages are drawn as vectors every time. Pages with many strokes get a
  // bitmap cache at exactly the screen's resolution, built in small slices while
  // idle; panning then only copies pixels (still perfectly sharp, because the
  // copy lands on whole device pixels). Zooming rebuilds it once the zoom settles.
  const MAX_CACHE_PX = 14e6, CACHE_MIN_ITEMS = 40;
  const cacheScale = () => dpr * v.z;
  const cacheable = (rec) => rec.page.items.length > CACHE_MIN_ITEMS && PW * PH * cacheScale() * cacheScale() <= MAX_CACHE_PX;
  const cacheValid = (rec) => rec.cache && rec.cacheOk && Math.abs(cacheScale() / rec.cacheRes - 1) < 0.0005;
  const invalidate = (rec) => { rec.cacheOk = false; rec.ver = (rec.ver || 0) + 1; };
  let lastPaperKey = null;
  function drawInk(fast) {
    if (!ictx) return;
    const t0 = performance.now();
    ictx.setTransform(1, 0, 0, 1, 0, 0);
    ictx.clearRect(0, 0, ink.width, ink.height);
    if (!nb) { pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, paperCv.width, paperCv.height); lastPaperKey = null; return; }
    // the paper only changes when the view or a page's paper changes
    const pkey = v.x + '|' + v.y + '|' + v.z + '|' + dpr + '|' + ink.width + 'x' + ink.height + '|' + pages.map((p) => p.paper).join(',');
    const drawPaper = pkey !== lastPaperKey;
    if (drawPaper) { pctx.setTransform(1, 0, 0, 1, 0, 0); pctx.clearRect(0, 0, paperCv.width, paperCv.height); lastPaperKey = pkey; }
    const W = vp.clientWidth / v.z, H = vp.clientHeight / v.z, k = cacheScale();
    const x0 = v.x, x1 = v.x + W, y0 = v.y, y1 = v.y + H, mw = minW();
    pe.forEach((rec, i) => {
      const t = top(i);
      if (t + PH < y0 - H || t > y1 + H) { releaseCanvas(rec); return; }
      if (t + PH < y0 || t > y1) return;
      // paper is drawn at screen resolution too, so its lines stay crisp when zoomed out
      if (drawPaper) { pageTf(pctx, i); Paper.draw(pctx, rec.page.paper, 1 / (dpr * v.z)); }
      const dk = Paper.isDark(rec.page.paper);
      if (cacheValid(rec)) {
        // copy of the cached page onto whole device pixels: no resampling, no blur
        ictx.setTransform(1, 0, 0, 1, Math.round(-v.x * k), Math.round((t - v.y) * k));
        ictx.drawImage(rec.cache, 0, 0);
        pageTf(ictx, i); drawCovers(rec, dk); stats.blit++;
        return;
      }
      if (fast && rec.cache && rec.cacheOk) {
        // heavy page while the zoom is still changing: show the (stale) picture scaled
        ictx.setTransform(1, 0, 0, 1, 0, 0); pageTf(ictx, i);
        ictx.drawImage(rec.cache, 0, 0, PW, PH); drawCovers(rec, dk); stats.blit++;
        return;
      }
      pageTf(ictx, i);
      const py0 = y0 - t, py1 = y1 - t;
      for (const it of rec.page.items) {
        if (it.t !== 'stroke') continue;
        const b = R.strokeBBox(it);
        if (b.x > x1 || b.x + b.w < x0 || b.y > py1 || b.y + b.h < py0) continue;
        R.drawStroke(ictx, it, mw, dk);
      }
      drawCovers(rec, dk); stats.vec++;
      if (!fast && cacheable(rec) && !rec.building) scheduleBuild(rec);
    });
    maskOutsidePages();
    const dt = performance.now() - t0;
    stats.ink++; stats.inkMs += dt;
    if (!fast) sharpCost = sharpCost * 0.6 + dt * 0.4;
  }
  function drawCovers(rec, dk) { for (const it of rec.page.items) if (it.t === 'cover') R.drawCover(ictx, it, dk, minW()); }
  // build (or rebuild) a page's bitmap cache a few milliseconds at a time
  function scheduleBuild(rec) {
    rec.building = true;
    setTimeout(() => buildSlice(rec), 90);
  }
  function buildSlice(rec) {
    if (!rec.building) return;
    const k = cacheScale();
    if (!nb || !pe.includes(rec) || !cacheable(rec)) { rec.building = false; return; }
    if (!rec.cache || Math.abs(k / rec.cacheRes - 1) > 0.0005 || rec.bver !== rec.ver) {
      if (!rec.cache) rec.cache = document.createElement('canvas');
      rec.cache.width = Math.round(PW * k); rec.cache.height = Math.round(PH * k);   // also clears it
      rec.cacheRes = rec.cache.width / PW; rec.cacheOk = false; rec.bidx = 0; rec.bver = rec.ver;
    }
    const c = rec.cache.getContext('2d'), res = rec.cacheRes, dk = Paper.isDark(rec.page.paper);
    c.setTransform(res, 0, 0, res, 0, 0);
    const items = rec.page.items, t0 = performance.now();
    while (rec.bidx < items.length && performance.now() - t0 < 6) { const it = items[rec.bidx++]; if (it.t === 'stroke') R.drawStroke(c, it, 1 / res, dk); }
    stats.build++;
    if (rec.bidx < items.length) { setTimeout(() => buildSlice(rec), 12); return; }
    rec.cacheOk = true; rec.building = false;
  }
  // add one stroke to the screen without redrawing everything
  function inkStroke(i, st) {
    const rec = pe[i];
    if (!ictx) return;
    pageTf(ictx, i);
    // drawn exactly like the live stroke (no clipping, which can make edges jagged)
    R.drawStroke(ictx, st, minW(), isDarkPage(i));
    drawCovers(rec, isDarkPage(i));
    maskOutsidePages();
    // keep a finished cache up to date; a cache that is still being built picks the stroke up itself
    if (cacheValid(rec)) { const c = rec.cache.getContext('2d'); c.setTransform(rec.cacheRes, 0, 0, rec.cacheRes, 0, 0); R.drawStroke(c, st, 1 / rec.cacheRes, isDarkPage(i)); }
    else if (!rec.building) invalidate(rec);
  }
  // ink that reaches past a page edge is wiped from the gaps between pages
  function maskOutsidePages() {
    const k = dpr * v.z;
    ictx.save(); ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.globalCompositeOperation = 'destination-out';
    ictx.beginPath(); ictx.rect(0, 0, ink.width, ink.height);
    pe.forEach((rec, i) => { ictx.rect(-v.x * k, (top(i) - v.y) * k, PW * k, PH * k); });
    ictx.fill('evenodd');
    ictx.restore();
  }
  const isDarkPage = (i) => !!pages[i] && Paper.isDark(pages[i].paper);
  function releaseCanvas(rec) { if (rec.cache) { rec.cache.width = rec.cache.height = 0; rec.cache = null; } rec.cacheOk = false; rec.building = false; }
  function renderInk(rec) { if (!rec) return; invalidate(rec); requestInk('sharp'); }
  function renderDom(rec) {
    const seen = new Set();
    for (const it of rec.page.items) {
      if (it.t !== 'img' && it.t !== 'text') continue;
      seen.add(it.id);
      let el = rec.nodes.get(it.id);
      if (!el) { el = document.createElement(it.t === 'img' ? 'img' : 'div'); rec.nodes.set(it.id, el); (it.t === 'img' ? rec.imgs : rec.txts).appendChild(el); }
      if (it.t === 'img') {
        if (el._src !== it.src) { el.src = it.src; el._src = it.src; }
        el.style.cssText = `left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px`;
      } else {
        if (el.textContent !== it.text) el.textContent = it.text;
        el.style.cssText = `left:${it.x}px;top:${it.y}px;width:${it.w}px;font-size:${it.size}px;color:${R.inkColor(it.c, Paper.isDark(rec.page.paper))};${editing && editing.it.id === it.id ? 'visibility:hidden' : ''}`;
      }
    }
    for (const [id, el] of rec.nodes) if (!seen.has(id)) { el.remove(); rec.nodes.delete(id); }
  }
  function refreshPage(i) { const rec = pe[i]; if (!rec) return; renderInk(rec); renderDom(rec); }

  // ======================= coordinates =======================
  let vpRect = null;
  const refreshRect = () => { vpRect = vp.getBoundingClientRect(); };
  function scr(e) { const r = vpRect || (vpRect = vp.getBoundingClientRect()); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  const toW = (s) => ({ x: s.x / v.z + v.x, y: s.y / v.z + v.y });
  function pageAtW(wy) {
    const i = Math.floor(wy / (PH + GAP));
    if (i < 0 || i >= pages.length) return -1;
    return wy - top(i) <= PH ? i : -1;
  }
  function nearestPage(wy) { return clamp(Math.round((wy - PH / 2) / (PH + GAP)), 0, pages.length - 1); }

  // ======================= undo / redo =======================
  function pushUndo(i) { undoStack.push({ k: 'items', page: pages[i], items: pages[i].items }); if (undoStack.length > 150) undoStack.shift(); redoStack = []; updateUndoBtns(); }
  function pushPagesUndo() { undoStack.push({ k: 'pages', list: pages.slice() }); redoStack = []; updateUndoBtns(); }
  function applyEntry(en, to) {
    if (en.k === 'items') {
      const i = pages.indexOf(en.page);
      to.push({ k: 'items', page: en.page, items: en.page.items });
      en.page.items = en.items;
      if (i >= 0) { refreshPage(i); markDirty(en.page); }
    } else {
      to.push({ k: 'pages', list: pages.slice() });
      const before = new Set(pages.map((p) => p.id));
      pages = en.list.slice();
      const after = new Set(pages.map((p) => p.id));
      before.forEach((id) => { if (!after.has(id)) removed.add(id); });
      pages.forEach((p) => { if (!before.has(p.id)) { removed.delete(p.id); dirty.add(p); } });
      buildPages(); markDirty(pages[0]);
      if (!$('pagesPanel').hidden) renderPanel();
    }
  }
  function undo() { neatCancel(); commitText(); clearSel(); const en = undoStack.pop(); if (en) applyEntry(en, redoStack); updateUndoBtns(); }
  function redo() { neatCancel(); commitText(); clearSel(); const en = redoStack.pop(); if (en) applyEntry(en, undoStack); updateUndoBtns(); }
  function updateUndoBtns() { $('btnUndo').disabled = !undoStack.length; $('btnRedo').disabled = !redoStack.length; }

  // ======================= input =======================
  const touches = new Map();   // pointerId -> screen point
  let action = null;           // current tool action (pen / mouse / one finger)
  let gesture = null;          // finger pan / zoom
  let inertia = 0;
  let pendingFocus = null;

  R.onStampLoad = () => { pe.forEach(invalidate); requestInk('sharp'); reqOverlay(); };
  function bindInput() {
    vp.addEventListener('pointerdown', onDown);
    vp.addEventListener('pointermove', onMove);
    vp.addEventListener('pointerup', onUp);
    vp.addEventListener('pointercancel', onCancel);
    vp.addEventListener('lostpointercapture', (e) => { if (action && action.id === e.pointerId) endAction(e); });
    // block Safari's own gestures (page zoom, magnifier, text selection)
    vp.addEventListener('touchstart', (e) => { if (!e.target.closest('textarea, .tool-opts, .sel-menu')) e.preventDefault(); }, { passive: false });
    vp.addEventListener('touchend', () => { if (pendingFocus) { pendingFocus.focus({ preventScroll: true }); pendingFocus = null; } });
    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('contextmenu', (e) => e.preventDefault());
    ['gesturestart', 'gesturechange'].forEach((t) => vp.addEventListener(t, (e) => e.preventDefault()));
  }
  function uiTarget(e) { return e.target.closest('textarea, .tool-opts, .sel-menu, .add-page'); }

  function onDown(e) {
    if (uiTarget(e)) return;
    if (editing) commitText();
    cancelAnimationFrame(inertia);
    if (e.pointerType === 'pen' && App.settings.penOnly == null) {
      App.settings.penOnly = true; App.saveSettings();
      UI.toast('Wykryto rysik: piszesz rysikiem, a palcem przewijasz');
    }
    const s = scr(e);
    try { vp.setPointerCapture(e.pointerId); } catch (_) {}
    if (e.pointerType === 'touch') { touchDown(e, s); return; }
    if (e.pointerType === 'mouse' && e.button !== 0) { gesture = newGesture([[e.pointerId, s]]); gesture.mouse = true; return; }
    if (action && action.touch) cancelAction();   // palm resting on the screen
    if (gesture && !gesture.mouse) return;
    startAction(e, s, false);
  }
  function touchDown(e, s) {
    touches.set(e.pointerId, s);
    const penOnly = App.settings.penOnly === true;
    if (gesture) { gesture.ids.add(e.pointerId); gesture.max = Math.max(gesture.max, gesture.ids.size); rebase(); return; }
    if (action && action.touch) {
      const a = action; cancelAction();
      gesture = newGesture([[a.id, touches.get(a.id) || s], [e.pointerId, s]]); gesture.t0 = a.t0; return;
    }
    if (action) { touches.delete(e.pointerId); return; } // pencil is writing: ignore the palm
    const w = toW(s);
    const rh = Widgets.ruler.hit(s);
    if (!penOnly || (sel && hitSel(w, s)) || (rh && rh.k !== 'edge')) { startAction(e, s, true); return; }
    gesture = newGesture([[e.pointerId, s]]);
    gesture.tapTool = tool === 'text' || tool === 'lasso';
  }
  function onMove(e) {
    if (e.pointerType === 'touch' || (gesture && gesture.mouse)) {
      if (touches.has(e.pointerId) || gesture && gesture.mouse) {
        touches.set(e.pointerId, scr(e));
        if (gesture && gesture.ids.has(e.pointerId)) { moveGesture(); return; }
      }
    }
    if (!action || action.id !== e.pointerId) {
      if (tool === 'eraser' && e.pointerType !== 'touch') { hover = scr(e); drawOverlay(); }
      return;
    }
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    const list = evs && evs.length ? evs : [e];
    for (const ev of list) action.move(scr(ev), ev);
    action.last = scr(e);
    if (action.predict) action.predict(e.getPredictedEvents ? e.getPredictedEvents().map(scr) : []);
  }
  function onUp(e) {
    if (gesture && gesture.ids.has(e.pointerId)) {
      touches.delete(e.pointerId);
      gesture.ids.delete(e.pointerId);
      if (!gesture.ids.size) endGesture(); else rebase();
      return;
    }
    touches.delete(e.pointerId);
    if (action && action.id === e.pointerId) endAction(e);
  }
  function onCancel(e) {
    if (action && action.id === e.pointerId && !action.touch) { endAction(e); return; } // keep what the pencil wrote
    if (action && action.id === e.pointerId) cancelAction();
    onUp(e);
  }
  function endAction(e) { const a = action; action = null; a.up(e ? scr(e) : a.last, e); }
  function cancelAction() { const a = action; action = null; if (a && a.cancel) a.cancel(); drawOverlay(); }

  // ---------- pan / zoom gestures ----------
  function newGesture(list) {
    const g = { ids: new Set(list.map((x) => x[0])), max: list.length, t0: performance.now(), moved: 0, hist: [] };
    list.forEach(([id, s]) => touches.set(id, s));
    gesture = g; rebase(); return g;
  }
  function centroid() {
    const pts = [...gesture.ids].map((id) => touches.get(id)).filter(Boolean);
    const c = pts.reduce((a, p) => ({ x: a.x + p.x / pts.length, y: a.y + p.y / pts.length }), { x: 0, y: 0 });
    const d = pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
    return { c, d, n: pts.length };
  }
  function rebase() { const { c, d, n } = centroid(); gesture.base = { c, d, n, z: v.z, wx: c.x / v.z + v.x, wy: c.y / v.z + v.y }; gesture.lastC = c; }
  function moveGesture() {
    const { c, d, n } = centroid(), b = gesture.base;
    if (n !== b.n) { rebase(); return; }
    let z = v.z;
    if (n >= 2 && b.d > 10) z = b.z * d / b.d;
    const W = vp.clientWidth, fit = (W - 36) / PW;
    z = clamp(z, fit * 0.35, Math.max(fit * 6, 4));
    v.z = z; v.x = b.wx - c.x / z; v.y = b.wy - c.y / z;
    gesture.moved += Math.hypot(c.x - gesture.lastC.x, c.y - gesture.lastC.y) + (n >= 2 ? Math.abs(d - (gesture.lastD || d)) : 0);
    gesture.lastC = c; gesture.lastD = d;
    gesture.hist.push({ t: performance.now(), x: c.x, y: c.y }); if (gesture.hist.length > 6) gesture.hist.shift();
    clampView(); applyView();
  }
  function endGesture() {
    const g = gesture; gesture = null;
    const dt = performance.now() - g.t0;
    if (g.moved < 14 && dt < 380 && !g.mouse) {
      if (g.max === 2) { undo(); UI.toast('Cofnięto', 900); return; }
      if (g.max >= 3) { redo(); UI.toast('Ponowiono', 900); return; }
      if (g.max === 1 && g.base) {
        const w = toW(g.lastC), pi = pageAtW(w.y), cv = tool !== 'lasso' && pi >= 0 && coverAt(pi, w.x, w.y - top(pi));
        if (cv) { toggleCover(pi, cv.id); return; }
      }
      if (g.max === 1 && g.tapTool && g.base) {   // tap with a finger while "pencil only" mode is on
        const w = toW(g.lastC);
        if (tool === 'text') textTap(w);
        else if (tool === 'lasso') { const pi = pageAtW(w.y); const hit = pi >= 0 && itemAt(pi, w.x, w.y - top(pi)); if (hit) setSel(pi, new Set([hit.id])); else clearSel(); }
        return;
      }
    }
    // momentum
    const h = g.hist;
    if (g.max === 1 && h.length >= 2) {
      const a = h[0], b = h[h.length - 1], t = b.t - a.t;
      if (t > 0 && performance.now() - b.t < 80) {
        let vx = (b.x - a.x) / t * 16, vy = (b.y - a.y) / t * 16;
        const step = () => {
          vx *= 0.94; vy *= 0.94;
          if (Math.abs(vx) + Math.abs(vy) < 0.4) { updateCanvases(); return; }
          v.x -= vx / v.z; v.y -= vy / v.z; clampView(); applyView();
          inertia = requestAnimationFrame(step);
        };
        inertia = requestAnimationFrame(step);
        return;
      }
    }
    updateCanvases();
  }
  function onWheel(e) {
    e.preventDefault();
    const s = scr(e);
    if (e.ctrlKey || e.metaKey) {
      const w = toW(s), z = v.z * Math.exp(-e.deltaY * 0.01);
      v.z = z; clampView(); v.x = w.x - s.x / v.z; v.y = w.y - s.y / v.z;
    } else { v.x += e.deltaX / v.z; v.y += e.deltaY / v.z; }
    clampView(); applyView();
  }

  // ======================= tool actions =======================
  function startAction(e, s, touch) {
    const w = toW(s);
    const base = { id: e.pointerId, touch, t0: performance.now(), last: s, move() {}, up() {}, cancel() {} };
    if (sel) {
      const h = hitSel(w, s);
      if (h) { action = Object.assign(base, selDrag(h, w)); return; }
      clearSel();
    }
    let a;
    const rh = Widgets.ruler.hit(s);
    if (rh && rh.k !== 'edge') { action = Object.assign(base, Widgets.ruler.drag(rh.k, s)); return; }
    if (rh && (tool === 'pen' || tool === 'hl')) a = ruledAction(s, rh.side);
    else if (tool === 'cover') a = coverAction(w, s);
    else if (tool === 'pen' || tool === 'hl') a = strokeAction(w, e);
    else if (tool === 'eraser') a = eraserAction(w, s);
    else if (tool === 'lasso') a = lassoAction(w);
    else if (tool === 'shape') a = shapeAction(w);
    else if (tool === 'text') a = { up: (s2) => { const w2 = toW(s2); if (Math.hypot(s2.x - s.x, s2.y - s.y) < 12) textTap(w2); } };
    else if (tool === 'laser') a = laserAction(s);
    if (a) action = Object.assign(base, a);
  }

  // ---------- pen & highlighter ----------
  let live = null;     // stroke being drawn {pi, s}
  function pressure(ev) { return ev.pointerType === 'pen' && ev.pressure > 0 ? ev.pressure : 0.5; }
  function strokeAction(w, e) {
    let pi = pageAtW(w.y); if (pi < 0) pi = nearestPage(w.y);
    const o = tool === 'hl' ? O.hl : O.pen;
    const ty = top(pi);
    let p = pressure(e);
    const st = { t: 'stroke', id: uid(), tool: tool === 'hl' ? 'hl' : 'pen', kind: tool === 'hl' ? 'ball' : o.kind, c: o.c, w: o.kind === 'stamp' && tool !== 'hl' ? (o.bw || 26) : o.w, ...(o.kind === 'stamp' && tool !== 'hl' ? { brush: o.brush || 'stars' } : {}), pts: [r1(w.x), r1(w.y - ty), Math.round(p * 100) / 100] };
    live = { pi, s: st };
    // Holding the pencil still turns the stroke into a clean shape:
    //  - highlighter: always a straight line (level if it is almost horizontal)
    //  - pen: a line, circle, rectangle or triangle when one is recognised
    // If you keep writing after a pause, the stroke goes back to your own line,
    // so a slow highlight or a short pause never cuts the stroke off.
    const isHl = st.tool === 'hl';
    let holdT = 0, snapped = null, still = null, raw = null;
    // a straight line; one that is almost level or almost upright becomes exactly level / upright
    const hlLine = (x0, y0, x1, y1) => {
      if (Math.abs(y1 - y0) < Math.abs(x1 - x0) * 0.1) y1 = y0;
      else if (Math.abs(x1 - x0) < Math.abs(y1 - y0) * 0.1) x1 = x0;
      return [x0, y0, 0.5, r1(x1), r1(y1), 0.5];
    };
    const arm = (s) => {
      still = s; clearTimeout(holdT);
      holdT = setTimeout(() => {
        if (snapped || st.pts.length < 9) return;
        const n = st.pts.length;
        let shp = null;
        if (isHl) shp = { type: 'line', pts: hlLine(st.pts[0], st.pts[1], st.pts[n - 3], st.pts[n - 2]) };
        else {
          shp = recognize(st.pts);
          // not a known shape: a fairly straight stroke becomes one straight line
          if (!shp) {
            const q = st.pts, m = q.length, ex = q[m - 3] - q[0], ey = q[m - 2] - q[1], chord = Math.hypot(ex, ey);
            let len = 0; for (let i = 3; i < m; i += 3) len += Math.hypot(q[i] - q[i - 3], q[i + 1] - q[i - 2]);
            // ballpoint: holding always makes a straight line; fountain pen only if the stroke was fairly straight
            const ball = st.kind !== 'fountain';
            if (len > 25 && chord > 8 && (ball || chord > len * 0.55)) shp = { type: 'line', pts: [q[0], q[1], 0.5, q[m - 3], q[m - 2], 0.5] };
          }
          if (shp && shp.type === 'line') shp.pts = hlLine(shp.pts[0], shp.pts[1], shp.pts[3], shp.pts[4]);
        }
        if (!shp) return;
        raw = st.pts.slice(); shp.from = raw.length;
        snapped = shp; st.pts = shp.pts; st.sharp = true; reqOverlay();
      }, 600);
    };
    arm(null);
    reqOverlay();
    return {
      move(s, ev) {
        const wp = toW(s);
        const x = wp.x, y = wp.y - ty;
        if (snapped) {
          if (snapped.type === 'line') {   // the end of a straight line follows the pencil
            raw.push(r1(x), r1(y), Math.round(p * 100) / 100);
            const x0 = snapped.pts[0], y0 = snapped.pts[1];
            // ...unless the pencil clearly leaves that line (e.g. moves on to the next row)
            let off = 0;
            for (let i = snapped.from; i < raw.length; i += 3) off = Math.max(off, segDist(raw[i], raw[i + 1], x0, y0, x, y));
            if (off > Math.max(st.w * 0.9, 14)) { st.pts = raw; st.sharp = false; snapped = null; raw = null; reqOverlay(); return; }
            st.pts = hlLine(x0, y0, x, y);
            reqOverlay(); return;
          }
          if (Math.hypot(s.x - still.x, s.y - still.y) < 14) return;
          // kept writing after the pause: undo the shape and continue the real stroke
          st.pts = raw; st.sharp = false; snapped = null; raw = null;
        }
        const n = st.pts.length, lx = st.pts[n - 3], ly = st.pts[n - 2];
        if (Math.hypot(x - lx, y - ly) * v.z < 1.2) return;
        p = p * 0.65 + pressure(ev) * 0.35;
        st.pts.push(r1(x), r1(y), Math.round(p * 100) / 100);
        if (!still || Math.hypot(s.x - still.x, s.y - still.y) > 2.5) arm(s);
        reqOverlay();
      },
      predict(list) {   // where the pencil is about to be: shown only, never saved
        if (!live || snapped) return;
        const last = st.pts.length - 3;
        live.pred = list.slice(0, 4).flatMap((s2) => { const wp = toW(s2); return [r1(wp.x), r1(wp.y - ty), st.pts[last + 2]]; });
        reqOverlay();
      },
      up() {
        clearTimeout(holdT);
        live = null;
        if (!st.sharp) st.pts = smoothPts(st.pts);
        const nm = tool === 'pen' && st.kind !== 'stamp' && !st.sharp ? neatMode() : false;
        if (nm) st.pts = Beautify.stroke(st.pts, st.w);
        const page = pages[pi];
        pushUndo(pi);
        page.items = [...page.items, st];
        inkStroke(pi, st);
        markDirty(page); drawOverlay();
        if (nm === 'line') neatAdd(pi, st);
      },
      cancel() { clearTimeout(holdT); live = null; drawOverlay(); },
    };
  }

  // ---------- "ładne pismo": after a short pause the word / line just written is made upright and level ----------
  // O.pen.neat: false | 'stroke' (tidy every stroke) | 'line' (also level and straighten the whole word / line)
  const neatMode = () => (O.pen.neat === true ? 'stroke' : O.pen.neat || false);
  let neatG = null;   // { pi, ids, x0, y0, x1, y1, timer }
  function neatAdd(pi, st) {
    const b = R.strokeBBox(st), lh = 60;
    if (neatG && neatG.pi === pi && b.x < neatG.x1 + 190 && b.x + b.w > neatG.x0 - 190 && b.y < neatG.y1 + lh && b.y + b.h > neatG.y0 - lh) {
      neatG.ids.push(st.id); neatG.x0 = Math.min(neatG.x0, b.x); neatG.y0 = Math.min(neatG.y0, b.y); neatG.x1 = Math.max(neatG.x1, b.x + b.w); neatG.y1 = Math.max(neatG.y1, b.y + b.h);
    } else {
      neatFinish();
      neatG = { pi, ids: [st.id], x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h, timer: 0 };
    }
    clearTimeout(neatG.timer); neatG.timer = setTimeout(neatFinish, 1500);
  }
  function neatCancel() { if (neatG) { clearTimeout(neatG.timer); neatG = null; } }
  function neatFinish() {
    const g = neatG; neatG = null;
    if (!g) return;
    clearTimeout(g.timer);
    const page = pages[g.pi];
    if (!page || neatMode() !== 'line') return;
    const ids = new Set(g.ids), list = page.items.filter((it) => it.t === 'stroke' && ids.has(it.id));
    if (list.length < 3) return;
    const t = Beautify.analyse(list);
    if (!t) return;
    pushUndo(g.pi);
    page.items = page.items.map((it) => (ids.has(it.id) && it.t === 'stroke' ? { ...it, pts: Beautify.apply(it.pts, t) } : it));
    refreshPage(g.pi); markDirty(page);
  }

  // ---------- ruler: a straight line along the ruler's edge ----------
  function ruledAction(s0, side) {
    const R_ = Widgets.ruler, w0 = toW(s0);
    let pi = pageAtW(w0.y); if (pi < 0) pi = nearestPage(w0.y);
    const ty = top(pi), o = tool === 'hl' ? O.hl : O.pen;
    const toP = (s) => { const q = toW(R_.edge(s, side)); return [r1(q.x), r1(q.y - ty)]; };
    const p0 = toP(s0);
    const st = { t: 'stroke', id: uid(), tool: tool === 'hl' ? 'hl' : 'pen', kind: o.kind === 'stamp' && tool !== 'hl' ? 'stamp' : 'ball', c: o.c, w: o.kind === 'stamp' && tool !== 'hl' ? (o.bw || 26) : o.w, ...(o.kind === 'stamp' && tool !== 'hl' ? { brush: o.brush || 'stars' } : {}), sharp: true, pts: [p0[0], p0[1], 0.5, p0[0], p0[1], 0.5] };
    live = { pi, s: st };
    reqOverlay();
    return {
      move(s) { const p = toP(s); st.pts = [p0[0], p0[1], 0.5, p[0], p[1], 0.5]; reqOverlay(); },
      up() {
        live = null;
        if (Math.hypot(st.pts[3] - st.pts[0], st.pts[4] - st.pts[1]) < 1) { drawOverlay(); return; }
        const page = pages[pi]; pushUndo(pi); page.items = [...page.items, st];
        inkStroke(pi, st); markDirty(page); drawOverlay();
      },
      cancel() { live = null; drawOverlay(); },
    };
  }

  // ---------- "zasłona": rectangles that hide words so you can test yourself ----------
  let coverLive = null;
  function coverAt(pi, x, y) {
    const l = pages[pi].items;
    for (let i = l.length - 1; i >= 0; i--) { const it = l[i]; if (it.t === 'cover' && x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h) return it; }
    return null;
  }
  function toggleCover(pi, id, to) {
    const page = pages[pi];
    page.items = page.items.map((it) => (it.id === id ? { ...it, open: to == null ? !it.open : to } : it));
    markDirty(page); requestInk('sharp');
    if (sel && sel.pi === pi) { sel.bb = selBBox(); }
  }
  function coverAll(open) {
    const pi = currentPage(), page = pages[pi];
    if (!page.items.some((it) => it.t === 'cover')) { UI.toast('Brak zasłon na tej stronie', 1200); return; }
    page.items = page.items.map((it) => (it.t === 'cover' ? { ...it, open } : it));
    markDirty(page); requestInk('sharp');
  }
  function coverAction(w0, s0) {
    let pi = pageAtW(w0.y); if (pi < 0) pi = nearestPage(w0.y);
    const ty = top(pi), x0 = w0.x, y0 = w0.y - ty;
    const rect = (w) => { const x1 = w.x, y1 = w.y - ty; return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) }; };
    return {
      move(s) { if (Math.hypot(s.x - s0.x, s.y - s0.y) < 8 && !coverLive) return; coverLive = { pi, ...rect(toW(s)) }; reqOverlay(); },
      up(s) {
        const moved = coverLive; coverLive = null; drawOverlay();
        if (!moved || moved.w * v.z < 14 || moved.h * v.z < 10) {   // a tap: open / close the rectangle under it
          const hit = coverAt(pi, x0, y0); if (hit) toggleCover(pi, hit.id); return;
        }
        const page = pages[pi], it = { t: 'cover', id: uid(), x: r1(Math.max(0, moved.x)), y: r1(Math.max(0, moved.y)), w: r1(Math.min(moved.w, PW - moved.x)), h: r1(moved.h), c: O.cover.c, open: false };
        pushUndo(pi); page.items = [...page.items, it]; markDirty(page); requestInk('sharp');
      },
      cancel() { coverLive = null; drawOverlay(); },
    };
  }

  // Smoothing: the line is resampled to even steps and then gently averaged
  // with its neighbours, which irons out the small shakes of the hand and of
  // the pencil sensor while keeping the shape of the letters. Pressure is
  // averaged too, so the fountain pen's width changes softly.
  const SMOOTH_PASSES = [0, 5, 12];
  function smoothPts(f, level = O.smooth) {
    const passes = SMOOTH_PASSES[level] || 0, n = f.length / 3;
    if (!passes || n < 4) return f;
    const step = 1.1, X = [f[0]], Y = [f[1]], P = [f[2]];
    let carry = 0;
    for (let i = 1; i < n; i++) {
      const ax = f[i * 3 - 3], ay = f[i * 3 - 2], ap = f[i * 3 - 1], bx = f[i * 3], by = f[i * 3 + 1], bp = f[i * 3 + 2];
      const d = Math.hypot(bx - ax, by - ay);
      let t = step - carry;
      while (t <= d) { const k = t / d; X.push(ax + (bx - ax) * k); Y.push(ay + (by - ay) * k); P.push(ap + (bp - ap) * k); t += step; }
      carry = d - (t - step);
    }
    const lx = f[n * 3 - 3], ly = f[n * 3 - 2];
    if (Math.hypot(lx - X[X.length - 1], ly - Y[Y.length - 1]) > 0.05) { X.push(lx); Y.push(ly); P.push(f[n * 3 - 1]); }
    const m = X.length;
    if (m < 4) return f;
    // short strokes (dots, commas, i-dots) get fewer passes so they keep their shape
    const k = Math.min(passes, Math.floor(m / 3));
    const tx = new Float64Array(m), tyy = new Float64Array(m), tp = new Float64Array(m);
    for (let r = 0; r < k; r++) {
      for (let i = 1; i < m - 1; i++) { tx[i] = (X[i - 1] + 2 * X[i] + X[i + 1]) / 4; tyy[i] = (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4; tp[i] = (P[i - 1] + 2 * P[i] + P[i + 1]) / 4; }
      for (let i = 1; i < m - 1; i++) { X[i] = tx[i]; Y[i] = tyy[i]; P[i] = tp[i]; }
    }
    const out = [];
    for (let i = 0; i < m; i++) out.push(r1(X[i]), r1(Y[i]), Math.round(P[i] * 100) / 100);
    return out;
  }

  // shape recognition when the pen is held still at the end of a stroke
  function recognize(flat) {
    const P = []; for (let i = 0; i < flat.length; i += 3) P.push([flat[i], flat[i + 1]]);
    let len = 0; for (let i = 1; i < P.length; i++) len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (len < 25) return null;
    const s = P[0], e = P[P.length - 1], chord = Math.hypot(e[0] - s[0], e[1] - s[1]);
    if (chord > len * 0.85) return { type: 'line', pts: [s[0], s[1], 0.5, e[0], e[1], 0.5] };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    P.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    const size = Math.max(x1 - x0, y1 - y0);
    if (chord > size * 0.3 || size < 20) return null;
    let simp = rdp(P, size * 0.09);
    if (Math.hypot(simp[0][0] - simp[simp.length - 1][0], simp[0][1] - simp[simp.length - 1][1]) < size * 0.3) simp.pop();
    // drop corners that are almost straight (cyclically)
    let changed = true;
    while (changed && simp.length > 3) {
      changed = false;
      for (let i = 0; i < simp.length; i++) {
        const a = simp[(i - 1 + simp.length) % simp.length], b = simp[i], c = simp[(i + 1) % simp.length];
        const ang = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]));
        const turn = Math.min(ang, 2 * Math.PI - ang);
        if (turn < 0.45) { simp.splice(i, 1); changed = true; break; }
      }
    }
    const poly = (pts) => { const out = []; pts.concat([pts[0]]).forEach(([x, y]) => out.push(r1(x), r1(y), 0.5)); return out; };
    if (simp.length === 3) return { type: 'tri', pts: poly(simp) };
    if (simp.length === 4) {
      const aligned = simp.every((p, i) => { const q = simp[(i + 1) % 4]; const a = Math.abs(Math.atan2(q[1] - p[1], q[0] - p[0])) % (Math.PI / 2); return a < 0.26 || a > Math.PI / 2 - 0.26; });
      return { type: 'rect', pts: poly(aligned ? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] : simp) };
    }
    return { type: 'ellipse', pts: ellipsePts(x0, y0, x1, y1) };
  }
  function rdp(P, eps) {
    if (P.length < 3) return P.slice();
    const [a, b] = [P[0], P[P.length - 1]];
    let md = 0, mi = 0;
    for (let i = 1; i < P.length - 1; i++) { const d = segDist(P[i][0], P[i][1], a[0], a[1], b[0], b[1]); if (d > md) { md = d; mi = i; } }
    if (md <= eps) return [a, b];
    const l = rdp(P.slice(0, mi + 1), eps), r = rdp(P.slice(mi), eps);
    return l.slice(0, -1).concat(r);
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = clamp(t, 0, 1);
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }
  function ellipsePts(x0, y0, x1, y1) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2, out = [];
    for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2; out.push(r1(cx + rx * Math.cos(a)), r1(cy + ry * Math.sin(a)), 0.5); }
    return out;
  }

  // ---------- shapes ----------
  let shapeLive = null;
  function shapeAction(w) {
    let pi = pageAtW(w.y); if (pi < 0) pi = nearestPage(w.y);
    const ty = top(pi), x0 = w.x, y0 = w.y - ty;
    const st = { t: 'stroke', id: uid(), tool: 'pen', kind: 'ball', c: O.shape.c, w: O.shape.w, sharp: true, pts: [] };
    shapeLive = { pi, s: st };
    const build = (x1, y1) => {
      const P = (...a) => { const o = []; for (let i = 0; i < a.length; i += 2) o.push(r1(a[i]), r1(a[i + 1]), 0.5); return o; };
      const t = O.shape.type;
      if (t === 'line') return P(x0, y0, x1, y1);
      if (t === 'arrow') {
        const ang = Math.atan2(y1 - y0, x1 - x0), L = Math.min(36, Math.hypot(x1 - x0, y1 - y0) * 0.4) + st.w * 2;
        return P(x0, y0, x1, y1, x1 - L * Math.cos(ang - 0.45), y1 - L * Math.sin(ang - 0.45), x1, y1, x1 - L * Math.cos(ang + 0.45), y1 - L * Math.sin(ang + 0.45));
      }
      if (t === 'rect') return P(x0, y0, x1, y0, x1, y1, x0, y1, x0, y0);
      if (t === 'tri') return P((x0 + x1) / 2, y0, x1, y1, x0, y1, (x0 + x1) / 2, y0);
      return ellipsePts(x0, y0, x1, y1);
    };
    return {
      move(s) { const wp = toW(s); st.pts = build(wp.x, wp.y - ty); reqOverlay(); },
      up() {
        shapeLive = null;
        if (st.pts.length < 6) { drawOverlay(); return; }
        const b = R.strokeBBox(st); if (b.w < 6 && b.h < 6) { drawOverlay(); return; }
        pushUndo(pi); pages[pi].items = [...pages[pi].items, st]; renderInk(pe[pi]); markDirty(pages[pi]); drawOverlay();
      },
      cancel() { shapeLive = null; },
    };
  }

  // ---------- eraser ----------
  let hover = null;
  function eraserAction(w, s) {
    let pi = pageAtW(w.y); if (pi < 0) pi = nearestPage(w.y);
    let snap = false, prev = w, raf = 0;
    hover = s;
    const doErase = (a, b) => {
      const r = O.eraser.size / v.z, ty = top(pi), page = pages[pi];
      const dist = Math.hypot(b.x - a.x, b.y - a.y), steps = Math.max(1, Math.ceil(dist / (r * 0.5)));
      let items = page.items, changed = false;
      for (let k = 1; k <= steps; k++) {
        const x = a.x + (b.x - a.x) * k / steps, y = a.y + (b.y - a.y) * k / steps - ty;
        const out = [];
        for (const it of items) {
          if (it.t !== 'stroke') { out.push(it); continue; }
          const bb = R.strokeBBox(it);
          if (x < bb.x - r || x > bb.x + bb.w + r || y < bb.y - r || y > bb.y + bb.h + r) { out.push(it); continue; }
          const rr = r + it.w / 2;
          if (O.eraser.mode === 'whole') { if (strokeHit(it, x, y, rr)) changed = true; else out.push(it); }
          else { const parts = splitStroke(it, x, y, rr); if (parts) { changed = true; out.push(...parts); } else out.push(it); }
        }
        items = out;
      }
      if (changed) {
        if (!snap) { pushUndo(pi); snap = true; }
        page.items = items; markDirty(page);
        if (!raf) raf = requestAnimationFrame(() => { raf = 0; renderInk(pe[pi]); });
      }
    };
    doErase(w, w);
    return {
      move(s2) { hover = s2; const wp = toW(s2); doErase(prev, wp); prev = wp; reqOverlay(); },
      up() { hover = null; renderInk(pe[pi]); drawOverlay(); },
      cancel() { hover = null; },
    };
  }
  function strokeHit(st, x, y, r) {
    const p = st.pts, n = p.length / 3;
    if (n === 1) return Math.hypot(p[0] - x, p[1] - y) <= r;
    for (let i = 1; i < n; i++) if (segDist(x, y, p[i * 3 - 3], p[i * 3 - 2], p[i * 3], p[i * 3 + 1]) <= r) return true;
    return false;
  }
  function splitStroke(st, x, y, r) {
    if (!strokeHit(st, x, y, r)) return null;
    // add points on long segments so the cut is precise
    const p = st.pts, d = [];
    for (let i = 0; i < p.length; i += 3) {
      if (i) {
        const ax = p[i - 3], ay = p[i - 2], ap = p[i - 1], L = Math.hypot(p[i] - ax, p[i + 1] - ay), k = Math.floor(L / 2.5);
        for (let j = 1; j < k; j++) { const t = j / k; d.push(ax + (p[i] - ax) * t, ay + (p[i + 1] - ay) * t, ap + (p[i + 2] - ap) * t); }
      }
      d.push(p[i], p[i + 1], p[i + 2]);
    }
    const parts = []; let cur = [];
    for (let i = 0; i < d.length; i += 3) {
      if (Math.hypot(d[i] - x, d[i + 1] - y) <= r) { if (cur.length >= 6) parts.push(cur); cur = []; }
      else cur.push(r1(d[i]), r1(d[i + 1]), d[i + 2]);
    }
    if (cur.length >= 6) parts.push(cur);
    return parts.map((pts) => ({ ...st, id: uid(), pts }));
  }

  // ---------- lasso & selection ----------
  let sel = null;        // { pi, ids:Set, bb }
  let lassoPts = null;   // { pi, pts:[[x,y]] } in page coordinates
  function lassoAction(w) {
    let pi = pageAtW(w.y); if (pi < 0) pi = nearestPage(w.y);
    const ty = top(pi);
    lassoPts = { pi, pts: [[w.x, w.y - ty]] };
    return {
      move(s) { const wp = toW(s); lassoPts.pts.push([wp.x, wp.y - ty]); reqOverlay(); },
      up() {
        const poly = lassoPts.pts; lassoPts = null;
        let span = 0; poly.forEach(([x, y]) => { span = Math.max(span, Math.hypot(x - poly[0][0], y - poly[0][1])); });
        if (poly.length < 3 || span * v.z < 10) {
          const hit = itemAt(pi, poly[0][0], poly[0][1]);
          if (hit) setSel(pi, new Set([hit.id])); else drawOverlay();
          return;
        }
        const ids = new Set();
        for (const it of pages[pi].items) {
          if (it.t === 'stroke') {
            const p = it.pts, n = p.length / 3; let inside = 0;
            for (let i = 0; i < n; i++) if (inPoly(p[i * 3], p[i * 3 + 1], poly)) inside++;
            if (inside / n > 0.5) ids.add(it.id);
          } else { const b = itemBBox(it, pi); if (inPoly(b.x + b.w / 2, b.y + b.h / 2, poly)) ids.add(it.id); }
        }
        if (ids.size) setSel(pi, ids); else drawOverlay();
      },
      cancel() { lassoPts = null; },
    };
  }
  // topmost photo or text under a point (page coordinates)
  function itemAt(pi, x, y, only) {
    const list = pages[pi].items;
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      if (it.t === 'stroke' || (only && !only.has(it.id))) continue;
      const b = itemBBox(it, pi);
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return it;
    }
    return null;
  }
  function inPoly(x, y, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function itemBBox(it, pi) {
    if (it.t === 'stroke') return R.strokeBBox(it);
    if (it.t === 'img' || it.t === 'cover') return { x: it.x, y: it.y, w: it.w, h: it.h };
    const node = pe[pi] && pe[pi].nodes.get(it.id);
    const h = node && node.offsetHeight ? node.offsetHeight : R.textHeight(it);
    return { x: it.x, y: it.y, w: it.w, h };
  }
  function selBBox() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const it of pages[sel.pi].items) if (sel.ids.has(it.id)) {
      const b = itemBBox(it, sel.pi);
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function setSel(pi, ids) {
    sel = { pi, ids }; sel.bb = selBBox();
    if (!isFinite(sel.bb.x)) { clearSel(); return; }
    showSelMenu(); drawOverlay();
  }
  function clearSel() { if (!sel) return; sel = null; $('selMenu').hidden = true; drawOverlay(); }
  function hitSel(w, s) {
    if (!sel) return null;
    const ty = top(sel.pi), b = sel.bb, pad = 10 / v.z;
    const x = w.x, y = w.y - ty;
    if (Math.hypot(x - (b.x + b.w), y - (b.y + b.h)) < 22 / v.z) return 'resize';
    if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad) return 'move';
    return null;
  }
  function transformItem(it, f) {
    // f: { dx, dy, s, ax, ay } — scale around (ax, ay) then shift
    const X = (x) => (x - f.ax) * f.s + f.ax + f.dx, Y = (y) => (y - f.ay) * f.s + f.ay + f.dy;
    if (it.t === 'stroke') {
      const p = it.pts.slice();
      for (let i = 0; i < p.length; i += 3) { p[i] = r1(X(p[i])); p[i + 1] = r1(Y(p[i + 1])); }
      return { ...it, pts: p, w: r1(it.w * f.s) || it.w };
    }
    if (it.t === 'img' || it.t === 'cover') return { ...it, x: X(it.x), y: Y(it.y), w: it.w * f.s, h: it.h * f.s };
    return { ...it, x: X(it.x), y: Y(it.y), w: it.w * f.s, size: Math.max(6, it.size * f.s) };
  }
  function selDrag(kind, w0) {
    const pi = sel.pi, page = pages[pi], orig = page.items, bb0 = { ...sel.bb };
    let moved = false, raf = 0;
    $('selMenu').hidden = true;
    const apply = (f) => {
      page.items = orig.map((it) => (sel.ids.has(it.id) ? transformItem(it, f) : it));
      sel.bb = selBBox();
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; refreshPage(pi); drawOverlay(); });
    };
    return {
      move(s) {
        const w = toW(s);
        if (!moved) { if (Math.hypot(w.x - w0.x, w.y - w0.y) * v.z < 3) return; moved = true; undoStack.push({ k: 'items', page, items: orig }); redoStack = []; updateUndoBtns(); }
        if (kind === 'move') apply({ dx: w.x - w0.x, dy: w.y - w0.y, s: 1, ax: 0, ay: 0 });
        else {
          const ty = top(pi), px = w.x, py = w.y - ty;
          const sc = clamp(((px - bb0.x) + (py - bb0.y)) / (bb0.w + bb0.h), 0.1, 10);
          apply({ dx: 0, dy: 0, s: sc, ax: bb0.x, ay: bb0.y });
        }
      },
      up(s) {
        if (moved) { markDirty(page); cancelAnimationFrame(raf); raf = 0; refreshPage(pi); sel.bb = selBBox(); }
        else if (kind === 'move' && tool !== 'lasso') { clearSel(); return; }
        else if (kind === 'move' && sel.ids.size > 1) {
          const w = toW(s), hit = itemAt(pi, w.x, w.y - top(pi), sel.ids);
          if (hit) { setSel(pi, new Set([hit.id])); return; }
        }
        showSelMenu(); drawOverlay();
      },
      cancel() { page.items = orig; refreshPage(pi); showSelMenu(); },
    };
  }
  function showSelMenu() {
    const m = $('selMenu');
    m.innerHTML = '';
    const items = pages[sel.pi].items.filter((it) => sel.ids.has(it.id));
    const canColor = items.some((it) => it.t !== 'img');
    const btn = (icon, text, fn) => { const b = UI.h(`<button>${ICON(icon)}<span>${text}</span></button>`); b.onclick = fn; m.appendChild(b); };
    if (canColor) btn('palette', 'Kolor', (e) => colorMenu(e.currentTarget));
    if (items.length === 1 && items[0].t === 'img') {
      const pi = sel.pi, it = items[0];
      btn('crop', 'Przytnij', () => cropImage(pi, it));
      btn('sticker', 'Naklejka', async () => { await Stickers.addOwn(it.src); UI.toast('Dodano do „Moje naklejki”'); });
    }
    btn('copy', 'Duplikuj', duplicateSel);
    btn('trash', 'Usuń', deleteSel);
    m.hidden = false;
    placeSelMenu();
  }
  function placeSelMenu() {
    const m = $('selMenu'); if (m.hidden || !sel) return;
    const b = sel.bb, ty = top(sel.pi);
    const sx = (b.x + b.w / 2 - v.x) * v.z, sy = (b.y + ty - v.y) * v.z;
    const W = vp.clientWidth, mw = m.offsetWidth, mh = m.offsetHeight;
    let y = sy - mh - 14; if (y < 60) y = (b.y + b.h + ty - v.y) * v.z + 16;
    m.style.left = clamp(sx - mw / 2, 8, W - mw - 8) + 'px'; m.style.top = clamp(y, 8, vp.clientHeight - mh - 8) + 'px';
  }
  function colorMenu(anchor) {
    const cols = uniq([...O.palInk, ...O.palHl, '#ffffff']);
    UI.menu(anchor, cols.map((c) => ({ text: c === '#ffffff' ? 'biały' : ' ', icon: null, on: () => recolor(c), _c: c })), { align: 'left' });
    // replace the plain rows with colour dots
    const menu = document.querySelector('.menu');
    menu.classList.add('color-menu');
    menu.innerHTML = '';
    const row = UI.h('<div class="sel-colors"></div>');
    cols.forEach((c) => { const b = UI.h(`<button class="col" style="--c:${c}" aria-label="${c}"></button>`); b.onclick = () => { UI.closeMenu(); recolor(c); }; row.appendChild(b); });
    menu.appendChild(row);
    menu.style.minWidth = '0';
  }
  function recolor(c) {
    const page = pages[sel.pi]; pushUndo(sel.pi);
    page.items = page.items.map((it) => (sel.ids.has(it.id) && it.t !== 'img' ? { ...it, c } : it));
    refreshPage(sel.pi); markDirty(page);
  }
  function duplicateSel() {
    const page = pages[sel.pi]; pushUndo(sel.pi);
    const ids = new Set(), add = [];
    page.items.forEach((it) => { if (sel.ids.has(it.id)) { const n = transformItem(it, { dx: 30, dy: 30, s: 1, ax: 0, ay: 0 }); n.id = uid(); ids.add(n.id); add.push(n); } });
    page.items = [...page.items, ...add];
    refreshPage(sel.pi); markDirty(page); setSel(sel.pi, ids);
  }
  function deleteSel() {
    const page = pages[sel.pi]; pushUndo(sel.pi);
    page.items = page.items.filter((it) => !sel.ids.has(it.id));
    const pi = sel.pi; clearSel(); refreshPage(pi); markDirty(page);
  }

  // ---------- text ----------
  let editing = null;
  function textTap(w) {
    let pi = pageAtW(w.y); if (pi < 0) return;
    const x = w.x, y = w.y - top(pi);
    const hit = pages[pi].items.slice().reverse().find((it) => { if (it.t !== 'text') return false; const b = itemBBox(it, pi); return x >= b.x - 8 && x <= b.x + b.w + 8 && y >= b.y - 8 && y <= b.y + b.h + 8; });
    openText(pi, x, y, hit || null);
  }
  function openText(pi, x, y, item) {
    commitText();
    const size = item ? item.size : O.text.size;
    let it = item;
    if (!it) {
      let w = Math.min(600, PW - x - 40);
      if (w < 220) { w = 220; x = PW - 260; }
      it = { t: 'text', id: uid(), x: r1(x), y: r1(y - size * 0.65), w, text: '', size, c: O.text.c };
    }
    const rec = pe[pi];
    const ta = document.createElement('textarea');
    ta.className = 'txt-edit' + (isDarkPage(pi) ? ' dark' : '');
    ta.setAttribute('autocapitalize', 'sentences');
    ta.style.cssText = `left:${it.x}px;top:${it.y}px;width:${it.w}px;font-size:${it.size}px;color:${R.inkColor(it.c, isDarkPage(pi))};min-height:${it.size * R.LH}px`;
    ta.value = it.text;
    const fit = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
    ta.addEventListener('input', fit);
    ta.addEventListener('blur', () => setTimeout(() => { if (editing && editing.ta === ta) commitText(); }, 0));
    ta.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); ta.blur(); } e.stopPropagation(); });
    rec.el.appendChild(ta);
    editing = { pi, orig: item, it, ta };
    renderDom(rec); fit();
    ta.focus({ preventScroll: true });
    pendingFocus = ta;
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
  function commitText() {
    if (!editing) return;
    const { pi, orig, it, ta } = editing; editing = null; pendingFocus = null;
    const text = ta.value.replace(/\s+$/, '');
    ta.remove();
    const page = pages[pi];
    if (!page) return;
    if ((!orig && !text) || (orig && text === orig.text)) { renderDom(pe[pi]); return; }
    pushUndo(pi);
    if (!text) page.items = page.items.filter((x) => x !== orig);
    else { const nu = { ...it, text }; page.items = orig ? page.items.map((x) => (x === orig ? nu : x)) : [...page.items, nu]; }
    renderDom(pe[pi]); markDirty(page);
  }

  // ---------- images ----------
  // Shrinks a photo to at most 1600 px and stores it as a data URL.
  async function encodeImage(im, png, sx = 0, sy = 0, sw = im.naturalWidth, sh = im.naturalHeight) {
    const k = Math.min(1, 1600 / Math.max(sw, sh));
    const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(sw * k)); cv.height = Math.max(1, Math.round(sh * k));
    const ctx = cv.getContext('2d');
    if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height); }
    ctx.drawImage(im, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    return { src: cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85), w: cv.width, h: cv.height };
  }
  async function loadImageFile(file) {
    const url = URL.createObjectURL(file);
    const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
    URL.revokeObjectURL(url);
    if (!im) throw new Error('img');
    return encodeImage(im, file.type === 'image/png');
  }
  async function insertImages(files) {
    commitText(); clearSel();
    const done = UI.busy(files.length > 1 ? `Wstawiam zdjęcia (${files.length})…` : 'Wstawiam obraz…');
    const imgs = [];
    for (const f of files) { try { imgs.push(await loadImageFile(f)); } catch (e) { /* skip unreadable file */ } }
    done();
    if (!imgs.length) { UI.toast('Nie udało się wczytać obrazu'); return; }
    const pi = currentPage(), ty = top(pi), n = imgs.length, items = [];
    if (n === 1) {
      const im = imgs[0];
      let w = Math.min(600, im.w), h = w * im.h / im.w;
      if (h > PH - 120) { h = PH - 120; w = h * im.w / im.h; }
      const cy = clamp(v.y + vp.clientHeight / v.z / 2 - ty, h / 2 + 40, PH - h / 2 - 40);
      items.push({ t: 'img', id: uid(), x: r1((PW - w) / 2), y: r1(cy - h / 2), w: r1(w), h: r1(h), src: im.src });
    } else {
      // grid of photos that fits on the current page
      const cols = n <= 4 ? 2 : 3, gap = 24, M = 60;
      const rows = [];
      for (let i = 0; i < n; i += cols) rows.push(imgs.slice(i, i + cols));
      const cell = (PW - 2 * M - gap * (cols - 1)) / cols;
      const rowH = rows.map((r) => Math.max(...r.map((im) => Math.min(cell * im.h / im.w, cell * 1.6))));
      const total = rowH.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
      const k = Math.min(1, (PH - 2 * M) / total);
      const top0 = total * k < PH - 2 * M - 200 ? clamp(v.y - ty + 60 / v.z, M, PH - M - total * k) : M;
      let y = top0;
      rows.forEach((r, ri) => {
        const rw = r.length * cell * k + (r.length - 1) * gap;
        let x = (PW - rw) / 2;
        r.forEach((im) => {
          let w = cell * k, h = w * im.h / im.w;
          if (h > rowH[ri] * k) { h = rowH[ri] * k; w = h * im.w / im.h; }
          items.push({ t: 'img', id: uid(), x: r1(x + (cell * k - w) / 2), y: r1(y + (rowH[ri] * k - h) / 2), w: r1(w), h: r1(h), src: im.src });
          x += cell * k + gap;
        });
        y += rowH[ri] * k + gap;
      });
    }
    pushUndo(pi); pages[pi].items = [...pages[pi].items, ...items];
    renderDom(pe[pi]); markDirty(pages[pi]);
    setTool('lasso'); setSel(pi, new Set(items.map((it) => it.id)));
    UI.toast(n === 1 ? 'Przeciągnij, aby przesunąć. Kółko w rogu zmienia rozmiar, „Przytnij” obcina zdjęcie.' : `Wstawiono ${UI.plural(n, 'zdjęcie', 'zdjęcia', 'zdjęć')}. Stuknij jedno zdjęcie, aby je przyciąć.`, 3600);
  }

  async function cropImage(pi, it) {
    const im = await R.loadImg(it.src);
    if (!im) return;
    const body = UI.h(`<div class="crop-wrap"><div class="crop-stage"><img alt=""><div class="crop-box">
      <i class="h-t"></i><i class="h-b"></i><i class="h-l"></i><i class="h-r"></i><i class="h-tl"></i><i class="h-tr"></i><i class="h-bl"></i><i class="h-br"></i></div></div>
      <p class="muted crop-tip">Przeciągnij rogi lub krawędzie ramki. Ramkę można też przesuwać.</p></div>`);
    const stage = body.querySelector('.crop-stage'), img = body.querySelector('img'), box = body.querySelector('.crop-box');
    img.src = it.src;
    let r = null, W = 0, H = 0;
    const draw = () => { box.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`; };
    const setup = () => {
      const maxW = body.clientWidth, maxH = innerHeight * 0.58;
      if (!maxW) return requestAnimationFrame(setup);
      const k = Math.min(maxW / im.naturalWidth, maxH / im.naturalHeight);   // also enlarges small pictures
      img.style.width = Math.round(im.naturalWidth * k) + 'px'; img.style.height = Math.round(im.naturalHeight * k) + 'px';
      W = img.clientWidth; H = img.clientHeight; r = { x: 0, y: 0, w: W, h: H }; draw();
    };
    let drag = null;
    stage.addEventListener('pointerdown', (e) => {
      if (!r) return;
      e.preventDefault(); stage.setPointerCapture(e.pointerId);
      const cls = e.target.className || '';
      const mode = cls.startsWith && cls.startsWith('h-') ? cls.slice(2) : (e.target === box ? 'move' : null);
      if (!mode) return;
      drag = { mode, x: e.clientX, y: e.clientY, r0: { ...r } };
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y, o = drag.r0, MIN = 30;
      let { x, y, w, h } = o;
      if (drag.mode === 'move') { x = clamp(o.x + dx, 0, W - o.w); y = clamp(o.y + dy, 0, H - o.h); }
      else {
        if (drag.mode.includes('l')) { x = clamp(o.x + dx, 0, o.x + o.w - MIN); w = o.x + o.w - x; }
        if (drag.mode.includes('r')) { w = clamp(o.w + dx, MIN, W - o.x); }
        if (drag.mode.includes('t')) { y = clamp(o.y + dy, 0, o.y + o.h - MIN); h = o.y + o.h - y; }
        if (drag.mode.includes('b')) { h = clamp(o.h + dy, MIN, H - o.y); }
      }
      r = { x, y, w, h }; draw();
    });
    const end = () => { drag = null; };
    stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    const res = await UI.modal({ title: 'Przytnij zdjęcie', body, wide: true, onOpen: () => requestAnimationFrame(setup),
      buttons: [{ text: 'Anuluj', value: null }, { text: 'Przytnij', primary: true, value: () => (r ? { ...r } : null) }] });
    if (!res || !W) return;
    if (res.w >= W - 1 && res.h >= H - 1) return;   // nothing was cut
    const kx = im.naturalWidth / W, ky = im.naturalHeight / H;
    const enc = await encodeImage(im, it.src.startsWith('data:image/png'), res.x * kx, res.y * ky, res.w * kx, res.h * ky);
    const page = pages[pi];
    const cur = page.items.find((x) => x.id === it.id);
    if (!cur) return;
    const nu = { ...cur, src: enc.src, x: r1(cur.x + res.x / W * cur.w), y: r1(cur.y + res.y / H * cur.h), w: r1(res.w / W * cur.w), h: r1(res.h / H * cur.h) };
    pushUndo(pi);
    page.items = page.items.map((x) => (x === cur ? nu : x));
    renderDom(pe[pi]); markDirty(page);
    setSel(pi, new Set([nu.id]));
    UI.toast('Przycięto zdjęcie', 1400);
  }

  // a sticker goes in the middle of what you see, selected so you can move or resize it
  // a text line (e.g. "dog — pies" from the translator) placed in the middle of the screen
  function insertTextItem(text) {
    commitText(); clearSel();
    if (!nb || !pages.length) return;
    const pi = currentPage(), ty = top(pi), size = O.text.size;
    const w = 420;
    const x = clamp(v.x + vp.clientWidth / v.z / 2 - w / 2, 20, PW - w - 20);
    let y = clamp(v.y + vp.clientHeight / v.z / 2 - ty, 20, PH - 80);
    // below a previous inserted line, so several words stack up neatly
    while (pages[pi].items.some((o) => o.t === 'text' && Math.abs(o.x - x) < 6 && Math.abs(o.y - y) < size * 0.9) && y < PH - 100) y += size * 1.5;
    const it = { t: 'text', id: uid(), x: r1(x), y: r1(y), w, text, size, c: O.text.c };
    pushUndo(pi); pages[pi].items = [...pages[pi].items, it];
    renderDom(pe[pi]); markDirty(pages[pi]);
    UI.toast('Wstawiono na stronę', 1000);
  }
  Widgets.onInsertText = insertTextItem;

  async function insertSticker(src) {
    commitText(); clearSel();
    const im = await R.loadImg(src);
    const ratio = im ? im.naturalHeight / im.naturalWidth : 1;
    const pi = currentPage(), ty = top(pi);
    const w = ratio > 1 ? 200 / ratio : ratio < 0.5 ? 340 : 200, h = w * ratio;
    const cx = clamp(v.x + vp.clientWidth / v.z / 2, w / 2 + 10, PW - w / 2 - 10);
    const cy = clamp(v.y + vp.clientHeight / v.z / 2 - ty, h / 2 + 10, PH - h / 2 - 10);
    let x = cx - w / 2, y = cy - h / 2;
    // don't drop a new sticker exactly on top of the previous one
    while (pages[pi].items.some((o) => o.t === 'img' && Math.abs(o.x - x) < 8 && Math.abs(o.y - y) < 8) && y + h < PH - 40) { x = Math.min(x + 36, PW - w - 10); y += 36; }
    const it = { t: 'img', id: uid(), x: r1(x), y: r1(y), w: r1(w), h: r1(h), src };
    pushUndo(pi); pages[pi].items = [...pages[pi].items, it];
    renderDom(pe[pi]); markDirty(pages[pi]);
    setTool('lasso'); setSel(pi, new Set([it.id]));
  }

  // ---------- laser pointer ----------
  let laser = [], laserRaf = 0;
  function laserAction(s) {
    const add = (p) => { laser.push({ x: p.x, y: p.y, t: performance.now() }); loopLaser(); };
    add(s);
    return { move: add, up() {}, cancel() {} };
  }
  function loopLaser() {
    if (laserRaf) return;
    const step = () => {
      const now = performance.now();
      laser = laser.filter((p) => now - p.t < 700);
      drawOverlay();
      laserRaf = laser.length ? requestAnimationFrame(step) : 0;
    };
    laserRaf = requestAnimationFrame(step);
  }

  // ======================= overlay =======================
  let ovRaf = 0;
  function reqOverlay() { if (!ovRaf) ovRaf = requestAnimationFrame(() => { ovRaf = 0; drawOverlay(); }); }
  function worldTf(pi) { octx.setTransform(dpr * v.z, 0, 0, dpr * v.z, -v.x * v.z * dpr, (top(pi) - v.y) * v.z * dpr); }
  function drawOverlay() { const t0 = performance.now(); drawOverlayInner(); stats.ovl++; stats.ovlMs += performance.now() - t0; }
  function drawOverlayInner() {
    if (!octx) return;
    octx.setTransform(1, 0, 0, 1, 0, 0);
    octx.clearRect(0, 0, ov.width, ov.height);
    if (!nb) return;
    if (live) {
      worldTf(live.pi);
      let ls = live.s;
      if (!ls.sharp) { let pts = smoothPts(ls.pts); if (live.pred && live.pred.length) pts = pts.concat(live.pred); ls = { ...ls, pts }; }
      R.drawStroke(octx, ls, minW(), isDarkPage(live.pi));
    }
    if (coverLive) {
      worldTf(coverLive.pi); octx.save();
      octx.fillStyle = O.cover.c; octx.globalAlpha = 0.35; octx.fillRect(coverLive.x, coverLive.y, coverLive.w, coverLive.h);
      octx.globalAlpha = 1; octx.strokeStyle = O.cover.c; octx.lineWidth = 2 / v.z; octx.setLineDash([8 / v.z, 6 / v.z]); octx.strokeRect(coverLive.x, coverLive.y, coverLive.w, coverLive.h); octx.restore();
    }
    if (shapeLive && shapeLive.s.pts.length) { worldTf(shapeLive.pi); R.drawStroke(octx, shapeLive.s, minW(), isDarkPage(shapeLive.pi)); }
    if (lassoPts) {
      worldTf(lassoPts.pi);
      octx.beginPath(); lassoPts.pts.forEach(([x, y], i) => (i ? octx.lineTo(x, y) : octx.moveTo(x, y)));
      octx.fillStyle = 'rgba(45,91,215,.06)'; octx.fill();
      octx.setLineDash([7 / v.z, 6 / v.z]); octx.lineWidth = 1.6 / v.z; octx.strokeStyle = '#2d5bd7'; octx.stroke(); octx.setLineDash([]);
    }
    if (sel) {
      worldTf(sel.pi);
      const b = sel.bb, pad = 8 / v.z;
      octx.setLineDash([6 / v.z, 5 / v.z]); octx.lineWidth = 1.5 / v.z; octx.strokeStyle = '#2d5bd7';
      octx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2); octx.setLineDash([]);
      octx.fillStyle = '#fff'; octx.beginPath(); octx.arc(b.x + b.w + pad, b.y + b.h + pad, 9 / v.z, 0, 7); octx.fill(); octx.stroke();
    }
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (hover && tool === 'eraser') {
      octx.beginPath(); octx.arc(hover.x, hover.y, O.eraser.size, 0, 7);
      octx.fillStyle = 'rgba(255,255,255,.5)'; octx.fill(); octx.lineWidth = 1.2; octx.strokeStyle = '#777'; octx.stroke();
    }
    if (laser.length) {
      const now = performance.now();
      octx.lineCap = 'round'; octx.lineJoin = 'round';
      for (let i = 1; i < laser.length; i++) {
        const a = laser[i - 1], b = laser[i], k = 1 - (now - b.t) / 700;
        octx.strokeStyle = `rgba(255,40,40,${k * 0.9})`; octx.lineWidth = 6 * k + 2;
        octx.beginPath(); octx.moveTo(a.x, a.y); octx.lineTo(b.x, b.y); octx.stroke();
      }
      const l = laser[laser.length - 1];
      octx.fillStyle = '#ff2a2a'; octx.shadowColor = '#ff2a2a'; octx.shadowBlur = 12;
      octx.beginPath(); octx.arc(l.x, l.y, 6, 0, 7); octx.fill(); octx.shadowBlur = 0;
    }
  }

  // ======================= toolbar =======================
  function renderTools() {
    const box = $('tools'); box.innerHTML = '';
    TOOLS.forEach((t) => {
      if (t === '-') { box.appendChild(UI.h('<span class="sep"></span>')); return; }
      const [id, icon, title] = t;
      const b = UI.h(`<button class="tool" data-tool="${id}" title="${title}" aria-label="${title}">${ICON(icon)}<span class="tc"></span></button>`);
      const widget = { ruler: Widgets.ruler, calc: Widgets.calc, timer: Widgets.clock, translate: Widgets.translator }[id];
      b.onclick = () => {
        if (widget) { const on = id === 'ruler' ? widget.toggle(vp) : widget.toggle(); b.classList.toggle('live', !!on); return; }
        if (id === 'image') $('fileImage').click(); else if (id === 'sticker') Stickers.open(insertSticker); else setTool(id, true);
      };
      box.appendChild(b);
    });
  }
  function setTool(t, fromClick) {
    if (fromClick && t === tool && $('toolOpts').childElementCount) { $('toolOpts').innerHTML = ''; return; }
    if (t !== 'lasso') clearSel();
    commitText();
    tool = t; hover = null;
    document.querySelectorAll('.tool').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
    document.querySelectorAll('.tool .tc').forEach((el) => { el.style.background = 'transparent'; });
    const mark = (id, c) => { const el = document.querySelector(`.tool[data-tool="${id}"] .tc`); if (el) el.style.background = c; };
    mark('pen', O.pen.c); mark('hl', O.hl.c); mark('shape', O.shape.c);
    renderOpts();
    drawOverlay();
  }
  function renderOpts() {
    const box = $('toolOpts'); box.innerHTML = '';
    const sep = () => box.appendChild(UI.h('<span class="opt-sep"></span>'));
    const colors = (o) => {
      const pal = o === O.hl ? O.palHl : O.palInk;
      const defaults = o === O.hl ? HL_COLORS : PEN_COLORS;
      const mark = () => { box.querySelectorAll('.col').forEach((x) => x.classList.toggle('on', x.dataset.c === o.c)); setToolMarks(); };
      const pick = (c) => { o.c = c; saveOpts(); mark(); };
      const swatch = (c) => {
        const b = UI.h(`<button class="col" data-c="${c}" style="--c:${c}" aria-label="Kolor"></button>`);
        b.onclick = () => {
          if (o.c !== c) { pick(c); return; }
          // tapping the selected colour again: remove it, or bring back the default colours
          const items = [];
          if (pal.length > 1) items.push({ icon: 'trash', text: 'Usuń ten kolor', danger: true, on: () => {
            pal.splice(pal.indexOf(c), 1);
            [O.pen, O.shape, O.text, O.hl].forEach((t) => { const tp = t === O.hl ? O.palHl : O.palInk; if (tp === pal && !pal.includes(t.c)) t.c = pal[0]; });
            saveOpts(); renderOpts();
          } });
          if (defaults.some((d) => !pal.includes(d))) items.push({ icon: 'restore', text: 'Przywróć domyślne kolory', on: () => {
            defaults.forEach((d, i) => { if (!pal.includes(d)) pal.splice(Math.min(i, pal.length), 0, d); });
            saveOpts(); renderOpts();
          } });
          if (!items.length) items.push({ label: 'Ostatni kolor — nie można go usunąć' });
          UI.menu(b, items, { align: 'left' });
        };
        return b;
      };
      pal.forEach((c) => box.appendChild(swatch(c)));
      // "+" opens the colour spectrum; the colour you choose is added to the palette
      const add = UI.h(`<label class="col custom add" aria-label="Dodaj własny kolor"><span>${ICON('plus')}</span><input type="color" value="${o.c}"></label>`);
      const inp = add.querySelector('input');
      let added = null;   // a colour added during this visit of the picker (changes replace it)
      add.addEventListener('click', () => { added = null; inp.value = /^#[0-9a-f]{6}$/i.test(o.c) ? o.c : '#000000'; });
      inp.addEventListener('input', () => { o.c = inp.value; mark(); });
      inp.addEventListener('change', () => {
        const c = inp.value.toLowerCase();
        if (added && pal.includes(added) && !pal.includes(c)) {
          const el = box.querySelector(`.col[data-c="${added}"]`);
          pal.splice(pal.indexOf(added), 1, c);
          if (el) el.replaceWith(swatch(c));
        } else if (!pal.includes(c)) {
          pal.push(c);
          if (pal.length > MAX_PAL) { const old = pal.shift(); const el = box.querySelector(`.col[data-c="${old}"]`); if (el) el.remove(); }
          add.before(swatch(c));
        }
        added = c;
        pick(c);
      });
      box.appendChild(add);
      mark();
    };
    const sizes = (o, key, list, scale) => {
      list.forEach((s, i) => { const b = UI.h(`<button class="sz ${o[key] === s ? 'on' : ''}" style="--d:${[5, 9, 14][i]}px" aria-label="Rozmiar"></button>`); b.onclick = () => { o[key] = s; saveOpts(); renderOpts(); }; box.appendChild(b); });
    };
    const seg = (opts, cur, fn) => {
      const s = UI.h('<div class="seg"></div>');
      opts.forEach(([val, label, icon]) => { const b = UI.h(`<button class="${cur === val ? 'on' : ''}" title="${label}">${icon ? ICON(icon) : ''}${icon ? '' : label}</button>`); b.onclick = () => fn(val); s.appendChild(b); });
      box.appendChild(s);
    };
    const SMOOTH_NAMES = ['Wyłączone', 'Średnie', 'Mocne'];
    const smoothBtn = () => {
      const b = UI.h(`<button class="opt-btn plain">Wygładzanie: ${SMOOTH_NAMES[O.smooth] || SMOOTH_NAMES[0]}</button>`);
      b.onclick = () => UI.menu(b, [{ label: 'Wygładzanie pisma' }, ...SMOOTH_NAMES.map((t, i) => ({ text: t, check: O.smooth === i, on: () => { O.smooth = i; saveOpts(); renderOpts(); } }))], { align: 'left' });
      box.appendChild(b);
    };
    if (tool === 'pen') {
      seg([['fountain', 'Pióro'], ['ball', 'Długopis'], ['stamp', 'Naklejki']], O.pen.kind, (k) => { O.pen.kind = k; saveOpts(); renderOpts(); });
      if (O.pen.kind === 'stamp') {
        // paint with stickers: choose the sticker set and the size
        sep();
        StickerArt.brushes().forEach((b) => {
          const el = UI.h(`<button class="brush ${O.pen.brush === b.id ? 'on' : ''}" title="${b.name}" aria-label="${b.name}"><img alt="" src="${b.urls[0]}"></button>`);
          el.onclick = () => { O.pen.brush = b.id; saveOpts(); R.preloadStamps(b.id); renderOpts(); };
          box.appendChild(el);
        });
        R.preloadStamps(O.pen.brush || 'stars');
        sep(); sizes(O.pen, 'bw', [16, 26, 40]); sep(); smoothBtn();
      } else {
        sep(); colors(O.pen); sep(); sizes(O.pen, 'w', PEN_SIZES); sep(); smoothBtn();
        const NEAT = [[false, 'wył.'], ['stroke', 'litery'], ['line', 'litery + linia']];
        const cur = neatMode();
        const nb2 = UI.h(`<button class="opt-btn plain neat ${cur ? 'on' : ''}" title="Poprawia pismo rysikiem">✨ Ładne pismo: ${NEAT.find((x) => x[0] === cur)[1]}</button>`);
        nb2.onclick = () => UI.menu(nb2, [{ label: 'Ładne pismo' },
          { text: 'Wyłączone', check: !cur, on: () => { neatFinish(); O.pen.neat = false; saveOpts(); renderOpts(); } },
          { text: 'Poprawiaj litery (okrągłe „o”, proste kreski)', check: cur === 'stroke', on: () => { neatFinish(); O.pen.neat = 'stroke'; saveOpts(); renderOpts(); } },
          { text: 'Litery + wyrównaj słowo i linię', check: cur === 'line', on: () => { O.pen.neat = 'line'; saveOpts(); renderOpts(); } }], { align: 'left' });
        box.appendChild(nb2);
      }
    } else if (tool === 'hl') {
      colors(O.hl); sep(); sizes(O.hl, 'w', HL_SIZES);
    } else if (tool === 'eraser') {
      seg([['part', 'Część'], ['whole', 'Cała linia']], O.eraser.mode, (m) => { O.eraser.mode = m; saveOpts(); renderOpts(); });
      sep(); sizes(O.eraser, 'size', ER_SIZES); sep();
      const b = UI.h('<button class="opt-btn">Wyczyść stronę</button>');
      b.onclick = clearPage; box.appendChild(b);
    } else if (tool === 'shape') {
      seg([['line', 'Linia', 'line'], ['arrow', 'Strzałka', 'arrow'], ['rect', 'Prostokąt', 'rect'], ['ellipse', 'Elipsa', 'ellipse'], ['tri', 'Trójkąt', 'triangle']], O.shape.type, (t) => { O.shape.type = t; saveOpts(); renderOpts(); });
      sep(); colors(O.shape); sep(); sizes(O.shape, 'w', PEN_SIZES);
    } else if (tool === 'text') {
      seg([[22, 'Mały'], [30, 'Średni'], [44, 'Duży']], O.text.size, (s) => { O.text.size = s; saveOpts(); renderOpts(); });
      sep(); colors(O.text);
      box.appendChild(UI.h('<span class="opt-hint">Stuknij stronę, aby pisać</span>'));
    } else if (tool === 'cover') {
      ['#4263eb', '#e8590c', '#2b8a3e', '#c2255c', '#495057'].forEach((c) => {
        const b = UI.h(`<button class="col ${O.cover.c === c ? 'on' : ''}" data-c="${c}" style="--c:${c}" aria-label="Kolor"></button>`);
        b.onclick = () => { O.cover.c = c; saveOpts(); renderOpts(); }; box.appendChild(b);
      });
      sep();
      const a = UI.h('<button class="opt-btn plain">Odkryj wszystkie</button>'); a.onclick = () => coverAll(true); box.appendChild(a);
      const z = UI.h('<button class="opt-btn plain">Zakryj wszystkie</button>'); z.onclick = () => coverAll(false); box.appendChild(z);
      box.appendChild(UI.h('<span class="opt-hint">Przeciągnij prostokąt na słowa. Stuknij go, aby odkryć i zakryć.</span>'));
    } else if (tool === 'lasso') {
      box.appendChild(UI.h('<span class="opt-hint">Obrysuj pismo albo stuknij zdjęcie lub tekst, aby je zaznaczyć</span>'));
    } else if (tool === 'laser') {
      box.appendChild(UI.h('<span class="opt-hint">Wskaźnik znika po chwili — dobry do pokazywania</span>'));
    }
    setToolMarks();
  }
  function setToolMarks() {
    const mark = (id, c) => { const el = document.querySelector(`.tool[data-tool="${id}"] .tc`); if (el) el.style.background = c; };
    mark('pen', O.pen.c); mark('hl', O.hl.c); mark('shape', O.shape.c);
  }

  async function clearPage() {
    const pi = currentPage();
    if (!pages[pi].items.length) return;
    if (!(await UI.confirm('Wyczyścić stronę?', `Wszystko na stronie ${pi + 1} zostanie usunięte. Można to cofnąć.`, 'Wyczyść'))) return;
    pushUndo(pi); pages[pi].items = []; clearSel(); refreshPage(pi); markDirty(pages[pi]);
  }

  // ======================= pages =======================
  function scrollToPage(i) { v.y = top(i) - 16 / v.z; clampView(); applyView(); updateCanvases(); }
  function addPage(after, paper) {
    commitText(); clearSel();
    pushPagesUndo();
    const p = { id: uid(), nb: nb.id, paper: paper || (pages[after] || pages[pages.length - 1]).paper, items: [] };
    pages.splice(after + 1, 0, p);
    dirty.add(p); buildPages(); markDirty(p);
    scrollToPage(after + 1);
    if (!$('pagesPanel').hidden) renderPanel();
    UI.toast(`Dodano stronę ${after + 2}`, 1200);
  }
  async function deletePage(i) {
    if (pages.length === 1) { UI.toast('Zeszyt musi mieć co najmniej jedną stronę'); return; }
    commitText(); clearSel(); pushPagesUndo();
    removed.add(pages[i].id); pages.splice(i, 1);
    buildPages(); markDirty(pages[0]);
    if (!$('pagesPanel').hidden) renderPanel();
    UI.toast('Usunięto stronę — możesz to cofnąć', 1800);
  }
  function duplicatePage(i) {
    pushPagesUndo();
    const p = { ...pages[i], id: uid(), items: pages[i].items.map((it) => ({ ...it, id: uid() })) };
    pages.splice(i + 1, 0, p); dirty.add(p); buildPages(); markDirty(p);
    if (!$('pagesPanel').hidden) renderPanel();
  }
  function movePage(i, d) {
    const j = i + d; if (j < 0 || j >= pages.length) return;
    pushPagesUndo();
    [pages[i], pages[j]] = [pages[j], pages[i]];
    buildPages(); markDirty(pages[0]); renderPanel();
  }
  function setPaper(i, paper, all) {
    (all ? pages : [pages[i]]).forEach((p) => { p.paper = paper; dirty.add(p); });
    pe.forEach(invalidate);   // ink colours differ on black paper
    if (all) nb.paper = paper;
    updateCanvases();
    markDirty(pages[i]);
    if (!$('pagesPanel').hidden) renderPanel();
  }

  function togglePanel(force) {
    const p = $('pagesPanel');
    const show = force == null ? p.hidden : force;
    p.hidden = !show;
    $('btnPages').classList.toggle('on', show);
    if (show) renderPanel();
  }
  let panelToken = 0;
  async function renderPanel() {
    const list = $('ppList'), token = ++panelToken;
    $('ppCount').textContent = pages.length;
    list.innerHTML = '';
    const cur = currentPage();
    const els = pages.map((p, i) => {
      const el = UI.h(`<div class="pp-item ${i === cur ? 'on' : ''}"><button class="pp-thumb"></button><div class="pp-foot"><span>${i + 1}</span><button class="icon-btn sm">${ICON('more')}</button></div></div>`);
      el.querySelector('.pp-thumb').onclick = () => { scrollToPage(i); list.querySelectorAll('.pp-item').forEach((x, k) => x.classList.toggle('on', k === i)); if (innerWidth < 600) togglePanel(false); };
      el.querySelector('.pp-foot button').onclick = (e) => pageMenu(e.currentTarget, i);
      list.appendChild(el);
      return el;
    });
    const add = UI.h(`<button class="pp-add">${ICON('plus')}<span>Dodaj stronę</span></button>`);
    add.onclick = () => addPage(pages.length - 1);
    list.appendChild(add);
    for (let i = 0; i < pages.length; i++) {
      const cv = await R.renderPage(pages[i], 0.36);
      if (token !== panelToken) return;
      els[i].querySelector('.pp-thumb').appendChild(cv);
    }
  }
  function paperItems(i) {
    const cur = pages[i].paper, dark = Paper.isDark(cur);
    return [{ label: 'Papier tej strony' }, ...Paper.types.map((t) => ({ text: t.name, check: Paper.base(cur) === t.id, on: () => setPaper(i, Paper.withDark(t.id, dark)) })),
      { icon: 'moon', text: 'Czarna kartka', check: dark, on: () => setPaper(i, Paper.withDark(cur, !dark)) },
      { icon: 'file', text: 'Ustaw dla wszystkich stron', on: () => setPaper(i, pages[i].paper, true) }];
  }
  function pageMenu(anchor, i) {
    UI.menu(anchor, [
      { icon: 'up', text: 'Przesuń w górę', on: () => movePage(i, -1) },
      { icon: 'down', text: 'Przesuń w dół', on: () => movePage(i, 1) },
      { icon: 'copy', text: 'Duplikuj stronę', on: () => duplicatePage(i) },
      { icon: 'pageAdd', text: 'Wstaw stronę za', on: () => addPage(i) },
      '-', ...paperItems(i), '-',
      { icon: 'trash', text: 'Usuń stronę', danger: true, on: () => deletePage(i) },
    ], { align: 'left' });
  }
  function moreMenu(anchor) {
    const i = currentPage();
    UI.menu(anchor, [
      { icon: 'share', text: 'Eksportuj zeszyt do PDF', on: () => { flush(); exportNotebookPdf(nb, pages); } },
      { icon: 'image', text: 'Udostępnij stronę jako obraz', on: () => sharePagePng(i) },
      { icon: 'zoom', text: 'Dopasuj do szerokości', on: () => fitWidth() },
      { icon: 'pencil', text: 'Rysuj tylko rysikiem', check: App.settings.penOnly === true, on: () => { App.settings.penOnly = !App.settings.penOnly; App.saveSettings(); UI.toast(App.settings.penOnly ? 'Palec przewija, rysik pisze' : 'Palec też rysuje (dwa palce — przewijanie)'); } },
      '-', ...paperItems(i), '-',
      { icon: 'copy', text: 'Duplikuj stronę', on: () => duplicatePage(i) },
      { icon: 'trash', text: `Usuń stronę ${i + 1}`, danger: true, on: () => deletePage(i) },
    ]);
  }
  async function sharePagePng(i) {
    const done = UI.busy('Przygotowuję obraz…');
    try {
      const cv = await R.renderPage(pages[i], 1.6);
      const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
      done(); await UI.shareFile(blob, `${safeName(nb.title)} - strona ${i + 1}.png`);
    } catch (e) { done(); UI.toast('Nie udało się utworzyć obrazu'); }
  }

  // ======================= keyboard =======================
  function onKey(e) {
    if (!nb || $('editor').hidden || e.target.closest('input, textarea') || document.querySelector('.modal-wrap')) return;
    const k = e.key.toLowerCase();
    if ((e.metaKey || e.ctrlKey) && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if ((e.metaKey || e.ctrlKey) && k === 'y') { e.preventDefault(); redo(); return; }
    if ((k === 'backspace' || k === 'delete') && sel) { e.preventDefault(); deleteSel(); return; }
    if (k === 'escape') { clearSel(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const map = { p: 'pen', h: 'hl', e: 'eraser', l: 'lasso', s: 'shape', t: 'text', k: 'laser' };
    if (map[k]) setTool(map[k]);
  }

  return { init, open, flush, stats, get nb() { return nb; } };
})();
