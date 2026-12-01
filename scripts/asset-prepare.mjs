// Asset preparation: safe names, size-limited derivatives and metadata drafts. Originals in inbox/ are only read.
// Derivatives go to prepared/ with a manifest; the indexer then skips superseded originals.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MAX_ASSET_BYTES, MAX_ASSET_EDGE, MAX_ASSET_PIXELS, inspectImage } from '../src/schema/image.ts';

const FILE = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,119}\.(png|jpe?g|gif)$/i;
const INPUT = /\.(png|jpe?g|gif|webp)$/i;
const EXT = { png: 'png', jpeg: 'jpg', gif: 'gif' };
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Trims, strips accents and unsafe characters, collapses spaces; never empty. */
export function normalizeStem(name) {
  const stem = name.replace(/\.[^.]*$/, '').normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9._ -]+/g, '-').replace(/\s+/g, ' ').trim()
    .replace(/^[^A-Za-z0-9]+/, '').replace(/[ .-]+$/, '').slice(0, 100);
  return stem || 'image';
}

/** Samples pixels via ffmpeg (128 px, RGBA) for transparency and deterministic colour statistics. */
export function analyzePixels(file, ffmpeg = 'ffmpeg') {
  const raw = execFileSync(ffmpeg, ['-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=128:128:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 20 });
  const buckets = new Map();
  let transparent = false, n = 0, lum = 0, warmth = 0;
  for (let i = 0; i + 3 < raw.length; i += 4) {
    const [r, g, b, a] = [raw[i], raw[i + 1], raw[i + 2], raw[i + 3]];
    if (a < 250) transparent = true;
    if (a < 128) continue;
    n++;
    lum += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    warmth += (r - b) / 255;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bucket.count++; bucket.r += r; bucket.g += g; bucket.b += b;
    buckets.set(key, bucket);
  }
  const hex = (v) => Math.round(v).toString(16).padStart(2, '0').toUpperCase();
  const dominant = [...buckets.entries()].sort((x, y) => y[1].count - x[1].count || x[0] - y[0])
    .filter(([, b]) => n && b.count / n >= 0.08).slice(0, 3)
    .map(([, b]) => `#${hex(b.r / b.count)}${hex(b.g / b.count)}${hex(b.b / b.count)}`);
  const meanLum = n ? lum / n : 0, meanWarmth = n ? warmth / n : 0;
  return {
    transparent, dominant,
    tone: meanLum < 0.35 ? 'dark' : meanLum > 0.65 ? 'light' : 'mid',
    temperature: meanWarmth > 0.06 ? 'warm' : meanWarmth < -0.06 ? 'cool' : 'neutral',
  };
}

/** Real dimensions for formats the header reader does not cover (WebP), via ffprobe beside ffmpeg. */
function probeSize(file, ffmpeg) {
  const ffprobe = ffmpeg.replace(/ffmpeg$/, 'ffprobe');
  const [width, height] = execFileSync(ffprobe, ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' }).trim().split(',').map(Number);
  if (!width || !height) throw new Error('Could not read image dimensions.');
  return { format: 'webp', width, height };
}

function fitWithinLimits(width, height, scale = 1) {
  const s = Math.min(scale, MAX_ASSET_EDGE / width, MAX_ASSET_EDGE / height, Math.sqrt(MAX_ASSET_PIXELS / (width * height)));
  return [Math.max(1, Math.floor(width * s)), Math.max(1, Math.floor(height * s))];
}

/** Re-encodes until the file fits the asset limits: JPEG quality first, then gentle downscaling. Aspect ratio is kept. */
function encode(source, info, png, ffmpeg) {
  const tmp = join(source.dir, `.prepare-${process.pid}.${png ? 'png' : 'jpg'}`);
  try {
    for (const scale of [1, 0.85, 0.72, 0.6, 0.5]) {
      const [w, h] = fitWithinLimits(info.width, info.height, scale);
      for (const q of png ? [null] : [2, 3, 4]) {
        const args = ['-v', 'error', '-y', '-i', source.path, '-frames:v', '1', '-vf', `scale=${w}:${h}:flags=lanczos`];
        args.push(...(png ? ['-pix_fmt', 'rgba', '-compression_level', '9'] : ['-pix_fmt', 'yuvj444p', '-q:v', String(q)]), tmp);
        execFileSync(ffmpeg, args, { stdio: 'ignore' });
        const bytes = readFileSync(tmp);
        if (bytes.length <= MAX_ASSET_BYTES) return { bytes, method: `${png ? 'png' : `jpeg q${q}`} ${w}x${h}${scale < 1 || w !== info.width ? ' (downscaled)' : ''}` };
      }
    }
    throw new Error('Could not fit the asset limits.');
  } finally { rmSync(tmp, { force: true }); }
}

/**
 * Prepares every inbox image. Idempotent: unchanged sources with an existing derivative are skipped,
 * metadata drafts are created only when missing, and nothing in inbox/ is written.
 */
export function prepareAssets(root, { dryRun = false, ffmpeg = 'ffmpeg' } = {}) {
  const inbox = join(root, 'inbox'), prepared = join(root, 'prepared'), metaDir = join(root, 'metadata');
  const manifestPath = join(prepared, 'manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { version: 1, entries: [] };
  const results = [];
  const targets = [];
  const files = existsSync(inbox) ? readdirSync(inbox).filter((f) => !f.startsWith('.')).sort() : [];
  for (const file of files) {
    const path = join(inbox, file);
    if (!lstatSync(path).isFile() || !INPUT.test(file)) { results.push({ source: file, action: 'skipped', reason: 'not a regular PNG, JPEG, GIF or WebP file' }); continue; }
    const bytes = readFileSync(path);
    const sourceSha256 = sha(bytes);
    const previous = manifest.entries.find((e) => e.source === file);
    if (previous && previous.sourceSha256 === sourceSha256 && existsSync(join(prepared, previous.output))
      && sha(readFileSync(join(prepared, previous.output))) === previous.outputSha256) {
      results.push({ source: file, action: 'unchanged', output: `prepared/${previous.output}`, bytes: previous.outputBytes });
      targets.push({ path: join(prepared, previous.output), name: previous.output });
      continue;
    }
    let info;
    try { info = /\.webp$/i.test(file) ? probeSize(path, ffmpeg) : inspectImage(bytes, false); } catch (error) { results.push({ source: file, action: 'skipped', reason: error.message }); continue; }
    const fits = info.format !== 'webp' && bytes.length <= MAX_ASSET_BYTES && info.width <= MAX_ASSET_EDGE && info.height <= MAX_ASSET_EDGE && info.width * info.height <= MAX_ASSET_PIXELS;
    const extMatches = EXT[info.format] === file.split('.').pop().toLowerCase().replace('jpeg', 'jpg');
    if (fits && extMatches && FILE.test(file)) {
      results.push({ source: file, action: 'as-is', bytes: bytes.length });
      targets.push({ path, name: file });
      continue;
    }
    // Copy byte-for-byte when only the name is unsafe; re-encode when size, dimensions or format need it.
    const copy = fits && extMatches;
    const pixels = copy ? null : analyzePixels(path, ffmpeg);
    const png = !copy && (pixels.transparent || info.format === 'gif');
    const ext = copy ? EXT[info.format] : png ? 'png' : 'jpg';
    const stem = normalizeStem(file);
    const taken = (name) => existsSync(join(prepared, name)) || manifest.entries.some((e) => e.output === name && e.source !== file) || targets.some((t) => t.name === name);
    let output = previous?.output?.endsWith(`.${ext}`) ? previous.output : `${stem}.${ext}`; // a changed source reuses its own slot
    if (output !== previous?.output) for (let n = 2; taken(output); n++) output = `${stem}-${n}.${ext}`;
    if (dryRun) {
      results.push({ source: file, action: copy ? 'would copy (rename)' : `would encode ${ext}`, output: `prepared/${output}`, sourceBytes: bytes.length });
      continue;
    }
    mkdirSync(prepared, { recursive: true });
    const { bytes: out, method } = copy ? { bytes, method: 'copy' } : encode({ dir: prepared, path }, info, png, ffmpeg);
    const checked = inspectImage(out);
    const tmp = join(prepared, `.${output}.tmp`);
    writeFileSync(tmp, out);
    renameSync(tmp, join(prepared, output));
    const entry = {
      source: file, sourceSha256, sourceBytes: bytes.length, output, outputSha256: sha(out), outputBytes: out.length,
      width: checked.width, height: checked.height, format: checked.format, method,
    };
    manifest.entries = [...manifest.entries.filter((e) => e.source !== file), entry].sort((a, b) => a.source.localeCompare(b.source));
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 1) + '\n');
    results.push({ source: file, action: copy ? 'copied (renamed)' : 'encoded', output: `prepared/${output}`, sourceBytes: bytes.length, bytes: out.length, method });
    targets.push({ path: join(prepared, output), name: output });
  }

  // Drafts hold only computed facts. Subjects, category, mood, art direction, author, URL and licence stay empty for a person to confirm.
  const drafts = [];
  for (const target of targets) {
    const id = `asset-${sha(readFileSync(target.path)).slice(0, 12)}`;
    const metaPath = join(metaDir, `${id}.json`);
    if (existsSync(metaPath)) continue;
    drafts.push(id);
    if (dryRun) continue;
    const { dominant, tone, temperature } = analyzePixels(target.path, ffmpeg);
    mkdirSync(metaDir, { recursive: true });
    writeFileSync(metaPath, JSON.stringify({
      id, title: normalizeStem(target.name), category: null, subjects: [], mood: [], art: [],
      color: { tone, temperature, dominant },
      source: { url: null, author: null, license: null, attribution: null },
    }, null, 1) + '\n', { flag: 'wx' });
  }
  return { results, drafts, dryRun };
}
