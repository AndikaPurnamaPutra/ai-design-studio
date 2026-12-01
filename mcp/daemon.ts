/**
 * Shared Figma bridge. Started on demand by MCP adapters (mcp/index.ts); exactly one instance per
 * port wins the loopback bind. Losers exit quietly. The instance exits by itself after idleMs with
 * no registered clients and no Figma session.
 */
import { randomBytes } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { PROTOCOL, bridgeConfig } from './config.ts';
import { createBridgeHttp } from './http.ts';
import { createSessionBroker } from './session.ts';
import { createGrantStore } from './grants.ts';
import { join } from 'node:path';

const config = bridgeConfig();
const secret = randomBytes(32).toString('hex');
const broker = createSessionBroker(undefined, config.clientLeaseMs, createGrantStore(join(config.home, `grants-${config.port}.json`)));
const startedAt = Date.now();
const http = createBridgeHttp(broker, {
  port: config.port, secret, diagnostics: () => ({ uptimeSeconds: Math.round((Date.now() - startedAt) / 1000) }),
});
const log = (message: string) => console.error(`${new Date().toISOString()} [bridge ${process.pid}] ${message}`);
let idleSince = Date.now();
let stopping = false;

function ownsStateFile() {
  try { return JSON.parse(readFileSync(config.stateFile, 'utf8')).pid === process.pid; } catch { return false; }
}

function shutdown(reason: string) {
  if (stopping) return;
  stopping = true;
  log(`stopping: ${reason}`);
  broker.disconnect('The bridge stopped.');
  if (ownsStateFile()) rmSync(config.stateFile, { force: true });
  http.close(() => process.exit(0));
  http.closeAllConnections();
  setTimeout(() => process.exit(0), 2_000).unref();
}

http.once('error', (error: NodeJS.ErrnoException) => {
  // Another bridge (or an unrelated process) owns the port; the adapter decides what that means.
  log(error.code === 'EADDRINUSE' ? 'port already in use; exiting' : `listen failed: ${error.message}`);
  process.exit(error.code === 'EADDRINUSE' ? 0 : 1);
});

http.listen(config.port, '127.0.0.1', () => {
  mkdirSync(config.home, { recursive: true, mode: 0o700 });
  chmodSync(config.home, 0o700);
  const temp = `${config.stateFile}.${process.pid}.tmp`;
  writeFileSync(temp, JSON.stringify({ pid: process.pid, port: config.port, protocol: PROTOCOL, secret, startedAt }), { mode: 0o600 });
  renameSync(temp, config.stateFile);
  log(`listening on 127.0.0.1:${config.port}`);
  setInterval(() => {
    const idle = broker.sweep();
    if (!idle) idleSince = Date.now();
    else if (Date.now() - idleSince >= config.idleMs) shutdown('idle');
  }, Math.min(1_000, config.idleMs / 2)).unref();
});

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGHUP', () => shutdown('SIGHUP'));
