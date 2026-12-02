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
