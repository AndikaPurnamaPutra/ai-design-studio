import { hexToRgb, type DesignDocument, type DesignNode } from '../schema/design';
import { inspectImage } from '../schema/image';
import { checkIconSvg, iconKey, type IconWeight } from '../schema/icons';

function fontKey(font: FontName): string {
  return JSON.stringify([font.family, font.style]);
}

export async function prepareResources(
  design: DesignDocument,
  assets: ReadonlyMap<string, Uint8Array>,
  iconSvgs: ReadonlyMap<string, string> = new Map(),
) {
  const requested = new Map<string, FontName>();
  const imageIds = new Set<string>();
  const iconKeys = new Set<string>();

  function collect(node: DesignNode) {
    switch (node.type) {
      case 'frame': node.children.forEach(collect); break;
      case 'text':
        for (const font of [node.font, ...(node.runs ?? []).flatMap((run) => run.font ? [run.font] : [])]) requested.set(fontKey(font), font);
        break;
      case 'image': imageIds.add(node.asset); break;
      case 'icon': iconKeys.add(iconKey(node.icon, node.weight)); break;
    }
  }
  collect(design.root);

  const fallback = { family: 'Inter', style: 'Regular' };
  const fonts = new Map<string, FontName>();
  const warnings: string[] = [];
  for (const [key, font] of requested) {
    try {
      await figma.loadFontAsync(font);
      fonts.set(key, font);
    } catch {
      const description = `${font.family} ${font.style}`;
      if (key === fontKey(fallback)) throw new Error(`Required font is unavailable: ${description}.`);
      try {
        await figma.loadFontAsync(fallback);
      } catch {
        throw new Error(`Font ${description} and fallback Inter Regular are unavailable.`);
      }
      fonts.set(key, fallback);
      warnings.push(`Used Inter Regular for ${description}.`);
    }
  }

  // One Figma image per asset ID: repeated uses share the same hash. Images are created before any layer.
  const images = new Map<string, string>();
  for (const id of imageIds) {
    const bytes = assets.get(id);
    if (!bytes) throw new Error(`Image "${id}" was not supplied.`);
    try {
      inspectImage(bytes);
    } catch (error) {
      throw new Error(`Image "${id}": ${(error as Error).message}`);
    }
    try {
      images.set(id, figma.createImage(bytes).hash);
    } catch {
      throw new Error(`Figma could not decode image "${id}".`);
    }
  }

  // Every icon must arrive with checked markup before any layer is created.
  const icons = new Map<string, string>();
  for (const key of iconKeys) {
    const svg = iconSvgs.get(key);
    if (!svg) throw new Error(`Icon "${key}" was not supplied.`);
    try { icons.set(key, checkIconSvg(svg)); } catch (error) { throw new Error(`Icon "${key}": ${(error as Error).message}`); }
  }

  const colors = new Map(design.tokens.colors.map(({ id, value }) => [id, hexToRgb(value)]));
  const bound = new Map<string, Variable>();

  /**
   * Creates or reuses local colour variables named "color/<alias>" in the requested collection.
   * Existing variables are reused unchanged (a differing value only warns); returns an undo for new ones.
   */
  async function bindVariables(): Promise<() => void> {
    const settings = design.variables;
    if (!settings) return () => {};
    const created: { remove(): void }[] = [];
    const undo = () => { for (const item of created.reverse()) { try { item.remove(); } catch { /* best effort */ } } bound.clear(); };
    try {
      const collections = await figma.variables.getLocalVariableCollectionsAsync();
      let collection = collections.find((c) => c.name === settings.collection);
      if (!collection) {
        collection = figma.variables.createVariableCollection(settings.collection);
        created.push(collection);
      }
      const existing = new Map<string, Variable>();
      for (const id of collection.variableIds) {
        const variable = await figma.variables.getVariableByIdAsync(id);
        if (variable) existing.set(variable.name, variable);
      }
      const mode = collection.defaultModeId;
      for (const [alias, rgb] of colors) {
        const name = `color/${alias}`;
        let variable = existing.get(name);
        if (variable && variable.resolvedType !== 'COLOR') throw new Error(`Variable "${name}" in "${settings.collection}" is not a colour.`);
        if (!variable) {
          variable = figma.variables.createVariable(name, collection, 'COLOR');
          created.push(variable);
          variable.setValueForMode(mode, rgb);
        } else {
          const value = variable.valuesByMode[mode] as RGB | RGBA | undefined;
          if (value && typeof value === 'object' && 'r' in value && (Math.abs(value.r - rgb.r) + Math.abs(value.g - rgb.g) + Math.abs(value.b - rgb.b)) > 0.01) {
            warnings.push(`Kept the existing value of variable "${name}"; the palette differs.`);
          }
        }
        bound.set(alias, variable);
      }
    } catch (error) {
      undo();
      throw error;
    }
    return undo;
  }

  return {
    bindVariables,
    warnings,
    font: (font: FontName): FontName => fonts.get(fontKey(font))!,
    image: (id: string): string => images.get(id)!,
    icon: (name: string, weight: IconWeight): string => icons.get(iconKey(name, weight))!,
    paint: (id: string): SolidPaint => {
      const paint: SolidPaint = { type: 'SOLID', color: colors.get(id)! };
      const variable = bound.get(id);
      return variable ? figma.variables.setBoundVariableForPaint(paint, 'color', variable) : paint;
    },
  };
}
