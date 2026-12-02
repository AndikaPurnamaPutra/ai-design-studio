import { readFileSync } from 'node:fs';

// Single source of truth: the portable skill folder. The MCP server serves the same files,
// selected only from this fixed allowlist, so no caller-controlled path ever reaches the filesystem.
const root = new URL('../skills/figma-design/knowledge/', import.meta.url);
export const STYLES = ['editorial', 'swiss', 'luxury', 'brutalist', 'cinematic', 'organic', 'technical', 'playful', 'sport'] as const;
export const CORE = [
  'brief', 'direction', 'typography', 'grid', 'color', 'rhythm', 'story', 'imagery', 'a11y', 'critique', 'rubric', 'antipatterns', 'house-style', 'craft', 'foundations', 'interface',
] as const;
export const MAX_MODULE_BYTES = 3072;

const files: Record<string, string> = Object.fromEntries([
  ...CORE.map((name) => [name, `${name}.md`]),
  ...STYLES.map((name) => [`style-${name}`, `styles/${name}.md`]),
]);
export const KNOWLEDGE_MODULES = Object.keys(files) as [string, ...string[]];

function load(path: string) {
  const text = readFileSync(new URL(path, root), 'utf8').trim();
  if (Buffer.byteLength(text) > MAX_MODULE_BYTES) throw new Error(`Knowledge module ${path} exceeds ${MAX_MODULE_BYTES} bytes.`);
  const when = /^Load when: (.+)$/m.exec(text)?.[1];
  if (!when) throw new Error(`Knowledge module ${path} lacks a "Load when:" line.`);
  return { text, when };
}

export const knowledge: ReadonlyMap<string, { text: string; when: string }> = new Map(
  Object.entries(files).map(([name, path]) => [name, load(path)]),
);

/** Compact router for clients without skill support: module name → when to load it. */
export const knowledgeIndex = Object.fromEntries([...knowledge].map(([name, { when }]) => [name, when]));
