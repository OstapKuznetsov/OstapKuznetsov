import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encryptPayload, vapidHeaders } from '../worker/worker.js';

const { subtle } = globalThis.crypto;
const enc = new TextEncoder(), dec = new TextDecoder();
const b64u = (u8) => Buffer.from(u8).toString('base64url');
const cat = (...a) => Uint8Array.from(a.flatMap((x) => [...x]));

async function hkdf(salt, ikm, info, len) {
  const k = await subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}

// Получатель: расшифровывает тело по RFC 8291 (независимая от кода Worker реализация)
async function decrypt(body, uaPrivate, uaPublic, auth) {
  const salt = body.slice(0, 16), idlen = body[20], asPublic = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
  const asKey = await subtle.importKey('raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const ecdh = new Uint8Array(await subtle.deriveBits({ name: 'ECDH', public: asKey }, uaPrivate, 256));
  const ikm = await hkdf(auth, ecdh, cat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const pt = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, ct));
  assert.equal(pt.at(-1), 2, 'last-record delimiter');
  return pt.slice(0, -1);
}

async function receiver() {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return { kp, pub, auth, sub: { endpoint: 'https://push.example/x', keys: { p256dh: b64u(pub), auth: b64u(auth) } } };
}

test('encryptPayload round-trips Cyrillic text for the receiver', async () => {
  const r = await receiver();
  const body = await encryptPayload(r.sub, enc.encode('Позвонить маме'));
  assert.equal(dec.decode(await decrypt(body, r.kp.privateKey, r.pub, r.auth)), 'Позвонить маме');
});

test('encryptPayload output differs between calls (fresh salt and key)', async () => {
  const r = await receiver();
  const a = await encryptPayload(r.sub, enc.encode('x')), b = await encryptPayload(r.sub, enc.encode('x'));
  assert.notDeepEqual(a, b);
});

test('vapidHeaders signs a verifiable ES256 JWT with aud and exp', async () => {
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publicKey = b64u(new Uint8Array(await subtle.exportKey('raw', kp.publicKey)));
  const privateJwk = await subtle.exportKey('jwk', kp.privateKey);
  const now = 1_800_000_000_000;
  const { Authorization } = await vapidHeaders('https://push.example/abc/def', { publicKey, privateJwk, subject: 'mailto:a@b.c' }, now);
  const m = /^vapid t=([^,]+), k=(.+)$/.exec(Authorization);
  assert.ok(m, Authorization);
  assert.equal(m[2], publicKey);
  const [h, c, s] = m[1].split('.');
  const claims = JSON.parse(Buffer.from(c, 'base64url').toString());
  assert.equal(claims.aud, 'https://push.example');
  assert.ok(claims.exp > now / 1000 && claims.exp <= now / 1000 + 43200);
  assert.equal(claims.sub, 'mailto:a@b.c');
  const ok = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, kp.publicKey, Buffer.from(s, 'base64url'), enc.encode(`${h}.${c}`));
  assert.equal(ok, true);
});
