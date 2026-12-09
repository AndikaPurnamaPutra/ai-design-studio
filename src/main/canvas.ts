// Read-only canvas inspection and typed, reversible edits on session-owned layers.
import { hexToRgb } from '../schema/design';
import { gridWarning, layoutGrids } from '../schema/grid';
import {
  MAX_INSPECT_NODES, MAX_TEXT_PREVIEW, type EditOp, type InspectedNode,
} from '../schema/canvas';

type Owned = (node: BaseNode) => boolean;
const round = (v: number) => Math.round(v * 10) / 10;
const hex = (c: RGB) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();

function onPage(node: BaseNode, page: PageNode) {
  for (let n: BaseNode | null = node; n; n = n.parent) if (n.id === page.id) return true;
  return false;
}

async function resolve(id: string, page: PageNode): Promise<SceneNode> {
  const node = await figma.getNodeByIdAsync(id);
  if (!node || !('visible' in node) || !onPage(node, page)) throw new Error(`Node "${id}" is not on the approved page.`);
  return node as SceneNode;
}

function describeFill(node: SceneNode): string | undefined {
  if (!('fills' in node) || !Array.isArray(node.fills)) return undefined;
  const paint = (node.fills as readonly Paint[]).find((p) => p.visible !== false);
  if (!paint) return undefined;
  if (paint.type === 'SOLID') return hex(paint.color) + (paint.opacity !== undefined && paint.opacity < 1 ? `@${round(paint.opacity)}` : '');
  return paint.type === 'IMAGE' ? 'image' : paint.type.startsWith('GRADIENT') ? 'gradient' : paint.type.toLowerCase();
}

/** Compact, bounded description of a node tree. */
export function serialize(root: SceneNode, depth: number, owned: boolean) {
  let budget = MAX_INSPECT_NODES;
  let truncated = false;
  const visit = (node: SceneNode, level: number): InspectedNode => {
    budget--;
    const out: InspectedNode = {
      id: node.id, type: node.type, name: node.name.slice(0, 100),
      x: round(node.x), y: round(node.y), w: round(node.width), h: round(node.height),
    };
    if (level === 0) out.owned = owned;
    if ('layoutMode' in node && node.layoutMode !== 'NONE') {
      out.layout = {
        mode: node.layoutMode === 'HORIZONTAL' ? 'H' : 'V', gap: round(node.itemSpacing),
        pad: [node.paddingTop, node.paddingRight, node.paddingBottom, node.paddingLeft].map(round) as [number, number, number, number],
        ...(node.layoutWrap === 'WRAP' ? { wrap: true } : {}),
      };
    }
    if ('layoutPositioning' in node && node.layoutPositioning === 'ABSOLUTE') out.absolute = true;
    const fill = describeFill(node);
    if (fill) out.fill = fill;
    if ('cornerRadius' in node && typeof node.cornerRadius === 'number' && node.cornerRadius > 0) out.radius = round(node.cornerRadius);
    if ('opacity' in node && node.opacity < 1) out.opacity = round(node.opacity);
    if ('clipsContent' in node && node.clipsContent) out.clip = true;
    if (!node.visible) out.hidden = true;
    if (node.type === 'TEXT') {
      const font = node.fontName === figma.mixed ? 'mixed' : `${node.fontName.family} ${node.fontName.style}`;
      const chars = node.characters;
      out.text = {
        chars: chars.length > MAX_TEXT_PREVIEW ? chars.slice(0, MAX_TEXT_PREVIEW) + '…' : chars,
        font, size: node.fontSize === figma.mixed ? 'mixed' : round(node.fontSize),
      };
    }
    if ('children' in node && node.children.length) {
      if (level < depth && budget > 0) {
        const kids: InspectedNode[] = [];
        for (const child of node.children) {
          if (budget <= 0) { truncated = true; break; }
          kids.push(visit(child, level + 1));
        }
        out.children = kids;
        if (kids.length < node.children.length) out.more = node.children.length - kids.length;
      } else {
        out.more = node.children.length;
      }
    }
    return out;
  };
  const node = visit(root, 0);
  return { node, truncated };
}

export async function inspectCanvas(page: PageNode, owned: Owned, query: { nodeId?: string; depth?: number }) {
  if (!query.nodeId) {
    const frames = page.children.slice(0, MAX_INSPECT_NODES).map((n) => serialize(n, 0, owned(n)).node);
    return { page: page.name.slice(0, 200), frames, ...(page.children.length > frames.length ? { truncated: true } : {}) };
  }
  const node = await resolve(query.nodeId, page);
  const { node: tree, truncated } = serialize(node, query.depth ?? 3, owned(node));
  return { page: page.name.slice(0, 200), node: tree, ...(truncated ? { truncated: true } : {}) };
}

type Segment = { start: number; end: number; fills: readonly Paint[]; fontName: FontName; fontSize: number };

function isMixed(t: TextNode) {
  return t.fills === figma.mixed || t.fontName === figma.mixed || t.fontSize === figma.mixed;
}

function applySegments(t: TextNode, segments: readonly Segment[]) {
  for (const s of segments) {
    t.setRangeFontName(s.start, s.end, s.fontName);
    t.setRangeFontSize(s.start, s.end, s.fontSize);
    t.setRangeFills(s.start, s.end, s.fills as Paint[]);
  }
}

