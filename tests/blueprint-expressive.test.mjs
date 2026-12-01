import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileBlueprint } from '../mcp/blueprint.ts';
import { blueprintExample } from '../mcp/guidelines.ts';
import { validateDesign } from '../src/schema/design.ts';
import legacy from '../src/fixtures/forma.json' with { type: 'json' };
import forma from './fixtures/forma-blueprint.json' with { type: 'json' };
import demo from './fixtures/expressive-blueprint.json' with { type: 'json' };

const NEW_KEYS = /"(opacity|minWidth|maxWidth|minHeight|maxHeight|radius|stroke|clip|wrap|wrapGap|letterSpacing|textCase|textAlign|textAlignVertical)"/;
const doc = (root, extra = {}) => ({ version: 1, name: 'T', palette: { ink: '#111111', line: '#888888' }, ...extra, root: { kind: 'stack', width: 800, ...root } });
const text = (fields = {}) => ({ kind: 'text', text: 'Hello', font: { family: 'Inter', style: 'Regular' }, fontSize: 16, lineHeight: 24, color: 'ink', ...fields });
const first = (bp) => compileBlueprint(bp).root.children[0];

test('existing Blueprints and legacy documents compile without any new field', () => {
  assert.doesNotMatch(JSON.stringify(compileBlueprint(forma)), NEW_KEYS);
  assert.doesNotMatch(JSON.stringify(compileBlueprint(blueprintExample)), NEW_KEYS);
  assert.doesNotMatch(JSON.stringify(validateDesign(legacy)), NEW_KEYS);
});

test('typography maps tracking, case and alignment from styles with node overrides', () => {
  const styles = { label: { font: { family: 'Inter', style: 'Medium' }, fontSize: 12, lineHeight: 16, color: 'ink', tracking: 10, case: 'upper', textAlign: 'right' } };
  const node = first(doc({ children: [{ kind: 'text', text: 'Index', style: 'label', tracking: -1, valign: 'bottom', width: 200, height: 40 }] }, { styles }));
  assert.deepEqual([node.letterSpacing, node.textCase, node.textAlign, node.textAlignVertical], [-1, 'upper', 'right', 'bottom']);
  assert.deepEqual([node.width, node.height], [{ mode: 'fixed', value: 200 }, { mode: 'fixed', value: 40 }]);
});

test('text keeps native auto-resize sizing: hug by default, wrapping width hugs height', () => {
  const [hug, wrapping] = compileBlueprint(doc({ children: [text(), text({ width: 300 })] })).root.children;
  assert.deepEqual([hug.width.mode, hug.height.mode], ['hug', 'hug']);
  assert.deepEqual([wrapping.width.mode, wrapping.height.mode], ['fixed', 'hug']);
});

test('surfaces map stroke, per-side weights, alignment, radii, opacity and clipping', () => {
  const root = compileBlueprint(doc({ clip: true, radius: [1, 2, 3, 4], stroke: 'ink', strokeWidth: [0, 0, 2, 0], children: [
    { kind: 'rect', fill: 'ink', stroke: 'line', strokeAlign: 'outside', strokeWidth: 3, radius: 8, opacity: 0.5 },
    { kind: 'image', height: 100, stroke: 'line' },
  ] })).root;
  assert.deepEqual([root.clip, root.radius, root.stroke], [true, [1, 2, 3, 4], { color: 'ink', weight: [0, 0, 2, 0], align: 'inside' }]);
  assert.deepEqual(root.children[0].stroke, { color: 'line', weight: 3, align: 'outside' });
  assert.deepEqual([root.children[0].radius, root.children[0].opacity], [8, 0.5]);
  assert.deepEqual(root.children[1].stroke, { color: 'line', weight: 1, align: 'inside' });
});

test('wrap, rowGap and min/max dimensions map to native Auto Layout fields', () => {
  const node = first(doc({ children: [{ kind: 'stack', axis: 'horizontal', wrap: true, gap: 8, rowGap: 16, minWidth: 200, maxWidth: 600, children: [] }] }));
  assert.deepEqual([node.wrap, node.gap, node.wrapGap, node.minWidth, node.maxWidth], [true, 8, 16, 200, 600]);
});

test('instances override the new fields', () => {
  const node = first(doc({ children: [{ kind: 'use', component: 'cell', overrides: { radius: 6, stroke: 'line', opacity: 0.4 } }] },
    { components: { cell: { kind: 'stack', axis: 'horizontal', wrap: true, children: [text({ case: 'upper' })] } } }));
  assert.deepEqual([node.radius, node.stroke.color, node.opacity, node.wrap, node.children[0].textCase], [6, 'line', 0.4, true, 'upper']);
});

test('invalid values and combinations fail with actionable messages', () => {
  const cases = [
    [doc({ children: [{ kind: 'rect', fill: 'ink', strokeWidth: 2 }] }), /strokeWidth, strokeAlign and strokeOpacity need stroke/],
    [doc({ children: [{ kind: 'rect', fill: 'ink', stroke: 'nope' }] }), /Unknown color alias "nope"/],
    [doc({ children: [{ kind: 'stack', wrap: true, children: [] }] }), /wrap requires a horizontal frame/],
    [doc({ axis: 'horizontal', children: [], rowGap: 4 }), /wrapGap requires wrap/],
    [doc({ children: [text({ valign: 'center' })] }), /vertical text alignment needs a fixed or fill height/],
    [doc({ children: [{ kind: 'rect', fill: 'ink', width: 100, minWidth: 50 }] }), /minWidth\/maxWidth apply only to fill or hug width/],
    [doc({ children: [{ kind: 'stack', minHeight: 300, maxHeight: 100, children: [] }] }), /minHeight exceeds maxHeight/],
    [doc({ children: [{ kind: 'rect', fill: 'ink', opacity: 1.5 }] }), /opacity/],
    [doc({ children: [text({ tracking: 500 })] }), /tracking/],
    [doc({ children: [text({ case: 'small-caps' })] }), /case/],
    [doc({ children: [text({ stroke: 'ink' })] }), /stroke/],
    [doc({ children: [{ kind: 'rect', fill: 'ink', radius: [1, 2] }] }), /radius/],
    [doc({ children: [{ kind: 'rect', fill: 'ink', clip: true }] }), /clip/],
  ];
  for (const [bp, message] of cases) assert.throws(() => compileBlueprint(bp), message, message.source);
});

test('the demonstration Blueprint exercises every new property', () => {
  const json = JSON.stringify(compileBlueprint(demo));
  for (const key of ['opacity', 'maxWidth', 'minWidth', 'radius', 'stroke', 'clip', 'wrap', 'wrapGap', 'letterSpacing', 'textCase', 'textAlign', 'textAlignVertical']) {
    assert.match(json, new RegExp(`"${key}"`), key);
  }
});
