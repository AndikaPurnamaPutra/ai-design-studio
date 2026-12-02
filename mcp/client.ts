import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, mkdirSync, openSync, readFileSync, statSync } from 'node:fs';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { MAX_RESULT_BYTES, type BridgeCommand } from '../src/bridge.ts';
import { PROTOCOL, SERVICE, proof, type BridgeConfig } from './config.ts';
import type { BridgePort } from './session.ts';

const DAEMON = fileURLToPath(new URL('./daemon.ts', import.meta.url));
const DISCOVERY_ATTEMPTS = 25;
const DISCOVERY_DELAY_MS = 200;
const MAX_SPAWNS_PER_MINUTE = 3;
const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class ConnectionError extends Error {
  readonly code: string;
  readonly action: string;
  constructor(code: string, message: string, action: string) { super(message); this.code = code; this.action = action; }
  toJSON() { return { code: this.code, message: this.message, action: this.action }; }
}

type Reply = { status: number; body: any };
type Probe = 'ok' | 'absent' | 'unverified' | 'incompatible' | 'foreign';

/**
 * MCP-side adapter. Finds the shared bridge, verifies it by challenge response before sending any
 * secret, starts it when absent, and never lets bridge failures escape as process exits.
 */
export function createBridgeClient(config: BridgeConfig, options: { name: string; label?: string; spawnDaemon?: boolean }) {
  let secret: string | undefined;
  let identity: { clientId: string; token: string } | undefined;
  let bridgePid: number | undefined;
  let connecting: Promise<void> | undefined;
  let lastError: ConnectionError | undefined;
  let recoveries = 0;
  let replaceable: number | undefined; // pid of a verified older bridge of ours
  let replaced = 0;
  let closed = false;
  const spawns: number[] = [];

  function call(path: string, body: unknown, { auth = true, signal, timeoutMs = 5_000 }: { auth?: boolean; signal?: AbortSignal; timeoutMs?: number } = {}) {
    return new Promise<Reply>((resolve, reject) => {
      const payload = JSON.stringify(body);
      const req = request({
        host: '127.0.0.1', port: config.port, path, method: 'POST', signal, timeout: timeoutMs,
        headers: {
          Host: `localhost:${config.port}`, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload),
          ...(auth && secret ? { Authorization: `Bearer ${secret}` } : {}),
        },
      }, (res) => {
        const chunks: Buffer[] = [];
        let length = 0;
        res.on('data', (chunk: Buffer) => {
          length += chunk.length;
          if (length > MAX_RESULT_BYTES) req.destroy(new Error('Bridge reply is too large.'));
          else chunks.push(chunk);
        });
        res.on('end', () => {
          let parsed: unknown;
          try { parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { parsed = undefined; }
          resolve({ status: res.statusCode ?? 0, body: parsed });
        });
      });
      req.on('timeout', () => req.destroy(Object.assign(new Error('Bridge request timed out.'), { code: 'ETIMEDOUT' })));
      req.on('error', reject);
      req.end(payload);
    });
  }

  function readSecret() {
    try {
      if ((statSync(config.stateFile).mode & 0o077) !== 0) return undefined; // Refuse a state file others can read.
      const state = JSON.parse(readFileSync(config.stateFile, 'utf8'));
      return typeof state.secret === 'string' && /^[0-9a-f]{64}$/.test(state.secret) ? state.secret as string : undefined;
    } catch { return undefined; }
  }

  function statePid() {
    try { return JSON.parse(readFileSync(config.stateFile, 'utf8')).pid as unknown; } catch { return undefined; }
  }

  async function probe(): Promise<Probe> {
    replaceable = undefined;
    const nonce = randomBytes(16).toString('hex');
    let reply: Reply;
    try {
      reply = await call('/agent/hello', { nonce }, { auth: false, timeoutMs: 2_000 });
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      return code === 'ECONNREFUSED' ? 'absent' : 'foreign';
    }
    const body = reply.body;
    if (reply.status !== 200 || body?.service !== SERVICE) return 'foreign';
    const candidate = readSecret();
    if (body.protocol !== PROTOCOL) {
      // An older bridge started by this user (same private secret, same pid) may be replaced; a newer one never.
      replaceable = typeof body.protocol === 'number' && body.protocol < PROTOCOL && candidate && body.proof === proof(candidate, nonce)
        && Number.isInteger(body.pid) && body.pid > 1 && statePid() === body.pid ? body.pid : undefined;
      return 'incompatible';
    }
    if (!candidate || body.proof !== proof(candidate, nonce)) return 'unverified';
    secret = candidate;
    bridgePid = Number(body.pid);
    return 'ok';
  }

  function startDaemon() {
    const now = Date.now();
    while (spawns.length && now - spawns[0] > 60_000) spawns.shift();
    if (spawns.length >= MAX_SPAWNS_PER_MINUTE) {
      throw new ConnectionError('BRIDGE_START_FAILED', 'The Figma bridge keeps failing to start.', `Check ${config.logFile}, then retry in a minute.`);
    }
    spawns.push(now);
    mkdirSync(config.home, { recursive: true, mode: 0o700 });
    const log = openSync(config.logFile, 'a', 0o600);
    try {
      const child = spawn(process.execPath, [DAEMON], { detached: true, stdio: ['ignore', log, log], env: process.env });
      child.unref();
    } finally {
      closeSync(log);
    }
  }

  async function connect() {
    secret = undefined;
    identity = undefined;
    let spawned = false;
    let unverified = 0;
    for (let attempt = 0; attempt < DISCOVERY_ATTEMPTS && !closed; attempt++) {
      const state = await probe();
      if (state === 'ok') {
        const reply = await call('/agent/register', { name: options.name, ...(options.label ? { label: options.label } : {}) });
        if (reply.status !== 200) throw new ConnectionError('BRIDGE_REJECTED', reply.body?.error ?? 'The bridge refused registration.', 'Retry get_connection_status.');
        identity = reply.body;
        return;
      }
      if (state === 'foreign') {
        throw new ConnectionError('BRIDGE_PORT_IN_USE', `Port ${config.port} is used by a process that is not the AI Design Studio bridge.`,
          `Run "lsof -nP -iTCP:${config.port} -sTCP:LISTEN" to find its owner. An older ai-design-studio MCP version also causes this: update or restart that client.`);
      }
      if (state === 'incompatible' && replaceable !== undefined && replaced === 0) {
        // Stop the verified older bridge; the next probe finds the port free and starts this version.
        try { process.kill(replaceable, 'SIGTERM'); replaced = replaceable; } catch { /* already gone */ }
        await delay(DISCOVERY_DELAY_MS * 3);
        continue;
      }
      if (state === 'incompatible') {
        throw new ConnectionError('BRIDGE_INCOMPATIBLE', `A bridge with a different protocol version already owns port ${config.port}.`,
          'Another AI client runs a newer ai-design-studio version. Restart every AI client so they run the same version.');
      }
      if (state === 'absent' && !spawned && options.spawnDaemon !== false) {
        startDaemon();
        spawned = true;
      }
      // An unverified bridge may still be writing its state file; persistent mismatch is an error.
      if (state === 'unverified' && ++unverified >= 10) {
        throw new ConnectionError('BRIDGE_UNVERIFIED', 'A bridge is running but its identity could not be verified.',
          `Check that ${config.stateFile} belongs to you and is private, then restart the AI client.`);
      }
      await delay(DISCOVERY_DELAY_MS);
    }
    throw new ConnectionError('BRIDGE_UNAVAILABLE', 'The Figma bridge did not start in time.', `Check ${config.logFile} and retry get_connection_status.`);
  }

  async function ensure() {
    if (closed) throw new ConnectionError('MCP_CLOSING', 'The MCP server is shutting down.', 'Restart the AI client.');
    if (identity) return;
    const wasConnected = bridgePid !== undefined;
    connecting ??= connect().finally(() => { connecting = undefined; });
    try {
      await connecting;
      if (wasConnected) recoveries++;
      lastError = undefined;
    } catch (error) {
      lastError = error instanceof ConnectionError ? error
        : new ConnectionError('BRIDGE_UNAVAILABLE', 'Could not reach the Figma bridge.', 'Retry get_connection_status.');
      throw lastError;
    }
  }

  /** Calls an agent route; a vanished bridge or forgotten client triggers one rediscovery. */
  async function agent(path: string, body: object, signal?: AbortSignal, timeoutMs?: number): Promise<Reply> {
    for (let attempt = 0; ; attempt++) {
      await ensure();
      try {
        const reply = await call(path, { ...identity, ...body }, { signal, timeoutMs });
        if (reply.status === 401 && attempt === 0) { identity = undefined; continue; }
        return reply;
      } catch (error) {
        if (signal?.aborted) throw error;
        const code = (error as NodeJS.ErrnoException).code;
        if (attempt === 0 && (code === 'ECONNREFUSED' || code === 'ECONNRESET')) { identity = undefined; continue; }
        throw new ConnectionError('BRIDGE_UNAVAILABLE', 'The Figma bridge stopped responding.', 'Retry; the bridge restarts automatically.');
      }
    }
  }

  const heartbeat = setInterval(() => {
    if (identity) agent('/agent/ping', {}).catch(() => {});
  }, Math.max(500, Math.floor(config.clientLeaseMs / 3)));
  heartbeat.unref();

  const port: BridgePort & { close(): Promise<void>; ensure(): Promise<void> } = {
    ensure,

    async status(details = false) {
      try {
        const reply = await agent('/agent/status', { details });
        if (reply.status !== 200) throw new ConnectionError(reply.body?.code ?? 'BRIDGE_REJECTED', reply.body?.error ?? 'The bridge refused the status request.', 'Retry get_connection_status.');
        const extra = details ? { client: options.name, recoveries, stateFile: config.stateFile, logFile: config.logFile } : {};
        return { mcp: 'ok', bridge: 'ok', ...reply.body, ...extra };
      } catch (error) {
        const failure = error instanceof ConnectionError ? error : lastError;
        return {
          mcp: 'ok', bridge: 'unavailable', connected: false,
          error: failure?.toJSON() ?? { code: 'BRIDGE_UNAVAILABLE', message: 'Could not reach the Figma bridge.', action: 'Retry get_connection_status.' },
          ...(details ? { port: config.port, recoveries, stateFile: config.stateFile, logFile: config.logFile } : {}),
        };
      }
    },

    async execute(command: BridgeCommand, signal?: AbortSignal) {
      // Bound by the broker queue (max 8) and per-command deadlines (20 s each).
      const reply = await agent('/agent/execute', { command }, signal, 200_000);
      if (reply.status !== 200) {
        const message = reply.body?.error ?? 'The bridge rejected the command.';
        throw new Error(reply.body?.code === 'UNKNOWN_CLIENT' || reply.body?.code === 'NOT_AUTHORIZED'
          ? `${message} Call get_connection_status to get an approval code.` : message);
      }
      return reply.body;
    },

    async close() {
      closed = true;
      clearInterval(heartbeat);
      if (!identity) return;
      try { await call('/agent/unregister', identity, { timeoutMs: 1_000 }); } catch { /* bridge already gone */ }
      identity = undefined;
    },
  };
  return port;
}
