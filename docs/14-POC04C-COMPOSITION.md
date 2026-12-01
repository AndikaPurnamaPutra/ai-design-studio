# POC 04C — Advanced composition

Additive, optional. Designs without `x`, `y`, `pin` or array `text` compile and render exactly as before (asserted in tests).

| Blueprint | DesignDocument | Figma Plugin API |
| --- | --- | --- |
| `x`, `y` on any non-root node | `position {x, y, constraints}` | `layoutPositioning:'ABSOLUTE'` (set right after append), then `x`, `y` |
| `pin: [h, v]` (default left, top) | `position.constraints` | `constraints` MIN · MAX · CENTER · STRETCH · SCALE |
| sibling order | child order | layer order; later siblings above earlier ones |
| `clip` (04B) | `clip` | `clipsContent`; off by default, so overflow shows |
| `text: ["plain ", {text, …run}]` | `content` + `runs [{start, end, …}]` | one TEXT node; `setRangeFontName/FontSize/LineHeight/Fills/LetterSpacing/TextCase/TextDecoration` |

Rules
- Positioned nodes need pixel or hug sizes (positioned stacks default to hug), cannot use min/max, and the root cannot be positioned. `pin` needs `x` or `y`.
- Runs inherit the node's resolved typography; the compiler emits only properties that differ. Paragraph properties (`textAlign`, `valign`) are rejected on runs.
- Run offsets are UTF-16 code units, matching Figma. Because runs are concatenated whole strings, boundaries never split a character; the DesignDocument validator also rejects ranges that split a surrogate pair, overlap, fall outside the text or use unknown colours.
- Run fonts are loaded with node fonts before any mutation; a missing run font falls back to Inter Regular with a warning.
- Rollback is unchanged: every created node is tracked and removed on failure.
- Provider adapters (Gemini/OpenAI) keep their original schema without `position` or `runs`.
- Deferred: rotation, z-index independent of order, per-run paragraph styles, real images, incremental editing.

Payload (bytes)

| Payload | 04B | 04C |
| --- | --- | --- |
| Tool discovery | 2834 | 2834 |
| Quick guidelines | 1517 | 1852 (+335, ~84 tokens) |
| Schema module | 1138 | 1190 (+52) |
| FORMA create arguments | 2896 | 2896 |
| Skill `references/blueprint.md` | 4074 | 5171 |
| Demo (`tests/fixtures/composition-blueprint.json`) | — | 1775 |

Desktop acceptance
1. `npm run build`; reload the development plugin in Figma Desktop.
2. Quit every MCP client so the shared bridge exits, then restart one client so the bridge runs this code. Approve the session.
3. Check fonts: `get_available_fonts` with Instrument Serif Regular, Inter Regular and Inter Medium.
4. Call `create_design` with `{blueprint: <tests/fixtures/composition-blueprint.json>}` and confirm no warnings.
5. In Figma verify:
   - Backdrop block, Caption pinned, Overflow tab and Clipped numeral show "Absolute position" in the Auto Layout panel; the headline, Unicode line and Plate frame stay in flow and are not displaced.
   - Backdrop block is the bottom layer (behind the headline); Overflow tab extends past the root's right edge and stays visible.
   - Clipped numeral "07" is cropped by Plate frame's rounded corners and bottom edge.
   - Constraints: Backdrop and Overflow tab Right/Top; Caption pinned Right/Bottom; Clipped numeral Left/Bottom. Widen the root: right-pinned layers follow the right edge.
   - Headline is one text layer: "weather" rust; "silence" Inter Medium 56 px with −2 % tracking.
   - Unicode line: "東京" Inter Medium uppercase tracked; 🌊 intact; "read the brief" rust and underlined. Edit the text to confirm it remains one editable layer.
6. Render `tests/fixtures/forma-blueprint.json` and `tests/fixtures/expressive-blueprint.json`; both must match earlier renders.
