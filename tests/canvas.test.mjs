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
