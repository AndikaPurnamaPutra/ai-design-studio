# POC 04 — Design Intelligence Engine: audit and proposal

Status: proposal. Phase 1 (items 1–3 and 6, plus offline deterministic checks) is implemented in POC 04A; see [12-POC04A-KNOWLEDGE.md](12-POC04A-KNOWLEDGE.md). It builds on [03-DESIGN-INTELLIGENCE.md](03-DESIGN-INTELLIGENCE.md) and keeps the Blueprint v1 contract, the MCP approval flow, and the native renderer.

## 1. Audit

### 1.1 What exists today

| Layer | Artifact | Size | What it gives the agent |
| --- | --- | --- | --- |
| Authoring instructions | `skills/figma-design/SKILL.md` (mirrored in `.claude/skills`) | 6 bullets | Tool order, a sentence on art direction, and a one-line preview checklist |
| Syntax reference | `skills/figma-design/references/blueprint.md` | 1 table and 1 example | Exact Blueprint fields |
| MCP guidance | `mcp/guidelines.ts` (`get_design_guidelines`) | About 230 tokens for `quick`, one sentence each for `typography`, `composition` and `layout` | Mostly syntax, with almost no design knowledge |
| Compiler | `mcp/blueprint.ts` → `src/schema/design.ts` | Bounded at 200 nodes and 12 levels | Stacks, text, rectangles, images, and local components |
| Renderer | `src/main/render.ts` | — | Auto Layout frames, text, solid rectangles, and the image placeholder |

### 1.2 Evidence: the FORMA run of 2026-11-30

The FORMA hero (root `4296:2548`) rendered cleanly on the first valid call. It was still the expected default: navigation, then a large serif headline with one italic accent, then a small intro column beside a large image. Nothing in the brief caused that layout. It is what an agent produces when it has no direction step and the canvas can only express nested rows and columns. That run also hit these issues:

- The navigation rule touched the nav, because the agent reasoned about rhythm without measuring it.
- The labels needed uppercase and letter-spacing to look editorial, and the schema can't express either.
- The image was the generic geometric placeholder, which carries none of the brand.
- A camelCase style alias failed validation, which cost one round trip.

### 1.3 Gaps by category

**A. Design knowledge.** This is the biggest gap.
- There is no guidance on reading a brief, choosing a brand personality, or deriving direction from the audience and business goal.
- Typography advice is one sentence. There are no pairing rationales, scale ratios, measure (line length), tracking, or rules for when to use display serifs versus grotesques versus monospace.
- There is no colour-system method, such as semantic roles, 60/30/10 proportions, accent budgets, or tinted neutrals.
- There is no grid vocabulary, such as a 12-column grid with offsets, asymmetric splits, hanging captions, baseline rhythm, or bleeds.
- There is no anti-pattern list, so the agent falls back to the statistically average "AI landing page".
- There is no website content hierarchy, meaning which sections a given business needs, in what order, and why.

**B. Authoring instructions.**
- The workflow goes from brief straight to blueprint in one pass, with no direction artifact in between, so taste can't be checked before layers are spent.
- Critique is "check hierarchy, spacing, wrapping, contrast". There is no rubric, no scores, and no rule for when to revise or stop.
- No variation strategy is described ("prefer independent variations" is in AGENTS.md but not in the skill).
- The style-alias naming rule isn't stated in the skill, which leads to avoidable failed calls.

**C. Blueprint expressiveness.** The compiler is fine, but the vocabulary is narrow.

| Missing | Design consequence | Figma API | Cost |
| --- | --- | --- | --- |
| `textAlign`, `letterSpacing`, `textCase` | No tracked uppercase labels, no centred or right-aligned editorial type | `textAlignHorizontal`, `letterSpacing`, `textCase` | Low |
| Stroke (`stroke`, `strokeWeight`, per-side) | Hairlines, outlined buttons, and cards need rectangle workarounds | `strokes`, `strokeTopWeight` and the other per-side weights | Low |
| `radius` | No pills, rounded media, or soft product UI | `cornerRadius` | Low |
| `opacity` | No veils, tints, or muted overlays | `opacity` | Low |
| Absolute children in a stack (`place:{x,y}`) | **No overlap**: type can't cross an image, and there are no layered collages or captions inset over media. This is the main reason compositions look like boxes. | `layoutPositioning = 'ABSOLUTE'` | Medium |
| Stack `wrap` | No tag clouds or responsive-looking grids | `layoutWrap` | Low |
| Mixed text runs | No inline italic or colour accent inside one line, so the headline must be split into fragments | `setRangeFontName` / `setRangeFills` | Medium |
| `clip` on stacks | Bleeds and crops can't be expressed | `clipsContent` | Low |
| Linear gradient fill | Limited, but needed for cinematic and tech styles | `GRADIENT_LINEAR` | Medium |

