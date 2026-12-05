// Alien Jump — bootstrap: canvas sizing, input, main loop, screen flow, menu scene.
'use strict';

(function () {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const C = AJ.CFG, R = AJ.Render, S = AJ.Save, UI = AJ.UI;
  const stage = $('#stage'), cv = $('#game'), ctx = cv.getContext('2d');

  let GH = 720, scale = 1, dpr = 1;
  let mode = 'menu';          // menu | play | pause | over | shop | char | records | quests
  let game = null;
  let prevScreen = 'menu';
  let hintT = 0;

  // ---------------- sizing ----------------
  function resize() {
    const vw = window.innerWidth, vh = window.innerHeight;
    let w, h;
    if (vh / vw >= 1.45) { w = vw; h = vh; }             // phone portrait: full screen
    else { h = Math.min(vh - (vw > 700 ? 32 : 0), vh); w = Math.min(vw, h / 1.62); }
    stage.style.width = Math.round(w) + 'px';
    stage.style.height = Math.round(h) + 'px';
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    scale = w / C.GW;
    GH = h / scale;
    if (game) game.GH = GH;
    UI.sizePreview();
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  // ---------------- input ----------------
  const keys = { left: false, right: false };
  const pointers = new Map();
  let lastDir = 0;
  function dirNow() {
    let l = keys.left, r = keys.right;
    for (const side of pointers.values()) { if (side < 0) l = true; else r = true; }
    if (l && r) return lastDir;
    return l ? -1 : r ? 1 : 0;
  }
  window.addEventListener('keydown', (e) => {
    AJ.Audio.init();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.left = true; lastDir = -1; e.preventDefault(); }
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.right = true; lastDir = 1; e.preventDefault(); }
    else if (e.code === 'Escape' || e.code === 'KeyP') { if (mode === 'play') pause(); else if (mode === 'pause') resume(); }
    else if ((e.code === 'Space' || e.code === 'Enter') && (mode === 'menu' || mode === 'over') && !e.repeat) { e.preventDefault(); startGame(); }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
  });
  window.addEventListener('blur', () => { keys.left = keys.right = false; pointers.clear(); if (mode === 'play') pause(); });
  stage.addEventListener('pointerdown', (e) => {
    if (mode !== 'play' || e.target !== cv) return;
    const r = stage.getBoundingClientRect();
    const side = e.clientX - r.left < r.width / 2 ? -1 : 1;
    pointers.set(e.pointerId, side); lastDir = side;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    e.preventDefault();
  });
  const up = (e) => pointers.delete(e.pointerId);
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  stage.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const r = stage.getBoundingClientRect();
    const side = e.clientX - r.left < r.width / 2 ? -1 : 1;
    if (pointers.get(e.pointerId) !== side) { pointers.set(e.pointerId, side); lastDir = side; }
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  // iPhone: sound may only start from a touch; block pinch-zoom and double-tap zoom
  document.addEventListener('touchend', () => AJ.Audio.init(), { passive: true });
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault());
  // installed (home-screen) mode: cache files for offline play; silently skipped where not allowed
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (mode === 'play') pause(); AJ.Audio.suspend(); }
    else AJ.Audio.resume();
  });

  // ---------------- flow ----------------
  function startGame() {
    AJ.Audio.init();
    AJ.Audio.duck(false);
    AJ.Audio.setTrack(0);
    pointers.clear();
    game = new AJ.Game(GH, UI.currentLook(), {
      banner: (t, c, d) => UI.banner(t, c, d),
      over: onGameOver,
    });
    mode = 'play';
    UI.resetHud();
    UI.clearBanners();
    UI.showScreen(null);
    $('#hud').classList.remove('hidden');
    if (!S.data.tutorial) { hintT = 4.5; $('#hint').classList.remove('hidden'); }
  }
  function onGameOver(run) {
    AJ.Audio.jet(false);
    const res = S.finishRun(run);
    mode = 'over';
    $('#hint').classList.add('hidden');
    if (res.rec.height || res.rec.score) setTimeout(() => AJ.Audio.play('record'), 250);
    AJ.Audio.duck(true);
    UI.showResults(run, res);
    UI.refreshWallet();
  }
  function pause() {
    if (mode !== 'play') return;
    mode = 'pause';
    AJ.Audio.jet(false); AJ.Audio.duck(true);
    UI.pauseQuests(game.run);
    UI.refreshToggles();
    UI.showScreen('scrPause');
  }
  function resume() {
    if (mode !== 'pause') return;
    mode = 'play';
    pointers.clear();
    AJ.Audio.duck(false);
    if (game.pw.jetpack > 0) AJ.Audio.jet(true);
    UI.showScreen(null);
  }
  function toMenu() {
    AJ.Audio.jet(false); AJ.Audio.duck(false); AJ.Audio.setTrack(AJ.Audio.MENU_TRACK);
    game = null; mode = 'menu';
    $('#hud').classList.add('hidden');
    UI.refreshWallet(); UI.refreshToggles();
    UI.showScreen('scrMenu');
  }
  function openPanel(which) {
    prevScreen = mode === 'over' ? 'over' : 'menu';
    if (which === 'shop' || which === 'char') { mode = which; UI.openWardrobe(which); }
    else if (which === 'records') { mode = 'records'; UI.renderRecords(); UI.showScreen('scrRecords'); }
    else if (which === 'quests') { mode = 'quests'; UI.renderQuests(); UI.showScreen('scrQuests'); }
    $('#hud').classList.add('hidden');
  }
  function back() {
    if (prevScreen === 'over' && game) { mode = 'over'; UI.showScreen('scrOver'); UI.refreshWallet(); }
    else toMenu();
  }

  // ---------------- buttons ----------------
  stage.addEventListener('click', (e) => {
    AJ.Audio.init();
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act) {
      AJ.Audio.play('click');
      switch (b.dataset.act) {
        case 'play': startGame(); break;
        case 'shop': openPanel('shop'); break;
        case 'char': openPanel('char'); break;
        case 'records': openPanel('records'); break;
        case 'quests': openPanel('quests'); break;
        case 'resume': resume(); break;
        case 'restart': startGame(); break;
        case 'menu': toMenu(); break;
        case 'back': back(); break;
      }
    } else if (b.dataset.tog) {
      const k = b.dataset.tog;
      S.data.settings[k] = !S.data.settings[k]; S.write();
      if (k === 'sound') AJ.Audio.setSfx(S.data.settings.sound); else AJ.Audio.setMusic(S.data.settings.music);
      UI.refreshToggles(); AJ.Audio.play('click');
    } else if (b.dataset.cat) { AJ.Audio.play('click'); UI.selectCat(b.dataset.cat); }
    else if (b.dataset.item) UI.onItemClick(b.dataset.item);
    else if (b.dataset.claim) {
      if (S.claim(b.dataset.claim)) { AJ.Audio.play('buy'); UI.toast('Награда получена!'); }
      UI.renderQuests();
    } else if (b.id === 'pvBtn') UI.onPreviewBtn();
    else if (b.id === 'btnPause') pause();
  });

  // ---------------- menu scene ----------------
  const menu = { t: 0, fx: null, lastPh: 0 };
  const menuItems = [
    { kind: 'coin', x: 70, y: 0.36, phase: 0 }, { kind: 'coin', x: 350, y: 0.42, phase: 1 },
    { kind: 'star', x: 330, y: 0.3, phase: 2 }, { kind: 'crystal', x: 90, y: 0.55, phase: 3 },
  ];
  function drawMenu(dt) {
    menu.t += dt;
    const t = menu.t, W = C.GW;
    const cam = -t * 22;
    const hm = (t * 5) % (C.BIOME_LEN * AJ.BIOMES.length);
    R.drawBackground(ctx, cam, W, GH, hm, t);
    const by = GH * 0.6;
    const { a, b, k } = R.biomeAt(hm);
    const biome = { plat: AJ.mix(a.plat, b.plat, k) };
    R.drawPlatform(ctx, { x: W / 2, y: by, w: 90, type: 'normal' }, biome, t);
    R.drawPlatform(ctx, { x: 80, y: by - 120 + Math.sin(t) * 4, w: 70, type: 'trampoline', squish: 0 }, biome, t);
    R.drawPlatform(ctx, { x: 340, y: by - 190 + Math.sin(t + 1) * 4, w: 66, type: 'ice' }, biome, t);
    for (const it of menuItems) R.drawItem(ctx, { ...it, y: GH * it.y }, t);
    const L = UI.currentLook();
    if (!menu.fx) { menu.fx = Object.create(AJ.Game.prototype); Object.assign(menu.fx, { parts: [], texts: [], t: 0, player: { x: W / 2, y: by, vx: 0 } }); }
    const fx = menu.fx; fx.look = L; fx.t = t;
    const T = 1.05, ph = (t % T) / T, jump = 4 * 120 * ph * (1 - ph);
    fx.player.y = by - jump;
    if (ph < menu.lastPh) { fx.emitJumpFx(W / 2, by); }
    menu.lastPh = ph;
    fx.trailT = (fx.trailT || 0) - dt;
    if (fx.trailT <= 0) { fx.trailT = 0.03; fx.emitTrail(); }
    fx.updateFx(dt);
    fx.drawParts(ctx, false);
    const sq = ph < 0.07 ? 0.72 + ph * 4 : ph > 0.95 ? 1.08 : 1 + Math.sin(ph * Math.PI) * 0.06;
    R.drawAlien(ctx, W / 2, by - jump, {
      skin: L.skin, color: L.colorHex, hat: L.hat, glasses: L.glasses, sx: (2 - sq) * 1.6, sy: sq * 1.6, t,
      armsUp: ph > 0.1 && ph < 0.6 ? 0.9 : 0.2, mood: ph > 0.25 && ph < 0.6 ? 'happy' : 'idle',
      look: { x: Math.sin(t * 0.8), y: Math.cos(t * 0.6) * 0.4 }, blink: (t % 3.4) < 0.12 ? 1 : 0,
    });
    fx.drawParts(ctx, true);
  }

  // ---------------- main loop ----------------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.034, Math.max(0, (now - last) / 1000));
    last = now;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    if (game && (mode === 'play' || mode === 'over' || mode === 'pause' || (prevScreen === 'over' && mode !== 'menu'))) {
      if (mode === 'play') {
        // two half-steps keep the physics stable on slow frames
        const d = dirNow();
        game.update(dt / 2, d); if (mode === 'play' && game.state !== 'over') game.update(dt / 2, d);
        UI.updateHud(game);
        if (hintT > 0) {
          hintT -= dt;
          if (hintT <= 0 || (d !== 0 && hintT < 3.5)) { hintT = 0; $('#hint').classList.add('hidden'); S.data.tutorial = true; S.write(); }
        }
      } else if (mode === 'over') {
        game.updateFx(dt); game.t += dt;
      }
      game.draw(ctx);
    } else {
      drawMenu(dt);
    }
    UI.drawPreview(dt);
    requestAnimationFrame(frame);
  }

  AJ.debug = { get game() { return game; }, get mode() { return mode; }, start: startGame };

  // quests rotate every 5 minutes: keep the visible screens in sync
  setInterval(() => {
    S.ensureDaily();
    const got = S.takeAutoClaimed();
    if (got) {
      const parts = [];
      if (got.coins) parts.push(got.coins + ' монет');
      if (got.crystals) parts.push(got.crystals + ' кристаллов');
      UI.toast('Награды за выполненные задания: +' + parts.join(' и +'));
    }
    if (mode === 'quests') UI.renderQuests();
    else if (mode === 'pause' && game) UI.pauseQuests(game.run);
    else if (mode === 'menu' || mode === 'over') UI.refreshWallet();
  }, 1000);

  // ---------------- boot ----------------
  UI.initIcons();
  AJ.Audio.setSfx(S.data.settings.sound);
  AJ.Audio.setMusic(S.data.settings.music);
  resize();
  toMenu();
  requestAnimationFrame(frame);
  // re-layout once the web font arrives (text metrics change)
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
})();
