import type { DesignDocument, DesignNode, FrameSpec } from '../src/schema/design.ts';

// Deterministic, offline checks over a validated design. These implement the rubric's
// deterministic checks that need no Figma access. They are not wired into MCP responses yet.
export type Check = { id: string; pass: boolean; detail: string };
const GENERIC_NAMES = new Set(['Horizontal group', 'Vertical group', 'Image placeholder', 'Color block']);

function luminance(hex: string) {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

type Visit = { node: DesignNode; ground?: string; depth: number };
function walk(root: FrameSpec, colors: Map<string, string>) {
  const out: Visit[] = [];
  const go = (node: DesignNode, ground: string | undefined, depth: number) => {
    out.push({ node, ground, depth });
    if (node.type === 'frame') {
      const next = node.fill ? colors.get(node.fill) : ground;
      node.children.forEach((child) => go(child, next, depth + 1));
    }
  };
  go(root, undefined, 1);
  return out;
}

export function evaluateDesign(design: DesignDocument): Check[] {
  const colors = new Map(design.tokens.colors.map(({ id, value }) => [id, value]));
  const nodes = walk(design.root, colors);
  const texts = nodes.filter((v): v is Visit & { node: Extract<DesignNode, { type: 'text' }> } => v.node.type === 'text');
  const fail = (items: string[]) => items.slice(0, 5).join('; ') + (items.length > 5 ? `; +${items.length - 5} more` : '');
  const checks: Check[] = [];
  const add = (id: string, problems: string[], ok: string) => checks.push({ id, pass: !problems.length, detail: problems.length ? fail(problems) : ok });

  add('contrast', texts.flatMap(({ node, ground }) => {
    if (!ground) return [`"${node.name}" has no filled ancestor`];
    const ratio = contrast(colors.get(node.color)!, ground);
    const min = node.fontSize >= 24 ? 3 : 4.5;
    return ratio < min ? [`"${node.name}" ${ratio.toFixed(2)}:1 < ${min}:1`] : [];
  }), 'all text meets WCAG AA against its nearest filled ancestor');

  const paragraphs = texts.filter(({ node }) => node.width.mode !== 'hug' && node.fontSize < 24);
  add('body-size', paragraphs.filter(({ node }) => node.fontSize < 16).map(({ node }) => `"${node.name}" ${node.fontSize}px`), 'paragraph text ≥ 16 px');
  add('min-size', texts.filter(({ node }) => node.fontSize < 12).map(({ node }) => `"${node.name}" ${node.fontSize}px`), 'all text ≥ 12 px');
  add('body-leading', paragraphs.filter(({ node }) => node.lineHeight / node.fontSize < 1.4)
    .map(({ node }) => `"${node.name}" ${(node.lineHeight / node.fontSize).toFixed(2)}×`), 'paragraph line height ≥ 1.4×');
  add('measure', paragraphs.flatMap(({ node }) => {
    if (node.width.mode !== 'fixed') return [];
    const chars = Math.round(node.width.value / (node.fontSize * 0.5));
    return chars < 35 || chars > 90 ? [`"${node.name}" ≈${chars} chars`] : [];
  }), 'fixed-width paragraphs ≈35–90 characters per line');

  const families = new Set(texts.map(({ node }) => node.font.family));
  add('families', families.size > 2 ? [[...families].join(', ')] : [], `${families.size} font famil${families.size === 1 ? 'y' : 'ies'}`);
  add('layer-names', nodes.filter(({ node, depth }) => depth > 1 && node.type !== 'text' && GENERIC_NAMES.has(node.name))
    .map(({ node }) => node.name), 'every non-text layer has a specific name');
  add('node-budget', nodes.length > 200 ? [`${nodes.length} nodes`] : [], `${nodes.length}/200 nodes`);
  return checks;
}

/**
 * Coarse composition skeleton for diversity measurement: one token per root child.
 * T text, R rule/block, I image, H/V stack followed by its direct children; "=" marks
 * a horizontal stack whose children all fill or share one fixed width (an even split).
 */
export function skeleton(design: DesignDocument): string {
  const letter = (n: DesignNode): string => n.type === 'text' ? 'T' : n.type === 'rectangle' ? 'R' : n.type === 'image' ? 'I' : n.type === 'icon' ? 'C'
    : n.direction === 'horizontal' ? 'H' : 'V';
  return design.root.children.map((child) => {
    if (child.type !== 'frame') return letter(child);
    const sizes = new Set(child.children.map((c) => c.width.mode === 'fixed' ? `f${c.width.value}` : c.width.mode));
    const even = child.direction === 'horizontal' && child.children.length > 1 && sizes.size === 1 && !sizes.has('hug') ? '=' : '';
    return `${letter(child)}${even}(${child.children.map(letter).join('')})`;
  }).join(' ');
}

/** Groups designs by identical skeleton and returns those repeated more than once. */
export function repeatedSkeletons(entries: { label: string; design: DesignDocument }[]) {
  const groups = new Map<string, string[]>();
  for (const { label, design } of entries) {
    const key = skeleton(design);
    groups.set(key, [...(groups.get(key) ?? []), label]);
  }
  return [...groups].filter(([, labels]) => labels.length > 1).map(([skeleton, labels]) => ({ skeleton, labels }));
}
