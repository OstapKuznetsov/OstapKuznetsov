import { load, save } from './store.js';
import { isSupported, listen } from './voice.js';
import { createDoubleTap, classifySwipe } from './gestures.js';
import { keyboardInset } from './viewport.js';
import { enable, scheduleSync, flushSync, getSettings, ensureSubscribed } from './push.js';
import { groupReminders, createReminder, updateReminder, toggleDone, removeReminder, removeDone, insertReminder, addDays, todayStr, badgeCount } from './logic.js';

const TITLES = { overdue: 'Просрочено', today: 'Сегодня', tomorrow: 'Завтра', later: 'Позже', nodate: 'Без даты', done: 'Выполнено' };
const ORDER = ['overdue', 'today', 'tomorrow', 'later', 'nodate', 'done'];

export const state = { list: load() };
const $list = document.getElementById('list');

const fmtDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
};

function updateBadge() {
  if (!('setAppBadge' in navigator)) return;
  const n = badgeCount(state.list, new Date());
  (n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}

export function render() {
  updateBadge();
  const g = groupReminders(state.list, new Date());
  $list.replaceChildren();
  if (!state.list.length) {
    const p = document.createElement('p');
    p.className = 'empty';
    p.innerHTML = 'Пока ничего.<br>Нажмите <b>＋</b>';
    $list.append(p);
    return;
  }
  for (const k of ORDER) {
    if (!g[k].length) continue;
    const sec = document.createElement('section');
    sec.className = `group ${k}`;
    const h = document.createElement('h2');
    h.textContent = TITLES[k];
    sec.append(h);
    if (k === 'done') {
      const clear = document.createElement('button');
      clear.className = 'clear';
      clear.dataset.action = 'clear-done';
      clear.textContent = 'Очистить';
      h.append(clear);
    }
    for (const r of g[k]) sec.append(itemEl(r, k));
    $list.append(sec);
  }
}

function itemEl(r, bucket) {
  const el = document.createElement('div');
  el.className = 'item' + (r.done ? ' done' : '');
  el.dataset.id = r.id;
  const check = document.createElement('button');
  check.className = 'check';
  check.setAttribute('aria-label', 'Выполнено');
  check.innerHTML = '<i></i>';
  const body = document.createElement('button');
  body.className = 'body';
  const t = document.createElement('span');
  t.className = 'text';
  t.textContent = r.text;
  body.append(t);
  const showDate = r.date && ['later', 'overdue', 'done'].includes(bucket);
  if (showDate || r.time) {
    const d = document.createElement('span');
    d.className = 'date';
    d.textContent = [showDate ? fmtDate(r.date) : '', r.time || ''].filter(Boolean).join(' · ');
    body.append(d);
  }
  el.append(check, body);
  return el;
}

export function commit(list) {
  state.list = list;
  save(list);
  render();
  scheduleSync(list);
}

// ---- лист заметки ----
const $ = (id) => document.getElementById(id);
let editingId = null, lastDeleted = [], toastTimer = null, suppressClick = false;

function setDateLabel() {
  $('fDateLabel').textContent = $('fDate').value ? '📅 ' + fmtDate($('fDate').value) : '📅 Без даты';
}
function setTimeLabel() {
  const has = !!$('fDate').value;
  $('fTime').disabled = !has;
  $('timeBtn').classList.toggle('off', !has);
  if (!has) $('fTime').value = '';
  $('fTimeLabel').textContent = !has ? '🕘 Время' : $('fTime').value ? '🕘 ' + $('fTime').value : '🕘 09:00';
  $('fTimeLabel').style.opacity = has && !$('fTime').value ? '.55' : '';
  $('btnClearTime').hidden = !$('fTime').value;
}
function syncSave() { $('btnSave').disabled = !$('fText').value.trim(); }

export function openSheet(id = null) {
  stopVoice();
  editingId = id;
  const r = id && state.list.find((x) => x.id === id);
  $('sheetTitle').textContent = r ? 'Правка' : 'Новая заметка';
  $('fText').value = r ? r.text : '';
  $('fDate').value = r && r.date ? r.date : '';
  $('btnDelete').hidden = !r;
  $('voiceHint').hidden = true;
  $('fTime').value = r && r.time ? r.time : '';
  setDateLabel(); setTimeLabel(); syncSave();
  $('sheet').hidden = false;
  $('fText').focus();
}
export function closeSheet() { stopVoice(); $('sheet').hidden = true; editingId = null; }

function showToast(text) {
  $('toastText').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; lastDeleted = []; }, 5000);
}

