import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcp } from '../mcp/tools.ts';
import { lookupFonts } from '../src/schema/fonts.ts';
import legacy from '../src/fixtures/forma.json' with { type: 'json' };
import blueprint from '../tests/fixtures/forma-blueprint.json' with { type: 'json' };

// Captured baseline from the POC 02 audit (compact UTF-8 payloads).
const baseline = [1842, 44286, 6302, 5443, 61];
const recordedStyles = {
  Baskerville: ['Bold', 'Bold Italic', 'Italic', 'Regular', 'SemiBold', 'SemiBold Italic'],
  Avenir: ['Black', 'Black Oblique', 'Book', 'Book Oblique', 'Heavy', 'Heavy Oblique', 'Light',
    'Light Oblique', 'Medium', 'Medium Oblique', 'Oblique', 'Roman'],
};
const recordedFonts = Object.entries(recordedStyles).flatMap(([family, styles]) => styles.map(style => ({ family, style })));
const server = createMcp({
  async execute(command) {
    switch (command.type) {
      case 'get_available_fonts': return { type: command.type, output: lookupFonts(recordedFonts, command.query) };
      case 'create_design': return { type: command.type, output: { nodeId: '1:23' } };
      default: throw new Error('Unexpected benchmark command.');
    }
  },
});
const client = new Client({ name: 'mcp-payload-benchmark', version: '1' });
const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
await server.connect(serverTransport);
await client.connect(clientTransport);
try {
  const bytes = value => Buffer.byteLength(typeof value === 'string' ? value : JSON.stringify(value));
  const call = async (name, args = {}) => {
    const reply = await client.callTool({ name, arguments: args });
    if (reply.isError) throw new Error(reply.content[0].text);
    return bytes(reply.content[0].text);
  };
  const rows = [
    ['Tool discovery', bytes((await client.listTools()).tools)],
    ['Font result', await call('get_available_fonts', { families: Object.keys(recordedStyles) })],
    ['Quick guidelines result', await call('get_design_guidelines')],
    ['Create arguments', bytes({ blueprint })],
    ['Create result', await call('create_design', { blueprint })],
  ].map(([payload, after], i) => ({
    payload, before: baseline[i], after, beforeEstimatedTokens: Math.round(baseline[i] / 4), afterEstimatedTokens: Math.round(after / 4),
  }));
  const before = rows.reduce((total, row) => total + row.before, 0);
  const after = rows.reduce((total, row) => total + row.after, 0);
  console.table([...rows, { payload: 'Total', before, after, beforeEstimatedTokens: Math.round(before / 4), afterEstimatedTokens: Math.round(after / 4) }]);
  console.log('Current legacy create arguments:', bytes({ design: legacy }), 'bytes');
} finally {
  await client.close();
  await server.close();
}
