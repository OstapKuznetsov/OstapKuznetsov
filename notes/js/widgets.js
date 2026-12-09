// Floating helpers for the editor: ruler, calculator, clock + timer.
const Widgets = (() => {
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const CM = 1000 / 21;   // page units per centimetre (a page is 21 cm wide)

  // ======================= ruler =======================
  // Lives in screen coordinates. The editor asks it what is under the pen
  // (hit) and, for the pen, gets points snapped onto the ruler's edge.
  const ruler = (() => {
    const S = { on: false, cx: 0, cy: 0, a: 0, len: 600, wid: 66 };
    let el = null, cv = null, vp = null, zoom = 1;
    const dpr = () => Math.min(window.devicePixelRatio || 1, 3);

    function build() {
      el = document.createElement('div'); el.className = 'ruler';
      cv = document.createElement('canvas'); el.appendChild(cv);
      const h = document.createElement('div'); h.className = 'ruler-rot'; h.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20 4v5h-5"/></svg>';
      el.appendChild(h);
      vp.appendChild(el);
    }
    function layout() {
      if (!el) return;
      el.style.width = S.len + 'px'; el.style.height = S.wid + 'px';
      el.style.transform = `translate(${S.cx}px,${S.cy}px) rotate(${S.a}rad) translate(${-S.len / 2}px,${-S.wid / 2}px)`;
    }
    // ticks: millimetres and centimetres follow the zoom of the page
    function draw() {
      if (!el) return;
      const k = dpr(), L = S.len, W = S.wid;
      cv.width = Math.round(L * k); cv.height = Math.round(W * k); cv.style.width = L + 'px'; cv.style.height = W + 'px';
      const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0);
      const cm = CM * zoom;
      c.strokeStyle = 'rgba(60,45,0,.75)'; c.fillStyle = 'rgba(60,45,0,.85)'; c.lineCap = 'butt';
      c.font = '600 12px -apple-system, system-ui, sans-serif'; c.textAlign = 'center';
      const x0 = 14, n = Math.floor((L - x0 - 6) / cm * 10);
      const mm = cm >= 26, label = cm >= 20 ? 1 : cm >= 10 ? 2 : 5, half = cm >= 14;
      for (let i = 0; i <= n; i++) {
        const x = x0 + i * cm / 10, isCm = i % 10 === 0, isHalf = i % 5 === 0;
        if (!isCm && !(half && isHalf) && !mm) continue;
        if (!isCm && !isHalf && !mm) continue;
        c.lineWidth = isCm ? 1.6 : 1;
        c.beginPath(); c.moveTo(x, 0); c.lineTo(x, isCm ? 22 : isHalf ? 15 : 9); c.stroke();
        if (isCm && (i / 10) % label === 0) c.fillText(String(i / 10), x, 38);
      }
      c.textAlign = 'right'; c.font = '600 11px -apple-system, system-ui, sans-serif'; c.fillText('cm', L - 8, W - 10);
    }
    function toggle(viewport) {
      vp = viewport || vp;
      if (!el) build();
      S.on = !S.on;
      if (S.on) {
        const W = vp.clientWidth, H = vp.clientHeight;
        S.len = Math.round(clamp(W * 0.78, 320, 820)); S.cx = W / 2; S.cy = H * 0.42; S.a = 0;
        layout(); draw();
      }
      el.style.display = S.on ? '' : 'none';
      return S.on;
    }
    function hide() { if (S.on) { S.on = false; if (el) el.style.display = 'none'; } }
    function setZoom(z) { if (z === zoom) return; zoom = z; if (S.on) draw(); }
    // geometry: u along the ruler, w across, both from its centre
    function local(s) {
      const dx = s.x - S.cx, dy = s.y - S.cy, c = Math.cos(S.a), n = Math.sin(S.a);
      return { u: dx * c + dy * n, w: -dx * n + dy * c };
    }
    function hit(s) {
      if (!S.on) return null;
      const { u, w } = local(s), hl = S.len / 2, hw = S.wid / 2;
      if (Math.hypot(u - (hl + 26), w) < 30) return { k: 'rot' };
      if (u < -hl - 8 || u > hl + 8) return null;
      if (Math.abs(w) <= hw - 14) return { k: 'move' };
      if (w > hw - 14 && w < hw + 30) return { k: 'edge', side: 1 };
      if (w < -(hw - 14) && w > -hw - 30) return { k: 'edge', side: -1 };
      return null;
    }
    // the point of the ruler's edge nearest to a screen point
    function edge(s, side) {
      const { u } = local(s), uu = clamp(u, -S.len / 2 + 2, S.len / 2 - 2), w = side * S.wid / 2, c = Math.cos(S.a), n = Math.sin(S.a);
      return { x: S.cx + uu * c - w * n, y: S.cy + uu * n + w * c };
    }
    function drag(kind, s0) {
      const o = { cx: S.cx, cy: S.cy };
      return {
        move(s) {
          if (kind === 'move') { S.cx = o.cx + s.x - s0.x; S.cy = o.cy + s.y - s0.y; }
          else {
            let a = Math.atan2(s.y - S.cy, s.x - S.cx);
            const snap = Math.PI / 4, r = Math.round(a / snap) * snap;
            if (Math.abs(a - r) < 0.045) a = r;   // clicks into 0°, 45°, 90°…
            S.a = a;
          }
          layout();
        },
        up() {},
      };
    }
    return { get on() { return S.on; }, toggle, hide, hit, edge, drag, setZoom, refit() { if (S.on) layout(); } };
  })();

  // ======================= floating panels =======================
  function panel(cls, title, bodyEl, opts = {}) {
    const p = document.createElement('div'); p.className = 'wd ' + cls; p.hidden = true;
    p.innerHTML = `<div class="wd-head"><span>${title}</span><button class="wd-x" aria-label="Zamknij"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
    p.appendChild(bodyEl);
    document.body.appendChild(p);
    const head = p.querySelector('.wd-head');
    let drag = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.wd-x')) return;
      const r = p.getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
      head.setPointerCapture(e.pointerId); e.preventDefault();
    });
    head.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      p.style.left = clamp(e.clientX - drag.dx, 4, innerWidth - p.offsetWidth - 4) + 'px';
      p.style.top = clamp(e.clientY - drag.dy, 4, innerHeight - 60) + 'px';
      p.style.right = 'auto'; p.style.bottom = 'auto';
    });
    const end = () => { drag = null; };
    head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
    p.querySelector('.wd-x').onclick = () => { p.hidden = true; opts.onHide && opts.onHide(); };
    ['pointerdown', 'touchstart'].forEach((t) => p.addEventListener(t, (e) => e.stopPropagation()));
    return p;
  }

  // ======================= calculator =======================
  const calc = (() => {
    let p = null, expr = '', done = false, outEl, preEl;
    const KEYS = [
      ['sin', 'fn', 'sin('], ['cos', 'fn', 'cos('], ['tan', 'fn', 'tan('], ['log', 'fn', 'log('], ['ln', 'fn', 'ln('],
      ['AC', 'ac'], ['(', 'fn', '('], [')', 'fn', ')'], ['⌫', 'bk'], ['÷', 'op', '/'],
      ['√', 'fn', '√('], ['7', 'n'], ['8', 'n'], ['9', 'n'], ['×', 'op', '*'],
      ['x²', 'fn', '^2'], ['4', 'n'], ['5', 'n'], ['6', 'n'], ['−', 'op', '-'],
      ['xʸ', 'fn', '^'], ['1', 'n'], ['2', 'n'], ['3', 'n'], ['+', 'op', '+'],
      ['π', 'fn', 'π'], ['%', 'fn', '%'], ['0', 'n'], [',', 'n', '.'], ['=', 'eq'],
    ];
    // ---- a small, safe expression parser ----
    function evaluate(src) {
      let s = src.replace(/\s+/g, ''), i = 0;
      const open = (s.match(/\(/g) || []).length - (s.match(/\)/g) || []).length;
      if (open > 0) s += ')'.repeat(open);
      const peek = () => s[i];
      const fnames = ['sin(', 'cos(', 'tan(', 'log(', 'ln(', '√('];
      const num = () => { const m = /^\d*\.?\d+(?:e[+-]?\d+)?|^\d+\.?/i.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return parseFloat(m[0]); };
      const D = Math.PI / 180;
      function primary() {
        const c = peek();
        if (c === undefined) throw 0;
        if (c === '(') { i++; const v = add(); if (peek() === ')') i++; return v; }
        if (c === 'π') { i++; return Math.PI; }
        const f = fnames.find((n) => s.startsWith(n, i));
        if (f) {
          i += f.length; const v = add(); if (peek() === ')') i++;
          switch (f) {
            case 'sin(': return Math.sin(v * D);
            case 'cos(': return Math.cos(v * D);
            case 'tan(': return Math.tan(v * D);
            case 'log(': return Math.log10(v);
            case 'ln(': return Math.log(v);
            default: return Math.sqrt(v);
          }
        }
        return num();
      }
      function postfix() { let v = primary(); while (peek() === '%') { i++; v /= 100; } return v; }
      function power() { const b = postfix(); if (peek() === '^') { i++; return Math.pow(b, unary()); } return b; }
      function unary() { if (peek() === '-') { i++; return -unary(); } if (peek() === '+') { i++; return unary(); } return power(); }
      function mul() {
        let v = unary();
        for (;;) {
          const c = peek();
          if (c === '*') { i++; v *= unary(); }
          else if (c === '/') { i++; v /= unary(); }
          else if (c !== undefined && c !== ')' && c !== '+' && c !== '-' && c !== '^' && c !== '%') v *= unary();   // 2π, 3(4+1)
          else return v;
        }
      }
      function add() { let v = mul(); for (;;) { const c = peek(); if (c === '+') { i++; v += mul(); } else if (c === '-') { i++; v -= mul(); } else return v; } }
      const r = add(); if (i < s.length && s[i] !== ')') throw 0;
      return r;
    }
    function fmt(x) {
      if (!isFinite(x)) return 'Błąd';
      if (Math.abs(x) < 1e-12) x = 0;
      let t = String(+x.toPrecision(12));
      if (/e/.test(t)) t = x.toExponential(6).replace(/\.?0+e/, 'e');
      return t.replace('.', ',');
    }
    const show = (e) => e.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−').replace(/\./g, ',');
    function refresh() {
      outEl.textContent = expr ? show(expr) : '0';
      let pre = '';
      if (expr && !done) { try { const r = evaluate(expr); pre = /[+\-*/^%(√]|sin|cos|tan|log|ln|π/.test(expr.replace(/^-/, '')) ? '= ' + fmt(r) : ''; } catch (e) { pre = ''; } }
      preEl.textContent = pre;
      outEl.scrollLeft = outEl.scrollWidth;
    }
    function press(k) {
      const [, type, val] = k, ch = val != null ? val : k[0];
      if (type === 'ac') { expr = ''; done = false; }
      else if (type === 'bk') { expr = expr.replace(/(sin\(|cos\(|tan\(|log\(|ln\(|√\(|.)$/, ''); done = false; }
      else if (type === 'eq') {
        if (!expr) return;
        try { const r = evaluate(expr); expr = fmt(r) === 'Błąd' ? '' : fmt(r).replace(',', '.'); if (fmt(r) === 'Błąd') { preEl.textContent = 'Błąd'; outEl.textContent = '0'; done = false; return; } } catch (e) { preEl.textContent = 'Błąd'; return; }
        done = true;
      } else {
        // a number after "=" starts fresh; an operator continues with the result
        if (done && (type === 'n' || (type === 'fn' && !/^(\^2|\^|%)$/.test(ch)))) expr = '';
        done = false;
        expr += ch;
      }
      refresh();
    }
    function build() {
      const body = document.createElement('div'); body.className = 'calc-body';
      body.innerHTML = '<div class="calc-pre"></div><div class="calc-out"></div><div class="calc-keys"></div>';
      outEl = body.querySelector('.calc-out'); preEl = body.querySelector('.calc-pre');
      const keys = body.querySelector('.calc-keys');
      KEYS.forEach((k) => {
        const b = document.createElement('button'); b.className = 'ck ck-' + k[1]; b.textContent = k[0];
        b.addEventListener('pointerdown', (e) => e.preventDefault());
        b.onclick = () => press(k);
        keys.appendChild(b);
      });
      p = panel('calc', 'Kalkulator', body);
      refresh();
    }
    function toggle() { if (!p) build(); p.hidden = !p.hidden; return !p.hidden; }
    function hide() { if (p) p.hidden = true; }
    return { toggle, hide, get on() { return !!p && !p.hidden; } };
  })();

  // ======================= clock + timer =======================
  const clock = (() => {
    const KEY = 'zeszyt-timer';
    let p = null, pill = null, tick = 0, ctx = null;
    let T = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } })();
    // T: { total (ms), end (ms timestamp while running), left (ms while paused), ringing }
    const save = () => localStorage.setItem(KEY, JSON.stringify(T));
    const two = (n) => String(n).padStart(2, '0');
    const remaining = () => (T.end ? Math.max(0, T.end - Date.now()) : T.left != null ? T.left : (T.total || 0));
    const fmtT = (ms) => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600); return (h ? h + ':' : '') + two(Math.floor(s % 3600 / 60)) + ':' + two(s % 60); };
    function beep() {
      try {
        ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
        [0, 0.28, 0.56, 1.0, 1.28, 1.56].forEach((t) => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.value = 880; o.connect(g); g.connect(ctx.destination);
          const t0 = ctx.currentTime + t; g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.22);
          o.start(t0); o.stop(t0 + 0.25);
        });
      } catch (e) { /* no sound */ }
      if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 200]);
    }
    function render() {
      if (!p) return;
      const now = new Date(), rem = remaining(), running = !!T.end;
      if (running && rem <= 0) { T.end = null; T.left = 0; T.ringing = true; save(); beep(); }
      const ring = !!T.ringing;
      p.querySelector('.cl-time').textContent = two(now.getHours()) + ':' + two(now.getMinutes());
      p.querySelector('.cl-left').textContent = T.total || ring ? fmtT(remaining()) : '—:—';
      p.querySelector('.cl-bar i').style.width = T.total ? Math.round((1 - remaining() / T.total) * 100) + '%' : '0';
      p.querySelector('.cl-go').textContent = ring ? 'OK' : running ? 'Pauza' : T.left != null && T.left < T.total ? 'Wznów' : 'Start';
      p.classList.toggle('ring', ring); p.classList.toggle('run', running);
      pill.textContent = ring ? '⏰ Koniec!' : (T.total ? (running ? '⏱ ' : '⏸ ') + fmtT(rem) : two(now.getHours()) + ':' + two(now.getMinutes()));
      pill.classList.toggle('ring', ring);
    }
    function setTotal(min) { T = { total: min * 60000, end: null, left: min * 60000, ringing: false }; save(); render(); }
    function build() {
      const body = document.createElement('div'); body.className = 'cl-body';
      body.innerHTML = `<div class="cl-row"><div class="cl-time"></div><div class="cl-lab">godzina</div></div>
        <div class="cl-big"><button class="cl-adj" data-d="-1" aria-label="Minus minuta">−</button><div class="cl-left"></div><button class="cl-adj" data-d="1" aria-label="Plus minuta">+</button></div>
        <div class="cl-bar"><i></i></div>
        <div class="cl-presets">${[5, 10, 15, 30, 45].map((m) => `<button data-m="${m}">${m} min</button>`).join('')}</div>
        <div class="cl-ctl"><button class="cl-go primary">Start</button><button class="cl-reset ghost">Zeruj</button></div>`;
      p = panel('clock', 'Zegar i minutnik', body, { onHide: () => { pill.hidden = false; } });
      p.style.top = '84px'; p.style.right = '10px';
      body.querySelectorAll('.cl-presets button').forEach((b) => { b.onclick = () => setTotal(+b.dataset.m); });
      body.querySelectorAll('.cl-adj').forEach((b) => {
        b.onclick = () => {
          const d = +b.dataset.d, cur = Math.round(remaining() / 60000);
          if (T.end) return;
          setTotal(clamp(cur + d, 1, 180));
        };
      });
      body.querySelector('.cl-go').onclick = () => {
        if (T.ringing) { T.ringing = false; T.left = T.total; save(); render(); return; }
        if (T.end) { T.left = remaining(); T.end = null; }
        else { if (!T.total) setTotal(10); if (!T.left) T.left = T.total; T.end = Date.now() + T.left; try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch (e) { /* ok */ } }
        save(); render();
      };
      body.querySelector('.cl-reset').onclick = () => { T.end = null; T.left = T.total || null; T.ringing = false; save(); render(); };
      // small pill on the margin: the clock, or the time left
      pill = document.createElement('button'); pill.className = 'wd-pill'; pill.hidden = true;
      pill.onclick = () => { p.hidden = false; pill.hidden = true; render(); };
      document.body.appendChild(pill);
    }
    function start() { clearInterval(tick); tick = setInterval(render, 500); }
    function toggle() {
      if (!p) build();
      const show = p.hidden; p.hidden = !show; pill.hidden = show;
      render(); start(); return show;
    }
    function attach() {   // editor opened: keep a running timer visible as a pill
      if (!p && !T.end && !T.ringing) return;
      if (!p) build();
      if (p.hidden) pill.hidden = false;
      render(); start();
    }
    function hide() { if (p) { p.hidden = true; pill.hidden = true; } if (!T.end && !T.ringing) clearInterval(tick); }
    return { toggle, attach, hide, get on() { return !!p && !p.hidden; } };
  })();

  // ======================= translator =======================
  // Words and sentences are translated online (Google's public endpoint first,
  // MyMemory as a back-up). Only the typed text and the language pair are sent.
  const translator = (() => {
    const LANGS = [['pl', 'Polski', 'pl-PL'], ['en', 'Angielski', 'en-GB'], ['ru', 'Rosyjski', 'ru-RU'], ['uk', 'Ukraiński', 'uk-UA'], ['de', 'Niemiecki', 'de-DE'], ['fr', 'Francuski', 'fr-FR'], ['es', 'Hiszpański', 'es-ES'], ['it', 'Włoski', 'it-IT']];
    const KEY = 'zeszyt-translate', HKEY = 'zeszyt-words';
    const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
    let pair = load(KEY, { from: 'en', to: 'pl' });
    let hist = load(HKEY, []);
    let p = null, inp, outEl, altEl, histEl, statEl, selF, selT, token = 0, timer = 0, last = null;
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const langName = (c) => (LANGS.find((l) => l[0] === c) || [c, c])[1];
    const speechLang = (c) => (LANGS.find((l) => l[0] === c) || [0, 0, c])[2];

    async function viaGoogle(q, from, to) {
      const r = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&dt=bd&q=${encodeURIComponent(q)}`);
      if (!r.ok) throw new Error('google ' + r.status);
      const j = await r.json();
      const main = (j[0] || []).map((x) => x[0]).filter(Boolean).join('');
      if (!main) throw new Error('empty');
      const alts = [];
      (j[1] || []).forEach((g) => (g[2] || []).forEach((w) => { if (w[0] && w[0].toLowerCase() !== main.toLowerCase() && !alts.includes(w[0])) alts.push(w[0]); }));
      return { text: main, alts: alts.slice(0, 8) };
    }
    async function viaMyMemory(q, from, to) {
      const r = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${from}|${to}`);
      if (!r.ok) throw new Error('mymemory ' + r.status);
      const j = await r.json();
      const t = j.responseData && j.responseData.translatedText;
      if (!t || /MYMEMORY WARNING/i.test(t)) throw new Error('quota');
      const alts = [...new Set((j.matches || []).map((m) => m.translation).filter((x) => x && x.toLowerCase() !== t.toLowerCase()))];
      return { text: t, alts: alts.slice(0, 6) };
    }
    async function viaLingva(q, from, to) {
      const r = await fetch(`https://lingva.ml/api/v1/${from}/${to}/${encodeURIComponent(q)}`);
      if (!r.ok) throw new Error('lingva ' + r.status);
      const j = await r.json();
      if (!j.translation) throw new Error('empty');
      return { text: j.translation, alts: [] };
    }
    const memo = new Map();   // the same text is not asked for twice
    async function translate(q, from, to) {
      const key = from + '|' + to + '|' + q;
      if (memo.has(key)) return memo.get(key);
      let res = null, err = null;
      for (const svc of [viaGoogle, viaLingva, viaMyMemory]) {
        try { res = await svc(q, from, to); break; } catch (e) { err = e; }
      }
      if (!res) throw err || new Error('translate failed');
      memo.set(key, res);
      return res;
    }
    function speak(text, lang) {
      try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = speechLang(lang); u.rate = 0.9; speechSynthesis.speak(u); } catch (e) { /* no speech */ }
    }
    function savePair() { localStorage.setItem(KEY, JSON.stringify(pair)); }
    function addHist(src, dst) {
      hist = hist.filter((h) => !(h.src === src && h.from === pair.from && h.to === pair.to));
      hist.unshift({ src, dst, from: pair.from, to: pair.to }); hist = hist.slice(0, 40);
      localStorage.setItem(HKEY, JSON.stringify(hist)); renderHist();
    }
    function insert(text) { if (Widgets.onInsertText) Widgets.onInsertText(text); }
    function renderHist() {
      histEl.innerHTML = '';
      if (!hist.length) { histEl.innerHTML = '<div class="tr-empty">Tu pojawią się ostatnie tłumaczenia.</div>'; return; }
      const head = document.createElement('div'); head.className = 'tr-hhead';
      head.innerHTML = '<span>Ostatnie</span><button class="tr-link">Wyczyść</button>';
      head.querySelector('button').onclick = () => { hist = []; localStorage.removeItem(HKEY); renderHist(); };
      histEl.appendChild(head);
      hist.slice(0, 12).forEach((h) => {
        const row = document.createElement('div'); row.className = 'tr-h';
        row.innerHTML = `<button class="tr-hmain"><b>${esc(h.src)}</b><span>${esc(h.dst)}</span></button><button class="tr-ins" title="Wstaw na stronę" aria-label="Wstaw na stronę">+</button>`;
        row.querySelector('.tr-hmain').onclick = () => { pair = { from: h.from, to: h.to }; savePair(); selF.value = pair.from; selT.value = pair.to; inp.value = h.src; run(true); };
        row.querySelector('.tr-ins').onclick = () => insert(`${h.src} — ${h.dst}`);
        histEl.appendChild(row);
      });
    }
    async function run(now) {
      clearTimeout(timer);
      const q = inp.value.trim();
      if (!q) { outEl.innerHTML = ''; altEl.innerHTML = ''; statEl.textContent = ''; last = null; return; }
      const go = async () => {
        const my = ++token;
        statEl.textContent = 'Tłumaczę…';
        try {
          const r = await translate(q, pair.from, pair.to);
          if (my !== token) return;
          last = { src: q, dst: r.text };
          statEl.textContent = '';
          outEl.innerHTML = `<div class="tr-dst">${esc(r.text)}</div><div class="tr-acts"><button data-a="say-dst">🔊 ${esc(langName(pair.to))}</button><button data-a="say-src">🔊 ${esc(langName(pair.from))}</button><button data-a="copy">Kopiuj</button><button data-a="ins" class="tr-main">Wstaw na stronę</button></div>`;
          outEl.querySelector('[data-a=say-dst]').onclick = () => speak(r.text, pair.to);
          outEl.querySelector('[data-a=say-src]').onclick = () => speak(q, pair.from);
          outEl.querySelector('[data-a=copy]').onclick = async () => { try { await navigator.clipboard.writeText(r.text); statEl.textContent = 'Skopiowano'; } catch (e) { statEl.textContent = 'Nie można skopiować'; } };
          outEl.querySelector('[data-a=ins]').onclick = () => { insert(`${q} — ${r.text}`); addHist(q, r.text); };
          altEl.innerHTML = r.alts.length ? '<div class="tr-lab">Inne znaczenia</div>' : '';
          r.alts.forEach((w) => { const b = document.createElement('button'); b.className = 'tr-chip'; b.textContent = w; b.onclick = () => insert(`${q} — ${w}`); altEl.appendChild(b); });
          addHist(q, r.text);
        } catch (e) {
          if (my !== token) return;
          outEl.innerHTML = ''; altEl.innerHTML = '';
          statEl.textContent = navigator.onLine === false ? 'Brak internetu — tłumacz potrzebuje połączenia.' : 'Nie udało się przetłumaczyć. Spróbuj za chwilę.';
        }
      };
      if (now) go(); else timer = setTimeout(go, 650);
    }
    function build() {
      const body = document.createElement('div'); body.className = 'tr-body';
      const opts = LANGS.map(([c, n]) => `<option value="${c}">${n}</option>`).join('');
      body.innerHTML = `<div class="tr-langs"><select class="tr-from">${opts}</select><button class="tr-swap" aria-label="Zamień języki">⇄</button><select class="tr-to">${opts}</select></div>
        <textarea class="tr-in" rows="2" placeholder="Wpisz słowo lub zdanie" autocapitalize="off" autocorrect="off" spellcheck="false"></textarea>
        <div class="tr-go"><button class="primary tr-do">Tłumacz</button><span class="tr-stat"></span></div>
        <div class="tr-out"></div><div class="tr-alt"></div><div class="tr-hist"></div>`;
      inp = body.querySelector('.tr-in'); outEl = body.querySelector('.tr-out'); altEl = body.querySelector('.tr-alt'); histEl = body.querySelector('.tr-hist'); statEl = body.querySelector('.tr-stat');
      selF = body.querySelector('.tr-from'); selT = body.querySelector('.tr-to');
      selF.value = pair.from; selT.value = pair.to;
      const changed = () => { pair = { from: selF.value, to: selT.value }; savePair(); run(true); };
      selF.onchange = changed; selT.onchange = changed;
      body.querySelector('.tr-swap').onclick = () => {
        pair = { from: pair.to, to: pair.from }; savePair(); selF.value = pair.from; selT.value = pair.to;
        if (last) inp.value = last.dst;
        run(true);
      };
      inp.addEventListener('input', () => run(false));
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(true); } });
      body.querySelector('.tr-do').onclick = () => run(true);
      p = panel('tr', 'Tłumacz', body);
      p.style.left = '12px'; p.style.top = '84px';
      renderHist();
    }
    function toggle() {
      if (!p) build();
      p.hidden = !p.hidden;
      if (!p.hidden) setTimeout(() => inp.focus(), 50);
      return !p.hidden;
    }
    function hide() { if (p) p.hidden = true; }
    return { toggle, hide, get on() { return !!p && !p.hidden; } };
  })();

  function closeAll() { ruler.hide(); calc.hide(); clock.hide(); translator.hide(); }
  const api = { ruler, calc, clock, translator, closeAll, CM, onInsertText: null };
  return api;
})();
