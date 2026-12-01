import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { attachLocal, createSessionBroker } from '../mcp/session.ts';
import { createMcp } from '../mcp/tools.ts';
import { commandInput, commandResult } from '../src/bridge.ts';

const blueprint = { version: 1, name: 'Section', root: { kind: 'stack', width: 1440, children: [] } };

test('create_design forwards appendTo to the bridge and returns the page container ID', async (t) => {
  const broker = createSessionBroker();
  const server = createMcp(attachLocal(broker, 'append'));
  const client = new Client({ name: 'append', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  t.after(() => client.close());
  const status = JSON.parse((await client.callTool({ name: 'get_connection_status', arguments: {} })).content[0].text);
  const identity = broker.approve({ code: status.approvalCode, document: 'D', page: 'P' });
  const pending = client.callTool({ name: 'create_design', arguments: { blueprint, appendTo: '12:34' } });
  await new Promise((resolve) => setImmediate(resolve));
  const job = broker.poll(identity);
  assert.equal(job.command.appendTo, '12:34');
  broker.complete({ ...identity, requestId: job.requestId, result: { type: 'create_design', output: { nodeId: '12:99', pageId: '12:50' } } });
  assert.deepEqual(JSON.parse((await pending).content[0].text), { nodeId: '12:99', pageId: '12:50' });
});

test('bridge schemas bound appendTo and accept pageId', () => {
  assert.equal(commandInput.safeParse({ type: 'create_design', design: {}, appendTo: 'x'.repeat(81) }).success, false);
  assert.equal(commandInput.safeParse({ type: 'create_design', design: {}, appendTo: '1:2' }).success, true);
  assert.equal(commandResult.safeParse({ type: 'create_design', output: { nodeId: '1:3', pageId: '1:2' } }).success, true);
});