$('btnAdd').addEventListener('click', () => openSheet());
$('btnClose').addEventListener('click', closeSheet);
$('scrim').addEventListener('click', closeSheet);
$('fText').addEventListener('input', syncSave);
$('fDate').addEventListener('change', () => { setDateLabel(); setTimeLabel(); });
$('fTime').addEventListener('input', setTimeLabel);
$('btnClearTime').addEventListener('click', () => { $('fTime').value = ''; setTimeLabel(); });
document.querySelectorAll('.chip').forEach((b) => b.addEventListener('click', () => {
  $('fDate').value = addDays(todayStr(new Date()), Number(b.dataset.days));
  setDateLabel(); setTimeLabel();
}));
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('fText').value, date = $('fDate').value || null, time = $('fTime').value || null;
  if (editingId) {
    if (!text.trim()) return;
    commit(updateReminder(state.list, editingId, { text: text.trim(), date, time }));
  } else {
    const r = createReminder({ text, date, time }, crypto.randomUUID(), Date.now());
    if (!r) return;
    commit([...state.list, r]);
  }
  closeSheet();
});
function deleteReminder(id) {
  const r = state.list.find((x) => x.id === id);
  if (!r) return;
  lastDeleted = [r];
  commit(removeReminder(state.list, id));
  showToast('Удалено');
}
$('btnDelete').addEventListener('click', () => { const id = editingId; closeSheet(); deleteReminder(id); });
$('btnUndo').addEventListener('click', () => {
  for (const r of lastDeleted) state.list = insertReminder(state.list, r);
  if (lastDeleted.length) commit(state.list);
  lastDeleted = [];
  $('toast').hidden = true;
});
$list.addEventListener('click', (e) => {
  if (suppressClick) return;
  if (e.target.closest('[data-action="clear-done"]')) {
    const r = removeDone(state.list);
    if (!r.removed.length) return;
    lastDeleted = r.removed;
    commit(r.list);
    showToast(`Удалено выполненных: ${r.removed.length}`);
    return;
  }
  const item = e.target.closest('.item');
  if (!item) return;
  if (e.target.closest('.check')) commit(toggleDone(state.list, item.dataset.id));
  else if (e.target.closest('.body')) openSheet(item.dataset.id);
});

// ---- свайп по заметке: влево удалить, вправо выполнено/не выполнено ----
let drag = null;
function resetDrag() {
  if (!drag) return;
  drag.el.style.transform = '';
  drag.el.classList.remove('swl', 'swr');
  drag = null;
}
$list.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.item');
  if (!el || e.button > 0) return;
  drag = { el, id: el.dataset.id, x: e.clientX, y: e.clientY, active: false };
});
$list.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.active && Math.abs(dx) > 12 && Math.abs(dx) > 2 * Math.abs(dy)) {
    drag.active = true;
    try { drag.el.setPointerCapture(e.pointerId); } catch { /* не критично */ }
  }
  if (!drag.active) return;
  drag.el.style.transform = `translateX(${dx}px)`;
  drag.el.classList.toggle('swl', dx < -80);
  drag.el.classList.toggle('swr', dx > 80);
});
$list.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const { id, x, y, active } = drag;
  const dir = classifySwipe({ x, y }, { x: e.clientX, y: e.clientY });
  resetDrag();
  if (active) { suppressClick = true; setTimeout(() => { suppressClick = false; }, 400); }
  if (dir === 'left') deleteReminder(id);
  else if (dir === 'right') commit(toggleDone(state.list, id));
});
$list.addEventListener('pointercancel', resetDrag);

