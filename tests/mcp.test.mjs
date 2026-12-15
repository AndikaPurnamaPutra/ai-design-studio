import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { attachLocal, createSessionBroker } from '../mcp/session.ts';
import { createMcp } from '../mcp/tools.ts';
import blueprint from './fixtures/forma-blueprint.json' with { type: 'json' };

const fixture = JSON.parse(readFileSync(new URL('../src/fixtures/forma.json', import.meta.url)));
const input = { document: 'Test file', page: 'Test page' };
const output = { type: 'create_design', output: { nodeId: '1:23', warnings: ['Used Inter Regular for a missing face.'] } };
const names = ['create_design', 'edit_design', 'export_design_preview', 'get_asset_preview', 'get_available_fonts', 'get_blueprint', 'get_connection_status', 'get_design_guidelines', 'get_design_references', 'import_canvas_image', 'import_canvas_reference', 'inspect_design', 'search_assets'];
const call = (client, name, args = {}) => client.callTool({ name, arguments: args });
const result = (reply) => JSON.parse(reply.content[0].text);

test('bridge enforces approval, a single session, and correlated results', async () => {
  const broker = createSessionBroker();
  const owner = broker.register('owner');
  const { approvalCode } = broker.status(owner);
  assert.throws(() => broker.approve({ ...input, code: '0'.repeat(32) }), /invalid or expired/);
  const identity = broker.approve({ ...input, code: approvalCode });
  assert.throws(() => broker.approve({ ...input, code: approvalCode }), /already connected/);
  assert.throws(() => broker.poll({ ...identity, token: approvalCode }), /expired or disconnected/);
  assert.equal(broker.status(owner).page, input.page);
  const creation = broker.execute(owner, { type: 'create_design', design: fixture });
  const queued = broker.execute(owner, { type: 'get_available_fonts', query: { families: ['Inter'] } });
  assert.equal(broker.summary().queued, 1);
  const job = broker.poll(identity);
  assert.equal(broker.poll(identity), null);
  assert.throws(() => broker.complete({ ...identity, requestId: 'wrong', result: output }), /expired or was canceled/);
  broker.check({ ...identity, requestId: job.requestId });
  broker.complete({ ...identity, requestId: job.requestId, result: output });
  assert.deepEqual(await creation, output);
  await new Promise((resolve) => setImmediate(resolve));
  const fontJob = broker.poll(identity);
  assert.equal(fontJob.command.type, 'get_available_fonts');
  broker.revoke(identity);
  await assert.rejects(queued, /disconnected/);
  const next = broker.approve({ ...input, code: broker.status(owner).approvalCode });
  assert.notEqual(next.sessionId, identity.sessionId);
  assert.throws(() => broker.poll(identity), /expired or disconnected/);
});

test('clients are isolated: approval is per client and owner loss ends only its session', async () => {
  const broker = createSessionBroker(20_000, 40);
  const a = broker.register('a');
  const b = broker.register('b');
  const codeA = broker.status(a).approvalCode;
  const codeB = broker.status(b).approvalCode;
  assert.notEqual(codeA, codeB);
  const figma = broker.approve({ ...input, code: codeA });
  assert.equal(broker.status(a).authorized, true);
  const other = broker.status(b);
  assert.equal(other.authorized, false);
  assert.match(other.note, /another MCP client/);
  await assert.rejects(broker.execute(b, { type: 'get_available_fonts', query: { families: ['Inter'] } }), /not approved/);
  await assert.rejects(broker.execute({ ...a, token: b.token }, { type: 'get_available_fonts', query: { families: ['Inter'] } }), /not registered/);
  assert.throws(() => broker.approve({ ...input, code: codeB }), /already connected/);
  broker.unregister(b);
  assert.equal(broker.status(a).connected, true);
  assert.throws(() => broker.status(b), /not registered/);
  broker.unregister(a);
  // The session waits for a restarted client with the same label; others still cannot use it.
  assert.equal(broker.poll(figma), null);
  const c = broker.register('c');
  assert.equal(broker.status(c).authorized, false);
  const again = broker.register('a-restarted', 'a');
  assert.equal(broker.status(again).authorized, true);
  broker.revoke(figma);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(broker.sweep(), true);
  assert.throws(() => broker.touch(c), /not registered/);
});

