import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileBlueprint } from '../mcp/blueprint.ts';

const bp = (children, palette = { ink: '#000000', white: '#FFFFFF', blue: '#3EA9D0' }) => ({ version: 1, name: 'P', palette, root: { kind: 'stack', width: 600, fill: 'blue', children } });

test('glass and scrim fields compile with defaults', () => {
  const [glass, scrim] = compileBlueprint(bp([
    { kind: 'stack', name: 'Glass', fill: 'white', fillOpacity: 0.25, blur: 12, children: [] },
    { kind: 'rect', name: 'Scrim', height: 200, gradient: { stops: [{ color: 'ink', opacity: 0 }, { color: 'ink', opacity: 0.4 }] } },
  ])).root.children;
  assert.deepEqual([glass.fill, glass.fillOpacity, glass.backgroundBlur], ['white', 0.25, 12]);
  assert.equal(scrim.fill, undefined);
  assert.deepEqual(scrim.gradient, { angle: 180, stops: [{ color: 'ink', opacity: 0, at: 0 }, { color: 'ink', opacity: 0.4, at: 1 }] });
});

test('paint fields are validated', () => {
  const bad = [
    [{ kind: 'rect', fill: 'ink', gradient: { stops: [{ color: 'ink' }, { color: 'white' }] } }, /either fill or gradient/],
    [{ kind: 'rect' }, /need a fill or a gradient/],
    [{ kind: 'stack', fillOpacity: 0.5, children: [] }, /fillOpacity needs fill/],
    [{ kind: 'rect', gradient: { stops: [{ color: 'nope' }, { color: 'ink' }] } }, /unknown color token "nope"/],
    [{ kind: 'rect', gradient: { stops: [{ color: 'ink', at: 0.8 }, { color: 'ink', at: 0.2 }] } }, /in order/],
    [{ kind: 'rect', gradient: { stops: [{ color: 'ink' }] } }, /stops/],
    [{ kind: 'rect', fill: 'ink', blur: 101 }, /blur/],
    [{ kind: 'text', text: 'x', blur: 4, font: { family: 'Inter', style: 'Regular' }, fontSize: 12, lineHeight: 16, color: 'ink' }, /Unrecognized key/],
  ];
  for (const [node, error] of bad) assert.throws(() => compileBlueprint(bp([node])), error, JSON.stringify(node));
});

test('existing Blueprints compile without paint fields', () => {
  const [rect] = compileBlueprint(bp([{ kind: 'rect', fill: 'ink' }])).root.children;
  assert.deepEqual(Object.keys(rect).filter((k) => ['fillOpacity', 'gradient', 'backgroundBlur'].includes(k)), []);
});
