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
  return {
    warnings,
    font: (font: FontName): FontName => fonts.get(fontKey(font))!,
    image: (id: string): string => images.get(id)!,
    icon: (name: string, weight: IconWeight): string => icons.get(iconKey(name, weight))!,
    paint: (id: string): SolidPaint => ({ type: 'SOLID', color: colors.get(id)! }),
  };
}
