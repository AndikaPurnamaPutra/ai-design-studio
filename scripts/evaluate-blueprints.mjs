// Usage: node scripts/evaluate-blueprints.mjs run1.json run2.json …
// Each file holds a Blueprint ({blueprint:{…}} or the bare blueprint). Prints deterministic checks,
// composition skeletons, and skeletons repeated across files. Subjective scores are recorded separately.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { compileBlueprint } from '../mcp/blueprint.ts';
import { evaluateDesign, repeatedSkeletons, skeleton } from '../mcp/evaluate.ts';

const paths = process.argv.slice(2);
if (!paths.length) throw new Error('Pass one or more Blueprint JSON files.');
const entries = [];
for (const path of paths) {
  const json = JSON.parse(await readFile(path, 'utf8'));
  const design = compileBlueprint(json.blueprint ?? json);
  entries.push({ label: basename(path), design });
  const checks = evaluateDesign(design);
  console.log(`\n${basename(path)} — ${checks.filter(c => c.pass).length}/${checks.length} deterministic checks pass`);
  console.log(`  skeleton: ${skeleton(design)}`);
  for (const c of checks) console.log(`  ${c.pass ? 'pass' : 'FAIL'}  ${c.id.padEnd(12)} ${c.detail}`);
}
const repeated = repeatedSkeletons(entries);
console.log(`\nDistinct skeletons: ${new Set(entries.map(e => skeleton(e.design))).size}/${entries.length}`);
for (const r of repeated) console.log(`  repeated ×${r.labels.length}: ${r.skeleton}  (${r.labels.join(', ')})`);
