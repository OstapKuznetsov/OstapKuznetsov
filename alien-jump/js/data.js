// Alien Jump — static game data: physics constants, cosmetics, biomes, power-ups, quests.
'use strict';
window.AJ = window.AJ || {};

AJ.CFG = {
  GW: 420,            // logical world width
  M: 10,              // world units per meter
  GRAVITY: 1850,
  JUMP_V: 900,        // normal bounce velocity -> apex ~219 units
  MAX_VX: 340,
  CONTROL: 11,        // horizontal responsiveness
  PLAYER_W: 26,
  PLAYER_H: 50,
  LIVES: 3,
  BIOME_LEN: 400,     // meters per biome
};
// highest gap that is still comfortably reachable with a normal bounce
AJ.CFG.APEX = AJ.CFG.JUMP_V * AJ.CFG.JUMP_V / (2 * AJ.CFG.GRAVITY);

// ---------- color helpers ----------
AJ.hex2rgb = function (h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
AJ.shade = function (hex, amt) {
  const [r, g, b] = AJ.hex2rgb(hex);
  const f = (c) => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
};
AJ.rgba = function (hex, a) {
  const [r, g, b] = AJ.hex2rgb(hex);
  return `rgba(${r},${g},${b},${a})`;
};
AJ.mix = function (h1, h2, t) {
  const a = AJ.hex2rgb(h1), b = AJ.hex2rgb(h2);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
};

// ---------- cosmetics ----------
// Skins: each is a different species with its own silhouette.
AJ.SKINS = [
  { id: 'zib', name: 'Зиб', price: 0, color: '#62e07a', eyes: 2, antenna: 'single', legs: 'feet', desc: 'Весёлый путешественник с одной антенной' },
  { id: 'blorp', name: 'Блорп', price: 250, color: '#a77bff', eyes: 1, antenna: 'horns', legs: 'feet', desc: 'Циклоп с рожками, видит всё одним глазом' },
  { id: 'trix', name: 'Трикс', price: 500, color: '#ff8a4c', eyes: 3, antenna: 'double', legs: 'feet', desc: 'Три глаза — тройное любопытство' },
  { id: 'squidy', name: 'Сквиди', price: 800, color: '#ff6fae', eyes: 2, antenna: 'none', legs: 'tentacles', spots: true, desc: 'Прыгает на щупальцах, обожает пузыри' },
  { id: 'fluff', name: 'Пушок', price: 1200, color: '#ffd35c', eyes: 2, antenna: 'ears', legs: 'feet', fuzz: true, desc: 'Пушистый комочек с ушками' },
  { id: 'robo', name: 'Робо-Зет', price: 1800, color: '#9fb4c8', eyes: 0, visor: true, antenna: 'bolt', legs: 'feet', metal: true, desc: 'Боевой дроид с визором' },
  { id: 'ghost', name: 'Фантом', price: 40, cur: 'crystal', color: '#cfe9ff', eyes: 2, antenna: 'none', legs: 'wisp', ghost: true, desc: 'Полупрозрачный дух туманности' },
  { id: 'ancient', name: 'Древний', price: 0, artifact: 3, color: '#e8b64a', eyes: 2, antenna: 'single', legs: 'feet', glyphs: true, desc: 'Найди 3 артефакта, чтобы пробудить его' },
];

AJ.COLORS = [
  { id: 'default', name: 'Родной', price: 0, hex: null },
  { id: 'mint', name: 'Мята', price: 100, hex: '#4fe3c1' },
  { id: 'sky', name: 'Небо', price: 100, hex: '#57b8ff' },
  { id: 'grape', name: 'Виноград', price: 150, hex: '#8f5cff' },
  { id: 'bubble', name: 'Жвачка', price: 150, hex: '#ff7ad9' },
  { id: 'sunset', name: 'Закат', price: 200, hex: '#ff7a45' },
  { id: 'lemon', name: 'Лимон', price: 200, hex: '#f5e663' },
  { id: 'coral', name: 'Коралл', price: 250, hex: '#ff5d6c' },
  { id: 'night', name: 'Полночь', price: 350, hex: '#3b4a8f' },
  { id: 'snow', name: 'Снежок', price: 350, hex: '#eef3ff' },
  { id: 'gold', name: 'Золото', price: 25, cur: 'crystal', hex: '#ffc832' },
  { id: 'void', name: 'Бездна', price: 30, cur: 'crystal', hex: '#2a1d3f' },
];

AJ.HATS = [
  { id: 'none', name: 'Без шапки', price: 0 },
  { id: 'propeller', name: 'Пропеллер', price: 200 },
  { id: 'beanie', name: 'Шапочка', price: 250, hide: true },
  { id: 'party', name: 'Колпак', price: 300, hide: true },
  { id: 'crown', name: 'Корона', price: 600 },
  { id: 'tophat', name: 'Цилиндр', price: 700, hide: true },
  { id: 'wizard', name: 'Звездочёт', price: 900, hide: true },
  { id: 'halo', name: 'Нимб', price: 20, cur: 'crystal' },
  { id: 'cosmic', name: 'Корона Космоса', price: 0, artifact: 6 },
];

AJ.GLASSES = [
  { id: 'none', name: 'Без очков', price: 0 },
  { id: 'nerd', name: 'Умник', price: 150 },
  { id: 'shades', name: 'Крутые очки', price: 300 },
  { id: 'monocle', name: 'Монокль', price: 400 },
  { id: 'star', name: 'Звёздочки', price: 500 },
  { id: 'visor', name: 'Кибервизор', price: 15, cur: 'crystal' },
];

AJ.JUMPFX = [
  { id: 'dust', name: 'Пыль', price: 0 },
  { id: 'stars', name: 'Звёзды', price: 300 },
  { id: 'hearts', name: 'Сердечки', price: 400 },
  { id: 'rings', name: 'Волна', price: 500 },
  { id: 'confetti', name: 'Конфетти', price: 700 },
  { id: 'sparks', name: 'Молнии', price: 20, cur: 'crystal' },
];

AJ.TRAILS = [
  { id: 'none', name: 'Без следа', price: 0 },
  { id: 'sparkle', name: 'Блёстки', price: 250 },
  { id: 'bubbles', name: 'Пузыри', price: 350 },
  { id: 'pixels', name: 'Пиксели', price: 450 },
  { id: 'fire', name: 'Пламя', price: 650 },
  { id: 'rainbow', name: 'Радуга', price: 30, cur: 'crystal' },
  { id: 'comet', name: 'Комета', price: 35, cur: 'crystal' },
];

AJ.CATEGORIES = [
  { id: 'skin', name: 'Образы', list: AJ.SKINS },
  { id: 'color', name: 'Цвета', list: AJ.COLORS },
  { id: 'hat', name: 'Шапки', list: AJ.HATS },
  { id: 'glasses', name: 'Очки', list: AJ.GLASSES },
  { id: 'jumpfx', name: 'Прыжок', list: AJ.JUMPFX },
  { id: 'trail', name: 'Следы', list: AJ.TRAILS },
];

AJ.ARTIFACTS = [
  { id: 'idol', name: 'Идол Орбиты', color: '#ffcf4a' },
  { id: 'shard', name: 'Осколок Пульсара', color: '#59f0ff' },
  { id: 'egg', name: 'Яйцо Туманности', color: '#ff7ad9' },
  { id: 'gear', name: 'Шестерня Предтеч', color: '#b6ff5c' },
  { id: 'eye', name: 'Око Бездны', color: '#a77bff' },
  { id: 'seed', name: 'Семя Звезды', color: '#ff8a4c' },
];

// ---------- power-ups ----------
AJ.POWERS = {
  spring:  { name: 'Пружинные ботинки', short: 'Пружины', color: '#7cff6b', charges: 6 },
  jetpack: { name: 'Реактивный ранец', short: 'Ранец', color: '#ff9f43', dur: 3.2 },
  shield:  { name: 'Защитный пузырь', short: 'Щит', color: '#59d8ff', dur: 18 },
  magnet:  { name: 'Магнит', short: 'Магнит', color: '#ff5d6c', dur: 9 },
  booster: { name: 'Ускоритель', short: 'Ускоритель', color: '#ffe14d', charges: 1 },
  slowmo:  { name: 'Замедление времени', short: 'Замедление', color: '#b48cff', dur: 6 },
};

// ---------- biomes ----------
AJ.BIOMES = [
  { id: 'station', name: 'Космическая станция', sky: ['#081530', '#1b3a6b'], plat: '#5fdc8c', accent: '#7fd4ff', star: '#cfe6ff' },
  { id: 'plants', name: 'Планета чудо-растений', sky: ['#061f22', '#1d5a4c'], plat: '#ffb347', accent: '#a6ff6e', star: '#d8ffd0' },
  { id: 'neon', name: 'Неоновая галактика', sky: ['#12042a', '#46106b'], plat: '#3df5a6', accent: '#ff5fd2', star: '#ffd0f4' },
  { id: 'ice', name: 'Ледяная планета', sky: ['#0b2242', '#3e86b8'], plat: '#ffe08a', accent: '#c4f4ff', star: '#ffffff' },
  { id: 'fire', name: 'Огненная планета', sky: ['#1e0505', '#7a1f08'], plat: '#ffd166', accent: '#ff7a2f', star: '#ffd9b0' },
  { id: 'deep', name: 'Тёмный космос', sky: ['#010106', '#0c0c26'], plat: '#dfe5ff', accent: '#8fa0ff', star: '#ffffff' },
];

// ---------- daily quests ----------
AJ.QUEST_PERIOD = 5 * 60 * 1000; // a fresh set of quests every 5 minutes
AJ.QUEST_POOL = [
  { id: 'coins30', text: 'Собери 30 монет', stat: 'coins', target: 30, mode: 'sum', reward: { coins: 40 } },
  { id: 'coins80', text: 'Собери 80 монет', stat: 'coins', target: 80, mode: 'sum', reward: { crystals: 2 } },
  { id: 'h300', text: 'Достигни высоты 300 м', stat: 'height', target: 300, mode: 'max', reward: { coins: 50 } },
  { id: 'h700', text: 'Достигни высоты 700 м', stat: 'height', target: 700, mode: 'max', reward: { crystals: 2 } },
  { id: 'h1200', text: 'Достигни высоты 1200 м', stat: 'height', target: 1200, mode: 'max', reward: { crystals: 4 } },
  { id: 'pw2', text: 'Используй 2 бонуса', stat: 'powerups', target: 2, mode: 'sum', reward: { coins: 50 } },
  { id: 'pw5', text: 'Используй 5 бонусов', stat: 'powerups', target: 5, mode: 'sum', reward: { crystals: 2 } },
  { id: 'jumps20', text: 'Соверши 20 прыжков', stat: 'jumps', target: 20, mode: 'sum', reward: { coins: 25 } },
  { id: 'jumps120', text: 'Соверши 120 прыжков', stat: 'jumps', target: 120, mode: 'sum', reward: { coins: 70 } },
  { id: 'stomp1', text: 'Победи врага прыжком сверху', stat: 'stomps', target: 1, mode: 'sum', reward: { coins: 60 } },
  { id: 'stomp3', text: 'Победи 3 врагов прыжком сверху', stat: 'stomps', target: 3, mode: 'sum', reward: { crystals: 3 } },
  { id: 'cry2', text: 'Найди 2 кристалла', stat: 'crystals', target: 2, mode: 'sum', reward: { coins: 70 } },
  { id: 'stars3', text: 'Собери 3 звезды', stat: 'stars', target: 3, mode: 'sum', reward: { coins: 60 } },
  { id: 'combo2', text: 'Набери комбо-множитель x2', stat: 'mult', target: 2, mode: 'max', reward: { coins: 60 } },
  { id: 'combo3', text: 'Набери комбо-множитель x3', stat: 'mult', target: 3, mode: 'max', reward: { crystals: 2 } },
  { id: 'games2', text: 'Сыграй 2 забега', stat: 'games', target: 2, mode: 'sum', reward: { coins: 40 } },
];
