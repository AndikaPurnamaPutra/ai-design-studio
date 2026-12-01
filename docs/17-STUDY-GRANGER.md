# Study: Granger hero (craft benchmark)

Source: the user's Figma file `hBpSvPyrJeV7IOPG0jGiAw`, node `312:7846` ("Granger Website", 1440×6562). It was read-only through the Figma MCP and is a private study, not for publication. The duplicate is root `4332:3420`, made with the local renderer.

## Exact hero values (1440 × 901)

| Element | Value |
| --- | --- |
| Background | One Unsplash photo (`UG5uzT7HEbU`, by ahmed), 1024×683 export placed stretched to 1922×901 at (0,0), anchored to the bottom. Ball, long shadow, blue court and orange line are all in the photo. |
| Wordmark | Suisse Intl Regular 393 px, tracking −4 % (−15.72 px), white, at (20, 441), 1390×455 |
| Ball over wordmark | Same photo repeated in a 592 px circular clip at (753, 179), layered after the text |
| Headline group | (180, 279), width 332, gap 12: 40/48 px, then a 32 px #FF9900 circle (crown icon 16 px) and 16/26 px subline |
| Logo | Suisse Intl Medium 24 px, tracking +1 %, at (20, 22) |
| Nav links | 16 px regular, 28 px gaps, from (180, 26); "New" badge #FF4C00, 12 px, padding 2/6, radius 30 |
| Divider | 1400×1 at (20, 71), white 40 % |
| Sub bar | 16/24 px uppercase at y 91: "custom wellness" at x 20, "get in touch" at x 1308 (underlined) |
| Toggle | 78×40 pill, white 20 % with a 4 px background blur; white 36 px knob on the right |

## Lessons

1. **One photo carries the hero.** Assembling shapes reads as AI-made; a real photo with object, shadow and context does not.
2. **The type is extreme and exact.** A neo-grotesque at ~27 % of the frame width, tracking −4 %, runs from margin to margin. Small text is plain 16 px.
3. **Small, precise details** read as human craft: 20 px margins, a 40 % hairline, a glass toggle, tiny badges.
4. **Measure, don't guess.** Original values (393 px, −4 %, gap 28) beat estimates from screenshots by a wide margin.

## Gaps found in the renderer

- **Font size:** a 256 px cap blocked the wordmark. It is now 640 px.
- **No SVG icons:** the crown and sun/moon are approximated with characters.
- **No background blur, drop shadow or stretch-fill:** the stretched photo was pre-rendered at 1922×901 instead.
- **Fonts:** Suisse Intl is commercial. Inter is the substitute; it is slightly wider, so the final "r" clips at the right edge.

## The Benefit section (duplicate root `4333:3474`)

Section top = page y 901; the original coordinates were shifted by −901. Page ground #F4F5FC.

| Element | Value |
| --- | --- |
| Eyebrow | 10 px dot #3EA9D0 + "THE BENEFIT", 20/26 px uppercase, gap 8, at (60, 100) |
| Headline | Suisse Intl Book 60/68 px, words placed separately: "Explore" (60, 146), "our" (386, 146), "flexible of activity." (60, 214) |
| Inline image | 90×50 pill clip at (284, 158) showing the clay-court photo; 51 px circle at (320, 143) with a stretched tennis-ball crop, overlapping the pill's top-right |
| Chips | White pills, radius 60, padding 10/16, 20 px icon + 20 px text, gap 8, at (60, 314) |
| Accordion | White 500×148 card, radius 20; title 24 px, body 20/28 #525A63; closed row "Sport Pacakge" (sic) below |
| Panel | White 808×600, radius 40, at (612, 100); photo card 320×480, radius 40, at (1040, 160) |
| Panel text | "EST — 1997" 20/28 uppercase with an orange icon; body 20/28 #525A63, width 288; title 40 px; black "Join Now!" button 288×50, radius 60 |
| Stat card | White top 182×112 (radius 30 top); "86%" 32 px; "Member" chip #F4F6FB; bottom bar white 30 % with a #3EA9D0 120 px fill and a "Boost" label |

Remaining gaps: vector icons (BowlFood, TShirt, VinylRecord, Gift, Lightning, Plus/Minus) are approximated with characters, and the orange EST icon is missing. Inter is wider than Suisse Intl, so two paragraphs wrap one line longer.

## Icons verified in Figma Desktop (hero v8 `4334:3523`, Benefit v2 `4334:3553`)

