# Design critique
Load when: after every preview.

1. Run deterministic checks first and record pass or fail: text contrast ≥ 4.5:1 (≥ 3:1 at 24 px+), paragraphs ≥ 16 px with line height ≥ 1.4× and a fixed-width measure of 35–90 estimated characters (width ÷ (fontSize × 0.5)); 45–75 is the typography target, scored under typography, not a pass/fail check; actions ≥ 44 px high, ≤ 2 families, no font fallback warning, named groups, no empty spacer stacks, ≤ 200 nodes, a root layout grid chosen for this page (any values; same on every section) with every block starting on a column.
2. Score each axis 1–5 (1 generic or broken, 3 competent but familiar, 5 distinctive and deliberate). Weights: art direction 15, typography 15, composition 15, hierarchy 10, spacing 10, brand coherence 10, originality 10, accessibility 5, implementation readiness 5, Figma structure 5. Score what is visible in the preview, not what was intended. Load the rubric module for level-by-level criteria when benchmarking or unsure.
3. Originality (semantic, not pixel-level): no single reference's layout, wordmark treatment or colour scheme reproduced as a whole; no composition repeated from the previous design in this session; taste mode adapted to this brand rather than applied by default; every effect (overlap, oversized type, dark band) earns its place; something specific to this brand is visible.
4. Name at most three fixes, ordered by impact, each tied to an axis.

Revise or stop
- Revise once when any axis ≤ 2, a deterministic check fails, or a weighted score is below 3.5. Revise in place: replace the section in the page (`create_design` with `replace`); make separate frames only when the user asks for variants. Never replace a designer's frame.
- Stop after one revision unless the user asks for more. Report remaining issues honestly.

When variants keep failing: stop generating and ask what fails (asset, register, layout, fit with the hero); change the asset first. Treat the answer as a diagnosis, not a new brief: a user who called a map "too app-like" still chose map + card over a photo-and-stats section. Refine the liked structure, one variable per variant, two variants at most.

When a UI designer edits a frame, study the edit before the next variant: what they removed matters most. Designers cut boxes (panels, tiles, card bodies), set content on the page ground, and let one close, dramatic photo carry the emotion.

**Section gate (LENTUR Classes).** Before each section, open its reference and list what makes it rich (photo shape and size, overlap, labels, accent); a render that kept only the list was rejected. Show the user only renders that pass the checks.

Squint test: blur the preview mentally. One dominant shape, a clear second, and a calm rest. If three things compete, reduce two.

Report format: root ID, direction concept, weighted score with axis scores, deterministic results, fixes applied or suggested, warnings.

Scores from an AI critic are self-assessment, not evidence of quality. Label them as such.
