import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileBlueprint } from '../mcp/blueprint.ts';
import { validateDesign } from '../src/schema/design.ts';
import legacy from '../src/fixtures/forma.json' with { type: 'json' };
import forma from './fixtures/forma-blueprint.json' with { type: 'json' };
import expressive from './fixtures/expressive-blueprint.json' with { type: 'json' };
import demo from './fixtures/composition-blueprint.json' with { type: 'json' };

const inter = { family: 'Inter', style: 'Regular' };
const styles = { body: { font: inter, fontSize: 16, lineHeight: 24, color: 'ink' }, label: { font: { family: 'Inter', style: 'Medium' }, fontSize: 12, lineHeight: 16, color: 'ink', case: 'upper' } };
const doc = (children, root = {}) => ({ version: 1, name: 'T', palette: { ink: '#111111', red: '#AA2200' }, styles, root: { kind: 'stack', width: 800, ...root, children } });
const kids = (children, root) => compileBlueprint(doc(children, root)).root.children;

test('existing Blueprints and legacy documents gain no position or runs', () => {
  for (const design of [compileBlueprint(forma), compileBlueprint(expressive), validateDesign(legacy)]) {
    assert.doesNotMatch(JSON.stringify(design), /"(position|runs)"/);
  }
});

test('x/y make a node absolute with default and explicit native constraints', () => {
  const [flow, pinned, defaults] = kids([
    { kind: 'text', text: 'Flow', style: 'body' },
    { kind: 'rect', fill: 'ink', width: 40, height: 40, x: -10, y: 900, pin: ['right', 'bottom'] },
    { kind: 'stack', x: 5, children: [] },
  ]);
  assert.equal(flow.position, undefined);
  assert.deepEqual(pinned.position, { x: -10, y: 900, constraints: { horizontal: 'right', vertical: 'bottom' } });
  assert.deepEqual([defaults.position, defaults.width], [{ x: 5, y: 0, constraints: { horizontal: 'left', vertical: 'top' } }, { mode: 'hug' }]);
});

test('runs merge style aliases, emit only differences, and use UTF-16 offsets', () => {
  const [node] = kids([{ kind: 'text', style: 'body', text: ['Æ 🌊 ', { text: '東京', style: 'label' }, ' ', { text: 'link', underline: true, color: 'red' }, { text: 'same', color: 'ink' }] }]);
  assert.equal(node.content, 'Æ 🌊 東京 linksame');
  assert.deepEqual(node.runs, [
    { start: 5, end: 7, font: { family: 'Inter', style: 'Medium' }, fontSize: 12, lineHeight: 16, textCase: 'upper' },
    { start: 8, end: 12, color: 'red', underline: true },
  ]);
  assert.equal(node.name, 'Æ 🌊 東京 linksame');
});

test('plain string text and all-string arrays produce no runs', () => {
  const [a, b] = kids([{ kind: 'text', style: 'body', text: 'One' }, { kind: 'text', style: 'body', text: ['One', ' two'] }]);
  assert.deepEqual([a.runs, b.runs, b.content], [undefined, undefined, 'One two']);
});

test('instances can override positions and runs', () => {
  const [node] = compileBlueprint({ ...doc([{ kind: 'use', component: 'tag', overrides: { x: 10, y: 20, text: ['A', { text: 'B', color: 'red' }] } }]),
    components: { tag: { kind: 'text', text: 'Tag', style: 'body' } } }).root.children;
  assert.deepEqual([node.position.x, node.runs[0]], [10, { start: 1, end: 2, color: 'red' }]);
});

test('invalid positioning and run combinations fail with actionable messages', () => {
  const cases = [
    [doc([{ kind: 'rect', fill: 'ink', x: 0, y: 0 }]), /positioned nodes cannot fill; use pixels or hug/],
    [doc([{ kind: 'text', text: 'a', style: 'body', width: 'fill', x: 0 }]), /positioned nodes cannot fill/],
    [doc([{ kind: 'stack', x: 0, maxWidth: 300, children: [] }]), /positioned nodes cannot use min\/max sizes/],
    [doc([], { x: 0 }), /the root cannot be positioned/],
    [doc([{ kind: 'rect', fill: 'ink', pin: ['right', 'top'] }]), /pin needs x or y/],
    [doc([{ kind: 'rect', fill: 'ink', width: 9, height: 9, x: 0, pin: ['top', 'left'] }]), /pin/],
    [doc([{ kind: 'text', style: 'body', text: [{ text: 'a', style: 'missing' }] }]), /unknown typography alias "missing"/],
    [doc([{ kind: 'text', style: 'body', text: [{ text: 'a', color: 'nope' }] }]), /Unknown color alias "nope"/],
    [doc([{ kind: 'text', style: 'body', text: [{ text: '' }] }]), /text/],
    [doc([{ kind: 'text', style: 'body', text: [{ text: 'a', textAlign: 'center' }] }]), /text/],
    [doc([{ kind: 'text', style: 'body', text: [] }]), /text/],
  ];
  for (const [bp, message] of cases) assert.throws(() => compileBlueprint(bp), message, message.source);
});

test('DesignDocument rejects unsafe or malformed run ranges', () => {
  const design = (content, runs) => ({ version: '0.1', project: { name: 'T' }, tokens: { colors: [{ id: 'ink', value: '#111111' }] }, assets: [],
    root: { id: 'root', name: 'Root', type: 'frame', width: { mode: 'fixed', value: 400 }, height: { mode: 'hug' }, direction: 'vertical', gap: 0,
      padding: { top: 0, right: 0, bottom: 0, left: 0 }, children: [{ id: 't', name: 'T', type: 'text', content, font: { family: 'Inter', style: 'Regular' },
        fontSize: 16, lineHeight: 24, color: 'ink', width: { mode: 'hug' }, height: { mode: 'hug' }, runs }] } });
  assert.doesNotThrow(() => validateDesign(design('a🌊b', [{ start: 1, end: 3, color: 'ink' }])));
  assert.throws(() => validateDesign(design('a🌊b', [{ start: 2, end: 4, color: 'ink' }])), /splits a Unicode character/);
  assert.throws(() => validateDesign(design('abc', [{ start: 0, end: 4 }])), /within the text/);
  assert.throws(() => validateDesign(design('abcd', [{ start: 0, end: 2 }, { start: 1, end: 3 }])), /non-overlapping/);
  assert.throws(() => validateDesign(design('abc', [{ start: 0, end: 1, color: 'nope' }])), /unknown color token/);
});

test('the composition demo exercises positioning, constraints, overflow and runs', () => {
  const json = JSON.stringify(compileBlueprint(demo));
  for (const pattern of ['"position"', '"x":-24', '"horizontal":"right"', '"vertical":"bottom"', '"runs"', '"underline":true', '"clip":true']) {
    assert.ok(json.includes(pattern), pattern);
  }
});

test('display wordmarks up to 1000 px compile; larger sizes are rejected', () => {
  const doc = (fontSize) => ({ version: 1, name: 'W', palette: { ink: '#111111' }, root: { kind: 'stack', width: 1440, children: [
    { kind: 'text', text: 'Granger', font: { family: 'Inter', style: 'Regular' }, fontSize, lineHeight: Math.round(fontSize * 0.9), color: 'ink' },
  ] } });
  assert.equal(compileBlueprint(doc(415)).root.children[0].fontSize, 415);
  assert.equal(compileBlueprint(doc(860)).root.children[0].fontSize, 860);
  assert.throws(() => compileBlueprint(doc(1001)), /fontSize/);
});
