// The user hands existing frames to the agent from the plugin UI (pure: no Figma globals).

export const MAX_ADOPT = 40;

/** The parts of a Figma node the adoption rules need. */
export type AdoptNode = {
  id: string;
  type: string;
  removed?: boolean;
  layoutMode?: string;
  fills?: readonly { visible?: boolean }[] | symbol;
  paddingTop?: number;
  paddingRight?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  parent: { id: string; type: string } | null;
  children?: readonly AdoptNode[];
};

export type Adoption = { frames: AdoptNode[]; containers: string[] };

/**
 * Selected top-level frames become editable. A top-level vertical Auto Layout frame whose children are
 * all frames, with no visible fill and no padding (like the page containers the plugin creates), is a page:
 * its sections are adopted too, so the agent can replace one in place. A filled or padded frame, such as a
 * hero with a navbar and a panel, is one design and can itself be replaced.
 * Anything else (nested layers, other pages, more than MAX_ADOPT frames) is refused.
 */
/** No visible fill and no padding: the shape of a page container rather than a designed frame. */
function bare(node: AdoptNode) {
  const fills = Array.isArray(node.fills) ? node.fills : [];
  const padding = [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft];
  return fills.every((fill) => fill.visible === false) && padding.every((value) => !value);
}

export function adoption(selection: readonly AdoptNode[], pageId: string): Adoption {
  if (selection.length === 0) throw new Error('Select a frame on the canvas first.');
  const frames: AdoptNode[] = [];
  const containers: string[] = [];
  for (const node of selection) {
    if (node.type !== 'FRAME' || node.removed) throw new Error('Only frames can be handed to the AI.');
    if (node.parent?.id !== pageId) throw new Error('Select a top-level frame on the connected page.');
    frames.push(node);
    const sections = node.children ?? [];
    if (node.layoutMode === 'VERTICAL' && sections.length > 0 && sections.every((child) => child.type === 'FRAME') && bare(node)) {
      containers.push(node.id);
      frames.push(...sections);
    }
  }
  if (frames.length > MAX_ADOPT) throw new Error(`Select fewer frames (at most ${MAX_ADOPT}, sections included).`);
  return { frames, containers };
}

/** Frames the user handed over in one action, so the hand-over can be taken back without touching anything else. */
export type Handed = {
  id: string; // the selected top-level frame
  name: string;
  ids: string[]; // every frame this hand-over made editable that was not editable before (the frame, its sections)
  containers: string[]; // frames this hand-over marked as page containers
};

export const MAX_HANDED = 100;

/**
 * Records one hand-over per selected top-level frame. Frames the AI could already edit (its own designs, or an
 * earlier hand-over) are left out, so taking it back never revokes them.
 */
export function handOver(adopted: Adoption, selection: readonly AdoptNode[], names: Map<string, string>, owned: ReadonlySet<string>, containers: ReadonlySet<string>): Handed[] {
  const groups: Handed[] = [];
  for (const top of selection) {
    const members = [top, ...(adopted.containers.includes(top.id) ? (top.children ?? []) : [])];
    const ids = members.map((node) => node.id).filter((id) => !owned.has(id));
    const newContainers = adopted.containers.filter((id) => id === top.id && !containers.has(id));
    if (ids.length || newContainers.length) groups.push({ id: top.id, name: (names.get(top.id) ?? 'Frame').slice(0, 80), ids, containers: newContainers });
  }
  return groups;
}

/** Keeps the newest hand-over per frame and at most MAX_HANDED, dropping ids the AI no longer owns. */
export function keepHanded(list: Handed[], owned: ReadonlySet<string>): Handed[] {
  const byId = new Map<string, Handed>();
  for (const group of list) {
    const previous = byId.get(group.id);
    const ids = [...new Set([...(previous?.ids ?? []), ...group.ids])].filter((id) => owned.has(id));
    const containers = [...new Set([...(previous?.containers ?? []), ...group.containers])];
    byId.delete(group.id);
    if (ids.length) byId.set(group.id, { ...group, ids, containers });
  }
  return [...byId.values()].slice(-MAX_HANDED);
}
