# Typography and hierarchy
Load when: choosing faces, scale or text roles.

Pairing
- Contrast on one axis only: structure (serif/sans), era or width. Two families maximum; one family with weight contrast is often stronger.
- Display serif + grotesque: editorial, luxury. Grotesque + mono: technical. Geometric or wide sans alone: contemporary, loud.
- Check exact family and style pairs with get_available_fonts checks. Prefer a fallback you chose over a silent substitution.

Scale (multiply from body size)
- Quiet 1.25, balanced 1.333, loud 1.5–1.618. Loud display may jump two steps.
- Body 16–19 px with line height 1.5–1.65×. Labels 11–13 px. Display line height 0.9–1.05× of size; never let ascenders collide.
- Measure 45–75 characters: give body text a fixed width near fontSize × 30 (17 px → about 510 px).

Roles: display, heading, body, label, caption, action. Define each once as a style alias and reuse it. Override inline only for deliberate exceptions.

Hierarchy: one dominant element per viewport, then two supporting levels. Separate levels by at least two of size, weight, colour and space.

Tracking and case: small uppercase labels track +8–14 %; display above 64 px tightens −1 to −3 %; wordmarks above 200 px −4 %; body stays at 0.

Weight and contrast (restraint): set display, headlines and big numerals in Regular (or Light) with −4 to −5 % tracking; keep Medium for the logo, buttons and 10–12 px labels. Jump scales: pair 60–80 px with 10–13 px captions and skip the middle sizes; an all-Medium page reads machine-made.

Wordmark hero (studied from a premium reference): one neo-grotesque (Inter, Satoshi, Switzer) at 350–420 px spanning margin to margin at 1440, baseline near the hero's bottom edge; logo 24 px medium, nav 16 px regular with 28 px gaps, 20 px outer margins, a 40 % white hairline under the nav. Set capitals with case, not typed capitals, so copy stays editable. Align left by default; centre only short ceremonial lines; avoid justified web text.

Sizing: hug-width text is single-line unless it contains line breaks. Give paragraphs a width (or fill with maxWidth for measure) and let height hug; fix text height only to align vertically inside a box. Mixed runs: change one or two properties for emphasis (an italic or contrasting face, a colour, an underline for a link) inside one sentence; keep one paragraph style per text layer and never mix more than two faces.
