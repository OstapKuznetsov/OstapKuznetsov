// Alien Jump — local persistence: currency, records, wardrobe, daily quests.
'use strict';

AJ.Save = (function () {
  const KEY = 'alienJump.save.v1';
  const fresh = () => ({
    coins: 0, crystals: 0,
    best: { height: 0, score: 0 },
    owned: { skin: ['zib'], color: ['default'], hat: ['none'], glasses: ['none'], jumpfx: ['dust'], trail: ['none'] },
    equip: { skin: 'zib', color: 'default', hat: 'none', glasses: 'none', jumpfx: 'dust', trail: 'none' },
    artifacts: [],
    stats: { games: 0, coins: 0, jumps: 0, powerups: 0, stomps: 0, height: 0 },
    runs: [],
    settings: { sound: true, music: true },
    daily: null,
    tutorial: false,
  });

  let data = fresh();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw);
      const f = fresh();
      data = Object.assign(f, d);
      data.owned = Object.assign(f.owned, d.owned || {});
      data.equip = Object.assign(f.equip, d.equip || {});
      data.stats = Object.assign(f.stats, d.stats || {});
      data.settings = Object.assign(f.settings, d.settings || {});
      data.best = Object.assign(f.best, d.best || {});
    }
  } catch (e) { /* storage unavailable: play without saving */ }

  function write() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
  }

  // ---- quests: a new set of 3 every AJ.QUEST_PERIOD (5 min), never the same as the previous set ----
  function today() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }
  function period() { return Math.floor(Date.now() / AJ.QUEST_PERIOD); }
  function msLeft() { return AJ.QUEST_PERIOD - (Date.now() % AJ.QUEST_PERIOD); }
  let autoClaimed = null; // rewards credited for finished-but-unclaimed quests of an expired set
  function ensureDaily() {
    const p = period();
    if (data.daily && data.daily.period === p) return data.daily;
    // credit finished quests the player didn't claim in time, so nothing is lost
    if (data.daily && data.daily.quests) {
      const got = { coins: 0, crystals: 0 };
      for (const q of data.daily.quests) {
        const def = questDef(q.id);
        if (def && !q.claimed && q.progress >= def.target) { got.coins += def.reward.coins || 0; got.crystals += def.reward.crystals || 0; }
      }
      if (got.coins || got.crystals) { data.coins += got.coins; data.crystals += got.crystals; autoClaimed = got; }
    }
    const prev = new Set(data.daily && data.daily.quests ? data.daily.quests.map(q => q.id) : []);
    let seed = (p * 2654435761) >>> 0;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
    let pool = AJ.QUEST_POOL.filter(q => !prev.has(q.id));
    if (pool.length < 3) pool = AJ.QUEST_POOL.slice();
    const picked = [], usedStats = new Set();
    while (picked.length < 3 && pool.length) {
      const q = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      if (usedStats.has(q.stat)) continue;
      usedStats.add(q.stat);
      picked.push({ id: q.id, progress: 0, claimed: false });
    }
    data.daily = { period: p, quests: picked };
    write();
    return data.daily;
  }
  function takeAutoClaimed() { const a = autoClaimed; autoClaimed = null; return a; }
  function questDef(id) { return AJ.QUEST_POOL.find(q => q.id === id); }

  // apply a finished run's numbers; returns list of newly completed quest defs
  function applyRunToQuests(run) {
    const daily = ensureDaily();
    const done = [];
    for (const q of daily.quests) {
      const def = questDef(q.id);
      if (!def) continue;
      const wasDone = q.progress >= def.target;
      const v = run[def.stat] || 0;
      q.progress = def.mode === 'max' ? Math.max(q.progress, v) : q.progress + v;
      if (!wasDone && q.progress >= def.target) done.push(def);
    }
    write();
    return done;
  }
  // live progress during a run (doesn't save)
  function questLive(run) {
    const daily = ensureDaily();
    return daily.quests.map(q => {
      const def = questDef(q.id);
      const v = run[def.stat] || 0;
      const p = def.mode === 'max' ? Math.max(q.progress, v) : q.progress + v;
      return { def, q, live: p };
    });
  }
  function claim(id) {
    const q = ensureDaily().quests.find(x => x.id === id);
    const def = questDef(id);
    if (!q || q.claimed || q.progress < def.target) return false;
    q.claimed = true;
    data.coins += def.reward.coins || 0;
    data.crystals += def.reward.crystals || 0;
    write();
    return true;
  }

  function finishRun(run) {
    data.coins += run.coins + run.bonusCoins;
    data.crystals += run.crystals;
    const s = data.stats;
    s.games++; s.coins += run.coins; s.jumps += run.jumps; s.powerups += run.powerups; s.stomps += run.stomps;
    s.height = Math.max(s.height, run.height);
    const rec = { height: false, score: false };
    if (run.height > data.best.height) { data.best.height = run.height; rec.height = true; }
    if (run.score > data.best.score) { data.best.score = run.score; rec.score = true; }
    data.runs.push({ score: run.score, height: run.height, coins: run.coins, date: today() });
    data.runs.sort((a, b) => b.score - a.score);
    data.runs = data.runs.slice(0, 8);
    const quests = applyRunToQuests(Object.assign({ games: 1 }, run));
    write();
    return { rec, quests };
  }

  function addArtifact(id) {
    if (!data.artifacts.includes(id)) data.artifacts.push(id);
    write();
  }

  function isOwned(cat, item) {
    if (item.artifact) return data.artifacts.length >= item.artifact;
    return data.owned[cat].includes(item.id);
  }
  function buy(cat, item) {
    if (isOwned(cat, item)) return true;
    if (item.artifact) return false;
    const cur = item.cur === 'crystal' ? 'crystals' : 'coins';
    if (data[cur] < item.price) return false;
    data[cur] -= item.price;
    data.owned[cat].push(item.id);
    write();
    return true;
  }
  function equip(cat, id) { data.equip[cat] = id; write(); }

  function reset() { data = fresh(); write(); }

  return { get data() { return data; }, write, ensureDaily, msLeft, takeAutoClaimed, questDef, questLive, claim, finishRun, addArtifact, isOwned, buy, equip, reset };
})();
