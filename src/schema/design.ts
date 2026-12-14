import { z } from './validation.ts';
import { layoutGrid } from './grid.ts';
import { ICON_NAME, ICON_WEIGHTS } from './icons.ts';

const label = z.string().trim().min(1).max(100);
const id = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const dimension = z.number().min(1).max(4096);
const spacing = z.number().min(0).max(512);
const size = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('fixed'), value: dimension }),
  z.strictObject({ mode: z.literal('hug') }),
  z.strictObject({ mode: z.literal('fill') }),
]);
const corners = z.union([spacing, z.tuple([spacing, spacing, spacing, spacing])]);
const limit = dimension.optional();
const offset = z.number().min(-4096).max(4096);
export const position = z.strictObject({
  x: offset, y: offset,
  constraints: z.strictObject({
    horizontal: z.enum(['left', 'right', 'center', 'stretch', 'scale']),
    vertical: z.enum(['top', 'bottom', 'center', 'stretch', 'scale']),
  }),
});
// Edge-to-edge display wordmarks need up to ~900 px at 1440 wide; Figma accepts far larger sizes.
export const MAX_FONT_SIZE = 1000;
const letterSpacing = z.number().min(-20).max(100);
const textCase = z.enum(['upper', 'lower', 'title']);
// A styled character range. Offsets are UTF-16 code units, matching Figma's setRange* APIs.
const run = z.strictObject({
  start: z.number().int().min(0), end: z.number().int().min(1),
  font: z.strictObject({ family: label, style: label }).optional(), fontSize: z.number().min(1).max(MAX_FONT_SIZE).optional(),
  lineHeight: dimension.optional(), color: id.optional(), letterSpacing: letterSpacing.optional(),
  textCase: textCase.optional(), underline: z.boolean().optional(),
});
// Optional fields are additive: documents without them render exactly as before.
const base = {
  id, name: label, width: size, height: size, opacity: z.number().min(0).max(1).optional(),
  minWidth: limit, maxWidth: limit, minHeight: limit, maxHeight: limit, position: position.optional(),
  // Degrees, clockwise (CSS convention), around the layer's centre.
  rotation: z.number().min(-180).max(180).optional(),
};
const surface = {
  radius: corners.optional(),
  stroke: z.strictObject({
    color: id, weight: z.union([z.number().min(0.5).max(64), z.tuple([spacing, spacing, spacing, spacing])]),
    align: z.enum(['inside', 'center', 'outside']), opacity: z.number().min(0).max(1).optional(),
  }).optional(),
};

// Paint and effect options for frames and rectangles (POC 06). Optional and additive.
export const gradient = z.strictObject({
  angle: z.number().min(0).max(360), // CSS convention: 0 = towards top, 90 = right, 180 = bottom
  stops: z.array(z.strictObject({ color: id, opacity: z.number().min(0).max(1), at: z.number().min(0).max(1) })).min(2).max(4),
});
const paintOptions = {
  fillOpacity: z.number().min(0).max(1).optional(),
  gradient: gradient.optional(),
  backgroundBlur: z.number().min(0).max(100).optional(),
  // Drop shadows (up to two, e.g. a soft ambient and a tight contact shadow). Colour is a palette token.
  shadows: z.array(z.strictObject({
    color: id, opacity: z.number().min(0).max(1),
    x: z.number().min(-200).max(200), y: z.number().min(-200).max(200),
    blur: z.number().min(0).max(200), spread: z.number().min(-100).max(100),
  })).min(1).max(2).optional(),
};

export const MAX_NODES = 200;
export const MAX_DEPTH = 12;
export const nodeData = z.discriminatedUnion('type', [
  z.strictObject({
    ...base, ...surface, ...paintOptions, type: z.literal('frame'), fill: id.optional(),
    // Layout guide (Figma layout grid) shown on this frame.
    grid: layoutGrid.optional(),
    // Rendered as an instance of the main component with this name (see document.components).
    component: label.optional(),
    clip: z.boolean().optional(), wrap: z.boolean().optional(), wrapGap: spacing.optional(),
    direction: z.enum(['horizontal', 'vertical']),
    gap: spacing,
    padding: z.strictObject({ top: spacing, right: spacing, bottom: spacing, left: spacing }),
    align: z.enum(['start', 'center', 'end']).default('start'),
    justify: z.enum(['start', 'center', 'end', 'space-between']).default('start'),
    children: z.array(z.unknown()).max(MAX_NODES),
  }),
  z.strictObject({
    ...base, type: z.literal('text'), content: z.string().min(1).max(4000),
    font: z.strictObject({ family: label, style: label }),
    fontSize: z.number().min(1).max(MAX_FONT_SIZE), lineHeight: dimension, color: id,
    letterSpacing: letterSpacing.optional(),
    textCase: textCase.optional(),
    runs: z.array(run).min(1).max(64).optional(),
    textAlign: z.enum(['left', 'center', 'right', 'justify']).optional(),
    textAlignVertical: z.enum(['top', 'center', 'bottom']).optional(),
  }),
  z.strictObject({ ...base, ...surface, ...paintOptions, type: z.literal('rectangle'), fill: id.optional() }),
  z.strictObject({ ...base, ...surface, type: z.literal('image'), asset: id, scale: z.enum(['fill', 'fit']) }),
  // Named vector icon (Phosphor); SVG markup is supplied beside the document by the MCP server.
  z.strictObject({ ...base, type: z.literal('icon'), icon: z.string().regex(ICON_NAME), weight: z.enum(ICON_WEIGHTS), color: id }),
]);

