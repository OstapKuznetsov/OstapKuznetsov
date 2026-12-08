const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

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
  const byDate = (a, b) => (a.date || '').localeCompare(b.date || '') || a.createdAt - b.createdAt;
  for (const k of ['overdue', 'today', 'tomorrow', 'later']) g[k].sort(byDate);
  g.nodate.sort((a, b) => a.createdAt - b.createdAt);
  g.done.sort((a, b) => b.createdAt - a.createdAt);
  return g;
}

export function badgeCount(list, now) {
  return list.filter((r) => ['overdue', 'today'].includes(bucketOf(r, now))).length;
}

export function createReminder({ text, date }, id, now) {
  const t = (text || '').trim();
  if (!t) return null;
  return { id, text: t, date: date || null, done: false, createdAt: now };
}

export const updateReminder = (list, id, patch) =>
  list.map((r) => (r.id === id ? { ...r, ...patch } : r));

export const toggleDone = (list, id) =>
  list.map((r) => (r.id === id ? { ...r, done: !r.done } : r));

export const removeReminder = (list, id) => list.filter((r) => r.id !== id);

export const insertReminder = (list, r) =>
  list.some((x) => x.id === r.id) ? list : [...list, r];
