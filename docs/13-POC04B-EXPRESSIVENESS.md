# POC 04B — Blueprint expressiveness

Additive, optional properties for the Blueprint, the v0.1 DesignDocument and the renderer. Documents that omit them compile and render exactly as before (asserted in tests).

| Blueprint | DesignDocument | Figma Plugin API |
| --- | --- | --- |
| `tracking` (%, −20…100; text or style) | `letterSpacing` | `letterSpacing {unit:'PERCENT'}` |
| `case` upper·lower·title (text or style) | `textCase` | `textCase` |
| `textAlign` left·center·right·justify (text or style) | `textAlign` | `textAlignHorizontal` |
| `valign` top·center·bottom (fixed/fill height only) | `textAlignVertical` | `textAlignVertical` |
| text sizing (unchanged) | width/height modes | `textAutoResize` WIDTH_AND_HEIGHT · HEIGHT · NONE |
| `stroke`, `strokeWidth` (n or [t,r,b,l]), `strokeAlign` | `stroke {color,weight,align}` | `strokes`, `strokeWeight` or `stroke*Weight`, `strokeAlign` |
| `radius` (n or [tl,tr,br,bl]) | `radius` | `cornerRadius` or per-corner radii |
| `opacity` 0…1 (all nodes) | `opacity` | `opacity` |
| `clip` (stacks; default false as before) | `clip` | `clipsContent` |
| `wrap`, `rowGap` (horizontal stacks) | `wrap`, `wrapGap` | `layoutWrap:'WRAP'`, `counterAxisSpacing` |
| `minWidth`…`maxHeight` (fill/hug axes) | same | same, set after append to Auto Layout |

Rejected combinations: `strokeWidth`/`strokeAlign` without `stroke`; `wrap` on vertical stacks; `rowGap` without `wrap`; `valign` with hug height; min/max on a fixed axis or min > max; strokes, radius or clip on text; clip outside stacks.

Decisions
- Tracking is a percentage of font size, so styles scale with `fontSize` overrides.
- Text auto-resize stays derived from sizing. The fix for fixed-height paragraphs is guidance: give width, let height hug.
- `gap:'auto'` was not added: `justify:'space-between'` already maps to it. Per-item spacing is solved by nesting, not spacer nodes.
- The optional Gemini/OpenAI adapters keep the original structured schema (`backend/structured-schema.ts` omits the new fields) so provider schemas do not grow.
- Deferred: mixed text runs (04C), absolute positioning and overlap, real images, incremental editing, truncation, small caps, shadows.

Payload (bytes, `scripts/benchmark-mcp.mjs` and direct measurement)

| Payload | Before | After |
| --- | --- | --- |
| Tool discovery | 2834 | 2834 |
| Quick guidelines | 1090 | 1517 (+427, ~107 tokens) |
| Schema module | 938 | 1138 (+200) |
| FORMA create arguments | 2896 | 2896 |
| Skill `references/blueprint.md` | 2840 | 4074 (loaded once per design) |
| Demo Blueprint (`tests/fixtures/expressive-blueprint.json`) | — | 2363 |

Desktop acceptance
1. `npm run build`, then reload the plugin in Figma Desktop (Plugins → Development → re-run, or re-import `dist/manifest.json`).
2. Restart the MCP client so it starts the new server. An already-running shared bridge from older code keeps the old compiler until all clients disconnect and it shuts down.
3. Approve the session, then call `create_design` with `{blueprint: <tests/fixtures/expressive-blueprint.json>}`.
4. In Figma verify: Header has a 2 px bottom-only inside stroke; "SPECIMEN 04B" renders uppercase at 12 % tracking from mixed-case source; "Native properties" layer opacity 60 %; display text −2 % tracking, max width 720; Clipped plate has radius 24 with Clip content on; Centred note is centred both ways with Fixed size resizing; Wrapped index wraps cells onto a second row when narrowed, with 12 px row gap; Cell plaster has 0/12/0/12 corners; Cell oak centre stroke; Cell steel 1.5 px outside stroke; "Terrazzo" title case; Faded rule 20 % opacity, radius 2.
5. Render `tests/fixtures/forma-blueprint.json` and compare with an earlier FORMA render: it must be unchanged.
