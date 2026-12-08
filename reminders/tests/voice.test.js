import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSupported, listen } from '../js/voice.js';

class FakeRec {
  start() { FakeRec.last = this; }
  stop() { this.onend && this.onend(); }
}
const results = (...parts) => ({ results: parts.map((t) => [{ transcript: t }]) });

test('isSupported is false when no recognition class exists', () => {
  assert.equal(isSupported({}), false);
});

test('isSupported is true with webkitSpeechRecognition', () => {
  assert.equal(isSupported({ webkitSpeechRecognition: FakeRec }), true);
});

test('listen passes the cumulative transcript to onText and uses ru-RU', () => {
  const got = [];
  listen({ onText: (t) => got.push(t), onEnd() {}, onError() {} }, FakeRec);
  assert.equal(FakeRec.last.lang, 'ru-RU');
  FakeRec.last.onresult(results('купить', ' молоко'));
  assert.equal(got.at(-1), 'купить молоко');
});

test('listen reports recognition errors via onError', () => {
  let err = null;
  listen({ onText() {}, onEnd() {}, onError: (e) => { err = e; } }, FakeRec);
  FakeRec.last.onerror({ error: 'not-allowed' });
  assert.equal(err, 'not-allowed');
});

test('listen with no recognition class reports unsupported and does not throw', () => {
  let err = null;
  const h = listen({ onText() {}, onEnd() {}, onError: (e) => { err = e; } }, null);
  assert.equal(err, 'unsupported');
  assert.doesNotThrow(() => h.stop());
});
