import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDoubleTap, createDoubleTap, classifySwipe } from '../js/gestures.js';

const tap = (t, x = 100, y = 100) => ({ t, x, y });

test('isDoubleTap is false without a previous tap', () => {
  assert.equal(isDoubleTap(null, tap(0)), false);
});

test('isDoubleTap is true within 300ms and 30px', () => {
  assert.equal(isDoubleTap(tap(0), tap(200, 110, 105)), true);
});

test('isDoubleTap is false after 400ms', () => {
  assert.equal(isDoubleTap(tap(0), tap(400)), false);
});

test('isDoubleTap is false when taps are 50px apart', () => {
  assert.equal(isDoubleTap(tap(0), tap(200, 150, 100)), false);
});

test('three quick taps fire once; two more are needed for a second fire', () => {
  let n = 0;
  const h = createDoubleTap(() => { n++; });
  h(tap(0)); h(tap(100)); h(tap(200));
  assert.equal(n, 1);
  h(tap(300));
  assert.equal(n, 2);
});

test('classifySwipe: long horizontal moves are swipes in the right direction', () => {
  assert.equal(classifySwipe({ x: 200, y: 100 }, { x: 100, y: 110 }), 'left');
  assert.equal(classifySwipe({ x: 100, y: 100 }, { x: 200, y: 90 }), 'right');
});

test('classifySwipe: short, vertical or diagonal moves are not swipes', () => {
  assert.equal(classifySwipe({ x: 100, y: 100 }, { x: 140, y: 100 }), null);
  assert.equal(classifySwipe({ x: 100, y: 100 }, { x: 110, y: 260 }), null);
  assert.equal(classifySwipe({ x: 100, y: 100 }, { x: 200, y: 200 }), null);
});
