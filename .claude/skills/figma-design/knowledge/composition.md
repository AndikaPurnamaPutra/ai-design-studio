# Composition
Load when: always, before choosing a skeleton.

**Grid per page.** Choose columns, gutter and margin for this page from its content and hero; no preset is the default. Put it on the root as `grid`, use whole-pixel columns, and start every block on a column. Every section of the page shares it; only full-bleed photos and grounds leave it.

**Start from the content, not a template.** Order sections by the visitor's questions (what is it, is it good, why trust it, what do I do). One message per section; a section that answers nothing new is cut. A new brand gets a new skeleton: a page that is the previous project with new colours fails.

**No default boxes.** Group with space, alignment, hairlines and type before reaching for a card. A card is for a real affordance (a clickable item, a surface over a photo). Equal rows of rounded cards are the clearest sign of generic AI design.

**Asymmetry with purpose.** Uneven splits (5/7, 4/8, an offset start) over equal halves, unless the idea is duality. Decide what is seen first, second, third, and give the first one size, contrast or isolation — not all three to several things.

**Rhythm.** Alternate dense and quiet, bleed and inset, photo-led and type-led. Neighbouring sections never share a structure. Later sections are not heroes: a section heading, not a display, and content leads.

**Balance.** Neither empty nor busy: one focal subject, one calm field for text, the rest spread so no dead zone is larger than a quarter of the frame. Keep one large quiet area per viewport.

**One signature.** Each page earns one memorable move that comes from the subject itself (its material, gesture, numbers or place), plus at most one deliberate overlap per viewport. Effects that do not serve the idea are removed.

**Product fragments.** Pieces of the product around a hero show realistic data that proves the job (names, amounts, times, statuses, totals that add up), not tiles of decorative icons. A physical object (folder, note, receipt) keeps its real silhouette in one material; extra layers that explain it are noise. Borrow a reference's object only with a meaning for this product: every fragment must answer "what does this do for me?" (an empty folder or a generic checkbox answers nothing). Objects that touch share one visual language and one is clearly smaller: a tile on a note pairs, a dense UI card on a note collides.

**Copy is design.** Real copy in the brand's voice, written before the layout; see the copy module. No lorem ipsum.

**Build natively.** Auto Layout flow; gap and pad for distance, per-side strokes for rules, wrap for tag rows, `maxWidth` for measure. No spacer stacks. Position a node absolutely only when it must cross an edge.
