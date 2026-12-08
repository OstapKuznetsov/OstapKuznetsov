import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  todayStr, addDays, bucketOf, groupReminders, badgeCount,
  createReminder, updateReminder, toggleDone, removeReminder, insertReminder,
} from '../js/logic.js';

const NOW = new Date(2026, 11, 8, 12, 0); // 8 дек 2026, локально
const R = (id, date, extra = {}) => ({ id, text: id, date, done: false, createdAt: 1, ...extra });

test('todayStr uses local date, not UTC (00:30 local)', () => {
  assert.equal(todayStr(new Date(2026, 11, 8, 0, 30)), '2026-12-08');
});

test('addDays crosses year boundary', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('bucketOf classifies by date', () => {
  assert.equal(bucketOf(R('a', '2026-12-07'), NOW), 'overdue');
  assert.equal(bucketOf(R('a', '2026-12-08'), NOW), 'today');
  assert.equal(bucketOf(R('a', '2026-12-09'), NOW), 'tomorrow');
  assert.equal(bucketOf(R('a', '2026-12-11'), NOW), 'later');
  assert.equal(bucketOf(R('a', null), NOW), 'nodate');
  assert.equal(bucketOf(R('a', '2026-12-07', { done: true }), NOW), 'done');
});

test('createReminder rejects blank text', () => {
  assert.equal(createReminder({ text: '   ', date: null }, 'a', 0), null);
});

test('createReminder trims text and keeps date null when not chosen', () => {
  const r = createReminder({ text: ' Позвонить ', date: null }, 'a', 5);
  assert.equal(r.text, 'Позвонить');
  assert.equal(r.date, null);
  assert.equal(r.done, false);
  assert.equal(r.createdAt, 5);
});

test('groupReminders orders dated by date then createdAt, done newest first', () => {
  const g = groupReminders([
    R('late2', '2026-12-20'), R('late1', '2026-12-15'),
    R('d1', null, { done: true, createdAt: 1 }), R('d2', null, { done: true, createdAt: 9 }),
  ], NOW);
  assert.deepEqual(g.later.map((r) => r.id), ['late1', 'late2']);
  assert.deepEqual(g.done.map((r) => r.id), ['d2', 'd1']);
  assert.deepEqual(g.today, []);
});

test('badgeCount counts overdue and today, ignores done/later/nodate', () => {
  const list = [R('a', '2026-12-07'), R('b', '2026-12-08'), R('c', '2026-12-08', { done: true }), R('d', '2026-12-09'), R('e', null)];
  assert.equal(badgeCount(list, NOW), 2);
});

test('update, toggle, remove return new lists', () => {
  const list = [R('a', null)];
  assert.equal(updateReminder(list, 'a', { text: 'x', date: '2026-12-09' })[0].date, '2026-12-09');
  assert.equal(toggleDone(list, 'a')[0].done, true);
  assert.equal(removeReminder(list, 'a').length, 0);
  assert.equal(list[0].done, false);
});

test('insertReminder twice with same id keeps one', () => {
  const r = R('a', null);
  assert.equal(insertReminder(insertReminder([], r), r).length, 1);
});
