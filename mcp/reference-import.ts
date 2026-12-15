// Saves the image the user selected in Figma into the private design-library inbox as a visual reference.
// The plugin side is shared with import_canvas_image: it returns only the bytes of the user's own selection.
// File names come from the server; the caller never supplies a path.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from '../src/schema/validation.ts';
import { MAX_IMPORT_BYTES, inspectImage } from '../src/schema/image.ts';

export const referenceImport = z.strictObject({
  title: z.string().trim().min(1).max(80), // short description, for example "Granger homepage hero"
});

const IMAGE = /\.(png|jpe?g|webp|gif)$/i;
const SCRIPT = new URL('../scripts/design-library.mjs', import.meta.url);
const runIndex = (root: URL) =>
  execFileSync(process.execPath, [fileURLToPath(SCRIPT), 'index'], {
    env: { ...process.env, DESIGN_LIBRARY: fileURLToPath(root) }, stdio: 'pipe', timeout: 120_000,
  });

const indexEntry = z.object({ id: z.string(), file: z.string(), duplicates: z.array(z.string()), status: z.string(), width: z.number().nullable(), height: z.number().nullable() });

export function importReference(root: URL, bytes: Buffer, input: unknown) {
  const { title } = referenceImport.parse(input);
  if (bytes.length > MAX_IMPORT_BYTES) throw new Error(`Image exceeds ${MAX_IMPORT_BYTES} bytes.`);
  const info = inspectImage(bytes, false); // PNG, JPEG or GIF only
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  // The file name is the title, as with references added by hand: the index reads its title from the name.
  const name = title.normalize('NFC').replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 80) || 'Reference';
  const ext = info.format === 'jpeg' ? 'jpg' : info.format;
  const inbox = new URL('inbox/', root);
  mkdirSync(inbox, { recursive: true });
  mkdirSync(new URL('analysis/', root), { recursive: true });
  // The same image imported twice keeps its first file, so its ID and any analysis stay valid.
  const files = readdirSync(inbox).filter((f) => IMAGE.test(f));
  const existing = files.find((f) => createHash('sha256').update(readFileSync(new URL(encodeURIComponent(f), inbox))).digest('hex') === sha256);
  let file = existing ?? `${name}.${ext}`;
  for (let n = 2; !existing && files.some((f) => f.toLowerCase() === file.toLowerCase()); n += 1) file = `${name} (${n}).${ext}`;
  const target = new URL(encodeURIComponent(file), inbox);
  if (!existsSync(target)) {
    const tmp = new URL(`.${encodeURIComponent(file)}.tmp`, inbox);
    writeFileSync(tmp, bytes);
    renameSync(tmp, target);
  }
  runIndex(root);
  const id = `ref-${sha256.slice(0, 12)}`;
  const index = z.object({ references: z.array(indexEntry) }).parse(JSON.parse(readFileSync(new URL('index.json', root), 'utf8')));
  const entry = index.references.find((r) => r.id === id);
  if (!entry) throw new Error('The reference was saved but could not be indexed; run node scripts/design-library.mjs index to see why.');
  return {
    id, file: entry.file, status: entry.status, size: `${info.width}x${info.height}`, reused: Boolean(existing) || entry.file !== file,
    next: entry.status === 'analyzed'
      ? 'Already analysed; get_design_references can use it.'
      : `Analyse it before it counts: inspect design-library/inbox/${entry.file}, write design-library/analysis/${id}.json as design-library/README.md describes, then run the index, validate and normalize commands.`,
  };
}
