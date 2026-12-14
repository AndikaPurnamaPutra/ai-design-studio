import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { attachLocal, createSessionBroker } from '../mcp/session.ts';
import { createMcp } from '../mcp/tools.ts';
import { commandInput } from '../src/bridge.ts';
import { MAX_EDITS } from '../src/schema/canvas.ts';

async function setup(t) {
  const broker = createSessionBroker();
  const server = createMcp(attachLocal(broker, 'canvas'));
  const client = new Client({ name: 'canvas', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  t.after(() => client.close());
  const status = JSON.parse((await client.callTool({ name: 'get_connection_status', arguments: {} })).content[0].text);
  return { broker, client, identity: broker.approve({ code: status.approvalCode, document: 'D', page: 'P' }) };
}

test('inspect_design and edit_design reach the bridge as typed commands', async (t) => {
  const { broker, client, identity } = await setup(t);
  const inspecting = client.callTool({ name: 'inspect_design', arguments: { nodeId: '1:2', depth: 2 } });
  await new Promise((r) => setImmediate(r));
  const job = broker.poll(identity);
  assert.deepEqual(job.command, { type: 'inspect_design', query: { nodeId: '1:2', depth: 2 } });
  const tree = { page: 'P', node: { id: '1:2', type: 'FRAME', name: 'Hero', x: 0, y: 0, w: 1440, h: 900, owned: true } };
  broker.complete({ ...identity, requestId: job.requestId, result: { type: 'inspect_design', output: tree } });
  assert.deepEqual(JSON.parse((await inspecting).content[0].text), tree);

  const edits = [{ op: 'text', id: '1:3', text: 'Hello' }, { op: 'fill', id: '1:4', color: '#C2522B' }];
  const editing = client.callTool({ name: 'edit_design', arguments: { edits } });
  await new Promise((r) => setImmediate(r));
  const editJob = broker.poll(identity);
  assert.deepEqual(editJob.command, { type: 'edit_design', edits });
  broker.complete({ ...identity, requestId: editJob.requestId, result: { type: 'edit_design', output: { applied: 2 } } });
  assert.deepEqual(JSON.parse((await editing).content[0].text), { applied: 2 });
});

test('edit operations are validated before dispatch', async (t) => {
  const { broker, client, identity } = await setup(t);
  const bad = [
    [{ op: 'eval', id: '1:2', code: 'figma.root.remove()' }],
    [{ op: 'fill', id: '1:2', color: 'red' }],
    [{ op: 'resize', id: '1:2' }],
    [{ op: 'text', id: '1:2', text: '' }],
    [{ op: 'layout', id: '1:2' }],
    [{ op: 'layout', id: '1:2', pad: [1, 2, 3] }],
    [{ op: 'layout', id: '1:2', justify: 'around' }],
    [{ op: 'order', id: '1:2', index: -1 }],
    [{ op: 'radius', id: '1:2', radius: [1, 2] }],
    [{ op: 'stroke', id: '1:2' }],
    [{ op: 'stroke', id: '1:2', weight: 500 }],
    [{ op: 'recolor', id: '1:2', color: 'green' }],
    Array.from({ length: MAX_EDITS + 1 }, () => ({ op: 'rename', id: '1:2', name: 'x' })),
    [],
  ];
  for (const edits of bad) {
    assert.equal((await client.callTool({ name: 'edit_design', arguments: { edits } })).isError, true, JSON.stringify(edits).slice(0, 60));
  }
  assert.equal((await client.callTool({ name: 'inspect_design', arguments: { depth: 9 } })).isError, true);
  assert.equal(broker.poll(identity), null, 'nothing reached the bridge');
  assert.equal(commandInput.safeParse({ type: 'edit_design', edits: [{ op: 'remove', id: '1:2', extra: 1 }] }).success, false);
});

test('the new edit operations and get_blueprint reach the bridge as typed commands', async (t) => {
  const { broker, client, identity } = await setup(t);
  const edits = [
    { op: 'layout', id: '1:2', gap: 24, pad: [8, 16, 8, 16], align: 'center', justify: 'space-between' },
    { op: 'order', id: '1:3', index: 0 },
    { op: 'radius', id: '1:4', radius: [12, 12, 0, 0] },
    { op: 'stroke', id: '1:4', color: '#151412', opacity: 0.2, weight: [1, 0, 0, 0], align: 'inside' },
    { op: 'recolor', id: '1:5', color: '#00804B' },
  ];
  const editing = client.callTool({ name: 'edit_design', arguments: { edits } });
  await new Promise((r) => setImmediate(r));
  const editJob = broker.poll(identity);
  assert.deepEqual(editJob.command, { type: 'edit_design', edits });
  broker.complete({ ...identity, requestId: editJob.requestId, result: { type: 'edit_design', output: { applied: 5 } } });
  assert.equal(JSON.parse((await editing).content[0].text).applied, 5);

  const reading = client.callTool({ name: 'get_blueprint', arguments: { nodeId: '1:3' } });
  await new Promise((r) => setImmediate(r));
  const job = broker.poll(identity);
  assert.deepEqual(job.command, { type: 'get_blueprint', query: { nodeId: '1:3' } });
  const record = { nodeId: '1:2', name: 'Hero', kind: 'blueprint', source: '{"version":1,"name":"Hero"}', savedAt: '2026-12-09T00:00:00.000Z',
    edits: [{ at: '2026-12-09T00:01:00.000Z', path: 'Copy / Headline', op: { op: 'text', id: '1:3', text: 'Hi' } }] };
  broker.complete({ ...identity, requestId: job.requestId, result: { type: 'get_blueprint', output: record } });
  const reply = JSON.parse((await reading).content[0].text);
  assert.deepEqual(reply.blueprint, { version: 1, name: 'Hero' });
  assert.equal(reply.source, undefined);
  assert.equal(reply.edits[0].path, 'Copy / Headline');
});

test('create_design sends its blueprint as the source to keep', async (t) => {
  const { broker, client, identity } = await setup(t);
  const blueprint = { version: 1, name: 'Kept', root: { kind: 'stack', name: 'Kept', width: 400, children: [] } };
  const creating = client.callTool({ name: 'create_design', arguments: { blueprint } });
  await new Promise((r) => setImmediate(r));
  const job = broker.poll(identity);
  assert.deepEqual(job.command.source, { kind: 'blueprint', json: JSON.stringify(blueprint) });
  broker.complete({ ...identity, requestId: job.requestId, result: { type: 'create_design', output: { nodeId: '9:9' } } });
  assert.equal(JSON.parse((await creating).content[0].text).nodeId, '9:9');
});
