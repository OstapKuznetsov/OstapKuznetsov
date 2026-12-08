const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const DEFAULT_TIME = '09:00';
const SYNC_WINDOW_MS = 6 * 3600 * 1000; // недавно сработавшие остаются в синхронизации, пока сервер их не отправил

export function normalizeTime(t) {
  return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : null;
}

export function fireAt(r, defaultTime = DEFAULT_TIME) {
  if (!r.date) return null;
  const [y, m, d] = r.date.split('-').map(Number);
  const [hh, mm] = (normalizeTime(r.time) || defaultTime).split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm).getTime();
}

export function syncItems(list, now, defaultTime = DEFAULT_TIME) {
  return list
    .filter((r) => !r.done && r.date)
    .map((r) => ({ id: r.id, text: r.text, fireAt: fireAt(r, defaultTime) }))
    .filter((x) => x.fireAt > now - SYNC_WINDOW_MS)
    .sort((a, b) => a.fireAt - b.fireAt);
}

export function todayStr(now) {
  return fmt(now);
}

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return fmt(new Date(y, m - 1, d + n));
}

export function bucketOf(r, now) {
  if (r.done) return 'done';
  if (!r.date) return 'nodate';
  const today = todayStr(now);
  if (r.date < today) return 'overdue';
  if (r.date === today) return 'today';
  if (r.date === addDays(today, 1)) return 'tomorrow';
  return 'later';
}

export function groupReminders(list, now) {
  const g = { overdue: [], today: [], tomorrow: [], later: [], nodate: [], done: [] };
  for (const r of list) g[bucketOf(r, now)].push(r);
  const byDate = (a, b) =>
    (a.date || '').localeCompare(b.date || '') ||
    (a.time || DEFAULT_TIME).localeCompare(b.time || DEFAULT_TIME) ||
    a.createdAt - b.createdAt;
  for (const k of ['overdue', 'today', 'tomorrow', 'later']) g[k].sort(byDate);
  g.nodate.sort((a, b) => a.createdAt - b.createdAt);
  g.done.sort((a, b) => b.createdAt - a.createdAt);
  return g;
}

export function badgeCount(list, now) {
  return list.filter((r) => ['overdue', 'today'].includes(bucketOf(r, now))).length;
}

export function createReminder({ text, date, time }, id, now) {
  const t = (text || '').trim();
  if (!t) return null;
  const d = date || null;
  return { id, text: t, date: d, time: d ? normalizeTime(time) : null, done: false, createdAt: now };
}

export const updateReminder = (list, id, patch) =>
  list.map((r) => {
    if (r.id !== id) return r;
    const n = { ...r, ...patch };
    n.time = n.date ? normalizeTime(n.time) : null;
    return n;
  });

export const toggleDone = (list, id) =>
  list.map((r) => (r.id === id ? { ...r, done: !r.done } : r));

export const removeReminder = (list, id) => list.filter((r) => r.id !== id);

export const insertReminder = (list, r) =>
  list.some((x) => x.id === r.id) ? list : [...list, r];

export function removeDone(list) {
  return { list: list.filter((r) => !r.done), removed: list.filter((r) => r.done) };
}
