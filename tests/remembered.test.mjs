import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_REMEMBERED, keepRemembered } from '../src/main/remembered.ts';

const loose = (n) => Array.from({ length: n }, (_, i) => ({ id: `v${i}`, name: `Variant ${i}` }));

test('keeps a page and its sections built early, even after many later variants', () => {
  const page = { id: 'p', name: 'Landing — page', container: true };
  const sections = [{ id: 's1', name: 'Hero', inPage: true }, { id: 's2', name: 'Courts', inPage: true }];
  const items = [page, ...sections, ...loose(400)];
  const kept = keepRemembered(items);
  assert.equal(kept.length, MAX_REMEMBERED);
  assert.deepEqual(kept.slice(0, 3), [page, ...sections]);
  assert.equal(kept.at(-1).id, 'v399', 'the newest loose variants fill the rest');
  assert.ok(!kept.some((item) => item.id === 'v0'), 'the oldest loose variants are dropped');
});

test('keeps everything under the limit, in the original order', () => {
  const items = [...loose(3), { id: 'p', name: 'Page', container: true }];
  assert.deepEqual(keepRemembered(items), items);
});

test('never exceeds the limit, even with only pinned frames', () => {
  const pinned = Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, name: `S${i}`, inPage: true }));
  const kept = keepRemembered([...loose(5), ...pinned], 4);
  assert.deepEqual(kept.map((item) => item.id), ['s6', 's7', 's8', 's9']);
});
