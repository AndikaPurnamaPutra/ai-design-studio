import { validateDesign, type DesignNode, type FrameSpec } from '../schema/design';
import { rotateAroundCentre } from '../schema/geometry';
import { libraryName } from '../schema/names';
import { gridWarning, layoutGrids } from '../schema/grid';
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

/**
 * A translucent solid paint. Figma resets the opacity of paints bound to a colour variable on regular
 * frames, so translucent paints keep the palette colour unbound; opaque paints stay bound.
 */
function translucent(paint: SolidPaint, opacity: number): SolidPaint {
  return { type: 'SOLID', color: paint.color, opacity };
}

function configureSurface(node: Surface, spec: Exclude<DesignNode, { type: 'text' | 'icon' }>, paint: (id: string) => SolidPaint) {
  if (typeof spec.radius === 'number') node.cornerRadius = spec.radius;
  else if (spec.radius) [node.topLeftRadius, node.topRightRadius, node.bottomRightRadius, node.bottomLeftRadius] = spec.radius;
  if (!spec.stroke) return;
  node.strokes = [spec.stroke.opacity !== undefined ? translucent(paint(spec.stroke.color), spec.stroke.opacity) : paint(spec.stroke.color)];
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
  return [spec.fillOpacity !== undefined ? translucent(paint(spec.fill), spec.fillOpacity) : paint(spec.fill)];
}
function applyEffects(node: FrameNode | RectangleNode, spec: PaintSpec, paint: (id: string) => SolidPaint) {
  const effects: Effect[] = (spec.shadows ?? []).map((s) => ({
    type: 'DROP_SHADOW', color: { ...paint(s.color).color, a: s.opacity }, offset: { x: s.x, y: s.y },
    radius: s.blur, spread: s.spread, visible: true, blendMode: 'NORMAL',
  }));
  if (spec.backgroundBlur) effects.push({ type: 'BACKGROUND_BLUR', blurType: 'NORMAL', radius: spec.backgroundBlur, visible: true });
  if (effects.length) node.effects = effects;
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
/** Clears a page-container mark that an earlier hand-over set on a frame that is really one design. */
export const releasePageContainer = (id: string) => { pageContainers.delete(id); };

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
        applyEffects(frame, spec, resources.paint);
        frame.clipsContent = spec.clip ?? false;
        if (spec.grid) {
          frame.layoutGrids = layoutGrids(spec.grid) as LayoutGrid[];
          const warning = spec.width.mode === 'fixed' ? gridWarning(spec.name, spec.width.value, spec.grid) : undefined;
          if (warning) resources.warnings.push(warning);
        }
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
        applyEffects(node, spec, resources.paint);
        break;
      case 'icon': {
        // Native vectors from checked SVG markup, scaled from the icon's own grid (256 px Phosphor, 24 px brand) and recoloured from the palette.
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

  /**
   * Styles a Components frame as a visible board in Figma's component purple, with a title header.
   * Idempotent: older, unstyled boards are upgraded the next time a render uses them.
   */
  const INK = { r: 0.09, g: 0.09, b: 0.08 };
  const GREY = { r: 0.45, g: 0.44, b: 0.42 };
  const LINE = { r: 0, g: 0, b: 0 };
  async function styleBoard(board: FrameNode) {
    // A neutral, clearly bounded board: light grey fill, hairline border, rounded corners.
    board.fills = [{ type: 'SOLID', color: { r: 0.965, g: 0.961, b: 0.953 } }];
    board.strokes = [{ type: 'SOLID', color: LINE, opacity: 0.12 }];
    board.strokeWeight = 1;
    board.dashPattern = [];
    board.cornerRadius = 24;
    board.itemSpacing = 32;
    board.clipsContent = false;
    const oldHeader = board.children.find((n) => n.name === 'Components header');
    if (oldHeader && 'children' in oldHeader) {
      // Recolour a header made by an earlier (purple) version of the board.
      for (const text of oldHeader.children) {
        if (text.type === 'TEXT') text.fills = [{ type: 'SOLID', color: text.name === 'Components title' ? INK : GREY }];
      }
      return;
    }
    try {
      const label = { family: 'Inter', style: 'Medium' };
      await figma.loadFontAsync(label);
      // Title and note sit together in a small header; the board's 40 px gap separates them from the mains.
      const header = track(figma.createFrame());
      header.name = 'Components header';
      header.layoutMode = 'VERTICAL';
      header.itemSpacing = 6;
      header.fills = [];
      board.insertChild(0, header);
      header.layoutSizingHorizontal = 'HUG';
      header.layoutSizingVertical = 'HUG';
      const title = track(figma.createText());
      title.fontName = label;
      title.fontSize = 24;
      title.characters = 'Components';
      title.fills = [{ type: 'SOLID', color: INK }];
      title.name = 'Components title';
      header.appendChild(title);
      const note = track(figma.createText());
      note.fontName = label;
      note.fontSize = 13;
      note.characters = 'Main components. Edit here to update every instance.';
      note.fills = [{ type: 'SOLID', color: GREY }];
      note.name = 'Components note';
      header.appendChild(note);
    } catch { /* The title is optional when Inter is unavailable. */ }
  }

  // Existing mains moved onto new plates; moved back before rollback removes the plates.
  const moved: { main: ComponentNode; parent: FrameNode; index: number }[] = [];
  // Old plates left empty by moving their main into a card; removed only after a successful render.
  const emptied: FrameNode[] = [];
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
      const name = libraryName(wrapper ? wrapper.name : design.root.name);
      library = findLibrary?.(name);
      if (!library) {
        library = track(figma.createFrame());
        newLibrary = true;
        library.name = name;
        library.layoutMode = 'VERTICAL';
        library.itemSpacing = 40;
        library.paddingTop = library.paddingRight = library.paddingBottom = library.paddingLeft = 40;
        library.clipsContent = false;
        page.appendChild(library);
        library.resizeWithoutConstraints(design.root.width.mode === 'fixed' ? design.root.width.value + 80 : 1520, 100);
        library.primaryAxisSizingMode = 'AUTO';
        library.counterAxisSizingMode = 'FIXED';
      }
      await styleBoard(library);
      // Each main sits in a card: its name, then a plate in the colour it is used on, at its real width.
      const label = { family: 'Inter', style: 'Medium' };
      let labels = true;
      try { await figma.loadFontAsync(label); } catch { labels = false; }
      const plateWidth = design.root.width.mode === 'fixed' ? design.root.width.value : 1440;
      const makeCard = (name: string, spec: FrameSpec, backdrop?: string) => {
        const card = track(figma.createFrame());
        card.name = `${name} — card`;
        card.layoutMode = 'VERTICAL';
        card.itemSpacing = 10;
        card.fills = [];
        library!.appendChild(card);
        card.layoutSizingHorizontal = 'HUG';
        card.layoutSizingVertical = 'HUG';
        if (labels) {
          const text = track(figma.createText());
          text.fontName = label;
          text.fontSize = 12;
          text.characters = name;
          text.fills = [{ type: 'SOLID', color: GREY }];
          text.name = 'Component name';
          card.appendChild(text);
        }
        const plate = track(figma.createFrame());
        plate.name = 'Plate';
        plate.layoutMode = 'VERTICAL';
        plate.paddingTop = plate.paddingBottom = 32;
        plate.paddingLeft = plate.paddingRight = 40;
        plate.cornerRadius = 12;
        plate.fills = backdrop ? [resources.paint(backdrop)] : [{ type: 'SOLID', color: { r: 1, g: 1, b: 1 } }];
        plate.strokes = [{ type: 'SOLID', color: LINE, opacity: 0.08 }];
        plate.strokeWeight = 1;
        card.appendChild(plate);
        if (spec.width.mode === 'fill') {
          // Rows that fill their section are shown at the section's content width.
          plate.resizeWithoutConstraints(plateWidth, 100);
          plate.layoutSizingHorizontal = 'FIXED';
        } else plate.layoutSizingHorizontal = 'HUG';
        plate.layoutSizingVertical = 'HUG';
        return plate;
      };
      const isMain = (n: SceneNode): n is ComponentNode => n.type === 'COMPONENT';
      const existing = library.findAll ? library.findAll((n) => n.type === 'COMPONENT') as ComponentNode[]
        : library.children.flatMap((n) => isMain(n) ? [n] : 'children' in n ? (n.children as SceneNode[]).flatMap((c) => isMain(c) ? [c] : 'children' in c ? (c.children as SceneNode[]).filter(isMain) : []) : []);
      for (const { name, root: spec, backdrop } of design.components) {
        const signature = `ai-design-studio:${specSignature(spec)}`;
        const same = existing.find((main) => main.description === signature && (main.name === name || main.name.startsWith(`${name} `)));
        if (same) {
          // Older boards kept mains loose or on bare plates: move a reused main into a card (instances stay linked).
          const parent = same.parent as FrameNode | null;
          if (parent && parent.name !== 'Plate') {
            moved.push({ main: same, parent, index: parent.children.indexOf(same) });
            const plate = makeCard(same.name, spec, backdrop);
            plate.appendChild(same);
            if (parent !== library && parent.children.length === 0) emptied.push(parent);
          }
          mains.set(name, same);
          continue;
        }
        const plate = makeCard(name, spec, backdrop);
        const frame = createNode({ ...spec, width: spec.width.mode === 'fill' ? { mode: 'fill' } : spec.width }, plate);
        const main = track(figma.createComponentFromNode(frame));
        const taken = new Set(existing.map((n) => n.name));
        let unique = name;
        for (let i = 2; taken.has(unique); i++) unique = `${name} ${i}`;
        main.name = unique;
        main.description = signature;
        if (unique !== name && labels) {
          const text = plate.parent?.children[0];
          if (text && text.type === 'TEXT') text.characters = unique;
        }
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
    else if (appendTo && appendTo !== wrapper && appendTo.parent === wrapper) {
      // Appending to a section puts the new one directly below it (before a footer), not at the end of the page.
      wrapper.insertChild(wrapper.children.indexOf(appendTo) + 1, root);
    }
    if (library && newLibrary) {
      const anchor = wrapper ?? root;
      library.x = anchor.x + anchor.width + 120;
      library.y = anchor.y;
    }
    figma.viewport.scrollAndZoomIntoView([root]);
    page.selection = [root];
    if (replace && !replace.removed) replace.remove();
    for (const frame of emptied) if (!frame.removed && frame.children.length === 0) frame.remove();
    return { root, page: wrapper, library, warnings: resources.warnings };
  } catch (error) {
    for (const { main, parent, index } of moved.reverse()) {
      try { if (!main.removed && !parent.removed) parent.insertChild(Math.min(index, parent.children.length), main); } catch { /* best effort */ }
    }
    for (const node of created.reverse()) {
      if (!node.removed) node.remove();
    }
    restore?.();
    unbind?.();
    throw error;
  }
}
