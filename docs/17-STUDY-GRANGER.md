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
