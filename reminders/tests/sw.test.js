import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function loadSw() {
  const handlers = {}, shown = [], focused = [], opened = [];
  const self = {
    addEventListener: (type, fn) => { handlers[type] = fn; },
    registration: { showNotification: async (title, opts) => { shown.push({ title, opts }); } },
    clients: {
      matchAll: async () => [{ focus: async () => { focused.push(1); } }],
      openWindow: async (u) => { opened.push(u); },
    },
    skipWaiting() {}, location: { origin: 'http://x' },
  };
  vm.runInNewContext(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), { self, caches: {}, fetch: () => {}, URL, location: self.location });
  return { handlers, shown, focused, opened };
}

test('push event shows a notification with title, body and tag', async () => {
  const { handlers, shown } = loadSw();
  let p;
  handlers.push({ data: { json: () => ({ title: 'Напоминание', body: 'Позвонить маме', tag: 'r1' }) }, waitUntil: (x) => { p = x; } });
  await p;
  assert.equal(shown.length, 1);
  assert.equal(shown[0].title, 'Напоминание');
  assert.equal(shown[0].opts.body, 'Позвонить маме');
  assert.equal(shown[0].opts.tag, 'r1');
});

test('push event without JSON data still shows a notification', async () => {
  const { handlers, shown } = loadSw();
  let p;
  handlers.push({ data: { json: () => { throw new Error('x'); }, text: () => 'просто текст' }, waitUntil: (x) => { p = x; } });
  await p;
  assert.equal(shown[0].opts.body, 'просто текст');
});

test('notificationclick closes the notification and focuses the app', async () => {
  const { handlers, focused } = loadSw();
  let closed = false, p;
  handlers.notificationclick({ notification: { close: () => { closed = true; } }, waitUntil: (x) => { p = x; } });
  await p;
  assert.equal(closed, true);
  assert.equal(focused.length, 1);
});
