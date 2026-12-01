// Real child-process tests for the shared bridge. Opt-in: TEST_MCP_LOOPBACK=1 node --test tests/bridge.test.mjs
// Each test uses its own port and state directory, so a running user bridge on 3848 is never touched.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { encodePng } from '../scripts/synthetic-png.mjs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import blueprint from './fixtures/forma-blueprint.json' with { type: 'json' };

const skip = process.env.TEST_MCP_LOOPBACK !== '1';
const fixture = JSON.parse(readFileSync(new URL('../src/fixtures/forma.json', import.meta.url)));
const input = { document: 'Test file', page: 'Test page' };
const output = { type: 'create_design', output: { nodeId: '1:23' } };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const result = (reply) => JSON.parse(reply.content[0].text);
let nextPort = 40_000 + Math.floor(Math.random() * 15_000);

async function waitFor(check, label, timeoutMs = 8_000) {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${label}`);
    await sleep(50);
  }
}

function alive(pid) {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

/** Isolated environment: own port, own state directory, and cleanup of the bridge it started. */
function sandbox(t, extra = {}) {
  const port = nextPort++;
  const home = mkdtempSync(join(tmpdir(), 'ads-bridge-'));
  const env = {
    ...process.env, AI_DESIGN_STUDIO_BRIDGE_PORT: String(port), AI_DESIGN_STUDIO_HOME: home,
    AI_DESIGN_STUDIO_BRIDGE_IDLE_MS: '1500', ...extra,
  };
  const stateFile = join(home, `bridge-${port}.json`);
  const state = () => existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : undefined;
  const clients = [];
  const pids = new Set();
  async function start(name = 'test') {
    const client = new Client({ name, version: '1' });
    const transport = new StdioClientTransport({ command: process.execPath, args: ['mcp/index.ts'], env: { ...env, AI_DESIGN_STUDIO_CLIENT_LABEL: name }, stderr: 'ignore' });
    await client.connect(transport);
    clients.push(client);
    return { client, transport, call: (tool, args = {}) => client.callTool({ name: tool, arguments: args }) };
  }
  const post = (path, payload) => fetch(`http://localhost:${port}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'null' }, body: JSON.stringify(payload),
  });
  async function connectFigma(mcp) {
    const status = result(await mcp.call('get_connection_status'));
    const reply = await post('/connect', { ...input, code: status.approvalCode });
    assert.equal(reply.status, 200);
    const { resume, ...identity } = await reply.json();
    assert.match(resume, /^[0-9a-f]{32}$/);
    return identity;
  }
  async function nextJob(identity) {
    return waitFor(async () => (await (await post('/poll', identity)).json()).command, 'a Figma command');
  }
  async function bridgePid() {
    const pid = await waitFor(() => state()?.pid, 'bridge state file');
    pids.add(pid);
    return pid;
  }
  t.after(async () => {
    await Promise.allSettled(clients.map((client) => client.close()));
    for (const pid of [...pids, state()?.pid].filter(Boolean)) if (alive(pid)) process.kill(pid, 'SIGTERM');
    rmSync(home, { recursive: true, force: true });
  });
  return { port, env, state, start, post, connectFigma, nextJob, bridgePid };
}

test('simultaneous clients share one bridge; later clients discover it', { skip }, async (t) => {
  const box = sandbox(t);
  const [a, b] = await Promise.all([box.start('a'), box.start('b')]);
  const [sa, sb] = await Promise.all([a.call('get_connection_status', { details: true }), b.call('get_connection_status', { details: true })].map(async (p) => result(await p)));
  assert.equal(sa.bridge, 'ok');
  assert.equal(sb.bridge, 'ok');
  const pid = await box.bridgePid();
  const c = await box.start('c');
  const sc = result(await c.call('get_connection_status', { details: true }));
  assert.equal(sc.bridge, 'ok');
  for (const status of [sa, sb, sc]) assert.equal(status.bridgeInfo.pid, pid);
  assert.equal(new Set([sa.approvalCode, sb.approvalCode, sc.approvalCode]).size, 3);
  assert.equal(box.state().pid, pid);
});

