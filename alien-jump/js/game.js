// Alien Jump — core simulation: physics, procedural generation, power-ups, hazards, events, effects.
'use strict';

(function () {
  const C = AJ.CFG, R = AJ.Render;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const chance = (p) => Math.random() < p;
  const diff = (hm) => 1 - Math.exp(-Math.max(0, hm) / 1400);
  const wrapDx = (a, b, W) => { let d = b - a; if (d > W / 2) d -= W; if (d < -W / 2) d += W; return d; };
  function pickWeighted(list) {
    let s = 0; for (const [, w] of list) s += w;
    let r = Math.random() * s;
    for (const [v, w] of list) { if ((r -= w) <= 0) return v; }
    return list[0][0];
  }

  class Game {
    constructor(GH, look, cb) {
      this.GW = C.GW; this.GH = GH;
      this.look = look; this.cb = cb || {};
      this.t = 0;
      this.state = 'play';
      this.cam = -(GH - 110);
      this.shake = 0; this.flash = 0; this.flashColor = '#ffffff';
      this.platforms = []; this.items = []; this.hazards = []; this.parts = []; this.texts = []; this.warnings = [];
      this.pw = { spring: 0, booster: 0, jetpack: 0, shield: 0, magnet: 0, slowmo: 0 };
      this.combo = { n: 0, timer: 0, mult: 1 };
      this.run = { height: 0, score: 0, heightScore: 0, itemScore: 0, coins: 0, crystals: 0, stars: 0, powerups: 0, jumps: 0, stomps: 0, mult: 1, artifacts: [], bonusCoins: 0, secrets: 0 };
      this.gmul = 1; this.event = null; this.eventT = rand(35, 45);
      this.asteroidT = rand(4, 8);
      this.trailT = 0; this.overT = 0;
      this.lastHazardY = 0; this.pathCount = 0; this.artifactSpawned = false;
      this.nextGolden = false;
      this.biomeIndex = 0;
      this.warp = 0; this.warpCoinT = 0; this.lastPowerY = 0;
      this.lastLandY = 0; this.stallT = 0; this.bestY = 0;

      const p = this.player = {
        x: this.GW / 2, y: 0, vx: 0, vy: -C.JUMP_V * 0.8, sx: 1, sy: 1, face: 1,
        blink: 0, blinkT: 2, moodT: 0, iceT: 0, inv: 0, hurtT: 0, lives: C.LIVES, armsUp: 0, rot: 0, dead: false,
      };
      p.prevY = p.y;
      // launch pad
      this.platforms.push({ x: this.GW / 2, y: 0, w: this.GW, type: 'base', path: true });
      this.genY = 0; this.lastX = this.GW / 2; this.lastType = 'normal';
      this.generate();
    }

    // ---------------- generation ----------------
    generate() {
      while (this.genY > this.cam - 700) this.genStep();
    }

    genStep() {
      const W = this.GW, hm = -this.genY / C.M, d = diff(hm);
      const n = this.pathCount++;
      let type = 'normal';
      if (n > 8) {
        type = pickWeighted([
          ['normal', Math.max(0.25, 1 - 0.3 - 0.6 * d)],
          ['moving', hm > 60 ? 0.07 + 0.26 * d : 0],
          ['vanish', hm > 120 ? 0.04 + 0.22 * d : 0],
          ['ice', hm > 220 ? 0.04 + 0.1 * d : 0],
          ['trampoline', hm > 40 ? 0.06 - 0.02 * d : 0],
        ]);
      }
      if (this.lastType === 'vanish' && type === 'moving') type = 'normal';
      if (this.lastType === 'trampoline' && type === 'trampoline') type = 'normal';
      if (this.nextGolden) { type = 'golden'; this.nextGolden = false; }

      let gmin = 52 + 55 * d, gmax = 82 + 88 * d;
      if (n < 8) { gmin = 42; gmax = 62; }
      if (type === 'moving') gmax *= 0.85;
      if (this.lastType === 'vanish' || this.lastType === 'ice') gmax *= 0.9;
      const gap = rand(gmin, Math.max(gmin + 1, gmax));
      const prevY = this.genY, prevX = this.lastX;
      const y = prevY - gap;
      let w = type === 'golden' ? 96 : Math.round(rand(0.92, 1.08) * (78 - 18 * d));

      // horizontal reachability: how far can we travel during the flight to this height
      const air = C.JUMP_V / C.GRAVITY + Math.sqrt(2 * Math.max(0, C.APEX - gap) / C.GRAVITY);
      const maxDx = Math.min(W * 0.5, 0.6 * C.MAX_VX * air);
      let x = prevX + rand(-maxDx, maxDx);
      x = ((x % W) + W) % W;
      x = clamp(x, w / 2 + 6, W - w / 2 - 6);

      const plat = { x, y, w, type, path: true, crack: 0, squish: 0 };
      if (type === 'moving') {
        const range = 50 + 90 * d;
        plat.minX = clamp(x - range, w / 2 + 4, W - w / 2 - 4);
        plat.maxX = clamp(x + range, w / 2 + 4, W - w / 2 - 4);
        plat.vx = (chance(0.5) ? 1 : -1) * (45 + 85 * d);
      }
      if (type === 'normal' && hm > 250 && w >= 64 && chance(0.035 + 0.07 * d)) {
        plat.w = Math.max(w, 72); plat.spikes = chance(0.5) ? 'left' : 'right';
      }
      this.platforms.push(plat);

      // ---- collectibles on/around the path ----
      const pwChance = hm > 25 && this.genY < this.lastPowerY - 900 ? 0.06 - 0.025 * d : 0;
      if (type === 'golden') {
        for (let i = 0; i <= 6; i++) {
          const a = Math.PI + i / 6 * Math.PI;
          this.addItem('coin', clamp(x + Math.cos(a) * 70, 14, W - 14), y - 50 + Math.sin(a) * 70);
        }
        this.addItem('crystal', x, y - 90);
        this.addItem('star', x, y - 30);
      } else if (chance(pwChance) && type !== 'vanish') {
        const pid = pickWeighted([
          ['spring', 0.2], ['shield', 0.2], ['magnet', 0.18], ['booster', 0.15],
          ['jetpack', hm > 80 ? 0.14 : 0], ['slowmo', hm > 300 ? 0.13 : 0],
        ]);
        this.lastPowerY = y;
        this.addItem('power', x + (plat.spikes === 'left' ? 16 : plat.spikes === 'right' ? -16 : 0), y - 26, { pid, ride: type === 'moving' ? plat : null });
      } else if (chance(0.22)) {
        this.addItem('coin', x + (plat.spikes === 'left' ? 16 : plat.spikes === 'right' ? -16 : 0), y - 24, { ride: type === 'moving' ? plat : null });
      }

      // coin trail along the jump between platforms
      const dx = wrapDx(prevX, x, W);
      if (chance(0.15) && Math.abs(dx) < W * 0.45 && n > 2) {
        const k = Math.floor(rand(3, 5));
        for (let i = 1; i <= k; i++) {
          const f = i / (k + 1);
          const cx = ((prevX + dx * f) % W + W) % W;
          this.addItem('coin', clamp(cx, 12, W - 12), prevY - 40 - gap * f - Math.sin(f * Math.PI) * 30);
        }
      }
      // coin cluster off the path (risk/reward)
      if (chance(0.03 + 0.02 * d) && gap > 70) {
        const cx = clamp(W - prevX + rand(-40, 40), 40, W - 40), cy = y + gap / 2;
        const shape = Math.floor(rand(0, 3));
        for (let i = 0; i < 5; i++) {
          if (shape === 0) { const a = i / 5 * Math.PI * 2; this.addItem('coin', cx + Math.cos(a) * 26, cy + Math.sin(a) * 26); }
          else if (shape === 1) this.addItem('coin', cx - 36 + i * 12, cy - Math.sin(i / 6 * Math.PI) * 16);
          else this.addItem('coin', cx + (i % 2 ? 9 : -9), cy - 36 + i * 12);
        }
      }
      if (chance(0.03 + 0.015 * d)) this.addItem('star', rand(30, W - 30), y + gap * rand(0.3, 0.7));
      if (hm > 60 && chance(0.02 + 0.025 * d)) this.addItem('crystal', rand(30, W - 30), y + gap * 0.5);
      if (hm > 150 && this.player.lives < C.LIVES && chance(0.012)) this.addItem('heart', rand(40, W - 40), y + gap * 0.5);
      if (hm > 300 && !this.artifactSpawned && chance(0.006)) {
        const missing = AJ.ARTIFACTS.filter(a => !AJ.Save.data.artifacts.includes(a.id));
        const pool = missing.length ? missing : AJ.ARTIFACTS;
        this.addItem('artifact', rand(50, W - 50), y + gap * 0.5, { aid: pool[Math.floor(Math.random() * pool.length)].id });
        this.artifactSpawned = true;
      }

      // ---- extra platforms (helpers and decoys) ----
      const extraChance = n < 20 ? 0.45 : 0.08 + 0.32 * (1 - d);
      if (gap > 46 && chance(extraChance)) {
        const ey = rand(y + 22, prevY - 22);
        let ex = -1;
        for (let tries = 0; tries < 6; tries++) {
          const cx = rand(40, W - 40);
          if (Math.abs(wrapDx(cx, x, W)) > 95 && Math.abs(wrapDx(cx, prevX, W)) > 95) { ex = cx; break; }
        }
        if (ex > 0) {
          const fragile = hm > 70 && chance(0.18 + 0.4 * d);
          const ep = { x: ex, y: ey, w: Math.round(rand(58, 74)), type: fragile ? 'fragile' : 'normal', crack: 0 };
          if (!fragile && hm > 400 && !this.event && chance(0.08 + 0.12 * d) && ey < this.lastHazardY - 420) {
            ep.w = 86; ep.x = clamp(ep.x, 46, W - 46);
            this.hazards.push({ type: 'blob', plat: ep, x: ep.x, y: ey, dir: chance(0.5) ? 1 : -1, speed: 28 + 30 * d, phase: Math.random() * 6 });
            this.lastHazardY = ey;
          } else if (!fragile && hm > 300 && chance(0.15)) {
            ep.spikes = 'full';
          }
          this.platforms.push(ep);
        }
      }

      // ---- secret platform ----
      if (hm > 100 && chance(0.012) && gap > 60) {
        const sx = chance(0.5) ? 38 : W - 38, sy = y + gap / 2;
        if (Math.abs(wrapDx(sx, x, W)) > 80) {
          this.platforms.push({ x: sx, y: sy, w: 60, type: 'secret', reveal: 0.08, found: false });
          this.addItem('crystal', sx, sy - 70);
          for (let i = 0; i < 3; i++) this.addItem('coin', sx + (i - 1) * 16, sy - 22);
        }
      }

      // ---- hazards in the gap ----
      const hzChance = hm > 200 && !this.event ? 0.03 + 0.17 * d : 0;
      if (chance(hzChance) && y < this.lastHazardY - 420 - 250 * (1 - d)) {
        const kinds = [['ufo', 1]];
        if (hm > 600) kinds.push(['electric', 0.8]);
        if (hm > 1000 && (this.lastType === 'normal' || this.lastType === 'moving')) kinds.push(['laser', 0.7]);
        const kind = pickWeighted(kinds);
        const hy = y + gap * 0.5;
        if (kind === 'ufo') {
          this.hazards.push({ type: 'ufo', x: rand(40, W - 40), y: hy, baseY: hy, vx: (chance(0.5) ? 1 : -1) * (35 + 55 * d), phase: Math.random() * 6 });
          this.lastHazardY = hy;
        } else if (kind === 'electric') {
          const len = rand(100, 140);
          for (let tries = 0; tries < 8; tries++) {
            const x1 = rand(16, W - 16 - len), x2 = x1 + len;
            const clear = (px) => px < x1 - 45 || px > x2 + 45;
            if (clear(x) && clear(prevX)) {
              this.hazards.push({ type: 'electric', x1, x2, y: hy, t: rand(0, 2.6), state: 'off' });
              this.lastHazardY = hy; break;
            }
          }
        } else if (kind === 'laser') {
          // the beam leaves an opening above the previous platform, so there is always a way through
          let fromLeft = null;
          if (prevX > W * 0.58) fromLeft = true; else if (prevX < W * 0.42) fromLeft = false;
          if (fromLeft !== null) {
            const len = W * 0.58;
            this.hazards.push({ type: 'laser', y: hy, fromLeft, x1: fromLeft ? 0 : W - len, x2: fromLeft ? len : W, t: rand(0, 2), state: 'off' });
            this.lastHazardY = hy;
          }
        }
      }

      this.genY = y; this.lastX = x; this.lastType = type;
    }

    addItem(kind, x, y, extra) {
      const it = Object.assign({ kind, x, y, phase: Math.random() * 6 }, extra || {});
      if (it.ride) it.rideDx = x - it.ride.x;
      this.items.push(it);
      return it;
    }

    // ---------------- per-frame update ----------------
    update(dt, dir) {
      this.t += dt;
      const p = this.player, W = this.GW;
      const ts = this.pw.slowmo > 0 ? 0.4 : 1; // world time-scale for hazards & moving platforms

      // timers
      this.shake = Math.max(0, this.shake - dt * 30);
      this.flash = Math.max(0, this.flash - dt * 3);
      for (const k of ['jetpack', 'shield', 'magnet', 'slowmo']) {
        if (this.pw[k] > 0) {
          this.pw[k] -= dt;
          if (this.pw[k] <= 0) { this.pw[k] = 0; if (k === 'jetpack') { AJ.Audio.jet(false); } }
        }
      }
      if (this.combo.timer > 0) { this.combo.timer -= dt; if (this.combo.timer <= 0) { this.combo.n = 0; this.combo.mult = 1; } }

      this.updatePlayer(dt, dir, ts);
      if (this.state === 'over') return;

      // camera follows upward only (and down when falling to death)
      if (this.state === 'falling') {
        this.cam += ((p.y - this.GH * 0.4) - this.cam) * Math.min(1, dt * 4);
      } else {
        const target = p.y - this.GH * 0.42;
        if (target < this.cam) this.cam = target;
      }

      // height & score
      const hm = Math.max(0, Math.floor(-p.y / C.M));
      if (hm > this.run.height && this.state === 'play') {
        this.run.height = hm;
        this.run.heightScore = hm * 10;
        const bi = Math.floor(hm / C.BIOME_LEN);
        if (bi !== this.biomeIndex) {
          this.biomeIndex = bi;
          const b = AJ.BIOMES[bi % AJ.BIOMES.length];
          this.banner(b.name, b.accent);
          AJ.Audio.setProgression(bi);
          AJ.Audio.setTempo(Math.min(1.25, 1 + bi * 0.04));
        }
      }
      this.run.score = Math.floor(this.run.heightScore + this.run.itemScore);

      this.generate();
      if (this.state === 'play') this.checkStall(dt);
      this.updateWorld(dt, ts);
      if (this.state === 'play') this.updateEvents(dt, ts);
      this.updateFx(dt);
    }

    updatePlayer(dt, dir, ts) {
      const p = this.player, W = this.GW, pw = this.pw;
      // ---- horizontal control ----
      if (this.state === 'play' || this.state === 'falling') {
        const target = dir * C.MAX_VX;
        if (p.iceT > 0) {
          // on ice the alien slides: control is weak for a moment, not gone
          p.iceT -= dt;
          p.vx += (target - p.vx) * Math.min(1, C.CONTROL * 0.18 * dt);
        } else {
          p.vx += (target - p.vx) * Math.min(1, C.CONTROL * dt);
        }
        if (dir) p.face = dir;
      }
      // ---- vertical ----
      const flying = pw.jetpack > 0 || this.warp > 0;
      if (pw.jetpack > 0 && !p.dead) {
        p.vy += (-1150 - p.vy) * Math.min(1, dt * 5);
        if (Math.random() < 0.6) this.emitJet();
      } else if (this.warp > 0) {
        this.warp -= dt;
        p.vy = -1750;
        if (Math.random() < 0.7) this.part({ x: p.x + rand(-40, 40), y: p.y + rand(-80, 60), vx: 0, vy: 400, life: 0.4, size: rand(2, 5), color: chance(0.5) ? '#c77dff' : '#59f0ff', add: true });
        // spawn a column of coins ahead to collect while warping
        this.warpCoinT = (this.warpCoinT || 0) - dt;
        if (this.warpCoinT <= 0) { this.warpCoinT = 0.13; this.addItem('coin', clamp(p.x + rand(-20, 20), 14, W - 14), p.y - 260); }
        if (this.warp <= 0) { this.warp = 0; p.vy = -C.JUMP_V; }
      } else {
        p.vy += C.GRAVITY * this.gmul * dt;
        if (p.vy > 1400) p.vy = 1400;
      }

      const steps = Math.max(1, Math.ceil(Math.abs(p.vy * dt) / 8));
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        const prevY = p.y;
        p.x += p.vx * sdt;
        p.y += p.vy * sdt;
        if (p.x < 0) p.x += W; else if (p.x >= W) p.x -= W;
        if (p.vy > 0 && !p.dead && !flying && this.state === 'play') {
          if (this.checkLanding(prevY)) break;
        }
      }

      // ---- animation state ----
      p.sx += (1 - p.sx) * Math.min(1, dt * 12);
      p.sy += (1 - p.sy) * Math.min(1, dt * 12);
      if (p.vy < -300 && !p.dead) p.sy = Math.max(p.sy, 1 + Math.min(0.12, -p.vy / 9000));
      p.armsUp += ((p.vy < -350 || p.moodT > 0 ? 0.9 : p.vy > 500 ? 0.6 : 0.1) - p.armsUp) * Math.min(1, dt * 8);
      p.moodT = Math.max(0, p.moodT - dt);
      p.inv = Math.max(0, p.inv - dt);
      p.hurtT = Math.max(0, p.hurtT - dt);
      p.blinkT -= dt;
      if (p.blinkT <= 0) { p.blink = 1; p.blinkT = rand(1.8, 4); }
      p.blink = Math.max(0, p.blink - dt * 7);
      if (p.dead) p.rot += dt * 8 * (p.face || 1);

      // ---- trail cosmetic ----
      this.trailT -= dt;
      if (this.trailT <= 0 && !p.dead) { this.trailT = 0.055; this.emitTrail(); }

      // ---- death checks ----
      if (this.state === 'play' && p.y - 70 > this.cam + this.GH) {
        this.state = 'falling'; this.overT = 1.1;
        p.lives = 0;
        AJ.Audio.play('gameover'); AJ.Audio.jet(false);
      }
      if (this.state === 'dying' || this.state === 'falling') {
        this.overT -= dt;
        if (this.overT <= 0) {
          this.state = 'over';
          if (this.cb.over) this.cb.over(this.run);
        }
      }
    }

    checkLanding(prevY) {
      const p = this.player, W = this.GW;
      for (const pl of this.platforms) {
        if (pl.broken || pl.gone) continue;
        if (prevY <= pl.y && p.y >= pl.y) {
          let dx = Math.abs(p.x - pl.x);
          dx = Math.min(dx, Math.abs(p.x + W - pl.x), Math.abs(p.x - W - pl.x));
          if (dx <= pl.w / 2 + 11) {
            if (this.land(pl)) { p.y = pl.y; return true; }
          }
        }
      }
      return false;
    }

    land(pl) {
      const p = this.player, pw = this.pw;
      this.lastLandY = pl.y;
      if (pl.type === 'fragile') {
        pl.broken = true; pl.breakT = 0;
        AJ.Audio.play('breakp');
        for (let i = 0; i < 14; i++) this.part({ x: pl.x + rand(-pl.w / 2, pl.w / 2), y: pl.y + 7, vx: rand(-80, 80), vy: rand(-120, 40), g: 900, life: 0.8, size: rand(2, 5), color: chance(0.5) ? '#a0663d' : '#6b4226', shape: 'rect' });
        return false;
      }
      let v = C.JUMP_V;
      let sound = 'jump';
      if (pl.type === 'trampoline') { v *= 1.62; pl.squish = 1; sound = 'trampoline'; this.burst(p.x, pl.y, '#ff4d6d', 10); }
      if (pl.type === 'golden') { v *= 1.12; this.burst(p.x, pl.y, '#ffc832', 16); }
      if (pl.type === 'vanish' && pl.crack === 0) { pl.crack = 0.001; AJ.Audio.play('crack'); }
      if (pl.type === 'secret' && !pl.found) {
        pl.found = true; pl.reveal = 1; this.run.secrets++;
        this.text('Секрет!', p.x, p.y - 90, '#ff9ff3', 18); AJ.Audio.play('secret');
        this.addPoints(300, p.x, p.y - 70);
      }
      if (pl.spikes) {
        const [a, b] = R.spikeRange(pl);
        if (p.x + 6 > a && p.x - 6 < b) this.hurt();
      }
      if (pw.booster > 0) {
        pw.booster--; v *= 1.95; sound = 'boost';
        for (let i = 0; i < 24; i++) this.part({ x: p.x + rand(-10, 10), y: pl.y, vx: rand(-60, 60), vy: rand(100, 400), life: 0.6, size: rand(3, 7), color: chance(0.5) ? '#ffe14d' : '#ff7a2f', add: true });
        this.shake = 6;
      } else if (pw.spring > 0) {
        pw.spring--; v *= 1.35; if (sound === 'jump') sound = 'spring';
      }
      p.vy = -v;
      p.sx = 1.32; p.sy = 0.68;
      if (pl.type === 'ice') {
        p.iceT = 0.4;
        p.vx = (Math.abs(p.vx) < 60 ? p.face * 90 : p.vx * 1.15);
        p.vx = clamp(p.vx, -C.MAX_VX * 1.1, C.MAX_VX * 1.1);
        sound = 'ice';
        for (let i = 0; i < 10; i++) this.part({ x: p.x, y: pl.y, vx: rand(-40, 40) - p.vx * 0.3, vy: rand(-120, -20), g: 300, life: 0.6, size: rand(1.5, 3.5), color: '#e6fbff', shape: 'star', add: true });
      }
      AJ.Audio.play(sound);
      this.run.jumps++;
      this.emitJumpFx(p.x, pl.y);
      return true;
    }

    // If the player keeps bouncing without climbing and nothing usable is in reach
    // (e.g. they missed after a vanishing platform), add a rescue platform.
    checkStall(dt) {
      const p = this.player;
      if (p.y < this.bestY - 5) { this.bestY = p.y; this.stallT = 0; return; }
      this.stallT += dt;
      if (this.stallT < 3.5 || p.vy >= 0) return;
      const base = this.lastLandY;
      const reach = this.platforms.some(pl => !pl.gone && !pl.broken && pl.type !== 'fragile' && pl.spikes !== 'full' &&
        base - pl.y > 15 && base - pl.y < C.APEX * 0.8);
      this.stallT = 0;
      if (reach) return;
      const W = this.GW, y = base - 110;
      const x = clamp(p.x + rand(-60, 60), 44, W - 44);
      this.platforms.push({ x, y, w: 76, type: 'normal', crack: 0 });
      for (let i = 0; i < 12; i++) this.part({ x: x + rand(-38, 38), y: y + 7, vx: rand(-30, 30), vy: rand(-60, -10), life: 0.7, size: rand(2, 4), color: '#bfffd0', shape: 'star', add: true });
    }

    hurt() {
      const p = this.player;
      if (p.inv > 0 || this.pw.jetpack > 0 || this.warp > 0 || p.dead || this.state !== 'play') return;
      if (this.pw.shield > 0) {
        this.pw.shield = 0; p.inv = 1.0;
        AJ.Audio.play('shieldPop');
        for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; this.part({ x: p.x + Math.cos(a) * 36, y: p.y - 28 + Math.sin(a) * 36, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: 0.5, size: 3, color: '#a6ecff', add: true }); }
        this.text('Щит спас!', p.x, p.y - 80, '#a6ecff', 18);
        return;
      }
      p.lives--; p.inv = 1.7; p.hurtT = 0.7;
      p.vy = Math.max(p.vy, 120);
      this.shake = 10; this.flash = 0.6; this.flashColor = '#ff4d6d';
      AJ.Audio.play('hit');
      if (navigator.vibrate) try { navigator.vibrate(80); } catch (e) { }
      if (p.lives <= 0) this.die();
    }

    die() {
      const p = this.player;
      p.dead = true; p.vy = -650; p.vx *= 0.3;
      this.state = 'dying'; this.overT = 1.5;
      AJ.Audio.play('gameover'); AJ.Audio.jet(false);
    }

    // ---------------- world objects ----------------
    updateWorld(dt, ts) {
      const p = this.player, W = this.GW, bottom = this.cam + this.GH + 160;
      const pcx = p.x, pcy = p.y - 26;
      const vulnerable = this.state === 'play' && !p.dead;

      // platforms
      for (const pl of this.platforms) {
        if (pl.type === 'moving') {
          pl.x += pl.vx * dt * ts;
          if (pl.x < pl.minX) { pl.x = pl.minX; pl.vx = Math.abs(pl.vx); }
          if (pl.x > pl.maxX) { pl.x = pl.maxX; pl.vx = -Math.abs(pl.vx); }
        } else if (pl.type === 'vanish' && pl.crack > 0) {
          const before = pl.crack;
          pl.crack += dt * 2.2;
          if (before < 0.5 && pl.crack >= 0.5) {
            for (let i = 0; i < 12; i++) this.part({ x: pl.x + rand(-pl.w / 2, pl.w / 2), y: pl.y + 7, vx: rand(-50, 50), vy: rand(-60, 60), g: 400, life: 0.7, size: rand(2, 4), color: '#d4bbff', shape: 'rect', add: true });
          }
          if (pl.crack >= 1) pl.gone = true;
        } else if (pl.type === 'fragile' && pl.broken) {
          pl.breakT += dt * 1.6;
          if (pl.breakT >= 1) pl.gone = true;
        } else if (pl.type === 'trampoline' && pl.squish > 0) {
          pl.squish = Math.max(0, pl.squish - dt * 5);
        } else if (pl.type === 'secret' && !pl.found) {
          const near = Math.hypot(wrapDx(p.x, pl.x, W), p.y - pl.y) < 150 || this.pw.magnet > 0;
          pl.reveal += ((near ? 0.85 : 0.08 + Math.sin(this.t * 3) * 0.04) - pl.reveal) * Math.min(1, dt * 4);
        }
        if (pl.y > bottom && pl.type !== 'base') pl.gone = true;
        if (pl.type === 'base' && pl.y > bottom + 200) pl.gone = true;
      }
      this.platforms = this.platforms.filter(q => !q.gone);

      // items
      for (const it of this.items) {
        if (it.ride) it.x = it.ride.x + it.rideDx;
        if (it.vy) it.y += it.vy * dt * ts;
        const mag = this.pw.magnet > 0 && (it.kind === 'coin' || it.kind === 'crystal' || it.kind === 'star');
        const dx = pcx - it.x, dy = pcy - it.y, dist = Math.hypot(dx, dy);
        if ((mag && dist < 230) || it.pulled) {
          it.pulled = true; it.ride = null; it.vy = 0;
          const sp = 500 + (it.pullT = (it.pullT || 0) + dt) * 1400;
          it.x += dx / (dist || 1) * Math.min(dist, sp * dt);
          it.y += dy / (dist || 1) * Math.min(dist, sp * dt);
          it.static = true;
        }
        const r = it.kind === 'portal' ? 36 : it.kind === 'power' ? 30 : 26;
        if (vulnerable && dist < r) this.collect(it);
        if (it.y > bottom) it.gone = true;
      }
      this.items = this.items.filter(q => !q.gone);

      // hazards
      for (const h of this.hazards) {
        switch (h.type) {
          case 'ufo': {
            h.x += h.vx * dt * ts;
            if (h.x < 30) { h.x = 30; h.vx = Math.abs(h.vx); } if (h.x > W - 30) { h.x = W - 30; h.vx = -Math.abs(h.vx); }
            h.y = h.baseY + Math.sin(this.t * 2 * ts + h.phase) * 12;
            if (vulnerable && !h.dead) {
              const dx = wrapDx(h.x, p.x, W);
              if (p.vy > 0 && Math.abs(dx) < 30 && p.y > h.y - 16 && p.y < h.y + 6) this.stomp(h);
              else if (Math.abs(dx) < 24 + 8 && Math.abs(pcy - h.y) < 8 + 17) this.hurt();
            }
            break;
          }
          case 'blob': {
            const pl = h.plat;
            if (pl.gone) { h.gone = true; break; }
            h.x += h.dir * h.speed * dt * ts;
            const lim = pl.w / 2 - 14;
            if (h.x < pl.x - lim) { h.x = pl.x - lim; h.dir = 1; } if (h.x > pl.x + lim) { h.x = pl.x + lim; h.dir = -1; }
            h.y = pl.y;
            if (vulnerable && !h.dead) {
              const dx = wrapDx(h.x, p.x, W);
              if (p.vy > 0 && Math.abs(dx) < 24 && p.y > h.y - 34 && p.y < h.y - 12) this.stomp(h);
              else if (Math.abs(dx) < 15 + 9 && Math.abs(pcy - (h.y - 14)) < 13 + 20) this.hurt();
            }
            break;
          }
          case 'asteroid': {
            h.x += h.vx * dt * ts; h.y += h.vy * dt * ts; h.rot += h.vr * dt * ts;
            if (Math.random() < 0.6) this.part({ x: h.x + rand(-8, 8), y: h.y - 10, vx: rand(-20, 20), vy: -40, life: 0.5, size: rand(3, 7), color: chance(0.5) ? '#ff7a2f' : '#ffd166', add: true });
            if (vulnerable && Math.hypot(wrapDx(h.x, p.x, W), pcy - h.y) < 17 + 14) this.hurt();
            break;
          }
          case 'laser': case 'electric': {
            const cyc = h.type === 'laser' ? [2.2, 0.8, 1.1] : [1.5, 0.6, 1.0];
            const T = cyc[0] + cyc[1] + cyc[2];
            h.t = (h.t + dt * ts) % T;
            const prev = h.state;
            h.state = h.t < cyc[0] ? 'off' : h.t < cyc[0] + cyc[1] ? 'warn' : 'on';
            const onScreen = h.y > this.cam - 20 && h.y < this.cam + this.GH + 20;
            if (onScreen && prev !== h.state) {
              if (h.state === 'warn') AJ.Audio.play('warn');
              if (h.state === 'on') AJ.Audio.play(h.type === 'laser' ? 'laser' : 'zap');
            }
            if (vulnerable && h.state === 'on') {
              const y0 = h.type === 'laser' ? h.y : h.y - 6;
              if (Math.abs(pcy - y0) < 20 + 6 && p.x > h.x1 + 4 && p.x < h.x2 - 4) this.hurt();
            }
            break;
          }
        }
        if (h.dead) {
          h.deadT = (h.deadT || 0) + dt; h.y += 400 * h.deadT * dt * 4;
          if (h.deadT > 1) h.gone = true;
        }
        if (h.y > bottom + 100) h.gone = true;
      }
      this.hazards = this.hazards.filter(q => !q.gone);

      // asteroid showers
      if (this.state === 'play' && this.run.height > 800) {
        this.asteroidT -= dt * ts;
        if (this.asteroidT <= 0) {
          const d = diff(this.run.height);
          this.asteroidT = rand(9, 15) - 4 * d;
          const busy = this.hazards.filter(h => !h.dead && h.y > this.cam && h.y < this.cam + this.GH).length >= 2;
          if (!this.event && !busy) {
            const tx = clamp(p.x + rand(-90, 90), 30, W - 30);
            this.warnings.push({ x: tx, t: 1.2 });
            AJ.Audio.play('warn');
          }
        }
      }
      for (const w of this.warnings) {
        w.t -= dt * ts;
        if (w.t <= 0) {
          w.gone = true;
          const verts = []; for (let i = 0; i < 9; i++) verts.push([i / 9 * Math.PI * 2, rand(13, 19)]);
          this.hazards.push({ type: 'asteroid', x: w.x, y: this.cam - 40, vx: rand(-30, 30), vy: 330 + 140 * diff(this.run.height), rot: 0, vr: rand(-3, 3), verts });
        }
      }
      this.warnings = this.warnings.filter(w => !w.gone);
    }

    stomp(h) {
      const p = this.player;
      h.dead = true;
      p.vy = -C.JUMP_V * 1.1; p.sx = 1.3; p.sy = 0.7;
      this.run.stomps++;
      AJ.Audio.play('stomp');
      this.shake = 5;
      this.burst(h.x, h.y - 10, h.type === 'ufo' ? '#59f0ff' : '#c23bff', 18);
      this.addPoints(200, h.x, h.y - 30);
      this.emitJumpFx(p.x, p.y);
    }

    collect(it) {
      const p = this.player;
      it.gone = true;
      const col = { coin: '#ffd23f', crystal: '#59f0ff', star: '#ffe14d', artifact: '#ff9ff3', heart: '#ff4d6d', power: '#ffffff', portal: '#c77dff' }[it.kind];
      switch (it.kind) {
        case 'coin': this.run.coins++; this.addPoints(10, it.x, it.y, true); AJ.Audio.play('coin'); break;
        case 'crystal': this.run.crystals++; this.addPoints(50, it.x, it.y, true); AJ.Audio.play('crystal'); p.moodT = 0.6; break;
        case 'star': this.run.stars++; this.addPoints(150, it.x, it.y, true); AJ.Audio.play('star'); p.moodT = 0.5; break;
        case 'heart':
          p.lives = Math.min(C.LIVES, p.lives + 1); AJ.Audio.play('heart'); p.moodT = 0.8;
          this.text('+1 жизнь', it.x, it.y - 10, '#ff8fa3', 18); break;
        case 'artifact': {
          const a = AJ.ARTIFACTS.find(q => q.id === it.aid);
          const isNew = !AJ.Save.data.artifacts.includes(a.id);
          AJ.Save.addArtifact(a.id);
          this.run.artifacts.push(a.id);
          if (!isNew) this.run.crystals += 10;
          this.addPoints(500, it.x, it.y, true);
          AJ.Audio.play('artifact'); p.moodT = 1.5;
          this.banner(isNew ? `Артефакт: ${a.name}!` : `${a.name} (+10 кристаллов)`, a.color);
          this.flash = 0.5; this.flashColor = a.color;
          break;
        }
        case 'power': this.activatePower(it.pid); break;
        case 'portal': {
          this.warp = 2.4; AJ.Audio.play('portal');
          this.flash = 0.8; this.flashColor = '#c77dff';
          this.banner('Космический портал!', '#c77dff');
          break;
        }
      }
      // pickup sparkle
      const n = it.kind === 'coin' ? 3 : 8;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = rand(60, 180);
        this.part({ x: it.x, y: it.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45, size: rand(1.5, 3.5), color: col, shape: it.kind === 'coin' ? 'circle' : 'star', add: true });
      }
      if (it.kind !== 'coin') this.part({ x: it.x, y: it.y, life: 0.3, size: 6, grow: 90, color: col, shape: 'ring' });
    }

    activatePower(pid) {
      const P = AJ.POWERS[pid], pw = this.pw, p = this.player;
      if (P.dur) pw[pid] = P.dur; else pw[pid] = P.charges;
      if (pid === 'jetpack') { AJ.Audio.jet(true); p.vy = Math.min(p.vy, -400); }
      this.run.powerups++;
      p.moodT = 1.1;
      AJ.Audio.play('power');
      this.text(P.name, p.x, p.y - 80, P.color, 17);
      this.part({ x: p.x, y: p.y - 28, life: 0.5, size: 10, grow: 160, color: P.color, shape: 'ring' });
      this.flash = 0.35; this.flashColor = P.color;
    }

    addPoints(base, x, y, isItem) {
      const cb = this.combo;
      if (isItem) {
        cb.n++; cb.timer = 1.7;
        const m = Math.min(5, 1 + Math.floor(cb.n / 5) * 0.5);
        if (m > cb.mult) {
          cb.mult = m; this.run.mult = Math.max(this.run.mult, m);
          this.text(`КОМБО x${m}`, x, y - 26, '#ff9ff3', 20);
          AJ.Audio.play('combo', cb.n);
        }
      }
      const pts = Math.round(base * (isItem ? cb.mult : 1));
      this.run.itemScore += pts;
      if (base >= 150) this.text('+' + pts, x, y, '#ffffff', 14);
    }

    // ---------------- random events ----------------
    updateEvents(dt, ts) {
      if (this.event) {
        const e = this.event;
        e.t -= dt;
        if (e.type === 'rain') {
          e.spawn -= dt;
          if (e.spawn <= 0) { e.spawn = 0.28; this.addItem('coin', rand(16, this.GW - 16), this.cam - 20, { vy: 170 }); }
        }
        if (e.t <= 0) {
          if (e.type === 'gravity') this.gmul = 1;
          this.event = null;
          if (this.cb.eventEnd) this.cb.eventEnd();
        }
        return;
      }
      if (this.run.height < 120) return;
      this.eventT -= dt;
      if (this.eventT > 0) return;
      this.eventT = rand(45, 65);
      const type = pickWeighted([['rain', 1], ['gravity', 0.8], ['golden', 0.9], ['portal', this.run.height > 300 ? 0.45 : 0]]);
      AJ.Audio.play('event');
      if (type === 'rain') { this.event = { type, t: 5, spawn: 0 }; this.banner('Космический дождь из монет!', '#ffd23f', 6); }
      else if (type === 'gravity') { this.event = { type, t: 7 }; this.gmul = 0.6; this.banner('Гравитационная аномалия!', '#b48cff', 7); }
      else if (type === 'golden') { this.nextGolden = true; this.banner('Золотая платформа впереди!', '#ffc832'); }
      else if (type === 'portal') {
        this.addItem('portal', rand(90, this.GW - 90), this.cam - 160);
        this.banner('Редкий портал над тобой!', '#c77dff');
      }
    }

    banner(text, color, dur) { if (this.cb.banner) this.cb.banner(text, color, dur); }

    // ---------------- effects ----------------
    part(o) {
      if (this.parts.length > 220) return;
      o.max = o.life; o.vx = o.vx || 0; o.vy = o.vy || 0;
      this.parts.push(o);
    }
    text(s, x, y, color, size) {
      if (this.texts.length >= 3) this.texts.shift();
      const half = s.length * (size || 14) * 0.3 + 6;
      x = clamp(x, half, this.GW - half);
      this.texts.push({ s, x, y, color, size: size || 14, life: 1 });
    }
    burst(x, y, color, n) {
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, s = rand(80, 220); this.part({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 300, life: 0.6, size: rand(2, 4), color, add: true }); }
    }
    emitJet() {
      const p = this.player;
      for (const s of [-1, 1]) {
        this.part({ x: p.x + s * 8 - p.face * 4, y: p.y - 8, vx: rand(-30, 30), vy: rand(250, 420), life: 0.35, size: rand(3, 6), color: chance(0.5) ? '#ffd166' : '#ff6b3d', add: true, shrink: true });
      }
      if (chance(0.3)) this.part({ x: p.x, y: p.y, vx: rand(-40, 40), vy: 200, life: 0.8, size: rand(5, 9), color: '#8a8fa8', shrink: false, grow: 20 });
    }
    emitJumpFx(x, y) {
      const id = this.look.jumpfx;
      if (id === 'dust') {
        for (let i = 0; i < 8; i++) this.part({ x: x + rand(-12, 12), y, vx: rand(-90, 90), vy: rand(-40, 0), life: 0.4, size: rand(3, 6), color: '#e7e9ff', grow: 10, drag: 3, alpha: 0.6 });
      } else if (id === 'stars') {
        for (let i = 0; i < 9; i++) this.part({ x, y, vx: rand(-140, 140), vy: rand(-160, -30), g: 500, life: 0.6, size: rand(3, 5.5), color: chance(0.5) ? '#ffe14d' : '#fff7c2', shape: 'star', add: true, vr: rand(-6, 6) });
      } else if (id === 'hearts') {
        for (let i = 0; i < 6; i++) this.part({ x: x + rand(-14, 14), y, vx: rand(-50, 50), vy: rand(-110, -50), life: 0.8, size: rand(4, 6.5), color: chance(0.5) ? '#ff5d8f' : '#ff9fc0', shape: 'heart' });
      } else if (id === 'rings') {
        this.part({ x, y: y + 2, life: 0.45, size: 6, grow: 120, color: '#59f0ff', shape: 'ellring' });
        this.part({ x, y: y + 2, life: 0.35, size: 4, grow: 80, color: '#ffffff', shape: 'ellring' });
      } else if (id === 'confetti') {
        const cols = ['#ff5d6c', '#ffe14d', '#59f0ff', '#7cff6b', '#c77dff'];
        for (let i = 0; i < 12; i++) this.part({ x, y, vx: rand(-160, 160), vy: rand(-240, -60), g: 600, drag: 1.5, life: 0.9, size: rand(2.5, 4.5), color: cols[i % 5], shape: 'rect', vr: rand(-12, 12) });
      } else if (id === 'sparks') {
        for (let i = 0; i < 8; i++) { const a = Math.PI + Math.random() * Math.PI; this.part({ x, y, vx: Math.cos(a) * 260, vy: Math.sin(a) * 200, life: 0.25, size: rand(5, 9), color: chance(0.5) ? '#59f0ff' : '#ffffff', shape: 'spark', add: true }); }
      }
    }
    emitTrail() {
      const p = this.player, id = this.look.trail;
      if (id === 'none') return;
      const x = p.x + rand(-5, 5), y = p.y - rand(10, 34);
      switch (id) {
        case 'sparkle': if (chance(0.6)) this.part({ x, y, vx: rand(-15, 15), vy: rand(-15, 15), life: 0.6, size: rand(2, 4), color: chance(0.5) ? '#ffffff' : '#ffe680', shape: 'star', add: true }); break;
        case 'bubbles': if (chance(0.4)) this.part({ x, y, vx: rand(-10, 10), vy: rand(-40, -10), life: 0.9, size: rand(3, 6), color: '#a6ecff', shape: 'bubble' }); break;
        case 'pixels': this.part({ x, y, vx: 0, vy: 0, life: 0.5, size: rand(3, 5), color: this.look.colorHex, shape: 'rect', shrink: true }); break;
        case 'fire': this.part({ x, y: p.y - 14, vx: rand(-15, 15), vy: rand(-50, -10), life: 0.45, size: rand(4, 7), color: chance(0.5) ? '#ff7a2f' : '#ffd166', add: true, shrink: true }); break;
        case 'rainbow': this.part({ x: p.x, y: p.y - 26, life: 0.55, size: 7, color: `hsl(${(this.t * 360) % 360},100%,65%)`, raw: true, shrink: true, add: true }); break;
        case 'comet': this.part({ x: p.x + rand(-3, 3), y: p.y - 26, life: 0.5, size: 9, color: '#7fd4ff', shrink: true, add: true }); break;
      }
    }

    updateFx(dt) {
      for (const q of this.parts) {
        q.life -= dt;
        if (q.g) q.vy += q.g * dt;
        if (q.drag) { q.vx *= 1 - q.drag * dt; q.vy *= 1 - q.drag * dt; }
        q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.grow) q.size += q.grow * dt;
        if (q.vr) q.rot = (q.rot || 0) + q.vr * dt;
      }
      this.parts = this.parts.filter(q => q.life > 0);
      for (const tx of this.texts) { tx.life -= dt * 0.9; tx.y -= 40 * dt; }
      this.texts = this.texts.filter(tx => tx.life > 0);
    }

    // ---------------- HUD info ----------------
    powerList() {
      const out = [], pw = this.pw;
      for (const k of Object.keys(pw)) {
        if (pw[k] > 0) {
          const P = AJ.POWERS[k];
          out.push({ id: k, frac: P.dur ? pw[k] / P.dur : pw[k] / P.charges, label: P.dur ? Math.ceil(pw[k]) + 'с' : '×' + pw[k] });
        }
      }
      return out;
    }

    // ---------------- drawing ----------------
    draw(c) {
      const W = this.GW, GH = this.GH, t = this.t, p = this.player;
      const hm = Math.max(0, -p.y / C.M);
      R.drawBackground(c, this.cam, W, GH, Math.max(this.run.height, 0), t);
      const { a, b, k } = R.biomeAt(this.run.height);
      const biome = { plat: AJ.mix(a.plat, b.plat, k) };

      c.save();
      const sx = this.shake ? rand(-this.shake, this.shake) * 0.5 : 0, sy = this.shake ? rand(-this.shake, this.shake) * 0.5 : 0;
      c.translate(sx, -this.cam + sy);
      const top = this.cam - 60, bot = this.cam + GH + 60;

      for (const pl of this.platforms) if (pl.y > top && pl.y < bot + 100) R.drawPlatform(c, pl, biome, t);
      for (const h of this.hazards) if (h.y > top - 40 && h.y < bot + 40) {
        if (h.dead) { c.save(); c.globalAlpha = Math.max(0, 1 - h.deadT); R.drawHazard(c, h, t, W); c.restore(); }
        else R.drawHazard(c, h, t, W);
      }
      for (const it of this.items) if (it.y > top && it.y < bot) R.drawItem(c, it, t);
      this.drawParts(c, false);
      this.drawPlayer(c, p.x);
      if (p.x < 30) this.drawPlayer(c, p.x + W);
      if (p.x > W - 30) this.drawPlayer(c, p.x - W);
      this.drawParts(c, true);

      // floating texts
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const tx of this.texts) {
        c.globalAlpha = Math.min(1, tx.life * 2);
        c.font = `700 ${tx.size}px Fredoka, "Trebuchet MS", sans-serif`;
        c.lineWidth = 4; c.strokeStyle = 'rgba(20,10,40,0.7)'; c.strokeText(tx.s, tx.x, tx.y);
        c.fillStyle = tx.color; c.fillText(tx.s, tx.x, tx.y);
      }
      c.globalAlpha = 1;
      c.restore();

      // ---- screen-space overlays ----
      for (const w of this.warnings) {
        const on = Math.floor(w.t * 8) % 2 === 0;
        c.globalAlpha = on ? 1 : 0.45;
        c.fillStyle = '#ff4d6d';
        c.beginPath(); c.moveTo(w.x, 12); c.lineTo(w.x + 15, 40); c.lineTo(w.x - 15, 40); c.closePath(); c.fill();
        c.fillStyle = '#fff'; c.font = '700 18px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('!', w.x, 32);
        c.globalAlpha = 1;
      }
      if (this.pw.slowmo > 0) {
        c.fillStyle = `rgba(150,110,255,${0.12 + Math.sin(t * 4) * 0.03})`; c.fillRect(0, 0, W, GH);
      }
      if (this.gmul < 1) {
        c.strokeStyle = 'rgba(180,140,255,0.25)'; c.lineWidth = 2;
        for (let i = 0; i < 4; i++) { const yy = ((t * 60 + i * GH / 4) % GH); c.beginPath(); c.moveTo(0, yy); for (let x = 0; x <= W; x += 20) c.lineTo(x, yy + Math.sin(x * 0.03 + t * 3) * 8); c.stroke(); }
      }
      if (this.flash > 0) { c.fillStyle = AJ.rgba(this.flashColor.startsWith('#') ? this.flashColor : '#ffffff', this.flash * 0.35); c.fillRect(0, 0, W, GH); }
      if (p.lives === 1 && this.state === 'play') {
        const g = c.createRadialGradient(W / 2, GH / 2, GH * 0.35, W / 2, GH / 2, GH * 0.75);
        g.addColorStop(0, 'rgba(255,0,60,0)'); g.addColorStop(1, `rgba(255,0,60,${0.18 + Math.sin(t * 5) * 0.06})`);
        c.fillStyle = g; c.fillRect(0, 0, W, GH);
      }
    }

    drawPlayer(c, x) {
      const p = this.player, t = this.t, pw = this.pw, L = this.look;
      if (p.inv > 0 && !p.dead && Math.floor(t * 16) % 2 === 0 && this.pw.jetpack <= 0) return;
      const y = p.y;
      // power visuals behind
      if (pw.magnet > 0) {
        const r = 30 + ((t * 60) % 30);
        c.strokeStyle = `rgba(255,93,108,${0.5 * (1 - (r - 30) / 30)})`; c.lineWidth = 2;
        c.beginPath(); c.arc(x, y - 28, r, 0, Math.PI * 2); c.stroke();
      }
      if (pw.jetpack > 0) {
        c.save(); c.translate(x - p.face * 3, y - 22); c.scale(-p.face, 1);
        R.drawPowerIcon(c, 'jetpack', 0, 0, 0.9); c.restore();
      }
      if (pw.booster > 0) R.glow(c, x, y - 2, 26, '#ffe14d', 0.6 + Math.sin(t * 10) * 0.2);

      let mood = 'idle';
      if (p.dead || p.hurtT > 0) mood = 'hurt';
      else if (p.moodT > 0) mood = 'happy';
      else if (p.vy > 650 || this.state === 'falling') mood = 'scared';

      R.drawAlien(c, x, y, {
        skin: L.skin, color: L.colorHex, hat: L.hat, glasses: L.glasses,
        sx: p.sx * (p.face < 0 ? 1 : 1), sy: p.sy, t, blink: p.blink, mood, armsUp: p.armsUp,
        look: { x: clamp(p.vx / C.MAX_VX, -1, 1), y: clamp(p.vy / 900, -1, 1) }, rot: p.rot,
      });

      if (pw.spring > 0) {
        c.strokeStyle = '#d0d6e6'; c.lineWidth = 2;
        for (const s of [-1, 1]) { c.beginPath(); for (let i = 0; i <= 4; i++) c.lineTo(x + s * 7 + (i % 2 ? 3 : -3), y + i * 2); c.stroke(); }
        c.fillStyle = '#7cff6b'; c.fillRect(x - 12, y + 7, 9, 3); c.fillRect(x + 3, y + 7, 9, 3);
      }
      if (pw.shield > 0) {
        const blink = pw.shield < 2.5 && Math.floor(t * 8) % 2 === 0;
        if (!blink) {
          const g = c.createRadialGradient(x - 10, y - 40, 4, x, y - 28, 40);
          g.addColorStop(0, 'rgba(255,255,255,0.15)'); g.addColorStop(0.75, 'rgba(89,216,255,0.12)'); g.addColorStop(1, 'rgba(89,216,255,0.5)');
          c.fillStyle = g; c.beginPath(); c.arc(x, y - 28, 40, 0, Math.PI * 2); c.fill();
          c.strokeStyle = 'rgba(200,245,255,0.8)'; c.lineWidth = 1.5; c.stroke();
          c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 3;
          c.beginPath(); c.arc(x, y - 28, 33, -2.6 + Math.sin(t) * 0.1, -2.0); c.stroke();
        }
      }
    }

    drawParts(c, additive) {
      const TAU = Math.PI * 2;
      for (const q of this.parts) {
        if (!!q.add !== additive) continue;
        const f = q.life / q.max;
        const s = q.shrink ? q.size * f : q.size;
        c.globalAlpha = (q.alpha || 1) * Math.min(1, f * 1.6);
        if (additive) c.globalCompositeOperation = 'lighter';
        c.fillStyle = q.color; c.strokeStyle = q.color;
        switch (q.shape) {
          case 'rect': c.save(); c.translate(q.x, q.y); c.rotate(q.rot || 0); c.fillRect(-s / 2, -s / 2, s, s * 0.7); c.restore(); break;
          case 'star': R.starPath(c, q.x, q.y, s, s * 0.45, 5, q.rot || 0); c.fill(); break;
          case 'heart': R.heartPath(c, q.x, q.y, s); c.fill(); break;
          case 'ring': c.lineWidth = 3 * f; c.beginPath(); c.arc(q.x, q.y, s, 0, TAU); c.stroke(); break;
          case 'ellring': c.lineWidth = 3 * f; c.beginPath(); c.ellipse(q.x, q.y, s, s * 0.3, 0, 0, TAU); c.stroke(); break;
          case 'bubble': c.lineWidth = 1.5; c.beginPath(); c.arc(q.x, q.y, s, 0, TAU); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(q.x - s * 0.35, q.y - s * 0.35, s * 0.25, 0, TAU); c.fill(); break;
          case 'spark': c.lineWidth = 2; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x - q.vx * 0.03, q.y - q.vy * 0.03); c.stroke(); break;
          default: c.beginPath(); c.arc(q.x, q.y, Math.max(0.1, s), 0, TAU); c.fill();
        }
        c.globalCompositeOperation = 'source-over';
      }
      c.globalAlpha = 1;
    }
  }

  AJ.Game = Game;
})();