Phosphor icons now replace the character stand-ins: crown-simple, moon, sun-dim, bowl-food, t-shirt, minus, plus, vinyl-record (orange #FF4C00), arrow-right, gift and lightning (fill). They render as native, recoloured vectors. A −1 % tracking on 20 px body text brings Inter's line breaks in line with Suisse Intl.

## The Program section (duplicate root `4334:3610`)

Section top = page y 1661: a white 1400×822 panel at (20, 40), radius 40, on the #F4F5FC ground.

| Element | Value |
| --- | --- |
| Chips | #F4F6FB pills, padding 10/16, Phosphor dribbble-logo and trophy icons, 20 px text, at (80, 100) |
| Headline | 60/68 px in three placed parts. The inline pill (120×50) shows the hero court crop, with a basketball cut-out (59×63) rising above it. |
| Counter | "01" 100 px, "/8" 32 px #B3B6BB, "Upcoming Event" 20/26 px #525A63 |
| Arrows | 80 px circles at the bottom left: white with a light stroke and arrow-left; #FF4C00 with a white arrow-right |
| Coach card | Black 453 px square, radius 40. Copy at 40/50 px white, words placed around three overlapping 44 px avatars (−18 px overlap) and a clover icon. Broadcast icon + "Live" and an outlined "granger.com" pill at the bottom. |
| Photo card | Green-court photo (stretched to square), radius 40. Glass "Sportcenter" chip; glass stat card 128×129 with a tennis-ball icon, "2.88k Membership"; small avatars + "1.20k Membership"; "Chemistry Sports Partner" 42/48 px; map-pin + "NEW YORK, US" tracked +10 % |

Remaining gaps: no background blur (glass reads flatter and "Membership" loses contrast over the photo), no gradient scrim on the photo card, and the right-hand paragraph wraps to three lines in Inter.

## Glass and scrim verified in Figma Desktop (Program v2 `4335:3684`)

The "Sportcenter" chip and the "2.88k" stat card use white `fillOpacity: 0.25` with `blur: 9.5`; the photo behind reads as frosted while the text stays fully opaque. A gradient rect scrim (transparent → 20 % black) sits over the green-court photo. The right-hand paragraph now wraps in two lines (width 370, tracking −1.5 %).

## Activity tracking section (duplicate root `4335:3760`)

Section top = page y 2583; frame 1440×880.

| Element | Value |
| --- | --- |
| Left photo | Hoop photo 691×800, radius 40, under a black 17 % glass layer with blur 5 |
| Activity card | White 445×434, radius 30: fire icon in a 50 px outlined circle, "Activity" 22 px; orange "87%" badge; "2.780" 52 px + "Cal" 20 px #9BA6B6; caption 14 px; chart; three stats (dot + 16 px label, 32 px value + "Cal") |
| Chart | Dotted grid with a grey line and an orange highlighted segment, plus a 1 px marker and a 22 px orange dot with a white ring. Exported from Figma as one transparent image, because the Blueprint has no vector paths. |
| Right column | "FEATURED FEATURES"; 60/70 px headline with an inline player pill and a Wilson ball cut-out; three 100 px white icon circles + an orange "8+" badge; "Record — …" 24/34 px #525A63 and "WITH GPT 4.0"; 140 px orange arrow-up-right button; right-aligned "EXPLORE MORE" |
| Player card | 298×298 (top radius 40) with an 18 % dim, "2025" dot label, white "View More" pill with sneaker-move icon, "COMMING SOON" (sic), and a bottom bar (white 217 px + glass) with a lightning icon and "Mood Boost" |

Findings: data charts need native vector or chart support. Real sections can exceed the 6-images-per-design budget (this one needed 7; the chart layers were merged into one image to fit).

## Current Events section (duplicate root `4335:3891`)

Section top = page y 3483: a black 1400×967 panel, radius 40.

| Element | Value |
| --- | --- |
| Headline | 60 px white in placed parts from x 457: inline court pill + basketball cut-out after "To win over", a 60 px green leaf icon after "consumers with" |
| Event list | 1280 px wide at (80, 380); rows 32/42 px white with padding 32 and an arrow-up-right icon; rules #484848 under rows 3–4 |
| Highlight row | #FF4C00, radius 24, padding 32: title + three outlined chips (white 50 % stroke ≈ #FFA680 on orange) with lightning, potted-plant and vinyl-record icons; white 56 px circle with a black arrow |
| Photo | 376×424, radius 40, rotated 5° counter-clockwise (bounding box 411.5×455.2 at (800, 361)), overlapping the list. Corners and rotation were baked into a transparent PNG because the Blueprint has no rotation. |

System gaps found here: node rotation, and component overrides that cannot change nested text (four list rows had to be written out instead of instances).

## Testimonials section (duplicate root `4335:3943`)

Section top = page y 4540; frame 1440×992.

| Element | Value |
| --- | --- |
| Backdrop | A giant "®" mark in #E9ECF5 bleeding off the left edge, behind the cards |
| Headline | 60/68 px: "What" + player pill with a tennis-ball cut-out + "people are" / "honestly saying right now"; right-aligned white chips "Testimonial" (dot) and "Customer Says" (chats-circle) |
| Quote card | White 700×690, radius 40: "1/20" counter (grey "/20") with a #D2D6DA rule; quote 32/42 px, width 539; four filled stars + a half star in #FF9900 and "4.5"; author 32/42 px + 20 px #525A63 role; overlapping pager (white 60 px ring #D1D6DD under a #FF4C00 circle with arrow-right) |
| Session card | Photo 700×690, radius 40: white chips (medal, gift), "APR — MAY 2025", "Single Session" Medium 70/90 px, subtitle 24 px, white "$99 / Session" pill (h 60), 112 px white arrow-up-right circle, "FULL GAME" dot label |

No new system gaps: icons, glass-free white chips and the stacked pager were all expressible.

## Footer (duplicate root `4336:4006`)

Section top = page y 5562; frame 1440×1000.

| Element | Value |
| --- | --- |
| Layering | White base 1400×928 (radius 40) → black "Granger" 393 px wordmark at y 444 → white top card 1400×605 (top radius 40) that hides the wordmark's upper half, so only its lower half shows at the bottom |
| Top row | 230×286 photo card (radius 40, 10 % dim) with "NEW EXPERIENCE", "Explore More" 40/42 px and a 64 px white arrow; 60/68 px headline (width 640); outlined chips (#E6E6E6) with coloured icons: person-simple-bike green, lightning orange, medal blue; two link columns (gap 60) with 12 px arrow-up-right; 126 px orange badge with a dotted mark |
| Info rows | Offices, email and credit at y 446; #E5E5E5 rule at y 570; "Privacy Policy" / "EST — 2018" / "Terms & Conditions" at y 594 |
| Bottom | #F4F6FB chips (lightning, cookie) and "©2025 All Right Reserved" |

Only difference: Inter is wider, so the third perk chip wraps to a second line.

## Outcome

All seven sections were duplicated at roughly 95–97 % visual fidelity, using the original photos, Phosphor icons, glass, gradients and measured values. The remaining gaps are the font (Suisse Intl is commercial) and four renderer limits:

1. Vector paths and charts.
2. Rotation.
3. Component overrides of nested text.
4. The 6-images-per-design budget.

## System lessons (second pass, whole page)

The section-by-section values above show *what* Granger is. A second read of the whole page shows *why* it holds together. These rules are now the `sport` style module (`skills/figma-design/knowledge/styles/sport.md`), which loads for sport, fitness, consumer-app and product briefs.

1. **Page system:** every section is a 1400-wide rounded panel (radius 40) on a cool near-white ground with 20 px margins. Panel types rotate, one black panel is the peak about 60 % down the page, and the footer repeats the hero wordmark.
2. **One family, big jumps:** Regular almost everywhere, with a scale of 393 / 100 / 60 / 40 / 32 / 20 / 16. Body copy is a grey (#525A63), never black.
3. **A repeated motif:** each heading holds one inline photo pill with a cut-out object breaking out of it. Repeating it in every section turns it into a system instead of a trick.
4. **Fixed micro-systems:**
   - eyebrows: a dot and an upper-case label;
   - a radius scale: 60 / 40 / 30 / 24 / 20;
   - chips: 10/16 padding with a 20 px icon and text;
   - circular arrow buttons as the CTA language.
5. **Dense is right for this kind of brand:** counters, stats with units, avatar stacks and glass chips all carry real data.
6. **One overlap per section:** for example, the ball over the wordmark or a rotated photo over a list.

## Craft lessons (third pass, side-by-side with RUTE)

Comparing our RUTE page with Granger section by section showed eight craft gaps, now the `craft` knowledge module (`skills/figma-design/knowledge/craft.md`):

1. Layer cards instead of lining them up.
2. Anchor small elements to the section's corners.
3. Give cards four to six parts.
4. Mix three or four element types per section.
5. Put objects inside sentences.
6. Take colour from saturated photography.
7. Give every number a unit and context.
8. Keep typographic details small and exact.

The RUTE Routes section re-rendered with these rules (root `4355:6809`) reads much closer to the reference. The remaining gap is cut-out objects for inline pills, which needs assets with transparent backgrounds.