**D. Rendering capabilities.**
- There is only one bundled image asset. Image *direction* (subject, framing, tone) can't be shown, which is the largest visual-quality ceiling. Image generation is out of scope for this POC.
- Each call creates one root, so variations need N calls. That is acceptable: it keeps rollback simple.
- Fixed root height already works, and should be documented for viewport-height (1440×900) heroes.
- The renderer computes no deterministic checks, such as contrast, text overflow, or measure, and returns only resource warnings.

### 1.4 Priority conclusion

Measured by design-quality gain per token and per line of code:

1. **Knowledge and workflow (A and B):** largest gain, no renderer risk, and fully agent-agnostic.
2. **Small additive Blueprint fields (C, low cost):** each is a one-line renderer mapping plus schema, and they unlock editorial typography and detailing.
3. **Overlap (`place`) and mixed text runs:** the two biggest originality unlocks, at medium cost.
4. **Deterministic lint in the compiler:** cheap objective checks that make the rubric reproducible.
5. **Asset direction:** text-only for now. Image generation stays deferred.

## 2. Design knowledge system

### 2.1 Shape

These are plain Markdown modules under `skills/figma-design/knowledge/`. Each is short (target ≤ 350 tokens), written as decisions and rules rather than prose, and has a one-line "load when" header. The same text is served by `get_design_guidelines({module})` for clients without skill support, so Codex and Claude Code read identical knowledge.

```
skills/figma-design/
  SKILL.md                    workflow and router (≈ 400 tokens, always loaded)
  references/blueprint.md     syntax (load when writing the blueprint)
  knowledge/
    brief.md                  interpretation: audience, objective, personality, constraints
    direction.md              building a direction card; the five-axis personality model
    typography.md             pairing logic, scales, measure, tracking, roles
    grid.md                   12-column grids, offsets, asymmetric splits, bleeds, overlap
    color.md                  semantic roles, proportions, accent budget, tinted neutrals, contrast
    rhythm.md                 spacing scale, vertical rhythm, density by personality
    story.md                  narrative arc, content hierarchy per business type
    imagery.md                photo direction vocabulary and placeholder labelling
    a11y.md                   contrast, sizes, targets, reading order (also drives lint)
    critique.md               rubric, scoring, revise-or-stop rule
    antipatterns.md           generic AI design tells and their replacements
    styles/                   one file each: editorial, swiss, luxury, brutalist,
                              cinematic, organic, technical, playful
```

Styles are **vocabularies, not templates**. Each style file lists principles, a few typical type and colour moves, and things it forbids. It doesn't list section orders.

### 2.2 Content sketch per module

