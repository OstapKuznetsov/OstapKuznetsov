// Alien Jump — procedural drawing: the alien, platforms, items, hazards, biomes.
'use strict';

AJ.Render = (function () {
  const TAU = Math.PI * 2;
  const INK = '#1a1030';

  function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU); }
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function starPath(c, x, y, r, ri, n = 5, rot = -Math.PI / 2) {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = rot + i * Math.PI / n, rad = i % 2 ? ri : r;
      c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    c.closePath();
  }
  function heartPath(c, x, y, s) {
    c.beginPath();
    c.moveTo(x, y + s * 0.35);
    c.bezierCurveTo(x - s * 1.1, y - s * 0.4, x - s * 0.45, y - s * 1.05, x, y - s * 0.45);
    c.bezierCurveTo(x + s * 0.45, y - s * 1.05, x + s * 1.1, y - s * 0.4, x, y + s * 0.35);
    c.closePath();
  }

  // cached additive glow sprites
  const glowCache = {};
  let glowOff = false; // small DOM icons skip the glow (it would be clipped into a square)
  function glow(c, x, y, r, color, a = 1) {
    if (glowOff) return;
    let g = glowCache[color];
    if (!g) {
      g = document.createElement('canvas'); g.width = g.height = 64;
      const gc = g.getContext('2d');
      const grd = gc.createRadialGradient(32, 32, 0, 32, 32, 32);
      grd.addColorStop(0, AJ.rgba(color, 0.9)); grd.addColorStop(0.35, AJ.rgba(color, 0.35)); grd.addColorStop(1, AJ.rgba(color, 0));
      gc.fillStyle = grd; gc.fillRect(0, 0, 64, 64);
      glowCache[color] = g;
    }
    const pa = c.globalAlpha, pc = c.globalCompositeOperation;
    c.globalAlpha = pa * a; c.globalCompositeOperation = 'lighter';
    c.drawImage(g, x - r, y - r, r * 2, r * 2);
    c.globalAlpha = pa; c.globalCompositeOperation = pc;
  }

  // =================== THE ALIEN ===================
  // origin = bottom-center between the feet; the character is ~62 units tall
  function drawAlien(c, x, y, o) {
    const sk = o.skin, col = o.color, t = o.t || 0;
    const dark = AJ.shade(col, -0.38), light = AJ.shade(col, 0.45);
    const mood = o.mood || 'idle', look = o.look || { x: 0, y: 0 }, blink = o.blink || 0;
    const hat = o.hat && o.hat !== 'none' ? AJ.HATS.find(h => h.id === o.hat) : null;
    c.save();
    c.translate(x, y);
    if (o.rot) c.rotate(o.rot);
    c.scale(o.sx || 1, o.sy || 1);
    if (o.alpha != null) c.globalAlpha *= o.alpha;
    if (sk.ghost) c.globalAlpha *= 0.8;

    // shadow aura for ghost
    if (sk.ghost) glow(c, 0, -28, 40, '#9fd8ff', 0.35);

    // ---- legs ----
    if (sk.legs === 'tentacles') {
      c.lineCap = 'round';
      for (let i = -1.5; i <= 1.5; i += 1) {
        c.strokeStyle = i % 2 ? dark : AJ.shade(col, -0.2); c.lineWidth = 4.2;
        c.beginPath(); c.moveTo(i * 5, -10);
        c.quadraticCurveTo(i * 7 + Math.sin(t * 9 + i * 2) * 4, -4, i * 9 + Math.sin(t * 9 + i * 2 + 1.5) * 3, 0);
        c.stroke();
      }
    } else if (sk.legs !== 'wisp') {
      c.fillStyle = dark;
      ell(c, -7, -3.2, 6.6, 3.7); c.fill();
      ell(c, 7, -3.2, 6.6, 3.7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.18)';
      ell(c, -8, -4.5, 3, 1.2); c.fill(); ell(c, 6, -4.5, 3, 1.2); c.fill();
    }

    // ---- antenna / ears / horns (behind head) ----
    if (!(hat && hat.hide)) {
      c.lineCap = 'round';
      if (sk.antenna === 'single' || sk.antenna === 'double') {
        const list = sk.antenna === 'single' ? [[0, 0]] : [[-7, -1], [7, 1]];
        for (const [ox, sgn] of list) {
          const tipX = ox * 1.7 + 3 * (sgn || 1) + Math.sin(t * 4 + ox) * 2.5;
          const tipY = -61 + Math.cos(t * 5 + ox) * 1.5;
          c.strokeStyle = dark; c.lineWidth = 2.6;
          c.beginPath(); c.moveTo(ox, -46); c.quadraticCurveTo(ox + 1, -56, tipX, tipY); c.stroke();
          glow(c, tipX, tipY, 12, '#fff27a', 0.8);
          c.fillStyle = '#fff27a'; ell(c, tipX, tipY, 4.3, 4.3); c.fill();
          c.fillStyle = '#ffffff'; ell(c, tipX - 1.3, tipY - 1.3, 1.4, 1.4); c.fill();
        }
      } else if (sk.antenna === 'horns') {
        c.fillStyle = AJ.shade(col, 0.6);
        for (const s of [-1, 1]) {
          c.beginPath(); c.moveTo(s * 7, -46); c.quadraticCurveTo(s * 15, -50, s * 15, -60); c.quadraticCurveTo(s * 11, -52, s * 13, -44); c.closePath(); c.fill();
        }
      } else if (sk.antenna === 'bolt') {
        c.strokeStyle = '#5b6b7c'; c.lineWidth = 2.5;
        c.beginPath(); c.moveTo(0, -48); c.lineTo(0, -58); c.stroke();
        const on = Math.sin(t * 6) > 0;
        if (on) glow(c, 0, -59, 10, '#ff4d6d', 0.9);
        c.fillStyle = on ? '#ff4d6d' : '#7a2a3a'; ell(c, 0, -59, 3.2, 3.2); c.fill();
      }
    }
    if (sk.antenna === 'ears') {
      for (const s of [-1, 1]) {
        c.fillStyle = col; ell(c, s * 14, -45, 6.5, 10, s * 0.45); c.fill();
        c.fillStyle = '#ff9fc0'; ell(c, s * 14, -45, 3.4, 6.5, s * 0.45); c.fill();
      }
    }

    // ---- body ----
    if (sk.legs === 'wisp') {
      const sw = Math.sin(t * 6) * 3;
      const g = c.createLinearGradient(0, -26, 0, 4);
      g.addColorStop(0, col); g.addColorStop(1, AJ.rgba(col, 0));
      c.fillStyle = g;
      c.beginPath(); c.moveTo(-12, -18);
      c.bezierCurveTo(-13, -6, -6, -8, sw - 3, 3);
      c.bezierCurveTo(-1, -6, 3, -4, sw + 5, 1);
      c.bezierCurveTo(6, -6, 13, -6, 12, -18);
      c.closePath(); c.fill();
    } else {
      const bg = c.createLinearGradient(0, -26, 0, -4);
      bg.addColorStop(0, light); bg.addColorStop(0.5, col); bg.addColorStop(1, dark);
      c.fillStyle = bg; ell(c, 0, -15, 11.5, 10.5); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.22)'; ell(c, 0, -13, 6.5, 6); c.fill();
      if (sk.metal) {
        c.strokeStyle = 'rgba(30,40,60,0.45)'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(-9, -15); c.lineTo(9, -15); c.stroke();
        c.fillStyle = '#4dfcff'; ell(c, 0, -11, 2, 2); c.fill();
      }
    }

    // ---- arms ----
    const up = o.armsUp || 0;
    c.strokeStyle = col; c.lineWidth = 4; c.lineCap = 'round';
    for (const s of [-1, 1]) {
      const wave = Math.sin(t * 7 + s) * 2 * (1 - up);
      const hx = s * (16 + up * 2), hy = -10 + wave - up * 19;
      c.beginPath(); c.moveTo(s * 9, -18); c.quadraticCurveTo(s * 15, -17 - up * 6, hx, hy); c.stroke();
      c.fillStyle = light; ell(c, hx, hy, 3, 3); c.fill();
    }

    // ---- head ----
    if (sk.fuzz) {
      c.fillStyle = col;
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * TAU, wob = Math.sin(t * 3 + i) * 0.6;
        ell(c, Math.cos(a) * (18 + wob), -34 + Math.sin(a) * (15.5 + wob), 4, 4); c.fill();
      }
    }
    const hg = c.createRadialGradient(-6, -42, 2, 0, -34, 22);
    hg.addColorStop(0, light); hg.addColorStop(0.55, col); hg.addColorStop(1, dark);
    c.fillStyle = hg; ell(c, 0, -34, 18, 15.5); c.fill();
    if (sk.metal) {
      c.fillStyle = 'rgba(255,255,255,0.35)';
      ell(c, -8, -42, 6, 2.5, -0.4); c.fill();
      c.fillStyle = '#5b6b7c';
      ell(c, -18, -34, 2.6, 4.5); c.fill(); ell(c, 18, -34, 2.6, 4.5); c.fill();
    } else {
      c.fillStyle = 'rgba(255,255,255,0.28)'; ell(c, -7, -43, 5, 2.6, -0.4); c.fill();
    }
    if (sk.spots) {
      c.fillStyle = AJ.rgba('#ffffff', 0.25);
      ell(c, 11, -42, 2.6, 2.2); c.fill(); ell(c, 14, -36, 1.6, 1.4); c.fill(); ell(c, -13, -40, 1.8, 1.6); c.fill();
    }
    if (sk.glyphs) {
      c.strokeStyle = AJ.rgba('#7a4a10', 0.75); c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(-6, -46); c.lineTo(-3, -48.5); c.lineTo(0, -46); c.lineTo(3, -48.5); c.lineTo(6, -46); c.stroke();
      c.beginPath(); c.arc(-13, -30, 2.4, 0, TAU); c.stroke(); c.beginPath(); c.arc(13, -30, 2.4, 0, TAU); c.stroke();
      glow(c, 0, -47, 10, '#ffe14d', 0.4 + Math.sin(t * 3) * 0.2);
    }

    // ---- cheeks ----
    if (!sk.metal && sk.eyes !== 3) {
      c.fillStyle = 'rgba(255,105,150,0.42)';
      ell(c, -12.5, -28, 3.4, 2); c.fill(); ell(c, 12.5, -28, 3.4, 2); c.fill();
    }

    // ---- eyes ----
    if (sk.visor) {
      c.fillStyle = '#0d1b2a'; rr(c, -14.5, -41, 29, 12, 6); c.fill();
      if (mood === 'happy') {
        c.strokeStyle = '#4dfcff'; c.lineWidth = 2.2;
        for (const s of [-1, 1]) { c.beginPath(); c.arc(s * 6, -33, 3.5, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
      } else if (mood === 'hurt') {
        c.strokeStyle = '#ff4d6d'; c.lineWidth = 2;
        for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 6 - 3, -38); c.lineTo(s * 6 + 3, -32); c.moveTo(s * 6 + 3, -38); c.lineTo(s * 6 - 3, -32); c.stroke(); }
      } else {
        const sx = Math.max(-9, Math.min(9, look.x * 8 + Math.sin(t * 2) * 2));
        glow(c, sx, -35, 12, '#4dfcff', 0.9);
        c.fillStyle = mood === 'scared' ? '#ffd166' : '#4dfcff';
        rr(c, sx - 4, -37, 8, 4, 2); c.fill();
      }
    } else {
      const L = sk.eyes === 1 ? [[0, -35, 9.5, 10.5]] :
        sk.eyes === 3 ? [[-9, -33, 5.2, 6.2], [9, -33, 5.2, 6.2], [0, -43, 4.6, 5.2]] :
          [[-7.2, -35, 6, 7.6], [7.2, -35, 6, 7.6]];
      for (const [ex, ey, rx, ry] of L) {
        if (mood === 'happy') {
          c.strokeStyle = INK; c.lineWidth = 2.6; c.lineCap = 'round';
          c.beginPath(); c.arc(ex, ey + 2.5, rx * 0.8, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
        } else if (mood === 'hurt') {
          c.strokeStyle = INK; c.lineWidth = 2.4; c.lineCap = 'round';
          const k = rx * 0.6;
          c.beginPath(); c.moveTo(ex - k, ey - k); c.lineTo(ex + k, ey + k); c.moveTo(ex + k, ey - k); c.lineTo(ex - k, ey + k); c.stroke();
        } else {
          const k = mood === 'scared' ? 1.15 : 1;
          const open = Math.max(0.08, 1 - blink);
          c.fillStyle = '#ffffff'; ell(c, ex, ey, rx * k, ry * k * open); c.fill();
          c.strokeStyle = 'rgba(26,16,48,0.25)'; c.lineWidth = 1; c.stroke();
          if (open > 0.35) {
            const pr = rx * (mood === 'scared' ? 0.36 : 0.56);
            const px = ex + look.x * rx * 0.38, py = ey + look.y * ry * 0.3;
            c.fillStyle = INK; ell(c, px, py, pr, pr * 1.12 * open); c.fill();
            c.fillStyle = '#ffffff'; ell(c, px - pr * 0.38, py - pr * 0.42, pr * 0.36, pr * 0.36); c.fill();
          }
        }
      }
    }

    // ---- mouth ----
    const my = sk.eyes === 3 ? -24.5 : -26;
    if (sk.metal) {
      c.strokeStyle = '#3d4b5c'; c.lineWidth = 1.3;
      for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(i * 3, my - 1.5); c.lineTo(i * 3, my + 1.5); c.stroke(); }
    } else if (mood === 'happy') {
      c.fillStyle = '#3a0f2a'; c.beginPath(); c.moveTo(-5.5, my - 1); c.arc(0, my - 1, 5.5, 0, Math.PI); c.closePath(); c.fill();
      c.fillStyle = '#ff7a9a'; ell(c, 0, my + 2.6, 2.8, 1.5); c.fill();
    } else if (mood === 'scared' || mood === 'hurt') {
      c.fillStyle = '#3a0f2a'; ell(c, 0, my + 0.5, 2.8, 3.4); c.fill();
    } else {
      c.strokeStyle = INK; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath(); c.arc(0, my - 2, 4, Math.PI * 0.2, Math.PI * 0.8); c.stroke();
    }

    drawGlasses(c, o.glasses, t);
    drawHat(c, o.hat, t);
    c.restore();
  }

  function drawGlasses(c, id, t) {
    if (!id || id === 'none') return;
    const y = -35;
    c.lineCap = 'round';
    if (id === 'nerd') {
      c.fillStyle = 'rgba(255,255,255,0.18)'; c.strokeStyle = '#2b2233'; c.lineWidth = 2.3;
      for (const s of [-1, 1]) { ell(c, s * 7.5, y, 7.2, 7.2); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(-0.5, y - 1); c.lineTo(0.5, y - 1); c.stroke();
      c.beginPath(); c.moveTo(-14.5, y - 1); c.lineTo(-18, y - 3); c.moveTo(14.5, y - 1); c.lineTo(18, y - 3); c.stroke();
    } else if (id === 'shades') {
      c.fillStyle = '#141420';
      for (const s of [-1, 1]) {
        c.beginPath();
        c.moveTo(s * 1.5, y - 5); c.lineTo(s * 15, y - 5); c.quadraticCurveTo(s * 15, y + 6, s * 8, y + 5);
        c.quadraticCurveTo(s * 1.5, y + 5, s * 1.5, y - 5); c.closePath(); c.fill();
      }
      c.fillRect(-17, y - 6, 34, 2.5);
      c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(-12, y - 2); c.lineTo(-9, y + 1); c.moveTo(4, y - 2); c.lineTo(7, y + 1); c.stroke();
    } else if (id === 'monocle') {
      c.strokeStyle = '#ffc832'; c.lineWidth = 2;
      c.fillStyle = 'rgba(200,240,255,0.2)'; ell(c, 7.5, y, 7.5, 7.5); c.fill(); c.stroke();
      c.lineWidth = 1; c.beginPath(); c.moveTo(14, y + 3); c.quadraticCurveTo(18, y + 14, 10, y + 20); c.stroke();
    } else if (id === 'star') {
      for (const s of [-1, 1]) {
        starPath(c, s * 7.5, y, 9.5, 4.6, 5, -Math.PI / 2 + Math.sin(t * 2) * 0.1);
        c.fillStyle = 'rgba(255,95,210,0.82)'; c.fill();
        c.strokeStyle = '#ffffff'; c.lineWidth = 1.2; c.stroke();
      }
    } else if (id === 'visor') {
      glow(c, 0, y, 22, '#4dfcff', 0.5);
      c.fillStyle = 'rgba(77,252,255,0.45)'; rr(c, -18, y - 5.5, 36, 11, 5.5); c.fill();
      c.strokeStyle = '#bffcff'; c.lineWidth = 1.2; c.stroke();
      const sx = Math.sin(t * 3) * 13;
      c.fillStyle = 'rgba(255,255,255,0.8)'; c.fillRect(sx - 1.5, y - 4.5, 3, 9);
    }
  }

  function drawHat(c, id, t) {
    if (!id || id === 'none') return;
    if (id === 'propeller') {
      c.fillStyle = '#ff5d6c'; c.beginPath(); c.ellipse(0, -46, 12.5, 9.5, 0, Math.PI, TAU); c.closePath(); c.fill();
      c.fillStyle = '#ffe14d'; c.beginPath(); c.ellipse(0, -46, 4.5, 9.5, 0, Math.PI, TAU); c.closePath(); c.fill();
      c.fillStyle = '#c93a4a'; ell(c, 7, -46, 11, 2.4); c.fill();
      c.strokeStyle = '#555'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, -55); c.lineTo(0, -59); c.stroke();
      const k = Math.abs(Math.cos(t * 18));
      c.fillStyle = '#57b8ff'; ell(c, 0, -59.5, 12 * k + 1, 2.2); c.fill();
      c.fillStyle = '#333'; ell(c, 0, -59.5, 1.6, 1.6); c.fill();
    } else if (id === 'beanie') {
      c.fillStyle = '#4fa3ff'; c.beginPath(); c.ellipse(0, -45, 17.5, 13.5, 0, Math.PI, TAU); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5;
      for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 5, -47); c.lineTo(i * 4, -56); c.stroke(); }
      c.fillStyle = '#2d6fd1'; rr(c, -18.5, -48, 37, 6.5, 3); c.fill();
      c.fillStyle = '#ffffff'; ell(c, 0, -60, 4.8, 4.8); c.fill();
    } else if (id === 'party') {
      c.fillStyle = '#ff7ad9'; c.beginPath(); c.moveTo(-10, -46); c.lineTo(10, -46); c.lineTo(2, -73); c.closePath(); c.fill();
      c.save(); c.clip();
      c.strokeStyle = '#ffe14d'; c.lineWidth = 3;
      for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-12, -50 - i * 7); c.lineTo(12, -56 - i * 7); c.stroke(); }
      c.restore();
      c.fillStyle = '#59f0ff'; ell(c, 2, -74, 3.6, 3.6); c.fill();
    } else if (id === 'crown' || id === 'cosmic') {
      const cosmic = id === 'cosmic';
      if (cosmic) glow(c, 0, -54, 24, '#a77bff', 0.6);
      c.fillStyle = cosmic ? '#a77bff' : '#ffc832'; c.strokeStyle = cosmic ? '#5b2fd1' : '#c9901a'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(-12, -45); c.lineTo(-13.5, -58); c.lineTo(-6.5, -51); c.lineTo(0, -61); c.lineTo(6.5, -51); c.lineTo(13.5, -58); c.lineTo(12, -45); c.closePath();
      c.fill(); c.stroke();
      c.fillStyle = cosmic ? '#59f0ff' : '#ff4d6d'; ell(c, 0, -49.5, 2.6, 2.6); c.fill();
      c.fillStyle = cosmic ? '#ffe14d' : '#57b8ff'; ell(c, -7, -48.5, 1.8, 1.8); c.fill(); ell(c, 7, -48.5, 1.8, 1.8); c.fill();
      if (cosmic) {
        const a = t * 2.2, px = Math.cos(a) * 19, py = -56 + Math.sin(a) * 5;
        glow(c, px, py, 8, '#59f0ff', 0.8);
        c.fillStyle = '#59f0ff'; ell(c, px, py, 3, 3); c.fill();
      }
    } else if (id === 'tophat') {
      c.fillStyle = '#1c1c28'; ell(c, 0, -46.5, 17, 4.2); c.fill();
      c.fillStyle = '#26263c'; c.fillRect(-10.5, -71, 21, 25);
      c.fillStyle = '#ff5d6c'; c.fillRect(-10.5, -53, 21, 4.5);
      c.fillStyle = '#3a3a58'; ell(c, 0, -71, 10.5, 2.6); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(-8, -69, 3, 15);
    } else if (id === 'wizard') {
      c.fillStyle = '#3b3bb5'; ell(c, 0, -46, 20, 4.8); c.fill();
      c.fillStyle = '#4a4ad8'; c.beginPath(); c.moveTo(-12.5, -47); c.quadraticCurveTo(-2, -64, 6, -82); c.quadraticCurveTo(4, -62, 12.5, -47); c.closePath(); c.fill();
      c.fillStyle = '#ffe14d';
      starPath(c, -3, -56, 3.4, 1.5); c.fill(); starPath(c, 4, -66, 2.6, 1.2); c.fill(); starPath(c, 6, -50.5, 2.2, 1); c.fill();
    } else if (id === 'halo') {
      const by = -63 + Math.sin(t * 3) * 1.5;
      glow(c, 0, by, 22, '#ffe680', 0.7);
      c.strokeStyle = '#ffe680'; c.lineWidth = 3; ell(c, 0, by, 13, 3.8); c.stroke();
    }
  }

  // =================== PLATFORMS ===================
  const PH = 14;
  function drawPlatform(c, p, biome, t) {
    const x = p.x - p.w / 2, y = p.y;
    c.save();
    if (p.alpha != null) c.globalAlpha *= p.alpha;
    if (p.type === 'base') {
      const g = c.createLinearGradient(0, y, 0, y + 60);
      g.addColorStop(0, '#5a6b8c'); g.addColorStop(1, '#1d2440');
      c.fillStyle = g; c.fillRect(x, y, p.w, 80);
      c.fillStyle = '#ffd166';
      for (let i = 0; i < p.w; i += 28) { c.beginPath(); c.moveTo(x + i, y + 4); c.lineTo(x + i + 14, y + 4); c.lineTo(x + i + 8, y + 12); c.lineTo(x + i - 6, y + 12); c.closePath(); c.fill(); }
      c.fillStyle = '#9fb4d8'; c.fillRect(x, y, p.w, 3.5);
      for (let i = 20; i < p.w; i += 70) { glow(c, x + i, y + 30, 14, '#7fd4ff', 0.6); c.fillStyle = '#bfeaff'; ell(c, x + i, y + 30, 3, 3); c.fill(); }
      c.restore(); return;
    }
    if (p.type === 'fragile' && p.broken) {
      // two halves falling apart
      const k = p.breakT;
      c.fillStyle = '#a0663d';
      for (const s of [-1, 1]) {
        c.save(); c.translate(p.x + s * (p.w / 4 + k * 30), y + k * k * 300 + 7); c.rotate(s * k * 2);
        c.globalAlpha *= Math.max(0, 1 - k);
        rr(c, -p.w / 4, -7, p.w / 2 - 2, PH, 5); c.fill();
        c.restore();
      }
      c.restore(); return;
    }
    // drop shadow
    c.fillStyle = 'rgba(0,0,0,0.18)'; rr(c, x + 3, y + 5, p.w, PH, 7); c.fill();

    let base = biome.plat, top, bot;
    switch (p.type) {
      case 'moving': base = '#6f8cff'; break;
      case 'vanish': base = '#b48cff'; break;
      case 'trampoline': base = '#2ec4b6'; break;
      case 'ice': base = '#9ff0ff'; break;
      case 'fragile': base = '#a0663d'; break;
      case 'golden': base = '#ffc832'; break;
      case 'secret': base = '#ffffff'; break;
    }
    if (p.type === 'secret') {
      c.globalAlpha *= p.reveal;
      glow(c, p.x, y + 7, p.w * 0.8, '#ff9ff3', 0.5 * p.reveal);
    }
    if (p.type === 'golden') glow(c, p.x, y + 7, p.w, '#ffc832', 0.55 + Math.sin(t * 4) * 0.15);
    if (p.type === 'vanish' && p.crack > 0) c.globalAlpha *= Math.max(0, 1 - Math.max(0, p.crack - 0.5) * 2);
    top = AJ.shade(base, 0.45); bot = AJ.shade(base, -0.35);
    const g = c.createLinearGradient(0, y, 0, y + PH);
    g.addColorStop(0, top); g.addColorStop(0.45, base); g.addColorStop(1, bot);
    c.fillStyle = g; rr(c, x, y, p.w, PH, 7); c.fill();
    if (p.type === 'secret') {
      c.strokeStyle = `hsla(${(t * 120) % 360},100%,70%,0.9)`; c.lineWidth = 2; rr(c, x, y, p.w, PH, 7); c.stroke();
    }
    // top highlight
    c.fillStyle = 'rgba(255,255,255,0.45)'; rr(c, x + 5, y + 2, p.w - 10, 3, 1.5); c.fill();

    switch (p.type) {
      case 'normal': {
        c.fillStyle = AJ.rgba('#000000', 0.15);
        for (let i = 1; i < 4; i++) { ell(c, x + p.w * i / 4, y + 9, 1.8, 1.8); c.fill(); }
        break;
      }
      case 'moving': {
        c.fillStyle = '#ffffff';
        for (const s of [-1, 1]) {
          const ax = p.x + s * (p.w / 2 - 8);
          c.beginPath(); c.moveTo(ax + s * 4, y + 7); c.lineTo(ax - s * 2, y + 3.5); c.lineTo(ax - s * 2, y + 10.5); c.closePath(); c.fill();
        }
        const fl = 5 + Math.sin(t * 40) * 2;
        glow(c, p.x, y + PH + 4, 12, '#7fd4ff', 0.7);
        c.fillStyle = '#bff3ff'; c.beginPath(); c.moveTo(p.x - 4, y + PH); c.lineTo(p.x + 4, y + PH); c.lineTo(p.x, y + PH + fl); c.closePath(); c.fill();
        break;
      }
      case 'vanish': {
        c.strokeStyle = 'rgba(255,255,255,0.6)'; c.setLineDash([4, 4]); c.lineWidth = 1.5;
        rr(c, x + 2, y + 2, p.w - 4, PH - 4, 5); c.stroke(); c.setLineDash([]);
        if (p.crack > 0) {
          c.strokeStyle = '#2a1050'; c.lineWidth = 1.6;
          c.beginPath();
          c.moveTo(p.x - 4, y); c.lineTo(p.x + 2, y + 6); c.lineTo(p.x - 3, y + PH);
          if (p.crack > 0.3) { c.moveTo(p.x - p.w * 0.3, y); c.lineTo(p.x - p.w * 0.25, y + 8); c.moveTo(p.x + p.w * 0.3, y + PH); c.lineTo(p.x + p.w * 0.22, y + 5); }
          c.stroke();
        }
        break;
      }
      case 'trampoline': {
        const sq = p.squish || 0;
        const pw = p.w * 0.55, ph = 7 - sq * 4, py = y - ph - 3 + sq * 3;
        c.strokeStyle = '#d9d9e8'; c.lineWidth = 2;
        c.beginPath();
        for (let i = 0; i <= 4; i++) { const zx = p.x - pw / 2 + 6 + (i % 2) * (pw - 12); c.lineTo(zx, y - (y - py - ph) * i / 4); }
        c.stroke();
        c.fillStyle = '#ff4d6d'; rr(c, p.x - pw / 2, py, pw, ph, 3.5); c.fill();
        c.fillStyle = '#ffffff'; c.fillRect(p.x - pw / 2 + pw * 0.2, py + 1, pw * 0.15, ph - 2); c.fillRect(p.x + pw * 0.1, py + 1, pw * 0.15, ph - 2);
        break;
      }
      case 'ice': {
        c.fillStyle = 'rgba(255,255,255,0.75)';
        c.beginPath(); c.moveTo(x + 10, y + 4); c.lineTo(x + 22, y + 4); c.lineTo(x + 16, y + 11); c.lineTo(x + 6, y + 11); c.closePath(); c.fill();
        c.fillStyle = '#c4f4ff';
        for (const k of [0.25, 0.55, 0.8]) {
          const ix = x + p.w * k;
          c.beginPath(); c.moveTo(ix - 3.5, y + PH - 1); c.lineTo(ix + 3.5, y + PH - 1); c.lineTo(ix, y + PH + 7 + k * 4); c.closePath(); c.fill();
        }
        break;
      }
      case 'fragile': {
        c.strokeStyle = '#4a2a14'; c.lineWidth = 1.5;
        c.beginPath(); c.moveTo(p.x - 2, y); c.lineTo(p.x + 3, y + 6); c.lineTo(p.x - 1, y + PH);
        c.moveTo(x + p.w * 0.25, y + 3); c.lineTo(x + p.w * 0.32, y + 9);
        c.moveTo(x + p.w * 0.75, y + 2); c.lineTo(x + p.w * 0.68, y + 10); c.stroke();
        c.fillStyle = 'rgba(0,0,0,0.2)'; ell(c, x + p.w * 0.15, y + 8, 2, 1.5); c.fill(); ell(c, x + p.w * 0.88, y + 6, 1.6, 1.2); c.fill();
        break;
      }
      case 'golden': {
        const sp = (t * 1.5) % 1;
        c.save(); rr(c, x, y, p.w, PH, 7); c.clip();
        c.fillStyle = 'rgba(255,255,255,0.6)';
        c.beginPath(); const sx = x - 20 + sp * (p.w + 40);
        c.moveTo(sx, y); c.lineTo(sx + 10, y); c.lineTo(sx, y + PH); c.lineTo(sx - 10, y + PH); c.closePath(); c.fill();
        c.restore();
        break;
      }
    }
    if (p.spikes) drawSpikes(c, p);
    c.restore();
  }
  function drawSpikes(c, p) {
    const [a, b] = spikeRange(p);
    const n = Math.max(2, Math.round((b - a) / 9)), w = (b - a) / n;
    c.fillStyle = '#c8d0e0'; c.strokeStyle = '#59627a'; c.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      const sx = a + i * w;
      c.beginPath(); c.moveTo(sx, p.y + 1); c.lineTo(sx + w / 2, p.y - 10); c.lineTo(sx + w, p.y + 1); c.closePath(); c.fill(); c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < n; i++) { const sx = a + i * w; c.fillRect(sx + w / 2 - 1, p.y - 7, 1.2, 5); }
  }
  function spikeRange(p) {
    const l = p.x - p.w / 2, r = p.x + p.w / 2;
    if (p.spikes === 'left') return [l + 2, p.x - 2];
    if (p.spikes === 'right') return [p.x + 2, r - 2];
    return [l + 2, r - 2];
  }

  // =================== COLLECTIBLES ===================
  function drawItem(c, it, t) {
    const bob = Math.sin(t * 3 + it.phase) * 3;
    const x = it.x, y = it.y + (it.static ? 0 : bob);
    switch (it.kind) {
      case 'coin': {
        const k = Math.max(0.18, Math.abs(Math.cos(t * 3.5 + it.phase)));
        glow(c, x, y, 16, '#ffd84a', 0.35);
        c.fillStyle = '#c98a10'; ell(c, x, y, 9 * k + 1.2, 9.5); c.fill();
        const g = c.createLinearGradient(x, y - 9, x, y + 9);
        g.addColorStop(0, '#fff3a0'); g.addColorStop(0.5, '#ffd23f'); g.addColorStop(1, '#f2a81a');
        c.fillStyle = g; ell(c, x, y, 9 * k, 9); c.fill();
        c.strokeStyle = '#e09a12'; c.lineWidth = 1.4; ell(c, x, y, 6 * k, 6); c.stroke();
        if (k > 0.5) { c.fillStyle = '#e09a12'; starPath(c, x, y, 3.4 * k, 1.5 * k); c.fill(); }
        c.fillStyle = 'rgba(255,255,255,0.8)'; ell(c, x - 3 * k, y - 4, 1.6 * k, 1.4); c.fill();
        break;
      }
      case 'crystal': {
        glow(c, x, y, 26, '#59f0ff', 0.55 + Math.sin(t * 4 + it.phase) * 0.15);
        const g = c.createLinearGradient(x - 9, y - 12, x + 9, y + 12);
        g.addColorStop(0, '#d9fdff'); g.addColorStop(0.5, '#59d8ff'); g.addColorStop(1, '#6a4bff');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(x, y - 13); c.lineTo(x + 9.5, y - 3); c.lineTo(x, y + 13); c.lineTo(x - 9.5, y - 3); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x - 9.5, y - 3); c.lineTo(x + 9.5, y - 3); c.moveTo(x - 4, y - 3); c.lineTo(x, y + 13); c.lineTo(x + 4, y - 3); c.moveTo(x - 4, y - 3); c.lineTo(x, y - 13); c.lineTo(x + 4, y - 3); c.stroke();
        const tw = (Math.sin(t * 5 + it.phase) + 1) / 2;
        c.fillStyle = `rgba(255,255,255,${tw})`; starPath(c, x + 6, y - 9, 4, 1, 4, 0); c.fill();
        break;
      }
      case 'star': {
        const s = 1 + Math.sin(t * 5 + it.phase) * 0.08;
        glow(c, x, y, 30, '#ffe14d', 0.6);
        starPath(c, x, y, 12 * s, 5.5 * s, 5, -Math.PI / 2 + Math.sin(t * 2 + it.phase) * 0.25);
        c.fillStyle = '#ffe14d'; c.fill(); c.strokeStyle = '#ff9f1c'; c.lineWidth = 1.8; c.stroke();
        c.fillStyle = INK; ell(c, x - 2.6, y - 0.5, 1.1, 1.6); c.fill(); ell(c, x + 2.6, y - 0.5, 1.1, 1.6); c.fill();
        break;
      }
      case 'artifact': {
        const a = AJ.ARTIFACTS.find(q => q.id === it.aid) || AJ.ARTIFACTS[0];
        c.save(); c.translate(x, y);
        c.rotate(t * 0.8);
        c.globalAlpha *= 0.5;
        c.fillStyle = a.color;
        for (let i = 0; i < 8; i++) { c.rotate(TAU / 8); c.beginPath(); c.moveTo(0, -14); c.lineTo(3, -30); c.lineTo(-3, -30); c.closePath(); c.fill(); }
        c.restore();
        glow(c, x, y, 34, a.color, 0.7);
        c.fillStyle = '#241640';
        c.beginPath(); for (let i = 0; i < 6; i++) { const an = i / 6 * TAU + Math.PI / 6; c.lineTo(x + Math.cos(an) * 14, y + Math.sin(an) * 14); } c.closePath(); c.fill();
        c.strokeStyle = a.color; c.lineWidth = 2.2; c.stroke();
        drawGlyph(c, a.id, x, y, a.color);
        break;
      }
      case 'power': {
        const P = AJ.POWERS[it.pid];
        glow(c, x, y, 34, P.color, 0.5 + Math.sin(t * 4) * 0.15);
        const g = c.createRadialGradient(x - 5, y - 6, 2, x, y, 18);
        g.addColorStop(0, 'rgba(255,255,255,0.65)'); g.addColorStop(0.6, AJ.rgba(P.color, 0.28)); g.addColorStop(1, AJ.rgba(P.color, 0.55));
        c.fillStyle = g; ell(c, x, y, 18, 18); c.fill();
        c.strokeStyle = AJ.rgba('#ffffff', 0.75); c.lineWidth = 1.5;
        c.beginPath(); c.arc(x, y, 18, t * 2, t * 2 + 1.8); c.stroke();
        drawPowerIcon(c, it.pid, x, y, 0.75);
        break;
      }
      case 'heart': {
        glow(c, x, y, 26, '#ff4d6d', 0.55);
        const s = 1 + Math.sin(t * 6) * 0.08;
        heartPath(c, x, y + 2, 11 * s); c.fillStyle = '#ff4d6d'; c.fill();
        c.strokeStyle = '#ffffff'; c.lineWidth = 1.5; c.stroke();
        break;
      }
      case 'portal': {
        for (let i = 0; i < 4; i++) {
          c.strokeStyle = i % 2 ? '#59f0ff' : '#c77dff'; c.lineWidth = 3;
          c.beginPath(); c.ellipse(x, y, 30 - i * 6, 38 - i * 7, 0, t * (2 + i) + i, t * (2 + i) + i + 4.2); c.stroke();
        }
        glow(c, x, y, 60, '#c77dff', 0.8);
        glow(c, x, y, 28, '#ffffff', 0.6);
        break;
      }
    }
  }
  function drawGlyph(c, id, x, y, col) {
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.8; c.lineCap = 'round';
    c.beginPath();
    switch (id) {
      case 'idol': c.arc(x, y - 2, 4, 0, TAU); c.moveTo(x, y + 2); c.lineTo(x, y + 7); c.moveTo(x - 4, y + 5); c.lineTo(x + 4, y + 5); break;
      case 'shard': c.moveTo(x, y - 7); c.lineTo(x + 4, y); c.lineTo(x, y + 7); c.lineTo(x - 4, y); c.closePath(); break;
      case 'egg': c.ellipse(x, y, 4, 6, 0, 0, TAU); c.moveTo(x - 4, y); c.lineTo(x - 1, y + 2); c.lineTo(x + 1, y - 1); c.lineTo(x + 4, y + 1); break;
      case 'gear': c.arc(x, y, 3.5, 0, TAU); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; c.moveTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4); c.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); } break;
      case 'eye': c.ellipse(x, y, 7, 4, 0, 0, TAU); c.moveTo(x + 2, y); c.arc(x, y, 2, 0, TAU); break;
      case 'seed': c.moveTo(x, y + 7); c.quadraticCurveTo(x - 7, y, x, y - 7); c.quadraticCurveTo(x + 7, y, x, y + 7); c.moveTo(x, y + 7); c.lineTo(x, y - 4); break;
    }
    c.stroke();
  }

  function drawPowerIcon(c, id, x, y, s = 1) {
    c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = 'round'; c.lineJoin = 'round';
    switch (id) {
      case 'spring': {
        c.strokeStyle = '#d0d6e6'; c.lineWidth = 3;
        c.beginPath(); for (let i = 0; i <= 6; i++) c.lineTo(i % 2 ? 7 : -7, 10 - i * 3.2); c.stroke();
        c.fillStyle = '#7cff6b'; rr(c, -11, -13, 22, 6, 3); c.fill();
        c.fillStyle = '#3a9e30'; rr(c, -11, 9, 22, 5, 2.5); c.fill();
        break;
      }
      case 'jetpack': {
        c.fillStyle = '#ffb35c'; c.beginPath(); c.moveTo(-1, 6); c.lineTo(-7, 18); c.lineTo(-11, 6); c.fill(); c.beginPath(); c.moveTo(11, 6); c.lineTo(7, 18); c.lineTo(1, 6); c.fill();
        c.fillStyle = '#ff6b3d'; rr(c, -12, -12, 10, 20, 5); c.fill(); rr(c, 2, -12, 10, 20, 5); c.fill();
        c.fillStyle = '#ffffff'; rr(c, -10, -9, 3, 12, 1.5); c.fill(); rr(c, 4, -9, 3, 12, 1.5); c.fill();
        c.fillStyle = '#7a7f99'; c.fillRect(-2, -6, 4, 8);
        break;
      }
      case 'shield': {
        const g = c.createRadialGradient(-4, -5, 1, 0, 0, 14);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#a6ecff'); g.addColorStop(1, '#2fa8e0');
        c.fillStyle = g;
        c.beginPath(); c.moveTo(0, -14); c.quadraticCurveTo(12, -12, 12, -6); c.quadraticCurveTo(12, 8, 0, 14); c.quadraticCurveTo(-12, 8, -12, -6); c.quadraticCurveTo(-12, -12, 0, -14); c.fill();
        c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-5, 0); c.lineTo(-1, 4); c.lineTo(6, -4); c.stroke();
        break;
      }
      case 'magnet': {
        c.strokeStyle = '#ff4d6d'; c.lineWidth = 7; c.lineCap = 'butt';
        c.beginPath(); c.arc(0, -1, 8, Math.PI, 0, false); c.lineTo(8, 8); c.moveTo(-8, -1); c.lineTo(-8, 8); c.stroke();
        c.strokeStyle = '#e6e9f2'; c.beginPath(); c.moveTo(-8, 7); c.lineTo(-8, 13); c.moveTo(8, 7); c.lineTo(8, 13); c.stroke();
        break;
      }
      case 'booster': {
        c.rotate(-0.6);
        c.fillStyle = '#ffb35c'; c.beginPath(); c.moveTo(-4, 9); c.lineTo(0, 19); c.lineTo(4, 9); c.fill();
        c.fillStyle = '#ff4d6d'; c.beginPath(); c.moveTo(-5, 3); c.lineTo(-10, 11); c.lineTo(-4, 9); c.fill(); c.beginPath(); c.moveTo(5, 3); c.lineTo(10, 11); c.lineTo(4, 9); c.fill();
        c.fillStyle = '#f4f6ff'; c.beginPath(); c.moveTo(0, -15); c.quadraticCurveTo(7, -6, 5, 9); c.lineTo(-5, 9); c.quadraticCurveTo(-7, -6, 0, -15); c.fill();
        c.fillStyle = '#57b8ff'; ell(c, 0, -3, 2.8, 2.8); c.fill();
        break;
      }
      case 'slowmo': {
        c.fillStyle = '#efe6ff'; ell(c, 0, 0, 13, 13); c.fill();
        c.strokeStyle = '#7b4dff'; c.lineWidth = 2.5; ell(c, 0, 0, 13, 13); c.stroke();
        c.lineWidth = 2.2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -8); c.moveTo(0, 0); c.lineTo(6, 3); c.stroke();
        c.fillStyle = '#7b4dff'; for (let i = 0; i < 12; i += 3) { const a = i / 12 * TAU; ell(c, Math.cos(a) * 10, Math.sin(a) * 10, 1.2, 1.2); c.fill(); }
        break;
      }
    }
    c.restore();
  }

  // icon images for the DOM (HUD, results)
  const iconURLs = {};
  function iconURL(id) {
    if (iconURLs[id]) return iconURLs[id];
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d'); c.scale(2, 2);
    glowOff = true;
    if (AJ.POWERS[id]) drawPowerIcon(c, id, 16, 16, 0.95);
    else drawItem(c, { kind: id, x: 16, y: 16, phase: 0, static: true, aid: 'idol' }, 0);
    glowOff = false;
    return (iconURLs[id] = cv.toDataURL());
  }

  // =================== HAZARDS ===================
  function drawHazard(c, h, t, GW) {
    switch (h.type) {
      case 'ufo': {
        const x = h.x, y = h.y;
        c.save(); c.translate(x, y); c.rotate(Math.sin(t * 3 + h.phase) * 0.08);
        c.fillStyle = 'rgba(160,255,200,0.12)';
        c.beginPath(); c.moveTo(-10, 4); c.lineTo(10, 4); c.lineTo(22, 46); c.lineTo(-22, 46); c.closePath(); c.fill();
        const dg = c.createRadialGradient(-4, -12, 1, 0, -6, 15);
        dg.addColorStop(0, '#e9ffff'); dg.addColorStop(1, 'rgba(89,240,255,0.55)');
        c.fillStyle = dg; c.beginPath(); c.ellipse(0, -4, 13, 13, 0, Math.PI, TAU); c.fill();
        c.fillStyle = '#7cff6b'; ell(c, 0, -7, 5, 5); c.fill();
        c.fillStyle = INK; ell(c, -1.8, -8, 1.2, 1.6); c.fill(); ell(c, 1.8, -8, 1.2, 1.6); c.fill();
        const bg = c.createLinearGradient(0, -6, 0, 8);
        bg.addColorStop(0, '#d9dff0'); bg.addColorStop(1, '#5d6685');
        c.fillStyle = bg; ell(c, 0, 0, 28, 8.5); c.fill();
        c.fillStyle = '#3d4560'; ell(c, 0, 4, 16, 4); c.fill();
        for (let i = 0; i < 5; i++) {
          const lx = -20 + i * 10, on = Math.floor(t * 6 + i) % 2 === 0;
          c.fillStyle = on ? ['#ff4d6d', '#ffe14d', '#59f0ff'][i % 3] : '#555c78';
          ell(c, lx, 1, 2.2, 2.2); c.fill();
          if (on) glow(c, lx, 1, 7, '#ffe14d', 0.5);
        }
        c.restore();
        break;
      }
      case 'blob': {
        const x = h.x, y = h.y, step = Math.sin(t * 10 + h.phase);
        c.save(); c.translate(x, y); c.scale(h.dir, 1);
        c.fillStyle = '#4a1d6b';
        ell(c, -7, -2, 5, 3 + Math.max(0, step) * 1.5); c.fill(); ell(c, 7, -2, 5, 3 + Math.max(0, -step) * 1.5); c.fill();
        c.fillStyle = '#c23bff';
        for (let i = 0; i < 7; i++) {
          const a = Math.PI + i / 6 * Math.PI;
          c.beginPath(); c.moveTo(Math.cos(a - 0.25) * 14, -14 + Math.sin(a - 0.25) * 12); c.lineTo(Math.cos(a) * 22, -14 + Math.sin(a) * 20); c.lineTo(Math.cos(a + 0.25) * 14, -14 + Math.sin(a + 0.25) * 12); c.fill();
        }
        const g = c.createRadialGradient(-4, -20, 2, 0, -14, 18);
        g.addColorStop(0, '#e59bff'); g.addColorStop(1, '#7a1fb0');
        c.fillStyle = g; ell(c, 0, -14, 16, 13 + step * 0.6); c.fill();
        c.fillStyle = '#ffe14d'; ell(c, -5, -16, 4.2, 4.6); c.fill(); ell(c, 5, -16, 4.2, 4.6); c.fill();
        c.fillStyle = '#d0002a'; ell(c, -4, -15.5, 2, 2.6); c.fill(); ell(c, 6, -15.5, 2, 2.6); c.fill();
        c.strokeStyle = INK; c.lineWidth = 2.2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(-10, -23); c.lineTo(-2, -20); c.moveTo(10, -23); c.lineTo(2, -20); c.stroke();
        c.fillStyle = '#ffffff';
        c.beginPath(); c.moveTo(-6, -8); c.lineTo(6, -8); c.lineTo(4, -5); c.lineTo(2, -8); c.lineTo(0, -5); c.lineTo(-2, -8); c.lineTo(-4, -5); c.closePath(); c.fill();
        c.restore();
        break;
      }
      case 'asteroid': {
        c.save(); c.translate(h.x, h.y);
        glow(c, 0, -10, 40, '#ff7a2f', 0.6);
        c.rotate(h.rot);
        c.fillStyle = '#7a5a48';
        c.beginPath(); h.verts.forEach(([a, r]) => c.lineTo(Math.cos(a) * r, Math.sin(a) * r)); c.closePath(); c.fill();
        c.fillStyle = '#5a3e30';
        ell(c, -5, -4, 4.5, 4); c.fill(); ell(c, 6, 5, 3.2, 3); c.fill(); ell(c, 4, -8, 2.2, 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.16)'; ell(c, -6, -9, 6, 3, -0.5); c.fill();
        c.restore();
        break;
      }
      case 'laser': {
        const y = h.y;
        for (const ex of [0, GW]) {
          const s = ex === 0 ? 1 : -1;
          c.fillStyle = '#3d4560'; rr(c, ex - (s > 0 ? 6 : 16), y - 12, 22, 24, 5); c.fill();
          c.fillStyle = h.state === 'off' ? '#555c78' : '#ff4d6d'; ell(c, ex + s * 10, y, 5, 5); c.fill();
          if (h.state !== 'off') glow(c, ex + s * 10, y, 16, '#ff4d6d', 0.8);
        }
        if (h.state === 'warn') {
          const blink = Math.floor(t * 12) % 2;
          c.strokeStyle = blink ? 'rgba(255,77,109,0.9)' : 'rgba(255,77,109,0.35)'; c.lineWidth = 1.5;
          c.setLineDash([8, 6]); c.beginPath(); c.moveTo(16, y); c.lineTo(GW - 16, y); c.stroke(); c.setLineDash([]);
        } else if (h.state === 'on') {
          const w = 7 + Math.sin(t * 50) * 1.5;
          const g = c.createLinearGradient(0, y - w * 1.6, 0, y + w * 1.6);
          g.addColorStop(0, 'rgba(255,40,80,0)'); g.addColorStop(0.35, 'rgba(255,40,80,0.8)'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.65, 'rgba(255,40,80,0.8)'); g.addColorStop(1, 'rgba(255,40,80,0)');
          c.fillStyle = g; c.fillRect(14, y - w * 1.6, GW - 28, w * 3.2);
        }
        break;
      }
      case 'electric': {
        for (const nx of [h.x1, h.x2]) {
          c.fillStyle = '#3d4560'; rr(c, nx - 5, h.y - 4, 10, 20, 3); c.fill();
          c.fillStyle = '#b8c2dd'; for (let i = 0; i < 3; i++) { ell(c, nx, h.y + 2 + i * 5, 6, 1.8); c.fill(); }
          const charged = h.state !== 'off';
          if (charged) glow(c, nx, h.y - 6, 16, '#59f0ff', h.state === 'on' ? 1 : 0.5);
          c.fillStyle = charged ? '#bffcff' : '#6b7494'; ell(c, nx, h.y - 6, 5, 5); c.fill();
        }
        if (h.state === 'on') {
          for (let k = 0; k < 2; k++) {
            c.strokeStyle = k ? '#ffffff' : '#59f0ff'; c.lineWidth = k ? 1.5 : 4; c.globalAlpha = k ? 1 : 0.6;
            c.beginPath(); c.moveTo(h.x1, h.y - 6);
            const n = 8;
            for (let i = 1; i < n; i++) c.lineTo(h.x1 + (h.x2 - h.x1) * i / n, h.y - 6 + (Math.random() - 0.5) * 16);
            c.lineTo(h.x2, h.y - 6); c.stroke();
          }
          c.globalAlpha = 1;
          glow(c, (h.x1 + h.x2) / 2, h.y - 6, (h.x2 - h.x1) * 0.6, '#59f0ff', 0.35);
        } else if (h.state === 'warn' && Math.random() < 0.5) {
          c.strokeStyle = '#bffcff'; c.lineWidth = 1;
          for (const nx of [h.x1, h.x2]) { c.beginPath(); c.moveTo(nx, h.y - 6); c.lineTo(nx + (Math.random() - 0.5) * 18, h.y - 6 + (Math.random() - 0.5) * 18); c.stroke(); }
        }
        break;
      }
    }
  }

  // =================== BACKGROUND ===================
  const STARS = [];
  (function () {
    let s = 12345; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 110; i++) STARS.push({ x: r(), y: r() * 1400, r: 0.4 + r() * 1.5, tw: r() * 6 });
  })();
  function hash(n) { n = (n << 13) ^ n; return 1 - ((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 1073741824; }
  function h01(n) { return (hash(n) + 1) / 2; }

  function biomeAt(hm) {
    const L = AJ.CFG.BIOME_LEN, n = AJ.BIOMES.length;
    const i = Math.floor(Math.max(0, hm) / L), f = (Math.max(0, hm) % L) / L;
    const a = AJ.BIOMES[i % n], b = AJ.BIOMES[(i + 1) % n];
    let k = f > 0.88 ? (f - 0.88) / 0.12 : 0;
    k = k * k * (3 - 2 * k);
    return { a, b, k, index: i };
  }

  function drawBackground(c, cam, GW, GH, hm, t) {
    const { a, b, k } = biomeAt(hm);
    const top = AJ.mix(a.sky[0], b.sky[0], k), bot = AJ.mix(a.sky[1], b.sky[1], k);
    const g = c.createLinearGradient(0, 0, 0, GH);
    g.addColorStop(0, top); g.addColorStop(1, bot);
    c.fillStyle = g; c.fillRect(0, 0, GW, GH);

    // nebula blobs
    const acc = AJ.mix(a.accent, b.accent, k);
    const ny = ((-cam * 0.06) % 900 + 900) % 900;
    glow(c, GW * 0.2, ny - 300, 260, acc, 0.14);
    glow(c, GW * 0.85, ny + 150, 300, acc, 0.12);
  
    // stars (two parallax depths)
    const starCol = AJ.mix(a.star, b.star, k);
    c.fillStyle = starCol;
    for (let layer = 0; layer < 2; layer++) {
      const sp = layer ? 0.08 : 0.03;
      const off = ((-cam * sp) % 1400 + 1400) % 1400;
      for (let i = layer; i < STARS.length; i += 2) {
        const s = STARS[i];
        let y = (s.y + off) % 1400 - 200;
        if (y < -5 || y > GH + 5) continue;
        const tw = 0.55 + Math.sin(t * 2 + s.tw) * 0.45;
        c.globalAlpha = tw * (layer ? 1 : 0.7);
        c.fillRect(s.x * GW, y, s.r * (layer + 1), s.r * (layer + 1));
      }
    }
    c.globalAlpha = 1;

    // biome decorations
    if (k < 1) drawDeco(c, a.id, cam, GW, GH, t, 1 - k);
    if (k > 0) drawDeco(c, b.id, cam, GW, GH, t, k);
  }

  function drawDeco(c, id, cam, GW, GH, t, alpha) {
    c.save(); c.globalAlpha = alpha;
    for (let layer = 0; layer < 2; layer++) {
      const sp = layer ? 0.42 : 0.2, SEG = layer ? 260 : 340;
      const off = -cam * sp;
      const first = Math.floor((-off - 100) / SEG), last = Math.floor((-off + GH + 300) / SEG);
      for (let s = first; s <= last; s++) {
        const sy = s * SEG + off;
        const seed = s * 7 + layer * 1013 + id.length * 31;
        const side = h01(seed) > 0.5 ? 1 : 0;
        const x = side ? GW - h01(seed + 1) * 70 : h01(seed + 1) * 70;
        const sc = (layer ? 1 : 0.65) * (0.8 + h01(seed + 2) * 0.5);
        const dim = layer ? 0.24 : 0.13;
        decoShape(c, id, x, sy, sc, t, seed, dim, side);
      }
    }
    c.restore();
  }

  function decoShape(c, id, x, y, s, t, seed, dim, side) {
    c.save(); c.translate(x, y); c.scale(s, s);
    const pa = c.globalAlpha; c.globalAlpha = pa * dim;
    switch (id) {
      case 'station': {
        c.fillStyle = '#5a78b0';
        c.fillRect(-4, -120, 8, 260);
        c.strokeStyle = '#5a78b0'; c.lineWidth = 2;
        c.beginPath(); for (let i = -120; i < 140; i += 20) { c.moveTo(-4, i); c.lineTo(side ? -40 : 40, i + 10); } c.stroke();
        c.fillStyle = '#6f8cc4'; rr(c, -34, -30, 68, 40, 12); c.fill();
        c.fillStyle = '#ffe9a6';
        for (let i = 0; i < 4; i++) { if (h01(seed + i + 9) > 0.35) { c.fillRect(-26 + i * 15, -20, 8, 8); } }
        c.fillStyle = '#5f86c4'; c.fillRect(side ? -90 : 34, -12, 56, 4); rr(c, side ? -120 : 90, -30, 30, 40, 3); c.fill();
        break;
      }
      case 'plants': {
        c.strokeStyle = '#3fcf8e'; c.lineWidth = 6; c.lineCap = 'round';
        const sw = Math.sin(t * 0.8 + seed) * 8;
        c.beginPath(); c.moveTo(0, 150); c.bezierCurveTo(side ? -40 : 40, 60, sw, -20, (side ? -30 : 30) + sw, -90); c.stroke();
        c.fillStyle = '#a6ff6e'; ell(c, (side ? -30 : 30) + sw, -98, 16, 20); c.fill();
        c.fillStyle = '#ff7ad9'; ell(c, (side ? -30 : 30) + sw, -104, 6, 6); c.fill();
        c.fillStyle = '#3fcf8e'; ell(c, side ? -20 : 20, 50, 22, 8, side ? 0.5 : -0.5); c.fill();
        c.globalAlpha = pa * dim * 1.4; glow(c, (side ? -30 : 30) + sw, -98, 34, '#a6ff6e', 0.6);
        break;
      }
      case 'neon': {
        c.strokeStyle = '#ff5fd2'; c.lineWidth = 2.5;
        c.beginPath(); c.ellipse(0, 0, 46, 46, 0, 0, TAU); c.stroke();
        c.strokeStyle = '#43f7ff';
        c.beginPath(); c.ellipse(0, 0, 70, 18, t * 0.3 + seed, 0, TAU); c.stroke();
        c.globalAlpha = pa * dim * 1.2; glow(c, 0, 0, 80, '#ff5fd2', 0.35);
        c.strokeStyle = 'rgba(67,247,255,0.5)'; c.lineWidth = 1.5;
        c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(i * 30, 90); c.lineTo(i * 50, 160); } c.stroke();
        break;
      }
      case 'ice': {
        c.fillStyle = '#c4f4ff';
        for (let i = 0; i < 3; i++) {
          const hx = (i - 1) * 22, hh = 80 + h01(seed + i) * 90;
          c.beginPath(); c.moveTo(hx - 14, 120); c.lineTo(hx, 120 - hh); c.lineTo(hx + 14, 120); c.closePath(); c.fill();
        }
        c.fillStyle = 'rgba(255,255,255,0.7)';
        c.beginPath(); c.moveTo(-2, 0); c.lineTo(0, -60); c.lineTo(3, 0); c.fill();
        c.globalAlpha = pa * dim * 1.3; glow(c, 0, 40, 70, '#c4f4ff', 0.35);
        break;
      }
      case 'fire': {
        c.fillStyle = '#3a1208';
        c.beginPath(); c.moveTo(-50, 160); c.lineTo(-20, -40); c.lineTo(5, -60); c.lineTo(30, -20); c.lineTo(55, 160); c.closePath(); c.fill();
        c.strokeStyle = '#ff7a2f'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(0, -55); c.lineTo(-6, 0); c.lineTo(4, 40); c.lineTo(-3, 100); c.stroke();
        c.globalAlpha = pa * dim * 1.5; glow(c, 2, -60, 50, '#ff7a2f', 0.7);
        for (let i = 0; i < 4; i++) {
          const ey = -70 - ((t * 40 + i * 50 + seed * 13) % 200);
          glow(c, Math.sin(t + i * 2 + seed) * 20, ey, 6, '#ffd166', 0.9);
        }
        break;
      }
      case 'deep': {
        const pr = 18 + h01(seed + 5) * 30;
        const hue = Math.floor(h01(seed + 6) * 360);
        const g = c.createRadialGradient(-pr * 0.4, -pr * 0.4, 1, 0, 0, pr);
        g.addColorStop(0, `hsl(${hue},70%,70%)`); g.addColorStop(1, `hsl(${hue},60%,22%)`);
        c.globalAlpha = pa * dim * 1.5;
        c.fillStyle = g; ell(c, 0, 0, pr, pr); c.fill();
        if (h01(seed + 7) > 0.5) { c.strokeStyle = `hsla(${hue},80%,80%,0.6)`; c.lineWidth = 2.5; c.beginPath(); c.ellipse(0, 0, pr * 1.7, pr * 0.4, -0.3, 0, TAU); c.stroke(); }
        break;
      }
    }
    c.restore();
  }

  return { drawAlien, drawPlatform, drawItem, drawHazard, drawPowerIcon, drawBackground, biomeAt, glow, iconURL, starPath, heartPath, rr, ell, spikeRange, PH };
})();
