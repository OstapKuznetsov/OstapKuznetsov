import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyboardInset } from '../js/viewport.js';

test('keyboardInset is 0 without a keyboard', () => {
  assert.equal(keyboardInset(844, 844, 0), 0);
});

test('keyboardInset is the height the keyboard covers', () => {
  assert.equal(keyboardInset(844, 520, 0), 324);
});

test('keyboardInset accounts for the visual viewport being scrolled down', () => {
  assert.equal(keyboardInset(844, 520, 100), 224);
});

test('keyboardInset never goes negative and ignores tiny browser-bar jitter', () => {
  assert.equal(keyboardInset(800, 810, 0), 0);
  assert.equal(keyboardInset(844, 830, 0), 0);
});
