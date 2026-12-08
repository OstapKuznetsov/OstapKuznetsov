import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/worker.js';

const { subtle } = globalThis.crypto;
const b64u = (u8) => Buffer.from(u8).toString('base64url');
const ID1 = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', ID2 = 'b1b2c3d4-e5f6-7890-abcd-ef1234567890';

const makeKV = () => {
  const m = new Map();
  return {
    m,
    get: async (k) => (m.has(k) ? m.get(k) : null),
    put: async (k, v) => { m.set(k, v); },
    delete: async (k) => { m.delete(k); },
    list: async ({ prefix }) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  };
};

async function makeSub(endpoint) {
  const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  return { endpoint, keys: { p256dh: b64u(pub), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) } };
}

let env, calls, statusFor;
beforeEach(async () => {
  const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  env = {
    KV: makeKV(),
    VAPID_PUBLIC: b64u(new Uint8Array(await subtle.exportKey('raw', kp.publicKey))),
    VAPID_PRIVATE_JWK: JSON.stringify(await subtle.exportKey('jwk', kp.privateKey)),
    VAPID_SUBJECT: 'mailto:a@b.c',
  };
  calls = []; statusFor = () => 201;
  globalThis.fetch = async (url) => { calls.push(String(url)); return new Response(null, { status: statusFor(String(url)) }); };
});

const post = (path, body) => worker.fetch(new Request('https://w.dev' + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), env);
const dueDevice = async (id, endpoint) => ({ sub: await makeSub(endpoint), reminders: [{ id: 'r', text: 'Тест', fireAt: Date.now() - 60000 }], sent: [] });

test('GET /vapid returns the public key with CORS', async () => {
  const res = await worker.fetch(new Request('https://w.dev/vapid'), env);
  assert.equal((await res.json()).publicKey, env.VAPID_PUBLIC);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
});

test('OPTIONS answers CORS preflight', async () => {
  const res = await worker.fetch(new Request('https://w.dev/sync', { method: 'OPTIONS' }), env);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
  assert.ok(res.status < 300);
});

test('POST /sync: bad JSON → 400; valid → 200 and stored', async () => {
  assert.equal((await post('/sync', '{bad')).status, 400);
  assert.equal((await post('/sync', { deviceId: 'x', reminders: [] })).status, 400);
  const res = await post('/sync', { deviceId: ID1, sub: null, reminders: [{ id: 'a', text: 't', fireAt: 1 }] });
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(env.KV.m.get('dev:' + ID1)).reminders.length, 1);
});

test('POST /unsubscribe removes the device', async () => {
  await post('/sync', { deviceId: ID1, sub: null, reminders: [] });
  await post('/unsubscribe', { deviceId: ID1 });
  assert.equal(env.KV.m.has('dev:' + ID1), false);
});

test('scheduled sends one push and is idempotent', async () => {
  env.KV.m.set('dev:' + ID1, JSON.stringify(await dueDevice(ID1, 'https://push.example/1')));
  await worker.scheduled({}, env);
  assert.equal(calls.length, 1);
  await worker.scheduled({}, env);
  assert.equal(calls.length, 1);
});

test('scheduled deletes a device whose push endpoint answers 410', async () => {
  statusFor = () => 410;
  env.KV.m.set('dev:' + ID1, JSON.stringify(await dueDevice(ID1, 'https://push.example/gone')));
  await worker.scheduled({}, env);
  assert.equal(env.KV.m.has('dev:' + ID1), false);
});

test('one failing device does not block the next', async () => {
  const boom = await dueDevice(ID1, 'https://push.example/boom');
  boom.sub.keys.p256dh = 'not-a-key'; // шифрование упадёт
  env.KV.m.set('dev:' + ID1, JSON.stringify(boom));
  env.KV.m.set('dev:' + ID2, JSON.stringify(await dueDevice(ID2, 'https://push.example/ok')));
  await worker.scheduled({}, env);
  assert.deepEqual(calls, ['https://push.example/ok']);
});
