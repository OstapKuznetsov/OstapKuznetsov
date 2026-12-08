import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSync, mergeSync, selectDue } from '../worker/worker.js';

const ID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const item = (id, fireAt, text = 't') => ({ id, text, fireAt });
const body = (extra = {}) => ({ deviceId: ID, sub: { endpoint: 'https://x' }, reminders: [item('a', 1000)], ...extra });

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
  const m = mergeSync(existing, { sub: { endpoint: 'https://x' }, reminders: [item('a', 1), item('b', 99)] });
  assert.deepEqual(m.sent, ['a:1']);
  assert.equal(m.sub.endpoint, 'https://x');
  assert.equal(mergeSync(null, { sub: null, reminders: [] }).sent.length, 0);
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
