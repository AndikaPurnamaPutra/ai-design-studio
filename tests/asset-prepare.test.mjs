import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { analyzePixels, normalizeStem, prepareAssets } from '../scripts/asset-prepare.mjs';
import { scanAssets } from '../mcp/assets.ts';
import { MAX_ASSET_BYTES, inspectImage } from '../src/schema/image.ts';
import { encodePng } from '../scripts/synthetic-png.mjs';

let ffmpeg = true;
try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); } catch { ffmpeg = false; }
const skip = !ffmpeg && 'ffmpeg is not installed';
const sha = (b) => createHash('sha256').update(b).digest('hex');

// RGBA PNG (colour type 6) for transparency tests.
function rgbaPng(width, height, pixel) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * (width * 4 + 1) + 1 + x * 4);
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0); out.write(type, 4, 'ascii'); data.copy(out, 8);
    out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type), data])) >>> 0, 8 + data.length);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw, { level: 0 })), chunk('IEND', Buffer.alloc(0))]);
}

function library(t, files) {
  const dir = mkdtempSync(join(tmpdir(), 'ads-prep-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'inbox'));
  for (const [name, bytes] of Object.entries(files)) writeFileSync(join(dir, 'inbox', name), bytes);
  const hashes = () => Object.fromEntries(readdirSync(join(dir, 'inbox')).map((f) => [f, sha(readFileSync(join(dir, 'inbox', f)))]));
  return { dir, hashes };
}

test('file names normalize safely', () => {
  assert.equal(normalizeStem(' Georgi Kalaydzhiev.png'), 'Georgi Kalaydzhiev');
  assert.equal(normalizeStem('Café  menu (final)!.PNG'), 'Cafe menu -final');
  assert.equal(normalizeStem('...png'), 'image');
  assert.equal(normalizeStem('-_ trailing. .jpg'), 'trailing');
  assert.equal(normalizeStem('a/../b.png'), 'a-..-b');
});

test('preparation makes ≤4 MB derivatives, keeps originals, aspect and transparency, and is idempotent', { skip }, (t) => {
  const opaque = encodePng(1200, 1200, () => [...randomBytes(3)]);
  const clear = rgbaPng(1100, 1000, (x, y) => [...randomBytes(3), x < 100 ? 0 : 255]);
  assert.ok(opaque.length > MAX_ASSET_BYTES && clear.length > MAX_ASSET_BYTES);
  const small = encodePng(40, 30, (x) => [x * 5, 90, 120]);
  const box = library(t, { 'big photo.png': opaque, 'cut-out.png': clear, ' leading space.png': small, 'ok.png': encodePng(20, 20, () => [9, 9, 9]) });
  mkdirSync(join(box.dir, 'prepared'));
  writeFileSync(join(box.dir, 'prepared', 'big photo.jpg'), 'not ours'); // a file the tool must not overwrite
  const before = box.hashes();

  const dry = prepareAssets(box.dir, { dryRun: true });
  assert.deepEqual(dry.results.map((r) => r.action), ['would copy (rename)', 'would encode jpg', 'would encode png', 'as-is']);
  assert.equal(existsSync(join(box.dir, 'metadata')), false, 'dry run writes nothing');
  assert.deepEqual(readdirSync(join(box.dir, 'prepared')), ['big photo.jpg']);

  const run = prepareAssets(box.dir);
  const by = Object.fromEntries(run.results.map((r) => [r.source, r]));
  assert.equal(by['big photo.png'].output, 'prepared/big photo-2.jpg', 'collision gets a suffix');
  assert.equal(readFileSync(join(box.dir, 'prepared', 'big photo.jpg'), 'utf8'), 'not ours');
  const jpg = readFileSync(join(box.dir, 'prepared', 'big photo-2.jpg'));
  assert.ok(jpg.length <= MAX_ASSET_BYTES);
  assert.deepEqual(inspectImage(jpg), { format: 'jpeg', width: 1200, height: 1200 });
  const png = readFileSync(join(box.dir, 'prepared', 'cut-out.png'));
  const info = inspectImage(png);
  assert.equal(info.format, 'png');
  assert.ok(Math.abs(info.width / info.height - 1.1) < 0.01, 'aspect ratio kept');
  assert.equal(png[25], 6, 'RGBA output');
  assert.equal(analyzePixels(join(box.dir, 'prepared', 'cut-out.png')).transparent, true);
  assert.ok(readFileSync(join(box.dir, 'prepared', 'leading space.png')).equals(small), 'name-only fix is a byte copy');
  assert.equal(by['ok.png'].action, 'as-is');
  assert.deepEqual(box.hashes(), before, 'originals untouched');

  // Drafts contain computed colour only; no description, author, URL or licence is invented.
  assert.equal(run.drafts.length, 4);
  for (const id of run.drafts) {
    const meta = JSON.parse(readFileSync(join(box.dir, 'metadata', `${id}.json`), 'utf8'));
    assert.deepEqual([meta.category, meta.subjects, meta.mood, meta.art], [null, [], [], []]);
    assert.deepEqual(meta.source, { url: null, author: null, license: null, attribution: null });
    assert.match(meta.color.tone, /^(light|mid|dark)$/);
  }
  const index = scanAssets(pathToFileURL(box.dir + '/'));
  assert.deepEqual(index.rejected.map((r) => r.file), ['prepared/big photo.jpg'], 'only the foreign file is rejected');
  assert.equal(index.totals.ready, 0, 'unverified assets stay unavailable');
  assert.ok(index.assets.every((a) => a.status === 'untagged'));
  assert.deepEqual(index.assets.map((a) => a.folder).sort(), ['inbox', 'prepared', 'prepared', 'prepared']);

  const again = prepareAssets(box.dir);
  assert.deepEqual(again.results.map((r) => r.action), ['unchanged', 'unchanged', 'unchanged', 'as-is']);
  assert.deepEqual(again.drafts, []);

  // A changed original is re-prepared into its own slot.
  writeFileSync(join(box.dir, 'inbox', ' leading space.png'), encodePng(40, 30, () => [1, 2, 3]));
  const changed = prepareAssets(box.dir).results.find((r) => r.source === ' leading space.png');
  assert.deepEqual([changed.action, changed.output], ['copied (renamed)', 'prepared/leading space.png']);
});