test('unrelated listener on the port is reported, STDIO keeps working, nothing is killed', { skip }, async (t) => {
  const box = sandbox(t);
  const foreign = createServer((_request, response) => response.end('not a bridge'));
  await new Promise((resolve) => foreign.listen(box.port, '127.0.0.1', resolve));
  t.after(() => foreign.close());
  const a = await box.start();
  assert.equal((await a.client.listTools()).tools.length, 10);
  const status = result(await a.call('get_connection_status'));
  assert.equal(status.mcp, 'ok');
  assert.equal(status.bridge, 'unavailable');
  assert.equal(status.error.code, 'BRIDGE_PORT_IN_USE');
  assert.match(status.error.action, /lsof/);
  assert.equal((await a.call('get_available_fonts', { families: ['Inter'] })).isError, true);
  assert.ok(foreign.listening);
  assert.equal(result(await a.call('get_design_guidelines')).guidance.length > 0, true);
});

// Priority 4: an older bridge of ours is replaced automatically; anything unverified or newer is left alone.
async function fakeBridge(t, box, protocol, writeState = true) {
  const { spawn } = await import('node:child_process');
  const child = spawn(process.execPath, ['tests/fixtures/old-bridge.mjs', String(box.port), join(box.env.AI_DESIGN_STUDIO_HOME, `bridge-${box.port}.json`), String(protocol), writeState ? '1' : '0'], { stdio: ['ignore', 'pipe', 'ignore'] });
  await new Promise((resolve) => child.stdout.once('data', resolve));
  const exited = new Promise((resolve) => child.once('exit', resolve));
  t.after(() => { if (child.exitCode === null) child.kill('SIGTERM'); });
  return { child, exited };
}

test('an older verified bridge is stopped and replaced by this version', { skip }, async (t) => {
  const box = sandbox(t);
  const old = await fakeBridge(t, box, 1);
  const a = await box.start();
  const status = result(await a.call('get_connection_status', { details: true }));
  assert.equal(status.bridge, 'ok', JSON.stringify(status.error));
  await old.exited;
  assert.notEqual(status.bridgeInfo.pid, old.child.pid);
  assert.equal(await box.bridgePid(), status.bridgeInfo.pid);
});

test('an unverified or newer bridge is never stopped', { skip }, async (t) => {
  for (const [protocol, writeState] of [[1, false], [99, true]]) {
    const box = sandbox(t);
    const other = await fakeBridge(t, box, protocol, writeState);
    const a = await box.start();
    const status = result(await a.call('get_connection_status'));
    assert.equal(status.error.code, 'BRIDGE_INCOMPATIBLE');
    assert.equal(other.child.exitCode, null, `protocol ${protocol} bridge must keep running`);
    other.child.kill('SIGTERM');
    await other.exited;
  }
});

test('single client renders legacy and Blueprint designs through the shared bridge', { skip }, async (t) => {
  const box = sandbox(t);
  const a = await box.start();
  assert.equal(result(await a.call('get_connection_status')).bridge, 'ok');
  assert.equal((await box.post('/connect', { ...input, code: '0'.repeat(32) })).status, 409);
  const figma = await box.connectFigma(a);
  const status = result(await a.call('get_connection_status'));
  assert.deepEqual([status.connected, status.authorized, status.page], [true, true, input.page]);

  const legacy = a.call('create_design', { design: fixture });
  const job = await box.nextJob(figma);
  assert.equal(job.command.design.root.name, fixture.root.name);
  assert.equal((await box.post('/check', { ...figma, requestId: job.requestId })).status, 200);
  assert.equal((await box.post('/result', { ...figma, requestId: job.requestId, result: output })).status, 200);
  assert.deepEqual(result(await legacy), output.output);

  const compact = a.call('create_design', { blueprint });
  const compactJob = await box.nextJob(figma);
  assert.equal(compactJob.command.design.root.width.value, 1440);
  await box.post('/result', { ...figma, requestId: compactJob.requestId, result: { type: 'create_design', output: { nodeId: '1:24' } } });
  assert.deepEqual(result(await compact), { nodeId: '1:24' });
  assert.equal((await box.post('/disconnect', figma)).status, 200);
  assert.equal(result(await a.call('get_connection_status')).connected, false);
});

