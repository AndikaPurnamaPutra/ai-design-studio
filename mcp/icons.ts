// Resolves Phosphor icon names to SVG markup from the installed @phosphor-icons/core package (MIT).
// Only names are accepted; file locations are derived from the package root, never from callers.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { DesignDocument, DesignNode } from '../src/schema/design.ts';
import { ICON_NAME, MAX_DESIGN_ICONS, checkIconSvg, iconKey, type IconWeight } from '../src/schema/icons.ts';

// The package exports no package.json, so walk up from its entry file to the folder that holds assets/.
function packageAssets() {
  let dir = dirname(createRequire(import.meta.url).resolve('@phosphor-icons/core'));
  while (!existsSync(join(dir, 'assets', 'regular')) && dirname(dir) !== dir) dir = dirname(dir);
  return join(dir, 'assets');
}
const assets = packageAssets();
let names: string[] | undefined;
const allNames = () => names ??= readdirSync(join(assets, 'regular')).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4)).sort();

/** Up to five known names closest to a guess: shared words first, then edit distance. */
export function suggestIcons(guess: string) {
  const words = guess.split('-');
  const distance = (a: string, b: string) => {
    const row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      let prev = row[0]++;
      for (let j = 1; j <= b.length; j++) { const next = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = row[j]; row[j] = next; }
    }
    return row[b.length];
  };
  return allNames().map((n) => ({ n, shared: words.filter((w) => n.split('-').includes(w)).length, d: distance(guess, n) }))
    .sort((x, y) => y.shared - x.shared || x.d - y.d || x.n.localeCompare(y.n)).slice(0, 5).map((x) => x.n);
}

export function readIcon(icon: string, weight: IconWeight): string {
  if (!ICON_NAME.test(icon)) throw new Error(`"${String(icon).slice(0, 40)}" is not an icon name.`);
  const file = join(assets, weight, weight === 'regular' ? `${icon}.svg` : `${icon}-${weight}.svg`);
  if (!existsSync(file)) throw new Error(`Unknown icon "${icon}". Phosphor names such as: ${suggestIcons(icon).join(', ')}.`);
  return checkIconSvg(readFileSync(file, 'utf8'));
}

/** Collects every icon in a validated design and returns SVG markup keyed by "name:weight" for the bridge. */
export function resolveDesignIcons(design: DesignDocument) {
  const keys = new Map<string, [string, IconWeight]>();
  const visit = (node: DesignNode) => {
    if (node.type === 'icon') keys.set(iconKey(node.icon, node.weight), [node.icon, node.weight]);
    if (node.type === 'frame') node.children.forEach(visit);
  };
  visit(design.root);
  if (!keys.size) return undefined;
  if (keys.size > MAX_DESIGN_ICONS) throw new Error(`A design may use at most ${MAX_DESIGN_ICONS} distinct icons.`);
  return Object.fromEntries([...keys].map(([key, [icon, weight]]) => [key, readIcon(icon, weight)]));
}
