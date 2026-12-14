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
