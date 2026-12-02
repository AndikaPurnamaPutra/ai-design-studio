// The user hands existing frames to the agent from the plugin UI (pure: no Figma globals).

export const MAX_ADOPT = 40;

/** The parts of a Figma node the adoption rules need. */
export type AdoptNode = {
  id: string;
  type: string;
  removed?: boolean;
  layoutMode?: string;
  parent: { id: string; type: string } | null;
  children?: readonly AdoptNode[];
};

export type Adoption = { frames: AdoptNode[]; containers: string[] };

/**
 * Selected top-level frames become editable. A top-level vertical Auto Layout frame whose children are
 * all frames is a page: its sections are adopted too, so the agent can replace one in place.
 * Anything else (nested layers, other pages, more than MAX_ADOPT frames) is refused.
 */
export function adoption(selection: readonly AdoptNode[], pageId: string): Adoption {
  if (selection.length === 0) throw new Error('Select a frame on the canvas first.');
  const frames: AdoptNode[] = [];
  const containers: string[] = [];
  for (const node of selection) {
    if (node.type !== 'FRAME' || node.removed) throw new Error('Only frames can be handed to the AI.');
    if (node.parent?.id !== pageId) throw new Error('Select a top-level frame on the connected page.');
    frames.push(node);
    const sections = node.children ?? [];
    if (node.layoutMode === 'VERTICAL' && sections.length > 0 && sections.every((child) => child.type === 'FRAME')) {
      containers.push(node.id);
      frames.push(...sections);
    }
  }
  if (frames.length > MAX_ADOPT) throw new Error(`Select fewer frames (at most ${MAX_ADOPT}, sections included).`);
  return { frames, containers };
}
