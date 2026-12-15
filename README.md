# AI Design Studio

Describe a page in one sentence to the AI you already use (Claude Code or Codex), and get a real Figma design: frames with Auto Layout, editable text and real photos. Everything runs on your Mac, with no AI API keys.

Under the hood, the AI writes a compact **Design Blueprint**, a local MCP server checks it, and a Figma Desktop plugin draws it. Website code, deployment and custom canvas editing are out of scope.

- New here? Follow the **[step-by-step tutorial](docs/TUTORIAL.md)** (Bahasa Indonesia). It takes about 15 minutes.
- What changed recently: the **[changelog](CHANGELOG.md)**.

## Contents

1. [What you need](#what-you-need)
2. [Set up](#set-up)
3. [Everyday use](#everyday-use)
4. [When something goes wrong](#when-something-goes-wrong)
5. [How it works](#how-it-works)
6. [MCP tools](#mcp-tools)
7. [What a Blueprint can draw](#what-a-blueprint-can-draw)
8. [Photo and reference libraries](#photo-and-reference-libraries)
9. [The design skill](#the-design-skill)
10. [Development](#development)

## What you need

- A Mac with **Figma Desktop** (the browser version cannot run development plugins).
- **Node.js 22.18 or newer**. Check with `node -v`.
- **Claude Code** or **Codex**, in the terminal or in VS Code.
- Optional: **ffmpeg**, for photo previews and resizing (`brew install ffmpeg`).

## Set up

You do this once.

**1. Download, install and build**

Download the latest release from [Releases](https://github.com/AndikaPurnamaPutra/ai-design-studio/releases/latest): under **Assets**, choose **Source code (zip)**. Unzip it, rename the folder to `ai-design-studio` and move it where it can stay, for example your home folder. The MCP server is registered by this path in step 3, so do not move it later.

```sh
cd ~/ai-design-studio
npm ci
npm run plugin-id -- '<your Figma plugin id>'   # once: saves the ID and builds
```

A release holds only what runs the plugin, the MCP server and the skill. Tests, benchmarks and design history stay in the repository (see [Development](#development)).

The plugin ID lets Figma remember the connection and your AI-made frames after you close the plugin. Get one in Figma Desktop from **Plugins → Development → New plugin…**, copy its ID, then delete that scaffold plugin. The ID is saved in the git-ignored `.figma-plugin-id`, so later builds are just `npm run build` (`FIGMA_PLUGIN_ID` still overrides it).

**2. Add the plugin to Figma**

In Figma, choose **Plugins → Development → Import plugin from manifest…** and pick `dist/manifest.json`.

**3. Connect your AI**

Register the MCP server, with the absolute path to this folder in place of `<repo>`:

- Claude Code:
  ```sh
  claude mcp add --transport stdio ai-design-studio -- "$(command -v node)" "<repo>/mcp/index.ts"
  ```
- Codex, in `~/.codex/config.toml`:
  ```toml
  [mcp_servers.ai-design-studio]
  command = "/usr/local/bin/node"
  args = ["<repo>/mcp/index.ts"]
  tool_timeout_sec = 30
  ```

**4. Install the design skill**

```sh
node scripts/sync-skill.mjs
```

This copies `skills/figma-design` into `.claude/skills/` and `.agents/skills/`.

**5. Pair Figma with your AI**

Open the plugin in Figma, ask your AI to run `get_connection_status`, and paste the code it gives you into the plugin. There is no button: the plugin checks the code as soon as it is complete and connects. Codes last 5 minutes. Once connected, the plugin shows the file, the page, how many frames the AI may edit and until when it reconnects by itself, then what the AI is doing.

## Everyday use

**Design a page.** In Claude Code type `/figma-design <brief>`; in Codex type `$figma-design <brief>`. For example: `/figma-design a landing page for a tennis club with open matches every night`.

**Change a design.** Ask in plain words ("make the headline shorter", "swap the hero photo"). The AI edits the layers it made. To let it edit a frame you made yourself, select the frame and click **Hand selection to the AI** in the plugin; the AI cannot do this on its own. Handed the wrong frame? Click **Undo** in the note (it stays for a minute), or **×** next to it under **Handed to the AI**, to make it read-only again; frames the AI made are never affected.

**Add a photo.** Place the photo on the connected Figma page, select the image layer itself (not a frame or group) and ask your AI to import it, saying where it came from so the licence is recorded. For many photos at once, see [Photo and reference libraries](#photo-and-reference-libraries).

**Add a design reference.** Place a screenshot of a website you like on the connected page, select it and ask: *Import the screenshot I selected as a design reference and analyse it.* Its principles are used in later briefs; the screenshot itself is never copied.

**Update AI Design Studio.** Download the new release zip and unzip it. Copy its contents over your folder, which keeps your photos, references and plugin ID:

```sh
rsync -a ~/Downloads/ai-design-studio-<version>/ ~/ai-design-studio/
```

Then ask your AI: *Update AI Design Studio: install, build and sync the skill.* Then restart the AI client (in VS Code: **Cmd+Shift+P → Developer: Reload Window**) and reopen the plugin. It reconnects by itself; you pair again only if 12 hours have passed or you pressed **Disconnect**.

## When something goes wrong

| What you see | What to do |
| --- | --- |
| Figma asks for a new code every time | The plugin has no ID. Do step 1 of [Set up](#set-up), re-import the plugin, then hand your old frames back with **Hand selection to the AI**. |
| *Waiting for the AI client…* | Open Claude Code or Codex, or wait a few seconds. The plugin reconnects by itself. |
| *This MCP client is not approved for the Figma session.* | Ask your AI for a new code and pair again. |
| *That code is wrong or has expired.* | Codes last 5 minutes. Ask for a new one. |
| `BRIDGE_INCOMPATIBLE` | Two AI clients run different versions. Restart every client that uses AI Design Studio. |
| `BRIDGE_PORT_IN_USE` | Another program uses port 3848. Close it, then restart your AI client. |
| New tools don't show up after an update | Reload the window (**Developer: Reload Window**) and reopen the plugin. |
| *Used Inter Regular for …* | The font isn't installed. Install it, then quit and reopen Figma. |

Still stuck? Ask your AI to run `get_connection_status` with `details: true`. The bridge log is `~/.ai-design-studio/bridge-3848.log`. The [tutorial](docs/TUTORIAL.md) has the full list.

## How it works

```
AI client (Claude Code / Codex)
   │  MCP over STDIO
   ▼
mcp/index.ts  ── one per client ──┐
                                  ▼
                 shared bridge mcp/daemon.ts (127.0.0.1:3848)
                                  ▲
                                  │  approved, page-pinned session
                     Figma Desktop plugin (dist/)
```

- **Checked before drawing.** Every design is validated first: tree depth and node count are bounded, fonts load before text is written, and a failed render removes every new layer.
- **Your approval, one page.** A session starts only when you paste a short-lived code into the plugin, and stays pinned to one document and page.
- **Reconnecting.** Approval also gives the plugin a resume token, valid for 12 hours for that document and page. After an AI client or bridge restart the plugin reconnects by itself, retrying with back-off up to 15 s and showing *Waiting for the AI client…*. Details:
  - The bridge stores only the token's hash, in a user-only file (`~/.ai-design-studio/grants-3848.json`).
  - Clients are matched by a label: a hash of the working folder by default, or `AI_DESIGN_STUDIO_CLIENT_LABEL`.
  - **Disconnect** in the plugin revokes the token.
  - Without a plugin ID, Figma does not keep `clientStorage`, so the token and the list of AI-made frames are lost when the plugin closes; the plugin warns about this.
- **Photos never pass through the AI.** Images come from your local `asset-library/` by ID; the bytes go MCP server → bridge → plugin.

## MCP tools

"Needs approval" means the tool only works while Figma is paired.

| Tool | Needs approval | What it does |
| --- | --- | --- |
| `get_connection_status` | — | Shows the session state, or gives a pairing code. `{details: true}` adds bridge diagnostics. |
| `get_design_guidelines` | No | The Blueprint quick reference, schema and examples, or one design-knowledge module. |
| `get_design_references` | No | Up to 5 relevant principles from your `design-library/`. |
| `search_assets` | No | Finds licensed photos in `asset-library/` by subject, mood, orientation and colour. |
| `get_asset_preview` | No | A small preview of one photo. |
| `get_available_fonts` | Yes | Which font families and styles Figma really has. |
| `create_design` | Yes | Draws a Blueprint v1 (or a legacy DesignDocument v0.1) and returns the root node ID. Can add a section to a page or replace one; see below. |
| `inspect_design` | Yes | Reads the approved page: its top-level frames, or a compact layer tree of one frame. |
| `edit_design` | Yes | Small typed edits to layers the AI made; see below. |
| `get_blueprint` | Yes | The Blueprint a section was drawn from, plus every edit made to it since. |
| `export_design_preview` | Yes | A PNG preview of a frame made in this session. |
| `import_canvas_image` | Yes | Saves the selected image layer into `asset-library/` as a photo, with title, source, licence and subjects. |
| `import_canvas_reference` | Yes | Saves the selected image layer into `design-library/inbox/` as a design reference and re-indexes the library. |

### Tool details

**`create_design`**
- `appendTo` with a root or page ID from this session adds the design as a section inside one Auto Layout page container, and also returns `pageId`. Given a section ID, the new section goes directly below it (so it can go before a footer); given the `pageId`, it goes at the end.
- `replace` with a section or root ID from this session swaps that layer in place: same position in the page, or the same x/y on the canvas. The old layer is removed only after the new one renders.

**`inspect_design`** lists type, size, Auto Layout (gap, padding, align, justify), fills, radius, strokes, text and fonts. `owned` marks layers made in this session.

**`edit_design`**
- Operations: `text`, `fill`, `opacity`, `fontSize`, `move` (absolute or top-level), `resize`, `rename`, `remove`, `grid` (layout guide), `layout` (`gap`, `pad` as one value or `[top, right, bottom, left]`, `align`, `justify`), `order` (`index` among siblings, 0 first), `radius` (one value or four corners), `stroke` (`color`, `opacity`, `weight` as one value or four sides, `align`; weight 0 removes it) and `recolor` (every vector shape of an icon or vector group; refused on layers holding text or a photo).
- Edits are validated and all-or-nothing; removals run last.
- A `text` edit on mixed-style text keeps the styles per line: line *n* of the new text takes the colour, font and size that started line *n* of the old text, and extra lines repeat the last line's style.
- AI-made frames stay editable after reconnecting. The plugin remembers up to 200 per document (page containers and their sections before loose variants), and restores a frame only if it still exists with the same name.
- Your own frames stay read-only until you select them and click **Hand selection to the AI**. Selecting a page frame hands over its sections too. A page frame is a transparent vertical Auto Layout frame with no padding whose children are all frames; a filled or padded frame, such as a hero, counts as one design and can be replaced whole.

**`get_blueprint`** gives each edit with its layer path from the section (for example `Copy / Headline`); a child layer resolves to its nearest section. The source is kept on the root as plugin data (up to 70,000 characters; the edit log keeps the last 100 edits within 20,000 characters). Use it before rebuilding a section with `replace`. Edits made by hand in Figma are not logged, and sections drawn before bridge protocol 12 have no stored Blueprint.

**`import_canvas_image` and `import_canvas_reference`** take no node ID and no path: the plugin sends only the image you selected, and the file stays local.
- `import_canvas_reference` takes only a short title, which becomes the file name and the title in the index. It shares the plugin command of `import_canvas_image`, so it needs no plugin update.
- Importing the same image twice reuses the stored file.
- A new reference is `pending` until the AI writes its analysis.

## What a Blueprint can draw

- **Layout and type:** frames with Auto Layout, text in any installed font, layout grids.
- **Glass and scrims:** `fillOpacity` (a transparent fill with opaque children), background `blur`, linear `gradient` fills and `shadow` (one or two drop shadows) on stacks and rectangles, as native Figma paints and effects.
- **Rotation and hairlines:** `rotate` tilts any layer around its centre; `strokeOpacity` gives translucent strokes.
- **Native components:** with `figmaComponents: true`, stack components become Figma main components in a Components frame beside the design, and each use becomes an instance. Root overrides and `texts` become instance overrides, including nested instances with dotted keys such as `"place.city"` (for example each row of an event list). Appended sections share one Components frame per page and reuse identical mains.
- **Figma variables:** with `variables: "Brand"`, palette colours become local colour variables (`color/<alias>`) bound to every fill, stroke and text colour. Existing variables are reused, never overwritten, and new ones are removed if a render fails.
- **Icons:** 1,512 [Phosphor](https://phosphoricons.com) icons in six weights (MIT, bundled as `@phosphor-icons/core`). The AI names an icon; the server supplies checked SVG, and the plugin draws a native vector in a palette colour.
- **Brand logos:** 3,477 [Simple Icons](https://simpleicons.org) logos (CC0, bundled as `simple-icons`), with `weight: "brand"` and the Simple Icons slug, for example `{ "kind": "icon", "icon": "whatsapp", "weight": "brand", "color": "whatsapp" }`. They render as one-colour vectors. The icons are CC0 but the logos are still trademarks: show one only for a real integration, and follow the brand's guidelines.

### Optional icon search servers

Three third-party MCP servers can help the AI find icons beyond Phosphor. They need the internet and are not part of this repository. Their SVG never goes into a Blueprint: a chosen icon is saved as a PNG in `asset-library/inbox` with its collection's licence and used as an image.

- **Better Icons** (Iconify, about 200,000 icons in 150+ collections, MIT server): coloured and illustrated sets (Fluent Emoji, Noto, Streamline colour) and official brand logos (`logos`). Check each collection's licence.
- **universal-icons** (`mcp-universal-icons`, 60,000+ icons from Material, Lucide, Heroicons, Phosphor, Tabler): compare one idea across sets.
- **lucide-icons** (`lucide-icons-mcp`): exact Lucide names when the product's code uses Lucide.

Register them in Claude Code once per project (versions pinned):

```sh
claude mcp add better-icons -- npx -y better-icons@1.0.4
claude mcp add universal-icons -- npx -y mcp-universal-icons@1.1.0
claude mcp add lucide-icons -- npx -y lucide-icons-mcp@0.1.67 --stdio
```

## Photo and reference libraries

Both libraries live in this folder and stay on your Mac.

**`asset-library/`: photos used in designs.** Your own or licensed photos (PNG, JPEG or GIF). A fresh install has an empty library: the photos, their metadata and the index stay on your Mac and are git-ignored, so the AI uses placeholders until you add photos.
- One or two photos: import them from Figma (see [Everyday use](#everyday-use)).
- Many photos: put them in `asset-library/inbox/` and run
  ```sh
  node scripts/asset-library.mjs prepare   # copies under 4 MB and metadata drafts
  node scripts/asset-library.mjs index     # gives each photo its ID
  node scripts/asset-library.mjs pending   # lists photos still missing subjects or a licence
  ```
  Fill in `metadata/<asset-id>.json`, then run `index` again. Originals stay untouched.
- A transparent PNG cut-out with the same framing as its photo (for example `asset-dfcffe13ea81` over `asset-b3a11de0a693`) can sit above a headline to put the type behind the subject.
- See [asset-library/README.md](asset-library/README.md).

**`design-library/`: references the AI learns from.** Screenshots of designs you like (private, git-ignored) and their written analyses. The AI uses their principles and never copies them.
- One screenshot: import it from Figma (`import_canvas_reference`).
- Many: put them in `design-library/inbox/` and ask your AI to analyse them.
- See [design-library/README.md](design-library/README.md).

## The design skill

The skill tells the AI how to design. It was rebuilt from first principles on 2026-12-08 and holds only rules that apply to any brand. `get_design_guidelines` serves the same seven modules. The previous skill, with its style files and project recipes, was kept locally in `archive/skill-v1/` (git-ignored) for comparison only; it is no longer in the repository.

**Process** ([SKILL.md](skills/figma-design/SKILL.md)):
1. Brief.
2. Reference sections, matched closely when you supply one.
3. Two or three skeletons. A taste choice the brief leaves open (hue, type pairing, density, mood) is shown on a small labelled study board beside the page, not described in text.
4. Critique of each preview.
5. A whole-page review after each section of a multi-section page:
   - dark and light grounds alternate, with one dark band;
   - no two neighbouring sections share a skeleton;
   - no device is used twice;
   - one block uses the full primary colour;
   - one heading style;
   - names and numbers agree.

**Modules:**
- [foundations](skills/figma-design/knowledge/foundations.md):
  - type scale with one size per role across the page, so every section heading matches and only the hero h1 is larger;
  - 8-point spacing and one padding set per component;
  - hugging chips, logos and action groups, with a centre-pinned menu;
  - hierarchy and states;
  - accessibility, with colour never the only signal.
- [colour](skills/figma-design/knowledge/colour.md), split from foundations on 2026-12-09:
  - a brand hue chosen for its category, audience and culture;
  - a pure, deep primary (no grey in it) that still carries white text, with a near-black deep and a light glint of the same hue, used in full on one or two blocks;
  - colour roles from one tonal scale per hue, with neutrals dominating;
  - a named secondary hue with its own scale that marks one meaning at component scale (cards, chips), not section grounds or unseen dots (one hue alone only by choice);
  - status colours as their own family, apart from the brand hue;
  - surfaces that separate from their ground, a lighter tone on dark grounds;
  - at most three meaningful accents, and an audit naming each colour's role and scale step.
- [composition](skills/figma-design/knowledge/composition.md):
  - a grid per page;
  - sections ordered by the visitor's questions, with the reader's situation before the mechanism;
  - content-led sections and no default boxes;
  - rhythm, with no device repeated across the page;
  - balance, with the shorter half of a split centred;
  - one signature;
  - product fragments with realistic data drawn from the real component's anatomy;
  - an icon style chosen for the need, and a new skeleton per brand.
- [copy](skills/figma-design/knowledge/copy.md):
  - the reader's moment, one promise, and pain before explanation;
  - specific, plain words, cut hard;
  - a button that names the first step, with one line answering the main doubt;
  - names and numbers that agree across the frame;
  - proof that is never invented;
  - one format for money and time, and translating for the new reader.
- [imagery](skills/figma-design/knowledge/imagery.md):
  - sourcing photos;
  - text in the photo's calm field, with measured contrast;
  - colours taken from the hero photo;
  - cutting a photo that is too small to read, such as a pill inside a heading.
- [critique](skills/figma-design/knowledge/critique.md):
  - every element must mean something to a stranger without explanation, or be labelled or cut;
  - a five-second glance test: what the section offers and what to do;
  - callouts touch what they explain, or become the component's key;
  - alignment follows the layout: centred only in a centred column, edge-aligned in a split;
  - a metaphor object, such as a receipt, speaks the page's language (type and hairlines, not a separate card) and is never the only proof;
  - equal columns of icon, title and text read ordinary, so scale varies and each claim gets a concrete fragment;
  - an element that still doesn't fit after one asset change is removed, not replaced again;
  - a favourite option is refined by clarifying or removing, never by adding layers.
- [rubric](skills/figma-design/knowledge/rubric.md): scoring for benchmarks.

## Development

Developers work in a clone of the repository, which also holds the tests, benchmarks, the optional `backend/` and the design history in `docs/`. Users install from a release, which leaves those out (the list is in `.gitattributes`).

```sh
git clone https://github.com/AndikaPurnamaPutra/ai-design-studio.git
cd ai-design-studio
npm ci

npm run typecheck
npm test                                              # unit and mock-plugin tests
TEST_MCP_LOOPBACK=1 node --test tests/bridge.test.mjs # real child-process bridge tests
npm run build
node scripts/sync-skill.mjs                           # after editing skills/figma-design
```

After changing code in `mcp/` or `src/`:
1. Rebuild.
2. Restart the AI client (in VS Code: **Developer: Reload Window**).
3. Reopen the plugin. It reconnects by itself; pair again only if its 12-hour token has expired or you pressed **Disconnect**.

A running MCP server keeps its old code and tool list until it restarts. When the bridge protocol changes, the restarted client stops the older bridge by itself after verifying it is yours (same private secret and process); a newer or unverified bridge is never stopped.

Design history and decisions are in [docs/](docs/):
- architecture: [05](docs/05-SYSTEM-ARCHITECTURE.md);
- Blueprint features: [13](docs/13-POC04B-EXPRESSIVENESS.md) and [14](docs/14-POC04C-COMPOSITION.md);
- references: [15](docs/15-POC04E-REFERENCES.md);
- assets: [16](docs/16-POC05A-ASSETS.md);
- craft studies: [17](docs/17-STUDY-GRANGER.md) and [18](docs/18-STUDY-ATELIER-RESTRAINT.md).

The optional OpenAI and Gemini adapters remain in `backend/` (`npm run backend`) for experiments. The MCP workflow does not use them.

### Working on more than one Mac

Some files stay out of this public repository: Claude Code's memory for the project, your photos with their metadata and index, reference screenshots, `archive/`, the plugin ID and your personal Claude Code settings (`.claude/settings.local.json`, git-ignored). Keep them in a private repository beside this folder, named `ai-design-studio-private`.

```sh
node scripts/private-sync.mjs save      # after working: copy, commit and push the private files
node scripts/private-sync.mjs restore   # on another Mac: pull, then copy them back into place
node scripts/private-sync.mjs status    # what would be saved
```

On a new Mac, clone both repositories into the same folder, run `npm ci` here, then `restore`. Copies only add files or replace them with newer ones; nothing is deleted on either side. `PRIVATE_DIR` points to another location of the private repository. `.env` is never copied.

To save after every Claude Code turn, add a Stop hook to `.claude/settings.local.json`. It is saved with the rest, so `restore` installs it on the next Mac; open `/hooks` once or restart Claude Code to load it. It pushes only when something changed.

```json
{ "hooks": { "Stop": [ { "hooks": [ { "type": "command", "async": true, "timeout": 60,
  "command": "cd \"$CLAUDE_PROJECT_DIR\" && node scripts/private-sync.mjs save >/dev/null 2>&1 || true" } ] } ] } }
```

### Releasing

Release only from `main`, after typecheck, tests and a check in Figma Desktop.
1. Set the version in `package.json`. In CHANGELOG.md, add a `## v<version> — <date>` heading above the dated entries the release ships.
2. Check what users will get: `git archive --format=zip --prefix=ai-design-studio/ -o /tmp/release.zip HEAD`. Unzip it, then run `npm ci`, `npm run build` and `node scripts/sync-skill.mjs` in it.
3. Tag and publish: `gh release create v<version> --title "v<version>" --notes-file <notes>`. GitHub builds **Source code (zip)** from the tag and applies `.gitattributes`.
