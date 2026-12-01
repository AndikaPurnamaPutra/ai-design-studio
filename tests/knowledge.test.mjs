import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { compileBlueprint } from '../mcp/blueprint.ts';
import { contrast, evaluateDesign, repeatedSkeletons, skeleton } from '../mcp/evaluate.ts';
import { KNOWLEDGE_MODULES, MAX_MODULE_BYTES, knowledge } from '../mcp/knowledge.ts';
import { createMcp } from '../mcp/tools.ts';
import blueprint from './fixtures/forma-blueprint.json' with { type: 'json' };

const skill = new URL('../skills/figma-design/', import.meta.url);
const read = (path) => readFileSync(new URL(path, skill), 'utf8');
const SKILL = read('SKILL.md');

async function connect() {
  const server = createMcp({ async execute() { throw new Error('Not used.'); } });
  const client = new Client({ name: 'knowledge-test', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  return { client, close: () => Promise.all([client.close(), server.close()]) };
}

test('every knowledge file is bounded, routed by the skill, and loaded by the server', () => {
  const files = [
    ...readdirSync(new URL('knowledge/', skill)).filter((f) => f.endsWith('.md')).map((f) => `knowledge/${f}`),
    ...readdirSync(new URL('knowledge/styles/', skill)).map((f) => `knowledge/styles/${f}`),
  ];
  assert.equal(files.length, KNOWLEDGE_MODULES.length, 'every file has an allowlisted module and vice versa');
  for (const file of files) {
    const text = read(file);
    assert.ok(Buffer.byteLength(text) <= MAX_MODULE_BYTES, `${file} is within the size bound`);
    assert.match(text, /^# .+\nLoad when: .+/, `${file} starts with a title and a Load when line`);
    assert.ok(SKILL.includes(`(${file})`), `${file} is reachable from the SKILL router`);
  }
  for (const [, target] of SKILL.matchAll(/\]\(([^)]+\.md)\)/g)) assert.ok(existsSync(new URL(target, skill)), `${target} exists`);
  assert.ok(Buffer.byteLength(SKILL) < 4096, 'core skill stays concise');
});

test('knowledge does not prescribe fixed templates or unsupported Blueprint fields', () => {
  for (const [name, { text }] of knowledge) {
    assert.doesNotMatch(text, /\b(letterSpacing|textCase|textAlign|absolute|layoutPositioning)\s*:/, `${name} uses only supported fields`);
    assert.doesNotMatch(text, /\btemplate:/i, `${name} defines no template`);
  }
});

test('rubric weights sum to 100 and match the critique summary', () => {
  const rubric = knowledge.get('rubric').text;
  const rows = [...rubric.matchAll(/^\| ([A-Z][^|]+?) \| (\d+) \| (subjective|deterministic|mixed) \|$/gm)];
  assert.equal(rows.length, 10);
  assert.equal(rows.reduce((t, r) => t + Number(r[2]), 0), 100);
  const critique = knowledge.get('critique').text;
  const sentence = /Weights: ([^.]+)\./.exec(critique)[1];
  const weights = [...sentence.matchAll(/([a-z ]+?) (\d+)(?=,|$)/g)].map((m) => Number(m[2]));
  assert.deepEqual(weights.sort(), rows.map((r) => Number(r[2])).sort());
  assert.equal(weights.length, 10);
  for (const level of rows.map((r) => r[1])) assert.match(rubric, new RegExp(`- ${level}: 1 .+; 3 .+; 5 .+`), `${level} has level criteria`);
});

test('MCP guidelines serve the same files through a fixed allowlist', async () => {
  const { client, close } = await connect();
  try {
    const get = async (module) => client.callTool({ name: 'get_design_guidelines', arguments: { module } });
    const index = JSON.parse((await get('index')).content[0].text).modules;
    assert.deepEqual(Object.keys(index).sort(), [...KNOWLEDGE_MODULES].sort());
    for (const name of KNOWLEDGE_MODULES) {
      const file = name.startsWith('style-') ? `knowledge/styles/${name.slice(6)}.md` : `knowledge/${name}.md`;
      assert.equal(JSON.parse((await get(name)).content[0].text).text, read(file).trim());
    }
    assert.equal(JSON.parse((await get('composition')).content[0].text).module, 'grid');
    assert.ok(JSON.parse((await get('quick')).content[0].text).guidance[0].includes('index'));
    for (const bad of ['../../package', 'knowledge/brief', 'style-unknown']) assert.equal((await get(bad)).isError, true);
  } finally {
    await close();
  }
});

test('deterministic checks and skeletons are reproducible', () => {
  assert.equal(contrast('#000000', '#FFFFFF').toFixed(1), '21.0');
  const design = compileBlueprint(blueprint);
  const checks = evaluateDesign(design);
  assert.deepEqual(checks.map((c) => c.id), ['contrast', 'body-size', 'min-size', 'body-leading', 'measure', 'families', 'layer-names', 'node-budget']);
  assert.deepEqual(evaluateDesign(design), checks);
  assert.ok(checks.find((c) => c.id === 'families').pass);

  const low = compileBlueprint({
    version: 1, name: 'Low', palette: { g: '#FFFFFF', m: '#BBBBBB' },
    root: { kind: 'stack', width: 800, fill: 'g', children: [
      { kind: 'text', text: 'Faint paragraph', width: 200, font: { family: 'Inter', style: 'Regular' }, fontSize: 14, lineHeight: 16, color: 'm' },
      { kind: 'stack', axis: 'horizontal', children: [{ kind: 'image', height: 10 }, { kind: 'image', height: 10 }] },
    ] },
  });
  const failed = Object.fromEntries(evaluateDesign(low).map((c) => [c.id, c.pass]));
  assert.deepEqual(
    Object.keys(failed).filter((id) => !failed[id]).sort(),
    ['body-leading', 'body-size', 'contrast', 'layer-names', 'measure'],
  );
  assert.equal(skeleton(low), 'T H=(II)');
  assert.deepEqual(repeatedSkeletons([{ label: 'a', design: low }, { label: 'b', design: low }, { label: 'c', design }]),
    [{ skeleton: 'T H=(II)', labels: ['a', 'b'] }]);
});

test('benchmark suite defines five briefs and a blank score sheet', () => {
  const briefs = readFileSync(new URL('../benchmarks/briefs.md', import.meta.url), 'utf8');
  assert.deepEqual([...briefs.matchAll(/^## (B\d) — (.+)$/gm)].map((m) => m[2]),
    ['Architecture studio', 'Creative agency', 'Luxury brand', 'Technology product', 'Ecommerce brand']);
  const sheet = readFileSync(new URL('../benchmarks/score-sheet.csv', import.meta.url), 'utf8').trim().split('\n');
  assert.equal(sheet.length, 1, 'no fabricated scores');
});

test('installed skill copies match the single source when present', () => {
  for (const dir of ['.agents/skills/figma-design/', '.claude/skills/figma-design/']) {
    const copy = new URL(`../${dir}`, import.meta.url);
    if (!existsSync(copy)) continue;
    assert.equal(readFileSync(new URL('SKILL.md', copy), 'utf8'), SKILL, `${dir} is in sync; run node scripts/sync-skill.mjs`);
  }
});

test('critique, rubric and evaluator agree on the deterministic measure check', () => {
  // AURA HEALTH case: an 18 px paragraph 440 px wide is ≈49 estimated characters and must pass.
  const design = compileBlueprint({ version: 1, name: 'Measure', palette: { paper: '#F4EFE7', muted: '#5A606D' }, root: { kind: 'stack', width: 1440, fill: 'paper', children: [
    { kind: 'text', name: 'Body', width: 440, text: 'Book online in under two minutes.', font: { family: 'Inter', style: 'Regular' }, fontSize: 18, lineHeight: 28, color: 'muted' },
    { kind: 'text', name: 'Too wide', width: 1000, text: 'A paragraph set far too wide.', font: { family: 'Inter', style: 'Regular' }, fontSize: 16, lineHeight: 24, color: 'muted' },
  ] } });
  const measure = evaluateDesign(design).find((c) => c.id === 'measure');
  assert.equal(measure.pass, false);
  assert.match(measure.detail, /"Too wide" ≈125 chars/);
  assert.doesNotMatch(measure.detail, /Body/);
  for (const file of ['critique.md', 'rubric.md']) {
    const text = readFileSync(new URL(`../skills/figma-design/knowledge/${file}`, import.meta.url), 'utf8');
    assert.match(text, /35–90/, `${file} states the evaluator's range`);
    assert.match(text, /fontSize × 0\.5/, `${file} states the estimate`);
  }
});
