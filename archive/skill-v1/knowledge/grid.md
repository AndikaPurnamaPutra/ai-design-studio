# Composition and grids
Load when: planning layout, columns or section rhythm.

Layout guide (the reference for every design): choose columns, gutter and margin per page from its brand and hero; the presets are starting points, and projects need not share one. Use whole-pixel columns, put it on every root as `grid`, and place every edge on it.
| Preset | columns / gutter / margin | column | step |
| --- | --- | --- | --- |
| Desktop contained (default, 1200 container) | 12 / 24 / 120 | 78 | 102 |
| Desktop wide (house style, sport, editorial) | 12 / 20 / 40 | 95 | 115 |
| Desktop full bleed (edge-to-edge UI) | 12 / 16 / 20 | 102 | 118 |
| Tablet 768 | 8 / 16 / 32 | 74 | 90 |
| Mobile 390 | 4 / 10 / 20 | 80 | 90 |
- Column k starts at x = margin + (k − 1) · step; span n = n · column + (n − 1) · gutter. Wide preset: cols start 40, 155, 270, 385…
- Widths and x positions come from this table, never estimates. Text measure uses a column span; spacing between blocks uses the gutter or multiples of 8.
- Wordmarks across the grid: fit the visible glyphs, not the text box (letters carry side bearings). Example: Satoshi Medium "rute" at 903 px with x −61 inside a 1360 band spans exactly 40 → 1400. Set the baseline on the bottom margin; never crop through letters.
- One page, one grid: every section of a page uses the page's grid so edges align from hero to footer. Only full-bleed photos and grounds leave it.

Asymmetric splits: 5/7, 4/8, 3/9, 2/10, 3/6/3, an offset start (left padding of 1–3 columns). Equal halves only when the idea is duality.

Focal point: decide what is seen first, second and third. Give the focal element the most size, contrast or isolation, not all three on several elements.

Reading path: Z for sparse heroes, F for dense pages, a single column for narrative.

Negative space is an element: reserve one large quiet area per viewport.

Bleeds: set side padding to 0 on a stack whose image or colour band should touch the frame edge, and pad its inner text stack instead.

Avoid one rhythm for every section. Alternate full-bleed and inset, wide and narrow, dense and quiet.

Native spacing: gap and pad for distance, per-side strokes for borders, wrap for tag rows, maxWidth for measure; nest an odd item in its own group, never spacer stacks.

Overlap: keep Auto Layout flow by default. Position a node only when it must cross an edge (a numeral over a plate, a tag over a seam), one or two per viewport. List backdrops first, overlays last; keep text off busy image areas.

Visible grid (LENTUR V9): 1 px hairlines at 20 %, drawn under the cut-out so no line crosses the face. Columns left cell | subject | right cell, plus a footer-strip row (address left, hours right, centred in the strip); content blocks end 24 px above it, on the margin. No numbered cell labels, crosshairs or stray markers (they read as a wireframe). A row of facts only where the photo behind it is calm. Keep the nav off the hair.

Root height may be fixed (for example 900) for a single viewport; children must then fit.
