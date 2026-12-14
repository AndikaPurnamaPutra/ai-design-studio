// Local image asset library: indexing, deterministic search and safe byte resolution.
// Callers only ever name indexed asset IDs; file names come from the index, never from a tool caller.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from '../src/schema/validation.ts';
import {
  ASSET_ID, MAX_ASSET_BYTES, MAX_DESIGN_ASSETS, MAX_DESIGN_ASSET_BYTES, MAX_IMPORT_BYTES, inspectImage, type ImageInfo,
} from '../src/schema/image.ts';
import type { DesignDocument } from '../src/schema/design.ts';

export const DEFAULT_ASSETS = new URL('../asset-library/', import.meta.url);
export const DEFAULT_ASSET_K = 3;
export const MAX_ASSET_K = 6;
const FILE = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}\.(png|jpe?g|gif)$/i;
const EXTENSIONS: Record<string, ImageInfo['format']> = { png: 'png', jpg: 'jpeg', jpeg: 'jpeg', gif: 'gif' };

const tag = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
const tags = (max: number) => z.array(tag).max(max);
const short = (max: number) => z.string().trim().min(1).max(max);
const assetId = z.string().regex(ASSET_ID);

/** Descriptive metadata written by a person (or an agent that inspected the image), stored as metadata/<id>.json. */
export const assetMetadata = z.strictObject({
  id: assetId,
  title: short(80),
  category: tag.nullable(),
  subjects: tags(8),
  mood: tags(6),
  art: tags(8), // art direction: framing, light, negative space, crop notes
  color: z.strictObject({
    tone: z.enum(['light', 'mid', 'dark']).nullable(),
    temperature: z.enum(['warm', 'neutral', 'cool']).nullable(),
    dominant: z.array(z.string().regex(/^#[0-9A-F]{6}$/)).max(5),
  }),
  source: z.strictObject({
    url: z.string().url().max(300).nullable(),
    author: short(120).nullable(),
    license: short(120).nullable(), // null = rights unknown; the asset stays out of search
    attribution: short(200).nullable(), // text that must accompany use, when the licence requires it
  }),
});
export type AssetMetadata = z.output<typeof assetMetadata>;

const indexEntry = z.strictObject({
  id: assetId, file: z.string().regex(FILE), folder: z.enum(['inbox', 'prepared']).default('inbox'), sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().positive().max(MAX_ASSET_BYTES),
  format: z.enum(['png', 'jpeg', 'gif']), width: z.number().int().positive(), height: z.number().int().positive(),
  aspect: z.number().positive(), orientation: z.enum(['landscape', 'portrait', 'square']),
  duplicates: z.array(z.string()), status: z.enum(['ready', 'untagged', 'unlicensed']),
  metadata: assetMetadata.nullable(),
});
export const assetIndex = z.strictObject({
  schemaVersion: z.literal(1),
  assets: z.array(indexEntry),
  rejected: z.array(z.strictObject({ file: z.string().max(200), reason: z.string().max(200) })),
  totals: z.strictObject({ files: z.number(), unique: z.number(), ready: z.number(), rejected: z.number() }),
});
export type AssetIndex = z.output<typeof assetIndex>;
export type AssetEntry = AssetIndex['assets'][number];

const orientationOf = (w: number, h: number) => w / h > 1.1 ? 'landscape' : h / w > 1.1 ? 'portrait' : 'square';

/** Sources replaced by a prepared derivative: inbox file name → original SHA-256 (from prepared/manifest.json). */
export function preparedSources(root: URL): Map<string, string> {
  const url = new URL('prepared/manifest.json', root);
  if (!existsSync(url)) return new Map();
  const manifest = z.object({ version: z.literal(1), entries: z.array(z.object({ source: z.string(), sourceSha256: z.string(), output: z.string() })) })
    .parse(JSON.parse(readFileSync(url, 'utf8')));
  return new Map(manifest.entries.map((e) => [e.source, e.sourceSha256]));
}

/**
 * Builds an index from prepared/ (derivatives made by the prepare command), inbox/ and metadata/.
 * Inbox originals with an up-to-date derivative are skipped. Reads only regular files with safe names; never follows links.
 */
export function scanAssets(root: URL = DEFAULT_ASSETS): AssetIndex {
  const list = (folder: 'prepared' | 'inbox') => {
    const dir = new URL(`${folder}/`, root);
    return existsSync(dir) ? readdirSync(dir).filter((f) => !f.startsWith('.') && f !== 'manifest.json').sort().map((file) => ({ folder, file })) : [];
  };
  const replaced = preparedSources(root);
  const files = [...list('prepared'), ...list('inbox')];
  const byHash = new Map<string, AssetEntry>();
  const rejected: AssetIndex['rejected'] = [];
  let superseded = 0;
  for (const { folder, file } of files) {
    const reject = (reason: string) => rejected.push({ file: (folder === 'prepared' ? 'prepared/' : '') + file.slice(0, 180), reason });
    const url = new URL(`${folder}/${encodeURIComponent(file)}`, root);
    if (folder === 'inbox' && replaced.has(file) && lstatSync(url).isFile()
      && createHash('sha256').update(readFileSync(url)).digest('hex') === replaced.get(file)) { superseded++; continue; }
    if (!FILE.test(file)) { reject('Unsupported file name or extension; run the prepare command.'); continue; }
    const stat = lstatSync(url);
    if (!stat.isFile()) { reject('Not a regular file (links and folders are ignored).'); continue; }
    if (stat.size > MAX_ASSET_BYTES) { reject(`Larger than ${MAX_ASSET_BYTES} bytes; run the prepare command.`); continue; }
    const bytes = readFileSync(url);
    let info: ImageInfo;
    try { info = inspectImage(bytes); } catch (error) { reject((error as Error).message); continue; }
    if (EXTENSIONS[file.split('.').pop()!.toLowerCase()] !== info.format) { reject(`Extension does not match ${info.format} content.`); continue; }
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const existing = byHash.get(sha256);
    if (existing) { existing.duplicates.push(file); continue; }
    const id = `asset-${sha256.slice(0, 12)}`;
    const metaUrl = new URL(`metadata/${id}.json`, root);
    let metadata: AssetMetadata | null = null;
    if (existsSync(metaUrl)) {
      const parsed = assetMetadata.safeParse(JSON.parse(readFileSync(metaUrl, 'utf8')));
      if (!parsed.success || parsed.data.id !== id) { reject(`metadata/${id}.json is invalid: ${parsed.success ? 'id mismatch' : parsed.error.issues[0].message}`); continue; }
      metadata = parsed.data;
    }
    const status = !metadata || !metadata.subjects.length ? 'untagged' : !metadata.source.license ? 'unlicensed' : 'ready';
    byHash.set(sha256, {
      id, file, folder, sha256, bytes: bytes.length, format: info.format, width: info.width, height: info.height,
      aspect: Math.round((info.width / info.height) * 1000) / 1000, orientation: orientationOf(info.width, info.height),
      duplicates: [], status, metadata,
    });
  }
  const assets = [...byHash.values()];
  return assetIndex.parse({
    schemaVersion: 1, assets, rejected,
    totals: { files: files.length - superseded, unique: assets.length, ready: assets.filter((a) => a.status === 'ready').length, rejected: rejected.length },
  });
}

export type AssetLibrary = { root: URL; index: AssetIndex; synonyms: Record<string, string[]> };
const cache = new Map<string, { mtimeMs: number; library: AssetLibrary }>();
const synonymsFile = z.strictObject({ version: z.literal(1), synonyms: z.record(tag, z.array(tag).max(8)) });

/** Loads index.json (written by `node scripts/asset-library.mjs index`). Reloads when the index changes. */
export function loadAssets(root: URL = DEFAULT_ASSETS): AssetLibrary {
  const indexUrl = new URL('index.json', root);
  if (!existsSync(indexUrl)) return { root, index: assetIndex.parse({ schemaVersion: 1, assets: [], rejected: [], totals: { files: 0, unique: 0, ready: 0, rejected: 0 } }), synonyms: {} };
  const mtimeMs = statSync(indexUrl).mtimeMs;
  const cached = cache.get(root.href);
  if (cached && cached.mtimeMs === mtimeMs) return cached.library;
  const index = assetIndex.parse(JSON.parse(readFileSync(indexUrl, 'utf8')));
  const vocabUrl = new URL('vocabulary.json', root);
  const synonyms = existsSync(vocabUrl) ? synonymsFile.parse(JSON.parse(readFileSync(vocabUrl, 'utf8'))).synonyms : {};
  const library = { root, index, synonyms };
  cache.set(root.href, { mtimeMs, library });
  return library;
}

export const assetQuery = z.strictObject({
  query: z.string().trim().min(3).max(300),
  orientation: z.enum(['landscape', 'portrait', 'square']).optional(),
  aspect: z.number().min(0.2).max(5).optional(), // target width ÷ height of the image frame
  tone: z.enum(['light', 'mid', 'dark']).optional(),
  temperature: z.enum(['warm', 'neutral', 'cool']).optional(),
  k: z.number().int().min(1).max(MAX_ASSET_K).optional(),
});

const stem = (word: string) => word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word;

/** Deterministic ranking over ready assets. Returns compact metadata only: no paths, hashes or bytes. */
export function searchAssets(input: unknown, library: AssetLibrary = loadAssets()) {
  const q = assetQuery.parse(input);
  const words = q.query.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9-]+/).filter((w) => w.length > 1);
  const wanted = new Set<string>();
  // Adjacent words also match hyphenated tags ("window light" → window-light).
  const terms = [...words, ...words.slice(1).map((w, i) => `${words[i]}-${w}`)];
  for (const word of terms) for (const w of [word, stem(word)]) { wanted.add(w); for (const s of library.synonyms[w] ?? []) wanted.add(s); }
  const ready = library.index.assets.filter((a) => a.status === 'ready');
  const scored = ready.map((a) => {
    const m = a.metadata!;
    const hits = (list: string[]) => list.filter((t) => wanted.has(t) || wanted.has(stem(t)));
    const subject = hits(m.subjects), mood = hits(m.mood), art = hits(m.art);
    const category = m.category && wanted.has(m.category) ? 1 : 0;
    const colorWords = [m.color.tone, m.color.temperature].filter((t) => t !== null && wanted.has(t)).length;
    const textScore = subject.length * 5 + category * 4 + mood.length * 2 + art.length * 2 + colorWords;
    let score = textScore;
    if (q.orientation) score += a.orientation === q.orientation ? 3 : -3;
    if (q.aspect) score += Math.round(2 * Math.max(0, 1 - Math.abs(Math.log(a.aspect / q.aspect)) / Math.LN2) * 10) / 10;
    if (q.tone && m.color.tone) score += m.color.tone === q.tone ? 1 : -1;
    if (q.temperature && m.color.temperature) score += m.color.temperature === q.temperature ? 1 : -1;
    return { a, m, score: Math.round(score * 10) / 10, textScore, matched: subject.length + category + mood.length + art.length };
  }).filter((r) => r.textScore > 0 && r.score > 0)
    .sort((x, y) => y.score - x.score || y.matched - x.matched || x.a.id.localeCompare(y.a.id));
  const k = q.k ?? DEFAULT_ASSET_K;
  return {
    assets: scored.slice(0, k).map(({ a, m, score }) => ({
      id: a.id, title: m.title, size: `${a.width}x${a.height}`, orientation: a.orientation,
      subjects: m.subjects.slice(0, 4), mood: m.mood.slice(0, 3), art: m.art.slice(0, 3),
      color: { tone: m.color.tone, temperature: m.color.temperature },
      license: m.source.license, ...(m.source.attribution ? { attribution: m.source.attribution } : {}), score,
    })),
    total: ready.length,
    ...(scored.length ? {} : { note: ready.length ? 'No matching asset; use the placeholder and say why.' : 'The asset library is empty; use the placeholder.' }),
  };
}

