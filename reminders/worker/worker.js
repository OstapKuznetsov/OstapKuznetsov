// Cloudflare Worker для «Напоминаний». Один файл, без import: можно вставить в панель Cloudflare.
const MAX_REMINDERS = 200;
const MAX_TEXT = 1000;
const DUE_WINDOW_MS = 6 * 3600 * 1000;

const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/];
const MAX_BODY = 65536;

// Принимаем только настоящие подписки известных push-служб (иначе Worker стал бы POST-прокси на любой адрес).
function cleanSub(sub) {
  if (sub === null || sub === undefined) return null;
  if (typeof sub !== 'object' || Array.isArray(sub) || typeof sub.endpoint !== 'string') return undefined;
  let u;
  try { u = new URL(sub.endpoint); } catch { return undefined; }
  if (u.protocol !== 'https:' || !PUSH_HOSTS.some((re) => re.test(u.hostname))) return undefined;
  const k = sub.keys;
  if (!k || typeof k.p256dh !== 'string' || typeof k.auth !== 'string') return undefined;
  try {
    if (b64uDec(k.p256dh).length !== 65 || b64uDec(k.auth).length !== 16) return undefined;
  } catch { return undefined; }
  return { endpoint: sub.endpoint, keys: { p256dh: k.p256dh, auth: k.auth } };
}

export function validateSync(body) {
  if (!body || typeof body !== 'object') return null;
  const { deviceId, sub, reminders } = body;
  if (typeof deviceId !== 'string' || !/^[A-Za-z0-9-]{16,64}$/.test(deviceId)) return null;
  if (!Array.isArray(reminders) || reminders.length > MAX_REMINDERS) return null;
  const cleaned = cleanSub(sub);
  if (cleaned === undefined) return null;
  const out = [];
  for (const r of reminders) {
    if (!r || typeof r.id !== 'string' || r.id.length > 64 || typeof r.text !== 'string' || !Number.isFinite(r.fireAt)) return null;
    out.push({ id: r.id, text: r.text.slice(0, MAX_TEXT), fireAt: r.fireAt });
  }
  return { deviceId, sub: cleaned, reminders: out };
}

const keyOf = (r) => `${r.id}:${r.fireAt}`;

// Новые заметки, время которых уже прошло, считаем отправленными: при сохранении «в прошлое» уведомления нет.
// Уже известные сработавшие, но не отправленные остаются в очереди.
export function mergeSync(existing, incoming, now = Date.now()) {
  const known = new Set(((existing && existing.reminders) || []).map(keyOf));
  const keys = new Set(incoming.reminders.map(keyOf));
  const sent = new Set(((existing && existing.sent) || []).filter((k) => keys.has(k)));
  for (const r of incoming.reminders) if (!known.has(keyOf(r)) && r.fireAt <= now) sent.add(keyOf(r));
  return { sub: incoming.sub, reminders: incoming.reminders, sent: [...sent] };
}

export function selectDue(device, now) {
  const sent = new Set(device.sent || []);
  return (device.reminders || [])
    .filter((r) => r.fireAt <= now && now - r.fireAt <= DUE_WINDOW_MS)
    .map((r) => ({ ...r, key: `${r.id}:${r.fireAt}` }))
    .filter((r) => !sent.has(r.key));
}

// ---------- Web Push (VAPID + aes128gcm, RFC 8291) на WebCrypto ----------
const te = new TextEncoder();
const b64uEnc = (u8) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uDec = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const concat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

async function hkdf(salt, ikm, info, len) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

export async function encryptPayload(sub, plaintext) {
  const uaPublic = b64uDec(sub.keys.p256dh);
  const auth = b64uDec(sub.keys.auth);
  const eph = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, eph.privateKey, 256));
  const ikm = await hkdf(auth, ecdh, concat(te.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, te.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, te.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, concat(plaintext, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ct);
}

export async function vapidHeaders(endpoint, vapid, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const header = b64uEnc(te.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64uEnc(te.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 12 * 3600, sub: vapid.subject })));
  const key = await crypto.subtle.importKey('jwk', vapid.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, te.encode(`${header}.${claims}`)));
  return { Authorization: `vapid t=${header}.${claims}.${b64uEnc(sig)}, k=${vapid.publicKey}` };
}

