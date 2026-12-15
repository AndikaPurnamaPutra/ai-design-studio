# Changelog

User-facing changes to the plugin, MCP tools, skill and libraries. Newest first. Every change that affects setup, tools or behaviour must add an entry here and update [README.md](README.md) and [docs/TUTORIAL.md](docs/TUTORIAL.md) where relevant.

## 2026-12-15

### Changed (plugin)
- **Undo a hand-over, and a list of the frames you handed over.** After **Hand selection to AI**, the note names the frame (*Handed* `My hero` *to the AI*) with an **Undo** link, so a frame handed over by mistake can be taken back at once. A new **Handed to the AI** group lists every frame you handed over in this document, each with **×** to take it back. Taking back removes only what that hand-over added: the frame (and, for a page frame, the sections it shared) becomes read-only again, while frames the AI made stay editable and never appear in the list. The list is kept per document in plugin storage (at most 100 frames) and drops frames the AI no longer owns. New UI action `bridge-release` (only IDs from the list are honoured) and plugin-to-UI message `bridge-handed` (names only); the bridge protocol stays 12. Covered by a pure test of the hand-over record and a plugin test (hand over, refuse to release the AI's frame, Undo, then an edit to the frame is refused). Rebuild and reopen the plugin.
- **The panel names the frame the AI is working on.** While a command runs, the sentence says what it changes, taken from the command's own node IDs and never from the user's selection: *Revising layers in* `LADANG — Pricing`, *Adding a section below* `Tutorial — 04 Common problems`, *Redrawing* a replaced section. Clicking another frame meanwhile cannot be mistaken for the AI's target. Saving the selected image (`import_canvas_image`, used by both import tools) is the one command that uses the selection: the panel then says *Saving your selected image* with its name and asks to keep it selected. Each Activity row names its frame, and after a revision the done sentence says *The changes are on the canvas, in* the frame (only a new design is selected). The bridge state gains an optional `target` (`name`, `rel`); the protocol stays 12. Covered by a plugin test (an edit names its session frame while another layer is selected; the image import names the selection).
- **The panel shows what is selected on the canvas.** Above **Hand selection to AI**, under *Your selection*, the plugin names the selected frames (up to three, then "+n more"). So it is not mistaken for something the AI is working on, it says the AI only sees it after you hand it over, or that it was already handed over and the AI can edit it, or why the selection cannot be handed over (for example, select the outer frame, not a layer inside it). The button is enabled only for a selection that can be handed over. The plugin reads only the names of the selection when it changes; nothing is sent to the AI. New plugin-to-UI message `bridge-selection` (bounded: three names of 80 characters); the bridge protocol stays 12. The example requests are shorter so each chip stays on one line. Covered by a schema test and headless-Chrome renders; rebuild and reopen the plugin.
- **Plugin panel redesigned: minimal and calm.** One sentence at the top says what is happening (ready, with the page name; the task with seconds and a thin progress line; or done and selected). It moves without decoration: a breathing green dot when ready, the task name shimmering while the AI works, a check that pops in when a design lands. The page name is a small chip; one quiet line gives the frames the AI may edit and the auto-reconnect time. **Activity** is a timeline (green done, red failed with its reason, a pulsing dot for the running command) whose new entries slide in; until there is any activity, **Example requests** show as chips to copy. At the bottom, **Hand selection to AI** is a small pill button and **Disconnect** a quiet link (with confirmation). Pairing is one sentence, an underlined code field with a `n / 32` count, and a three-line "How to get a code" list with the request to copy. The cream and coral cards, the AI ⇄ Figma illustration and the 1-2-3 step row are gone; the FORMA developer demo moved into the help sheet. Light paper by default, dark when Figma is dark. Rebuild and reopen the plugin. Checked with typecheck, the full test suite and headless-Chrome renders at 320×560 in light and dark; not yet checked in Figma Desktop.
- **Pairing connects without a button.** The plugin already connected as soon as a full code was pasted, so the **Connect** button did nothing useful; it is gone. A complete code, pasted or typed, is checked at once, and the code field shows *Checking the code…* with a spinner. Before, a first pairing briefly showed the reconnect screen ("Your AI just restarted"), which was wrong. A rejected code stays selected with the reason below it, so the next paste replaces it, and the same rejected code is not sent twice.
- **The connected panel says what is shared.** A new **This session** card lists the file, the page, how many frames the AI may edit and until when the plugin reconnects by itself. Failed commands in **Just now** show their reason in plain words (for example, select exactly one image layer), the command-failed alert is labelled *The last command failed*, `import_canvas_image` has its own label, and handing frames over reports the count in the user's language (or that nothing was selected). While waiting for a closed AI client, the reconnect screen says so. The bridge state carries three new optional fields (`document`, `frames`, `until`); the protocol stays 12. Rebuild (`npm run build`) and reopen the plugin. Checked with typecheck, the full test suite and headless-Chrome renders of the pairing, checking, rejected and connected states in English and Indonesian; not yet checked in Figma Desktop.

### Added
- **`import_canvas_reference` tool: add a design reference from Figma.** Place a screenshot of a website you like on the connected page, select the image layer and ask the agent to import it as a reference. The image is saved in the private, git-ignored `design-library/inbox/` under a file named after the title (for example `Granger homepage hero.png`, so the index shows that title; unsafe characters are removed and a clash gets ` (2)`), the library is re-indexed, and the tool returns the reference ID with status `pending` and the next step (write the analysis). It takes only a short title: no path and no node ID. It reuses the plugin command of `import_canvas_image`, so the bridge protocol stays 12 and the Figma plugin needs no update; restart the AI client (**Developer: Reload Window**) so the MCP server lists the new tool. Importing the same image twice keeps one file and one ID. `scripts/design-library.mjs` now honours `DESIGN_LIBRARY=<dir>`, like `ASSET_LIBRARY` for photos. Covered by a mock-bridge test and verified in Figma Desktop on 2026-12-15 (a 1920×2400 image saved as `pending`; a second import reused the file).

### Changed
- **README reorganised for first-time readers.** It now follows the order a new user needs: what you need, five setup steps, everyday use (design, change, add a photo, add a reference, update), a table of common problems with their fixes, then how it works, the MCP tools (a one-line table plus details), what a Blueprint can draw, the libraries, the skill and development. Long paragraphs became lists; no setup step, tool or rule was dropped. The tutorial is unchanged.
- **Docs: updating after a change.** The update section now starts with asking the agent to run the commands, and `npm run build` no longer shows `FIGMA_PLUGIN_ID=…`, because the ID saved by `npm run plugin-id` is used automatically.
- **Docs: adding photos starts with the Figma import.** TUTORIAL section 7 now opens with the quick route (place the photo on the connected page, select the image layer, ask the agent to import it, about a minute), with the plugin's real error messages and their fixes, and keeps the folder route for many photos at once, with a one-line meaning for `prepare`, `index` and `pending` and the full list of fields `pending` checks (`category` was missing). The separate "Impor gambar dari canvas" section was merged into it. README describes both routes.
- **Docs: updating after a change.** TUTORIAL section 10 now says to close and reopen the plugin in Figma so it runs the new build, and no longer ends with "pair again": the plugin reconnects by itself, and pairing is needed only when the 12-hour token has expired or after Disconnect. The same correction is in README.

## 2026-12-14

### Added (later the same day)
- **Asset library: eight showcase renders** (category `showcase`; metadata only, the image files stay local), screenshots of pages the plugin drew, used on the AI Design Studio landing page: full Ladang and Lunas pages as long screenshots (`asset-24a26758c06c`, `asset-2776152e5a88`) and the Ladang, Lunas (two crops), Lentur, Rute and Vollé heroes (`asset-c752387326ef`, `asset-6931a6450f7c`, `asset-7fac618d7478`, `asset-708c431d8366`, `asset-4ba0529038e5`, `asset-dc26f2229df4`). Licence: own render; the photos inside keep their own licences (those inside Lentur, Rute and Vollé are still to be confirmed). The library now holds 113 images.

### Added
- **Asset library: eight coffee photos for Ladang** (Lummi, placed by the user; metadata only, the image files stay local): a cream espresso machine with blank warm-white space (`asset-c31598509907`, Ladang hero), hand picking roasted beans from a crate (`asset-135fd858584e`, Origin), beans in two portafilters seen from above (`asset-5e8fdc1760e4`, Brew), a steel and walnut espresso machine (`asset-3608775f1d9c`), an espresso stream from a bottomless portafilter (`asset-4604d3fd98eb`), hands over a roasting tub (`asset-927c8ee1b350`), a home brewing kit with an orange V60 (`asset-b69137970ea3`) and cupped hands holding beans on dark (`asset-ef3edb1ee182`). The library now holds 105 images.

## 2026-12-09

### Fixed (later the same day)
- **`edit_design` `order` moving a layer down.** Figma's `insertChild` counts the index with the layer still in its old place, so a move to a later position landed one place short (found in Figma Desktop: moving Pricing from first back to second left it first). Moves and their undo now land on the requested position. The test mock now follows Figma's behaviour, and the tests move a layer down as well as up. Also seen in Figma Desktop: a stroke on a hugging Auto Layout frame can count in its size (a 2 px inside stroke made a 276 px button 280 px).

### Added (later the same day)
- **New `colour` knowledge module.** Every colour rule moved out of `foundations` into `knowledge/colour.md`, loaded always, so the rules read as full sentences again and the module has room for later lessons (foundations had been squeezed to 3048 of 3072 bytes). Nothing was dropped: brand hue for category, audience and culture; a living primary with deep and glint partners, used in full on one or two blocks; roles from tonal scales; primary and secondary; status colours; surfaces; at most three accents. New: an audit that names every colour's role and scale step before rendering. `foundations` keeps a pointer, and `get_design_guidelines` now serves seven modules. To fit the router row, two phrases in SKILL.md were shortened.
- **Skill process: show taste choices as a study board.** When a choice is a matter of taste the brief does not settle (a hue, a typeface pairing, density, a mood), the agent renders one small study board beside the page, named "Study — <question>", with two to four labelled options drawn on the real content, says which it recommends and why, and lets the user pick before building. Taste choices are never offered as text only. Learned on Lunas, where three rounds of colour options in text did not land and a green study board settled the choice at once.
- **Skill process: a whole-page review.** On a page of two or more sections, every new or rebuilt section is followed by a preview of the whole page container, checked as one piece before the user asks: dark and light grounds alternate with at least one dark band, no two neighbouring sections share a skeleton or split direction, no device appears twice, at least one block carries the primary in full, section headings share one style, and names and numbers agree. Up to three findings are fixed in place, worst first; the rest are named in the report. Learned on Lunas, where a page review the user asked for found three real problems, among them four sections sharing one split layout; the dull, button-only primary was found only later, by the user.
- **`edit_design`: layout, order, radius, stroke and icon colour.** Five new typed operations, so small revisions no longer need a whole section rebuilt: `layout` (Auto Layout `gap`, `pad` as one value or `[top, right, bottom, left]`, `align`, `justify`), `order` (move a layer to `index` among its siblings), `radius` (one value or four corners), `stroke` (`color`, `opacity`, `weight` as one value or four sides, `align`; weight 0 removes it) and `recolor` (every vector shape of an icon or vector group, refused on layers that hold text or a photo). They are validated before anything changes and undone with the rest of the batch when one edit fails. `inspect_design` now also reports align, justify, per-corner radius and strokes.
- **`get_blueprint` tool and stored blueprints.** `create_design` keeps the blueprint it was given on the new root as plugin data, and each `edit_design` batch adds its edits to a log on the nearest section (the last 100, with each layer's name path). `get_blueprint` returns both for a section or any layer inside it, so a rebuild with `replace` starts from the real state instead of the conversation. Hand edits in Figma are not logged; without plugin storage the design still renders, with a warning.
- **Bridge protocol 12.** After updating, run `npm run build`, reload the plugin in Figma and restart the AI client (in VS Code: **Developer: Reload Window**); the new client stops the older bridge by itself.

### Added
- **`foundations`: a living primary.** A primary with grey in it reads dull; prefer a pure, deep hue that still carries white text, with a near-black deep and a light glint of the same hue, and use it in full on one or two blocks rather than only on buttons. Learned on Lunas: #17804A (70 % saturation) felt ordinary; bright leaf, spring and jade greens were rejected; the user chose emerald #00804B with deep #00301C and glint #5CE3A2. The page now has a night-dark Before section, an emerald closing CTA card with a butter button, and a deep footer. Two sentences on hugging and the secondary colour were shortened to keep the module within its size, without dropping a rule.
- **Lunas page review.** The Before heading lost its photo pill; Pricing was flipped (calendar left, text right, 72 px gap) so four sections no longer share one layout; the grey second heading line stays only where it means something; steps 01 and 03 in How it works gained one-line details.
- **`imagery`: a photo must read at its size.** A photo too small to show its subject, such as a pill inside a heading, is cut and the line set in type; if one stays, it sits by the word it shows and is cap height, never the full line height, so descenders from the line above stay clear. Learned from the Lunas Before heading: a 56 px receipts pill touched the "y" of "Every", could not be read as receipts and sat before "the day" instead of "by hand"; it was removed and the heading is now type only.
- **`composition`: one device per page.** Before sketching a section, list the device every other section already owns (a clock, a notification, a photo with a floating card, a receipt) and pick one no other section uses, or none. Learned on the Lunas "Our promise" section: a lock-screen version repeated the closing CTA's clock and notification, so it became calm typography instead (a two-line heading and a 2×2 set of promises under hairlines, with light line icons).
- **`composition`: balance split halves.** In a two-sided row, the shorter half is centred on the taller one; top-aligned halves of unequal height look high on one side and low on the other. Learned from the same section. To stay within the module size, the icon-style and native-build sentences were shortened and one example about borrowed reference objects was cut, without dropping a rule.
- **Lunas page, all sections reviewed.** How it works uses a bright bakery shop-front photo (Kraków, CC BY-SA 4.0, credited in the footer's legal row) with the invoice card at its lower left; the closing CTA's numbers now match the Before section; the footer's WhatsApp line is a white pill with a green logo and support hours. Three photos were added to the asset library (two unused).
- **`foundations`: a colour system, not a nice hue.** Every role (ground, surface, ink, muted, line, accent) comes from one tonal scale per hue, with no invented hex values. Neutrals dominate, the primary carries the brand and actions, and a named secondary colour (its own hue and scale, next to the primary or softened) marks one meaning at component scale (a card, a chip, a marked day): never section grounds, and never so little that it goes unseen. A page in one hue alone is a stated choice, never a default. Learned on Lunas: a first draft filled the 30 % share with brand tints, so the page had no secondary colour; butter yellow as whole-section grounds then looked odd, and two tiny spots were not seen at all; it now marks what still needs attention at card scale (the hero sticky note, a yellow "Still owed" card beside the green "Today's profit" card, the reminder day and a "Free until 30 March" chip in the pricing calendar). Status colours (paid, late, error) are their own family, apart from the brand hue. On dark grounds a surface separates by a lighter tone, not only a shadow. Principles studied from Uxcel's MIT-licensed `ux-color` skill and rewritten in our own words; the brand-hue sentence and two spacing sentences were shortened to keep the module within its size, without dropping a rule.
- **`critique`: refine a favourite by subtraction.** When the user prefers the calmer of several options, develop it by clarifying or removing; added data, gradients, second actions, device frames and icons spoil it. Learned from the Lunas closing CTA: a mint card with a tonal 9:40 clock and one profit notification beat a richer version (opened notification with a sales and costs breakdown, gradient, WhatsApp link), a phone mockup and a lock-icon version. To stay within the module size, three sentences were shortened without changing their rules.
- **`critique`: callouts are anchored.** A callout touches what it explains, or becomes the component's own key. Learned from the Lunas pricing calendar, where a floating payment tag and a WhatsApp notice left the reader guessing which days they meant; they are now a key-dates footer inside the calendar card, each with the same marker as its day.
- **`composition`: fragments follow the real component.** A product fragment is drawn from the real component's anatomy, for example a date-range picker's continuous band with start and end marks, not a grid of equal tiles. Learned from the Lunas pricing calendar: 31 equal mint boxes read as beginner UI; it is now a white calendar card (March 2027) with a free-month range band, a start circle, a reminder dot, an outlined payment day, faded next-month days, a WhatsApp reminder and a payment tag. Three redundant phrases were cut to keep the module within its size.
- **`critique`: the glance test.** In five seconds a stranger can say what a section offers and what to do. A static frame shows outcomes rather than controls to operate: write the yearly price instead of hiding it behind a toggle. Learned from the Lunas pricing section, where a Monthly/Yearly toggle, an unexplained "everything in it" and a without/with table with arrows needed decoding; it now shows the price, what you get, and a three-step timeline of how paying works.

## 2026-12-08

### Added (later the same day)
- **`critique`: equal columns read ordinary.** Equal columns of icon, title and text read as a generic feature grid; vary the scale and give each claim a concrete fragment (a big number, a message, a notice). Learned when the Lunas "Our promise" section in three equal hairline columns was "too ordinary"; it is now three tiles of different widths: a price list ending in a large Rp 0, a market photo with a backup notice, and a green WhatsApp support chat.
- **`critique`: calm metaphor objects.** A metaphor object such as a receipt or a ticket speaks the page's visual language: straight, in its type and hairlines rather than a separate card, with no stamps, tilts or torn edges, and never the only proof on its section. Learned from the Lunas "Our promise" section, where a tilted monospace receipt with a stamp on a dark green ground felt odd and thin; after a second miss (a white card with dashes and a wide gap), the receipt is now a typographic list with hairlines on a light ground, one gutter from four service guarantees.
- **`foundations`: one role, one size per page.** Every section heading shares one style; only the hero's h1 is larger, and items inside a section (a step list, card titles) stay below it. Learned when the Lunas "How it works" heading was 28 px next to a 48 px "Before Lunas" heading. To stay within the module size, a few redundant phrases were cut.
- **`critique`: alignment follows the layout.** Text is centred only in a centred single column. In a split layout, each column aligns to its outer edge, so text, hairlines and the image share one line, and details hang under the title, not under the index. Learned from the Lunas "How it works" section, where a centred list sat beside a photo.
- **`copy`: agreeing is not repeating.** Each section adds new information; the same figures are never restated section after section. Learned when the Lunas hero, "Before Lunas" and "How it works" all showed Rp 606,000, 15 items and 2 debtors, and the page felt like one section three times.
- **Asset library: bookkeeping by hand** (`asset-490f570ed165`, "Accountant. Free public domain CC0" from rawpixel via Openverse, CC0 1.0, 1024 px): a hand with a pencil over receipts, a spiral notebook and a calculator. Used in the Lunas "Before Lunas" section.
- **`critique` and `composition`: meaning before polish.** The critique now points at each element and asks what it means to a stranger. An unlabelled time, an index or a panel whose link to the text is unstated is labelled or cut. Section order adds "why do I need it" after the hero, before "how does it work". Learned from the Lunas "How it works" section, where the step times and the step panel needed explaining.
- **`composition`: icon style follows the need.** Icons do not have to be realistic. Line or solid vectors (Phosphor, Simple Icons brand logos) suit a clean UI or product voice; a crafted 3D or colour set suits a playful or illustrative hero. The choice is made per design and per spot: icons side by side share a language, but a page may mix styles (a solid brand logo in a chip, line icons in tiles). This replaces the earlier rule that hero tiles always need a crafted set.
- **Brand logos as native vectors.** Icons take a new weight, `brand`, that resolves a [Simple Icons](https://simpleicons.org) slug (3,477 logos, CC0, bundled as `simple-icons`) to a one-colour vector recoloured from the palette, for example `whatsapp`. Unknown slugs fail with suggestions. The logos stay trademarks: use them only for a real integration. In the Lunas heroes, the WhatsApp PNG is replaced by this vector. Bridge protocol 11, because icon commands changed: run `npm install` and `npm run build`, reload the AI client (it replaces the older bridge by itself), then reopen the plugin and pair again if it asks.
- **Optional icon search servers.** Better Icons (Iconify), universal-icons and lucide-icons can be registered as extra MCP servers in Claude Code, with pinned versions (all three servers are MIT). The skill uses them only when needed:
  - Phosphor stays the default for UI glyphs;
  - Better Icons for coloured sets and brand logos;
  - universal-icons to compare sets;
  - lucide-icons when the product's code uses Lucide.

  Their SVG never enters a Blueprint: a chosen icon becomes a licensed PNG asset. They need the internet and are not part of the repository. Setup is in the README and tutorial.
- **`foundations`: logos hug, menus are pinned to the centre.** A logo or action group hugs its content, and no frame is wider than what it holds. To centre a menu between them, the navbar uses space-between and the menu is placed in the centre with a centre constraint, never fixed widths or empty fill slots. In the Lunas hero, the brand group was a fixed 280 px; it now hugs (109 px).
- **`critique`: remove what does not fit.** If a criticised element still does not fit after one change of asset, remove it and rebalance the rest instead of trying more replacements. In the Lunas hero, the green app-icon tile above the headline was removed and the text block moved up 56 px to stay centred in the panel.
- **Asset library: indoor market photo** (`asset-f579ff4d5e77`, Lummi "The Vivid Indoor Community Market 1", placed by the user; licence to confirm), fetched from the canvas with the Figma MCP `download_assets` tool and used in the Lunas hero B photo row.
- **Asset library: two Fluent UI Color icons** (Microsoft, MIT, found with Better Icons): receipt `asset-d4effcbf75ed` and bell `asset-55c56bf9db28`, as transparent 512 px PNGs. They are being tried in the Lunas hero tiles in place of the Fluent Emoji 3D pair, which stays in the library.

### Fixed (later the same day)
- **A handed-over hero can be replaced whole.** "Hand selection to the AI" treated every vertical Auto Layout frame whose children were all frames as a page container. A hero with a navbar and a panel therefore counted as a page, and `create_design` `replace` refused it. Now only a transparent frame with no padding counts as a page. Handing a frame over again clears an old page mark. Rebuild, reload the plugin and hand the frame over once more.
- **Text edits keep a two-colour headline intact** (`edit_design` `text`). Replacing the text of a layer with mixed styles used to give the whole layer the first character's style, so a grey second line turned black. Now each line keeps the colour, font and size that started the same line before; extra lines repeat the last line's style. Reload the plugin after `npm run build`.
- **`composition`: crafted icon assets.** Generic library glyphs read as AI in hero tiles. Use a crafted, licensed icon set in one style and official brand logos; small UI chips need no icon. In the Lunas hero, the tiles stay, but the Phosphor glyphs were replaced:
  - receipt and bell: Microsoft Fluent Emoji 3D (MIT);
  - WhatsApp: the official logo (Wikimedia Commons, public domain, trademarked);
  - the "Paid" chip: text only;
  - the logo mark: an "L" monogram.

  A stamp-based version was tried first and rejected.
- **`foundations`: choosing colour.** These rules were adapted, in our own words, from the MIT-licensed mike-coulbourn/claude-vibes `brand-color-psychology` skill:
  - the brand hue is chosen for the category, audience and market: know the category's usual colour, then follow it or break it on purpose, and check its meaning in the target culture;
  - lightness and saturation set the mood as much as hue;
  - colour is never the only signal, so a status also has a word or icon.

  Not adopted: its statistics, the archetype and industry colour tables (stereotypes that push towards generic palettes), colour-wheel schemes, the 60-30-10 rule (our accent rule is stricter) and print specifications.
- **`foundations`: chips hug their label.** Chips, badges and buttons hug their label, a chip never stretches to fill a row, and a changed label means re-measuring its container. In the Lunas hero, the "Paid" chip had stretched to 107 px with an empty green tail after the label changed; it is now 56 px and sits on the right. The buttons now read "Send an invoice" (176 px) instead of the longer "Send your first invoice".
- **`copy` module: proof, plain words, cutting, formats.** After reviewing the boraoztunc/skills `copywriting` and `copy-editing` skills (MIT; ideas rewritten in our own words, no text copied):
  - every claim needs real proof from the client; otherwise use a marked placeholder and ask, and never invent users, ratings or testimonials;
  - prefer plain words to idioms, above all for second-language readers;
  - each block says one thing, without filler or exclamation marks outside a character's voice;
  - copy that has to explain the interface means the layout needs fixing;
  - money, dates and times use one format.

  The module was tightened to stay under the 3 KB limit. Not adopted: headline formulas (they push towards template copy), the seven-pass editing loop, humour and rhetorical-question styles, and SEO. The Lunas headline now reads "before closing time." instead of "before you close up.", because "close up" also reads as "close-up".
- **`copy` module: translating.** Rewrite for the new reader instead of translating word for word; localise number and time formats, honorifics and typographic apostrophes; measure again, since labels grow. This comes from switching the Lunas hero to English.

### Fixed (later the same day)
- **The plugin no longer drops the session so often.** Two causes:
  - The plugin was built without a Figma plugin ID, so Figma did not keep `clientStorage`. Every time the plugin closed, it forgot the resume token and the AI-owned frames; the next run needed a new pairing code, and old frames read as `not owned`.
  - After a lost session, the plugin stopped trying to reconnect after a few minutes.

  Now:
  - `npm run plugin-id -- <id>` stores the ID once in the git-ignored `.figma-plugin-id`, and every build uses it (`FIGMA_PLUGIN_ID` still overrides it). The build warns when no ID is set.
  - The plugin checks whether its storage persists and shows a warning in the panel when it does not.
  - Reconnect keeps trying, with back-off up to 15 s, until the 12-hour resume token expires, and shows *Waiting for the AI client…*. The token's expiry is saved with it.

  Setup: see "Pasang ID plugin" in docs/TUTORIAL.md, then re-import `dist/manifest.json`. Frames made before the ID was set must be handed to the AI again with the plugin's **Hand selection to the AI** button (Indonesian UI: **Serahkan pilihan ke AI**).

### Added (later the same day)
- **`copy` knowledge module** (`get_design_guidelines`, `SKILL.md`, `critique`): copywriting principles from the Lunas hero copy exercise. The module asks for:
  - the reader's moment and words;
  - one promise per headline, with a two-part headline that completes one sentence;
  - a lede that first removes the pain;
  - specific nouns and numbers instead of stock claims;
  - a button that names the first step, with one line that answers the main doubt in local terms;
  - names, totals and counts that agree across the frame;
  - line widths estimated before rendering;
  - three headline angles, with two rejected for a stated reason.

  The module also covers exact, honest claims, one term per concept (two buttons that start the same action share one label) and second meanings. These three ideas were adapted, in our own words, after reviewing the MIT-licensed boraoztunc/skills copywriting skills; no text was copied. The skill loads the module always; the critique now reads the copy aloud as the reader. `get_design_guidelines` serves six modules. Run `node scripts/sync-skill.mjs` and restart the MCP server.

### Changed (later the same day)
- **Lessons from the first skill v2 training brief** (`SKILL.md`, `composition`, `foundations`): the Lunas SaaS hero was revised five times. Before a version was accepted, the user had flagged blurred components, uneven padding, random colour, decorative icon tiles and an over-built folder. The skill now says:
  - When the user hands over a reference section and asks for one like it, match its structure, scale, placement and restraint, and change only content and brand.
  - A surface must separate from its ground.
  - Every instance of a component uses one padding and gap set, with labels left and values right.
  - Use at most three accent colours, each repeated across elements and each meaning one thing.
  - Product fragments around a hero show realistic data that proves the job.
  - A physical object such as a folder keeps its real silhouette in one material.

  - A reference's object (folder, checkbox, tile) is borrowed only if it means something for this product: in the Lunas hero, an empty glass folder with a checkbox was replaced by an "unpaid customers" card with a WhatsApp reminder that answers the sticky note. That card then collided with the note (paper against dense UI, equal weight), so it became a small 3D bell tile with a "2" badge. The skill now says that touching objects share one visual language and one is clearly smaller.

  Run `node scripts/sync-skill.mjs` to update installed copies.

### Added
- **Drop shadows** (Blueprint `shadow`, renderer, `schema` guidance): stacks and rects accept `shadow: {color, opacity?, x?, y?, blur?, spread?}` (defaults 0.12, 0, 8, 24, 0) or an array of two, for a soft ambient shadow plus a tight contact shadow. They render as native Figma Drop shadow effects next to any background blur. Lifted app tiles, folders and notes in light SaaS heroes needed them. Restart the MCP server after updating.

### Changed
- **Skill rebuilt from first principles** (`SKILL.md`, all knowledge modules, `get_design_guidelines`): the skill had grown to about 50 KB in 25 files, mostly patches from single projects, and it taught layouts instead of judgement (the LENTUR test reused the VOLLÉ skeleton). It now has a short process (brief, the matching reference section, two or three different skeletons, critique before showing anything) and five modules: `foundations`, `composition`, `imagery`, `critique` and `rubric`, about 13 KB in all. The style modules (`style-editorial` … `style-sport`) and `brief`, `direction`, `typography`, `grid`, `color`, `rhythm`, `story`, `a11y`, `antipatterns`, `house-style`, `craft` and `interface` are removed from the MCP server; `composition` is now a real module instead of an alias of `grid`. Corrections enter the skill only when they hold for any brand; project-specific lessons stay in project notes. The old skill is kept in `archive/skill-v1/` and is not loaded. Run `node scripts/sync-skill.mjs` to update installed copies, and restart the MCP server.

## 2026-12-03

### Changed (later the same day)
- **Layout grid is a deterministic check, chosen per page** (`critique`, `grid`, `house-style`, blueprint reference): a LENTUR Classes version shipped without a layout guide, with blocks at x 480 and 800 that matched no column, and the user asked where the guide was. The critique checks now fail a root without a layout grid or with blocks that do not start on a column. The grid's columns, gutter and margin are chosen for each landing page from its brand and hero. The presets (such as 12 / 20 / 40) are starting points, and different projects need not share one. All sections of one page still use that page's grid.
- **Revisions update the page in place** (`critique`, `SKILL.md`): a structural revision now replaces the section in the page (`create_design` with `replace`) instead of adding a new root beside it. Separate frames are made only when the user asks for variants, and a designer's frame is never replaced.
- **Section grounds sampled from the hero photo** (`color`): a navy ground for the LENTUR Classes section did not appear anywhere in the hero photo and was rejected as out of tune. The agent now samples the hero photo (sky, ground, clothing, skin) and builds later section grounds and text colours from those samples, for example a pale tint of the subject's lime top as ground and the grass olive for muted text, and lists the hex values in the direction card.
- **Section gate before every render** (`critique`): the first LENTUR Classes section copied only the list from Momento's Categories and lost what made it rich (a large shaped photo, an overlapping action, a vertical label, a round accent), so the user rejected it. Before each section the agent now opens the matching reference section and lists those elements. It shows the user only renders that pass the deterministic checks.
- **Visible grid revised after LENTUR V9** (`grid`, `a11y`, `story`): numbered cell labels and crosshairs made the hero read as a wireframe, and a grid row crossing the subject looked like it cut her face. The grid rule now draws the lines under the cut-out, drops cell numbers and markers, uses a footer strip (address left, hours right) with content ending 24 px above it, and allows a row of facts only where the photo behind it is calm. `a11y` asks the agent to re-measure every text after each move and to keep overlays light (side ≤ 20 %, top vignette ≤ 30 %, bottom ≤ 15 %), putting opaque objects over busy areas and text over calm ones. `story` gains the hero principles shared by Momento, Daamai and Granger: one small item per corner, only the display and subject big plus one secondary object, 14 px body on the margin, and a compact action.
- **Recipes are principles, not templates** (`story`, `sport`, `antipatterns`): a from-scratch test page for a pilates studio (LENTUR) came out as the VOLLÉ page with new colours, fonts and copy (same navbar, hero, schedule table, dark ledger, three-photo pricing and marquee footer), and was rejected. The product-list, plans and footer recipes are now written as principles with VOLLÉ as one example. A new rule says every brand gets its own skeleton: before rendering, no section may share its layout with the previous project's page.
- **Picking the hero photo from a set** (`imagery`): the LENTUR heroes failed twice, first on a gym photo and then on a busy reformer-room photo cropped into a narrow column to copy Momento's split headline. The module now ranks a user's photos for the hero: the gesture says the brand, the whole gesture fits the crop, there is a calm field of at least a third of the frame, and the photo is at least 1440 px wide (otherwise ask for the original). It also forbids porting a reference trick the asset can't support (Momento's split needs a cut-out) and cropping a horizontal gesture into a column. Other paragraphs were tightened to stay under the module size limit.
- **Type audit before render** (`typography`): after the LENTUR hero, the user asked for more care with fonts, sizes and scale. The module now asks the agent to list every size before rendering, merge neighbouring sizes into about three text sizes plus display (12 caps / 16 body / 136 display), carry all small text in one family, and, for calm or premium brands, prefer a Regular display serif with one italic word. It also asks for an eyebrow as the middle level and at least one column of clearance between the display and the subject.
- **Visible grid that carries content** (`grid`): the user liked hairline grid lines on the LENTUR hero, but only after the content snapped to them. Each 1 px line at 20 % needs content placed 24 px inside it and a cell label (01, 02). Over a portrait the columns are left cell | subject | right cell, and the rows are nav, display, content and footer strip. Lines are drawn under the cut-out so they pass behind the subject. In the nav each cell holds one item.
- **Larger small type and a display behind the subject** (`typography`): measured against the Daamai and Momento heroes, 12 px labels read sparse at 1440. The type audit example is now 14 caps / 18 body / 252 display, and labels are 12–14 px. Over a cut-out, the display may run behind the head, with words packed together and sized so the glyphs span margin to margin.
- **Emotion before the literal gesture** (`imagery`): a UI designer improved the LENTUR N2 hero by swapping the exercise photo for a close Lummi portrait on a sunny hill with an open sky. The hero ranking now puts a close, saturated subject with eye contact ahead of a literal exercise shot. It also asks the agent to check the image file's edges for colour borders (this photo had about 165 px strips on both sides).

### Fixed
- **`appendTo` inserts below the named section:** appending to a section in the middle of a page used to add the new section at the end of the page, after the footer. It now goes directly below the named section. Appending to the `pageId` still adds at the end. Reload the plugin after `npm run build`.

### Changed
- **Footer recipe** (`story` module, referenced from `sport`): learned from the VOLLÉ footer after about fifteen variants and a re-read of the Granger, Momento and Daamai footers. Photos in the footer, live booking slots, a mega statement and a small wordmark were rejected. Tapes laid over the wordmark were rejected because they covered the type. The chosen footer (J1) has no photo. It opens with a navy marquee band, places the closing CTA left and two link columns right, sets a three-column info row and a three-point legal row in quiet 14 px upper case, and ends on the wordmark cropped by the bottom edge with two small tags in its gaps. It is now in the VOLLÉ page.
- **Plans and pricing recipe** (style module `sport`, `antipatterns`): learned from the VOLLÉ Membership section, where a SaaS-style three-column table, a large mock member card on a sky-blue ground, and a centred photo triptych were rejected. The chosen version (M3) states the per-hour fact in the H2 with a photo pill, gives each plan its own action photo in the hero hues with the lead plan's photo 120 px taller, and aligns label, price, one line and action under the photos; only the lead plan gets a button. The `sport` module was shortened to stay within the 3 KB module limit.

## 2026-12-02

### Added (plugin)
- **Hand selection to the AI:** a new plugin button lets you make existing frames editable. Select a top-level frame, or a page frame (a vertical Auto Layout frame of sections, which brings its sections too), and click it. The agent can then edit the frame and replace a section in place. Only the user can trigger this, only on the connected page, for at most 40 frames. It also recovers agent pages the plugin had forgotten.

### Changed
- **Later sections and no default cards** (`rhythm` and `antipatterns` modules): learned from the VOLLÉ Leagues section, where nine variants were rejected.
  - **No default cards:** cards and panels everywhere looked assembled, so the agent now groups with space, alignment, hairlines and type, and uses a card only for a real affordance.
  - **Later sections are not heroes:** a 112 px headline over a full-width photo read as a second hero. Later sections use an H2 (about 64 px) and let the content lead.
  - **No twin sections:** a section that copied its neighbour's table-left, photo-right layout looked duplicated, so the composition now mirrors the previous section.
  - **Photo treatment:** one photo treatment per page (all inset and rounded, or all bleeding).
  - **Gap beside photos:** about 80 px between a photo and its text column. A single 20 px gutter felt cramped, and a whole empty 135 px column felt disconnected.
  - **Result:** the chosen Leagues section (G7) is now in the VOLLÉ page.
- **Textures match the photos' value** (`imagery` module): a texture as light as a stock court beside the dark VOLLÉ action photo read as cheap. Colour matching applies to photos: a small UI drawing (the Court 03 plan) keeps one deep real surface. A blue court on a photo-matched green surround (flat or textured) was rejected in favour of the original single blue surface.
- **Photos share the hero photo's colours** (`imagery` module): every later photo, including small crops in headlines, must repeat 2–3 dominant hues of the hero photo (VOLLÉ: sky blue, court green, ball yellow). A crop with none of them (the flat cobalt court in the VOLLÉ Courts headline) made the sections look random. The agent compares hues before placing a photo. Learned from a UI designer's image swap.

### Fixed
- **Pages no longer become read-only after many variants:** the plugin remembers at most 200 agent-created frames per document and used to drop the oldest first, so a page built early (for example the VOLLÉ landing page) was forgotten after about 190 later variants and could no longer be edited or appended to. Page containers and the sections inside them are now kept before loose variants. A page that was already forgotten stays read-only; move new sections into it by hand.

### Added
- **Leagues photos** (StockSnap via Openverse, CC0, metadata only): a padel player sprinting on a green court in a blue shirt (Oliver Sjöström, `asset-847afc12b32e`), the same player resting from above with yellow balls (`asset-e57ef4778b92`, kit carries brand prints, so crop or avoid it) and a court fence against a blue sky and pines (Emma Leigh Parker, `asset-ce7cd3836458`). All three repeat the VOLLÉ hero hues: sky blue, court green and ball yellow. Only 960 px copies are openly downloadable, so use them at up to about 700 px wide, or replace them with the full-size files from stocksnap.io. They are used by the VOLLÉ Leagues studies G and H.
- **Product list recipe** (style module `sport`, replaces the product map tiles): learned from two UI designers' edits of the VOLLÉ Courts section. Courts, rooms or seats are a plain table on the page ground (headers, hairlines, large numbers, dot + status, busy rows in slate) with no panels or tiles. The chosen row opens into one navy block with a clean drawn plan on the real surface, the seats in place, time pills and one wide Join button. One close action photo sits beside it with only a status chip.
- **Learn from designer edits** (`critique` module): when a UI designer edits a frame, the agent studies what they removed before making the next variant.
- **Hill portrait cut-out** (from the UI designer's LENTUR N4 frame): the same Lummi portrait with the background removed, same 2400 × 1600 framing as `asset-b3a11de0a693`, so it can sit over a headline and put the type behind the subject (`asset-dfcffe13ea81`, Lummi License inferred from the source layer, to confirm).
- **Tennis Action Shot 1** (Lummi, imported from the user's canvas): a player from above with the racket up and the ball flying at the camera (2400 × 1800, `asset-8e17c051da46`, Lummi License). Used as the action photo of the VOLLÉ Courts section.
- **When variants keep failing** (`critique` module): the agent stops generating, asks what fails (asset, register, layout, fit with the hero) and changes the asset first. It treats the answer as a diagnosis, not a new brief, and refines the structure the user liked with one variable per variant.
- **Open photo sources** (`imagery` module): the agent downloads directly only from open APIs (Openverse, Wikimedia Commons). Commons holds pre-2017 CC0 Unsplash photos at full size ("… (Unsplash).jpg"). It never bypasses a bot check.
- **Courts photo** (Wikimedia Commons): blue tennis courts with green bands and white benches, high angle (Wil Seaman via Unsplash, CC0, 3637 × 2592, `asset-342f088bd545`). Used for the VOLLÉ Courts section studies K and L.
- **Tennis assets** (Wikimedia Commons): eight blue courts from above (Michael Seeley, CC BY 2.0, cropped to exclude his signature) and a player on a blue court (Christopher Burns via Unsplash, CC0). The VOLLÉ page is re-themed to tennis: the court map is now this real aerial photo, with busy, selected and free states drawn over each court.
- **Padel assets from Unsplash** (imported with `import_canvas_image`): three photos under the Unsplash License: a blue court from above with balls and rackets, a ball by a court line, and outdoor glass courts. Three Unsplash+ images were rejected: they are paid and carry faint watermarks that are visible only at full resolution. The imagery module now requires a full-resolution watermark check. The VOLLÉ hero uses the court photo. Its text sits in the photo's calm blue field (headline 11.7:1, worst 10 % 8.5:1, no scrim), and the product tag covers a racket's brand print.
- **Import images from the canvas** (`import_canvas_image` MCP tool): saves the image layer the user has selected on the approved page into the local asset library, for example an image placed with the official Lummi Figma plugin, whose terms forbid automated downloads.
  - **Safety:** the command carries no node ID or path. The plugin reads only the user's single selection, and the server checks the PNG, JPEG or GIF signature and a 10 MB limit, then names the file itself.
  - **Processing:** the image goes through the same prepare and index steps as the CLI, with the title, source, licence and subjects the agent supplies.
  - **Update:** bridge protocol 10. Rebuild and reopen the plugin, and reload the AI client.
  - **Large originals:** a layer whose original image is larger than 10 MB (for example an 8K PNG from Lummi) is exported as a JPEG of up to 4096 px instead. The plugin must be reopened after updating.
- **Foundations module** (`knowledge/foundations.md`, also `get_design_guidelines` module `foundations`, always loaded). It defines the tokens every design must use:
  - a 1.25 type scale (display 96 to caption 12) with mobile values;
  - 8-point spacing (4 to 120) with usage rules;
  - radius 8/16/24/full and control, icon-button and avatar sizes;
  - visual hierarchy rules.
  The agent audits every font size, gap, padding and radius before rendering.
- **Interface module** (`knowledge/interface.md`, also module `interface`, always loaded). It covers:
  - a state table (default, hover, pressed, focus, selected, disabled, unavailable, loading) and a required states board;
  - Phosphor icon sizes and weights;
  - imagery ratios and treatment;
  - ergonomics (44 pt / 48 dp targets, 12 px minimum text, WCAG AA contrast);
  - Web, iOS and Material 3 platform values.
- **Craft rule 9, "Explore from the subject"**: derive the signature from the product itself, show product UI with real states, and check photos for third-party logos.
- **Photo and content as one** (`imagery` module): the photo is chosen for the layout. It needs a calm field where the text sits, its colours match the brand palette, it has one big subject in hard light, and the hero carries at most one UI element. Assets from sites that forbid automated downloads (such as Lummi) are downloaded by the user into `asset-library/inbox/`.
- **Text on photos is measured** (`a11y` module): the agent samples the photo behind each text box and reports the median and the worst 10 %. Targets: worst 10 % ≥ 4.5:1 for small text and ≥ 3:1 for large text, and a median ≥ 7:1. Fixes, in order: the photo's calm field, another crop or photo, Medium weight, glass pill. A mid-frame band scrim is a last resort, because it greys the photo.
- **Navbar fits the content** (foundations module): there is no single default navbar. The agent picks one per photo and page: a floating glass capsule that wraps the logo, a centred menu and the actions (with no border), transparent links, a solid bar, or a tab hanging from the top. **Balance** (neither busy nor empty) and asset sourcing (propose exact candidates and import the user's picks) are now explicit rules.
- **Sport hero recipe** (style module `sport`): one full-bleed subject photo, a header with a hairline and corner sub-bar, a small two-line headline and a margin-to-margin wordmark, plus one product annotation pinned to the subject. No split panels or widgets in the hero.
- **Spacing follows proximity** (foundations module): tiers 4–8, 12–16, 32–48 and 96–120. Dependent links, legends and captions stay within 32 of their group, and side-by-side blocks share top and bottom edges. A style module may declare its own type scale.
- **Asset**: a high-angle green padel court photo (Conor Lawless, Wikimedia Commons, CC BY 2.0).
- **Asset**: a yellow ball close-up on a dark blue court (Wikimedia Commons, CC0). It was tried for the VOLLÉ hero and rejected as generic.
- **Interaction states frame** (interface module): the agent delivers a "<Brand> — Interaction states" frame beside the page. It shows the key flow as the same card in each state, and each repeated element as default, hover, focus, selected and unavailable. Focus rings must reach 3 : 1 against their ground. The first example is VOLLÉ booking.
- **Foundations audit table**: the foundations module lists the off-scale values found in the VOLLÉ audit with the token each one maps to.
- **Padel assets**: CC0 photos from Wikimedia Commons for padel briefs.

## 2026-12-01

### Added
- **Craft module** (`knowledge/craft.md`, also `get_design_guidelines` module `craft`): eight rules learned by comparing our pages with the Granger reference. They cover layering, corner anchors, card anatomy, mixed element types, objects inside sentences, colour from photography, real data and typographic details. A pre-render checklist is included, and composition always loads it.
- **Layout guides**:
  - The Blueprint `grid: {columns, gutter, margin, baseline?}` on a stack renders a Figma layout grid: stretched columns, plus an optional square baseline grid. Toggle them with Ctrl+G.
  - `edit_design` gains a `grid` operation to add, change or remove (columns 0) the guide on an existing session frame.
  - **Grid presets as the design reference** (`knowledge/grid.md`), all with whole-pixel columns:
    - desktop contained 12/24/120 (columns 78);
    - desktop wide 12/20/40 (95);
    - full bleed 12/16/20 (102);
    - in panel 12/16/80 (92);
    - tablet 8/16/32 (74);
    - mobile 4/10/20 (80).
  - Every edge is placed on the grid. The house style index column is now three columns + gutter (content at x 385).
  - A grid with fractional columns returns a warning from `create_design` and `edit_design`.
  - Bridge protocol 8: rebuild the plugin and restart the AI client.
- **Sport style module** (`knowledge/styles/sport.md`, also `get_design_guidelines` module `style-sport`): the page-level system learned from the Granger study, for sport, fitness, consumer-app and product briefs. It covers:
  - the rounded-panel page rhythm with a black peak and a bookended wordmark;
  - one-family type with big jumps;
  - the picture-in-headline motif;
  - eyebrow, radius, chip and circular-CTA micro-systems;
  - purposeful density and one overlap per section.
- **Replace a section in place**: `create_design` accepts `replace`, a section or root ID from this session.
  - **Section in a page container:** the new design takes the same position, including a middle section.
  - **Top-level frame:** the new design keeps the same x/y and layer order.
  - **Safety:** the old layer is removed only after the new one renders; failures change nothing. `replace` cannot be combined with `appendTo` or target a whole page container.
  - **Update:** bridge protocol 7. Older bridges are replaced automatically; rebuild and reopen the plugin.
- **House style** (`knowledge/house-style.md`, also served as `get_design_guidelines` module `house-style`): seven rules from ATELIER v5. They cover one serif word per headline, Regular display with big scale jumps, a numbered index column, photos as captioned plates, hairline ledgers instead of cards, compression and release ending in an oversized wordmark, and accent discipline. The skill loads it by default unless the user fixes another style.
- **Nested instance text**: `texts` keys may be dotted (`"place.city"`) to set text inside a nested instance, matched by its key or component name. Unknown paths fail before anything reaches Figma.
- **Native Figma components**: Blueprint `figmaComponents: true` renders every used stack component once as a main component in a "<name> — Components" frame beside the design, with dependencies first. Each use becomes an instance; root overrides and `texts` (including runs) are applied as instance overrides. A failed render removes the main components too.
- **Figma variables**: Blueprint `variables: "Collection"` creates or reuses local colour variables `color/<alias>` and binds every fill, stroke, text and icon colour to them. Existing variables are never overwritten (a differing value returns a warning), and variables created by a failed render are removed. Rebuild the plugin and restart the AI client after updating.
- **Rotation, translucent strokes and per-instance text**: Blueprint `rotate` (−180 to 180 degrees, clockwise, around the layer's centre) on every node, `strokeOpacity` on stacks, rects and images, and `texts: {childKey: text}` on component instances to replace keyed text layers inside the component. Unknown keys fail before anything reaches Figma. Rebuild the plugin and restart the AI client after updating.
- **Read and edit the canvas**: `inspect_design` (read-only page and layer tree, with `owned` markers) and `edit_design` (typed, validated, all-or-nothing edits on session layers: text, fill, opacity, fontSize, move, resize, rename, remove). No generated code runs. Bridge protocol 5: close the Figma plugin, rebuild and restart AI clients after updating. Tool discovery is now 6,043 bytes.
- **Append sections**: `create_design` accepts `appendTo` (a root or page ID from this session). The first append moves that frame into a transparent vertical Auto Layout page container; each new section stacks below it. Only session frames on the approved page are accepted, and failures restore the original frame. Bridge protocol 4: close the Figma plugin and restart AI clients after updating.
- **Glass and gradients**: Blueprint `fillOpacity`, `blur` (background blur) and `gradient` (linear, 2–4 stops) on stacks and rects, rendered as native Figma paints and effects. Rebuild the plugin and restart the AI client after updating.
- **SVG icons**: a Blueprint `icon` kind with 1,512 Phosphor icons (MIT) in six weights. The agent writes a name; the MCP server supplies checked SVG markup, and the plugin renders native, palette-coloured vectors. Unknown names fail with suggestions before anything reaches Figma.
- **Granger craft study** ([docs/17](docs/17-STUDY-GRANGER.md)): exact values from a reference Figma file, now part of the design knowledge (extreme grotesque wordmarks, one strong hero photo, object over wordmark).
- **Asset preparation** (`node scripts/asset-library.mjs prepare [--dry-run]`): safe file names, ≤ 4 MB derivatives in `asset-library/prepared/`, and metadata drafts that hold only computed facts. Originals are never changed.
- **Real image assets**: `search_assets` and `get_asset_preview` MCP tools. `image.asset` accepts indexed `asset-…` IDs; bytes travel to the plugin outside the AI context ([docs/16](docs/16-POC05A-ASSETS.md)).
- **Reference retrieval**: the `get_design_references` MCP tool over the curated `design-library/` ([docs/15](docs/15-POC04E-REFERENCES.md)).
- **Documentation**: a step-by-step [tutorial](docs/TUTORIAL.md) (Bahasa Indonesia) and this changelog.

### Changed
- `export_design_preview` accepts any session frame on the approved page, including one section inside a page container, so sections can be checked at full size.
- Maximum text size raised from 640 to **1,000 px**, so a wordmark can span all 12 columns of a 1440 page (for example, "rute" at 903 px). Bridge protocol 9: the older bridge is replaced automatically.
- **One page, one grid**: every section of a page now uses the same layout guide. The sport style defaults to seamless full-width sections that differ only by ground; rounded section panels are kept for very dense pages. The panel grid preset was removed.
- **The Components frame is named after the design** ("ATELIER v5 — Components", not "ATELIER v5 — 01 Hero — Components"). It is now a visible board instead of a transparent frame: a neutral light-grey board with a hairline border, a "Components" title and a note. Each main component sits in its own **card**: its name, then a plate in the colour it is used on (paper, or ink for dark bands) at its real width. Boards made by earlier versions are upgraded the next time a render uses them; moved mains stay linked and go back to their place if a render fails.
- **Clearer plugin status**: the 1-2-3 flow is the live state.
  - **Your turn:** step 1 is highlighted.
  - **AI is working:** step 2 spins and counts seconds, under an orange banner with the task name.
  - **Done:** step 3 turns green with a check, under a green banner.
  - Steps already passed are checked and later ones fade.
- **One Components frame per page**: sections added with `appendTo` now share one "<page> — Components" frame instead of creating one each. A main component with the same name and structure (a fingerprint stored in its description) is reused. A changed structure gets its own main ("stat 2"), so existing instances never break. The frame is found again after the plugin reopens.
- **New, friendlier plugin panel**: warm cards, a small animated AI ⇄ Figma illustration and plain language with no technical terms.
  - **Language:** Indonesian or English, following the Figma or system language.
  - **Pairing:** two step cards: copy a plain sentence ("Minta kode pairing Figma") for your AI, then paste the code. The panel connects as soon as a valid code is pasted, and there is a "Why a code?" explanation.
  - **Errors:** shown as friendly messages.
  - **While connected:** one-click suggestions to copy ("Try asking your AI"), a short activity list with relative times, "Creating your design…" progress, and a Disconnect that asks for confirmation.
  - **How it works:**
    - an always-visible three-step flow (Type in Claude/Codex → AI works → Result on canvas) highlights the current step;
    - the "In Claude/Codex" and "Here" labels show where each pairing step happens;
    - "Done! Check your canvas" appears after a design lands, and the working state shows elapsed seconds;
    - a "?" sheet answers common questions.
  - **Dark mode** and **reduced motion** are supported.
  - **Developer tools:** the FORMA demo moved under them.
  - Rebuild the plugin and reopen it.
- **Reconnect without a new code** (bridge protocol 6):
  - Approving a session gives the plugin a resume token valid for 12 hours, for that document and page only. The bridge keeps only its SHA-256 hash, in a user-only grant file.
  - After an AI client restart, the Figma session waits for the restarted client (same working-folder label) to claim it.
  - After a bridge restart, the plugin reconnects by itself (*Reconnecting…*).
  - **Disconnect** in the plugin revokes the token.
  - Rebuild the plugin, and pair once after updating.
- Verified in Figma Desktop: after Reload Window, the restarted client reclaimed the session without a code. Reopening the plugin still needs a code unless the plugin is built with `FIGMA_PLUGIN_ID`, because development plugins without a manifest ID do not keep `clientStorage`. With `FIGMA_PLUGIN_ID`, closing and reopening the plugin reconnected without a code, and a frame created before the reopen was still editable (verified in Figma Desktop).
- **Frames stay editable after reconnecting**: the plugin remembers frames the agent created, per document (in Figma client storage when available). A frame is restored only if it still exists with the same name. Page containers are remembered too, so `appendTo` keeps working.
- **No manual restarts after protocol updates**: a restarted AI client now stops an older bridge itself, but only one it can verify as yours (its private state-file secret and process ID). A newer or unverified bridge keeps running and is reported as `BRIDGE_INCOMPATIBLE`, as before. Pair the plugin again afterwards.
- Maximum text size raised from 256 to **640 px** for display wordmarks.
- Bridge protocol is now **7** (2 images, 3 icons, 4 appendTo, 5 inspect and edit, 6 resume grants, 7 replace). Restart every AI client and rebuild the plugin after updating.
- `critique.md` states the evaluator's 35–90 character measure check (45–75 stays the typography target).

### Fixed
- **Translucent fills and strokes with `variables`**: Figma resets the opacity of variable-bound paints on regular frames, so glass cards and 16 % hairlines rendered opaque. Translucent paints now keep the palette colour unbound; opaque paints stay bound.
- Verified in Figma Desktop:
  - `replace` swapped the middle Work section of ATELIER v5 in place;
  - the protocol-6 bridge was replaced automatically by protocol 7;
  - the reopened plugin reconnected without a code.
- Native components and variables verified in Figma Desktop: event rows rendered as instances (with nested instances) of main components in a Components frame, and the ATELIER variable collection appeared with fills bound to it.
- `rotate`, `strokeOpacity` and instance `texts` verified in Figma Desktop (an event list from one component with distinct rows, 14% hairlines and a tilted sticker).
- `inspect_design` and `edit_design` verified in Figma Desktop: a session frame was inspected and edited in place (fontSize, move, opacity), and an edit on a frame from an earlier session was refused. Ownership lasts one plugin session; reconnecting starts a new one.
- Append sections no longer use plugin data, which development plugins without a manifest ID cannot read; page containers are tracked in plugin memory for the session. Verified in Figma Desktop.
- `prepare` now reads WebP dimensions instead of encoding WebP images to a square.

## 2026-11-30

### Added
- **Blueprint composition**: absolute positioning (`x`, `y`, `pin`), layering and mixed-style text runs ([docs/14](docs/14-POC04C-COMPOSITION.md)).
- **Blueprint expressiveness**: tracking, case, alignment, strokes, radius, opacity, clipping, wrap and min/max sizes ([docs/13](docs/13-POC04B-EXPRESSIVENESS.md)).
- **Design knowledge modules** and the `figma-design` skill ([docs/12](docs/12-POC04A-KNOWLEDGE.md)).
- **Shared bridge** for multiple simultaneous Claude Code and Codex sessions.
