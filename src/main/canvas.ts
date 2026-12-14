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

const counter: Record<string, 'center' | 'end' | 'baseline' | undefined> = { CENTER: 'center', MAX: 'end', BASELINE: 'baseline' };
const primary: Record<string, 'center' | 'end' | 'space-between' | undefined> = { CENTER: 'center', MAX: 'end', SPACE_BETWEEN: 'space-between' };

/** "#RRGGBB@opacity weight align", e.g. "#151412@0.2 1 inside"; weight is "t,r,b,l" when sides differ. */
function describeStroke(node: SceneNode): string | undefined {
  if (!('strokes' in node) || !Array.isArray(node.strokes)) return undefined;
  const paint = (node.strokes as readonly Paint[]).find((p) => p.visible !== false);
  if (!paint) return undefined;
  const color = paint.type === 'SOLID' ? hex(paint.color) + (paint.opacity !== undefined && paint.opacity < 1 ? `@${round(paint.opacity)}` : '') : paint.type.toLowerCase();
  const n = node as SceneNode & Partial<IndividualStrokesMixin> & { strokeWeight?: number | symbol; strokeAlign?: string };
  const weight = typeof n.strokeWeight === 'number' ? String(round(n.strokeWeight))
    : [n.strokeTopWeight, n.strokeRightWeight, n.strokeBottomWeight, n.strokeLeftWeight].map((w) => round(w ?? 0)).join(',');
  return `${color} ${weight} ${(n.strokeAlign ?? 'INSIDE').toLowerCase()}`.slice(0, 80);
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
        ...(counter[node.counterAxisAlignItems] ? { align: counter[node.counterAxisAlignItems] } : {}),
        ...(primary[node.primaryAxisAlignItems] ? { justify: primary[node.primaryAxisAlignItems] } : {}),
      };
    }
    if ('layoutPositioning' in node && node.layoutPositioning === 'ABSOLUTE') out.absolute = true;
    const fill = describeFill(node);
    if (fill) out.fill = fill;
    if ('cornerRadius' in node && typeof node.cornerRadius === 'number' && node.cornerRadius > 0) out.radius = round(node.cornerRadius);
    else if ('topLeftRadius' in node && node.cornerRadius === figma.mixed) {
      out.radius = [node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius].map(round) as [number, number, number, number];
    }
    const stroke = describeStroke(node);
    if (stroke) out.stroke = stroke;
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

const alignment = { start: 'MIN', center: 'CENTER', end: 'MAX' } as const;
const corners = ['topLeftRadius', 'topRightRadius', 'bottomRightRadius', 'bottomLeftRadius'] as const;
const sides = ['strokeTopWeight', 'strokeRightWeight', 'strokeBottomWeight', 'strokeLeftWeight'] as const;
const VECTOR_TYPES = new Set(['VECTOR', 'BOOLEAN_OPERATION', 'STAR', 'LINE', 'ELLIPSE', 'POLYGON', 'RECTANGLE']);
const MAX_SHAPES = 400;
type Shape = SceneNode & GeometryMixin;

/** The vector shapes of an icon or vector group (the node itself when it is one); never text or frames. */
function shapes(node: SceneNode): Shape[] {
  const found: Shape[] = VECTOR_TYPES.has(node.type) ? [node as Shape] : [];
  if (node.type !== 'TEXT' && 'findAll' in node && typeof node.findAll === 'function') {
    // A frame with text is a component or section, not an icon: recolouring it would repaint its backgrounds.
    if (node.findAll((n) => n.type === 'TEXT').length) throw new Error(`recolor on "${node.name}": the layer holds text; recolor icons or vector groups, and use fill for the rest.`);
    found.push(...node.findAll((n) => VECTOR_TYPES.has(n.type) && 'fills' in n) as Shape[]);
  }
  const image = (s: Shape) => Array.isArray(s.fills) && (s.fills as readonly Paint[]).some((p) => p.type === 'IMAGE');
  if (found.some(image)) throw new Error(`recolor on "${node.name}": the group holds a photo; recolor only icons or vector groups.`);
  if (found.length > MAX_SHAPES) throw new Error(`recolor on "${node.name}": more than ${MAX_SHAPES} shapes; pick a smaller group.`);
  return found;
}

/**
 * Puts a child at final position `index` among its siblings. Figma's insertChild counts the
 * index with the child still in place, so a move further down needs one more.
 */
