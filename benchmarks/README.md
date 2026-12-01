# Design quality benchmark (POC 04A)

Compares the **baseline** authoring workflow (POC 03 skill) with the **POC 04A** knowledge workflow on identical briefs. No results are recorded yet; nothing in this folder is a measured outcome until a run file says so.

## Fixed conditions (record each in the run file)

| Condition | Value |
| --- | --- |
| Briefs | [briefs.md](briefs.md), verbatim |
| Client and model | Same client, model and reasoning setting for baseline and candidate (e.g. Claude Code + a named model, or Codex + a named model) |
| Generation budget | One `create_design` plus at most one revision; at most one preview export per root at default size, plus one at `maxEdge` 1440 |
| Renderer and MCP | Same git commit of `src/main` and `mcp/blueprint.ts`; record `git rev-parse HEAD` |
| Features | Blueprint v1 only; bundled placeholder image only; no overlap, mixed runs or image generation |
| Canvas | Fresh page per run in the same Figma file; same Figma Desktop version; same installed fonts |
| Session | Fresh agent conversation per brief; no previous design in context |

The only variable is the skill folder: baseline = the POC 03 skill snapshot in [results/baseline-skill/](results/baseline-skill/); candidate = current `skills/figma-design/`.

## Run procedure (manual, Figma Desktop)

1. `npm run build`, import `dist/manifest.json` in Figma Desktop, start the MCP server as described in the root README, and pair the plugin.
2. Install the variant's skill folder into `.claude/skills/figma-design` (Claude Code) or `.agents/skills/figma-design` (Codex). `node scripts/sync-skill.mjs` installs the current version.
3. Create a page named `bench-<variant>-<brief>` (e.g. `bench-04a-B3`) and open it.
4. Start a fresh conversation and send exactly: `/figma-design` (Claude Code) or `$figma-design` (Codex), followed by the brief text.
5. Do not steer. If the agent asks a question, answer only "Use your judgement."
6. Save into `results/<date>-<variant>-<client>/`:
   - `<brief>.blueprint.json`: the exact `create_design` arguments (copy from the tool-call log). Save the revision too, if any, as `<brief>.rev.blueprint.json`.
   - `<brief>.png`: the agent's default preview, plus a 1440 export from Figma (File → Export, PNG, 1×) for reviewers.
   - `<brief>.direction.md`: the direction card text the agent showed (candidate only).
   - `run.md`: conditions table, tool-call count per brief, warnings, and the agent's self-scores labelled "AI self-assessment".
7. Run deterministic checks and diversity: `node scripts/evaluate-blueprints.mjs results/<run>/*.blueprint.json > results/<run>/deterministic.txt`.

## Scoring

- **Deterministic** (objective): the output of `evaluate-blueprints.mjs`, plus renderer warnings from the tool result. Report pass/fail counts. Never average these into subjective scores.
- **Subjective** (human): at least two reviewers score each PNG with [score-sheet.csv](score-sheet.csv) against the level criteria in [rubric](../skills/figma-design/knowledge/rubric.md). Strip variant labels, shuffle file order, and score without seeing blueprints or direction cards.
- Report the median per axis and the weighted score per design. Flag any axis where reviewers differ by 2 or more and discuss before final scoring.
- AI critic scores go in a separate column and are never presented as quality evidence.

## Visual diversity

`evaluate-blueprints.mjs` prints a coarse **skeleton** per design (one token per top-level section: `T` text, `R` rule or block, `I` image, `H`/`V` stack with its direct child kinds, `=` an even horizontal split) and lists skeletons repeated across files.

- Target: no skeleton appears in more than two of the five briefs for a variant.
- Reviewers also tag each design with the anti-patterns it shows (from `knowledge/antipatterns.md`). Report the count per variant.
- The skeleton is a heuristic. Two designs can share one and still differ visually; report it together with the reviewer tags.

## Token overhead

`node scripts/benchmark-knowledge.mjs` measures the bytes of skill and knowledge text read per workflow; `node scripts/benchmark-mcp.mjs` measures MCP payloads. Also record the client's own token counter for each run if it shows one, because byte/4 is only an estimate.

## Acceptance for POC 04A

- All ten runs (5 briefs × 2 variants) completed for at least one client, ideally both Claude Code and Codex.
- Candidate median weighted score ≥ baseline on at least four of five briefs, with no deterministic regressions.
- Candidate distinct skeletons ≥ 4/5 and fewer anti-pattern tags than baseline.
- Knowledge-text overhead per single hero within the measured range in `docs/12-POC04A-KNOWLEDGE.md`.
