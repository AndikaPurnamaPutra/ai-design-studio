# Composition and grids
Load when: planning layout, columns or section rhythm.

Layout guide (the reference for every design): pick a preset with whole-pixel columns, put it on every root as `grid`, and place every edge on it.
| Preset | columns / gutter / margin | column | step |
| --- | --- | --- | --- |
| Desktop contained (default, 1200 container) | 12 / 24 / 120 | 78 | 102 |
| Desktop wide (house style, editorial) | 12 / 20 / 40 | 95 | 115 |
| Desktop full bleed (sport hero) | 12 / 16 / 20 | 102 | 118 |
| Desktop in panel (sport sections: panel at 20, padding 60) | 12 / 16 / 80 | 92 | 108 |
| Tablet 768 | 8 / 16 / 32 | 74 | 90 |
| Mobile 390 | 4 / 10 / 20 | 80 | 90 |
- Column k starts at x = margin + (k − 1) · step; span n = n · column + (n − 1) · gutter. Wide preset: cols start 40, 155, 270, 385…; 3 cols = 325, so an index column is 345 (3 cols + gutter) and content starts at 385.
- Widths and x positions come from this table, never estimates. Text measure uses a column span; spacing between blocks uses the gutter or multiples of 8.
- Optional baseline: `baseline: 8`.

Asymmetric splits: 5/7, 4/8, 3/9, 2/10, 3/6/3, an offset start (left padding of 1–3 columns). Equal halves only when the idea is duality.

Focal point: decide what is seen first, second and third. Give the focal element the most size, contrast or isolation, not all three on several elements.

Reading path: Z for sparse heroes, F for dense pages, a single column for narrative.

Negative space is an element: reserve one large quiet area per viewport.

Bleeds: set side padding to 0 on a stack whose image or colour band should touch the frame edge, and pad its inner text stack instead.

Avoid one rhythm for every section. Alternate full-bleed and inset, wide and narrow, dense and quiet.

Native spacing: set distance with gap and pad, borders with per-side strokes, tag or index rows with wrap, and readable measure with maxWidth. When one item needs different spacing, nest it in its own group rather than adding empty spacer stacks.

Overlap: keep everything in Auto Layout flow by default; it stays responsive and editable. Position a node only when it must cross another edge: a numeral over a plate, a tag over a seam, a block behind a headline. Use at most one or two per viewport, never for ordinary alignment, columns or spacing. Pin to the edge it belongs to, list backdrops first and overlays last, and keep text off busy image areas.

Root height may be fixed (for example 900) for a single viewport; children must then fit.
