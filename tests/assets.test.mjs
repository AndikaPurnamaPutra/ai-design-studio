import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { loadAssets, readAsset, resolveDesignAssets, scanAssets, searchAssets } from '../mcp/assets.ts';
import { compileBlueprint } from '../mcp/blueprint.ts';
import { attachLocal, createSessionBroker } from '../mcp/session.ts';
import { createMcp } from '../mcp/tools.ts';
import { inspectImage, MAX_ASSET_BYTES } from '../src/schema/image.ts';
import { SAMPLES, encodePng, sampleLicense } from '../scripts/synthetic-png.mjs';

const idOf = (bytes) => `asset-${createHash('sha256').update(bytes).digest('hex').slice(0, 12)}`;
const tiny = (seed) => encodePng(16, 12, (x, y) => [seed, (x * 9) % 255, (y * 17) % 255]);

/** Builds a throwaway library: samples with metadata plus optional extra files. */
function library(t, { extra = [], metadata = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'ads-assets-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'inbox'));
  mkdirSync(join(dir, 'metadata'));
  copyFileSync(new URL('../asset-library/vocabulary.json', import.meta.url), join(dir, 'vocabulary.json'));
  const ids = {};
  for (const sample of SAMPLES) {
    const png = encodePng(sample.width, sample.height, sample.pixel);
    const id = idOf(png);
    ids[sample.file] = id;
    writeFileSync(join(dir, 'inbox', sample.file), png);
    writeFileSync(join(dir, 'metadata', `${id}.json`), JSON.stringify({ id, ...sample.meta, source: sampleLicense, ...metadata[sample.file] }));
  }
  for (const [file, bytes, meta] of extra) {
    writeFileSync(join(dir, 'inbox', file), bytes);
    if (meta) writeFileSync(join(dir, 'metadata', `${idOf(bytes)}.json`), JSON.stringify({ id: idOf(bytes), ...meta }));
  }
  const root = pathToFileURL(dir + '/');
  const reindex = () => {
    writeFileSync(join(dir, 'index.json'), JSON.stringify(scanAssets(root)));
    return loadAssets(root);
  };
  return { dir, root, ids, reindex, lib: reindex() };
}
const tagged = (title, subjects, license = 'CC0') => ({
  title, category: null, subjects, mood: [], art: [], color: { tone: null, temperature: null, dominant: [] },
  source: { url: null, author: null, license, attribution: null },
});

test('indexing hashes, deduplicates, reads real dimensions and rejects unsafe or invalid files', (t) => {
  const huge = encodePng(8, 8, () => [0, 0, 0]);
  huge.writeUInt32BE(5000, 16); // header claims 5000 px wide
  const jpegNamedPng = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 10, 0, 20, 3, ...Array(20).fill(0)]);
  const box = library(t, {
    extra: [
      ['copy-of-arch.png', encodePng(SAMPLES[0].width, SAMPLES[0].height, SAMPLES[0].pixel)],
      ['notes.png', Buffer.from('plain text pretending to be an image')],
      ['huge.png', huge],
      ['mismatch.png', jpegNamedPng],
      ['bad$name.png', tiny(1)],
      ['photo.webp', Buffer.from('RIFF0000WEBPVP8 ')],
      ['no-licence.png', tiny(2), tagged('Unlicensed', ['texture'], null)],
      ['untagged.png', tiny(3)],
    ],
  });
  symlinkSync('/etc/hosts', join(box.dir, 'inbox', 'linked.png'));
  const index = box.reindex().index;
  const arch = index.assets.find((a) => a.id === box.ids['warm-window-arch.png']);
  assert.deepEqual([arch.width, arch.height, arch.orientation, arch.format, arch.status], [600, 800, 'portrait', 'png', 'ready']);
  // Files are indexed in name order, so the first copy is canonical and the later one is a duplicate.
  assert.equal(arch.file, 'copy-of-arch.png');
  assert.deepEqual(arch.duplicates, ['warm-window-arch.png']);
  const reasons = Object.fromEntries(index.rejected.map((r) => [r.file, r.reason]));
  assert.match(reasons['notes.png'], /Unsupported image format/);
  assert.match(reasons['huge.png'], /exceeds 4096 px/);
  assert.match(reasons['mismatch.png'], /Extension does not match jpeg/);
  assert.match(reasons['bad$name.png'], /Unsupported file name/);
  assert.match(reasons['photo.webp'], /Unsupported file name or extension/);
  assert.match(reasons['linked.png'], /Not a regular file/);
  assert.equal(index.assets.find((a) => a.file === 'no-licence.png').status, 'unlicensed');
  assert.equal(index.assets.find((a) => a.file === 'untagged.png').status, 'untagged');
  assert.deepEqual(index.totals, { files: 12, unique: 5, ready: 3, rejected: 6 });
  // Re-indexing unchanged files gives an identical index (incremental and deterministic).
  assert.deepEqual(scanAssets(box.root), index);
});

