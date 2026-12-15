// Keeps one user's private files in a separate private git repository, so another Mac can continue the work.
//   node scripts/private-sync.mjs save      copy private files into the private repo, then commit and push
//   node scripts/private-sync.mjs restore   pull the private repo, then copy its files back into place
//   node scripts/private-sync.mjs status    list what differs, without copying
// The private repo defaults to a sibling folder named ai-design-studio-private; set PRIVATE_DIR to use another.
// Files are only added or replaced by newer copies: nothing is ever deleted on either side.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, utimesSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PRIVATE = resolve(process.env.PRIVATE_DIR ?? join(ROOT, '..', 'ai-design-studio-private'));
// Claude Code keeps per-project memory under ~/.claude/projects/<project path with every non-alphanumeric as ->/memory.
const CLAUDE = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude');
const MEMORY = join(CLAUDE, 'projects', ROOT.replace(/[^a-zA-Z0-9]/g, '-'), 'memory');

// Local path → path inside the private repo. Only these are ever copied.
const PAIRS = [
  [MEMORY, 'memory'],
  [join(ROOT, 'asset-library/inbox'), 'asset-library/inbox'],
  [join(ROOT, 'asset-library/metadata'), 'asset-library/metadata'],
  [join(ROOT, 'asset-library/index.json'), 'asset-library/index.json'],
  [join(ROOT, 'design-library/inbox'), 'design-library/inbox'],
  [join(ROOT, 'archive'), 'archive'],
  [join(ROOT, '.figma-plugin-id'), 'figma-plugin-id'],
  // Personal Claude Code settings, such as the Stop hook that runs `save` after every turn.
  [join(ROOT, '.claude/settings.local.json'), 'claude/settings.local.json'],
];
const SKIP = new Set(['.DS_Store', '.gitkeep']);

function files(path) {
  if (!existsSync(path)) return [];
  if (statSync(path).isFile()) return [''];
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !SKIP.has(entry.name))
    .map((entry) => relative(path, join(entry.parentPath, entry.name)));
}

/** Copies files that are missing or older at the destination; returns the copied relative paths. */
function copyNewer(from, to, dryRun) {
  const copied = [];
  for (const file of files(from)) {
    const source = file ? join(from, file) : from;
    const target = file ? join(to, file) : to;
    const s = statSync(source);
    // A copy keeps its time only to the second on some file systems: allow one second.
    if (existsSync(target) && statSync(target).mtimeMs >= s.mtimeMs - 1000) continue;
    copied.push(file || '.');
    if (dryRun) continue;
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
    utimesSync(target, s.atime, s.mtime); // keep the time, so the next run sees it as up to date
  }
  return copied;
}

const git = (...args) => execFileSync('git', ['-C', PRIVATE, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

const command = process.argv[2];
if (!['save', 'restore', 'status'].includes(command)) {
  console.error('Usage: node scripts/private-sync.mjs save | restore | status');
  process.exit(1);
}
if (!existsSync(join(PRIVATE, '.git'))) {
  console.error(`No private repository at ${PRIVATE}. Clone it there first, or set PRIVATE_DIR.`);
  process.exit(1);
}

if (command === 'restore') git('pull', '--ff-only');
let total = 0;
for (const [local, inside] of PAIRS) {
  const remote = join(PRIVATE, inside);
  const [from, to] = command === 'restore' ? [remote, local] : [local, remote];
  const copied = copyNewer(from, to, command === 'status');
  total += copied.length;
  if (copied.length) console.log(`${command === 'status' ? 'newer here' : 'copied'}: ${inside} (${copied.length} file${copied.length === 1 ? '' : 's'})`);
}
if (command === 'status') {
  console.log(total ? `${total} file(s) would be saved.` : 'The private repository is up to date with this Mac.');
} else if (command === 'restore') {
  console.log(total ? `Restored ${total} file(s). Memory is in ${MEMORY}.` : 'Nothing to restore: this Mac is up to date.');
} else {
  git('add', '-A');
  if (!git('status', '--porcelain')) {
    console.log('Nothing new to save.');
  } else {
    git('commit', '-q', '-m', `Save private files (${new Date().toISOString().slice(0, 16).replace('T', ' ')})`);
    git('push', '-q', '-u', 'origin', 'HEAD');
    console.log(`Saved and pushed ${total} file(s) to the private repository.`);
  }
}
