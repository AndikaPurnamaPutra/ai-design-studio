import { validateDesign, type DesignNode, type FrameSpec } from '../schema/design';
import { rotateAroundCentre } from '../schema/geometry';
import { prepareResources } from './resources';

const alignment = { start: 'MIN', center: 'CENTER', end: 'MAX' } as const;
const sizing = { fixed: 'FIXED', hug: 'HUG', fill: 'FILL' } as const;

function configureFrame(frame: FrameNode, spec: FrameSpec) {
  frame.layoutMode = spec.direction === 'horizontal' ? 'HORIZONTAL' : 'VERTICAL';
  frame.paddingTop = spec.padding.top;
  frame.paddingRight = spec.padding.right;
  frame.paddingBottom = spec.padding.bottom;
  frame.paddingLeft = spec.padding.left;
  frame.itemSpacing = spec.gap;
  frame.counterAxisAlignItems = alignment[spec.align];
  frame.primaryAxisAlignItems = spec.justify === 'space-between' ? 'SPACE_BETWEEN' : alignment[spec.justify];
  if (spec.wrap) {
    frame.layoutWrap = 'WRAP';
    frame.counterAxisSpacing = spec.wrapGap ?? spec.gap;
  }
}

const textAlign = { left: 'LEFT', center: 'CENTER', right: 'RIGHT', justify: 'JUSTIFIED' } as const;
const textAlignVertical = { top: 'TOP', center: 'CENTER', bottom: 'BOTTOM' } as const;
const textCase = { upper: 'UPPER', lower: 'LOWER', title: 'TITLE' } as const;
const strokeAlign = { inside: 'INSIDE', center: 'CENTER', outside: 'OUTSIDE' } as const;
const constraint = { left: 'MIN', top: 'MIN', right: 'MAX', bottom: 'MAX', center: 'CENTER', stretch: 'STRETCH', scale: 'SCALE' } as const;
type Surface = FrameNode | RectangleNode;
type TextSpec = Extract<DesignNode, { type: 'text' }>;

function applyRuns(text: TextNode, spec: TextSpec, font: (font: FontName) => FontName, paint: (id: string) => SolidPaint) {
  for (const run of spec.runs ?? []) {
    const { start, end } = run;
    if (run.font) text.setRangeFontName(start, end, font(run.font));
    if (run.fontSize !== undefined) text.setRangeFontSize(start, end, run.fontSize);
    if (run.lineHeight !== undefined) text.setRangeLineHeight(start, end, { unit: 'PIXELS', value: run.lineHeight });
    if (run.color) text.setRangeFills(start, end, [paint(run.color)]);
    if (run.letterSpacing !== undefined) text.setRangeLetterSpacing(start, end, { unit: 'PERCENT', value: run.letterSpacing });
    if (run.textCase) text.setRangeTextCase(start, end, textCase[run.textCase]);
    if (run.underline !== undefined) text.setRangeTextDecoration(start, end, run.underline ? 'UNDERLINE' : 'NONE');
  }
}

function configureSurface(node: Surface, spec: Exclude<DesignNode, { type: 'text' | 'icon' }>, paint: (id: string) => SolidPaint) {
  if (typeof spec.radius === 'number') node.cornerRadius = spec.radius;
  else if (spec.radius) [node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius] = spec.radius;
  if (!spec.stroke) return;
  node.strokes = [{ ...paint(spec.stroke.color), ...(spec.stroke.opacity !== undefined ? { opacity: spec.stroke.opacity } : {}) }];
  node.strokeAlign = strokeAlign[spec.stroke.align];
  if (typeof spec.stroke.weight === 'number') node.strokeWeight = spec.stroke.weight;
  else [node.strokeTopWeight, node.strokeRightWeight, node.strokeBottomWeight, node.strokeLeftWeight] = spec.stroke.weight;
}

/** Stable fingerprint of a main component's specification (IDs excluded), stored in its description. */
export function specSignature(spec: unknown): string {
  const text = JSON.stringify(spec, (key, value) => key === 'id' ? undefined : value);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(16).padStart(8, '0') + text.length.toString(16);
}

