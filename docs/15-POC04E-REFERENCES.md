# POC 04E — Reference-guided design intelligence

## What changed
- `design-library/vocabulary.json` (v1): canonical tags per facet with aliases for every legacy tag, category domains, a brief-word map and a list of categories the library does not cover. `node scripts/design-library.mjs normalize` writes a `tags` object into each analysis; original tags, observations and uncertainty are untouched. Unmapped tags fail loudly.
- `mcp/references.ts`: one retrieval implementation used by the CLI (`search`) and the MCP tool.
  - Score: category 10, same domain 4, style 3, personality 2, typography/composition/color 1; results under 3 are dropped.
  - Ties: category hit → domain hit → matched tags → Blueprint feasibility → ID.
  - Diversity: a candidate whose tag Jaccard with a chosen reference is ≥ 0.4 competes at half score (Granger/ProHealth are 0.52; the next pair is 0.32).
  - Confidence per reference: high (category and score ≥ 12), medium (category, domain or score ≥ 6), low.
  - Coverage: strong, partial or weak, with a note for uncovered categories (architecture, luxury, portfolio, …).
  - Mode: returned only when non-low references give one mode ≥ 50 % of the weight, and never when an uncovered category has no direct match.
- MCP `get_design_references {brief (3–600 chars), k (1–5, default 3)}`: read-only, local, no bridge or Figma approval; the library root is fixed by the server. Returns IDs, category, score, confidence, up to three principles, an optional mode and coverage. Never returns analyses, patterns, the full profile or images.
- Skill: workflow is Brief → References → Design knowledge → Direction → Composition → Blueprint → Render → Critique. Retrieve once; MCP first, CLI only as fallback; skip when style is fixed. Critique adds a semantic originality check (not a pixel similarity detector).

## Measurements (bytes; tokens ≈ bytes / 4)
| Item | Before | After |
| --- | --- | --- |
| MCP tool discovery | 2,834 | 3,340 (+506) |
| Quick guidelines | 1,852 | 1,987 (+135) |
| `SKILL.md` | 3,041 | 3,571 (+530) |
| `critique.md` | 1,484 | 1,860 (+376) |
| References, 8 briefs, k = 3 | — | 217–910 (~54–228 tokens) |
| References, k = 5 (largest) | — | 1,320 |

Per design task this adds roughly 0.3–0.4 K tokens of fixed context plus one response of ≤ ~230 tokens.

| Brief | Coverage | Top match | Mode |
| --- | --- | --- | --- |
| Architecture | weak, no references | — | — |
| Agency | strong | COMMON (high) | Loud dark |
| Healthcare | strong | Luminous (high), ProHealth | Bright human |
| E-commerce | strong | GURAISU (high) | Loud dark |
| Finance | partial | Ashford (medium) | Bright human |
| Technology | partial | MindBridge (medium) | Product clarity |
| Luxury | weak | Moosë (low) | — |
| Portfolio | weak | Euronium (low) | — |

## Controlled comparison protocol (not yet run)
1. Briefs: the eight above, fixed text, same viewport (1440) and fonts checked once.
2. Arms per brief, same model and session settings, fresh conversation each: A = skill with the references step disabled; B = skill with `get_design_references`. Run in alternating order (A/B, B/A).
3. Record per render: root ID, Blueprint bytes, tool calls, warnings, critique scores (labelled self-assessment), and the references and principles cited by B.
4. Blind human rating: export both previews unlabeled and randomised; raters score distinctiveness, brand fit, hierarchy and personal-taste fit 1–5 and pick a preference. Also flag any render that resembles a single reference too closely.
5. Report medians and preference counts with n; do not claim significance below 8 briefs × 3 raters. No results exist yet.

## Desktop acceptance
1. Quit every MCP client, restart one so the server loads this code (no Figma needed for step 2).
2. Call `get_design_references {"brief":"Healthcare clinic booking, reassuring and warm"}` before approving Figma: expect Luminous and ProHealth, coverage strong, mode Bright human. Call with `k: 9`: expect a validation error.
3. Call with an architecture brief: expect coverage weak, no mode.
4. Run `/figma-design` with a healthcare brief after approving Figma: the direction card should cite 1–3 reference IDs, the tool should be called once, and the critique should include the originality check.
