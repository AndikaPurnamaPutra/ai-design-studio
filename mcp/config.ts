import { createHmac } from 'node:crypto';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { BRIDGE_URL } from '../src/bridge.ts';

/** Identifies the shared bridge; bump PROTOCOL when the adapter API changes incompatibly. */
export const SERVICE = 'ai-design-studio-bridge';
export const PROTOCOL = 12; // 2: images; 3: icons; 4: appendTo; 5: inspect_design and edit_design; 6: resume grants; 7: replace; 8: grid edits; 9: 1000 px text; 10: import_canvas_image; 11: brand icons; 12: layout/order/radius/stroke/recolor edits and get_blueprint

export type BridgeConfig = ReturnType<typeof bridgeConfig>;

/** The Figma plugin always uses BRIDGE_URL; the overrides exist only for isolated tests. */
export function bridgeConfig(env: NodeJS.ProcessEnv = process.env) {
  const port = Number(env.AI_DESIGN_STUDIO_BRIDGE_PORT ?? new URL(BRIDGE_URL).port);
  if (!Number.isInteger(port) || port < 1024 || port > 65_535) throw new Error('Invalid bridge port.');
  const idleMs = Number(env.AI_DESIGN_STUDIO_BRIDGE_IDLE_MS ?? 60_000);
  const clientLeaseMs = Number(env.AI_DESIGN_STUDIO_CLIENT_LEASE_MS ?? 30_000);
  const assetLibrary = env.AI_DESIGN_STUDIO_ASSET_LIBRARY; // server-side override for isolated tests only
  const home = env.AI_DESIGN_STUDIO_HOME ?? join(homedir(), '.ai-design-studio');
  return {
    port,
    home,
    assetLibrary,
    stateFile: join(home, `bridge-${port}.json`),
    logFile: join(home, `bridge-${port}.log`),
    idleMs: Math.min(Math.max(idleMs, 500), 3_600_000),
    clientLeaseMs: Math.min(Math.max(clientLeaseMs, 1_000), 300_000),
  };
}

/** Challenge response proving the listener knows the secret in the user-only state file. */
export const proof = (secret: string, nonce: string) => createHmac('sha256', secret).update(nonce).digest('hex');
