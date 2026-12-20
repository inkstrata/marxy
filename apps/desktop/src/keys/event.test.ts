import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composing, mayAct } from './event.ts';

const press = (over: Partial<Parameters<typeof mayAct>[0]> = {}) => ({ repeat: false, ctrlKey: false, altKey: false, metaKey: false, ...over });

test('a first press acts, and a repeat does not unless the action repeats', () => {
  assert.equal(mayAct(press()), true);
  assert.equal(mayAct(press({ repeat: true })), false);
  assert.equal(mayAct(press({ repeat: true }), { repeats: true }), true);
});

test('a bare key does not act under Ctrl, Alt or Meta, a chord handler says so', () => {
  for (const mod of ['ctrlKey', 'altKey', 'metaKey'] as const) {
    assert.equal(mayAct(press({ [mod]: true })), false);
    assert.equal(mayAct(press({ [mod]: true }), { modifiers: true }), true);
  }
});

test('a held chord still does not act unless it repeats', () => {
  assert.equal(mayAct(press({ ctrlKey: true, repeat: true }), { modifiers: true }), false);
});

test('a key of an IME composition is the input method\'s, also the one WebKit sends as keyCode 229', () => {
  assert.equal(composing({ isComposing: true, keyCode: 13 }), true);
  assert.equal(composing({ isComposing: false, keyCode: 229 }), true);
  assert.equal(composing({ isComposing: false, keyCode: 13 }), false);
});
