# POC 04A — Design knowledge and creative intelligence

This implements Phase 1 of [11-POC04-DESIGN-INTELLIGENCE.md](11-POC04-DESIGN-INTELLIGENCE.md). The Blueprint schema, the compiler contract, the native renderer, and the approval and session model are unchanged.

## What changed

| Area | Files |
| --- | --- |
| Knowledge modules (single source) | [skills/figma-design/knowledge/](../skills/figma-design/knowledge): `brief`, `direction`, `typography`, `grid`, `color`, `rhythm`, `story`, `imagery`, `a11y`, `critique`, `rubric`, `antipatterns`, plus eight `styles/` files |
| Skill | [SKILL.md](../skills/figma-design/SKILL.md): workflow, a router table, and seven steps, including a direction card shown without waiting for confirmation |
| MCP routing | `mcp/knowledge.ts` loads the same files from a fixed allowlist at startup. `get_design_guidelines` adds `index` and one module per file (`style-<name>` for styles) |
| Deterministic checks | `mcp/evaluate.ts`, plus the `scripts/evaluate-blueprints.mjs` CLI. These are offline only and not added to tool responses |
| Benchmarks | [benchmarks/](../benchmarks/README.md): five briefs, the protocol, a blank score sheet, and the POC 03 baseline skill snapshot |
| Measurement | `scripts/benchmark-knowledge.mjs` |
| Install | `scripts/sync-skill.mjs` copies the skill into `.agents/skills` and `.claude/skills` |
| Tests | `tests/knowledge.test.mjs` |

### Design decisions

- **Single source.** The Markdown files are the knowledge. The MCP server reads them rather than keeping a TypeScript copy. Module names map to paths only through a fixed table, so callers can't supply a path, and the input enum rejects anything else. Each file must be ≤ 3,072 bytes and have a `Load when:` line, otherwise the server refuses to start.
- **Progressive disclosure.** Four modules are always read: brief, direction, antipatterns and critique, plus one style. Design-system modules are read only for decisions that are still open. Story is read only for multi-section pages and imagery only when images appear. The full rubric and a11y modules load on demand: for benchmarking, borderline scores, or dark, low-contrast or dense palettes. `critique` carries the rubric weights and a one-line level scale, so self-critique works without the full rubric.
- **Knowledge matches capabilities.** The modules state what the current Blueprint can't do (letter-spacing, text case, alignment, overlap, mixed runs). Signature moves are limited to effects that stacks, text, rectangles and images can produce, so the agent isn't tempted into schema errors.
- **Styles are vocabularies.** Each style file has principles, moves, colour guidance and things it forbids. None of them gives a section order. A test rejects unsupported field names and template definitions in any module.
- **Compatibility.** The `typography` module now returns a knowledge text (`{module,text}`) instead of a one-item `guidance` array, and `composition` returns the `grid` module. `quick`, `layout`, `schema` and `examples` keep their earlier shapes.

## Measurements

These are measured with `node scripts/benchmark-knowledge.mjs` and `node scripts/benchmark-mcp.mjs` on 2026-11-30. Bytes are UTF-8; estimated tokens are bytes ÷ 4, which is a heuristic. Real client token counts were not measured.

**Skill route** = SKILL.md + `references/blueprint.md` + the modules read. **MCP route** = `quick` + `index` + the modules fetched.

| Workflow | Modules | Skill route bytes (≈ tokens) | MCP route bytes (≈ tokens) |
| --- | ---: | ---: | ---: |
| Baseline POC 03 skill | 0 | 4,340 (1,085) | 1,090 (273) |
| Single hero, editorial (always-read set + style + grid) | 6 | 12,740 (3,185) | 9,860 (2,465) |
| Single hero, every design-system module + a11y | 11 | 17,944 (4,486) | 15,277 (3,819) |
| Landing page, technical, with rubric | 12 | 20,898 (5,225) | 18,300 (4,575) |
| Two-style blend | 8 | 14,319 (3,580) | 11,524 (2,881) |
| Reference: all 20 modules | 20 | 25,032 (6,258) | — |

Per-call MCP payloads compared with POC 03:
- Tool discovery grew from 2,440 to 2,734 bytes (+294) because of the larger module enum and description.
- `quick` grew from 917 to 1,090 bytes (+173) because of the workflow line.
- The `index` module is 1,321 bytes.
- Fonts, create arguments and create result are unchanged.
- The POC 03 five-payload total moved from 6,558 to 7,025 bytes, which is still an 87.9% reduction from the POC 02 baseline.

**Against the proposal target.** Doc 11 set a target of ≤ +2k tokens of knowledge per hero. The measured overhead over the baseline skill is about +2.1k estimated tokens for a minimal editorial hero on the skill route (+2.2k on the MCP route). That is roughly on target, and above it once the design-system modules are added (+3.4k). Knowledge files are read once per conversation, so variation runs (workflow B) don't add knowledge overhead per variant. Any trimming should be decided from benchmark evidence about which modules actually change outcomes.

## Verification status

| Kind | Status |
| --- | --- |
| Typecheck, build, unit tests | Pass: 44 pass, 0 fail, 1 environment-gated loopback test skipped as before |
| Mock MCP (in-memory SDK) | Every module is served byte-identical to its file, unknown and path-like modules are rejected, and the index matches the allowlist |
| Deterministic evaluator | Tested on the FORMA fixture and a constructed failing design. On the FORMA fixture, 7/8 checks pass; the failure is five labels at 11 px, below the 12 px minimum |
| Real loopback STDIO or HTTP | Not re-run here (`TEST_MCP_LOOPBACK=1`) |
| Figma Desktop and AI client | **Not run for POC 04A.** No benchmark designs, human ratings or before/after results exist yet |

## Manual acceptance (Figma Desktop)

1. Run `npm run build` and `node scripts/sync-skill.mjs`. Restart the MCP client so it reloads the server and skill.
2. In Claude Code, run `/mcp` and confirm `ai-design-studio` is connected. Call `get_design_guidelines` with `{"module":"index"}` and confirm 20 modules are listed. Call it with `{"module":"style-luxury"}` and confirm the text matches `skills/figma-design/knowledge/styles/luxury.md`.
3. Pair the plugin, then run brief B1 from [benchmarks/briefs.md](../benchmarks/briefs.md) with `/figma-design`. Confirm that:
   - a direction card of at most 120 words appears before `create_design`, without asking you to confirm;
   - the agent reads the always-read modules, one style, and only the extra modules it needs (check the tool and file-read log);
   - one font `checks` call, one create and one preview are made, with at most one revision placed beside the first root;
   - the final report includes scores labelled as self-assessment and the deterministic results.
4. Repeat step 3 in Codex with `$figma-design`.
5. Run the full baseline-versus-candidate protocol in [benchmarks/README.md](../benchmarks/README.md) and record results under `benchmarks/results/`.

## Limitations

- The design quality improvement is unproven until the benchmark runs. Knowledge text shapes reasoning, but the visual ceiling is still set by the Blueprint vocabulary: no overlap, letter-spacing, alignment or mixed runs, and one placeholder image.
- Deterministic checks are estimates:
  - Measure uses an average glyph width of 0.5 em.
  - Contrast uses the nearest filled ancestor and ignores images.
  - Action height and text overflow need renderer measurements and remain manual.
- The skeleton diversity metric is coarse. It captures top-level structure, not proportion or type, and has to be paired with reviewer anti-pattern tags.
- Benchmark comparisons need a fixed client and model. Results won't transfer between Claude Code and Codex without a run in each.
- AI self-critique scores are not evidence of quality.