/** Reads one indexed asset and proves it is unchanged since indexing. */
export function readAsset(id: string, library: AssetLibrary = loadAssets()) {
  if (!ASSET_ID.test(id)) throw new Error(`"${String(id).slice(0, 40)}" is not an asset ID.`);
  const entry = library.index.assets.find((a) => a.id === id);
  if (!entry) throw new Error(`Unknown asset "${id}". Use search_assets to find indexed assets.`);
  if (entry.status !== 'ready') throw new Error(`Asset "${id}" is ${entry.status}; add subjects and a licence in its metadata, then re-index.`);
  if (!FILE.test(entry.file)) throw new Error(`Asset "${id}" has an invalid file name.`);
  const url = new URL(`${entry.folder}/${encodeURIComponent(entry.file)}`, library.root);
  let stat;
  try { stat = lstatSync(url); } catch { throw new Error(`Asset "${id}" is missing from ${entry.folder}/; re-index the library.`); }
  if (!stat.isFile() || stat.size > MAX_ASSET_BYTES) throw new Error(`Asset "${id}" is not a regular file within the size limit.`);
  const bytes = readFileSync(url);
  if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) throw new Error(`Asset "${id}" changed since indexing; re-index the library.`);
  const info = inspectImage(bytes);
  if (info.format !== entry.format || info.width !== entry.width || info.height !== entry.height) throw new Error(`Asset "${id}" does not match its index entry.`);
  return { entry, bytes };
}

