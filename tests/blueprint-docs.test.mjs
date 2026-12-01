import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { compileBlueprint } from '../mcp/blueprint.ts';
import { blueprintExample } from '../mcp/guidelines.ts';

const roots = ['skills', 'docs', '.agents/skills', '.claude/skills', 'README.md'];

async function markdownFiles(path) {
  if (path.endsWith('.md')) return [path];
  const entries = await readdir(path, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(entries.map((e) => markdownFiles(join(path, e.name)).then((f) => (e.isDirectory() || e.name.endsWith('.md') ? f : []))));
  return nested.flat();
}

async function documentedBlueprints() {
  const found = [];
  for (const root of roots) {
    for (const file of await markdownFiles(root)) {
      const text = await readFile(file, 'utf8');
      for (const [, body] of text.matchAll(/```json\n([\s\S]*?)```/g)) {
        let value;
        try { value = JSON.parse(body); } catch { continue; }
        const bp = value?.blueprint ?? (value?.version === 1 && value?.root ? value : undefined);
        if (bp) found.push({ file, bp });
      }
    }
  }
  return found;
}

test('every executable Blueprint example in the docs compiles with the real validator', async () => {
  const examples = await documentedBlueprints();
  assert.ok(examples.some((e) => e.file === 'skills/figma-design/references/blueprint.md'), 'skill reference example not found');
  for (const { file, bp } of examples) assert.doesNotThrow(() => compileBlueprint(bp), file);
});

test('the MCP examples module compiles', () => {
  assert.doesNotThrow(() => compileBlueprint(blueprintExample));
});

test('pad accepts a number or a four-value array and rejects objects', () => {
  const withPad = (pad) => ({ version: 1, name: 'Pad', root: { kind: 'stack', width: 400, pad, children: [] } });
  assert.deepEqual(compileBlueprint(withPad(8)).root, compileBlueprint(withPad([8, 8, 8, 8])).root);
  assert.doesNotThrow(() => compileBlueprint(withPad([1, 2, 3, 4])));
  assert.throws(() => compileBlueprint(withPad({ top: 1, right: 2, bottom: 3, left: 4 })), /root\.pad/);
  assert.throws(() => compileBlueprint(withPad([1, 2])), /root\.pad/);
});

test('skill references document pad as a number or array, never an object', async () => {
  for (const file of await markdownFiles('skills')) {
    const text = await readFile(file, 'utf8');
    assert.doesNotMatch(text, /"pad"\s*:\s*\{/, file);
    assert.doesNotMatch(text, /pad`? \(all sides or top\/right\/bottom\/left\)/, file);
  }
});
