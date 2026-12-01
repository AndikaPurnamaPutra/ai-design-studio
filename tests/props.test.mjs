import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileBlueprint } from '../mcp/blueprint.ts';

const font = { font: { family: 'Inter', style: 'Regular' }, fontSize: 14, lineHeight: 18, color: 'ink' };
const bp = (children, components) => ({ version: 1, name: 'P', palette: { ink: '#000000', paper: '#FFFFFF' }, ...(components ? { components } : {}), root: { kind: 'stack', width: 600, fill: 'paper', children } });

test('rotate and strokeOpacity compile', () => {
  const [tag, card] = compileBlueprint(bp([
    { kind: 'text', text: 'New', ...font, rotate: -8, x: 20, y: 20 },
    { kind: 'rect', fill: 'paper', height: 40, stroke: 'ink', strokeOpacity: 0.12 },
  ])).root.children;
  assert.equal(tag.rotation, -8);
  assert.deepEqual(card.stroke, { color: 'ink', weight: 1, align: 'inside', opacity: 0.12 });
});

test('rotate and strokeOpacity are validated', () => {
  assert.throws(() => compileBlueprint(bp([{ kind: 'rect', fill: 'ink', rotate: 200 }])), /rotate/);
  assert.throws(() => compileBlueprint(bp([{ kind: 'rect', fill: 'ink', strokeOpacity: 0.5 }])), /need stroke/);
});

const row = { kind: 'stack', axis: 'horizontal', children: [
  { kind: 'text', key: 'date', text: 'Date', ...font },
  { kind: 'stack', children: [{ kind: 'text', key: 'title', text: 'Event', ...font }] },
] };

test('instance texts replace nested keyed text', () => {
  const rows = compileBlueprint(bp([
    { kind: 'use', component: 'row', texts: { date: '12 May', title: 'Board games' } },
    { kind: 'use', component: 'row', texts: { title: ['Open ', { text: 'studio', underline: true }] } },
  ], { row })).root.children;
  assert.equal(rows[0].children[0].content, '12 May');
  assert.equal(rows[0].children[1].children[0].content, 'Board games');
  assert.equal(rows[1].children[0].content, 'Date');
  assert.equal(rows[1].children[1].children[0].content, 'Open studio');
  assert.equal(rows[1].children[1].children[0].runs[0].underline, true);
});

test('instance texts reject unknown keys', () => {
  assert.throws(() => compileBlueprint(bp([{ kind: 'use', component: 'row', texts: { nope: 'x' } }], { row })), /no text layer with key "nope"/);
});

test('rotate keeps the centre in place', async () => {
  const { rotateAroundCentre } = await import('../src/schema/geometry.ts');
  const node = rotateAroundCentre({ x: 0, y: 0, width: 100, height: 20 }, 90);
  assert.equal(node.rotation, -90);
  // Figma maps local (50, 10) through [[cos, sin], [-sin, cos]] plus (x, y).
  const r = (node.rotation * Math.PI) / 180;
  const cx = node.x + Math.cos(r) * 50 + Math.sin(r) * 10;
  const cy = node.y - Math.sin(r) * 50 + Math.cos(r) * 10;
  assert.ok(Math.abs(cx - 50) < 1e-9 && Math.abs(cy - 10) < 1e-9, `${cx}, ${cy}`);
});

test('dotted texts keys reach nested instances by key or component name', () => {
  const tag = { kind: 'stack', children: [{ kind: 'text', key: 'city', text: 'City', ...font }] };
  const card = { kind: 'stack', children: [{ kind: 'text', key: 'title', text: 'Event', ...font }, { kind: 'use', component: 'tag' }, { kind: 'use', component: 'tag', key: 'second' }] };
  const [a] = compileBlueprint(bp([{ kind: 'use', component: 'card', texts: { title: 'Talk', 'tag.city': 'Lisbon', 'second.city': 'Porto' } }], { tag, card })).root.children;
  assert.deepEqual([a.children[0].content, a.children[1].children[0].content, a.children[2].children[0].content], ['Talk', 'Lisbon', 'Porto']);
  assert.throws(() => compileBlueprint(bp([{ kind: 'use', component: 'card', texts: { 'tag.nope': 'x' } }], { tag, card })), /no text layer with key "nope"/);
  assert.throws(() => compileBlueprint(bp([{ kind: 'use', component: 'card', texts: { 'ghost.city': 'x' } }], { tag, card })), /no text layer with key "ghost.city"/);
});

test('the shared Components frame is named after the design, not its first section', async () => {
  const { libraryName } = await import('../src/schema/names.ts');
  assert.equal(libraryName('ATELIER v5 — 01 Hero — page'), 'ATELIER v5 — Components');
  assert.equal(libraryName('ATELIER v5 — 03 Work'), 'ATELIER v5 — Components');
  assert.equal(libraryName('Events'), 'Events — Components');
  assert.equal(libraryName('Page — page'), 'Page — Components');
});

test('grid presets give whole-pixel columns; other grids warn', async () => {
  const { gridWarning } = await import('../src/schema/grid.ts');
  for (const [width, columns, gutter, margin] of [[1440, 12, 24, 120], [1440, 12, 20, 40], [1440, 12, 16, 20], [1440, 12, 16, 80], [768, 8, 16, 32], [390, 4, 10, 20]]) {
    assert.equal(gridWarning('x', width, { columns, gutter, margin }), undefined, `${width} ${columns}/${gutter}/${margin}`);
  }
  assert.match(gridWarning('Hero', 1440, { columns: 12, gutter: 24, margin: 40 }), /91.33 px/);
});