type NodeData = z.output<typeof nodeData>;
export type FrameSpec = Omit<Extract<NodeData, { type: 'frame' }>, 'children'> & { children: DesignNode[] };
export type DesignNode = Exclude<NodeData, { type: 'frame' }> | FrameSpec;

export const documentData = z.strictObject({
  version: z.literal('0.1'),
  project: z.strictObject({ name: label }),
  // Optional: bind every palette colour to a local Figma variable collection with this name.
  variables: z.strictObject({ collection: label }).optional(),
  tokens: z.strictObject({
    colors: z.array(z.strictObject({ id, value: color })).max(64),
  }),
  assets: z.array(z.strictObject({ id, source: label, license: label })).max(32),
  // Main components, in dependency order; each root is a frame rendered once beside the design.
  components: z.array(z.strictObject({ name: label, root: z.unknown(), backdrop: id.optional() })).max(16).optional(),
  root: z.unknown(),
});
export type DesignDocument = Omit<z.output<typeof documentData>, 'root' | 'components'> & {
  root: FrameSpec; components?: { name: string; root: FrameSpec; backdrop?: string }[];
};

function parse<T>(schema: z.ZodType<T>, input: unknown, location: string): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const path = [location, ...issue.path].join('.');
  throw new Error(`${path}: ${issue.message}`);
}

function uniqueIds(entries: { id: string }[], kind: string): Set<string> {
  const ids = new Set(entries.map((entry) => entry.id));
  if (ids.size !== entries.length) throw new Error(`Duplicate ${kind} ID.`);
  return ids;
}