// ---- голос: заполняет только текст, дату не трогает ----
const HINTS = {
  unsupported: 'Диктовка недоступна. Нажмите микрофон на клавиатуре телефона.',
  'not-allowed': 'Нет доступа к микрофону. Разрешите его или нажмите микрофон на клавиатуре телефона.',
};
let voice = null;
function stopVoice() { if (voice) voice.stop(); voice = null; $('btnMic').classList.remove('on'); }
$('btnMic').hidden = false;
$('btnMic').addEventListener('click', () => {
  if (voice) { stopVoice(); return; }
  const base = $('fText').value.trim();
  $('voiceHint').hidden = true;
  $('btnMic').classList.add('on');
  voice = listen({
    onText: (t) => { $('fText').value = base ? base + ' ' + t.trim() : t.trim(); syncSave(); },
    onEnd: () => { voice = null; $('btnMic').classList.remove('on'); },
    onError: (e) => { $('voiceHint').textContent = HINTS[e] || HINTS.unsupported; $('voiceHint').hidden = false; },
  });
});
$('btnClose').addEventListener('click', stopVoice);
$('form').addEventListener('submit', stopVoice);

// перерисовать, когда приложение снова открыли (например, после полуночи)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { flushSync(state.list); return; }
  render();
  scheduleSync(state.list);
});
window.addEventListener('pagehide', () => flushSync(state.list));
window.addEventListener('online', () => scheduleSync(state.list));
window.addEventListener('focus', render);

// ---- уведомления ----
const PUSH_TEXT = {
  ok: 'Готово. Уведомления включены.',
  denied: 'Разрешение не дано. Разрешите уведомления в настройках телефона.',
  unsupported: 'Этот браузер не поддерживает уведомления. На iPhone нужен iOS 16.4+ и установка на экран «Домой».',
  network: 'Не удалось связаться с сервером. Проверьте адрес Worker.',
};
$('btnSettings').addEventListener('click', () => {
  $('workerUrl').value = getSettings().workerUrl || '';
  $('pushStatus').textContent = '';
  $('settings').hidden = false;
});
const closeSettings = () => { $('settings').hidden = true; };
$('settingsClose').addEventListener('click', closeSettings);
$('settingsScrim').addEventListener('click', closeSettings);
$('btnEnable').addEventListener('click', async () => {
  const url = $('workerUrl').value.trim();
  if (!/^https:\/\//.test(url)) { $('pushStatus').textContent = 'Введите адрес, который начинается с https://'; return; }
  $('pushStatus').textContent = 'Подключаю…';
  const r = await enable(url, state.list);
  $('pushStatus').textContent = r.ok ? PUSH_TEXT.ok : PUSH_TEXT[r.reason];
});

// ---- двойное нажатие на пустое место открывает новую заметку ----
const onTap = createDoubleTap(() => { if ($('sheet').hidden && $('settings').hidden) openSheet(); });
// click, а не pointerup: фокус на поле текста должен ставиться после всех событий касания (иначе клавиатура на iOS не откроется)
document.addEventListener('click', (e) => {
  if (e.target.closest('.item, button, .sheet, input, textarea, label, .toast')) return;
  onTap({ t: e.timeStamp, x: e.clientX, y: e.clientY });
});

// Окно поднимается над экранной клавиатурой (iOS меняет только visualViewport)
const vv = window.visualViewport;
function fitSheets() {
  const root = document.documentElement.style;
  root.setProperty('--kb', (vv ? keyboardInset(window.innerHeight, vv.height, vv.offsetTop) : 0) + 'px');
  root.setProperty('--vvh', (vv ? vv.height : window.innerHeight) + 'px');
}
if (vv) { vv.addEventListener('resize', fitSheets); vv.addEventListener('scroll', fitSheets); }
fitSheets();

render();
ensureSubscribed(state.list).then(() => scheduleSync(state.list));

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
