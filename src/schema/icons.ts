// Icon limits and SVG checks shared by the MCP server and the plugin.
// Icons are named (Phosphor set, or the Simple Icons brand set with weight "brand"); SVG markup is resolved by the server, never authored by the AI.

export const ICON_NAME = /^[a-z0-9]+(-[a-z0-9]+){0,7}$/;
export const ICON_WEIGHTS = ['thin', 'light', 'regular', 'bold', 'fill', 'duotone', 'brand'] as const;
export type IconWeight = typeof ICON_WEIGHTS[number];
export const ICON_KEY = /^[a-z0-9]+(-[a-z0-9]+){0,7}:(thin|light|regular|bold|fill|duotone|brand)$/;
export const MAX_ICON_SVG = 16_000;
export const MAX_DESIGN_ICONS = 64;
export const iconKey = (icon: string, weight: IconWeight) => `${icon}:${weight}`;

const ALLOWED_TAGS = new Set(['svg', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'g']);

/** Accepts only plain shape markup: no scripts, styles, links, external references or event handlers. */
export function checkIconSvg(svg: string): string {
  if (svg.length > MAX_ICON_SVG) throw new Error(`Icon SVG exceeds ${MAX_ICON_SVG} characters.`);
  if (!/^<svg[\s>]/.test(svg.trim())) throw new Error('Icon is not an SVG document.');
  for (const [, tag] of svg.matchAll(/<\/?([a-zA-Z][\w:-]*)/g)) {
    if (!ALLOWED_TAGS.has(tag)) throw new Error(`Icon SVG contains a disallowed <${tag}> element.`);
  }
  if (/\son\w+\s*=|href\s*=|url\s*\(|javascript:|<!|<\?/i.test(svg)) throw new Error('Icon SVG contains disallowed attributes.');
  return svg.trim();
}
