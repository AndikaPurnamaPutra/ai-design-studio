// Measures serialized text the agent reads for representative POC 04A workflows.
// Estimated tokens = UTF-8 bytes / 4 (a heuristic; real client tokenization is not measured).
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcp } from '../mcp/tools.ts';

const skill = new URL('../skills/figma-design/', import.meta.url);
const bytes = (v) => Buffer.byteLength(typeof v === 'string' ? v : JSON.stringify(v));
const file = (path) => bytes(readFileSync(new URL(path, skill), 'utf8'));
const k = (name) => name.startsWith('style-') ? `knowledge/styles/${name.slice(6)}.md` : `knowledge/${name}.md`;

const always = ['brief', 'direction', 'antipatterns', 'critique'];
const workflows = {
  'Baseline skill (POC 03)': null,
  'Single hero, editorial': [...always, 'style-editorial', 'grid'],
  'Single hero, all design-system modules': [...always, 'a11y', 'style-luxury', 'typography', 'color', 'rhythm', 'grid', 'imagery'],
  'Landing page, technical': [...always, 'rubric', 'style-technical', 'typography', 'color', 'rhythm', 'grid', 'story', 'imagery'],
  'Two-style blend': [...always, 'style-organic', 'style-editorial', 'grid', 'imagery'],
};
const BASELINE_SKILL_BYTES = 1805; // SKILL.md before POC 04A (measured from the previous file).

const server = createMcp({ async execute() { throw new Error('Not used.'); } });
const client = new Client({ name: 'knowledge-benchmark', version: '1' });
const [a, b] = InMemoryTransport.createLinkedPair();
await server.connect(b);
await client.connect(a);
try {
  const mcp = async (module) => bytes((await client.callTool({ name: 'get_design_guidelines', arguments: { module } })).content[0].text);
  const skillBytes = file('SKILL.md');
  const syntax = file('references/blueprint.md');
  const rows = [];
  for (const [name, modules] of Object.entries(workflows)) {
    if (!modules) {
      rows.push({ workflow: name, modules: 0, skillRouteBytes: BASELINE_SKILL_BYTES + syntax, mcpRouteBytes: await mcp('quick') });
      continue;
    }
    const local = skillBytes + syntax + modules.reduce((t, m) => t + file(k(m)), 0);
    let remote = await mcp('quick') + await mcp('index');
    for (const m of modules) remote += await mcp(m);
    rows.push({ workflow: name, modules: modules.length, skillRouteBytes: local, mcpRouteBytes: remote });
  }
  const allModules = Object.keys(JSON.parse((await client.callTool({ name: 'get_design_guidelines', arguments: { module: 'index' } })).content[0].text).modules);
  const everything = skillBytes + syntax + allModules.reduce((t, m) => t + file(k(m)), 0);
  rows.push({ workflow: 'Reference: every module loaded', modules: allModules.length, skillRouteBytes: everything, mcpRouteBytes: null });
  console.table(rows.map(r => ({ ...r, skillRouteTokens: Math.round(r.skillRouteBytes / 4), mcpRouteTokens: r.mcpRouteBytes && Math.round(r.mcpRouteBytes / 4) })));
  console.log('Tool discovery bytes:', bytes((await client.listTools()).tools));
  console.log('Index module bytes:', await mcp('index'));
} finally {
  await client.close();
  await server.close();
}
