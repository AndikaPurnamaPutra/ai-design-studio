// Minimal PNG encoder for synthetic, original test images (8-bit RGB, no interlace).
import { crc32, deflateSync } from 'node:zlib';

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])) >>> 0, 8 + data.length);
  return out;
}

/** pixel(x, y) returns [r, g, b] in 0–255. */
export function encodePng(width, height, pixel) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      raw[row + 1 + x * 3] = r; raw[row + 2 + x * 3] = g; raw[row + 3 + x * 3] = b;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; header[9] = 2; // bit depth 8, colour type RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]);
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));

/** Three original abstract studies used for tests and Figma Desktop acceptance. */
export const SAMPLES = [
  {
    file: 'warm-window-arch.png', width: 600, height: 800,
    meta: { title: 'Warm arch with window light', category: 'abstract', subjects: ['arch', 'window-light', 'interior'], mood: ['warm', 'calm', 'hopeful'], art: ['soft-light', 'negative-space-top', 'centred-subject'], color: { tone: 'light', temperature: 'warm', dominant: ['#F2D8B8', '#C9774A'] } },
    pixel: (x, y) => {
      const inArch = Math.abs(x - 300) < 170 && (y > 330 || Math.hypot(x - 300, y - 330) < 170);
      const glow = mix([246, 228, 206], [224, 156, 110], y / 800);
      return inArch ? mix([201, 119, 74], [150, 78, 48], y / 800) : glow;
    },
  },
  {
    file: 'cool-horizon-field.png', width: 1200, height: 675,
    meta: { title: 'Cool horizon field', category: 'abstract', subjects: ['horizon', 'landscape', 'sky'], mood: ['calm', 'clinical', 'open'], art: ['wide', 'negative-space-top', 'low-horizon'], color: { tone: 'mid', temperature: 'cool', dominant: ['#9DB7C9', '#2F4A5C'] } },
    pixel: (x, y) => y < 470 ? mix([210, 226, 236], [140, 170, 190], y / 470) : mix([60, 88, 104], [36, 54, 66], (y - 470) / 205),
  },
  {
    file: 'dark-circle-study.png', width: 800, height: 800,
    meta: { title: 'Dark circle study', category: 'abstract', subjects: ['circle', 'texture'], mood: ['dramatic', 'precise'], art: ['centred-subject', 'high-contrast'], color: { tone: 'dark', temperature: 'neutral', dominant: ['#1C1C1E', '#D8D3C8'] } },
    pixel: (x, y) => Math.hypot(x - 400, y - 400) < 240 ? [216, 211, 200] : [28 + ((x * 7 + y * 13) % 9), 28, 30],
  },
];

export const sampleLicense = { url: null, author: 'AI Design Studio (synthetic)', license: 'Original synthetic test image, free to use', attribution: null };
