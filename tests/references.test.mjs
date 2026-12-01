import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { DEFAULT_K, MAX_K, NEAR_DUPLICATE, getDesignReferences, loadLibrary, normalize } from '../mcp/references.ts';
import { createMcp } from '../mcp/tools.ts';

const library = loadLibrary();
const PROHEALTH = 'ref-fdb62c08d20f';
const BRIEFS = {
  architecture: 'Architecture practice website for a small residential studio',
  agency: 'Creative agency homepage, bold and confident',
  healthcare: 'Healthcare clinic booking, reassuring and warm',
  ecommerce: 'Fashion ecommerce store for streetwear',
  finance: 'Personal finance and wealth advisory',
  technology: 'Technology company: developer API platform',
  luxury: 'Luxury fragrance house, quiet and elegant',
  portfolio: 'Photographer portfolio, minimal',
};
const run = (brief, k) => getDesignReferences({ brief, ...(k ? { k } : {}) }, library);
const bytes = (value) => Buffer.byteLength(JSON.stringify(value));

test('every analysis normalizes to the controlled vocabulary without losing observations', () => {
  assert.equal(library.analyses.length, 13);
  for (const a of library.analyses) {
    assert.deepEqual(a.tags, normalize(library.vocab, a), a.id);
    assert.ok(a.typography.observed.length && a.uncertain.length, a.id);
    for (const facet of ['style', 'personality', 'typography', 'composition', 'color']) {
      for (const tag of a.tags[facet]) assert.ok(tag in library.vocab.facets[facet], `${a.id} ${facet}:${tag}`);
    }
  }
  const broken = { ...library.analyses[0], styles: ['not-a-tag'] };
  assert.throws(() => normalize(library.vocab, broken), /"not-a-tag" is not in the style vocabulary/);
});

test('synonyms map brief vocabulary to categories', () => {
  const top = (brief) => run(brief).references[0]?.category;
  assert.equal(top('A walk-in clinic for families'), 'health');
  assert.equal(top('An API for model routing'), 'developer');
  assert.equal(top('Online banking for students'), 'finance');
  assert.equal(top('Streetwear shop drop'), 'fashion');
  assert.equal(top('Skincare serum launch'), 'beauty');
  assert.equal(top('Music festival tickets'), 'events');
});

test('representative briefs retrieve expected categories, confidence and modes', () => {
  const expected = {
    agency: ['agency', 'strong', 'Loud dark'], healthcare: ['health', 'strong', 'Bright human'],
    ecommerce: ['fashion', 'strong', 'Loud dark'], finance: ['finance', 'partial', 'Bright human'],
    technology: ['developer', 'partial', 'Product clarity'],
  };
  for (const [name, [category, level, mode]] of Object.entries(expected)) {
    const result = run(BRIEFS[name]);
    assert.equal(result.references[0].category, category, name);
    assert.equal(result.coverage.level, level, name);
    assert.equal(result.mode?.name, mode, name);
  }
});

test('underrepresented categories are reported as weak and receive no forced mode', () => {
  for (const name of ['architecture', 'luxury', 'portfolio']) {
    const result = run(BRIEFS[name]);
    assert.equal(result.coverage.level, 'weak', name);
    assert.equal(result.mode, null, name);
    assert.match(result.coverage.note, /Library has no/, name);
    assert.ok(result.references.every((r) => r.confidence === 'low'), name);
  }
});

test('low-confidence matches are labelled', () => {
  const result = run('calm nature brand');
  assert.ok(result.references.length > 0);
  assert.ok(result.references.every((r) => r.confidence === 'low'));
  assert.equal(result.coverage.level, 'weak');
});

test('ties break on relevance before reference ID', () => {
  const base = library.analyses.find((a) => a.id === PROHEALTH);
  const clone = (id, feasible) => ({ ...base, id, blueprint: { ...base.blueprint, feasible: base.blueprint.feasible.slice(0, feasible) } });
  // Equal score: the clone with more feasible Blueprint techniques wins even with a later ID.
  const lib = { ...library, analyses: [clone('ref-000000000001', 1), clone('ref-ffffffffffff', 4)] };
  assert.deepEqual(getDesignReferences({ brief: 'medical clinic', k: 2 }, lib).references.map((r) => r.id), ['ref-ffffffffffff', 'ref-000000000001']);
  // Fully equal: ID order keeps results deterministic.
  const same = { ...library, analyses: [clone('ref-ffffffffffff', 2), clone('ref-000000000001', 2)] };
  assert.deepEqual(getDesignReferences({ brief: 'medical clinic', k: 2 }, same).references.map((r) => r.id), ['ref-000000000001', 'ref-ffffffffffff']);
});

test('near-identical references are not stacked when a distinct alternative exists', () => {
  // Granger and ProHealth are the library's closest pair (same structure); the twin below is an exact copy.
  const base = library.analyses.find((a) => a.id === PROHEALTH);
  const twin = { ...base, id: 'ref-aaaaaaaaaaaa' };
  const other = library.analyses.find((a) => a.id === 'ref-fb25d95129c8');
  const lib = { ...library, analyses: [base, twin, other] };
  const picked = getDesignReferences({ brief: 'healthcare platform optimistic', k: 2 }, lib).references.map((r) => r.id);
  assert.ok(picked.includes(other.id) && picked.length === 2, picked.join());
  assert.ok(NEAR_DUPLICATE > 0 && NEAR_DUPLICATE < 1);
});

test('result counts are bounded and inputs are validated', () => {
  assert.ok(run(BRIEFS.technology).references.length <= DEFAULT_K);
  assert.ok(run(BRIEFS.technology, MAX_K).references.length <= MAX_K);
  for (const bad of [{ brief: 'ok' }, { brief: 'x'.repeat(601) }, { brief: 'fine brief', k: 0 }, { brief: 'fine brief', k: MAX_K + 1 },
    { brief: 'fine brief', k: 1.5 }, { brief: 42 }, { brief: 'fine brief', path: '../../etc/passwd' }, {}]) {
    assert.throws(() => getDesignReferences(bad, library), JSON.stringify(bad));
  }
});

test('default responses stay within the ~400-token budget and never include full library data', () => {
  for (const [name, brief] of Object.entries(BRIEFS)) {
    const result = run(brief);
    assert.ok(bytes(result) <= 1600, `${name}: ${bytes(result)} bytes`);
    const json = JSON.stringify(result);
    assert.doesNotMatch(json, /"(observed|interpreted|sha256|approxHex|preferences|patterns|inbox)"/, name);
    for (const ref of result.references) assert.ok(ref.principles.length <= 3);
  }
});

test('CLI and MCP return the same result as the shared implementation', async () => {
  const brief = BRIEFS.healthcare;
  const direct = run(brief);
  const cli = JSON.parse(execFileSync(process.execPath, ['scripts/design-library.mjs', 'search', brief], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  assert.deepEqual(cli, direct);
  const server = createMcp({ async execute() { throw new Error('References must not reach the bridge.'); }, async status() { throw new Error('No status needed.'); } });
  const client = new Client({ name: 'refs', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  try {
    const reply = await client.callTool({ name: 'get_design_references', arguments: { brief } });
    assert.deepEqual(JSON.parse(reply.content[0].text), direct);
    assert.equal((await client.callTool({ name: 'get_design_references', arguments: { brief, k: 9 } })).isError, true);
    assert.equal((await client.callTool({ name: 'get_design_references', arguments: { brief: 'x' } })).isError, true);
  } finally {
    await client.close();
    await server.close();
  }
});
