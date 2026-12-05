// Alien Jump — all sounds are synthesized with the Web Audio API (no files needed).
'use strict';

AJ.Audio = (function () {
  let ctx = null, master, sfxBus, musicBus, noiseBuf;
  let sfxOn = true, musicOn = true;
  let musicTimer = null, nextNoteTime = 0, step = 0, prog = 0, tempoMul = 1;
  let jetSrc = null, jetGain = null;
  const lastPlayed = {};

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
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

  // ---- procedural music: chord progressions with arpeggio, bass, pad and light drums ----
  const PROGS = [
    [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],   // Am F C G
    [[50, 53, 57], [46, 50, 53], [48, 52, 55], [45, 49, 52]],   // Dm Bb C A
    [[52, 55, 59], [48, 52, 55], [43, 47, 50], [50, 54, 57]],   // Em C G D
  ];
  const ARP = [0, 1, 2, 3, 2, 1, 0, 2, 0, 1, 2, 3, 4, 3, 2, 1];
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

  function scheduleStep(t) {
    const p = PROGS[prog % PROGS.length];
    const chord = p[Math.floor(step / 16) % 4];
    const s = step % 16;
    const notes = [chord[0], chord[1], chord[2], chord[0] + 12, chord[1] + 12];
    const n = notes[ARP[s]] + 12;
    const len = 60 / (112 * tempoMul) / 4;
    // arpeggio
    voice(hz(n), t, len * 0.9, 'triangle', 0.05);
    if (s % 4 === 2) voice(hz(n + 12), t, len * 0.5, 'sine', 0.025);
    // bass
    if (s === 0 || s === 8 || s === 11) voice(hz(chord[0] - 12), t, len * (s === 11 ? 1.5 : 3), 'square', 0.045, 600);
    // pad
    if (s === 0) chord.forEach(m => voice(hz(m), t, len * 15, 'sine', 0.018, null, 0.4));
    // drums
    if (s % 8 === 0) kick(t);
    if (s % 4 === 2) hat(t, 0.03);
    if (s === 12) hat(t, 0.05, 2500);
    step++;
  }
  function voice(f, t, d, type, vol, lp, attack = 0.01) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    if (lp) {
      const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp;
      o.connect(fl); fl.connect(g);
    } else o.connect(g);
    g.connect(musicBus); o.start(t); o.stop(t + d + 0.05);
  }
  function kick(t) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g); g.connect(musicBus); o.start(t); o.stop(t + 0.2);
  }
  function hat(t, vol, f = 7000) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const fl = ctx.createBiquadFilter(); fl.type = 'highpass'; fl.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(fl); fl.connect(g); g.connect(musicBus); s.start(t, Math.random() * 0.5); s.stop(t + 0.06);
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
        nextNoteTime += 60 / (112 * tempoMul) / 4;
      }
    }, 40);
  }

  return {
    init, play, jet,
    setSfx(v) { sfxOn = v; if (sfxBus) sfxBus.gain.value = v ? 1 : 0; if (!v) jet(false); },
    setMusic(v) { musicOn = v; if (musicBus) musicBus.gain.setTargetAtTime(v ? 0.42 : 0, ctx.currentTime, 0.1); },
    setProgression(i) { prog = i; },
    setTempo(m) { tempoMul = m; },
    duck(v) { if (musicBus && musicOn) musicBus.gain.setTargetAtTime(v ? 0.15 : 0.42, ctx.currentTime, 0.2); },
    suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
    resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
  };
})();