/**
 * Replaces generic asset records with library provenance and attaches base64 bytes for the bridge.
 * The bytes travel MCP server → bridge → plugin and never appear in AI-facing tool results.
 */
export function resolveDesignAssets(design: DesignDocument, library: () => AssetLibrary) {
  const ids = design.assets.map((a) => a.id).filter((id) => id !== 'placeholder');
  if (!ids.length) return { design, images: undefined };
  if (ids.length > MAX_DESIGN_ASSETS) throw new Error(`A design may use at most ${MAX_DESIGN_ASSETS} library images.`);
  const lib = library();
  const images: Record<string, string> = {};
  let total = 0;
  const assets = design.assets.map((record) => {
    if (record.id === 'placeholder') return record;
    const { entry, bytes } = readAsset(record.id, lib);
    total += bytes.length;
    if (total > MAX_DESIGN_ASSET_BYTES) throw new Error(`Library images exceed ${MAX_DESIGN_ASSET_BYTES} bytes for one design.`);
    images[record.id] = bytes.toString('base64');
    const source = entry.metadata!.source;
    return {
      id: record.id,
      source: (source.author ? `${source.author}` : entry.metadata!.title).slice(0, 100),
      license: source.license!.slice(0, 100),
    };
  });
  return { design: { ...design, assets }, images };
}