type PaintSpec = Extract<DesignNode, { type: 'frame' | 'rectangle' }>;
/** CSS-style angle (0 = up, 90 = right, 180 = down) to Figma's normalized gradient transform. */
export function gradientTransform(angle: number): Transform {
  const r = (angle * Math.PI) / 180;
  const [s, c] = [Math.sin(r), Math.cos(r)];
  return [[s, -c, 0.5 - 0.5 * s + 0.5 * c], [c, s, 0.5 - 0.5 * c - 0.5 * s]];
}
function fillsFor(spec: PaintSpec, paint: (id: string) => SolidPaint): Paint[] {
  if (spec.gradient) {
    return [{
      type: 'GRADIENT_LINEAR', gradientTransform: gradientTransform(spec.gradient.angle),
      gradientStops: spec.gradient.stops.map((stop) => ({ position: stop.at, color: { ...paint(stop.color).color, a: stop.opacity } })),
    }];
  }
  if (!spec.fill) return [];
  return [{ ...paint(spec.fill), ...(spec.fillOpacity !== undefined ? { opacity: spec.fillOpacity } : {}) }];
}
function applyEffects(node: FrameNode | RectangleNode, spec: PaintSpec) {
  if (spec.backgroundBlur) node.effects = [{ type: 'BACKGROUND_BLUR', blurType: 'NORMAL', radius: spec.backgroundBlur, visible: true }];
}

function placeOnPage(root: FrameNode, page: PageNode) {
  const center = figma.viewport.center;
  let x = Math.round(center.x - root.width / 2);
  const y = Math.round(center.y - root.height / 2);
  const gap = 80;
  const neighbors = page.children
    .filter((node) => node.id !== root.id)
    .map((node) => node.absoluteBoundingBox)
    .filter((box): box is Rect => !!box && box.y < y + root.height + gap && box.y + box.height > y - gap)
    .sort((a, b) => a.x - b.x);
  for (const box of neighbors) {
    if (x + root.width + gap <= box.x) break;
    x = Math.max(x, box.x + box.width + gap);
  }
  root.x = x;
  root.y = y;
}

// Page containers created in this plugin run. Kept in memory: plugin data needs a manifest ID,
// and appending is limited to session frames anyway.
const pageContainers = new Set<string>();
export const isPageContainer = (id: string) => pageContainers.has(id);
/** Restores a page container remembered from an earlier plugin run (verified by the caller). */
export const adoptPageContainer = (id: string) => { pageContainers.add(id); };

/**
 * Finds or creates the vertical page container for a session frame. The first append moves the frame
 * into a transparent Auto Layout wrapper at the same position; restore() undoes that move on failure.
 */
function pageContainer(target: FrameNode, page: PageNode) {
  if (pageContainers.has(target.id)) return { wrapper: target, restore: undefined };
  const parent = target.parent;
  if (parent && parent.type === 'FRAME' && pageContainers.has(parent.id)) return { wrapper: parent, restore: undefined };
  if (parent !== page) throw new Error('Sections can only be appended to a top-level frame created in this session.');
  const index = page.children.indexOf(target);
  const { x, y } = target;
  const wrapper = figma.createFrame();
  try {
    wrapper.name = `${target.name} — page`;
    wrapper.fills = [];
    wrapper.clipsContent = false;
    wrapper.layoutMode = 'VERTICAL';
    wrapper.itemSpacing = 0;
    page.insertChild(index, wrapper);
    wrapper.resizeWithoutConstraints(target.width, Math.max(target.height, 1));
    wrapper.primaryAxisSizingMode = 'AUTO';
    wrapper.counterAxisSizingMode = 'FIXED';
    wrapper.x = x;
    wrapper.y = y;
    wrapper.appendChild(target);
  } catch (error) {
    if (target.parent !== page) page.insertChild(index, target);
    target.x = x;
    target.y = y;
    if (!wrapper.removed) wrapper.remove();
    throw error;
  }
  pageContainers.add(wrapper.id);
  const restore = () => {
    page.insertChild(Math.min(index, page.children.length), target);
    target.x = x;
    target.y = y;
    if (!wrapper.removed) wrapper.remove();
    pageContainers.delete(wrapper.id);
  };
  return { wrapper, restore };
}

