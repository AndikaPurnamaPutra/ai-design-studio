// Installs the portable skill (single source: skills/figma-design) into the project-level
// Codex (.agents/skills) and Claude Code (.claude/skills) locations. Pass target directories to override.
import { cp, rm } from 'node:fs/promises';

const source = new URL('../skills/figma-design/', import.meta.url);
const targets = process.argv.slice(2).length ? process.argv.slice(2) : ['.agents/skills/figma-design', '.claude/skills/figma-design'];
for (const target of targets) {
  if (!/(^|\/)figma-design\/?$/.test(target)) throw new Error(`Refusing to replace ${target}: the folder must be named figma-design.`);
  await rm(target, { recursive: true, force: true });
  await cp(source, target, { recursive: true });
  console.log(`Installed figma-design skill into ${target}`);
}
