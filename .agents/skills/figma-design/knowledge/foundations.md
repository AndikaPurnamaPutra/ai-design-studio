# Foundations
Load when: always. These are judged first; a distinctive idea does not excuse a broken foundation.

**Type scale.** Pick one ratio for the brand (1.2 calm, 1.25 balanced, 1.333+ loud) and derive every size from it. Declare each size as a Blueprint style and use nothing else. One role, one size per page: every section heading shares one style, only the hero's h1 is larger, and items inside a section stay below it. A frame needs about three text sizes plus one display; neighbouring sizes (14 / 15 / 16) are one size. Body 16–20 px, line height 1.4–1.6×, measure 45–75 characters. Nothing below 12 px. Display tightens (−1 to −4 %), small capitals track wider.

**Faces.** Two families at most; one family with weight contrast is often stronger. Big type in Regular reads designed; everything in Medium reads machine-made.

**Spacing.** An 8-point scale (4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 120); no other values. Proximity decides grouping: each tier clearly larger than the one inside it — inside an element 4–8, inside a group 12–16, between groups 32–48, between sections 96–120. A caption stays next to what it belongs to. Inside a component, one padding and gap set (e.g. 20 / 16 / 8) for every instance; labels align left, values right. Chips, badges and buttons hug their label and never stretch to fill a row; re-measure after a label changes. Logos and action groups hug too; centre a menu between them with space-between and a centre pin, never fixed widths or fill slots.

**Hierarchy.** One focal element per viewport, then a clear second, then a calm rest. Each level differs from the next by at least two of size, weight, colour and space. Reading order follows size order. One primary action per viewport.

**Colour.** Choose the brand hue for the category, audience and culture: follow the category's colour or break it on purpose. Lightness and saturation set mood as much as hue. Roles, not hues (ground, surface, ink, muted, line), each from one tonal scale per hue. Neutrals dominate; the primary carries brand and actions; a secondary (its own hue and scale, next to the primary or softened) marks one meaning at component scale (a card, a chip, a marked day): never section grounds or unseen dots. One hue alone is a stated choice. Status colours (paid, late, error) stay apart from brand hues. Neutrals lean toward the brand hue unless technical. A surface separates from its ground: lighter plus a shadow on light grounds, a lighter tone on dark ones. At most three accents, each repeated and meaning one thing.

**Accessibility.** Text contrast ≥ 4.5:1 (≥ 3:1 at 24 px+ or 18.66 px bold) against what is really behind it. Targets ≥ 44 px high. Colour is never the only signal: a status also has a word or icon.

**States and icons** (product UI). Interactive elements show default, hover, focus, selected and unavailable from the same tokens. One icon family, one weight; filled only for an active state.

Audit before rendering: every size, gap and radius comes from the scales.