function moveTo(parent: BaseNode & ChildrenMixin, node: SceneNode, index: number) {
  const current = parent.children.indexOf(node);
  if (current === index) return;
  parent.insertChild(current >= 0 && current < index ? index + 1 : index, node);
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
export async function applyEdits(
  page: PageNode, owned: Owned, edits: EditOp[], beforeApply?: () => Promise<void>,
  record?: (done: readonly { op: EditOp; node: SceneNode }[]) => string | undefined,
) {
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
    if (op.op === 'layout' && !('layoutMode' in node && node.layoutMode !== 'NONE')) throw new Error(`${where}: not an Auto Layout frame.`);
    if (op.op === 'order') {
      const parent = node.parent;
      if (!parent || parent.type === 'PAGE' || !owned(parent) || !('insertChild' in parent)) throw new Error(`${where}: only layers inside a session frame can be reordered.`);
      if (op.index >= parent.children.length) throw new Error(`${where}: index ${op.index} is past the last of ${parent.children.length} layers.`);
    }
    if (op.op === 'radius') {
      if (!('cornerRadius' in node)) throw new Error(`${where}: layer has no corner radius.`);
      if (Array.isArray(op.radius) && !('topLeftRadius' in node)) throw new Error(`${where}: layer has no separate corners.`);
    }
    if (op.op === 'stroke') {
      if (!('strokes' in node)) throw new Error(`${where}: layer has no strokes.`);
      const has = Array.isArray(node.strokes) && node.strokes.length > 0;
      if (!has && op.color === undefined && op.weight !== 0) throw new Error(`${where}: the layer has no stroke yet; give a color.`);
      if (Array.isArray(op.weight) && !('strokeTopWeight' in node)) throw new Error(`${where}: layer has no separate stroke sides.`);
    }
    if (op.op === 'recolor' && !shapes(node).length) throw new Error(`${where}: no vector shapes to recolour (use fill for frames and text).`);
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
        case 'layout': {
          const n = node as FrameNode;
          const prev = { gap: n.itemSpacing, pad: [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft], a: n.counterAxisAlignItems, j: n.primaryAxisAlignItems };
          if (op.gap !== undefined) n.itemSpacing = op.gap;
          if (op.pad !== undefined) [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft] = typeof op.pad === 'number' ? [op.pad, op.pad, op.pad, op.pad] : op.pad;
          if (op.align) n.counterAxisAlignItems = alignment[op.align];
          if (op.justify) n.primaryAxisAlignItems = op.justify === 'space-between' ? 'SPACE_BETWEEN' : alignment[op.justify];
          undo.push(() => {
            n.itemSpacing = prev.gap;
            [n.paddingTop, n.paddingRight, n.paddingBottom, n.paddingLeft] = prev.pad;
            n.counterAxisAlignItems = prev.a; n.primaryAxisAlignItems = prev.j;
          });
          break;
        }
        case 'order': {
          const parent = node.parent as BaseNode & ChildrenMixin;
          const prev = parent.children.indexOf(node);
          moveTo(parent, node, op.index);
          undo.push(() => moveTo(parent, node, prev));
          break;
        }
        case 'radius': {
          const n = node as SceneNode & CornerMixin & Partial<RectangleCornerMixin>;
          const prev = { all: n.cornerRadius, corners: corners.map((k) => n[k]) };
          if (typeof op.radius === 'number') n.cornerRadius = op.radius;
          else corners.forEach((k, i) => { n[k] = (op.radius as number[])[i]; });
          undo.push(() => {
            if (typeof prev.all === 'number') n.cornerRadius = prev.all;
            else corners.forEach((k, i) => { if (typeof prev.corners[i] === 'number') n[k] = prev.corners[i]; });
          });
          break;
        }
        case 'stroke': {
          const n = node as SceneNode & MinimalStrokesMixin & Partial<IndividualStrokesMixin>;
          const prev = { strokes: n.strokes, align: n.strokeAlign, weight: n.strokeWeight, sides: sides.map((k) => n[k]) };
          undo.push(() => {
            n.strokes = prev.strokes;
            if (prev.align) n.strokeAlign = prev.align;
            if (typeof prev.weight === 'number') n.strokeWeight = prev.weight;
            else sides.forEach((k, i) => { if (typeof prev.sides[i] === 'number') n[k] = prev.sides[i]; });
          });
          if (op.weight === 0) { n.strokes = []; break; }
          const current = (n.strokes as readonly Paint[])[0];
          if (op.color !== undefined || op.opacity !== undefined) {
            const color = op.color !== undefined ? hexToRgb(op.color) : current?.type === 'SOLID' ? current.color : undefined;
            if (!color) throw new Error(`stroke on "${n.name}": the stroke is not a solid colour; give a color.`);
            const opacity = op.opacity ?? (op.color === undefined && current?.type === 'SOLID' ? current.opacity : undefined);
            n.strokes = [{ type: 'SOLID', color, ...(opacity !== undefined ? { opacity } : {}) }];
          }
          if (typeof op.weight === 'number') n.strokeWeight = op.weight;
          else if (op.weight) sides.forEach((k, i) => { n[k] = (op.weight as number[])[i]; });
          if (op.align) n.strokeAlign = op.align === 'inside' ? 'INSIDE' : op.align === 'outside' ? 'OUTSIDE' : 'CENTER';
          break;
        }
        case 'recolor': {
          const paint: SolidPaint = { type: 'SOLID', color: hexToRgb(op.color), ...(op.opacity !== undefined ? { opacity: op.opacity } : {}) };
          for (const shape of shapes(node)) {
            const { fills, strokes } = shape;
            if (Array.isArray(fills) && fills.length) shape.fills = [paint];
            if (Array.isArray(strokes) && strokes.length) shape.strokes = [paint];
            undo.push(() => { if (fills !== figma.mixed) shape.fills = fills; shape.strokes = strokes; });
          }
          break;
        }
        case 'remove': break;
      }
    }
  } catch (error) {
    for (const step of undo.reverse()) { try { step(); } catch { /* best effort */ } }
    throw error;
  }
  // Logged before removals so each entry can still name its layer path.
  const logged = record?.(resolved);
  if (logged) warnings.push(logged);
  for (const { op, node } of resolved) if (op.op === 'remove' && !node.removed) node.remove();
  return { applied: resolved.length, ...(warnings.length ? { warnings } : {}) };
}