- **brief.md:** pull out *who* (audience and their expertise), *what they must do* (the one primary action), *what must be felt* (three personality adjectives), *proof* (work, numbers, clients), and *constraints* (brand colours, fonts, content). If the brief is thin, infer and state the assumptions rather than asking.
- **direction.md:** use a personality model with five sliders: quiet↔loud, classic↔contemporary, warm↔cool, precise↔expressive, and dense↔airy. Each slider position maps to concrete choices: type contrast, accent budget, whitespace ratio, grid strictness, and image scale. Output a **direction card** (see §3.2). Require one *signature move*: a single memorable idea such as a giant numeral, an off-grid image, a vertical label, or a colour field.
- **typography.md:** pairing by contrast in one dimension only (structure *or* era *or* width), with modular scales (1.25, 1.333, 1.5, golden) chosen by how loud the personality is. Keep body text 15–19 px and measure 45–75 characters (so roughly `width ≈ fontSize × 32`). Display line height is 0.9–1.05×, body 1.5–1.65×. Uppercase labels at 11–13 px take +6–12 % tracking. Use at most two families and four weights.
- **grid.md:** turn 1440 / 12 columns / gutter / margins into concrete stack widths, so the agent computes widths instead of guessing. Include an asymmetry catalogue (5/7, 4/8, 3/9, 2/5/5, an offset start column), image bleeds (zero side padding), the hanging caption, and rules for when to overlap (once `place` exists).
- **color.md:** use roles (`ground`, `ink`, `muted`, `line`, `accent`, `accent-ink`) with a 60/30/10 split and the accent capped at one or two uses per viewport. Neutrals are tinted toward the accent hue. Include a dark-ground variant rule and the contrast thresholds.
- **rhythm.md:** an 8-pt base with one scale per density (airy: 8/16/32/64/128/192; dense: 4/8/12/16/24/40). Space between groups should be at least twice the space within a group. Check every adjacency, which would have caught the FORMA rule touching the nav.
- **story.md:** content hierarchy by business type (studio, agency, luxury, SaaS, ecommerce). For each, give the questions a visitor asks in order and what earns the first viewport. This shapes the content, not the layout.
- **imagery.md:** a vocabulary of subject, framing, light, palette and crop, so every placeholder gets a `name` that works as an art-direction brief, e.g. "Image — concrete stair, raking 4pm light, tight 4:5 crop".
- **critique.md:** see §4.
- **antipatterns.md:** see §2.3.

### 2.3 Anti-patterns (seed list)

| Generic tell | Replace with |
| --- | --- |
| Centred headline, subhead and two buttons over a full-width image | Asymmetric split or an offset headline, with one primary action |
| Purple-to-blue gradients, glassmorphism, emoji icons | Palette derived from the brand personality, with flat surfaces and typographic marks |
| Three equal feature cards | Unequal emphasis: one lead item and supporting items, or a list with numerals |
| Every section using the same padding and width | Rhythm that changes with content, including deliberate compression and release |
| Inter everywhere at default tracking | A face chosen to the brief, with tracked labels and real scale contrast |
| "Unlock / Elevate / Seamless" copy, lorem ipsum | Specific, plausible copy in the brand's voice |
| Logo, five nav links and a CTA by reflex | Navigation scaled to the site, sometimes only a wordmark and an index |
| Decorative accent colour used five times | One or two accent hits per viewport |
| Generic "image placeholder" layer names | Art-directed image names |

## 3. Creative workflow

### 3.1 Pipeline and what is loaded at each step

| Step | Output | Knowledge loaded | Tool calls |
| --- | --- | --- | --- |
| 1. Brief | Brief summary (in thought only) | `brief.md` | 0 |
| 2. Creative direction | Direction card (≈ 120–180 tokens, shown to the user) | `direction.md` and **one** style file | 0 |
| 3. Design system | Palette, styles, spacing scale, grid maths | `typography.md`, `color.md`, `grid.md` (load only those whose decision is still open) | `get_available_fonts` with exact `checks` (1) |
| 4. Composition | Short outline: sections, column spans, focal point, signature move | `story.md`, `rhythm.md` | 0 |
| 5. Blueprint | One `create_design` call | `references/blueprint.md` | 1 |
| 6. Render and preview | PNG | — | 1 export (+1 at higher `maxEdge` if type detail matters) |
| 7. Critique | Rubric scores and at most three fixes | `critique.md`, `antipatterns.md` | 0 |
| 8. Optional revision | A new root beside the old one (no incremental edit yet) | — | ≤ 1 create + 1 export |

The **router** in `SKILL.md` is a small table of brief signals → modules. For example, "luxury, fashion, hotel" → `styles/luxury.md`; "dashboard, API, developer" → `styles/technical.md` and `rhythm.md` (dense). The agent loads two to five modules per task, not all fourteen.

Budget target: knowledge read per task ≤ 2,000 tokens; tool payloads stay at the POC 03 level (~1.6k tokens, excluding images); at most one revision by default.

### 3.2 Direction card format

