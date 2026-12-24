// Kits' changes to the rail's order: each is a list `rail` reads back the same, a rule keeps its place when two buttons
// trade places, and a kit switched off keeps its place for when it is switched on.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseConfig } from '@marxy/theme';
import { fullOrder, movedCount, moveKit, placeKit, placesOf, railToml, ruleAbove, tidy, toggleOnRail, toggleRule } from './arrange.ts';
import { kitOf } from './registry.ts';

const own = fullOrder(null);
const all = (): boolean => true;
const notesOff = (id: string): boolean => id !== 'notes';
const readBack = (order: readonly string[]): readonly string[] | null => parseConfig(new TextEncoder().encode(`rail = ${railToml(order)}\n`)).config.rail;

test('the table\'s own order, rules and the kit switched off included', () => {
  assert.equal(own.join(' '), 'places - metadata outline links - search transforms - export versions - notes');
});

test('a written order reads back as it was written', () => {
  assert.deepEqual(readBack(own), own);
  const moved = moveKit(own, 'search', -1, notesOff)!;
  assert.deepEqual(readBack(moved), moved);
});

test('moving trades places with the next button shown; the rules stay where they were', () => {
  assert.equal(moveKit(own, 'search', -1, all)!.join(' '), 'places - metadata outline search - links transforms - export versions - notes');
  assert.equal(moveKit(own, 'places', 1, all)!.join(' '), 'metadata - places outline links - search transforms - export versions - notes');
  assert.equal(moveKit(own, 'places', -1, all), null, 'already at the top');
  assert.equal(moveKit(own, 'versions', 1, notesOff), null, 'Notes is off, so Versions is already last');
  assert.equal(moveKit(own, 'nothing', 1, all), null);
});

test('a kit switched off is stepped over and keeps its place', () => {
  const order = ['places', 'notes', 'outline'];
  assert.deepEqual(moveKit(order, 'outline', -1, notesOff), ['outline', 'notes', 'places']);
});

test('a drag puts a kit before another, or at the end', () => {
  assert.equal(placeKit(own, 'versions', 'places').join(' '), 'versions places - metadata outline links - search transforms - export - notes');
  assert.equal(placeKit(['a', 'b', 'c'], 'a', null).join(' '), 'b c a');
  assert.equal(placeKit(['a', '-', 'b'], 'a', null).join(' '), 'b a', 'the rule left at the top goes');
});

test('a rule above a kit comes and goes; none is left at an end or doubled', () => {
  assert.equal(toggleRule(own, 'outline').join(' '), 'places - metadata - outline links - search transforms - export versions - notes');
  assert.equal(toggleRule(own, 'metadata').join(' '), 'places metadata outline links - search transforms - export versions - notes');
  assert.equal(toggleRule(own, 'places').join(' '), own.join(' '), 'no rule above the first');
  assert.deepEqual(tidy(['-', 'a', '-', '-', 'b', '-']), ['a', '-', 'b']);
});

test('a rule is drawn above a kit only with a button shown before it', () => {
  assert.equal(ruleAbove(own, 'metadata', all), true);
  assert.equal(ruleAbove(own, 'outline', all), false);
  assert.equal(ruleAbove(['notes', '-', 'places'], 'places', notesOff), false, 'the only button before the rule is off');
});

test('off the rail takes it out; back on puts it last in the last group shown', () => {
  const off = toggleOnRail(own, 'places', notesOff);
  assert.equal(off.join(' '), 'metadata outline links - search transforms - export versions - notes');
  assert.equal(toggleOnRail(off, 'places', notesOff).join(' '), 'metadata outline links - search transforms - export versions places - notes', 'not behind Notes, which is off');
  assert.equal(toggleOnRail(off, 'places', all).at(-1), 'places', 'Notes on: after it');
  assert.deepEqual(toggleOnRail([], 'places', all), ['places']);
});

test('the places a kit takes: the rail, the drawer, a page of its own, the Side', () => {
  const marks = (id: Parameters<typeof kitOf>[0]): string => [...placesOf(kitOf(id))].join('');
  assert.equal(marks('places'), 'RD');
  assert.equal(marks('versions'), 'RDP');
  assert.equal(marks('look'), 'RDS');
  assert.equal(marks('clip'), 'D');
  assert.equal(marks('kits'), 'D');
});

test('how many buttons a rail moved from Marxy\'s order: a trade is two, a rule alone none, one left off one', () => {
  assert.equal(movedCount(null, notesOff), 0);
  assert.equal(movedCount(own, notesOff), 0);
  assert.equal(movedCount(moveKit(own, 'search', -1, notesOff), notesOff), 2);
  assert.equal(movedCount(toggleRule(own, 'outline'), notesOff), 0);
  assert.equal(movedCount(toggleOnRail(own, 'versions', notesOff), notesOff), 1);
  assert.equal(movedCount(['places', 'metadata'], notesOff), 6, 'six buttons left off');
});