test('resume grants reconnect the same page without a code and end on Disconnect', async () => {
  const { createGrantStore } = await import('../mcp/grants.ts');
  const grants = createGrantStore();
  const first = createSessionBroker(20_000, 30_000, grants);
  const owner = first.register('mcp-1', 'cwd-x');
  const { resume, ...figma } = first.approve({ ...input, code: first.status(owner).approvalCode });
  assert.match(resume, /^[0-9a-f]{32}$/);
  first.disconnect('bridge stopped');

  // A new bridge (same grant file) accepts the token for the same document and page only.
  const second = createSessionBroker(20_000, 30_000, grants);
  assert.throws(() => second.resume({ resume, document: input.document, page: 'Other page' }), /Pair again/);
  assert.throws(() => second.resume({ resume: '9'.repeat(32), ...input }), /Pair again/);
  const resumed = second.resume({ resume, document: input.document, page: input.page });
  const stranger = second.register('mcp-2', 'cwd-y');
  assert.equal(second.status(stranger).authorized, false);
  const restarted = second.register('mcp-3', 'cwd-x');
  assert.equal(second.status(restarted).authorized, true);
  assert.equal(second.status(stranger).authorized, false, 'the first matching client keeps the session');
  second.revoke(resumed);
  assert.throws(() => second.resume({ resume, document: input.document, page: input.page }), /Pair again/);
  assert.ok(figma.sessionId);
});

test('timed-out and canceled commands cannot be claimed or completed', async () => {
  const broker = createSessionBroker(15);
  const owner = broker.register('owner');
  const identity = broker.approve({ ...input, code: broker.status(owner).approvalCode });
  const expired = broker.execute(owner, { type: 'get_available_fonts', query: { families: ['Inter'] } });
  const job = broker.poll(identity);
  await assert.rejects(expired, /timed out/);
  assert.throws(() => broker.check({ ...identity, requestId: job.requestId }), /expired or was canceled/);
  const controller = new AbortController();
  const pending = broker.execute(owner, { type: 'get_available_fonts', query: { families: ['Inter'] } }, controller.signal);
  await new Promise((resolve) => setImmediate(resolve));
  const canceled = broker.poll(identity);
  controller.abort();
  await assert.rejects(pending, /canceled/);
  assert.throws(() => broker.check({ ...identity, requestId: canceled.requestId }), /expired or was canceled/);
  const blocker = broker.execute(owner, { type: 'get_available_fonts', query: { families: ['Inter'] } });
  const waiting = new AbortController();
  const queued = broker.execute(owner, { type: 'get_available_fonts', query: { families: ['Inter'] } }, waiting.signal);
  waiting.abort();
  await assert.rejects(queued, /canceled/);
  assert.equal(broker.summary().queued, 0);
  await assert.rejects(blocker, /timed out/);
});

