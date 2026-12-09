import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { compileBlueprint } from '../mcp/blueprint.ts';
import { readIcon, resolveDesignIcons, suggestIcons } from '../mcp/icons.ts';
import { attachLocal, createSessionBroker } from '../mcp/session.ts';
import { createMcp } from '../mcp/tools.ts';
import { checkIconSvg } from '../src/schema/icons.ts';
import { validateDesign } from '../src/schema/design.ts';

const doc = (children) => ({ version: 1, name: 'I', palette: { ink: '#000000', amber: '#FF9900' }, root: { kind: 'stack', width: 400, children } });

test('Blueprint icons compile to fixed square icon nodes with defaults', () => {
  const [icon, bold] = compileBlueprint(doc([
    { kind: 'icon', icon: 'crown-simple', color: 'amber' },
    { kind: 'icon', name: 'Gift', icon: 'gift', weight: 'bold', size: 20, color: 'ink' },
  ])).root.children;
  assert.deepEqual([icon.type, icon.icon, icon.weight, icon.width, icon.height, icon.name], ['icon', 'crown-simple', 'regular', { mode: 'fixed', value: 24 }, { mode: 'fixed', value: 24 }, 'Icon crown-simple']);
  assert.deepEqual([bold.weight, bold.width.value, bold.name], ['bold', 20, 'Gift']);
  assert.throws(() => compileBlueprint(doc([{ kind: 'icon', icon: '../../etc/passwd', color: 'ink' }])), /icon/);
  assert.throws(() => compileBlueprint(doc([{ kind: 'icon', icon: 'gift' }])), /color/);
  assert.throws(() => compileBlueprint(doc([{ kind: 'icon', icon: 'gift', color: 'nope' }])), /unknown color token/);
  assert.throws(() => compileBlueprint(doc([{ kind: 'icon', icon: 'gift', color: 'ink', radius: 4 }])), /Unrecognized key/);
});

test('legacy documents require fixed icon sizes', () => {
  const legacy = {
    version: '0.1', project: { name: 'L' }, tokens: { colors: [{ id: 'ink', value: '#000000' }] }, assets: [],
    root: { id: 'root', name: 'Root', type: 'frame', width: { mode: 'fixed', value: 400 }, height: { mode: 'hug' }, direction: 'vertical', gap: 0,
      padding: { top: 0, right: 0, bottom: 0, left: 0 }, children: [
        { id: 'i', name: 'Icon', type: 'icon', width: { mode: 'fill' }, height: { mode: 'fixed', value: 24 }, icon: 'gift', weight: 'regular', color: 'ink' },
      ] },
  };
  assert.throws(() => validateDesign(legacy), /icons need a fixed width/);
});

test('icon names resolve only to package SVGs; unknown names get suggestions', () => {
  assert.match(readIcon('crown-simple', 'regular'), /^<svg[^>]*viewBox="0 0 256 256"/);
  assert.match(readIcon('crown-simple', 'fill'), /^<svg/);
  assert.match(readIcon('lightning', 'duotone'), /opacity/);
  assert.throws(() => readIcon('crown-simpel', 'regular'), /Unknown icon "crown-simpel".*crown-simple/);
  for (const bad of ['../regular/gift', 'Gift', 'gift.svg', '/etc/passwd', 'a--b']) assert.throws(() => readIcon(bad, 'regular'), /is not an icon name/, bad);
  assert.ok(suggestIcons('tshirt').includes('t-shirt'));
});

test('brand icons resolve from Simple Icons as clean single-colour SVG', () => {
  const svg = readIcon('whatsapp', 'brand');
  assert.match(svg, /^<svg[^>]*viewBox="0 0 24 24"/);
  assert.doesNotMatch(svg, /<title>|role=/);
  assert.throws(() => readIcon('whatsap', 'brand'), /Unknown brand icon "whatsap".*whatsapp/);
  assert.throws(() => readIcon('../whatsapp', 'brand'), /is not an icon name/);
  assert.throws(() => readIcon('whatsapp', 'regular'), /Unknown icon "whatsapp"/);
  const [icon] = compileBlueprint(doc([{ kind: 'icon', icon: 'whatsapp', weight: 'brand', color: 'ink' }])).root.children;
  assert.equal(icon.weight, 'brand');
  assert.deepEqual(Object.keys(resolveDesignIcons(compileBlueprint(doc([{ kind: 'icon', icon: 'whatsapp', weight: 'brand', color: 'ink' }])))), ['whatsapp:brand']);
});

test('SVG checks reject scripts, links, styles and foreign content', () => {
  const ok = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g><path d="M0 0"/><circle cx="1" cy="1" r="1"/></g></svg>';
  assert.equal(checkIconSvg(ok), ok);
  for (const bad of ['<svg><script>x</script></svg>', '<svg><foreignObject/></svg>', '<svg><image href="x.png"/></svg>',
    '<svg><path onload="x" d="M0"/></svg>', '<svg><path fill="url(#a)"/></svg>', '<svg><style>p{}</style></svg>', '<p>no</p>', `<svg>${'x'.repeat(16001)}</svg>`]) {
    assert.throws(() => checkIconSvg(bad), bad.slice(0, 30));
  }
});

test('designs carry each icon once, keyed by name and weight, within the budget', () => {
  const icons = resolveDesignIcons(compileBlueprint(doc([
    { kind: 'icon', icon: 'gift', color: 'ink' }, { kind: 'icon', icon: 'gift', color: 'amber' }, { kind: 'icon', icon: 'gift', weight: 'fill', color: 'ink' },
  ])));
  assert.deepEqual(Object.keys(icons).sort(), ['gift:fill', 'gift:regular']);
  assert.equal(resolveDesignIcons(compileBlueprint(doc([{ kind: 'rect', fill: 'ink' }]))), undefined);
});

test('create_design attaches icon markup for the bridge and rejects unknown icons before dispatch', async (t) => {
  const broker = createSessionBroker();
  const server = createMcp(attachLocal(broker, 'icons'));
  const client = new Client({ name: 'icons', version: '1' });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(b);
  await client.connect(a);
  t.after(() => client.close());
  const call = (args) => client.callTool({ name: 'create_design', arguments: args });
  const status = JSON.parse((await client.callTool({ name: 'get_connection_status', arguments: {} })).content[0].text);
  const identity = broker.approve({ code: status.approvalCode, document: 'D', page: 'P' });
  const unknown = await call({ blueprint: doc([{ kind: 'icon', icon: 'not-a-real-icon-name', color: 'ink' }]) });
  assert.equal(unknown.isError, true);
  assert.match(unknown.content[0].text, /Unknown icon/);
  assert.equal(broker.poll(identity), null);
  const pending = call({ blueprint: doc([{ kind: 'icon', icon: 'crown-simple', color: 'amber' }]) });
  await new Promise((resolve) => setImmediate(resolve));
  const job = broker.poll(identity);
  assert.deepEqual(Object.keys(job.command.icons), ['crown-simple:regular']);
  broker.complete({ ...identity, requestId: job.requestId, result: { type: 'create_design', output: { nodeId: '7:1' } } });
  assert.deepEqual(JSON.parse((await pending).content[0].text), { nodeId: '7:1' });
});
