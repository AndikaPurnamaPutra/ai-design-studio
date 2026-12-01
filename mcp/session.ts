import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { createGrantStore, type GrantStore } from './grants.ts';
import { COMMAND_TIMEOUT_MS, type BridgeCommand, type BridgeCredentials, type CommandEnvelope, type ResultInput } from '../src/bridge.ts';

const LEASE_MS = 35_000;
const APPROVAL_MS = 300_000;
export const CLIENT_LEASE_MS = 30_000;
const MAX_CLIENTS = 16;
const MAX_QUEUE = 8;
const secret = () => randomBytes(16).toString('hex');
const matches = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export class BridgeError extends Error {
  readonly code: string;
  constructor(message: string, code = 'BRIDGE_REJECTED') { super(message); this.code = code; }
}

export type ClientCredentials = { clientId: string; token: string };
type Result = Exclude<ResultInput['result'], { type: 'error' }>;

/**
 * Shared broker: one Figma plugin session, many registered MCP clients.
 * A Figma session belongs to the client whose approval code the user entered; other
 * clients must obtain their own approval and can never read the owner's commands or results.
 */
export function createSessionBroker(commandTimeoutMs = COMMAND_TIMEOUT_MS, clientLeaseMs = CLIENT_LEASE_MS, grants: GrantStore = createGrantStore()) {
  const clients = new Map<string, { token: string; name: string; label: string; expiresAt: number; approval?: { code: string; expiresAt: number } }>();
  // owner is undefined while a resumed session waits for a client with the same label to claim it.
  let session: (BridgeCredentials & {
    owner?: string; label: string; document: string; page: string; expiresAt: number; resume: string; resumeUntil: number;
  }) | undefined;
  let pending: {
    envelope: CommandEnvelope;
    delivered: boolean;
    finish: (error?: Error, result?: ResultInput['result']) => void;
  } | undefined;
  let busy = false;
  const waiters: Array<{ resolve: () => void; reject: (error: Error) => void }> = [];

  function disconnect(reason = 'Figma disconnected.') {
    session = undefined;
    pending?.finish(new BridgeError(reason, 'FIGMA_DISCONNECTED'));
  }

  function active() {
    if (session && session.expiresAt <= Date.now()) disconnect('The Figma session expired.');
    else if (session && !session.owner && session.resumeUntil <= Date.now()) disconnect('The resume period ended. Pair again.');
    return session;
  }

  /** A resumed session is claimed by the first live client whose label matches the approving client's. */
  function owner(clientId: string) {
    const current = active();
    if (!current) return undefined;
    if (!current.owner && clients.get(clientId)?.label === current.label) current.owner = clientId;
    return current.owner === clientId ? current : undefined;
  }

  function authorize(input: BridgeCredentials) {
    const current = active();
    if (!current || current.sessionId !== input.sessionId || !matches(current.token, input.token)) {
      throw new BridgeError('Session expired or disconnected. Reconnect in Figma.');
    }
    return current;
  }

  function client(input: ClientCredentials) {
    const entry = clients.get(input.clientId);
    if (!entry || entry.expiresAt <= Date.now() || !matches(entry.token, input.token)) {
      throw new BridgeError('This MCP client is not registered with the bridge.', 'UNKNOWN_CLIENT');
    }
    entry.expiresAt = Date.now() + clientLeaseMs;
    return entry;
  }

  function drop(clientId: string) {
    clients.delete(clientId);
    if (session?.owner !== clientId) return;
    // Keep the Figma session for a restarted client with the same label; its commands end here.
    session.owner = undefined;
    pending?.finish(new BridgeError('The MCP client that approved this session disconnected.', 'FIGMA_DISCONNECTED'));
  }

  async function acquire(signal?: AbortSignal) {
    if (waiters.length >= MAX_QUEUE) throw new BridgeError('Too many Figma commands are queued.', 'QUEUE_FULL');
    await new Promise<void>((resolve, reject) => {
      const waiter = {
        resolve: () => { signal?.removeEventListener('abort', cancel); resolve(); },
        reject,
      };
      const cancel = () => {
        waiters.splice(waiters.indexOf(waiter), 1);
        reject(new BridgeError('Command canceled.', 'CANCELED'));
      };
      waiters.push(waiter);
      signal?.addEventListener('abort', cancel, { once: true });
    });
  }

  function release() {
    const next = waiters.shift();
    if (next) next.resolve(); // Hand the slot over directly so no newcomer can jump the queue.
    else busy = false;
  }

  /** Expire stale clients and sessions. Returns true when nothing keeps the bridge alive. */
  function sweep() {
    const now = Date.now();
    for (const [id, entry] of clients) if (entry.expiresAt <= now) drop(id);
    active();
    return clients.size === 0 && !session;
  }

  return {
    register(name: string, label = name): ClientCredentials {
      sweep();
      if (clients.size >= MAX_CLIENTS) throw new BridgeError('Too many MCP clients are registered.', 'TOO_MANY_CLIENTS');
      const identity = { clientId: randomUUID(), token: secret() };
      clients.set(identity.clientId, { token: identity.token, name: name.slice(0, 80), label: label.slice(0, 80), expiresAt: Date.now() + clientLeaseMs });
      return identity;
    },

    touch(input: ClientCredentials) { client(input); },

    unregister(input: ClientCredentials) {
      client(input);
      drop(input.clientId);
    },

    sweep,

    summary() {
      return { clients: clients.size, figmaConnected: Boolean(active()), queued: waiters.length };
    },

    status(input: ClientCredentials) {
      const entry = client(input);
      const owned = owner(input.clientId);
      if (owned) {
        const current = owned;
        return {
          connected: true as const, authorized: true as const, document: current.document, page: current.page,
          activity: pending?.envelope.command.type ?? 'idle', queued: waiters.length,
        };
      }
      if (!entry.approval || entry.approval.expiresAt <= Date.now()) {
        entry.approval = { code: secret(), expiresAt: Date.now() + APPROVAL_MS };
      }
      return {
        connected: false as const, authorized: false as const,
        approvalCode: entry.approval.code, expiresAt: entry.approval.expiresAt,
        ...(active() ? { note: 'Figma is connected to another MCP client. Disconnect it in the plugin, then enter this code.' } : {}),
      };
    },

    approve(input: { code: string; document: string; page: string }): BridgeCredentials & { resume: string } {
      if (active()) throw new BridgeError('Another Figma session is already connected.');
      const now = Date.now();
      const owner = [...clients].find(([, entry]) => entry.expiresAt > now && entry.approval
        && entry.approval.expiresAt > now && matches(entry.approval.code, input.code));
      if (!owner) throw new BridgeError('Approval code is invalid or expired. Get a fresh code from the agent.');
      owner[1].approval = undefined;
      const identity = { sessionId: randomUUID(), token: secret() };
      const label = owner[1].label;
      const grant = grants.issue({ label, document: input.document, page: input.page });
      session = { ...identity, owner: owner[0], label, document: input.document, page: input.page, expiresAt: now + LEASE_MS, resume: grant.token, resumeUntil: grant.expiresAt };
      return { ...identity, resume: grant.token };
    },

    /** Reconnects a plugin with a resume token from an earlier approval, without a new code. */
    resume(input: { resume: string; document: string; page: string }): BridgeCredentials {
      const current = active();
      if (current) {
        if (!matches(current.resume, input.resume)) throw new BridgeError('Another Figma session is already connected.');
        disconnect('The plugin reconnected.'); // The same plugin lost its session (e.g. a poll timed out).
      }
      const grant = grants.redeem(input.resume, input.document, input.page);
      if (!grant) throw new BridgeError('The saved connection expired or belongs to another page. Pair again with a new code.', 'RESUME_REJECTED');
      const identity = { sessionId: randomUUID(), token: secret() };
      session = { ...identity, label: grant.label, document: grant.document, page: grant.page, expiresAt: Date.now() + LEASE_MS, resume: input.resume, resumeUntil: grant.expiresAt };
      return identity;
    },

    poll(input: BridgeCredentials): CommandEnvelope | null {
      authorize(input).expiresAt = Date.now() + LEASE_MS;
      if (!pending || pending.delivered) return null;
      pending.delivered = true;
      return pending.envelope;
    },

    check(input: BridgeCredentials & { requestId: string }) {
      authorize(input);
      if (!pending?.delivered || pending.envelope.requestId !== input.requestId
        || pending.envelope.deadline <= Date.now()) {
        throw new BridgeError('This command already expired or was canceled.');
      }
    },

    complete(input: ResultInput) {
      authorize(input).expiresAt = Date.now() + LEASE_MS;
      if (!pending?.delivered || pending.envelope.requestId !== input.requestId
        || pending.envelope.deadline <= Date.now()) {
        throw new BridgeError('This command already expired or was canceled.');
      }
      if (input.result.type === 'error') {
        pending.finish(new BridgeError(input.result.message, 'FIGMA_ERROR'));
        return;
      }
      if (pending.envelope.command.type !== input.result.type) {
        throw new BridgeError('Result type does not match the command.');
      }
      pending.finish(undefined, input.result);
    },

    /** The user pressed Disconnect: end the session and forget its resume grant. */
    revoke(input: BridgeCredentials) {
      const current = authorize(input);
      grants.revoke(current.resume);
      disconnect();
    },

    disconnect,

    /** Commands from the owning client run one at a time, in arrival order. */
    execute(input: ClientCredentials, command: BridgeCommand, signal?: AbortSignal): Promise<Result> {
      const ensureOwner = () => {
        if (!owner(input.clientId)) {
          throw new BridgeError('This MCP client is not approved for the Figma session. Call get_connection_status.', 'NOT_AUTHORIZED');
        }
      };
      try {
        client(input);
        ensureOwner();
        if (signal?.aborted) throw new BridgeError('Command canceled.', 'CANCELED');
      } catch (error) {
        return Promise.reject(error);
      }
      if (!busy) {
        busy = true; // Free slot: dispatch synchronously so the plugin's next poll sees it.
        return dispatch();
      }
      return acquire(signal).then(() => {
        try {
          ensureOwner();
          if (signal?.aborted) throw new BridgeError('Command canceled.', 'CANCELED');
        } catch (error) {
          release();
          throw error;
        }
        return dispatch();
      });

      function dispatch() {
      return new Promise<Result>((resolve, reject) => {
        const envelope = { requestId: randomUUID(), deadline: Date.now() + commandTimeoutMs, command };
        const timer = setTimeout(() => finish(new BridgeError('Figma command timed out. Check the plugin before trying again.', 'TIMEOUT')), commandTimeoutMs);
        const cancel = () => finish(new BridgeError('Command canceled. Check the plugin before trying again.', 'CANCELED'));
        function finish(error?: Error, result?: ResultInput['result']) {
          clearTimeout(timer);
          signal?.removeEventListener('abort', cancel);
          pending = undefined;
          release();
          if (error || !result || result.type === 'error') reject(error ?? new BridgeError('Missing result.'));
          else resolve(result);
        }
        pending = { envelope, delivered: false, finish };
        signal?.addEventListener('abort', cancel, { once: true });
      });
      }
    },
  };
}

export type SessionBroker = ReturnType<typeof createSessionBroker>;

/** In-process adapter with the same surface as the remote bridge client (used by tests). */
export function attachLocal(broker: SessionBroker, name = 'local') {
  const identity = broker.register(name);
  return {
    identity,
    async status(_details = false) { return { mcp: 'ok', bridge: 'ok', ...broker.status(identity) }; },
    execute: (command: BridgeCommand, signal?: AbortSignal) => broker.execute(identity, command, signal),
  };
}

export type BridgePort = {
  status(details?: boolean): Promise<object>;
  execute(command: BridgeCommand, signal?: AbortSignal): Promise<Result>;
};
