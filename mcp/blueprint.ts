import { createHash } from 'node:crypto';
import { z } from '../src/schema/validation.ts';
import { MAX_DEPTH, MAX_FONT_SIZE, MAX_NODES, validateDesign, type DesignDocument } from '../src/schema/design.ts';
import { ICON_NAME, ICON_WEIGHTS } from '../src/schema/icons.ts';
import { layoutGrid } from '../src/schema/grid.ts';

const alias = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
const label = z.string().trim().min(1).max(100);
const px = z.number().min(1).max(4096);
const space = z.number().min(0).max(512);
const size = z.union([px, z.enum(['fill', 'hug'])]);
const align = z.enum(['start', 'center', 'end']);
const four = z.tuple([space, space, space, space]);
const typeDetail = {
  tracking: z.number().min(-20).max(100).optional(), case: z.enum(['upper', 'lower', 'title']).optional(),
  textAlign: z.enum(['left', 'center', 'right', 'justify']).optional(),
};
const typography = z.strictObject({
  font: z.strictObject({ family: label, style: label }),
  fontSize: z.number().min(1).max(MAX_FONT_SIZE),
  lineHeight: px,
  color: alias,
  ...typeDetail,
});
const base = {
  key: alias.optional(), name: label.optional(), width: size.optional(), height: size.optional(),
  opacity: z.number().min(0).max(1).optional(),
  minWidth: px.optional(), maxWidth: px.optional(), minHeight: px.optional(), maxHeight: px.optional(),
  x: z.number().min(-4096).max(4096).optional(), y: z.number().min(-4096).max(4096).optional(),
  pin: z.tuple([z.enum(['left', 'right', 'center', 'stretch', 'scale']), z.enum(['top', 'bottom', 'center', 'stretch', 'scale'])]).optional(),
  rotate: z.number().min(-180).max(180).optional(),
};
const surface = {
  radius: z.union([space, four]).optional(), stroke: alias.optional(),
  strokeWidth: z.union([z.number().min(0.5).max(64), four]).optional(),
  strokeAlign: z.enum(['inside', 'center', 'outside']).optional(),
  strokeOpacity: z.number().min(0).max(1).optional(),
};
const padding = z.union([space, four]);
const layout = {
  axis: z.enum(['vertical', 'horizontal']).optional(), gap: space.optional(), pad: padding.optional(),
  align: align.optional(), justify: z.enum(['start', 'center', 'end', 'space-between']).optional(),
  wrap: z.boolean().optional(), rowGap: space.optional(), clip: z.boolean().optional(),
  grid: layoutGrid.optional(),
};
const run = z.strictObject({
  text: z.string().min(1).max(4000), style: alias.optional(), font: typography.shape.font.optional(),
  fontSize: typography.shape.fontSize.optional(), lineHeight: px.optional(), color: alias.optional(),
  tracking: typeDetail.tracking, case: typeDetail.case, underline: z.boolean().optional(),
});
const content = z.union([z.string().min(1).max(4000), z.array(z.union([z.string().min(1).max(4000), run])).min(1).max(64)]);
const textFields = {
  text: content, style: alias.optional(), ...typography.partial().shape,
  valign: z.enum(['top', 'center', 'bottom']).optional(),
};
const imageFields = {
  // 'placeholder' (bundled) or an indexed library ID from search_assets; bytes are resolved server-side.
  asset: z.union([z.literal('placeholder'), z.string().regex(/^asset-[0-9a-f]{12}$/)]).optional(),
  crop: z.enum(['fill', 'fit']).optional(),
};
// Phosphor icon by name (e.g. "crown-simple"); size is the square edge in pixels.
const iconFields = { icon: z.string().regex(ICON_NAME), weight: z.enum(ICON_WEIGHTS).optional(), size: z.number().min(8).max(512).optional() };
// Glass and scrims: fill transparency that leaves children opaque, linear gradients and background blur.
const shadowSpec = z.strictObject({
  color: alias, opacity: z.number().min(0).max(1).optional(),
  x: z.number().min(-200).max(200).optional(), y: z.number().min(-200).max(200).optional(),
  blur: z.number().min(0).max(200).optional(), spread: z.number().min(-100).max(100).optional(),
});
const paint = {
  fillOpacity: z.number().min(0).max(1).optional(),
  gradient: z.strictObject({
    angle: z.number().min(0).max(360).optional(),
    stops: z.array(z.strictObject({ color: alias, opacity: z.number().min(0).max(1).optional(), at: z.number().min(0).max(1).optional() })).min(2).max(4),
  }).optional(),
  blur: z.number().min(0).max(100).optional(),
  // Drop shadow, or two (ambient + contact). Colour is a palette alias.
  shadow: z.union([shadowSpec, z.array(shadowSpec).min(1).max(2)]).optional(),
};
function paintOutput(item: { fillOpacity?: number; gradient?: z.infer<typeof paint.gradient>; blur?: number; shadow?: z.infer<typeof paint.shadow> }) {
  const stops = item.gradient?.stops;
  const shadows = item.shadow === undefined ? undefined : (Array.isArray(item.shadow) ? item.shadow : [item.shadow])
    .map((s) => ({ color: s.color, opacity: s.opacity ?? 0.12, x: s.x ?? 0, y: s.y ?? 8, blur: s.blur ?? 24, spread: s.spread ?? 0 }));
  return defined({
    fillOpacity: item.fillOpacity, backgroundBlur: item.blur, shadows,
    gradient: stops && {
      angle: item.gradient!.angle ?? 180,
      stops: stops.map((s, i) => ({ color: s.color, opacity: s.opacity ?? 1, at: s.at ?? i / (stops.length - 1) })),
    },
  });
}
const concrete = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('stack'), ...base, ...surface, ...layout, ...paint, fill: alias.optional(), children: z.array(z.unknown()).max(MAX_NODES) }),
  z.strictObject({ kind: z.literal('text'), ...base, ...textFields }),
  z.strictObject({ kind: z.literal('rect'), ...base, ...surface, ...paint, fill: alias.optional() }),
  z.strictObject({ kind: z.literal('image'), ...base, ...surface, ...imageFields }),
  z.strictObject({ kind: z.literal('icon'), ...base, ...iconFields, color: alias }),
]);
const { key: _key, ...overridable } = base;
const instance = z.strictObject({
  kind: z.literal('use'), component: alias, key: alias.optional(),
  // Replaces the text of keyed text layers anywhere inside the component, e.g. {"title": "Board games"}.
  // A dotted key reaches into nested instances: "place.city" sets text "city" inside the nested instance
  // whose key (or component name) is "place".
  texts: z.record(z.string().regex(/^[a-z][a-z0-9-]{0,47}(\.[a-z][a-z0-9-]{0,47}){0,3}$/), content).optional(),
  overrides: z.strictObject({
    ...overridable, ...surface, ...layout, ...paint, fill: alias.optional(), ...textFields, ...imageFields, ...iconFields,
  }).partial().optional(),
});
/** Applies an instance's `texts` to keyed text layers inside the component; unknown keys are errors. */
function withTexts(merged: Record<string, unknown>, item: z.infer<typeof instance>, path: string) {
  const texts = item.texts;
  if (!texts) return merged;
  const unused = new Set(Object.keys(texts));
  const visit = (value: unknown, top: boolean): unknown => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    const node = value as Record<string, unknown>;
    if (node.kind === 'use') {
      // Forward dotted keys to the nested instance; its own expansion validates the rest of the path.
      const prefix = `${typeof node.key === 'string' ? node.key : node.component}.`;
      const forwarded = Object.entries(texts).filter(([k]) => k.startsWith(prefix));
      if (!forwarded.length) return node;
      for (const [k] of forwarded) unused.delete(k);
      return { ...node, texts: { ...(node.texts as object ?? {}), ...Object.fromEntries(forwarded.map(([k, v]) => [k.slice(prefix.length), v])) } };
    }
    const key = top ? undefined : node.key;
    if (node.kind === 'text' && typeof key === 'string' && key in texts) {
      unused.delete(key);
      return { ...node, text: texts[key] };
    }
    return Array.isArray(node.children) ? { ...node, children: node.children.map((child) => visit(child, false)) } : node;
  };
  const result = visit(merged, true) as Record<string, unknown>;
  if (unused.size) throw new Error(`${path}.texts: no text layer with key "${[...unused][0]}" in component "${item.component}".`);
  return result;
}
function parseNode(value: unknown, path: string) {
  return value && typeof value === 'object' && 'kind' in value && value.kind === 'use'
    ? parse(instance, value, path) : parse(concrete, value, path);
}
const paletteValue = z.string().regex(/^(#[0-9a-fA-F]{6}|\$[a-z][a-z0-9-]{0,47})$/);
const blueprint = z.strictObject({
  version: z.literal(1), name: label, palette: z.record(alias, paletteValue).optional(),
  styles: z.record(alias, typography).optional(), components: z.record(alias, z.unknown()).optional(),
  variables: label.optional(),
  // Render stack components as native Figma main components with instances.
  figmaComponents: z.boolean().optional(),
  root: z.unknown(),
});

/** Provisional provenance for library IDs; create_design replaces it with the asset's recorded source and licence. */
export const libraryAsset = { source: 'Local asset library', license: 'Resolved from the asset index' };

export const placeholderAsset = {
  id: 'placeholder',
  source: 'Original geometric placeholder bundled with this project',
  license: 'Original project asset',
};

function parse<T>(schema: z.ZodType<T>, value: unknown, path: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new Error([path, ...issue.path].join('.') + ': ' + issue.message);
}

function boundedMap<T>(record: Record<string, T> | undefined, limit: number, label: string) {
  const entries = Object.entries(record ?? {});
  if (entries.length > limit) throw new Error(`Blueprint allows at most ${limit} ${label}.`);
  return new Map(entries);
}

function sizing(value: number | 'fill' | 'hug') {
  return typeof value === 'number' ? { mode: 'fixed', value } : { mode: value };
}

// Omits undefined values so compiled documents stay identical to earlier output when no new fields are used.
function defined<T extends Record<string, unknown>>(record: T): Partial<T> {
  return Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as Partial<T>;
}

function textOutput({ tracking, case: textCase, textAlign, ...fields }: z.infer<typeof typography>, valign?: string) {
  return { ...fields, ...defined({ letterSpacing: tracking, textCase, textAlign, textAlignVertical: valign }) };
}

export function compileBlueprint(input: unknown): DesignDocument {
  const spec = parse(blueprint, input, 'blueprint');
  const palette = boundedMap(spec.palette, 64, 'palette entries');
  const styles = boundedMap(spec.styles, 64, 'text styles');
  const components = boundedMap(spec.components, 16, 'components');

  const resolved = new Map<string, string>();
  const resolving = new Set<string>();
  function resolveColor(key: string): string {
    const cached = resolved.get(key);
    if (cached) return cached;
    const value = palette.get(key);
    if (!value) throw new Error(`Unknown color alias "${key}".`);
    if (resolving.has(key)) throw new Error(`Recursive color alias "${key}".`);
    resolving.add(key);
    const hex = value.startsWith('$') ? resolveColor(value.slice(1)) : value;
    resolving.delete(key);
    resolved.set(key, hex);
    return hex;
  }
  const colors = [...palette.keys()].map(id => ({ id, value: resolveColor(id) }));
  for (const style of styles.values()) resolveColor(style.color);

  // Read each definition once, including unused definitions, before expanding instances.
  const definitions = new Map<string, z.infer<typeof concrete>>();
  const visiting = new Set<string>();
  let authored = 0;
  function inspect(value: unknown, path: string, depth: number, keys: Set<string>): void {
    if (depth > MAX_DEPTH) throw new Error(`Blueprint exceeds maximum depth of ${MAX_DEPTH}.`);
    if (++authored > MAX_NODES) throw new Error(`Blueprint exceeds ${MAX_NODES} authored nodes.`);
    const item = parseNode(value, path);
    if (item.key) {
      if (keys.has(item.key)) throw new Error(`Duplicate stable key "${item.key}".`);
      keys.add(item.key);
    }
    if ('fill' in item && item.fill) resolveColor(item.fill);
    if (item.kind !== 'use') checkSurface(item, path);
    if (item.kind === 'text') resolveRuns(item, path);
    if (item.kind === 'stack') item.children.forEach((child, i) => inspect(child, `${path}.children.${i}`, depth + 1, keys));
    if (item.kind === 'use') {
      const definition = inspectComponent(item.component);
      inspectOverride(item, definition, path);
    }
  }
  function inspectComponent(key: string): z.infer<typeof concrete> {
    if (visiting.has(key)) throw new Error(`Recursive component "${key}".`);
    const cached = definitions.get(key);
    if (cached) return cached;
    if (!components.has(key)) throw new Error(`Unknown component "${key}".`);
    const path = `components.${key}`;
    const value = components.get(key);
    const definition = parse(concrete, value, path);
    if (definition.key) throw new Error(`${path}: set the root key on the instance.`);
    visiting.add(key);
    inspect(value, path, 1, new Set());
    visiting.delete(key);
    definitions.set(key, definition);
    return definition;
  }
  function inspectOverride(item: z.infer<typeof instance>, definition: z.infer<typeof concrete>, path: string) {
    const merged = parse(concrete, withTexts({ ...definition, ...item.overrides, key: item.key }, item, path), path);
    if ('fill' in merged && merged.fill) resolveColor(merged.fill);
    checkSurface(merged, path);
    if (merged.kind === 'text') resolveRuns(merged, path);
    return merged;
  }
  function checkSurface(item: z.infer<typeof concrete>, path: string) {
    if (item.pin && item.x === undefined && item.y === undefined) throw new Error(`${path}: pin needs x or y.`);
    if (item.kind === 'text' || item.kind === 'icon') return;
    if (item.stroke) resolveColor(item.stroke);
    else if (item.strokeWidth !== undefined || item.strokeAlign || item.strokeOpacity !== undefined) throw new Error(`${path}: strokeWidth, strokeAlign and strokeOpacity need stroke.`);
  }
  function resolveRuns(item: Extract<z.infer<typeof concrete>, { kind: 'text' }>, path: string) {
    const parts = typeof item.text === 'string' ? [item.text] : item.text;
    const whole = resolveText(item, path);
    let offset = 0;
    const runs = [];
    for (const [index, part] of parts.entries()) {
      const piece = typeof part === 'string' ? part : part.text;
      const start = offset;
      offset += piece.length;
      if (typeof part === 'string') continue;
      const preset = part.style ? styles.get(part.style) : undefined;
      if (part.style && !preset) throw new Error(`${path}.text.${index}: unknown typography alias "${part.style}".`);
      const pick = <K extends 'font' | 'fontSize' | 'lineHeight' | 'color' | 'tracking' | 'case'>(key: K) => part[key] ?? preset?.[key];
      const color = pick('color');
      if (color) resolveColor(color);
      const font = pick('font');
      const delta = defined({
        font: font && JSON.stringify(font) !== JSON.stringify(whole.font) ? font : undefined,
        fontSize: pick('fontSize') !== whole.fontSize ? pick('fontSize') : undefined,
        lineHeight: pick('lineHeight') !== whole.lineHeight ? pick('lineHeight') : undefined,
        color: color !== whole.color ? color : undefined,
        letterSpacing: pick('tracking') !== whole.tracking ? pick('tracking') : undefined,
        textCase: pick('case') !== whole.case ? pick('case') : undefined,
        underline: part.underline,
      });
      if (Object.keys(delta).length) runs.push({ start, end: offset, ...delta });
    }
    return { content: parts.map(part => typeof part === 'string' ? part : part.text).join(''), runs };
  }
  function resolveText(item: Extract<z.infer<typeof concrete>, { kind: 'text' }>, path: string) {
    const preset = item.style ? styles.get(item.style) : undefined;
    if (item.style && !preset) throw new Error(`${path}: unknown typography alias "${item.style}".`);
    const fields = parse(typography, {
      font: item.font ?? preset?.font, fontSize: item.fontSize ?? preset?.fontSize,
      lineHeight: item.lineHeight ?? preset?.lineHeight, color: item.color ?? preset?.color,
      tracking: item.tracking ?? preset?.tracking, case: item.case ?? preset?.case,
      textAlign: item.textAlign ?? preset?.textAlign,
    }, path);
    resolveColor(fields.color);
    return fields;
  }

  for (const key of components.keys()) inspectComponent(key);
  inspect(spec.root, 'root', 1, new Set());

  let expanded = 0;
  const imageIds = new Set<string>();
  const ids = new Set<string>();
  // The fill behind each component's first use, shown behind its main component in the Components board.
  const backdrops = new Map<string, string>();
  function expand(value: unknown, path: string, depth: number, scope?: string, backdrop?: string): unknown {
    if (depth > MAX_DEPTH) throw new Error(`Expanded blueprint exceeds maximum depth of ${MAX_DEPTH}.`);
    if (++expanded > MAX_NODES) throw new Error(`Expanded blueprint exceeds ${MAX_NODES} nodes.`);
    const source = parseNode(value, path);
    const item = source.kind === 'use' ? inspectOverride(source, definitions.get(source.component)!, path) : source;
    const id = item.key
      ? scope ? 's-' + createHash('sha256').update(scope + '/' + item.key).digest('hex').slice(0, 32) : 'k-' + item.key
      : path;
    if (ids.has(id)) throw new Error(`Duplicate stable key "${item.key}".`);
    ids.add(id);
    const placed = item.x !== undefined || item.y !== undefined;
    const [horizontal, vertical] = item.pin ?? ['left', 'top'];
    const common = {
      id, width: sizing(item.width ?? (item.kind === 'text' || (placed && item.kind === 'stack') ? 'hug' : 'fill')),
      ...(placed ? { position: { x: item.x ?? 0, y: item.y ?? 0, constraints: { horizontal, vertical } } } : {}),
      ...defined({ opacity: item.opacity, rotation: item.rotate, minWidth: item.minWidth, maxWidth: item.maxWidth, minHeight: item.minHeight, maxHeight: item.maxHeight }),
      ...(item.kind === 'text' || item.kind === 'icon' ? {} : defined({
        radius: item.radius,
        stroke: item.stroke && { color: item.stroke, weight: item.strokeWidth ?? 1, align: item.strokeAlign ?? 'inside', ...defined({ opacity: item.strokeOpacity }) },
      })),
    };
    switch (item.kind) {
      case 'stack': {
        const [top, right, bottom, left] = typeof item.pad === 'number'
          ? [item.pad, item.pad, item.pad, item.pad] : item.pad ?? [0, 0, 0, 0];
        const childScope = source.kind === 'use' ? id : scope;
        return {
          ...common, type: 'frame', name: item.name ?? (depth === 1 ? spec.name : source.kind === 'use'
            ? source.component : item.axis === 'horizontal' ? 'Horizontal group' : 'Vertical group'),
          height: sizing(item.height ?? 'hug'), direction: item.axis ?? 'vertical', gap: item.gap ?? 0,
          padding: { top, right, bottom, left }, align: item.align, justify: item.justify,
          ...(item.fill ? { fill: item.fill } : {}), ...paintOutput(item),
          ...(native && source.kind === 'use' ? { component: source.component } : {}),
          ...(native && source.kind === 'use' && backdrop && !backdrops.has(source.component) ? (backdrops.set(source.component, backdrop), {}) : {}),
          ...defined({ clip: item.clip, wrap: item.wrap, wrapGap: item.rowGap, grid: item.grid }),
          children: item.children.map((child, i) => expand(child, `${path}-${i + 1}`, depth + 1, childScope, item.fill ?? backdrop)),
        };
      }
      case 'text': {
        const { content, runs } = resolveRuns(item, path);
        return {
          ...common, type: 'text', name: item.name ?? (content.trim().replace(/\s+/g, ' ').slice(0, 60) || 'Text'),
          height: sizing(item.height ?? 'hug'), content, ...textOutput(resolveText(item, path), item.valign),
          ...(runs.length ? { runs } : {}),
        };
      }
      case 'icon': {
        const edge = { mode: 'fixed' as const, value: item.size ?? 24 };
        return { ...common, type: 'icon', name: item.name ?? `Icon ${item.icon}`, width: edge, height: edge, icon: item.icon, weight: item.weight ?? 'regular', color: item.color };
      }
      case 'rect':
        return { ...common, type: 'rectangle', name: item.name ?? 'Color block', height: sizing(item.height ?? 1), ...(item.fill ? { fill: item.fill } : {}), ...paintOutput(item) };
      case 'image':
        if (item.height === undefined) throw new Error(`${path}: image height is required.`);
        imageIds.add(item.asset ?? 'placeholder');
        return { ...common, type: 'image', name: item.name ?? (item.asset && item.asset !== 'placeholder' ? 'Image' : 'Image placeholder'), height: sizing(item.height), asset: item.asset ?? 'placeholder', scale: item.crop ?? 'fill' };
    }
  }
  const native = spec.figmaComponents === true;
  const root = expand(spec.root, 'node', 1);
  // Main components for every stack component an instance uses, dependencies first.
  const mains: { name: string; root: unknown }[] = [];
  if (native) {
    const used = new Set<string>();
    const collect = (node: any) => {
      if (node?.component) used.add(node.component);
      for (const child of node?.children ?? []) collect(child);
    };
    collect(root);
    const done = new Set<string>();
    const add = (name: string) => {
      if (done.has(name)) return;
      done.add(name);
      const main = expand(components.get(name), `component-${name}`, 2, `component:${name}`) as any;
      const nested = new Set<string>();
      const walk = (node: any) => { for (const child of node?.children ?? []) { if (child.component) nested.add(child.component); walk(child); } };
      walk(main);
      for (const dependency of nested) add(dependency);
      mains.push({ name, root: { ...main, name }, ...(backdrops.has(name) ? { backdrop: backdrops.get(name) } : {}) });
    };
    for (const name of used) add(name);
  }
  return validateDesign({ version: '0.1', project: { name: spec.name }, ...(spec.variables ? { variables: { collection: spec.variables } } : {}), tokens: { colors }, ...(mains.length ? { components: mains } : {}), assets: [...imageIds].sort().map((id) => id === 'placeholder' ? placeholderAsset : { id, ...libraryAsset }), root });
}
