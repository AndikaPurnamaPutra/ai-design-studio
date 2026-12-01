# House style
Load when: always, unless the user fixes another style; adapt it to the brand, never copy a past layout.

Our own signature, proven on ATELIER v5 (page `4352:4862`). Seven rules:

1. **One serif word per headline.** Set the headline in a grotesque, Regular weight, then one key word as a run in an italic serif (Instrument Serif Italic, about 1.1–1.15× the headline size, tracking −1 to −2). Once per headline, never in body text.
2. **Regular display, tight tracking, big jumps.** Display 96–110 px, section headings 64 px, statements 48 px, all −3 to −5 %. Then drop straight to 20–28 px titles and 13 px meta. Medium only for the logo, buttons and labels.
3. **A numbered index column.** Every section opens with "01 — Studio"-style labels (10 px Medium, tracking 14, upper case, accent) in a fixed left column of three grid columns; content starts at x 385 in every section.
4. **Photos are plates.** Radius 0–4, captions below the image (a serif-italic name, then muted place and year) and a quiet "Fig. 0n" at the right. No text on photos unless a scrim is required.
5. **Hairlines instead of cards.** Lists, principles, projects and notes are ledgers with 1 px top strokes at 14–18 % ink opacity. On dark bands, paper at 18 %. No shadows or filled cards.
6. **Compression and release.** Alternate photo-led and type-only sections, add one full-bleed dark band as the page's peak, and end with an oversized wordmark (500 px or more) cropped by the frame. Section padding is 120–150 px; vary it by section.
7. **Accent discipline.** The accent colours only labels and arrows, at most two placements per viewport. Primary buttons are ink pills; secondary actions are text links with a 1 px rule and an arrow icon.

Every root gets the wide layout guide `grid: {columns: 12, gutter: 20, margin: 40}` (columns 95). The index column is 345 (three columns + gutter); content starts at x 385.

Copy is human and specific: places, years, counts and materials, never generic claims. Use `variables` for multi-section pages so the palette stays editable as a system. Use `figmaComponents` only when the user asks for native components.