export function validateDesign(input: unknown): DesignDocument {
  const doc = parse(documentData, input, 'document');
  const colors = uniqueIds(doc.tokens.colors, 'color token');
  const assets = uniqueIds(doc.assets, 'asset');
  const ids = new Set<string>();

  function visit(value: unknown, depth: number, path: string, parent?: NodeData): DesignNode {
    if (depth > MAX_DEPTH) throw new Error(`Design exceeds maximum depth of ${MAX_DEPTH}.`);
    if (ids.size >= MAX_NODES) throw new Error(`Design exceeds ${MAX_NODES} nodes.`);
    const node = parse(nodeData, value, path);
    if (ids.has(node.id)) throw new Error(`Duplicate node ID "${node.id}".`);
    ids.add(node.id);

    for (const axis of ['width', 'height'] as const) {
      const mode = node[axis].mode;
      if (mode === 'fill' && (!parent || parent[axis].mode === 'hug')) {
        throw new Error(`${path}: fill ${axis} requires a fixed or fill parent ${axis}.`);
      }
      if (node.type === 'icon' && mode !== 'fixed') throw new Error(`${path}: icons need a fixed ${axis}.`);
      if (mode === 'hug' && node.type !== 'frame' && node.type !== 'text') {
        throw new Error(`${path}: only frames and text can hug.`);
      }
    }
    if (node.type === 'text' && node.width.mode === 'hug' && node.height.mode !== 'hug') {
      throw new Error(`${path}: text with hug width requires hug height.`);
    }
    for (const axis of ['Width', 'Height'] as const) {
      const min = node[`min${axis}`], max = node[`max${axis}`];
      if ((min !== undefined || max !== undefined) && node[axis === 'Width' ? 'width' : 'height'].mode === 'fixed') {
        throw new Error(`${path}: min${axis}/max${axis} apply only to fill or hug ${axis.toLowerCase()}.`);
      }
      if (min !== undefined && max !== undefined && min > max) throw new Error(`${path}: min${axis} exceeds max${axis}.`);
    }
    if (node.type === 'text' && node.textAlignVertical && node.height.mode === 'hug') {
      throw new Error(`${path}: vertical text alignment needs a fixed or fill height.`);
    }
    if (node.type === 'frame' && node.wrap && node.direction !== 'horizontal') {
      throw new Error(`${path}: wrap requires a horizontal frame.`);
    }
    if (node.type === 'frame' && node.wrapGap !== undefined && !node.wrap) {
      throw new Error(`${path}: wrapGap requires wrap.`);
    }
    if (node.position) {
      if (!parent) throw new Error(`${path}: the root cannot be positioned.`);
      if (node.width.mode === 'fill' || node.height.mode === 'fill') {
        throw new Error(`${path}: positioned nodes cannot fill; use pixels or hug.`);
      }
      if ([node.minWidth, node.maxWidth, node.minHeight, node.maxHeight].some((v) => v !== undefined)) {
        throw new Error(`${path}: positioned nodes cannot use min/max sizes.`);
      }
    }
    if (node.type === 'text' && node.runs) {
      let previous = 0;
      for (const [index, range] of node.runs.entries()) {
        const where = `${path}.runs.${index}`;
        if (range.start < previous || range.end <= range.start || range.end > node.content.length) {
          throw new Error(`${where}: ranges must be ordered, non-empty, non-overlapping and within the text.`);
        }
        for (const edge of [range.start, range.end]) {
          const code = node.content.charCodeAt(edge);
          if (edge < node.content.length && code >= 0xdc00 && code <= 0xdfff) {
            throw new Error(`${where}: range splits a Unicode character.`);
          }
        }
        if (range.color && !colors.has(range.color)) throw new Error(`${where}: unknown color token "${range.color}".`);
        previous = range.end;
      }
    }
    if (node.type === 'frame' || node.type === 'rectangle') {
      if (node.gradient && node.fill) throw new Error(`${path}: use either fill or gradient, not both.`);
      if (node.type === 'rectangle' && !node.gradient && !node.fill) throw new Error(`${path}: rectangles need a fill or a gradient.`);
      if (node.fillOpacity !== undefined && !node.fill) throw new Error(`${path}: fillOpacity needs fill.`);
      for (const shadow of node.shadows ?? []) {
        if (!colors.has(shadow.color)) throw new Error(`${path}: unknown color token "${shadow.color}".`);
      }
      let at = -1;
      for (const stop of node.gradient?.stops ?? []) {
        if (!colors.has(stop.color)) throw new Error(`${path}: unknown color token "${stop.color}".`);
        if (stop.at < at) throw new Error(`${path}: gradient stops must be in order.`);
        at = stop.at;
      }
    }
    if ('stroke' in node && node.stroke && !colors.has(node.stroke.color)) {
      throw new Error(`${path}: unknown color token "${node.stroke.color}".`);
    }

    const colorId = node.type === 'text' || node.type === 'icon' ? node.color : 'fill' in node ? node.fill : undefined;
    if (colorId && !colors.has(colorId)) throw new Error(`${path}: unknown color token "${colorId}".`);
    if (node.type === 'image' && !assets.has(node.asset)) {
      throw new Error(`${path}: unknown asset "${node.asset}".`);
    }
    if (node.type !== 'frame') return node;
    return {
      ...node,
      children: node.children.map((child, index) => visit(child, depth + 1, `${path}.children.${index}`, node)),
    };
  }

  const root = visit(doc.root, 1, 'root');
  if (root.type !== 'frame' || root.width.mode !== 'fixed') {
    throw new Error('Root must be a frame with fixed width.');
  }
  // Main components sit in a frame as wide as the root; instances must name a main defined earlier in the list.
  const mains = new Set<string>();
  const components = (doc.components ?? []).map(({ name, root: value, backdrop }, index) => {
    if (mains.has(name)) throw new Error(`Duplicate component "${name}".`);
    const main = visit(value, 2, `components.${index}`, root);
    if (main.type !== 'frame') throw new Error(`components.${index}: a main component must be a frame.`);
    if (main.position) throw new Error(`components.${index}: a main component cannot be positioned.`);
    checkInstances(main, mains, `components.${index}`);
    if (backdrop && !colors.has(backdrop)) throw new Error(`components.${index}: unknown color token "${backdrop}".`);
    mains.add(name);
    return { name, root: main, ...(backdrop ? { backdrop } : {}) };
  });
  checkInstances(root, mains, 'root');
  const { components: _raw, ...rest } = doc;
  return { ...rest, root, ...(doc.components ? { components: components as { name: string; root: FrameSpec; backdrop?: string }[] } : {}) };
}

function checkInstances(node: DesignNode, mains: Set<string>, path: string) {
  if (node.type !== 'frame') return;
  if (node.component && !mains.has(node.component)) throw new Error(`${path}: unknown component "${node.component}".`);
  node.children.forEach((child, i) => checkInstances(child, mains, `${path}.children.${i}`));
}

export function hexToRgb(hex: string) {
  const value = Number.parseInt(color.parse(hex).slice(1), 16);
  return { r: (value >> 16) / 255, g: ((value >> 8) & 255) / 255, b: (value & 255) / 255 };
}
