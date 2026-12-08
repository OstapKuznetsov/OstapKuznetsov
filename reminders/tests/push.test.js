import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlBase64ToUint8Array, buildSyncBody, getSettings, scheduleSync, flushSync } from '../js/push.js';

const fake = () => { const m = {}; return { getItem: (k) => m[k] ?? null, setItem: (k, v) => { m[k] = v; } }; };

test('urlBase64ToUint8Array decodes base64url', () => {
  assert.deepEqual([...urlBase64ToUint8Array('AQAB')], [1, 0, 1]);
});

test('buildSyncBody includes only undone future reminders', () => {
  const now = new Date(2026, 11, 8, 12, 0).getTime();
  const list = [
    { id: 'a', text: 'ok', date: '2026-12-09', time: '10:00', done: false, createdAt: 1 },
    { id: 'b', text: 'done', date: '2026-12-09', time: null, done: true, createdAt: 2 },
    { id: 'c', text: 'past', date: '2026-12-01', time: null, done: false, createdAt: 3 },
  ];
  const body = buildSyncBody('dev-1234567890abcdef', { endpoint: 'https://x' }, list, now);
  assert.deepEqual(body.reminders.map((r) => r.id), ['a']);
  assert.equal(body.deviceId, 'dev-1234567890abcdef');
  assert.equal(body.sub.endpoint, 'https://x');
});

test('getSettings returns the same deviceId on repeated calls', () => {
  const s = fake();
  const a = getSettings(s), b = getSettings(s);
  assert.equal(a.deviceId, b.deviceId);
  assert.match(a.deviceId, /^[A-Za-z0-9-]{16,64}$/);
  assert.equal(a.workerUrl, null);
});

function stubBrowser(posts) {
  const store = { 'reminders.push.v1': JSON.stringify({ deviceId: 'dev-1234567890abcdef', workerUrl: 'https://w.example' }) };
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
  globalThis.Notification = { permission: 'granted' };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker: { ready: Promise.resolve({ pushManager: { getSubscription: async () => ({ toJSON: () => ({ endpoint: 'https://e' }) }) } }) } } });
  globalThis.fetch = async (u, o) => { posts.push({ u, body: JSON.parse(o.body) }); return { ok: true }; };
}
const LIST = [{ id: 'a', text: 't', date: '2999-01-01', time: null, done: false, createdAt: 1 }];

test('flushSync sends the pending sync immediately and the debounce does not send again', async () => {
  const posts = []; stubBrowser(posts);
  scheduleSync(LIST);
  await flushSync(LIST);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].u, 'https://w.example/sync');
  await new Promise((r) => setTimeout(r, 1200));
  assert.equal(posts.length, 1);
});

test('flushSync does nothing when no sync is pending', async () => {
  const posts = []; stubBrowser(posts);
  await flushSync(LIST);
  assert.equal(posts.length, 0);
});
