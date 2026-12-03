# Changelog

User-facing changes to the plugin, MCP tools, skill and libraries. Newest first. Every change that affects setup, tools or behaviour must add an entry here and update [README.md](README.md) and [docs/TUTORIAL.md](docs/TUTORIAL.md) where relevant.

## 2026-12-03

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
