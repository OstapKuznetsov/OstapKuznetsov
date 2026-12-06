// Small UI helpers: dialogs, menus, toasts.
const UI = (() => {
  const layer = () => document.getElementById('layer');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function fillIcons(root) { root.querySelectorAll('i[data-i]').forEach((i) => { i.outerHTML = ICON(i.dataset.i); }); }
  function h(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); fillIcons(t.content); return t.content.firstElementChild; }

  let toastT = 0;
  function toast(msg, ms = 2600) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false; t.classList.remove('show'); void t.offsetWidth; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => { t.classList.remove('show'); setTimeout(() => { t.hidden = true; }, 250); }, ms);
  }

  // Modal dialog. body is HTML or an element. buttons: [{text, cls, value}]
  function modal({ title, body, buttons = [], wide = false, onOpen }) {
    return new Promise((resolve) => {
      const m = h(`<div class="modal-wrap"><div class="modal ${wide ? 'wide' : ''}" role="dialog">
        <div class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn sm" data-close><i data-i="close"></i></button></div>
        <div class="modal-body"></div>
        ${buttons.length ? '<div class="modal-foot"></div>' : ''}</div></div>`);
      const bodyEl = m.querySelector('.modal-body');
      if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
      fillIcons(bodyEl);
      const close = (v) => { m.classList.add('out'); setTimeout(() => m.remove(), 160); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') close(null); if (e.key === 'Enter' && e.target.tagName === 'INPUT') { const b = buttons.find((x) => x.primary); if (b) close(b.value); } };
      document.addEventListener('keydown', onKey);
      buttons.forEach((b) => {
        const el = document.createElement('button'); el.className = b.cls || (b.primary ? 'primary' : 'ghost'); el.textContent = b.text;
        el.onclick = () => close(typeof b.value === 'function' ? b.value() : b.value);
        m.querySelector('.modal-foot').appendChild(el);
      });
      m.querySelector('[data-close]').onclick = () => close(null);
      m.addEventListener('pointerdown', (e) => { if (e.target === m) close(null); });
      layer().appendChild(m);
      m.close = close;
      if (onOpen) onOpen(m, close);
      const inp = m.querySelector('input[type=text]'); if (inp) setTimeout(() => { inp.focus(); inp.select(); }, 60);
    });
  }
  async function prompt(title, value = '', placeholder = '', okText = 'Gotowe') {
    let inp;
    const body = h(`<div><input type="text" class="field" maxlength="80"></div>`);
    inp = body.querySelector('input'); inp.value = value; inp.placeholder = placeholder;
    const r = await modal({ title, body, buttons: [{ text: 'Anuluj', value: null }, { text: okText, primary: true, value: () => inp.value.trim() }] });
    return r === null ? null : r;
  }
  async function confirm(title, text, okText = 'Usuń', danger = true) {
    const r = await modal({ title, body: `<p class="muted">${esc(text)}</p>`, buttons: [{ text: 'Anuluj', value: false }, { text: okText, cls: danger ? 'primary danger' : 'primary', primary: true, value: true }] });
    return !!r;
  }

  // Popup menu next to an element. items: [{icon, text, danger, on, check}] or a separator
  let openMenu = null;
  function menu(anchor, items, { align = 'right' } = {}) {
    closeMenu();
    const m = h('<div class="menu" role="menu"></div>');
    items.forEach((it) => {
      if (it === '-') { m.appendChild(h('<div class="menu-sep"></div>')); return; }
      if (it.label) { m.appendChild(h(`<div class="menu-label">${esc(it.label)}</div>`)); return; }
      const b = h(`<button class="menu-item ${it.danger ? 'danger' : ''}">${it.icon ? ICON(it.icon) : '<span class="mi-gap"></span>'}<span>${esc(it.text)}</span>${it.check ? ICON('check') : ''}</button>`);
      b.onclick = (e) => { e.stopPropagation(); closeMenu(); it.on && it.on(); };
      m.appendChild(b);
    });
    const back = h('<div class="menu-back"></div>');
    back.addEventListener('pointerdown', (e) => { e.preventDefault(); closeMenu(); });
    layer().appendChild(back); layer().appendChild(m);
    const r = anchor.getBoundingClientRect();
    const mw = m.offsetWidth, mh = m.offsetHeight, W = innerWidth, H = innerHeight;
    let x = align === 'right' ? r.right - mw : r.left; x = Math.max(8, Math.min(W - mw - 8, x));
    let y = r.bottom + 6; if (y + mh > H - 8) y = Math.max(8, r.top - mh - 6);
    m.style.left = x + 'px'; m.style.top = y + 'px';
    openMenu = { m, back };
  }
  function closeMenu() { if (openMenu) { openMenu.m.remove(); openMenu.back.remove(); openMenu = null; } }

  async function shareFile(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  }

  function busy(text) {
    const b = h(`<div class="busy"><div class="spinner"></div><span>${esc(text)}</span></div>`);
    layer().appendChild(b);
    return () => b.remove();
  }

  const MONTHS = ['sty', 'lut', 'mar', 'kwi', 'maj', 'cze', 'lip', 'sie', 'wrz', 'paź', 'lis', 'gru'];
  function when(ts) {
    const d = new Date(ts), now = new Date();
    const hm = d.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
    const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = (day(now) - day(d)) / 864e5;
    if (diff === 0) return 'Dziś, ' + hm;
    if (diff === 1) return 'Wczoraj, ' + hm;
    return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : ''}`;
  }
  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    return `${n} ${n === 1 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many}`;
  }

  return { h, esc, fillIcons, toast, modal, prompt, confirm, menu, closeMenu, shareFile, busy, when, plural };
})();
