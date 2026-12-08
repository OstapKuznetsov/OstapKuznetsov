// Cloudflare Worker для «Напоминаний». Один файл, без import: можно вставить в панель Cloudflare.
const MAX_REMINDERS = 200;
const MAX_TEXT = 1000;
const DUE_WINDOW_MS = 6 * 3600 * 1000;

export function validateSync(body) {
  if (!body || typeof body !== 'object') return null;
  const { deviceId, sub, reminders } = body;
  if (typeof deviceId !== 'string' || !/^[A-Za-z0-9-]{16,64}$/.test(deviceId)) return null;
  if (!Array.isArray(reminders) || reminders.length > MAX_REMINDERS) return null;
  if (sub !== null && sub !== undefined && typeof sub !== 'object') return null;
  const out = [];
  for (const r of reminders) {
    if (!r || typeof r.id !== 'string' || r.id.length > 64 || typeof r.text !== 'string' || !Number.isFinite(r.fireAt)) return null;
    out.push({ id: r.id, text: r.text.slice(0, MAX_TEXT), fireAt: r.fireAt });
  }
  return { deviceId, sub: sub || null, reminders: out };
}

export function mergeSync(existing, incoming) {
  const keys = new Set(incoming.reminders.map((r) => `${r.id}:${r.fireAt}`));
  const sent = ((existing && existing.sent) || []).filter((k) => keys.has(k));
  return { sub: incoming.sub, reminders: incoming.reminders, sent };
}

export function selectDue(device, now) {
  const sent = new Set(device.sent || []);
  return (device.reminders || [])
    .filter((r) => r.fireAt <= now && now - r.fireAt <= DUE_WINDOW_MS)
    .map((r) => ({ ...r, key: `${r.id}:${r.fireAt}` }))
    .filter((r) => !sent.has(r.key));
}
