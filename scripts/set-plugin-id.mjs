// Usage: npm run plugin-id -- <numeric Figma plugin ID>
// Saves the ID to .figma-plugin-id (git-ignored) so every build writes it into dist/manifest.json.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const id = (process.argv[2] ?? '').trim();
if (!/^\d{6,25}$/.test(id)) {
  console.error('Pass the numeric plugin ID from Figma, for example: npm run plugin-id -- 1234567890123456789');
  process.exit(1);
}
writeFileSync('.figma-plugin-id', id + '\n');
console.log(`Saved plugin ID ${id}. Building…`);
execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
