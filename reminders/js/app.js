import { load, save } from './store.js';
import { groupReminders } from './logic.js';

const TITLES = { overdue: 'Просрочено', today: 'Сегодня', tomorrow: 'Завтра', later: 'Позже', nodate: 'Без даты', done: 'Выполнено' };
const ORDER = ['overdue', 'today', 'tomorrow', 'later', 'nodate', 'done'];

export const state = { list: load() };
const $list = document.getElementById('list');

const fmtDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
};

export function render() {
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
  if (r.date && ['later', 'overdue', 'done'].includes(bucket)) {
    const d = document.createElement('span');
    d.className = 'date';
    d.textContent = fmtDate(r.date);
    body.append(d);
  }
  el.append(check, body);
  return el;
}

export function commit(list) {
  state.list = list;
  save(list);
  render();
}

render();
