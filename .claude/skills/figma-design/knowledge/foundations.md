# Foundations: tokens every design must use
Load when: always. Declare tokens in the direction card, define them as Blueprint styles, use no other values. A style module may replace the type scale with its own (sport: one family, headlines 40–60); declare it and use nothing else.

**Type scale (1.25, desktop).** One role, one size, everywhere.
| Role | Size / line | Tracking | Use |
| --- | --- | --- | --- |
| display | 96 / 96 | −2 % | one per page |
| h1 | 64 / 68 | −1.5 % | section headings |
| h2 | 48 / 52 | −1 % | sub-sections, big numbers |
| h3 | 32 / 38 | −0.5 % | card titles, stats |
| h4 | 24 / 30 | 0 | small titles, rows |
| body-l | 20 / 30 | 0 | lead |
| body | 16 / 24 | 0 | default, buttons |
| small | 14 / 20 | 0 | meta, chips |
| caption | 12 / 16 | +6 % caps | labels (minimum) |
Wordmarks are the only exception. Mobile: display 48, h1 36, h2 28, h3 24, body 16.

**Spacing (8-point).** 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 120, nothing else. Icon to label 8; chip padding 8/16; button 12/24; card padding 24 or 32; gap between cards = gutter; section padding 120 (96 tablet, 64 mobile).

**Spacing follows proximity.** Each tier is clearly larger than the one inside it: 4–8 inside an element · 12–16 inside a group (eyebrow to heading 16) · 32–48 between groups (heading to content 48) · 96–120 between sections. A dependent link, legend or caption stays within 32 of its group, never pinned to a far corner. Side-by-side blocks share top and bottom edges.

**Radius.** 8 inputs, slots · 16 chips, small cards · 24 cards, panels · full pills, avatars. Nested radius = outer − padding.

**Sizes.** Controls 40 / 48 / 56. Round icon buttons 40 / 48 / 64 / 96. Avatars 24 / 32 / 40 / 56.

**Visual hierarchy.** One focal element per viewport; each level differs by at least two of size, weight, colour, space. Three text levels per card at most. Primary = filled accent (one per viewport), secondary = outline, tertiary = text link with arrow. Read order follows size order.

**Balance.** Neither busy nor empty: one focal subject, one calm field for the text, details spread so no dead zone exceeds a quarter of the frame. Keep type scale, spacing and hierarchy while composing.

**Navbar fits the content.** Pick per photo and page, never one default: floating glass capsule wrapping logo, centred menu and actions (busy or bright photo); transparent links (calm photo); solid bar (light ground); a tab hanging from the top. No borders on glass.

**Common slips** (VOLLÉ audit): text 92→96, 72→64, 40→32 or 48, 22/26/28→24 or 32, 18→20 or 16, 17/15→16, 13→12 caps or 14, 11→12; gap 2→4, 6/10→8, 18→16, 22/26→24, 28/30→32; slot radius 12→8; controls 42→48, 60→56; inner circles 32 in 48, 40 in 56; chips 40 high.

Audit before rendering: every fontSize, gap, padding and radius must be in these scales.