This is a compact intermediate artifact. It is cheap to show, easy to critique, and reusable across variations.

```yaml
direction: FORMA — "Material silence"
audience: developers and private clients commissioning homes; design-literate
action: view selected work
personality: quiet 2/5 · classic 3/5 · warm 4/5 · precise 4/5 · airy 4/5
type: Playfair Display (display, high contrast) / Inter (labels +8% tracking, body 17/28)
palette: ground #EEEAE3 · ink #1A1917 · muted #6E6A63 · line #C9C3B8 · accent #A4553A (≤2 hits)
grid: 12 col · 56 margin · 24 gutter · headline spans 1–9 · image bleeds right from col 6
signature: oversized index numeral "01" set in the accent colour behind the image edge
imagery: one full-height architectural photo, raking light, 4:5, no people
avoid: centred hero, three service cards, glassy UI
```

### 3.3 Example workflows

**A. Single hero (minimum cost).** Load brief, direction and one style. Write the card. Check fonts, create, export, critique. If any rubric axis is ≤ 2 or there is a deterministic failure, do one revision. About 3 tool calls (4–5 with a revision).

**B. Three independent variations.** Write one brief summary, then **three direction cards that differ on at least two personality sliders and the signature move**. For example, FORMA as editorial-serif, as Swiss-grid monochrome, and as warm organic. Check every font once, create three roots, then export each preview and critique them side by side. About 7 tool calls. Fonts are queried once per session.

**C. Full landing page.** Load `story.md` to choose sections from visitor questions, not from a template. Plan the rhythm (a compress/release sequence) before writing the blueprint. Stay within the 200-node limit by using local components for repeated items. Export at the default size for composition and at 1440 for one type-detail crop.

**D. Brand-constrained brief.** The user's fonts and colours override the direction card. The direction then covers only layout, rhythm and the signature move. Use `checks` for the given fonts and report any fallback.

## 4. Evaluation

### 4.1 Rubric

Each axis is scored 1–5, with weights from doc 03 refined. Subjective axes are scored by a human first. An AI critic's score is advisory and recorded separately.

| Axis | Weight | Type | 5 = |
| --- | ---: | --- | --- |
| Art direction | 15 | Subjective | A clear, nameable idea that every choice serves |
| Typography | 15 | Subjective, with deterministic sub-checks | Deliberate pairing and scale contrast, measure 45–75 characters, tracked labels |
| Composition | 15 | Subjective | Clear focal point, purposeful asymmetry, active negative space |
| Visual hierarchy | 10 | Subjective | Reading order is obvious in a 3-second squint test |
| Spacing and rhythm | 10 | Subjective and deterministic | Spacing comes from one scale and grouping is legible |
| Brand coherence | 10 | Subjective | Personality matches the brief, so it couldn't be swapped onto another brand |
| Originality | 10 | Subjective | None of the anti-patterns, plus a signature move |
| Accessibility | 5 | **Deterministic** | All checks pass |
| Implementation readiness | 5 | Deterministic and subjective | Realistic copy, consistent tokens, buildable at 1440 with clear responsive intent |
| Native Figma structure | 5 | **Deterministic** | Auto Layout throughout, named layers, styles reused, no stray detached nodes |

Pass is a weighted score ≥ 3.5 with no axis below 2 and no deterministic failure.

### 4.2 Deterministic checks (reproducible and scriptable)

These can run in the compiler on the validated `DesignDocument` and return as `warnings`, with no Figma access needed:

- Text contrast against the nearest ancestor fill: ≥ 4.5:1 for body text, ≥ 3:1 for text ≥ 24 px.
- Minimum body size of 14 px, and line-height ratio within the range for each role.
- Measure: fixed-width text characters per line estimated as `width / (fontSize × 0.5)`, giving a warning outside 35–90.
- Palette size, accent usage count, and the number of font families (≤ 2) and styles (≤ 4).
- Gaps and padding on the declared spacing scale. The scale could be added as an optional `blueprint.scale`.
- Every layer is named or keyed above leaf level, and every image name is longer than a generic placeholder label.
- Node count and depth headroom.

These can run in the renderer and need Figma:

- Text overflow, where rendered height exceeds the parent bounds.
- Font fallbacks, which are already reported.
- Actual size of the root frame.

