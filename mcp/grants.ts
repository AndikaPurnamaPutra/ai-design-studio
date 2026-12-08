/**
 * Resume grants: after the user approves a Figma session with a pairing code, the plugin receives a
 * random resume token. Only its SHA-256 hash is stored here, in a user-only file, so the plugin can
 * reconnect without a new code after an AI client or bridge restart. A grant is bound to one
 * document, one page and one client label, lasts at most RESUME_MS from approval, and is removed when
 * the user presses Disconnect in the plugin.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { RESUME_MS } from '../src/bridge.ts';
export { RESUME_MS };
const MAX_GRANTS = 8;

export type Grant = { hash: string; label: string; document: string; page: string; expiresAt: number };
export type GrantStore = {
  issue(grant: Omit<Grant, 'hash' | 'expiresAt'>): { token: string; expiresAt: number };
  redeem(token: string, document: string, page: string): Grant | undefined;
  revoke(token: string): void;
};

const digest = (token: string) => createHash('sha256').update(token).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const valid = (g: any): g is Grant => g && typeof g === 'object' && /^[0-9a-f]{64}$/.test(g.hash) && typeof g.label === 'string'
  && typeof g.document === 'string' && typeof g.page === 'string' && Number.isFinite(g.expiresAt);

/** File-backed store (bridge daemon). Without a file it keeps grants in memory (tests). */
export function createGrantStore(file?: string, now = () => Date.now()): GrantStore {
  let memory: Grant[] = [];
  function load(): Grant[] {
    if (!file) return memory;
    try {
      const data = JSON.parse(readFileSync(file, 'utf8'));
      return Array.isArray(data) ? data.filter(valid) : [];
    } catch { return []; }
  }
  function save(grants: Grant[]) {
    const live = grants.filter((g) => g.expiresAt > now()).slice(-MAX_GRANTS);
    if (!file) { memory = live; return; }
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const temp = `${file}.${process.pid}.tmp`;
    writeFileSync(temp, JSON.stringify(live), { mode: 0o600 });
    chmodSync(temp, 0o600);
    renameSync(temp, file);
  }
  return {
    issue(grant) {
      const token = randomBytes(16).toString('hex');
      const expiresAt = now() + RESUME_MS;
      save([...load(), { ...grant, hash: digest(token), expiresAt }]);
      return { token, expiresAt };
    },
    redeem(token, document, page) {
      const hash = digest(token);
      const grant = load().find((g) => same(g.hash, hash));
      if (!grant || grant.expiresAt <= now() || grant.document !== document || grant.page !== page) return undefined;
      return grant;
    },
    revoke(token) {
      const hash = digest(token);
      save(load().filter((g) => !same(g.hash, hash)));
    },
  };
}