/** Pre-built preview (previews/<id>.jpg) or, for small files, the original. Never other paths. */
export function assetPreview(id: string, library: AssetLibrary = loadAssets(), maxBytes = 1_000_000) {
  const { entry, bytes } = readAsset(id, library);
  const preview = new URL(`previews/${entry.id}.jpg`, library.root);
  if (existsSync(preview)) {
    const stat = lstatSync(preview);
    if (stat.isFile() && stat.size <= maxBytes) {
      const data = readFileSync(preview);
      inspectImage(data);
      return { mimeType: 'image/jpeg', data: data.toString('base64'), entry };
    }
  }
  if (bytes.length > maxBytes) throw new Error(`No preview for "${id}"; run the index command with ffmpeg installed to create one.`);
  return { mimeType: `image/${entry.format}`, data: bytes.toString('base64'), entry };
}

/** Metadata the agent supplies when importing an image the user placed on the canvas. */
export const importMetadata = z.strictObject({
  title: short(80),
  source: short(80), // where the user got it, for example "Lummi (Figma plugin)"
  license: short(120),
  url: z.string().url().max(300).optional(),
  author: short(120).optional(),
  attribution: short(200).optional(),
  category: tag.optional(),
  subjects: tags(8).min(1),
  mood: tags(6).optional(),
  art: tags(8).optional(),
});
export type ImportMetadata = z.output<typeof importMetadata>;

