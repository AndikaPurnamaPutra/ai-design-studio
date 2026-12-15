// Local visual reference library: inventory, validation and deterministic retrieval.
// Usage:
//   node scripts/design-library.mjs index            rebuild design-library/index.json (incremental, no image analysis)
//   node scripts/design-library.mjs validate         validate index and every analysis file against the schema
//   node scripts/design-library.mjs pending [n]      list the next n references that still need analysis (default 5)
//   node scripts/design-library.mjs search "<brief>" [k]   rank analysed references for a brief (default k = 3)
// Originals in inbox/ are never modified, moved or uploaded.
import { createHash } from 'node:crypto';
import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { analysisFile, getDesignReferences, loadLibrary, normalize } from '../mcp/references.ts';

// DESIGN_LIBRARY=<dir> works on another library (used by tests and the import tool).
const ROOT = process.env.DESIGN_LIBRARY ?? new URL('../design-library/', import.meta.url).pathname;
const SCHEMA_VERSION = 1;
const IMAGE = /\.(png|jpe?g|webp|gif)$/i;

const tag = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
export const indexEntry = z.object({
  id: z.string().regex(/^ref-[0-9a-f]{12}$/),
  file: z.string(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().positive(),
  format: z.enum(['png', 'jpeg', 'webp', 'gif']),
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  title: z.string(), // derived from the filename only; not verified
  source: z.object({ url: z.string().nullable(), author: z.string().nullable(), license: z.string().nullable() }).strict(),
  duplicates: z.array(z.string()),
  status: z.enum(['pending', 'analyzed', 'stale']),
  analysis: z.string().nullable(),
}).strict();

export const indexFile = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  references: z.array(indexEntry),
  totals: z.object({ files: z.number(), unique: z.number(), analyzed: z.number(), pending: z.number() }).strict(),
}).strict();

function dimensions(buffer, format) {
  if (format === 'png' && buffer.toString('ascii', 12, 16) === 'IHDR') return [buffer.readUInt32BE(16), buffer.readUInt32BE(20)];
  if (format === 'gif') return [buffer.readUInt16LE(6), buffer.readUInt16LE(8)];
  if (format === 'jpeg') {
    for (let i = 2; i < buffer.length - 9;) {
      if (buffer[i] !== 0xff) break;
      const marker = buffer[i + 1];
      if (marker >= 0xc0 && marker <= 0xc3) return [buffer.readUInt16BE(i + 7), buffer.readUInt16BE(i + 5)];
      i += 2 + buffer.readUInt16BE(i + 2);
    }
  }
  return [null, null]; // unknown rather than guessed
}

async function readJson(path) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
}

async function buildIndex() {
  const files = (await readdir(join(ROOT, 'inbox')).catch(() => [])).filter((name) => IMAGE.test(name)).sort();
  const byHash = new Map();
  for (const file of files) {
    const buffer = await readFile(join(ROOT, 'inbox', file));
    const sha256 = createHash('sha256').update(buffer).digest('hex');
    if (byHash.has(sha256)) { byHash.get(sha256).duplicates.push(file); continue; }
    const ext = file.split('.').pop().toLowerCase();
    const format = ext === 'jpg' ? 'jpeg' : ext;
    const [width, height] = dimensions(buffer, format);
    const id = `ref-${sha256.slice(0, 12)}`;
    const analysisPath = `analysis/${id}.json`;
    const analysis = await readJson(join(ROOT, analysisPath));
    const status = !analysis ? 'pending' : analysis.sha256 === sha256 ? 'analyzed' : 'stale';
    byHash.set(sha256, {
      id, file, sha256, bytes: (await stat(join(ROOT, 'inbox', file))).size, format, width, height,
      title: file.replace(IMAGE, ''), source: { url: null, author: null, license: null },
      duplicates: [], status, analysis: analysis ? analysisPath : null,
    });
  }
  const references = [...byHash.values()].sort((a, b) => a.file.localeCompare(b.file));
  const count = (status) => references.filter((ref) => ref.status === status).length;
  return indexFile.parse({ schemaVersion: SCHEMA_VERSION, references,
    totals: { files: files.length, unique: references.length, analyzed: count('analyzed'), pending: count('pending') + count('stale') } });
}

async function loadAnalyses(index) {
  const out = [];
  for (const ref of index.references.filter((r) => r.status === 'analyzed')) {
    out.push(analysisFile.parse(await readJson(join(ROOT, ref.analysis))));
  }
  return out;
}

const [command = 'index', arg, extra] = process.argv.slice(2);
const index = await buildIndex();
if (command === 'index') {
  await writeFile(join(ROOT, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  console.log(JSON.stringify(index.totals));
} else if (command === 'validate') {
  const analyses = await loadAnalyses(index);
  for (const a of analyses) if (!index.references.some((r) => r.id === a.id && r.sha256 === a.sha256)) throw new Error(`${a.id}: hash mismatch`);
  console.log(`valid: ${index.references.length} references, ${analyses.length} analyses`);
} else if (command === 'pending') {
  for (const ref of index.references.filter((r) => r.status !== 'analyzed').slice(0, Number(arg ?? 5))) console.log(ref.id, ref.width + 'x' + ref.height, ref.file);
} else if (command === 'normalize') {
  // Writes controlled-vocabulary tags into each analysis; observations and uncertainty stay untouched.
  const { vocab } = loadLibrary(new URL('../design-library/', import.meta.url));
  for (const ref of index.references.filter((r) => r.analysis)) {
    const path = join(ROOT, ref.analysis);
    const analysis = analysisFile.parse(await readJson(path));
    analysis.tags = normalize(vocab, analysis);
    await writeFile(path, JSON.stringify(analysis, null, 1) + '\n');
  }
  console.log('normalized', index.totals.analyzed);
} else if (command === 'search') {
  // Same implementation as the get_design_references MCP tool.
  const json = JSON.stringify(getDesignReferences({ brief: arg ?? '', ...(extra ? { k: Number(extra) } : {}) }));
  console.log(json);
  console.error(`${Buffer.byteLength(json)} bytes (~${Math.round(Buffer.byteLength(json) / 4)} tokens)`);
} else throw new Error(`Unknown command ${command}`);
