// Alien Jump — DOM screens: HUD, wardrobe/shop, records, daily quests, results, toasts.
'use strict';

AJ.UI = (function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const R = AJ.Render, S = AJ.Save;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Math.floor(n).toLocaleString('ru-RU');

  // ---------- icons ----------
  function initIcons() {
    const css = `.ic-coin{background-image:url(${R.iconURL('coin')})}.ic-crystal{background-image:url(${R.iconURL('crystal')})}.ic-star{background-image:url(${R.iconURL('star')})}.lives i{background-image:url(${R.iconURL('heart')})}`;
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  }

  function currentLook(override) {
    const e = Object.assign({}, S.data.equip, override || {});
    const skin = AJ.SKINS.find(s => s.id === e.skin) || AJ.SKINS[0];
    const col = AJ.COLORS.find(c => c.id === e.color);
    return { skin, colorHex: (col && col.hex) || skin.color, hat: e.hat, glasses: e.glasses, jumpfx: e.jumpfx, trail: e.trail };
  }

  function showScreen(id) {
    $$('.screen').forEach(s => s.classList.add('hidden'));
    if (id) $('#' + id).classList.remove('hidden');
  }

  function refreshWallet() {
    const d = S.data;
    $$('.wCoins').forEach(e => e.textContent = fmt(d.coins));
    $$('.wCrystals').forEach(e => e.textContent = fmt(d.crystals));
    $('#mCoins').textContent = fmt(d.coins);
    $('#mCrystals').textContent = fmt(d.crystals);
    $('#mBest').textContent = fmt(d.best.height) + ' м';
    const daily = S.ensureDaily();
    const claimable = daily.quests.some(q => !q.claimed && q.progress >= S.questDef(q.id).target);
    $('#qBadge').classList.toggle('hidden', !claimable);
  }

  function refreshToggles() {
    $$('.tog').forEach(b => b.classList.toggle('on', !!S.data.settings[b.dataset.tog]));
  }

  // ---------- toast & banner ----------
  let toastT = null;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }
  // banners are queued so two messages never overlap
  const bannerQ = [];
  let bannerBusy = false;
  function banner(text, color) {
    if (bannerQ.some(q => q.text === text) || bannerQ.length >= 2) return;
    bannerQ.push({ text, color });
    if (!bannerBusy) nextBanner();
  }
  function nextBanner() {
    const b = $('#banner'), q = bannerQ.shift();
    if (!q) { bannerBusy = false; return; }
    bannerBusy = true;
    b.textContent = q.text; b.style.setProperty('--bc', q.color || '#fff');
    b.classList.add('show');
    setTimeout(() => { b.classList.remove('show'); setTimeout(nextBanner, 400); }, 1900);
  }
  function clearBanners() { bannerQ.length = 0; $('#banner').classList.remove('show'); }

  // ---------- HUD ----------
  const hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function setHTML(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).innerHTML = v; } }
  function resetHud() { for (const k in hudCache) delete hudCache[k]; }
  function updateHud(g) {
    setHTML('#hHeight', `${fmt(g.run.height)}<small>м</small>`);
    setText('#hScore', fmt(g.run.score));
    setText('#hCoins', fmt(g.run.coins));
    setText('#hCrystals', fmt(g.run.crystals));
    setText('#hBest', 'Рекорд ' + fmt(Math.max(S.data.best.height, g.run.height)) + ' м');
    let lives = '';
    for (let i = 0; i < AJ.CFG.LIVES; i++) lives += `<i class="${i < g.player.lives ? '' : 'off'}"></i>`;
    setHTML('#hLives', lives);
    const pws = g.powerList();
    setHTML('#hPowers', pws.map(p => `<div class="pw" style="--c:${AJ.POWERS[p.id].color};--p:${p.frac.toFixed(2)}"><img src="${R.iconURL(p.id)}" alt="${esc(AJ.POWERS[p.id].short)}"><b>${p.label}</b></div>`).join(''));
    const cb = g.combo, ce = $('#hCombo');
    if (cb.mult > 1) {
      ce.classList.remove('hidden');
      setText('#hCombo b', 'x' + cb.mult);
      $('#hCombo em').style.width = (cb.timer / 1.7 * 100).toFixed(0) + '%';
    } else ce.classList.add('hidden');
  }

  // ---------- results ----------
  function showResults(run, res) {
    $('#oRecord').classList.toggle('hidden', !(res.rec.height || res.rec.score));
    $('#oTitle').textContent = res.rec.height ? 'Выше, чем когда-либо!' : 'Полёт окончен';
    $('#oScore').textContent = fmt(run.score);
    $('#oCoins').textContent = fmt(run.coins);
    $('#oCrystals').textContent = fmt(run.crystals);
    $('#oPowers').textContent = run.powerups;
    $('#oJumps').textContent = run.jumps;
    $('#oMult').textContent = 'x' + run.mult;
    const qs = res.quests.map(q => `<div>Задание выполнено: ${esc(q.text)} — забери награду в «Заданиях»</div>`);
    if (run.artifacts.length) qs.push(`<div>Найден артефакт: ${esc(run.artifacts.map(id => AJ.ARTIFACTS.find(a => a.id === id).name).join(', '))}</div>`);
    if (run.secrets) qs.push(`<div>Секретных платформ найдено: ${run.secrets}</div>`);
    $('#oQuests').innerHTML = qs.join('');
    showScreen('scrOver');
    // count-up height
    const el = $('#oHeight'), target = run.height, t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 900), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(target * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function pauseQuests(run) {
    const live = S.questLive(run);
    $('#pauseQuests').innerHTML = `<div class="q-timer small">Новые задания через <b>${timeLeft()}</b></div>` + live.map(({ def, live: v }) => {
      const f = Math.min(1, v / def.target);
      return `<div class="mq">${esc(def.text)} <small>${fmt(Math.min(v, def.target))}/${fmt(def.target)}</small><div class="bar"><i style="width:${(f * 100).toFixed(0)}%"></i></div></div>`;
    }).join('');
  }

  // ---------- quests screen ----------
  function rewardHTML(r) {
    const out = [];
    if (r.coins) out.push(`<i class="ic ic-coin"></i>${r.coins}`);
    if (r.crystals) out.push(`<i class="ic ic-crystal"></i>${r.crystals}`);
    return out.join(' ');
  }
  function timeLeft() {
    const s = Math.ceil(S.msLeft() / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
  function renderQuests() {
    const daily = S.ensureDaily();
    $('#questBody').innerHTML = `<div class="q-timer">Новые задания через <b>${timeLeft()}</b></div>` + daily.quests.map(q => {
      const def = S.questDef(q.id), f = Math.min(1, q.progress / def.target), done = q.progress >= def.target;
      const btn = q.claimed ? `<button class="btn btn-play small off" disabled>Получено</button>` :
        done ? `<button class="btn btn-play small" data-claim="${q.id}">Забрать</button>` :
          `<span class="pg">${fmt(Math.min(q.progress, def.target))} / ${fmt(def.target)}</span>`;
      return `<div class="quest ${q.claimed ? 'done' : ''}"><div><h3>${esc(def.text)}</h3><div class="rw">Награда: ${rewardHTML(def.reward)}</div></div>${btn}<div class="bar"><i style="width:${(f * 100).toFixed(0)}%"></i></div></div>`;
    }).join('') + `<p class="q-note">Каждые 5 минут — новые задания. Прогресс копится за все забеги, а невыбранные награды за выполненные задания начислятся сами.</p>`;
    refreshWallet();
  }

  // ---------- records screen ----------
  function renderRecords() {
    const d = S.data, s = d.stats;
    const runs = d.runs.length ? `<ol class="runs">${d.runs.map((r, i) => `<li><b>${i + 1}</b><span>${fmt(r.score)} очков · ${fmt(r.height)} м</span><small>${esc(r.date)}</small></li>`).join('')}</ol>` : `<p class="empty">Пока нет забегов — самое время прыгнуть!</p>`;
    $('#recBody').innerHTML = `
      <div class="stat-grid">
        <div class="big"><span>Лучшая высота</span><b>${fmt(d.best.height)} м</b></div>
        <div><span>Лучший счёт</span><b>${fmt(d.best.score)}</b></div>
        <div><span>Забегов</span><b>${fmt(s.games)}</b></div>
        <div><span>Всего монет</span><b>${fmt(s.coins)}</b></div>
        <div><span>Всего прыжков</span><b>${fmt(s.jumps)}</b></div>
        <div><span>Бонусов поймано</span><b>${fmt(s.powerups)}</b></div>
        <div><span>Врагов побеждено</span><b>${fmt(s.stomps)}</b></div>
      </div>
      <h4>Лучшие забеги</h4>${runs}`;
  }

  // ---------- wardrobe (shop & character) ----------
  const shop = { mode: 'shop', cat: 'skin', sel: null, t: 0, fx: null, lastBounce: 0 };
  function catList(cat) { return AJ.CATEGORIES.find(c => c.id === cat).list; }

  function openWardrobe(mode) {
    shop.mode = mode;
    $('#shopTitle').textContent = mode === 'shop' ? 'Магазин' : 'Персонаж';
    renderTabs();
    selectCat(shop.cat === 'artifacts' && mode === 'shop' ? 'skin' : shop.cat);
    showScreen('scrShop');
    sizePreview();
    refreshWallet();
  }
  function renderTabs() {
    const tabs = AJ.CATEGORIES.map(c => `<button class="tab" data-cat="${c.id}">${c.name}</button>`);
    if (shop.mode === 'char') tabs.push(`<button class="tab" data-cat="artifacts">Артефакты</button>`);
    $('#shopTabs').innerHTML = tabs.join('');
  }
  function selectCat(cat) {
    shop.cat = cat;
    $$('#shopTabs .tab').forEach(t => t.classList.toggle('on', t.dataset.cat === cat));
    if (cat === 'artifacts') { shop.sel = null; renderArtifacts(); updatePreviewInfo(); return; }
    shop.sel = S.data.equip[cat];
    renderGrid();
    updatePreviewInfo();
  }
  function priceLabel(cat, it) {
    const owned = S.isOwned(cat, it), eq = S.data.equip[cat] === it.id;
    if (eq) return `<span class="pr eq">Надето</span>`;
    if (owned) return `<span class="pr own">Есть</span>`;
    if (it.artifact) return `<span class="pr lock">${it.artifact} артеф.</span>`;
    const cur = it.cur === 'crystal' ? 'crystals' : 'coins';
    return `<span class="pr"><i class="ic ic-${it.cur === 'crystal' ? 'crystal' : 'coin'}"></i>${fmt(it.price)}</span>`;
  }
  function renderGrid() {
    const cat = shop.cat;
    let list = catList(cat);
    if (shop.mode === 'char') list = list.filter(it => S.isOwned(cat, it));
    $('#shopGrid').classList.remove('hidden');
    $('#shopGrid').className = 'grid';
    $('#shopGrid').innerHTML = list.map(it => {
      const cur = it.cur === 'crystal' ? 'crystals' : 'coins';
      const cant = !S.isOwned(cat, it) && !it.artifact && S.data[cur] < it.price;
      return `<button class="item ${it.id === shop.sel ? 'sel' : ''} ${cant ? 'cant' : ''}" data-item="${it.id}"><canvas width="128" height="128" data-cv="${it.id}"></canvas><span class="nm">${esc(it.name)}</span>${priceLabel(cat, it)}</button>`;
    }).join('') || `<p class="empty">Пока пусто — загляни в магазин.</p>`;
    $$('#shopGrid canvas').forEach(cv => drawCard(cv, cat, cv.dataset.cv));
  }
  function renderArtifacts() {
    const have = S.data.artifacts;
    const grid = $('#shopGrid');
    grid.className = 'arts';
    grid.innerHTML = `<p class="art-note">Найдено ${have.length} из ${AJ.ARTIFACTS.length}. 3 артефакта пробуждают образ «Древний», 6 — открывают «Корону Космоса». Ищи их выше 300 м!</p>` +
      AJ.ARTIFACTS.map(a => `<div class="art ${have.includes(a.id) ? '' : 'no'}"><canvas width="112" height="112" data-art="${a.id}"></canvas>${have.includes(a.id) ? esc(a.name) : '???'}</div>`).join('');
    $$('#shopGrid canvas').forEach(cv => {
      const c = cv.getContext('2d'); c.scale(2, 2);
      R.drawItem(c, { kind: 'artifact', aid: cv.dataset.art, x: 28, y: 28, phase: 0, static: true }, 0.5);
    });
  }
  function drawCard(cv, cat, id) {
    const c = cv.getContext('2d');
    c.clearRect(0, 0, 128, 128);
    c.save(); c.scale(2, 2);
    const base = currentLook();
    if (cat === 'skin' || cat === 'color') {
      const L = currentLook(cat === 'skin' ? { skin: id, color: 'default', hat: 'none', glasses: 'none' } : { color: id });
      if (cat === 'color' && id === 'default') L.colorHex = base.skin.color;
      R.drawAlien(c, 32, 60, { skin: L.skin, color: L.colorHex, hat: L.hat, glasses: L.glasses, sx: 0.82, sy: 0.82, t: 1, look: { x: 0.2, y: 0.1 } });
    } else if (cat === 'hat' || cat === 'glasses') {
      const L = currentLook({ [cat]: id });
      c.translate(32, 32); c.scale(1.05, 1.05);
      R.drawAlien(c, 0, cat === 'hat' ? 44 : 34, { skin: L.skin, color: L.colorHex, hat: L.hat, glasses: L.glasses, t: 1, look: { x: 0, y: 0 } });
    } else {
      drawFxIcon(c, cat, id, base.colorHex);
    }
    c.restore();
  }
  function drawFxIcon(c, cat, id, col) {
    const TAU = Math.PI * 2;
    c.lineCap = 'round';
    if (id === 'none') {
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3;
      c.beginPath(); c.arc(32, 32, 16, 0, TAU); c.moveTo(21, 43); c.lineTo(43, 21); c.stroke(); return;
    }
    if (cat === 'jumpfx') {
      c.fillStyle = 'rgba(255,255,255,0.25)'; R.rr(c, 14, 46, 36, 8, 4); c.fill();
      switch (id) {
        case 'dust': c.fillStyle = '#e7e9ff'; [[18, 42, 5], [27, 40, 4], [38, 41, 5], [46, 43, 3.5]].forEach(([x, y, r]) => { c.globalAlpha = 0.7; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }); c.globalAlpha = 1; break;
        case 'stars': c.fillStyle = '#ffe14d'; [[20, 30, 5], [32, 20, 6], [45, 30, 4.5], [27, 38, 3.5]].forEach(([x, y, r]) => { R.starPath(c, x, y, r, r * 0.45); c.fill(); }); break;
        case 'hearts': c.fillStyle = '#ff5d8f'; [[22, 32, 6], [40, 24, 7], [33, 40, 4]].forEach(([x, y, s]) => { R.heartPath(c, x, y, s); c.fill(); }); break;
        case 'rings': c.lineWidth = 2.5; c.strokeStyle = '#59f0ff'; c.beginPath(); c.ellipse(32, 44, 24, 7, 0, 0, TAU); c.stroke(); c.strokeStyle = '#fff'; c.beginPath(); c.ellipse(32, 44, 13, 4, 0, 0, TAU); c.stroke(); break;
        case 'confetti': ['#ff5d6c', '#ffe14d', '#59f0ff', '#7cff6b', '#c77dff', '#ff5d6c'].forEach((cc, i) => { c.save(); c.translate(16 + i * 6.5, 22 + (i % 3) * 8); c.rotate(i); c.fillStyle = cc; c.fillRect(-3, -2, 6, 4); c.restore(); }); break;
        case 'sparks': c.strokeStyle = '#59f0ff'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(32, 44); c.lineTo(26, 32); c.lineTo(31, 30); c.lineTo(24, 16); c.moveTo(34, 44); c.lineTo(42, 32); c.lineTo(37, 30); c.lineTo(46, 18); c.stroke(); R.glow(c, 32, 30, 24, '#59f0ff', 0.6); break;
      }
    } else {
      const pts = []; for (let i = 0; i < 7; i++) pts.push([14 + i * 6, 48 - i * 5 - Math.sin(i / 6 * Math.PI) * 6]);
      pts.forEach(([x, y], i) => {
        const f = (i + 1) / 7;
        c.globalAlpha = f;
        switch (id) {
          case 'sparkle': c.fillStyle = i % 2 ? '#fff' : '#ffe680'; R.starPath(c, x, y, 2 + f * 3, 1 + f); c.fill(); break;
          case 'bubbles': c.strokeStyle = '#a6ecff'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 2 + f * 3.5, 0, TAU); c.stroke(); break;
          case 'pixels': c.fillStyle = col; c.fillRect(x - f * 3, y - f * 3, f * 6, f * 6); break;
          case 'fire': R.glow(c, x, y, 6 + f * 6, '#ff7a2f', 0.9); c.fillStyle = '#ffd166'; c.beginPath(); c.arc(x, y, 1 + f * 2.5, 0, TAU); c.fill(); break;
          case 'rainbow': c.fillStyle = `hsl(${i * 50},100%,65%)`; c.beginPath(); c.arc(x, y, 2 + f * 4, 0, TAU); c.fill(); break;
          case 'comet': R.glow(c, x, y, 5 + f * 9, '#7fd4ff', 1); break;
        }
      });
      c.globalAlpha = 1;
    }
  }

  function selectedItem() {
    if (shop.cat === 'artifacts') return null;
    return catList(shop.cat).find(i => i.id === shop.sel);
  }
  function updatePreviewInfo() {
    const it = selectedItem(), btn = $('#pvBtn');
    btn.className = 'btn btn-play small';
    btn.disabled = false;
    if (!it) {
      $('#pvName').textContent = 'Коллекция';
      $('#pvDesc').textContent = 'Древние реликвии затерялись среди звёзд.';
      btn.classList.add('hidden'); return;
    }
    btn.classList.remove('hidden');
    const cat = shop.cat;
    $('#pvName').textContent = it.name;
    const descs = { color: 'Новый цвет для любого образа.', hat: 'Головной убор — только для красоты.', glasses: 'Стильные очки для космических прогулок.', jumpfx: 'Эффект при каждом прыжке.', trail: 'След, который тянется за тобой.' };
    $('#pvDesc').textContent = it.desc || descs[cat] || '';
    const owned = S.isOwned(cat, it), eq = S.data.equip[cat] === it.id;
    if (eq) { btn.textContent = 'Надето'; btn.classList.add('off'); btn.disabled = true; }
    else if (owned) btn.textContent = 'Надеть';
    else if (it.artifact) { btn.textContent = `Нужно артефактов: ${it.artifact}`; btn.classList.add('off'); btn.disabled = true; }
    else {
      const cry = it.cur === 'crystal';
      btn.innerHTML = `Купить <i class="ic ic-${cry ? 'crystal' : 'coin'}"></i>${fmt(it.price)}`;
      btn.classList.add(cry ? 'cry' : 'buy');
    }
  }
  function onItemClick(id) {
    AJ.Audio.play('click');
    shop.sel = id;
    $$('#shopGrid .item').forEach(e => e.classList.toggle('sel', e.dataset.item === id));
    updatePreviewInfo();
  }
  function onPreviewBtn() {
    const it = selectedItem(); if (!it) return;
    const cat = shop.cat;
    if (S.isOwned(cat, it)) { S.equip(cat, it.id); AJ.Audio.play('click'); }
    else {
      if (S.buy(cat, it)) { S.equip(cat, it.id); AJ.Audio.play('buy'); toast(`«${it.name}» теперь твой!`); shop.happy = 1.2; }
      else { AJ.Audio.play('nope'); const cry = it.cur === 'crystal'; toast(cry ? 'Не хватает кристаллов — ищи их высоко в небе' : 'Не хватает монет — прыгай и собирай!'); return; }
    }
    renderGrid(); updatePreviewInfo(); refreshWallet();
  }

  // animated preview canvas
  let pvCtx = null, pvW = 0;
  function sizePreview() {
    const cv = $('#previewCv'), dpr = Math.min(2, window.devicePixelRatio || 1);
    pvW = cv.clientWidth || 160;
    cv.width = pvW * dpr; cv.height = pvW * dpr;
    pvCtx = cv.getContext('2d'); pvCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!shop.fx) {
      shop.fx = Object.create(AJ.Game.prototype);
      Object.assign(shop.fx, { parts: [], texts: [], t: 0, player: { x: 0, y: 0 } });
    }
  }
  function drawPreview(dt) {
    if (!pvCtx || $('#scrShop').classList.contains('hidden')) return;
    const c = pvCtx, W = pvW, it = selectedItem();
    shop.t += dt;
    const ov = it ? { [shop.cat]: it.id } : {};
    const L = currentLook(ov);
    if (shop.cat === 'skin' && it) { const eqc = AJ.COLORS.find(x => x.id === S.data.equip.color); L.colorHex = (eqc && eqc.hex) || it.color; }
    c.clearRect(0, 0, W, W);
    const s = W / 150;
    c.save(); c.scale(s, s);
    // platform
    const T = 0.95, ph = (shop.t % T) / T;
    const jump = 4 * 46 * ph * (1 - ph);
    const fx = shop.fx; fx.look = L; fx.t = shop.t; fx.player.x = 75; fx.player.y = 118 - jump;
    if (ph < shop.lastPh) fx.emitJumpFx(75, 118);
    shop.lastPh = ph;
    if (L.trail !== 'none') { fx.trailT = (fx.trailT || 0) - dt; if (fx.trailT <= 0) { fx.trailT = 0.03; fx.player.vx = 0; fx.emitTrail(); } }
    fx.updateFx(dt);
    R.drawPlatform(c, { x: 75, y: 118, w: 84, type: 'normal' }, { plat: '#5fdc8c' }, shop.t);
    fx.drawParts(c, false);
    const sq = ph < 0.08 ? 1 - (0.08 - ph) * 3 : 1;
    shop.happy = Math.max(0, (shop.happy || 0) - dt);
    R.drawAlien(c, 75, 118 - jump, { skin: L.skin, color: L.colorHex, hat: L.hat, glasses: L.glasses, sx: 2 - sq, sy: sq, t: shop.t, mood: shop.happy > 0 ? 'happy' : 'idle', armsUp: shop.happy > 0 ? 1 : ph < 0.5 ? 0.6 : 0.2, look: { x: Math.sin(shop.t * 0.7), y: 0 }, blink: (shop.t % 3.2) < 0.12 ? 1 : 0 });
    fx.drawParts(c, true);
    c.restore();
  }

  return {
    initIcons, currentLook, showScreen, refreshWallet, refreshToggles, toast, banner, clearBanners, updateHud, resetHud, showResults,
    pauseQuests, renderQuests, timeLeft, renderRecords, openWardrobe, selectCat, onItemClick, onPreviewBtn, drawPreview, sizePreview,
    get shopMode() { return shop.mode; },
  };
})();
