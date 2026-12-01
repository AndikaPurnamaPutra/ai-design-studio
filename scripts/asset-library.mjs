// Local image asset library for real image fills.
// Usage:
//   node scripts/asset-library.mjs prepare [--dry-run]  safe names, ≤4 MB derivatives in prepared/, metadata drafts (originals untouched)
//   node scripts/asset-library.mjs index                 rebuild asset-library/index.json from inbox/ and metadata/ (incremental, no AI)
//   node scripts/asset-library.mjs pending               list indexed assets that still need subjects or a licence
//   node scripts/asset-library.mjs template <asset-id>   print a metadata template to fill in as metadata/<asset-id>.json
//   node scripts/asset-library.mjs search "<query>" [k]  same ranking as the search_assets MCP tool
//   node scripts/asset-library.mjs samples               write three original synthetic images and their metadata (for acceptance)
// Set ASSET_LIBRARY=<dir> to work on another library. Originals stay in inbox/ and are never uploaded or modified.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEFAULT_ASSETS, loadAssets, scanAssets, searchAssets } from '../mcp/assets.ts';
import { SAMPLES, encodePng, sampleLicense } from './synthetic-png.mjs';
import { prepareAssets } from './asset-prepare.mjs';
import { createHash } from 'node:crypto';

const root = process.env.ASSET_LIBRARY ? pathToFileURL(process.env.ASSET_LIBRARY.replace(/\/?$/, '/')) : DEFAULT_ASSETS;
const dir = (name) => fileURLToPath(new URL(name, root));
const [command = 'index', arg, extra] = process.argv.slice(2);

function hasFfmpeg() {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; }
}

if (command === 'prepare') {
  const { results, drafts, dryRun } = prepareAssets(fileURLToPath(root), { dryRun: arg === '--dry-run' });
  for (const r of results) console.log([r.action, r.source, r.output && `→ ${r.output}`, r.sourceBytes && `${r.sourceBytes} B`, r.bytes && (r.sourceBytes ? `→ ${r.bytes} B` : `${r.bytes} B`), r.method, r.reason].filter(Boolean).join('  '));
  console.log(`${dryRun ? 'would create' : 'created'} ${drafts.length} metadata draft(s)${drafts.length ? ': ' + drafts.join(', ') : ''}`);
  if (!dryRun) console.log('Next: review metadata drafts, then run the index command.');
} else if (command === 'index') {
  const index = scanAssets(root);
  // "folder" is written only for prepared derivatives, so inbox-only libraries stay readable by older servers.
  const stored = { ...index, assets: index.assets.map(({ folder, ...asset }) => folder === 'inbox' ? asset : { ...asset, folder }) };
  writeFileSync(dir('index.json'), JSON.stringify(stored, null, 1) + '\n');
  // Optional local previews (≤ 512 px JPEG) for get_asset_preview; skipped without ffmpeg.
  if (hasFfmpeg()) {
    mkdirSync(dir('previews'), { recursive: true });
    for (const asset of index.assets) {
      const out = dir(`previews/${asset.id}.jpg`);
      if (existsSync(out)) continue;
      execFileSync('ffmpeg', ['-v', 'error', '-i', dir(`${asset.folder}/${asset.file}`), '-vf', "scale='min(512,iw)':'min(512,ih)':force_original_aspect_ratio=decrease", '-frames:v', '1', '-q:v', '5', out]);
    }
  }
  console.log(JSON.stringify(index.totals));
  for (const r of index.rejected) console.error(`rejected ${r.file}: ${r.reason}`);
} else if (command === 'pending') {
  // Lists what a person still has to confirm; nothing here is inferred from file names or pixels.
  for (const a of loadAssets(root).index.assets.filter((a) => a.status !== 'ready')) {
    const m = a.metadata;
    const missing = !m ? ['metadata file'] : [
      ...(m.subjects.length ? [] : ['subjects']), ...(m.category ? [] : ['category']), ...(m.mood.length ? [] : ['mood']),
      ...(m.art.length ? [] : ['art']), ...(m.source.license ? [] : ['license']), ...(m.source.author ? [] : ['author']), ...(m.source.url ? [] : ['url']),
    ];
    console.log(a.id, a.status, `${a.folder}/${a.file}`, 'needs:', missing.join(', '));
  }
} else if (command === 'template') {
  if (!/^asset-[0-9a-f]{12}$/.test(arg ?? '')) throw new Error('Pass an asset ID.');
  console.log(JSON.stringify({
    id: arg, title: '', category: null, subjects: [], mood: [], art: [],
    color: { tone: null, temperature: null, dominant: [] },
    source: { url: null, author: null, license: null, attribution: null },
  }, null, 1));
} else if (command === 'search') {
  const json = JSON.stringify(searchAssets({ query: arg ?? '', ...(extra ? { k: Number(extra) } : {}) }, loadAssets(root)));
  console.log(json);
  console.error(`${Buffer.byteLength(json)} bytes (~${Math.round(Buffer.byteLength(json) / 4)} tokens)`);
} else if (command === 'samples') {
  mkdirSync(dir('inbox'), { recursive: true });
  mkdirSync(dir('metadata'), { recursive: true });
  for (const sample of SAMPLES) {
    const png = encodePng(sample.width, sample.height, sample.pixel);
    const id = `asset-${createHash('sha256').update(png).digest('hex').slice(0, 12)}`;
    writeFileSync(dir(`inbox/${sample.file}`), png);
    writeFileSync(dir(`metadata/${id}.json`), JSON.stringify({ id, ...sample.meta, source: sampleLicense }, null, 1) + '\n');
    console.log(id, sample.file);
  }
} else throw new Error(`Unknown command ${command}`);