test('metadata is validated and must name its own asset', (t) => {
  const bytes = tiny(4);
  const box = library(t, { extra: [['wrong.png', bytes, { ...tagged('Bad colour', ['x']), color: { tone: 'light', temperature: 'warm', dominant: ['orange'] } }]] });
  assert.match(box.lib.index.rejected.find((r) => r.file === 'wrong.png').reason, /metadata\/asset-[0-9a-f]{12}\.json is invalid/);
  writeFileSync(join(box.dir, 'metadata', `${idOf(bytes)}.json`), JSON.stringify({ ...tagged('Other', ['x']), id: 'asset-000000000000' }));
  assert.match(scanAssets(box.root).rejected.find((r) => r.file === 'wrong.png').reason, /id mismatch/);
});

test('image signature inspection enforces formats, dimensions and byte limits', () => {
  assert.deepEqual(inspectImage(tiny(5)), { format: 'png', width: 16, height: 12 });
  const gif = Buffer.from('GIF89a\x40\x00\x20\x00' + '\0'.repeat(20), 'latin1');
  assert.deepEqual(inspectImage(gif), { format: 'gif', width: 64, height: 32 });
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 17, 8, 0, 90, 0, 160, 3, ...Array(12).fill(0)]);
  assert.deepEqual(inspectImage(jpeg), { format: 'jpeg', width: 160, height: 90 });
  const square = encodePng(4, 4, () => [0, 0, 0]);
  square.writeUInt32BE(4096, 16); square.writeUInt32BE(4096, 20);
  assert.equal(inspectImage(square).width, 4096);
  square.writeUInt32BE(0, 20);
  assert.throws(() => inspectImage(square), /zero width or height/);
  assert.throws(() => inspectImage(Buffer.alloc(MAX_ASSET_BYTES + 1)), /exceeds 4000000 bytes/);
  assert.throws(() => inspectImage(Buffer.from([0x89, 0x50])), /truncated/);
});

test('search is deterministic, uses subject, mood, orientation, aspect and colour, and hides unready assets', (t) => {
  const box = library(t, { extra: [['no-licence.png', tiny(2), tagged('Unlicensed arch', ['arch'], null)]] });
  const warm = { query: 'warm calm arch with window light', orientation: 'portrait' };
  const first = searchAssets(warm, box.lib);
  assert.equal(first.assets[0].id, box.ids['warm-window-arch.png']);
  assert.deepEqual(searchAssets(warm, box.lib), first);
  assert.ok(first.assets.every((a) => a.title !== 'Unlicensed arch'));
  assert.equal(first.total, 3);
  const wide = searchAssets({ query: 'calm landscape horizon', orientation: 'landscape', aspect: 16 / 9, temperature: 'cool' }, box.lib);
  assert.equal(wide.assets[0].id, box.ids['cool-horizon-field.png']);
  assert.deepEqual(Object.keys(wide.assets[0]).sort(), ['art', 'color', 'id', 'license', 'mood', 'orientation', 'score', 'size', 'subjects', 'title']);
  // Synonyms: "serene ocean" → calm, horizon.
  assert.equal(searchAssets({ query: 'serene ocean' }, box.lib).assets[0].id, box.ids['cool-horizon-field.png']);
  // Orientation alone never makes an unrelated image relevant.
  const none = searchAssets({ query: 'stethoscope close-up', orientation: 'square' }, box.lib);
  assert.deepEqual(none.assets, []);
  assert.match(none.note, /use the placeholder/);
  assert.match(searchAssets({ query: 'anything at all' }, loadAssets(pathToFileURL(join(box.dir, 'missing') + '/'))).note, /library is empty/);
});

