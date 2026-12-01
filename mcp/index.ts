/**
 * STDIO MCP adapter. Each AI client starts its own copy; all copies share one Figma bridge
 * (mcp/daemon.ts), started on demand. STDIO never depends on the bridge being reachable.
 */
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { bridgeConfig } from './config.ts';
import { createBridgeClient } from './client.ts';
import { createMcp } from './tools.ts';

const config = bridgeConfig();
// A stable label (the working folder, hashed) lets a restarted client reclaim its Figma session.
const label = process.env.AI_DESIGN_STUDIO_CLIENT_LABEL?.toLowerCase().replace(/[^0-9a-z-]/g, '').slice(0, 80)
  || 'cwd-' + createHash('sha256').update(process.cwd()).digest('hex').slice(0, 16);
const bridge = createBridgeClient(config, { name: `mcp-${process.pid}`, label });
const mcp = createMcp(bridge, config.assetLibrary ? { assets: pathToFileURL(config.assetLibrary.replace(/\/?$/, '/')) } : {});
let stopping = false;

async function shutdown() {
  if (stopping) return;
  stopping = true;
  await bridge.close();
  await mcp.close().catch(() => {});
  process.exit(0);
}

mcp.server.onclose = () => void shutdown();
await mcp.connect(new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: 2_100_000 }));
// Warm up the bridge without blocking or failing STDIO; errors surface in get_connection_status.
bridge.ensure().catch(() => {});

process.stdin.once('end', () => void shutdown());
process.once('SIGINT', () => void shutdown());
process.once('SIGTERM', () => void shutdown());
