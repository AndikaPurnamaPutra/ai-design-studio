import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_ADOPT, adoption } from '../src/main/adopt.ts';
import { bridgeAction } from '../src/bridge.ts';

const page = { id: '0:1', type: 'PAGE' };
const section = (id, parent) => ({ id, type: 'FRAME', parent: { id: parent, type: 'FRAME' } });
const pageFrame = { id: '1:1', type: 'FRAME', layoutMode: 'VERTICAL', parent: page };
pageFrame.children = [section('1:2', '1:1'), section('1:3', '1:1')];

test('a selected page hands over the page and its sections, and is marked as a page container', () => {
  const { frames, containers } = adoption([pageFrame], '0:1');
  assert.deepEqual(frames.map((frame) => frame.id), ['1:1', '1:2', '1:3']);
  assert.deepEqual(containers, ['1:1']);
});

test('a plain top-level frame is handed over alone', () => {
  const frame = { id: '2:1', type: 'FRAME', layoutMode: 'NONE', parent: page, children: [{ id: '2:2', type: 'TEXT' }] };
  assert.deepEqual(adoption([frame], '0:1'), { frames: [frame], containers: [] });
});

test('a filled or padded frame with frame children is one design, not a page', () => {
  const kids = (id) => [section(`${id}:2`, `${id}:1`), section(`${id}:3`, `${id}:1`)];
  const hero = { id: '5:1', type: 'FRAME', layoutMode: 'VERTICAL', parent: page, fills: [{ type: 'SOLID' }], paddingLeft: 16 };
  hero.children = kids(5);
  assert.deepEqual(adoption([hero], '0:1'), { frames: [hero], containers: [] });
  const padded = { id: '6:1', type: 'FRAME', layoutMode: 'VERTICAL', parent: page, fills: [], paddingTop: 24 };
  padded.children = kids(6);
  assert.deepEqual(adoption([padded], '0:1').containers, []);
  const hiddenFill = { id: '7:1', type: 'FRAME', layoutMode: 'VERTICAL', parent: page, fills: [{ type: 'SOLID', visible: false }] };
  hiddenFill.children = kids(7);
  assert.deepEqual(adoption([hiddenFill], '0:1').containers, ['7:1']);
});

test('empty, nested, non-frame and oversized selections are refused', () => {
  assert.throws(() => adoption([], '0:1'), /Select a frame/);
  assert.throws(() => adoption([section('1:2', '1:1')], '0:1'), /top-level/);
  assert.throws(() => adoption([{ id: '3:1', type: 'RECTANGLE', parent: page }], '0:1'), /Only frames/);
  assert.throws(() => adoption([{ ...pageFrame, parent: { id: '9:9', type: 'PAGE' } }], '0:1'), /connected page/);
  const big = { ...pageFrame, children: Array.from({ length: MAX_ADOPT }, (_, i) => section(`4:${i}`, '1:1')) };
  assert.throws(() => adoption([big], '0:1'), /fewer frames/);
});

test('the UI can only send a bare adopt action, with no node IDs from outside', () => {
  assert.ok(bridgeAction.safeParse({ type: 'bridge-adopt' }).success);
  assert.ok(!bridgeAction.safeParse({ type: 'bridge-adopt', ids: ['1:1'] }).success);
});

test('the selection message the plugin shows is bounded and strict', async () => {
  const { bridgeSelection } = await import('../src/bridge.ts');
  assert.equal(bridgeSelection.safeParse({ type: 'bridge-selection', count: 2, names: ['Hero', 'Pricing'], owned: 1 }).success, true);
  assert.equal(bridgeSelection.safeParse({ type: 'bridge-selection', count: 0, names: [], owned: 0, reason: 'Open the connected page first.' }).success, true);
  // At most three names of 80 characters, no unknown fields.
  assert.equal(bridgeSelection.safeParse({ type: 'bridge-selection', count: 4, names: ['a', 'b', 'c', 'd'], owned: 0 }).success, false);
  assert.equal(bridgeSelection.safeParse({ type: 'bridge-selection', count: 1, names: ['x'.repeat(81)], owned: 0 }).success, false);
  assert.equal(bridgeSelection.safeParse({ type: 'bridge-selection', count: 1, names: ['Hero'], owned: 0, id: '1:2' }).success, false);
});

test('a hand-over records only what it newly shared, and release lists are bounded', async () => {
  const { handOver, keepHanded } = await import('../src/main/adopt.ts');
  const names = new Map([['1:1', 'Page'], ['2:1', 'Hero']]);
  const plain = { id: '2:1', type: 'FRAME', layoutMode: 'NONE', parent: page };
  // A page container hands over itself and its sections; IDs the AI already owns are left out.
  const groups = handOver(adoption([pageFrame, plain], '0:1'), [pageFrame, plain], names, new Set(['1:3']), new Set());
  assert.deepEqual(groups, [{ id: '1:1', name: 'Page', ids: ['1:1', '1:2'], containers: ['1:1'] }, { id: '2:1', name: 'Hero', ids: ['2:1'], containers: [] }]);
  // Handing over an already owned frame again records nothing to take back.
  assert.deepEqual(handOver(adoption([plain], '0:1'), [plain], names, new Set(['2:1']), new Set()), []);
  // keepHanded drops IDs no longer owned (a replaced frame) and empty groups.
  assert.deepEqual(keepHanded(groups, new Set(['1:2'])), [{ id: '1:1', name: 'Page', ids: ['1:2'], containers: ['1:1'] }]);
  assert.ok(bridgeAction.safeParse({ type: 'bridge-release', ids: ['2:1'] }).success);
  assert.ok(!bridgeAction.safeParse({ type: 'bridge-release', ids: [] }).success);
  assert.ok(!bridgeAction.safeParse({ type: 'bridge-release', ids: ['x'.repeat(81)] }).success);
  assert.ok(!bridgeAction.safeParse({ type: 'bridge-release', ids: Array.from({ length: 101 }, (_, i) => `9:${i}`) }).success);
});
