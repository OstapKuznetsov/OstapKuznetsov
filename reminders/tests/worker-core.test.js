import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSync, mergeSync, selectDue } from '../worker/worker.js';

const ID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const b64u = (n) => Buffer.from(crypto.getRandomValues(new Uint8Array(n))).toString('base64url');
const SUB = () => ({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: b64u(65), auth: b64u(16) } });
const item = (id, fireAt, text = 't') => ({ id, text, fireAt });
const body = (extra = {}) => ({ deviceId: ID, sub: SUB(), reminders: [item('a', 1000)], ...extra });

test('validateSync accepts a correct body', () => {
  const v = validateSync(body());
  assert.equal(v.deviceId, ID);
  assert.equal(v.reminders.length, 1);
});

test('validateSync rejects malformed input', () => {
  assert.equal(validateSync(null), null);
  assert.equal(validateSync('str'), null);
  assert.equal(validateSync(body({ deviceId: 'x' })), null);
  assert.equal(validateSync(body({ reminders: Array.from({ length: 201 }, (_, i) => item('i' + i, 1)) })), null);
  assert.equal(validateSync(body({ reminders: [item('a', 'abc')] })), null);
  assert.equal(validateSync(body({ reminders: [{ id: 'a', text: 5, fireAt: 1 }] })), null);
});

test('validateSync truncates text to 1000 chars', () => {
  const v = validateSync(body({ reminders: [item('a', 1, 'я'.repeat(1500))] }));
  assert.equal(v.reminders[0].text.length, 1000);
});

test('mergeSync drops sent keys of deleted or rescheduled reminders, keeps unchanged', () => {
  const existing = { sub: null, reminders: [item('a', 1), item('b', 2)], sent: ['a:1', 'b:2'] };
  const m = mergeSync(existing, { sub: { endpoint: 'https://x' }, reminders: [item('a', 1), item('b', 99)] }, 0);
  assert.deepEqual(m.sent, ['a:1']);
  assert.equal(m.sub.endpoint, 'https://x');
  assert.equal(mergeSync(null, { sub: null, reminders: [] }, 0).sent.length, 0);
});

test('selectDue honours the 6h window, future, and already sent', () => {
  const now = 100 * 3600 * 1000;
  const dev = {
    sub: {}, sent: ['sent:' + (now - 1000)],
    reminders: [
      item('future', now + 1000), item('old', now - 7 * 3600 * 1000),
      item('sent', now - 1000), item('ok', now - 60 * 1000),
    ],
  };
  const due = selectDue(dev, now);
  assert.deepEqual(due.map((d) => d.id), ['ok']);
  assert.equal(due[0].key, 'ok:' + (now - 60 * 1000));
});

test('validateSync rejects unsafe or malformed subscriptions', () => {
  const bad = [
    { endpoint: 'https://evil.example/x', keys: SUB().keys },
    { endpoint: 'http://web.push.apple.com/x', keys: SUB().keys },
    [], 'str',
    { endpoint: 'https://web.push.apple.com/x' },
    { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: b64u(10), auth: b64u(16) } },
    { endpoint: 'https://web.push.apple.com/x', keys: { p256dh: b64u(65), auth: b64u(3) } },
  ];
  for (const sub of bad) assert.equal(validateSync(body({ sub })), null, JSON.stringify(sub));
});

test('validateSync accepts known push services and stores only endpoint and keys', () => {
  for (const host of ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns2-par02p.notify.windows.com']) {
    const sub = { ...SUB(), endpoint: `https://${host}/p`, expirationTime: null, extra: 1 };
    const v = validateSync(body({ sub }));
    assert.deepEqual(Object.keys(v.sub).sort(), ['endpoint', 'keys'], host);
  }
});

test('mergeSync pre-marks a NEW already-due reminder as sent but keeps a known due one unsent', () => {
  const now = 1_000_000;
  const existing = { sub: null, reminders: [item('known', now - 60000)], sent: [] };
  const m = mergeSync(existing, { sub: null, reminders: [item('known', now - 60000), item('fresh', now - 30000), item('future', now + 1000)] }, now);
  assert.deepEqual(m.sent, ['fresh:' + (now - 30000)]);
  assert.deepEqual(selectDue(m, now).map((d) => d.id), ['known']);
});
