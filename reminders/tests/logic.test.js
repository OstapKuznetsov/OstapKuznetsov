import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  todayStr, addDays, bucketOf, groupReminders, badgeCount,
  createReminder, updateReminder, toggleDone, removeReminder, insertReminder,
  normalizeTime, fireAt, syncItems, removeDone,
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

test('normalizeTime accepts HH:MM only', () => {
  assert.equal(normalizeTime('18:30'), '18:30');
  assert.equal(normalizeTime('25:99'), null);
  assert.equal(normalizeTime('abc'), null);
  assert.equal(normalizeTime('9:05'), null);
});

test('createReminder drops time without a date, keeps it with a date', () => {
  assert.equal(createReminder({ text: 'a', date: null, time: '10:00' }, 'a', 0).time, null);
  assert.equal(createReminder({ text: 'a', date: '2026-12-09', time: '10:00' }, 'a', 0).time, '10:00');
});

test('updateReminder clears time when date is cleared', () => {
  const list = [R('a', '2026-12-09', { time: '10:00' })];
  assert.equal(updateReminder(list, 'a', { date: null })[0].time, null);
});

test('fireAt is the local moment; default 09:00; null without date', () => {
  assert.equal(fireAt(R('a', '2026-12-09', { time: '18:30' })), new Date(2026, 11, 9, 18, 30).getTime());
  assert.equal(fireAt(R('a', '2026-12-09')), new Date(2026, 11, 9, 9, 0).getTime());
  assert.equal(fireAt(R('a', null)), null);
});

test('syncItems skips done, undated and past; sorts by fireAt', () => {
  const now = new Date(2026, 11, 8, 12, 0).getTime();
  const list = [
    R('late', '2026-12-10'), R('soon', '2026-12-09', { time: '08:00' }),
    R('done', '2026-12-09', { done: true }), R('nodate', null), R('past', '2026-12-07'),
  ];
  assert.deepEqual(syncItems(list, now).map((x) => x.id), ['soon', 'late']);
  assert.deepEqual(Object.keys(syncItems(list, now)[0]).sort(), ['fireAt', 'id', 'text']);
});

test('groupReminders puts 08:00 before a no-time reminder on the same day', () => {
  const g = groupReminders([R('n', '2026-12-09', { createdAt: 1 }), R('e', '2026-12-09', { time: '08:00', createdAt: 2 })], NOW);
  assert.deepEqual(g.tomorrow.map((r) => r.id), ['e', 'n']);
});

test('old records without a time field still work', () => {
  const old = { id: 'o', text: 'x', date: '2026-12-09', done: false, createdAt: 1 };
  assert.equal(fireAt(old), new Date(2026, 11, 9, 9, 0).getTime());
  assert.equal(bucketOf(old, NOW), 'tomorrow');
});

test('syncItems keeps a reminder that became due within the last 6h (so a sync cannot drop it)', () => {
  const now = new Date(2026, 11, 8, 10, 3).getTime();
  const list = [R('due', '2026-12-08', { time: '10:00' }), R('old', '2026-12-08', { time: '03:00' })];
  assert.deepEqual(syncItems(list, now).map((x) => x.id), ['old', 'due'].filter((id) => id === 'due'));
});

test('removeDone drops only done reminders and returns what was removed', () => {
  const list = [R('a', null), R('b', null, { done: true }), R('c', '2026-12-09', { done: true })];
  const r = removeDone(list);
  assert.deepEqual(r.list.map((x) => x.id), ['a']);
  assert.deepEqual(r.removed.map((x) => x.id), ['b', 'c']);
  assert.equal(list.length, 3);
});