export async function sendPush(sub, payload, vapid) {
  const body = await encryptPayload(sub, te.encode(JSON.stringify(payload)));
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {
      ...(await vapidHeaders(sub.endpoint, vapid)),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '3600',
      Urgency: 'high',
    },
    body,
  });
  return { status: res.status };
}

// ---------- HTTP и cron ----------
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const devKey = (id) => `dev:${id}`;
const IDX = 'idx';

// Список устройств хранится одним ключом: KV.list на бесплатном тарифе ограничен 1000 в сутки, а cron идёт раз в минуту.
async function readIndex(env) {
  const raw = await env.KV.get(IDX);
  if (raw) {
    try { return JSON.parse(raw); } catch { /* пересоберём ниже */ }
  }
  const ids = [];
  let cursor;
  do {
    const page = await env.KV.list({ prefix: 'dev:', cursor });
    for (const { name } of page.keys) ids.push(name.slice(4));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  await env.KV.put(IDX, JSON.stringify(ids));
  return ids;
}

async function updateIndex(env, id, present) {
  const ids = await readIndex(env);
  const has = ids.includes(id);
  if (present === has) return;
  await env.KV.put(IDX, JSON.stringify(present ? [...ids, id] : ids.filter((x) => x !== id)));
}

async function readJson(request) {
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return null;
    return JSON.parse(text);
  } catch { return null; }
}

// Отметить отправленное, перечитав актуальное состояние (параллельный /sync не должен затираться).
async function markSent(env, name, key) {
  const fresh = JSON.parse((await env.KV.get(name)) || 'null');
  if (!fresh || !fresh.reminders.some((r) => keyOf(r) === key)) return;
  if (!fresh.sent.includes(key)) fresh.sent.push(key);
  await env.KV.put(name, JSON.stringify(fresh));
}

async function handleFetch(request, env) {
  const { pathname } = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'GET' && pathname === '/vapid') return json({ publicKey: env.VAPID_PUBLIC });
  if (request.method === 'GET' && pathname === '/health') return json({ ok: true });
  if (request.method === 'POST' && pathname === '/sync') {
    const v = validateSync(await readJson(request));
    if (!v) return json({ error: 'bad request' }, 400);
    const raw = await env.KV.get(devKey(v.deviceId));
    const next = JSON.stringify(mergeSync(JSON.parse(raw || 'null'), v));
    if (next !== raw) await env.KV.put(devKey(v.deviceId), next); // без лишних записей в KV
    await updateIndex(env, v.deviceId, true);
    return json({ ok: true });
  }
  if (request.method === 'POST' && pathname === '/unsubscribe') {
    const b = await readJson(request);
    if (b && typeof b.deviceId === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(b.deviceId)) { await env.KV.delete(devKey(b.deviceId)); await updateIndex(env, b.deviceId, false); }
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

async function handleScheduled(env) {
  const vapid = { publicKey: env.VAPID_PUBLIC, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK), subject: env.VAPID_SUBJECT };
  const now = Date.now();
  for (const id of await readIndex(env)) {
    const name = devKey(id);
    try {
      const device = JSON.parse((await env.KV.get(name)) || 'null');
      if (!device || !device.sub) continue;
      for (const due of selectDue(device, now)) {
        const { status } = await sendPush(device.sub, { title: 'Напоминание', body: due.text, tag: due.id }, vapid);
        if (status === 404 || status === 410) { await env.KV.delete(name); await updateIndex(env, id, false); break; }
        if (status >= 200 && status < 300) await markSent(env, name, due.key);
        else console.error('push failed', status);
      }
    } catch {
      /* сбой одного устройства не должен мешать остальным */
    }
  }
}

export default {
  fetch: (request, env) => handleFetch(request, env),
  scheduled: (event, env, ctx) => {
    const p = handleScheduled(env);
    if (ctx && ctx.waitUntil) ctx.waitUntil(p);
    return p;
  },
};