const PREPARE_SCRIPT = new URL('../scripts/asset-library.mjs', import.meta.url);
const runLibrary = (root: URL, command: 'prepare' | 'index') =>
  execFileSync(process.execPath, [fileURLToPath(PREPARE_SCRIPT), command], {
    env: { ...process.env, ASSET_LIBRARY: fileURLToPath(root) }, stdio: 'pipe', timeout: 120_000,
  });

/**
 * Stores bytes the plugin read from the user's selected image layer: validates the signature, writes a
 * server-named file to inbox/, runs the same prepare and index steps as the CLI, then writes metadata.
 * Never takes a path from the caller.
 */
export function importImage(root: URL, bytes: Buffer, input: unknown) {
  const meta = importMetadata.parse(input);
  if (bytes.length > MAX_IMPORT_BYTES) throw new Error(`Image exceeds ${MAX_IMPORT_BYTES} bytes.`);
  const info = inspectImage(bytes, false);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const stem = meta.title.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'image';
  const ext = info.format === 'jpeg' ? 'jpg' : info.format;
  const inbox = new URL('inbox/', root);
  mkdirSync(inbox, { recursive: true });
  // Re-importing the same image (for example, to correct its metadata) reuses the stored file instead of copying it.
  const existing = readdirSync(inbox).find((f) => f.endsWith(`-${sha256.slice(0, 8)}.${ext}`)
    && createHash('sha256').update(readFileSync(new URL(encodeURIComponent(f), inbox))).digest('hex') === sha256);
  const file = existing ?? `${stem}-${sha256.slice(0, 8)}.${ext}`;
  const target = new URL(encodeURIComponent(file), inbox);
  if (!existsSync(target)) {
    const tmp = new URL(`.${encodeURIComponent(file)}.tmp`, inbox);
    writeFileSync(tmp, bytes);
    renameSync(tmp, target);
  }
  runLibrary(root, 'prepare');
  // The index ID comes from the file actually served: the prepared derivative when one was needed.
  const derived = existsSync(new URL('prepared/manifest.json', root))
    ? z.object({ entries: z.array(z.object({ source: z.string(), outputSha256: z.string() })) })
      .parse(JSON.parse(readFileSync(new URL('prepared/manifest.json', root), 'utf8'))).entries.find((e) => e.source === file)
    : undefined;
  const id = `asset-${(derived?.outputSha256 ?? sha256).slice(0, 12)}`;
  const metaUrl = new URL(`metadata/${id}.json`, root);
  const draft = existsSync(metaUrl) ? assetMetadata.safeParse(JSON.parse(readFileSync(metaUrl, 'utf8'))) : undefined;
  const color = draft?.success ? draft.data.color : { tone: null, temperature: null, dominant: [] };
  const metadata = assetMetadata.parse({
    id, title: meta.title, category: meta.category ?? null, subjects: meta.subjects, mood: meta.mood ?? [], art: meta.art ?? [], color,
    source: { url: meta.url ?? null, author: meta.author ?? null, license: meta.license, attribution: meta.attribution ?? `${meta.source}${meta.author ? `, ${meta.author}` : ''}`.slice(0, 200) },
  });
  mkdirSync(new URL('metadata/', root), { recursive: true });
  writeFileSync(metaUrl, JSON.stringify(metadata, null, 1) + '\n');
  runLibrary(root, 'index');
  const entry = loadAssets(root).index.assets.find((a) => a.id === id);
  if (!entry) throw new Error('The image was saved but could not be indexed; run the index command to see why.');
  return { id, file, status: entry.status, size: `${entry.width}x${entry.height}`, original: `${info.width}x${info.height}`, prepared: entry.folder === 'prepared' };
}
