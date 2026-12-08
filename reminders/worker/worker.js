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

async function readJson(request) {
  try { return await request.json(); } catch { return null; }
}

async function handleFetch(request, env) {
  const { pathname } = new URL(request.url);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (request.method === 'GET' && pathname === '/vapid') return json({ publicKey: env.VAPID_PUBLIC });
  if (request.method === 'GET' && pathname === '/health') return json({ ok: true });
  if (request.method === 'POST' && pathname === '/sync') {
    const v = validateSync(await readJson(request));
    if (!v) return json({ error: 'bad request' }, 400);
    const existing = JSON.parse((await env.KV.get(devKey(v.deviceId))) || 'null');
    await env.KV.put(devKey(v.deviceId), JSON.stringify(mergeSync(existing, v)));
    return json({ ok: true });
  }
  if (request.method === 'POST' && pathname === '/unsubscribe') {
    const b = await readJson(request);
    if (b && typeof b.deviceId === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(b.deviceId)) await env.KV.delete(devKey(b.deviceId));
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

async function handleScheduled(env) {
  const vapid = { publicKey: env.VAPID_PUBLIC, privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK), subject: env.VAPID_SUBJECT };
  const now = Date.now();
  let cursor;
  do {
    const page = await env.KV.list({ prefix: 'dev:', cursor });
    for (const { name } of page.keys) {
      try {
        const device = JSON.parse((await env.KV.get(name)) || 'null');
        if (!device || !device.sub) continue;
        let changed = false;
        for (const due of selectDue(device, now)) {
          const { status } = await sendPush(device.sub, { title: 'Напоминание', body: due.text, tag: due.id }, vapid);
          if (status === 404 || status === 410) { await env.KV.delete(name); changed = false; break; }
          if (status >= 200 && status < 300) { device.sent.push(due.key); changed = true; }
        }
        if (changed) await env.KV.put(name, JSON.stringify(device));
      } catch {
        /* сбой одного устройства не должен мешать остальным */
      }
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
}

export default {
  fetch: (request, env) => handleFetch(request, env),
  scheduled: (event, env, ctx) => {
    const p = handleScheduled(env);
    if (ctx && ctx.waitUntil) ctx.waitUntil(p);
    return p;
  },
};