test('MCP SDK discovers all tools and validates create_design before dispatch', async (t) => {
  const broker = createSessionBroker();
  const local = attachLocal(broker, 'sdk-test');
  const mcp = createMcp(local);
  const client = new Client({ name: 'test', version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await mcp.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(() => client.close());
  assert.deepEqual((await client.listTools()).tools.map(({ name }) => name).sort(), names);
  const quick = result(await call(client, 'get_design_guidelines'));
  assert.ok(quick.guidance.length && !quick.blueprint);
  assert.equal(result(await call(client, 'get_design_guidelines', { module: 'examples' })).blueprint.version, 1);
  assert.equal((await call(client, 'get_available_fonts')).isError, true);
  assert.equal((await call(client, 'get_available_fonts', { prefix: 'In', limit: 21 })).isError, true);
  assert.equal((await call(client, 'create_design', { design: {} })).isError, true);
  // Read-only reference retrieval works before any Figma approval and never reaches the bridge.
  const refs = result(await call(client, 'get_design_references', { brief: 'healthcare clinic booking' }));
  assert.ok(refs.references.length >= 1 && refs.references.length <= 3);
  const identity = broker.approve({ ...input, code: result(await call(client, 'get_connection_status')).approvalCode });
  const creation = call(client, 'create_design', { design: fixture });
  await new Promise((resolve) => setImmediate(resolve));
  const job = broker.poll(identity);
  broker.complete({ ...identity, requestId: job.requestId, result: output });
  assert.deepEqual(result(await creation), output.output);

  assert.equal((await call(client, 'create_design', { design: fixture, blueprint })).isError, true);
  const compact = call(client, 'create_design', { blueprint });
  await new Promise((resolve) => setImmediate(resolve));
  const compactJob = broker.poll(identity);
  assert.equal(compactJob.command.design.root.width.value, 1440);
  const minimal = { type: 'create_design', output: { nodeId: '1:24' } };
  broker.complete({ ...identity, requestId: compactJob.requestId, result: minimal });
  assert.deepEqual(result(await compact), minimal.output);

  const fonts = call(client, 'get_available_fonts', { families: ['Inter'] });
  await new Promise((resolve) => setImmediate(resolve));
  const fontJob = broker.poll(identity);
  assert.deepEqual(fontJob.command.query, { families: ['Inter'] });
  const matches = { families: [{ family: 'Inter', styles: ['Regular'] }] };
  broker.complete({ ...identity, requestId: fontJob.requestId, result: { type: 'get_available_fonts', output: matches } });
  assert.deepEqual(result(await fonts), matches);

  assert.equal((await call(client, 'export_design_preview', { nodeId: '1:24', maxEdge: 1441 })).isError, true);
  const preview = call(client, 'export_design_preview', { nodeId: '1:24', maxEdge: 800 });
  await new Promise((resolve) => setImmediate(resolve));
  const exportJob = broker.poll(identity);
  assert.equal(exportJob.command.maxEdge, 800);
  const png = readFileSync(new URL('../src/fixtures/placeholder.png', import.meta.url));
  broker.complete({ ...identity, requestId: exportJob.requestId, result: {
    type: 'export_design_preview', output: { nodeId: '1:24', png: png.toString('base64') },
  } });
  const image = await preview;
  assert.deepEqual(image.structuredContent, { width: 760, height: 555, bytes: png.length });
  assert.deepEqual(image.content, [{ type: 'image', mimeType: 'image/png', data: png.toString('base64') }]);
});

test('import_canvas_reference saves the selected image as a pending reference in the design library', async () => {
  const { mkdtempSync, readdirSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const { encodePng } = await import('../scripts/synthetic-png.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'ads-ref-'));
  try {
    const broker = createSessionBroker();
    const local = attachLocal(broker, 'ref-test');
    const identity = broker.approve({ ...input, code: broker.status(local.identity).approvalCode });
    const server = createMcp(local, { library: pathToFileURL(dir + '/') });
    const client = new Client({ name: 'test', version: '1.0.0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    assert.equal((await call(client, 'import_canvas_reference', {})).isError, true, 'a title is required');
    const { tools } = await client.listTools();
    assert.deepEqual(Object.keys(tools.find((t) => t.name === 'import_canvas_reference').inputSchema.properties), ['title'], 'the only input is a title: no path or node ID');
    const png = encodePng(48, 30, (x, y) => [x * 5, y * 8, 120, 255]);
    const send = async (title) => {
      const pending = call(client, 'import_canvas_reference', { title });
      await new Promise((resolve) => setImmediate(resolve));
      const job = broker.poll(identity);
      assert.deepEqual(job.command, { type: 'import_canvas_image' }, 'the plugin command is shared and carries no node ID or path');
      broker.complete({ ...identity, requestId: job.requestId, result: { type: 'import_canvas_image', output: { name: 'Screenshot', data: png.toString('base64') } } });
      const reply = await pending;
      assert.equal(reply.isError, undefined, reply.content?.[0]?.text);
      return reply.structuredContent;
    };
    const saved = await send('Studio homepage hero');
    assert.match(saved.id, /^ref-[0-9a-f]{12}$/);
    assert.equal(saved.status, 'pending');
    assert.equal(saved.size, '48x30');
    assert.equal(saved.file, 'Studio homepage hero.png', 'the file is named after the title');
    assert.match(saved.next, /analysis/);
    assert.deepEqual(readdirSync(join(dir, 'inbox')), [saved.file]);
    const index = JSON.parse(readFileSync(join(dir, 'index.json'), 'utf8'));
    assert.equal(index.references[0].id, saved.id);
    assert.equal(index.references[0].title, 'Studio homepage hero', 'the index keeps the given title');
    const again = await send('Another title');
    assert.equal(again.id, saved.id);
    assert.equal(again.file, saved.file, 'a re-import reuses the stored file');
    assert.equal(again.reused, true);
    assert.deepEqual(readdirSync(join(dir, 'inbox')), [saved.file]);
    const unsafe = await send('../Hero: draft / v2');
    assert.equal(unsafe.file, saved.file, 'same bytes, same file, whatever the title');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('import_canvas_image saves only the selected image, with server-named files, metadata and an index entry', async () => {
  const { mkdtempSync, readdirSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const { encodePng } = await import('../scripts/synthetic-png.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'ads-import-'));
  try {
    const broker = createSessionBroker();
    const local = attachLocal(broker, 'import-test');
    const identity = broker.approve({ ...input, code: broker.status(local.identity).approvalCode });
    const server = createMcp(local, { assets: pathToFileURL(dir + '/') });
    const client = new Client({ name: 'test', version: '1.0.0' });
    const [a, b] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(a), client.connect(b)]);
    const meta = { title: 'Padel ball on blue court', source: 'Lummi (Figma plugin)', license: 'Lummi License (free, no attribution required)', subjects: ['padel', 'ball'] };
    assert.equal((await call(client, 'import_canvas_image', { ...meta, subjects: [] })).isError, true, 'subjects are required');
    const png = encodePng(64, 40, (x, y) => [x * 4, y * 6, 200, 255]);
    const pending = call(client, 'import_canvas_image', meta);
    await new Promise((resolve) => setImmediate(resolve));
    const job = broker.poll(identity);
    assert.deepEqual(job.command, { type: 'import_canvas_image' }, 'the command carries no node ID or path');
    broker.complete({ ...identity, requestId: job.requestId, result: { type: 'import_canvas_image', output: { name: 'Lummi image', data: png.toString('base64') } } });
    const reply = await pending;
    assert.equal(reply.isError, undefined, reply.content?.[0]?.text);
    const saved = reply.structuredContent;
    assert.match(saved.id, /^asset-[0-9a-f]{12}$/);
    assert.equal(saved.status, 'ready');
    assert.equal(saved.size, '64x40');
    assert.match(saved.file, /^padel-ball-on-blue-court-[0-9a-f]{8}\.png$/);
    assert.deepEqual(readdirSync(join(dir, 'inbox')), [saved.file]);
    const stored = JSON.parse(readFileSync(join(dir, 'metadata', `${saved.id}.json`), 'utf8'));
    assert.equal(stored.source.license, meta.license);
    const again = call(client, 'import_canvas_image', { ...meta, title: 'Padel ball, corrected title' });
    await new Promise((resolve) => setImmediate(resolve));
    const job2 = broker.poll(identity);
    broker.complete({ ...identity, requestId: job2.requestId, result: { type: 'import_canvas_image', output: { name: 'Lummi image', data: png.toString('base64') } } });
    const second = (await again).structuredContent;
    assert.equal(second.id, saved.id);
    assert.equal(second.file, saved.file, 'a re-import reuses the stored file');
    assert.deepEqual(readdirSync(join(dir, 'inbox')), [saved.file]);
    assert.equal(JSON.parse(readFileSync(join(dir, 'metadata', `${saved.id}.json`), 'utf8')).title, 'Padel ball, corrected title');
    const search = result(await call(client, 'search_assets', { query: 'padel ball' }));
    assert.equal(search.assets[0].id, saved.id);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
