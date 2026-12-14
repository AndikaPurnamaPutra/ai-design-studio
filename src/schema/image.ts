// Image limits and signature inspection shared by the MCP server, the asset indexer and the plugin.
// Pure functions over bytes: no decoding, no filesystem access.

export const ASSET_ID = /^asset-[0-9a-f]{12}$/;
export const MAX_ASSET_BYTES = 4_000_000;
export const MAX_ASSET_EDGE = 4096; // Figma's image size limit per side
export const MAX_ASSET_PIXELS = 4096 * 4096; // decoded pixel budget
export const MAX_DESIGN_ASSETS = 6; // distinct library images per design
export const MAX_DESIGN_ASSET_BYTES = 10_000_000; // raw bytes per design, before base64
export const MAX_ENCODED_ASSET = Math.ceil(MAX_ASSET_BYTES / 3) * 4;
/** Largest original a user can import from the canvas; the prepare step shrinks it to MAX_ASSET_BYTES. */
export const MAX_IMPORT_BYTES = 10_000_000;
export const MAX_ENCODED_IMPORT = Math.ceil(MAX_IMPORT_BYTES / 3) * 4;

export type ImageFormat = 'png' | 'jpeg' | 'gif';
export type ImageInfo = { format: ImageFormat; width: number; height: number };

function u16be(b: Uint8Array, i: number) { return (b[i] << 8) | b[i + 1]; }
function u32be(b: Uint8Array, i: number) { return ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]); }

function jpegSize(b: Uint8Array): [number, number] | undefined {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return undefined;
    const marker = b[i + 1];
    if (marker === 0xff) { i++; continue; } // fill byte
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { i += 2; continue; }
    const length = u16be(b, i + 2);
    if (length < 2) return undefined;
    // Start-of-frame markers carry the size; C4 (DHT), C8 (JPG) and CC (DAC) are not frames.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return [u16be(b, i + 7), u16be(b, i + 5)];
    }
    if (marker === 0xda || marker === 0xd9) return undefined; // scan data before any frame header
    i += 2 + length;
  }
  return undefined;
}

/** Reads the real format and size from the file signature and header. Throws when unsupported or over limits. */
export function inspectImage(bytes: Uint8Array, enforceLimits = true): ImageInfo {
  if (enforceLimits && bytes.length > MAX_ASSET_BYTES) throw new Error(`Image exceeds ${MAX_ASSET_BYTES} bytes.`);
  if (bytes.length < 24) throw new Error('Image is truncated or empty.');
  let info: ImageInfo | undefined;
  if (u32be(bytes, 0) === 0x89504e47 && u32be(bytes, 4) === 0x0d0a1a0a) {
    if (u32be(bytes, 8) !== 13 || String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') throw new Error('PNG header is invalid.');
    info = { format: 'png', width: u32be(bytes, 16), height: u32be(bytes, 20) };
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    const size = jpegSize(bytes);
    if (!size) throw new Error('JPEG frame header not found.');
    info = { format: 'jpeg', width: size[0], height: size[1] };
  } else if (/^GIF8[79]a$/.test(String.fromCharCode(...bytes.subarray(0, 6)))) {
    info = { format: 'gif', width: bytes[6] | (bytes[7] << 8), height: bytes[8] | (bytes[9] << 8) };
  } else {
    throw new Error('Unsupported image format; use PNG, JPEG or GIF.');
  }
  const { width, height } = info;
  if (!width || !height) throw new Error('Image has zero width or height.');
  if (!enforceLimits) return info; // the preparation step reads oversized originals before resizing them
  if (width > MAX_ASSET_EDGE || height > MAX_ASSET_EDGE) throw new Error(`Image exceeds ${MAX_ASSET_EDGE} px per side.`);
  if (width * height > MAX_ASSET_PIXELS) throw new Error('Image exceeds the decoded pixel limit.');
  return info;
}
