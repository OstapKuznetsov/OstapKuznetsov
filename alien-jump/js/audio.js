// Alien Jump — all sounds are synthesized with the Web Audio API (no files needed).
'use strict';

AJ.Audio = (function () {
  let ctx = null, master, sfxBus, musicBus, noiseBuf;
  let sfxOn = true, musicOn = true;
  let musicTimer = null, nextNoteTime = 0, step = 0, cur = 6, ducked = false, switchToken = 0;
  let jetSrc = null, jetGain = null;
  const lastPlayed = {};

  function init() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = sfxOn ? 1 : 0; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = musicOn ? 0.42 : 0; musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    startMusic();
  }

  function env(g, t, a, peak, dur) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function tone(freq, dur, type = 'sine', vol = 0.2, slide = null, delay = 0, bus = sfxBus) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    env(g, t, 0.008, vol, dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, vol = 0.2, freq = 1200, type = 'lowpass', delay = 0, q = 1, bus = sfxBus) {
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain();
    env(g, t, 0.005, vol, dur);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  // avoid machine-gun stacking of the same sound
  function gate(name, ms) {
    const now = performance.now();
    if (lastPlayed[name] && now - lastPlayed[name] < ms) return false;
    lastPlayed[name] = now; return true;
  }

  const sfx = {
    jump() { tone(330, 0.16, 'square', 0.05, 640); tone(660, 0.1, 'sine', 0.06, 990); },
    spring() { tone(220, 0.35, 'triangle', 0.16, 880); tone(440, 0.25, 'sine', 0.06, 1500, 0.04); },
    trampoline() { tone(160, 0.45, 'sine', 0.25, 700); tone(320, 0.3, 'triangle', 0.08, 1200, 0.05); },
    boost() { tone(200, 0.6, 'sawtooth', 0.08, 1600); noise(0.6, 0.12, 2400, 'bandpass', 0, 2); },
    ice() { tone(1800, 0.12, 'sine', 0.05, 2600); tone(2400, 0.2, 'sine', 0.04, 1800, 0.05); noise(0.25, 0.05, 6000, 'highpass'); },
    crack() { noise(0.15, 0.12, 900, 'bandpass', 0, 3); },
    breakp() { noise(0.35, 0.22, 600, 'lowpass'); tone(140, 0.2, 'square', 0.06, 60); },
    coin() { if (!gate('coin', 40)) return; const p = 1 + Math.random() * 0.05; tone(988 * p, 0.08, 'square', 0.05); tone(1319 * p, 0.22, 'square', 0.05, null, 0.06); },
    crystal() { [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, null, i * 0.05)); },
    star() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.18, 'sine', 0.08, null, i * 0.035)); },
    artifact() { [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.5, 'triangle', 0.08, null, i * 0.09)); },
    power() { [523, 784, 1047, 1568].forEach((f, i) => tone(f, 0.2, 'square', 0.05, null, i * 0.06)); },
    shieldPop() { tone(900, 0.3, 'sine', 0.15, 200); noise(0.2, 0.1, 3000, 'highpass'); },
    hit() { tone(220, 0.35, 'sawtooth', 0.15, 70); noise(0.3, 0.25, 800); },
    stomp() { tone(300, 0.15, 'square', 0.12, 90); noise(0.15, 0.15, 500); tone(600, 0.15, 'sine', 0.08, 1200, 0.08); },
    laser() { if (!gate('laser', 300)) return; tone(1200, 0.25, 'sawtooth', 0.025, 900); },
    zap() { if (!gate('zap', 250)) return; noise(0.18, 0.06, 4000, 'bandpass', 0, 6); },
    warn() { if (!gate('warn', 200)) return; tone(880, 0.08, 'square', 0.04); tone(880, 0.08, 'square', 0.04, null, 0.12); },
    portal() { tone(200, 1.2, 'sine', 0.15, 1600); tone(300, 1.2, 'triangle', 0.08, 2400, 0.1); noise(1.0, 0.08, 2000, 'bandpass', 0, 4); },
    event() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, null, i * 0.08)); },
    secret() { [659, 831, 988, 1319].forEach((f, i) => tone(f, 0.35, 'sine', 0.08, null, i * 0.1)); },
    heart() { tone(660, 0.15, 'sine', 0.1); tone(880, 0.3, 'sine', 0.1, null, 0.1); },
    combo(n) { tone(600 + n * 40, 0.12, 'triangle', 0.06); },
    gameover() { [523, 440, 349, 262].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, f * 0.97, i * 0.18)); },
    record() { [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.25, 'square', 0.05, null, i * 0.09)); },
    click() { tone(700, 0.05, 'square', 0.04, 900); },
    buy() { [784, 1047, 1319].forEach((f, i) => tone(f, 0.15, 'triangle', 0.08, null, i * 0.06)); },
    nope() { tone(200, 0.15, 'square', 0.06, 150); },
  };

  function play(name, arg) { if (ctx && sfxOn && sfx[name]) sfx[name](arg); }

  // ---- jetpack loop ----
  function jet(on) {
    if (!ctx) return;
    if (on && !jetSrc) {
      jetSrc = ctx.createBufferSource(); jetSrc.buffer = noiseBuf; jetSrc.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.8;
      jetGain = ctx.createGain(); jetGain.gain.value = 0.0001;
      jetGain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.1);
      jetSrc.connect(f); f.connect(jetGain); jetGain.connect(sfxBus); jetSrc.start();
    } else if (!on && jetSrc) {
      const s = jetSrc; jetGain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
      setTimeout(() => { try { s.stop(); } catch (e) { } }, 300);
      jetSrc = null;
    }
  }

  // ---- procedural music: one track per world (+ menu), each with its own tempo, key,
  //      instruments, melody and groove. 16 steps per bar, 4 chords per loop.
  //      Pattern values are indexes into the chord's note ladder (root, 3rd, 5th, +octave...), null = rest.
  const _ = null;
  const TRACKS = [
    { name: 'Космическая станция', bpm: 112, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],   // Am F C G — bright space pop
      arp: { pat: [0, 1, 2, 3, 2, 1, 0, 2, 0, 1, 2, 3, 4, 3, 2, 1], wave: 'triangle', vol: 0.045, oct: 12, len: 0.9 },
      lead: { pat: [5, _, _, 4, _, _, 3, _, 4, _, _, _, _, _, _, _], wave: 'sine', vol: 0.04, oct: 12, len: 2.5, bars: [1, 3] },
      bass: { steps: [0, 8, 11], wave: 'square', vol: 0.045, oct: -12, len: 3, lp: 600 },
      pad: { wave: 'sine', vol: 0.018 }, kick: [0, 8], snare: [], hat: [2, 6, 10, 14], hatVol: 0.03 },
    { name: 'Планета чудо-растений', bpm: 96, swing: 0.18, chords: [[62, 66, 69], [55, 59, 62], [59, 62, 66], [57, 61, 64]],   // D G Bm A — sunny marimba
      arp: { pat: [0, _, 2, _, 1, 3, _, 2, 0, _, 2, 4, _, 3, 1, _], wave: 'sine', vol: 0.075, oct: 12, len: 0.6 },
      lead: { pat: [3, _, 4, _, 5, _, 4, 3, _, _, 2, _, _, _, _, _], wave: 'triangle', vol: 0.045, oct: 12, len: 1.4, bars: [0, 2] },
      bass: { steps: [0, 3, 6, 10], wave: 'triangle', vol: 0.08, oct: -12, len: 1.3 },
      kick: [0, 7, 10], snare: [8], snareVol: 0.04, hat: [2, 4, 6, 10, 12, 14], hatVol: 0.018, hatF: 9000 },
    { name: 'Неоновая галактика', bpm: 124, chords: [[52, 55, 59], [48, 52, 55], [43, 47, 50], [50, 54, 57]],   // Em C G D — synthwave
      arp: { pat: [0, 3, 1, 3, 2, 3, 1, 3, 0, 3, 1, 3, 2, 3, 1, 3], wave: 'sawtooth', vol: 0.032, oct: 12, len: 0.8, lp: 1400 },
      lead: { pat: [6, _, 5, _, 4, _, 5, _, 3, _, _, _, 4, _, _, _], wave: 'square', vol: 0.028, oct: 12, len: 1.6, lp: 2500, bars: [1, 3] },
      bass: { steps: [2, 6, 10, 14], wave: 'sawtooth', vol: 0.06, oct: -12, len: 0.9, lp: 500 },
      pad: { wave: 'sawtooth', vol: 0.01, lp: 900 }, kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], hatVol: 0.035 },
    { name: 'Ледяная планета', bpm: 80, chords: [[54, 57, 61], [50, 54, 57], [45, 49, 52], [52, 56, 59]],   // F#m D A E — glassy bells, no drums
      arp: { pat: [0, _, 2, _, 4, _, 3, _, 5, _, 4, _, 2, _, 1, _], wave: 'sine', vol: 0.05, oct: 24, len: 3 },
      bass: { steps: [0], wave: 'sine', vol: 0.065, oct: -12, len: 14 },
      pad: { wave: 'triangle', vol: 0.02, attack: 0.8 }, sparkle: 0.08, kick: [], snare: [], hat: [] },
    { name: 'Огненная планета', bpm: 138, chords: [[48, 51, 55], [44, 48, 51], [46, 50, 53], [43, 47, 50]],   // Cm Ab Bb G — driving rock
      arp: { pat: [0, 0, 3, 0, 1, 0, 3, 0, 2, 0, 3, 0, 1, 0, 4, 0], wave: 'square', vol: 0.028, oct: 12, len: 0.7, lp: 1800 },
      lead: { pat: [3, _, _, 3, 4, _, 5, _, 4, _, 3, _, 2, _, _, _], wave: 'sawtooth', vol: 0.034, oct: 12, len: 1.2, lp: 2200, bars: [1, 3] },
      bass: { steps: [0, 2, 4, 6, 8, 10, 12, 14], wave: 'square', vol: 0.05, oct: -12, len: 0.8, lp: 700 },
      kick: [0, 6, 8, 11], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12], open: [14], hatVol: 0.028 },
    { name: 'Тёмный космос', bpm: 66, chords: [[57, 60, 64], [53, 57, 60], [50, 53, 57], [52, 55, 59]],   // Am F Dm Em — slow ambient
      arp: { pat: [0, _, _, _, _, _, 4, _, _, _, 2, _, _, _, _, _], wave: 'sine', vol: 0.04, oct: 12, len: 4 },
      lead: { pat: [_, _, 6, _, _, _, 5, _, _, _, _, _, 3, _, _, _], wave: 'triangle', vol: 0.03, oct: 12, len: 3, bars: [2] },
      bass: { steps: [0], wave: 'sine', vol: 0.07, oct: -24, len: 15 },
      pad: { wave: 'sine', vol: 0.025, attack: 1.5, detune: true }, sparkle: 0.05, kick: [], snare: [], hat: [] },
    { name: 'Меню', bpm: 100, chords: [[60, 64, 67], [53, 57, 60], [57, 60, 64], [55, 59, 62]],   // C F Am G — music box
      arp: { pat: [0, 2, 4, 2, 5, 2, 4, 2, 0, 2, 4, 2, 6, 4, 2, 1], wave: 'triangle', vol: 0.04, oct: 12, len: 0.7 },
      lead: { pat: [4, _, _, 5, _, _, 6, _, _, _, 5, _, 4, _, _, _], wave: 'sine', vol: 0.035, oct: 24, len: 2, bars: [0, 2] },
      bass: { steps: [0, 8], wave: 'triangle', vol: 0.06, oct: -12, len: 6 },
      kick: [0], snare: [], hat: [8], hatVol: 0.02 },
  ];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const stepLen = () => 60 / TRACKS[cur].bpm / 4;

  function scheduleStep(t) {
    const tr = TRACKS[cur];
    const s = step % 16, bar = Math.floor(step / 16) % 4;
    const ch = tr.chords[bar];
    const ladder = [ch[0], ch[1], ch[2], ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24];
    const len = stepLen();
    if (tr.swing && s % 2 === 1) t += len * tr.swing;
    const a = tr.arp;
    if (a && a.pat[s] != null) voice(hz(ladder[a.pat[s]] + a.oct), t, len * a.len, a.wave, a.vol, a.lp);
    const l = tr.lead;
    if (l && l.bars.includes(bar) && l.pat[s] != null) voice(hz(ladder[l.pat[s]] + l.oct), t, len * l.len, l.wave, l.vol, l.lp, 0.02);
    const b = tr.bass;
    if (b && b.steps.includes(s)) voice(hz(ch[0] + b.oct), t, len * b.len, b.wave, b.vol, b.lp);
    const p = tr.pad;
    if (p && s === 0) ch.forEach(m => {
      voice(hz(m), t, len * 16, p.wave, p.vol, p.lp, p.attack || 0.4);
      if (p.detune) voice(hz(m) * 1.004, t, len * 16, p.wave, p.vol * 0.7, p.lp, p.attack || 0.4);
    });
    if (tr.sparkle && Math.random() < tr.sparkle) voice(hz(ladder[Math.floor(Math.random() * 7)] + 36), t, len * 3, 'sine', 0.02);
    if (tr.kick.includes(s)) kick(t);
    if (tr.snare.includes(s)) snare(t, tr.snareVol || 0.07);
    if (tr.hat.includes(s)) hat(t, tr.hatVol || 0.03, tr.hatF || 7000);
    if (tr.open && tr.open.includes(s)) hat(t, 0.04, 5000, 0.18);
    step++;
  }
  function voice(f, t, d, type, vol, lp, attack = 0.01) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(d, attack + 0.05));
    if (lp) {
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp;
      o.connect(fl); fl.connect(g);
    } else o.connect(g);
    g.connect(musicBus); o.start(t); o.stop(t + Math.max(d, attack + 0.05) + 0.05);
  }
  function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.2);
  }
  function snare(t, vol) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const fl = ctx.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = 1800; fl.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    s.connect(fl); fl.connect(g); g.connect(musicBus); s.start(t, Math.random() * 0.5); s.stop(t + 0.16);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(120, t + 0.08);
    og.gain.setValueAtTime(vol * 0.8, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(og); og.connect(musicBus); o.start(t); o.stop(t + 0.1);
  }
  function hat(t, vol, f = 7000, dur = 0.05) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const fl = ctx.createBiquadFilter(); fl.type = 'highpass'; fl.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(fl); fl.connect(g); g.connect(musicBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.01);
  }
  function startMusic() {
    if (!ctx || musicTimer) return;
    nextNoteTime = ctx.currentTime + 0.1;
    musicTimer = setInterval(() => {
      if (!ctx || ctx.state !== 'running') return;
      // after the tab was hidden, don't try to "catch up" hundreds of notes
      if (nextNoteTime < ctx.currentTime - 0.3) nextNoteTime = ctx.currentTime + 0.05;
      while (nextNoteTime < ctx.currentTime + 0.2) {
        if (musicOn) scheduleStep(nextNoteTime); else step++;
        nextNoteTime += stepLen();
      }
    }, 40);
  }
  function musicLevel() { return musicOn ? (ducked ? 0.15 : 0.42) : 0; }

  // fade the old track out, start the new one from its first bar, fade back in
  function setTrack(i) {
    i = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
    if (i === cur) return;
    const token = ++switchToken;
    if (!ctx || !musicBus) { cur = i; step = 0; return; }
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    setTimeout(() => {
      if (token !== switchToken) return;
      cur = i; step = 0;
      nextNoteTime = ctx.currentTime + 0.08;
      musicBus.gain.cancelScheduledValues(ctx.currentTime);
      musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime + 0.08, 0.25);
    }, 650);
  }

  return {
    init, play, jet, setTrack,
    MENU_TRACK: 6, WORLD_TRACKS: 6,
    get trackName() { return TRACKS[cur].name; },
    setSfx(v) { sfxOn = v; if (sfxBus) sfxBus.gain.value = v ? 1 : 0; if (!v) jet(false); },
    setMusic(v) { musicOn = v; if (musicBus) musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.1); },
    duck(v) { ducked = v; if (musicBus) musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.2); },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx && ctx.state !== 'running') ctx.resume(); },
  };
})();
