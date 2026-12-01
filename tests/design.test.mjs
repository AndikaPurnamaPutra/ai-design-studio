import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { hexToRgb, validateDesign } from '../src/schema/design.ts';

const fixture = JSON.parse(readFileSync(new URL('../src/fixtures/forma.json', import.meta.url)));

function update(change) {
  const draft = structuredClone(fixture);
  change(draft);
  return draft;
}

test('validates the FORMA fixture and preserves its fixed desktop width', () => {
  const design = validateDesign(fixture);
  assert.equal(design.project.name, 'FORMA');
  assert.deepEqual(design.root.width, { mode: 'fixed', value: 1440 });
});

test('rejects unknown nodes, duplicate node IDs and invalid sizes', () => {
  assert.throws(() => validateDesign(update(({ root }) => { root.children[0].type = 'svg'; })), /root.children.0/);
  assert.throws(() => validateDesign(update(({ root }) => { root.children[0].id = root.id; })), /Duplicate node ID/);
  for (const value of [0, -1, Infinity, 4097]) {
    assert.throws(() => validateDesign(update(({ root }) => { root.width.value = value; })), /root.width.value/);
  }
});

test('rejects invalid fill and hug combinations', () => {
  assert.throws(() => validateDesign(update(({ root }) => { root.height = { mode: 'fill' }; })), /requires a fixed or fill parent/);
  assert.throws(() => validateDesign(update(({ root }) => { root.children[0].height = { mode: 'fill' }; })), /requires a fixed or fill parent/);
  assert.throws(() => validateDesign(update(({ root }) => { root.children[1].height = { mode: 'hug' }; })), /only frames and text can hug/);
});

test('rejects missing references and duplicate token or asset IDs', () => {
  assert.throws(() => validateDesign(update(({ root }) => { root.fill = 'missing'; })), /unknown color token/);
  assert.throws(() => validateDesign(update((doc) => { doc.assets = []; })), /unknown asset/);
  assert.throws(() => validateDesign(update(({ tokens }) => { tokens.colors.push(tokens.colors[0]); })), /Duplicate color token ID/);
  assert.throws(() => validateDesign(update(({ assets }) => { assets.push(assets[0]); })), /Duplicate asset ID/);
});

test('bounds tree depth and total node count', () => {
  assert.throws(() => validateDesign(update(({ root }) => {
    let cursor = root;
    for (let index = 0; index < 12; index++) {
      const child = { ...root, id: `nest-${index}`, children: [] };
      cursor.children = [child];
      cursor = child;
    }
  })), /maximum depth/);
  assert.throws(() => validateDesign(update(({ root }) => {
    const divider = root.children[1];
    root.children = Array.from({ length: 200 }, (_, index) => ({ ...divider, id: `rule-${index}` }));
  })), /exceeds 200 nodes/);
});

test('converts six-digit hex to normalized Figma RGB', () => {
  assert.deepEqual(hexToRgb('#FF8000'), { r: 1, g: 128 / 255, b: 0 });
  assert.throws(() => hexToRgb('#fff'));
});