### 4.3 Benchmark briefs

Each brief is about 60 words, fixed, and stored in `tests/benchmarks/briefs.md`. Run the same brief against the baseline workflow (current skill) and the POC 04 workflow, with Claude Code and with Codex.

1. **Architecture — FORMA.** A Lisbon/Oslo studio for residential and civic work. Audience: private clients and municipalities. Action: view work. Tone: quiet, material, precise.
2. **Creative agency — Halfmoon.** A brand and motion studio for music and culture clients. Action: start a project. Tone: loud, expressive, nocturnal.
3. **Luxury — Maison Verrier.** A glass perfumery with three fragrances. Action: discover the collection. Tone: rare, slow, sensual. No discount language.
4. **Technology — Tidewire.** A real-time data streaming API for developers. Action: start free / read docs. Tone: precise, technical, confident. Must show code or metrics.
5. **Ecommerce — Field & Thread.** Small-batch outdoor apparel. Action: shop the new season. Tone: warm, rugged, honest. Must show products with prices.

### 4.4 Protocol

- **Equivalence:** same brief text, same root width (1440), same page, same font availability, fresh session, and default preview size. Record the client, the model and the number of tool calls.
- **Artifacts per run:** the blueprint JSON, the direction card, the preview PNG, the deterministic report, the tool-call count and the payload bytes.
- **Scoring:** at least two human reviewers score blind (unlabelled previews in random order), with the AI critic recorded separately. Report the median per axis, flag axes where reviewers disagree by 2 or more, and report deterministic results as pass/fail counts, never mixed into the subjective average.
- **Diversity check:** across the five briefs, count repeated composition skeletons (for example "nav → headline → split image/text"). The target is that no skeleton appears in more than two of the five.
- **Token check:** knowledge tokens loaded and MCP payload bytes per run, compared with the POC 03 baseline. The target is ≤ +2k tokens per hero.

## 5. Prioritised implementation plan

| # | Item | Category | Effort | Risk | Expected gain |
| --- | --- | --- | --- | --- | --- |
| 1 | Write `knowledge/` modules, the router in `SKILL.md`, and the direction card step | Knowledge, instructions | M (docs only) | None | High: direction and anti-pattern avoidance |
| 2 | `critique.md` rubric and the revise-or-stop rule in the skill | Instructions | S | None | High: catches spacing and hierarchy faults |
| 3 | Serve the modules via `get_design_guidelines({module})` from the same files (single source) | MCP | S | Low | Parity between Codex and Claude Code |
| 4 | Text `align`, `tracking`, `case`; stack and rect `stroke`, `radius`, `opacity`, `clip`, `wrap` | Blueprint and renderer | S–M | Low (additive, optional fields) | Editorial typography and UI detailing |
| 5 | Compiler lint (contrast, measure, families, scale) returned as warnings | Compiler | M | Low | Reproducible scores, cheap self-correction |
| 6 | Benchmark briefs, run protocol, and score sheet; baseline run on the current skill | Evaluation | S | None | Lets later changes be measured |
| 7 | Absolute children (`place:{x,y}`) inside stacks | Blueprint and renderer | M | Medium: rollback, bounds, Fill interplay | Very high: overlap and layered compositions |
| 8 | Mixed text runs (`runs:[{text,style}]`) | Blueprint and renderer | M | Medium: font loading per run | High: inline italic and accent words |
| 9 | Linear gradient fill | Blueprint and renderer | S | Low | Medium, style-specific |
| — | Image generation, image library, incremental edit | Deferred | — | — | Out of POC 04 scope |

Do items 1–3 and 6 first. They need no schema change, so the benchmark measures the gain from knowledge alone. Then add items 4–5, re-run the benchmark, and finally items 7–8. Every Blueprint addition stays optional and backward compatible, with mock renderer tests plus a Figma Desktop check per field.

## 6. Limitations of this audit

- It is based on one Figma Desktop render in this session plus code reading. No benchmark has been run yet.
- Token estimates for the knowledge modules are targets, not measurements.
- The value of overlap and mixed text runs is inferred from the gaps listed above and needs confirmation by benchmark.
