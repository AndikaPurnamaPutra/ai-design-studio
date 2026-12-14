// The blueprint a section was rendered from, kept on its root layer with a log of later typed edits,
// so a rebuild can start from the real state. Plugin data is best effort: private data needs a
// manifest ID, so shared data in the plugin's namespace is the fallback.
import { editOp, type EditOp } from '../schema/canvas';
import { MAX_SOURCE_CHARS, MAX_EDIT_LOG, MAX_EDIT_LOG_CHARS, type BlueprintRecord, type EditLogEntry } from '../schema/stored';

const NAMESPACE = 'aidesignstudio';
const SOURCE = 'source';
const EDITS = 'edits';

function write(node: BaseNode, key: string, value: string) {
  try { node.setPluginData(key, value); return; } catch { /* no manifest ID */ }
  node.setSharedPluginData(NAMESPACE, key, value);
}

function read(node: BaseNode, key: string): string {
  try { const value = node.getPluginData(key); if (value) return value; } catch { /* no manifest ID */ }
  try { return node.getSharedPluginData(NAMESPACE, key); } catch { return ''; }
}

/** Stores the source on a freshly rendered root; returns a warning when Figma refuses. */
export function saveSource(root: BaseNode, source: { kind: 'blueprint' | 'design'; json: string }): string | undefined {
  if (source.json.length > MAX_SOURCE_CHARS) return 'The blueprint is too large to keep on the layer; get_blueprint will not find it.';
  try {
    write(root, SOURCE, JSON.stringify({ kind: source.kind, json: source.json, at: new Date().toISOString() }));
    write(root, EDITS, '');
    return undefined;
  } catch {
    return 'Figma did not allow the blueprint to be kept on the layer; get_blueprint will not find it.';
  }
}

function source(node: BaseNode): { kind: 'blueprint' | 'design'; json: string; at: string } | undefined {
  const raw = read(node, SOURCE);
  if (!raw) return undefined;
  try {
    const value = JSON.parse(raw);
    if ((value?.kind === 'blueprint' || value?.kind === 'design') && typeof value.json === 'string' && value.json.length <= MAX_SOURCE_CHARS) {
      return { kind: value.kind, json: value.json, at: typeof value.at === 'string' ? value.at.slice(0, 40) : '' };
    }
  } catch { /* edited by hand or by another plugin */ }
  return undefined;
}

/** The node itself or its nearest ancestor that holds a stored source, below the page. */
export function holder(node: BaseNode): BaseNode | undefined {
  for (let n: BaseNode | null = node; n && n.type !== 'PAGE' && n.type !== 'DOCUMENT'; n = n.parent) if (source(n)) return n;
  return undefined;
}

function log(node: BaseNode): EditLogEntry[] {
  const raw = read(node, EDITS);
  if (!raw) return [];
  try {
    const value = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.flatMap((entry) => {
      const op = editOp.safeParse(entry?.op);
      return op.success && typeof entry.path === 'string' && typeof entry.at === 'string'
        ? [{ at: entry.at.slice(0, 40), path: entry.path.slice(0, 1000), op: op.data }] : [];
    }).slice(-MAX_EDIT_LOG);
  } catch { return []; }
}

/** Layer names from below the holder down to the node, so an edit can be found again after a rebuild. */
function path(from: BaseNode, node: BaseNode) {
  const names: string[] = [];
  for (let n: BaseNode | null = node; n && n !== from; n = n.parent) names.unshift(n.name);
  return names.join(' / ').slice(0, 1000);
}

/** Appends applied edits to each holder's log (oldest dropped first); returns a warning when storage fails. */
export function recordEdits(done: readonly { op: EditOp; node: SceneNode }[]): string | undefined {
  const byHolder = new Map<BaseNode, EditLogEntry[]>();
  const at = new Date().toISOString();
  for (const { op, node } of done) {
    const owner = holder(node);
    if (!owner || (op.op === 'remove' && owner === node)) continue;
    const list = byHolder.get(owner) ?? [];
    list.push({ at, path: path(owner, node), op });
    byHolder.set(owner, list);
  }
  try {
    for (const [owner, added] of byHolder) {
      let entries = [...log(owner), ...added].slice(-MAX_EDIT_LOG);
      let json = JSON.stringify(entries);
      while (json.length > MAX_EDIT_LOG_CHARS && entries.length) { entries = entries.slice(1); json = JSON.stringify(entries); }
      write(owner, EDITS, json);
    }
  } catch {
    return 'Figma did not allow the edit log to be kept; get_blueprint will not list these edits.';
  }
  return undefined;
}

/** The stored source and its edit log for a node or its nearest holder. */
export function readBlueprint(node: BaseNode): BlueprintRecord | undefined {
  const owner = holder(node);
  const stored = owner && source(owner);
  if (!owner || !stored) return undefined;
  return { nodeId: owner.id, name: owner.name.slice(0, 200), kind: stored.kind, source: stored.json, savedAt: stored.at, edits: log(owner) };
}
