import { z } from './validation.ts';

const label = z.string().trim().min(1).max(200);
const maxFamilies = 20;
const maxStyles = 24;
const font = z.strictObject({ family: label, style: label });
export const fontQueryFields = {
  families: z.array(label).min(1).max(8).optional(),
  prefix: label.min(2).optional(),
  limit: z.number().int().min(1).max(maxFamilies).optional(),
  checks: z.array(font).min(1).max(12).optional(),
};
export const fontQuery = z.strictObject(fontQueryFields).refine(
  ({ families, prefix, checks, limit }) => Number(!!families) + Number(!!prefix) + Number(!!checks) === 1
    && (limit === undefined || prefix !== undefined),
  'Supply exactly one of families, prefix, or checks. Limit is for prefix search only.',
);
export const fontResult = z.union([
  z.strictObject({
    families: z.array(z.strictObject({ family: label, styles: z.array(label).max(maxStyles) })).max(maxFamilies),
    missing: z.array(label).max(8).optional(),
    truncated: z.literal(true).optional(),
  }),
  z.strictObject({ checks: z.array(font.extend({ available: z.boolean() })).max(12) }),
]);

const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export function lookupFonts(available: readonly z.infer<typeof font>[], query: z.infer<typeof fontQuery>): z.infer<typeof fontResult> {
  const { checks, families, prefix, limit = 6 } = query;
  if (checks) {
    const keys = new Set(available.map(({ family, style }) => JSON.stringify([family, style])));
    return { checks: checks.map(({ family, style }) => ({ family, style, available: keys.has(JSON.stringify([family, style])) })) };
  }
  const requested = new Set(families);
  const groups = new Map<string, Set<string>>();
  const normalizedPrefix = prefix?.toLowerCase();
  for (const { family, style } of available) {
    if (family.length > 200 || style.length > 200 || !family.trim() || !style.trim()) continue;
    if (families ? !requested.has(family) : !family.toLowerCase().startsWith(normalizedPrefix!)) continue;
    if (!groups.has(family)) groups.set(family, new Set());
    groups.get(family)!.add(style);
  }
  const matches = families ? [...requested].filter(family => groups.has(family)) : [...groups.keys()].sort(compare);
  const selected = families ? matches : matches.slice(0, limit);
  const missing = [...requested].filter(family => !groups.has(family));
  const truncated = selected.length < matches.length || selected.some(family => groups.get(family)!.size > maxStyles);
  return {
    families: selected.map(family => ({ family, styles: [...groups.get(family)!].sort(compare).slice(0, maxStyles) })),
    ...(missing.length ? { missing } : {}),
    ...(truncated ? { truncated: true } : {}),
  };
}
