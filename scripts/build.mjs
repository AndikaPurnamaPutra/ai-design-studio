import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';

const config = { bundle: true, target: 'es2019', format: 'iife', minify: true };
const manifest = JSON.parse(await readFile('manifest.template.json', 'utf8'));
// The ID comes from FIGMA_PLUGIN_ID or, once saved with `npm run plugin-id -- <id>`, from .figma-plugin-id.
const pluginId = process.env.FIGMA_PLUGIN_ID || (existsSync('.figma-plugin-id') ? readFileSync('.figma-plugin-id', 'utf8').trim() : '');
if (pluginId) {
  if (!/^\d+$/.test(pluginId)) throw new Error('FIGMA_PLUGIN_ID must be the numeric ID assigned by Figma.');
  manifest.id = pluginId;
}

const [, ui] = await Promise.all([
  build({ ...config, entryPoints: ['src/main/index.ts'], outfile: 'dist/main.js', loader: { '.png': 'binary' } }),
  build({
    ...config,
    entryPoints: ['src/ui/index.tsx'],
    write: false,
    jsx: 'automatic',
    define: { 'process.env.NODE_ENV': '"production"' },
  }),
]);
const script = ui.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = await readFile('src/ui/index.html', 'utf8');
await writeFile('dist/ui.html', html.replace('<!-- bundle -->', () => '<script>' + script + '</script>'));
await writeFile('dist/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
if (!pluginId) console.warn('No plugin ID: the plugin will forget its connection and frames each time it closes. Run `npm run plugin-id -- <your Figma plugin ID>` once (see docs/TUTORIAL.md).');
else console.log(`Plugin ID ${pluginId} written to dist/manifest.json.`);
