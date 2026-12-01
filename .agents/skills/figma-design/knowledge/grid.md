# Composition and grids
Load when: planning layout, columns or section rhythm.

Grid maths for a 1440 root
- 12 columns, margin M, gutter G: column = (1440 − 2M − 11G) / 12. Example M 64, G 24 → 87.33; span n = n·col + (n−1)·G (4 → 421.3, 5 → 532.7, 7 → 755.3, 8 → 866.7). Round to whole pixels and let one column fill the remainder.
- Use fixed widths for text measure and the narrow side; use fill for the wide side.

Asymmetric splits: 5/7, 4/8, 3/9, 2/10, 3/6/3, an offset start (left padding of 1–3 columns). Equal halves only when the idea is duality.

Focal point: decide what is seen first, second and third. Give the focal element the most size, contrast or isolation, not all three on several elements.

Reading path: Z for sparse heroes, F for dense pages, a single column for narrative.

Negative space is an element: reserve one large quiet area per viewport.

Bleeds: set side padding to 0 on a stack whose image or colour band should touch the frame edge, and pad its inner text stack instead.

Avoid one rhythm for every section. Alternate full-bleed and inset, wide and narrow, dense and quiet.

Native spacing: set distance with gap and pad, borders with per-side strokes, tag or index rows with wrap, and readable measure with maxWidth. When one item needs different spacing, nest it in its own group rather than adding empty spacer stacks.

Overlap: keep everything in Auto Layout flow by default; it stays responsive and editable. Position a node only when it must cross another edge: a numeral over a plate, a tag over a seam, a block behind a headline. Use at most one or two per viewport, never for ordinary alignment, columns or spacing. Pin to the edge it belongs to, list backdrops first and overlays last, and keep text off busy image areas.

Current limits: no rotation. Root height may be fixed (for example 900) for a single viewport; children must then fit.
