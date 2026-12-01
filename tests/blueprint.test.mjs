import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileBlueprint } from '../mcp/blueprint.ts';
import { blueprintExample } from '../mcp/guidelines.ts';
import { validateDesign } from '../src/schema/design.ts';
import fixture from '../src/fixtures/forma.json' with { type: 'json' };
import blueprint from './fixtures/forma-blueprint.json' with { type: 'json' };

test('FORMA blueprint preserves every validated property other than specification IDs', () => {
  const actual = compileBlueprint(blueprint);
  assert.deepEqual(compileBlueprint(blueprint), actual);
  let count = 0;
  function withoutIds({ id, children, ...rest }) {
    count++;
    return children ? { ...rest, children: children.map(withoutIds) } : rest;
  }
  const expected = validateDesign(fixture);
  const root = withoutIds(actual.root);
  assert.equal(count, 24);
  assert.deepEqual({ ...actual, root }, { ...expected, root: withoutIds(expected.root) });
});

test('an alternative editorial composition supports components, aliases and local overrides', () => {
  const example = structuredClone(blueprintExample);
  example.palette.accent = '$clay';
  example.components = {
    label: { kind: 'stack', width: 264, children: [
      { kind: 'text', key: 'caption', text: 'Venue', style: 'title', fontSize: 16, lineHeight: 22, color: 'accent' },
    ] },
  };
  example.root.children[2].children.push(
    { kind: 'use', component: 'label', key: 'venue' },
    { kind: 'use', component: 'label', key: 'date', overrides: { name: 'Event date', pad: 16 } },
  );
  const design = compileBlueprint(example);
  const [image, copy, venue, date] = design.root.children[2].children;
  assert.deepEqual(design.root.children.map(n => n.type), ['rectangle', 'text', 'frame']);
  assert.equal(design.root.children[2].direction, 'horizontal');
  assert.equal(image.scale, 'fit');
  assert.equal(copy.fontSize, 24);
  assert.equal(venue.id, 'k-venue');
  assert.equal(date.name, 'Event date');
  assert.equal(date.padding.left, 16);
  assert.notEqual(venue.children[0].id, date.children[0].id);
  assert.equal(design.tokens.colors.find(c => c.id === 'accent').value, '#8D4338');
  example.root.children[2].children.reverse();
  assert.equal(compileBlueprint(example).root.children[2].children[1].children[0].id, venue.children[0].id);
});

const stack = (children, options = {}) => ({ kind: 'stack', children, ...options });
const minimal = (children, extra) => ({ version: 1, name: 'Test', root: stack(children, { width: 1440 }), ...extra });

test('rejects invalid aliases, duplicate keys and invalid sizes', () => {
  assert.throws(() => compileBlueprint(minimal([{ kind: 'rect', fill: 'missing' }])), /Unknown color alias/);
  assert.throws(() => compileBlueprint(minimal([], { palette: { a: '$b', b: '$a' } })), /Recursive color alias/);
  assert.throws(() => compileBlueprint(minimal([{ kind: 'text', text: 'A', style: 'missing' }])), /unknown typography alias/);
  assert.throws(() => compileBlueprint(minimal([stack([], { key: 'same' }), stack([], { key: 'same' })])), /Duplicate stable key/);
  assert.throws(() => compileBlueprint(minimal([stack([], { height: 'fill' })])), /fill height requires/);
  assert.throws(() => compileBlueprint(minimal([{ kind: 'image', height: 'hug' }])), /only frames and text can hug/);
});

test('rejects excessive depth, expanded size, recursive components and cross-kind overrides', () => {
  let child = stack([]);
  for (let depth = 0; depth < 12; depth++) child = stack([child]);
  assert.throws(() => compileBlueprint(minimal([child])), /maximum depth/);
  const use = component => ({ kind: 'use', component });
  assert.throws(() => compileBlueprint(minimal([], { components: {
    a: stack([use('b')]), b: stack([use('a')]),
  } })), /Recursive component/);
  const depthComponents = Object.fromEntries(Array.from({ length: 12 }, (_, index) => [
    'layer-' + index, stack(index === 11 ? [] : [use('layer-' + (index + 1))]),
  ]));
  assert.throws(() => compileBlueprint(minimal([use('layer-0')], {
    components: depthComponents,
  })), /Expanded blueprint exceeds maximum depth/);
  const many = Array.from({ length: 20 }, () => use('large'));
  assert.throws(() => compileBlueprint(minimal(many, { components: {
    large: stack(Array.from({ length: 10 }, () => stack([]))),
  } })), /Expanded blueprint exceeds 200 nodes/);
  assert.throws(() => compileBlueprint(minimal([{ ...use('a'), overrides: { text: 'Invalid' } }], {
    components: { a: stack([]) },
  })), /Unrecognized key/);
});