/** Line n of the new text takes the style that began line n of the old text (the last line's style repeats). */
function restyleLines(t: TextNode, prev: string, segments: readonly Segment[]) {
  const starts: number[] = [];
  let at = 0;
  for (const line of prev.split('\n')) { starts.push(at); at += line.length + 1; }
  const styleAt = (i: number) => segments.find((s) => i >= s.start && i < s.end) ?? segments[segments.length - 1];
  const lineStyles = starts.map((i) => styleAt(Math.min(i, Math.max(prev.length - 1, 0))));
  const next: Segment[] = [];
  at = 0;
  t.characters.split('\n').forEach((line, n) => {
    const style = lineStyles[Math.min(n, lineStyles.length - 1)];
    const end = Math.min(at + line.length + 1, t.characters.length);
    if (end > at) next.push({ ...style, start: at, end });
    at += line.length + 1;
  });
  applySegments(t, next);
}

/**
 * Validates every operation, loads fonts, then applies them in order with an undo log.
 * Any failure reverts earlier operations; removals run last so they never need undoing.
 */
export async function applyEdits(page: PageNode, owned: Owned, edits: EditOp[], beforeApply?: () => Promise<void>) {
  const resolved: { op: EditOp; node: SceneNode }[] = [];
  for (const op of edits) {
    const node = await resolve(op.id, page);
    if (!owned(node)) throw new Error(`Node "${op.id}" was not created in this session; only session layers can be edited.`);
    const where = `${op.op} on "${node.name}"`;
    if ((op.op === 'text' || op.op === 'fontSize') && node.type !== 'TEXT') throw new Error(`${where}: not a text layer.`);
    if (op.op === 'fontSize' && node.type === 'TEXT' && node.fontSize === figma.mixed) throw new Error(`${where}: text has mixed sizes.`);
    if (op.op === 'fill' && !('fills' in node)) throw new Error(`${where}: layer has no fills.`);
    if (op.op === 'resize' && !('resize' in node)) throw new Error(`${where}: layer cannot be resized.`);
    if (op.op === 'grid' && !('layoutGrids' in node)) throw new Error(`${where}: only frames can show a layout guide.`);
    if (op.op === 'move') {
      const parent = node.parent;
      const inFlow = parent && 'layoutMode' in parent && parent.layoutMode !== 'NONE' && !('layoutPositioning' in node && node.layoutPositioning === 'ABSOLUTE');
      if (inFlow) throw new Error(`${where}: the layer is placed by Auto Layout; move its parent or change the layout instead.`);
    }
    resolved.push({ op, node });
  }
  for (const { node } of resolved) {
    if (node.type !== 'TEXT') continue;
    for (const font of node.getRangeAllFontNames(0, node.characters.length)) await figma.loadFontAsync(font);
  }
  if (beforeApply) await beforeApply();
  if (figma.currentPage.id !== page.id) throw new Error('The active page changed. Edit again on the approved page.');

  const undo: (() => void)[] = [];
  const warnings: string[] = [];
  try {
    for (const { op, node } of resolved) {
      switch (op.op) {
        case 'text': {
          const t = node as TextNode;
          const prev = t.characters;
          const segments = isMixed(t) ? t.getStyledTextSegments(['fills', 'fontName', 'fontSize']) : undefined;
          t.characters = op.text;
          if (segments) restyleLines(t, prev, segments);
          undo.push(() => { t.characters = prev; if (segments) applySegments(t, segments); });
          break;
        }
        case 'fill': {
          const n = node as SceneNode & MinimalFillsMixin; const prev = n.fills;
          n.fills = [{ type: 'SOLID', color: hexToRgb(op.color), ...(op.opacity !== undefined ? { opacity: op.opacity } : {}) }];
          undo.push(() => { n.fills = prev; });
          break;
        }
        case 'opacity': { const n = node as SceneNode & BlendMixin; const prev = n.opacity; n.opacity = op.value; undo.push(() => { n.opacity = prev; }); break; }
        case 'fontSize': { const t = node as TextNode; const prev = t.fontSize as number; t.fontSize = op.size; undo.push(() => { t.fontSize = prev; }); break; }
        case 'move': { const { x, y } = node; node.x = op.x; node.y = op.y; undo.push(() => { node.x = x; node.y = y; }); break; }
        case 'resize': {
          const n = node as SceneNode & LayoutMixin; const { width, height } = n;
          n.resize(op.width ?? width, op.height ?? height);
          undo.push(() => n.resize(width, height));
          break;
        }
        case 'rename': { const prev = node.name; node.name = op.name; undo.push(() => { node.name = prev; }); break; }
        case 'grid': {
          const n = node as FrameNode; const prev = n.layoutGrids;
          const spec = { columns: op.columns, gutter: op.gutter ?? 20, margin: op.margin ?? 40, baseline: op.baseline };
          n.layoutGrids = op.columns === 0 ? [] : layoutGrids(spec) as LayoutGrid[];
          const warning = op.columns === 0 ? undefined : gridWarning(n.name, n.width, spec);
          if (warning) warnings.push(warning);
          undo.push(() => { n.layoutGrids = prev; });
          break;
        }
        case 'remove': break;
      }
    }
  } catch (error) {
    for (const step of undo.reverse()) { try { step(); } catch { /* best effort */ } }
    throw error;
  }
  for (const { op, node } of resolved) if (op.op === 'remove' && !node.removed) node.remove();
  return { applied: resolved.length, ...(warnings.length ? { warnings } : {}) };
}
