// Deterministic visual-reference retrieval shared by the MCP tool and scripts/design-library.mjs.
// Reads only fixed files under design-library/ (vocabulary, analysis/ref-*.json, taste profile); never images.
import { readdirSync, readFileSync } from 'node:fs';
import { z } from '../src/schema/validation.ts';

export const DEFAULT_LIBRARY = new URL('../design-library/', import.meta.url);
export const DEFAULT_K = 3;
export const MAX_K = 5;
export const FACETS = ['style', 'personality', 'typography', 'composition', 'color'] as const;
type Facet = typeof FACETS[number];

const tag = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
const tags = z.array(tag).max(12);
const text = (max: number) => z.string().max(max);
const observed = z.strictObject({ observed: z.array(text(240)).max(8), interpreted: z.array(text(240)).max(6) });
const refId = z.string().regex(/^ref-[0-9a-f]{12}$/);
export const normalizedTags = z.strictObject({
  vocabulary: z.number().int(), category: tag, style: tags, personality: tags, typography: tags,
  composition: tags, color: tags, density: z.enum(['airy', 'balanced', 'dense']),
});

export const analysisFile = z.strictObject({
  schemaVersion: z.literal(1), id: refId, sha256: z.string().regex(/^[0-9a-f]{64}$/),
  analyzedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), method: text(200), inspected: z.array(text(80)).min(1),
  category: tag, styles: tags, personality: tags, summary: text(400), direction: text(300),
  typography: observed, hierarchy: observed, composition: observed, grid: observed,
  color: z.strictObject({ observed: z.array(text(240)).max(8), interpreted: z.array(text(240)).max(6), approxHex: z.array(z.string().regex(/^#[0-9A-F]{6}$/)).max(8) }),
  whitespace: observed, imagery: observed, layering: observed, components: observed,
  techniques: z.array(text(200)).max(8), principles: z.array(text(200)).max(8), weaknesses: z.array(text(200)).max(6),
  blueprint: z.strictObject({ feasible: z.array(text(160)).max(8), gaps: z.array(text(160)).max(8) }),
  retrieval: z.strictObject({ typography: tags, composition: tags, color: tags, density: z.enum(['airy', 'balanced', 'dense']) }),
  uncertain: z.array(text(200)).max(6),
  tags: normalizedTags.optional(), // controlled-vocabulary tags derived from the original fields above
});
export type Analysis = z.output<typeof analysisFile>;

const vocabularyFile = z.strictObject({
  version: z.number().int(),
  facets: z.strictObject({
    category: z.record(tag, z.array(tag)), style: z.record(tag, z.array(tag)), personality: z.record(tag, z.array(tag)),
    typography: z.record(tag, z.array(tag)), composition: z.record(tag, z.array(tag)), color: z.record(tag, z.array(tag)),
  }),
  domains: z.record(tag, z.array(tag)),
  brief: z.record(tag, z.array(z.string().regex(/^(category|domain|style|personality|typography|composition|color):[a-z0-9-]+$/))),
  uncovered: z.array(tag),
});
type Vocabulary = z.output<typeof vocabularyFile>;

const profileFile = z.object({
  modes: z.array(z.object({ mode: z.string(), traits: z.string(), refIds: z.array(refId) })),
});

function canonical(vocab: Vocabulary, facet: keyof Vocabulary['facets'], value: string, where: string): string[] {
  const map = vocab.facets[facet];
  const hits = Object.entries(map).filter(([name, aliases]) => name === value || aliases.includes(value)).map(([name]) => name);
  if (!hits.length) throw new Error(`${where}: tag "${value}" is not in the ${facet} vocabulary.`);
  return hits;
}

/** Maps an analysis's original free tags to canonical vocabulary tags. Throws on unmapped tags. */
export function normalize(vocab: Vocabulary, a: Analysis) {
  const many = (facet: Facet, values: string[]) => [...new Set(values.flatMap((v) => canonical(vocab, facet, v, a.id)))].sort();
  const [category] = canonical(vocab, 'category', a.category, a.id);
  return normalizedTags.parse({
    vocabulary: vocab.version, category,
    style: many('style', a.styles), personality: many('personality', a.personality),
    typography: many('typography', a.retrieval.typography), composition: many('composition', a.retrieval.composition),
    color: many('color', a.retrieval.color), density: a.retrieval.density,
  });
}

export interface Library { vocab: Vocabulary; analyses: (Analysis & { tags: z.output<typeof normalizedTags> })[]; modes: z.output<typeof profileFile>['modes'] }

const cache = new Map<string, Library>();
/** Loads the fixed library files. The root is set by the server, never by a tool caller. */
export function loadLibrary(root: URL = DEFAULT_LIBRARY): Library {
  const cached = cache.get(root.href);
  if (cached) return cached;
  const read = (path: string) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
  const vocab = vocabularyFile.parse(read('vocabulary.json'));
  const analyses = readdirSync(new URL('analysis/', root)).filter((f) => /^ref-[0-9a-f]{12}\.json$/.test(f)).sort().map((f) => {
    const a = analysisFile.parse(read(`analysis/${f}`));
    const tags = normalize(vocab, a);
    if (a.tags && JSON.stringify(a.tags) !== JSON.stringify(tags)) throw new Error(`${a.id}: stored tags are stale; run the normalize command.`);
    return { ...a, tags };
  });
  let modes: Library['modes'] = [];
  try { modes = profileFile.parse(read('profiles/taste-profile.json')).modes; } catch { /* the profile is optional */ }
  const library = { vocab, analyses, modes };
  cache.set(root.href, library);
  return library;
}

export const referenceQuery = z.strictObject({
  brief: z.string().trim().min(3).max(600),
  k: z.number().int().min(1).max(MAX_K).optional(),
});

const WEIGHT = { category: 10, domain: 4, style: 3, personality: 2, typography: 1, composition: 1, color: 1 } as const;

function parseBrief(vocab: Vocabulary, brief: string) {
  const words = brief.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const wanted = new Set<string>();
  const uncovered = new Set<string>();
  for (const word of words) {
    for (const term of vocab.brief[word] ?? []) wanted.add(term);
    if (vocab.uncovered.includes(word)) uncovered.add(word);
  }
  const domains = new Set([...wanted].filter((t) => t.startsWith('domain:')).map((t) => t.slice(7)));
  for (const t of wanted) {
    if (!t.startsWith('category:')) continue;
    const domain = Object.entries(vocab.domains).find(([, cats]) => cats.includes(t.slice(9)))?.[0];
    if (domain) domains.add(domain);
  }
  return { wanted, domains, uncovered: [...uncovered] };
}

const allTags = (a: Library['analyses'][number]) => new Set(FACETS.flatMap((f) => a.tags[f].map((t) => `${f}:${t}`)));
function jaccard(a: Set<string>, b: Set<string>) {
  let shared = 0;
  for (const x of a) if (b.has(x)) shared++;
  return shared / (a.size + b.size - shared || 1);
}
export const NEAR_DUPLICATE = 0.4;

export function getDesignReferences(input: unknown, library: Library = loadLibrary()) {
  const { brief, k = DEFAULT_K } = referenceQuery.parse(input);
  const { vocab, analyses, modes } = library;
  const query = parseBrief(vocab, brief);
  const scored = analyses.map((a) => {
    const categoryHit = query.wanted.has(`category:${a.tags.category}`);
    const domain = Object.entries(vocab.domains).find(([, cats]) => cats.includes(a.tags.category))?.[0];
    const domainHit = !categoryHit && !!domain && query.domains.has(domain);
    const matched = FACETS.flatMap((f) => a.tags[f].filter((t) => query.wanted.has(`${f}:${t}`)).map((t) => [f, t] as const));
    const score = (categoryHit ? WEIGHT.category : 0) + (domainHit ? WEIGHT.domain : 0) + matched.reduce((s, [f]) => s + WEIGHT[f], 0);
    const feasibility = a.blueprint.feasible.length - a.blueprint.gaps.length;
    const confidence = categoryHit && score >= 12 ? 'high' : categoryHit || domainHit || score >= 6 ? 'medium' : 'low';
    return { a, score, categoryHit, domainHit, matched: matched.length, feasibility, confidence, tagSet: allTags(a) };
  }).filter((r) => r.score >= 3);

  // Tie-breaks by relevance first: category, then domain, tag matches, Blueprint feasibility; ID only last.
  const order = (x: typeof scored[number], y: typeof scored[number], sx = x.score, sy = y.score) =>
    sy - sx || +y.categoryHit - +x.categoryHit || +y.domainHit - +x.domainHit || y.matched - x.matched
    || y.feasibility - x.feasibility || x.a.id.localeCompare(y.a.id);
  // Greedy diverse selection: a near-duplicate of an already chosen reference competes at half score.
  const chosen: typeof scored = [];
  const pool = [...scored];
  while (chosen.length < k && pool.length) {
    const adjusted = (r: typeof scored[number]) => chosen.some((c) => jaccard(c.tagSet, r.tagSet) >= NEAR_DUPLICATE) ? r.score / 2 : r.score;
    pool.sort((x, y) => order(x, y, adjusted(x), adjusted(y)));
    chosen.push(pool.shift()!);
  }

  const strong = chosen.filter((r) => r.confidence !== 'low');
  const votes = modes.map((m) => ({ m, weight: strong.filter((r) => m.refIds.includes(r.a.id)).reduce((s, r) => s + r.score, 0) }))
    .sort((x, y) => y.weight - x.weight);
  const total = strong.reduce((s, r) => s + r.score, 0);
  const unrelated = query.uncovered.length > 0 && !chosen.some((r) => r.categoryHit);
  const mode = !unrelated && votes[0] && total && votes[0].weight / total >= 0.5 ? { name: votes[0].m.mode, traits: votes[0].m.traits } : null;

  const level = chosen.some((r) => r.confidence === 'high') ? 'strong' : strong.length ? 'partial' : 'weak';
  const notes = [];
  if (query.uncovered.length) notes.push(`Library has no ${query.uncovered.join('/')} references; treat results as borrowed principles only.`);
  if (level === 'weak') notes.push('No relevant reference; design from the brief and knowledge modules.');
  return {
    references: chosen.map((r) => ({
      id: r.a.id, category: r.a.tags.category, score: r.score, confidence: r.confidence, principles: r.a.principles.slice(0, 3),
    })),
    mode,
    coverage: { level, ...(notes.length ? { note: notes.join(' ') } : {}) },
  };
}
