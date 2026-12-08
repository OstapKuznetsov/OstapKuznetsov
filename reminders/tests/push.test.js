import { test } from 'node:test';
import assert from 'node:assert/strict';
import { urlBase64ToUint8Array, buildSyncBody, getSettings } from '../js/push.js';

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