test('search inputs are bounded and responses stay compact', (t) => {
  const box = library(t);
  for (const bad of [{ query: 'ab' }, { query: 'x'.repeat(301) }, { query: 'warm arch', k: 0 }, { query: 'warm arch', k: 7 },
    { query: 'warm arch', path: '../inbox' }, { query: 'warm arch', orientation: 'diagonal' }, { query: 'warm arch', aspect: 9 }]) {
    assert.throws(() => searchAssets(bad, box.lib), JSON.stringify(bad));
  }
  const json = JSON.stringify(searchAssets({ query: 'warm calm light arch horizon circle', k: 6 }, box.lib));
  assert.ok(Buffer.byteLength(json) < 1200, `${Buffer.byteLength(json)} bytes`);
  assert.doesNotMatch(json, /inbox|sha256|\.png|base64|dominant/);
});

test('only indexed, unchanged assets resolve; paths and traversal are rejected', (t) => {
  const box = library(t, { extra: [['untagged.png', tiny(3)]] });
  const arch = box.ids['warm-window-arch.png'];
  assert.equal(readAsset(arch, box.lib).bytes.length > 0, true);
  for (const id of ['../../etc/passwd', '/etc/hosts', 'inbox/warm-window-arch.png', 'asset-../../../x', 'ASSET-ABCDEFABCDEF']) {
    assert.throws(() => readAsset(id, box.lib), /is not an asset ID/, id);
  }
  assert.throws(() => readAsset('asset-000000000000', box.lib), /Unknown asset/);
  assert.throws(() => readAsset(idOf(tiny(3)), box.lib), /is untagged/);
  // Changing the file after indexing is detected by hash.
  writeFileSync(join(box.dir, 'inbox', 'warm-window-arch.png'), tiny(9));
  assert.throws(() => readAsset(arch, box.lib), /changed since indexing/);
  rmSync(join(box.dir, 'inbox', 'warm-window-arch.png'));
  assert.throws(() => readAsset(arch, box.lib), /missing from inbox\//);
  // A blueprint cannot smuggle a path in place of an asset ID.
  assert.throws(() => compileBlueprint({ version: 1, name: 'x', root: { kind: 'stack', width: 400, children: [{ kind: 'image', height: 100, asset: '../inbox/a.png' }] } }), /root\.children\.0\.asset/);
});

test('designs attach each library image once, with recorded provenance, within count and byte budgets', (t) => {
  const box = library(t, { metadata: { 'warm-window-arch.png': { source: { ...sampleLicense, author: 'Studio North', attribution: 'Photo: Studio North' } } } });
  const arch = box.ids['warm-window-arch.png'];
  const blueprint = { version: 1, name: 'Assets', root: { kind: 'stack', width: 800, children: [
    { kind: 'image', asset: arch, height: 300 }, { kind: 'image', asset: arch, height: 100 }, { kind: 'image', height: 100 },
  ] } };
  const { design, images } = resolveDesignAssets(compileBlueprint(blueprint), () => box.lib);
  assert.deepEqual(Object.keys(images), [arch]);
  assert.equal(Buffer.from(images[arch], 'base64').length, readAsset(arch, box.lib).bytes.length);
  assert.deepEqual(design.assets.find((a) => a.id === arch), { id: arch, source: 'Studio North', license: sampleLicense.license });
  assert.ok(design.assets.some((a) => a.id === 'placeholder'));
  // Legacy and placeholder-only designs carry no image bytes and never touch the library.
  assert.equal(resolveDesignAssets(compileBlueprint({ ...blueprint, root: { ...blueprint.root, children: [{ kind: 'image', height: 90 }] } }), () => { throw new Error('not loaded'); }).images, undefined);

  const many = Array.from({ length: 7 }, (_, i) => tiny(40 + i));
  const crowd = library(t, { extra: many.map((bytes, i) => [`m${i}.png`, bytes, tagged(`M${i}`, ['texture'])]) });
  const seven = { version: 1, name: 'Seven', root: { kind: 'stack', width: 800, children: many.map((b) => ({ kind: 'image', asset: idOf(b), height: 40 })) } };
  assert.throws(() => resolveDesignAssets(compileBlueprint(seven), () => crowd.lib), /at most 6 library images/);

  const heavy = Array.from({ length: 3 }, () => encodePng(1080, 1080, () => [...randomBytes(3)]));
  assert.ok(heavy.every((b) => b.length > 3_400_000 && b.length < MAX_ASSET_BYTES));
  const big = library(t, { extra: heavy.map((bytes, i) => [`h${i}.png`, bytes, tagged(`H${i}`, ['noise'])]) });
  const three = { version: 1, name: 'Heavy', root: { kind: 'stack', width: 800, children: heavy.map((b) => ({ kind: 'image', asset: idOf(b), height: 40 })) } };
  assert.throws(() => resolveDesignAssets(compileBlueprint(three), () => big.lib), /exceed 10000000 bytes/);
});

test('MCP asset tools are read-only, compact, and create_design sends bytes only to the bridge', async (t) => {
  const box = library(t);
  const arch = box.ids['warm-window-arch.png'];
  const broker = createSessionBroker();
  const server = createMcp(attachLocal(broker, 'assets'), { assets: box.root });
  const client = new Client({ name: 'assets', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  t.after(() => client.close());
  const call = (name, args) => client.callTool({ name, arguments: args });

  // Works before Figma approval.
  const found = JSON.parse((await call('search_assets', { query: 'warm arch window light', orientation: 'portrait' })).content[0].text);
  assert.equal(found.assets[0].id, arch);
  // The SDK strips undeclared arguments, so a smuggled path has no effect on the result.
  const smuggled = await call('search_assets', { query: 'warm arch window light', orientation: 'portrait', path: '/etc' });
  assert.deepEqual(JSON.parse(smuggled.content[0].text), found);
  const preview = await call('get_asset_preview', { id: arch });
  assert.equal(preview.content[0].type, 'image');
  assert.ok(['image/png', 'image/jpeg'].includes(preview.content[0].mimeType));
  assert.deepEqual(preview.structuredContent, { id: arch, size: '600x800' });
  assert.equal((await call('get_asset_preview', { id: '../inbox/warm-window-arch.png' })).isError, true);
  assert.equal((await call('get_asset_preview', { id: 'asset-000000000000' })).isError, true);

  const status = JSON.parse((await call('get_connection_status', {})).content[0].text);
  const identity = broker.approve({ code: status.approvalCode, document: 'Doc', page: 'Page' });
  const unknown = await call('create_design', { blueprint: { version: 1, name: 'U', root: { kind: 'stack', width: 400, children: [{ kind: 'image', asset: 'asset-000000000000', height: 90 }] } } });
  assert.equal(unknown.isError, true);
  assert.match(unknown.content[0].text, /Unknown asset/);
  assert.equal(broker.poll(identity), null, 'nothing dispatched for an unknown asset');

  const creation = call('create_design', { blueprint: { version: 1, name: 'A', root: { kind: 'stack', width: 400, children: [{ kind: 'image', asset: arch, height: 200 }, { kind: 'image', asset: arch, height: 90 }] } } });
  await new Promise((resolve) => setImmediate(resolve));
  const job = broker.poll(identity);
  assert.deepEqual(Object.keys(job.command.images), [arch]);
  assert.equal(job.command.design.assets[0].license, sampleLicense.license);
  broker.complete({ ...identity, requestId: job.requestId, result: { type: 'create_design', output: { nodeId: '9:1' } } });
  const reply = await creation;
  assert.deepEqual(JSON.parse(reply.content[0].text), { nodeId: '9:1' });
  assert.ok(Buffer.byteLength(JSON.stringify(reply.content)) < 100, 'no image bytes in the AI-facing result');
});

test('the CLI search matches the MCP implementation', (t) => {
  const box = library(t);
  const cli = JSON.parse(execFileSync(process.execPath, ['scripts/asset-library.mjs', 'search', 'warm calm arch'], {
    encoding: 'utf8', env: { ...process.env, ASSET_LIBRARY: box.dir }, stdio: ['ignore', 'pipe', 'ignore'],
  }));
  assert.deepEqual(cli, searchAssets({ query: 'warm calm arch' }, box.lib));
});
