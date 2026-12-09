import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { z } from '../src/schema/validation.ts';
import { MAX_EXECUTE_BYTES, MAX_RESULT_BYTES, commandInput, connectInput, credentials, receipt, resultInput, resumeInput } from '../src/bridge.ts';
import { PROTOCOL, SERVICE, proof } from './config.ts';
import { BridgeError, type SessionBroker } from './session.ts';

const origins = new Set(['null', 'https://www.figma.com', 'https://figma.com']);
const pluginRoutes = new Set(['/connect', '/resume', '/poll', '/check', '/result', '/disconnect']);
const agentRoutes = new Set(['/agent/hello', '/agent/register', '/agent/ping', '/agent/status', '/agent/execute', '/agent/unregister']);

const clientCreds = z.strictObject({ clientId: z.uuid(), token: z.string().regex(/^[0-9a-f]{32}$/) });
const hello = z.strictObject({ nonce: z.string().regex(/^[0-9a-f]{32,64}$/) });
const register = z.strictObject({ name: z.string().min(1).max(80), label: z.string().regex(/^[0-9a-z-]{1,80}$/).optional() });
const status = clientCreds.extend({ details: z.boolean().optional() });
const execute = clientCreds.extend({ command: commandInput });

async function readJson(request: IncomingMessage, limit: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) {
      request.resume();
      throw new Error('Bridge payload is too large.');
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}

function reply(response: ServerResponse, status: number, value?: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(value === undefined ? undefined : JSON.stringify(value));
}

function bearer(request: IncomingMessage, secret: string) {
  const given = Buffer.from(request.headers.authorization ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Plugin routes (/connect…) serve the Figma UI. Agent routes (/agent/…) serve local MCP adapters:
 * browsers are refused (no Origin allowed) and every call except the hello challenge needs the
 * secret from the user-only state file.
 */
export function createBridgeHttp(broker: SessionBroker, options: { port: number; secret: string; diagnostics?: () => object }) {
  return createServer({ requestTimeout: 8_000, headersTimeout: 5_000 }, async (request, response) => {
    const origin = request.headers.origin;
    const url = request.url ?? '';
    const agent = agentRoutes.has(url);
    if (request.headers.host !== `localhost:${options.port}` || (origin !== undefined && (agent || !origins.has(origin)))) {
      reply(response, 403, { error: 'Only local Figma bridge requests are accepted.' });
      return;
    }

    if (origin !== undefined) {
      response.setHeader('Access-Control-Allow-Origin', origin);
      response.setHeader('Vary', 'Origin');
    }
    if (!agent && !pluginRoutes.has(url)) {
      reply(response, 404, { error: 'Unknown bridge route.' });
      return;
    }
    if (request.method === 'OPTIONS') {
      response.setHeader('Access-Control-Allow-Methods', 'POST');
      response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      reply(response, 204);
      return;
    }
    if (request.method !== 'POST' || request.headers['content-type']?.split(';')[0] !== 'application/json') {
      reply(response, 415, { error: 'Send a JSON POST request.' });
      return;
    }
    if (agent && url !== '/agent/hello' && !bearer(request, options.secret)) {
      reply(response, 401, { error: 'Bridge secret mismatch.', code: 'BAD_SECRET' });
      return;
    }
    try {
      const data = await readJson(request, url === '/agent/execute' ? MAX_EXECUTE_BYTES : url === '/result' ? MAX_RESULT_BYTES : 2_100_000);
      switch (url) {
        case '/connect':
          reply(response, 200, broker.approve(connectInput.parse(data)));
          break;
        case '/resume':
          reply(response, 200, broker.resume(resumeInput.parse(data)));
          break;
        case '/poll':
          reply(response, 200, { command: broker.poll(credentials.parse(data)) });
          break;
        case '/check':
          broker.check(receipt.parse(data));
          reply(response, 200, {});
          break;
        case '/result':
          broker.complete(resultInput.parse(data));
          reply(response, 200, {});
          break;
        case '/disconnect':
          broker.revoke(credentials.parse(data));
          reply(response, 200, {});
          break;
        case '/agent/hello':
          reply(response, 200, { service: SERVICE, protocol: PROTOCOL, pid: process.pid, proof: proof(options.secret, hello.parse(data).nonce) });
          break;
        case '/agent/register':
          {
            const { name, label } = register.parse(data);
            reply(response, 200, broker.register(name, label));
          }
          break;
        case '/agent/ping':
          broker.touch(clientCreds.parse(data));
          reply(response, 200, {});
          break;
        case '/agent/status': {
          const { details, ...identity } = status.parse(data);
          const state = broker.status(identity);
          reply(response, 200, details ? { ...state, bridgeInfo: { pid: process.pid, protocol: PROTOCOL, port: options.port, ...broker.summary(), ...options.diagnostics?.() } } : state);
          break;
        }
        case '/agent/execute': {
          const { command, ...identity } = execute.parse(data);
          const controller = new AbortController();
          response.once('close', () => { if (!response.writableFinished) controller.abort(); });
          reply(response, 200, await broker.execute(identity, command, controller.signal));
          break;
        }
        case '/agent/unregister':
          broker.unregister(clientCreds.parse(data));
          reply(response, 200, {});
          break;
      }
    } catch (error) {
      if (response.destroyed || response.headersSent) return;
      if (error instanceof BridgeError) reply(response, error.code === 'UNKNOWN_CLIENT' ? 401 : 409, { error: error.message, code: error.code });
      else reply(response, 400, { error: 'Invalid bridge request.', code: 'INVALID_REQUEST' });
    }
  });
}
