# Foundations: tokens every design must use
Load when: always. Declare these tokens in the direction card, define them as Blueprint styles, and use no other values.

**Type scale (1.25, rounded; desktop).** One role, one size, everywhere on the page.
| Role | Size / line | Tracking | Use |
| --- | --- | --- | --- |
| display | 96 / 96 | −2 % | one per page (hero) |
| h1 | 64 / 68 | −1.5 % | section headings |
| h2 | 48 / 52 | −1 % | sub-sections, big numbers |
| h3 | 32 / 38 | −0.5 % | card titles, stats |
| h4 | 24 / 30 | 0 | small titles, list rows |
| body-l | 20 / 30 | 0 | lead paragraphs |
| body | 16 / 24 | 0 | default text, buttons |
| small | 14 / 20 | 0 | meta, chips |
| caption | 12 / 16 | +6 % caps | labels, eyebrows (minimum size) |
Wordmarks above display are the only exception. Tablet steps each role down one level; mobile uses display 48, h1 36, h2 28, h3 24, body 16.

**Spacing scale (8-point).** 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 120. Nothing else (no 6, 10, 14, 18, 22, 26, 28).
- Inside a component: 8–16 (icon to label 8; chip padding 8 / 16; button padding 12 / 24).
- Card padding: 24 (small) or 32 (large). Gap between cards: the grid gutter.
- Related items: 8–16. Between groups: 32–48. Heading to its content: 48. Eyebrow to heading: 16.
- Section padding: 120 desktop, 96 tablet, 64 mobile; the same top and bottom unless a reveal needs 64 / 120.

**Radius scale.** 8 (inputs, slots) · 16 (chips inside cards, small cards) · 24 (cards, panels) · full (pills, avatars, round buttons). A nested radius = outer − padding.

**Sizes.** Controls: 40 (small), 48 (default), 56 (large). Round icon buttons: 40 / 48 / 64 / 96. Avatars: 24 / 32 / 40 / 56.

**Visual hierarchy.**
- One focal element per viewport; each level differs from the next by at least two of size, weight, colour or space.
- Per card, three text levels at most (title, value, meta).
- Actions: primary = filled accent (one per viewport), secondary = outline or neutral fill, tertiary = text link with an arrow.
- Read order follows size order: the largest thing is the first thing to read.

**Common slips and their token** (from the VOLLÉ audit): text 92→96, 72→64, 40→32 (stats) or 48 (big numbers), 22/26/28→24 or 32, 18→20 (lead) or 16, 17/15→16, 13→12 caps or 14, 11→12; gap 2→4, 6/10→8, 18→16, 22/26→24, 28/30→32; slot radius 12→8; controls 42→48, 60→56; inner circles 36→32 inside 48, 40 inside 56; chips 44→40 (8 / 16); one display size per page, so a footer heading uses h1.

Audit before rendering: list every fontSize, gap, padding and radius in the Blueprint; anything not in these scales is a bug.
