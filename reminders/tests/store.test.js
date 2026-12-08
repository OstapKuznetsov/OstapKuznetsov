import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load, save } from '../js/store.js';

const fake = (initial) => {
  let v = initial;
  return { getItem: () => v, setItem: (_k, x) => { v = x; } };
};

test('load returns [] for corrupt JSON', () => {
  assert.deepEqual(load(fake('{bad')), []);
});

test('load returns [] when stored value is not an array', () => {
  assert.deepEqual(load(fake('{"a":1}')), []);
});

test('load returns [] when nothing is stored', () => {
  assert.deepEqual(load(fake(null)), []);
});

test('save then load round-trips', () => {
  const s = fake(null);
  const list = [{ id: 'a', text: 'x', date: null, done: false, createdAt: 1 }];
  save(list, s);
  assert.deepEqual(load(s), list);
});

test('load drops non-object and text-less entries instead of crashing later', () => {
  const good = { id: 'a', text: 'x', date: null, done: false, createdAt: 1 };
  assert.deepEqual(load(fake(JSON.stringify([null, 1, 'z', { id: 'b' }, good]))), [good]);
});

test('load returns [] when reading storage itself throws', () => {
  assert.deepEqual(load({ getItem() { throw new Error('SecurityError'); } }), []);
});