export async function renderDesign(
  input: unknown, assets: ReadonlyMap<string, Uint8Array>, beforeCreate?: () => Promise<void>,
  icons: ReadonlyMap<string, string> = new Map(), appendTo?: FrameNode,
  findLibrary?: (name: string) => FrameNode | undefined,
  replace?: FrameNode,
) {
  const design = validateDesign(input);
  const page = figma.currentPage;
  const resources = await prepareResources(design, assets, icons);
  if (beforeCreate) await beforeCreate();
  if (figma.currentPage.id !== page.id) throw new Error('The active page changed. Generate again on the intended page.');

  const created: SceneNode[] = [];
  function track<T extends SceneNode>(node: T): T {
    created.push(node);
    return node;
  }

  const mains = new Map<string, ComponentNode>();

  /** Copies per-instance text (and its runs) onto an instance whose structure matches the spec. */
  function applyInstanceTexts(spec: FrameSpec, node: ChildrenMixin) {
    spec.children.forEach((child, index) => {
      const target = node.children[index];
      if (!target) return;
      if (child.type === 'text' && target.type === 'TEXT') {
        if (target.characters !== child.content) target.characters = child.content;
        applyRuns(target, child, resources.font, resources.paint);
      } else if (child.type === 'frame' && 'children' in target) {
        applyInstanceTexts(child, target);
      }
    });
  }

  function createNode(spec: DesignNode, parent: FrameNode | PageNode): FrameNode | TextNode | RectangleNode {
    let node: FrameNode | TextNode | RectangleNode;
    switch (spec.type) {
      case 'frame': {
        const main = spec.component ? mains.get(spec.component) : undefined;
        // An instance takes its structure from the main component; root fields and texts become overrides.
        const frame = main ? track(main.createInstance()) as unknown as FrameNode : track(figma.createFrame());
        configureFrame(frame, spec);
        frame.fills = fillsFor(spec, resources.paint);
        applyEffects(frame, spec);
        frame.clipsContent = spec.clip ?? false;
        node = frame;
        break;
      }
      case 'text': {
        const text = track(figma.createText());
        text.fontName = resources.font(spec.font);
        text.fontSize = spec.fontSize;
        text.lineHeight = { unit: 'PIXELS', value: spec.lineHeight };
        text.fills = [resources.paint(spec.color)];
        text.characters = spec.content;
        if (spec.letterSpacing !== undefined) text.letterSpacing = { unit: 'PERCENT', value: spec.letterSpacing };
        if (spec.textCase) text.textCase = textCase[spec.textCase];
        if (spec.textAlign) text.textAlignHorizontal = textAlign[spec.textAlign];
        if (spec.textAlignVertical) text.textAlignVertical = textAlignVertical[spec.textAlignVertical];
        applyRuns(text, spec, resources.font, resources.paint);
        node = text;
        break;
      }
      case 'rectangle':
        node = track(figma.createRectangle());
        node.fills = fillsFor(spec, resources.paint);
        applyEffects(node, spec);
        break;
      case 'icon': {
        // Native vectors from checked SVG markup, scaled from the 256 px Phosphor grid and recoloured from the palette.
        const icon = track(figma.createNodeFromSvg(resources.icon(spec.icon, spec.weight)));
        icon.fills = [];
        const edge = spec.width.mode === 'fixed' ? spec.width.value : 24;
        icon.rescale(edge / Math.max(icon.width, 1));
        const paint = resources.paint(spec.color);
        for (const child of icon.findAll((n) => 'fills' in n)) {
          const shape = child as GeometryMixin & SceneNode;
          if (Array.isArray(shape.fills) && shape.fills.length) shape.fills = [paint];
          if (Array.isArray(shape.strokes) && shape.strokes.length) shape.strokes = [paint];
        }
        node = icon;
        break;
      }
      case 'image':
        node = track(figma.createRectangle());
        node.fills = [{ type: 'IMAGE', imageHash: resources.image(spec.asset), scaleMode: spec.scale === 'fill' ? 'FILL' : 'FIT' }];
        break;
    }

    node.name = spec.name;
    if (spec.opacity !== undefined) node.opacity = spec.opacity;
    if (node.type !== 'TEXT' && spec.type !== 'text' && spec.type !== 'icon') configureSurface(node, spec, resources.paint);
    parent.appendChild(node);
    // Absolute children leave the Auto Layout flow before sizing; FILL is rejected for them during validation.
    if (spec.position) node.layoutPositioning = 'ABSOLUTE';
    const width = spec.width.mode === 'fixed' ? spec.width.value : node.width;
    const height = spec.height.mode === 'fixed' ? spec.height.value : node.height;
    if (spec.width.mode === 'fixed' || spec.height.mode === 'fixed') {
      node.resizeWithoutConstraints(Math.max(width, 1), Math.max(height, 1));
    }
    if (node.type === 'TEXT') {
      node.textAutoResize = spec.width.mode === 'hug' ? 'WIDTH_AND_HEIGHT' : spec.height.mode === 'hug' ? 'HEIGHT' : 'NONE';
      if (spec.width.mode === 'fill') node.layoutSizingHorizontal = 'FILL';
      if (spec.height.mode === 'fill') node.layoutSizingVertical = 'FILL';
    } else {
      node.layoutSizingHorizontal = sizing[spec.width.mode];
      node.layoutSizingVertical = sizing[spec.height.mode];
    }
    // Min/max constraints are valid only once the node sits in Auto Layout with non-fixed sizing.
    if (spec.minWidth !== undefined) node.minWidth = spec.minWidth;
    if (spec.maxWidth !== undefined) node.maxWidth = spec.maxWidth;
    if (spec.minHeight !== undefined) node.minHeight = spec.minHeight;
    if (spec.maxHeight !== undefined) node.maxHeight = spec.maxHeight;
    if ((node.type as string) === 'INSTANCE' && spec.type === 'frame') applyInstanceTexts(spec, node as unknown as ChildrenMixin);
    else if (node.type === 'FRAME' && spec.type === 'frame') {
      for (const child of spec.children) createNode(child, node);
    }
    if (spec.position) {
      node.x = spec.position.x;
      node.y = spec.position.y;
      node.constraints = { horizontal: constraint[spec.position.constraints.horizontal], vertical: constraint[spec.position.constraints.vertical] };
    }
    if (spec.rotation) {
      const { rotation, x, y } = rotateAroundCentre(node, spec.rotation);
      node.rotation = rotation;
      node.x = x;
      node.y = y;
    }
    return node;
  }

  let restore: (() => void) | undefined;
  let unbind: (() => void) | undefined;
  try {
    unbind = await resources.bindVariables();
    if (figma.currentPage.id !== page.id) throw new Error('The active page changed. Generate again on the intended page.');
    let container: FrameNode | PageNode = page;
    let wrapper: FrameNode | undefined;
    // Replacing a section renders into its page container; replacing a top-level frame renders on the page.
    const replaceParent = replace?.parent;
    if (replace && replaceParent?.type === 'FRAME' && pageContainers.has(replaceParent.id)) {
      wrapper = replaceParent;
      container = wrapper;
      if (design.root.width.mode === 'fixed' && design.root.width.value > wrapper.width) {
        throw new Error(`The section is ${design.root.width.value} px wide but the page is ${wrapper.width} px.`);
      }
    } else if (appendTo) {
      ({ wrapper, restore } = pageContainer(appendTo, page));
      container = wrapper;
      if (design.root.width.mode === 'fixed' && design.root.width.value > wrapper.width) {
        throw new Error(`The section is ${design.root.width.value} px wide but the page is ${wrapper.width} px.`);
      }
    }
    // Main components are built first, in one shared frame per page, so instances can refer to them.
    // Sections appended to the same page reuse that frame and any main with the same name and structure.
    let library: FrameNode | undefined;
    let newLibrary = false;
    if (design.components?.length) {
      const base = wrapper ? wrapper.name.replace(/ — page$/, '') : design.root.name;
      const libraryName = `${base} — Components`;
      library = findLibrary?.(libraryName);
      if (!library) {
        library = track(figma.createFrame());
        newLibrary = true;
        library.name = libraryName;
        library.layoutMode = 'VERTICAL';
        library.itemSpacing = 40;
        library.paddingTop = library.paddingRight = library.paddingBottom = library.paddingLeft = 40;
        library.fills = [];
        library.clipsContent = false;
        page.appendChild(library);
        library.resizeWithoutConstraints(design.root.width.mode === 'fixed' ? design.root.width.value + 80 : 1520, 100);
        library.primaryAxisSizingMode = 'AUTO';
        library.counterAxisSizingMode = 'FIXED';
      }
      const existing = library.children.filter((n): n is ComponentNode => n.type === 'COMPONENT');
      for (const { name, root: spec } of design.components) {
        const signature = `ai-design-studio:${specSignature(spec)}`;
        const same = existing.find((main) => main.description === signature && (main.name === name || main.name.startsWith(`${name} `)));
        if (same) { mains.set(name, same); continue; }
        const frame = createNode({ ...spec, width: spec.width.mode === 'fill' ? { mode: 'fill' } : spec.width }, library);
        const main = track(figma.createComponentFromNode(frame));
        const taken = new Set(library.children.filter((n) => n !== main).map((n) => n.name));
        let unique = name;
        for (let i = 2; taken.has(unique); i++) unique = `${name} ${i}`;
        main.name = unique;
        main.description = signature;
        mains.set(name, main);
      }
    }
    const root = createNode(design.root, container);
    if (root.type !== 'FRAME') throw new Error('Expected a root frame.');
    if (replace && replaceParent && 'children' in replaceParent) {
      // Take the old layer's place in its parent's order (and, on the page, its position), then remove it last.
      replaceParent.insertChild(replaceParent.children.indexOf(replace), root);
      if (replaceParent.type === 'PAGE') { root.x = replace.x; root.y = replace.y; }
    } else if (!wrapper) placeOnPage(root, page);
    if (library && newLibrary) {
      const anchor = wrapper ?? root;
      library.x = anchor.x + anchor.width + 120;
      library.y = anchor.y;
    }
    figma.viewport.scrollAndZoomIntoView([root]);
    page.selection = [root];
    if (replace && !replace.removed) replace.remove();
    return { root, page: wrapper, library, warnings: resources.warnings };
  } catch (error) {
    for (const node of created.reverse()) {
      if (!node.removed) node.remove();
    }
    restore?.();
    unbind?.();
    throw error;
  }
}