test('other clients cannot use, see, or take over an approved session', { skip }, async (t) => {
  const box = sandbox(t);
  const [a, b] = await Promise.all([box.start('a'), box.start('b')]);
  const figma = await box.connectFigma(a);
  const other = result(await b.call('get_connection_status'));
  assert.equal(other.authorized, false);
  assert.match(other.note, /another MCP client/);
  assert.equal(other.document, undefined);
  const denied = await b.call('create_design', { design: fixture });
  assert.equal(denied.isError, true);
  assert.match(denied.content[0].text, /not approved/);
  assert.equal((await box.post('/connect', { ...input, code: other.approvalCode })).status, 409);
  const agentFromBrowser = await fetch(`http://localhost:${box.port}/agent/status`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://www.figma.com' }, body: '{}',
  });
  assert.equal(agentFromBrowser.status, 403);
  const noSecret = await fetch(`http://localhost:${box.port}/agent/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'x' }),
  });
  assert.equal(noSecret.status, 401);
  assert.equal((await (await box.post('/poll', figma)).json()).command, null);
});

test('concurrent mutations are serialized in arrival order', { skip }, async (t) => {
  const box = sandbox(t);
  const a = await box.start();
  const figma = await box.connectFigma(a);
  const first = a.call('create_design', { design: { ...fixture, root: { ...fixture.root, name: 'First' } } });
  const firstJob = await box.nextJob(figma);
  const second = a.call('create_design', { design: { ...fixture, root: { ...fixture.root, name: 'Second' } } });
  await sleep(200);
  assert.equal((await (await box.post('/poll', figma)).json()).command, null, 'second command must wait');
  assert.equal(firstJob.command.design.root.name, 'First');
  await box.post('/result', { ...figma, requestId: firstJob.requestId, result: output });
  assert.deepEqual(result(await first), output.output);
  const secondJob = await box.nextJob(figma);
  assert.equal(secondJob.command.design.root.name, 'Second');
  await box.post('/result', { ...figma, requestId: secondJob.requestId, result: { type: 'create_design', output: { nodeId: '2:1' } } });
  assert.deepEqual(result(await second), { nodeId: '2:1' });
});

test('one client disconnecting leaves the other authorized; a restarted owner reclaims the session', { skip }, async (t) => {
  const box = sandbox(t, { AI_DESIGN_STUDIO_CLIENT_LEASE_MS: '1500' });
  const [a, b] = await Promise.all([box.start('a'), box.start('b')]);
  const figma = await box.connectFigma(a);
  const pid = await box.bridgePid();
  await b.client.close();
  await sleep(300);
  assert.equal(result(await a.call('get_connection_status')).connected, true);
  const fonts = a.call('get_available_fonts', { families: ['Inter'] });
  const job = await box.nextJob(figma);
  const families = { families: [{ family: 'Inter', styles: ['Regular'] }] };
  await box.post('/result', { ...figma, requestId: job.requestId, result: { type: 'get_available_fonts', output: families } });
  assert.deepEqual(result(await fonts), families);
  // A crashed adapter (no unregister) loses ownership by lease expiry; the Figma session stays for its restart.
  process.kill(a.transport.pid, 'SIGKILL');
  const other = await box.start('other');
  await sleep(2_000);
  assert.equal((await box.post('/poll', figma)).status, 200);
  assert.equal(result(await other.call('get_connection_status')).authorized, false);
  const restarted = await box.start('a');
  assert.equal(result(await restarted.call('get_connection_status')).authorized, true);
  assert.equal(alive(pid), true, 'bridge survives a crashed client');
});

test('after a bridge restart the plugin resumes from the private grant file without a code', { skip }, async (t) => {
  const box = sandbox(t);
  const a = await box.start('a');
  const status = result(await a.call('get_connection_status'));
  const { resume } = await (await box.post('/connect', { ...input, code: status.approvalCode })).json();
  const grantFile = join(box.env.AI_DESIGN_STUDIO_HOME, `grants-${box.port}.json`);
  assert.equal(statSync(grantFile).mode & 0o777, 0o600);
  assert.ok(!readFileSync(grantFile, 'utf8').includes(resume), 'only the hash is stored');
  const pid = await box.bridgePid();
  process.kill(pid, 'SIGTERM');
  await waitFor(() => !alive(pid), 'old bridge exit');
  assert.equal(result(await a.call('get_connection_status')).authorized, false); // starts a new bridge
  assert.equal((await box.post('/resume', { resume, document: input.document, page: 'Elsewhere' })).status, 409);
  const resumed = await box.post('/resume', { resume, ...input });
  assert.equal(resumed.status, 200);
  assert.equal(result(await a.call('get_connection_status')).authorized, true);
  assert.equal((await box.post('/disconnect', await resumed.json())).status, 200);
  assert.equal((await box.post('/resume', { resume, ...input })).status, 409, 'Disconnect revokes the grant');
});

test('bridge restart is recovered transparently on the next call', { skip }, async (t) => {
  const box = sandbox(t);
  const a = await box.start();
  assert.equal(result(await a.call('get_connection_status')).bridge, 'ok');
  const first = await box.bridgePid();
  process.kill(first, 'SIGTERM');
  await waitFor(() => !alive(first), 'bridge exit');
  const status = result(await a.call('get_connection_status', { details: true }));
  assert.equal(status.bridge, 'ok');
  const second = await box.bridgePid();
  assert.notEqual(second, first);
  assert.equal(status.recoveries, 1);
  assert.equal(status.connected, false);
});

test('idle bridge shuts down cleanly after the last client leaves', { skip }, async (t) => {
  const box = sandbox(t);
  const a = await box.start();
  assert.equal(result(await a.call('get_connection_status')).bridge, 'ok');
  const pid = await box.bridgePid();
  await a.client.close();
  await waitFor(() => !alive(pid), 'idle shutdown', 10_000);
  assert.equal(box.state(), undefined, 'state file removed');
});

test('library images travel MCP → shared bridge → plugin only for the approved client', { skip }, async (t) => {
  // A real 3.4 MB+ PNG proves the larger execute budget; the AI-facing reply stays tiny.
  const lib = mkdtempSync(join(tmpdir(), 'ads-lib-'));
  t.after(() => rmSync(lib, { recursive: true, force: true }));
  mkdirSync(join(lib, 'inbox'));
  mkdirSync(join(lib, 'metadata'));
  const png = encodePng(1080, 1080, () => [...randomBytes(3)]);
  const id = `asset-${createHash('sha256').update(png).digest('hex').slice(0, 12)}`;
  writeFileSync(join(lib, 'inbox', 'noise.png'), png);
  writeFileSync(join(lib, 'metadata', `${id}.json`), JSON.stringify({
    id, title: 'Noise', category: null, subjects: ['noise'], mood: [], art: [], color: { tone: null, temperature: null, dominant: [] },
    source: { url: null, author: null, license: 'Synthetic', attribution: null },
  }));
  const { scanAssets } = await import('../mcp/assets.ts');
  writeFileSync(join(lib, 'index.json'), JSON.stringify(scanAssets(new URL(`file://${lib}/`))));

  const box = sandbox(t, { AI_DESIGN_STUDIO_ASSET_LIBRARY: lib });
  const [a, b] = await Promise.all([box.start('a'), box.start('b')]);
  assert.equal(result(await a.call('search_assets', { query: 'noise texture' })).assets[0].id, id);
  const figma = await box.connectFigma(a);
  const design = { version: 1, name: 'Asset', root: { kind: 'stack', width: 600, children: [{ kind: 'image', asset: id, height: 300 }, { kind: 'image', asset: id, height: 100 }] } };
  const denied = await b.call('create_design', { blueprint: design });
  assert.match(denied.content[0].text, /not approved/);
  const pending = a.call('create_design', { blueprint: design });
  const job = await box.nextJob(figma);
  assert.deepEqual(Object.keys(job.command.images), [id]);
  assert.ok(Buffer.from(job.command.images[id], 'base64').equals(png));
  await box.post('/result', { ...figma, requestId: job.requestId, result: output });
  const reply = await pending;
  assert.deepEqual(result(reply), output.output);
  assert.ok(JSON.stringify(reply.content).length < 100);
  const missing = await a.call('create_design', { blueprint: { ...design, root: { ...design.root, children: [{ kind: 'image', asset: 'asset-000000000000', height: 90 }] } } });
  assert.match(missing.content[0].text, /Unknown asset/);
  assert.equal((await (await box.post('/poll', figma)).json()).command, null);
});
