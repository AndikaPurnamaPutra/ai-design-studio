# AI Design Studio

AI Design Studio turns a design brief into native, editable Figma layers from an AI client you already use (Claude Code or Codex). The agent writes a compact **Design Blueprint**. A local MCP server validates it, and a Figma Desktop plugin renders it: frames with Auto Layout, text, and real image fills. Website code, deployment and custom canvas editing are out of scope.

New here? Follow the **[step-by-step tutorial](docs/TUTORIAL.md)** (Bahasa Indonesia). Changes are listed in the **[changelog](CHANGELOG.md)**.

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

- **Validation:** every design is checked before it reaches Figma. Bounded tree depth and node count; fonts are loaded before text is written; failures roll back every new layer.
- **Approval:** a session must be approved in the plugin with a short-lived code. It stays pinned to one document and page.
- **Reconnecting:** approval also gives the plugin a resume token, valid for 12 hours, for that document and page only. After an AI client or bridge restart, the plugin reconnects by itself, and the restarted client claims the session. The bridge stores only the token's hash, in a user-only file (`~/.ai-design-studio/grants-3848.json`). Clients are matched by a label: by default a hash of the working folder, or `AI_DESIGN_STUDIO_CLIENT_LABEL`. Pressing **Disconnect** in the plugin revokes the token. Surviving a plugin reopen needs a plugin ID: without one, Figma does not keep `clientStorage`, so the token and the list of AI-owned frames are lost when the plugin closes, and the plugin shows a warning. Get an ID once from **Plugins → Development → New plugin…** in Figma Desktop, run `npm run plugin-id -- <id>` (stored in the git-ignored `.figma-plugin-id`; `FIGMA_PLUGIN_ID` still overrides it), remove the scaffold plugin and re-import `dist/manifest.json`. While the AI client is down, the plugin keeps retrying with back-off up to 15 s until the 12-hour token expires, showing *Waiting for the AI client…*.
- **Images:** they come from your local `asset-library/` by ID. Bytes travel MCP → bridge → plugin and never pass through the AI.
- **Glass and scrims:** `fillOpacity` (transparent fill, opaque children), background `blur`, linear `gradient` fills and `shadow` (one or two drop shadows) on stacks and rects render as native Figma paints and effects.
- **Native components:** with `figmaComponents: true`, stack components become Figma main components, placed in a Components frame beside the design. Each use becomes an instance, and root overrides and `texts` become instance overrides. Appended sections share one Components frame per page and reuse identical mains.
- **Figma variables:** with `variables: "Brand"`, palette colours become local colour variables (`color/<alias>`) bound to every fill, stroke and text colour. Existing variables are reused, never overwritten, and new ones are removed if a render fails.
- **Rotation, hairlines and repeated rows:** `rotate` tilts any layer around its centre, `strokeOpacity` gives translucent strokes, and component instances take `texts` to change keyed text inside them (for example each row of an event list), including nested instances with dotted keys such as `"place.city"`.
- **Icons:** 1,512 [Phosphor](https://phosphoricons.com) icons in six weights (MIT, bundled as `@phosphor-icons/core`). The agent names an icon; the server supplies checked SVG markup, and the plugin renders a native vector recoloured from the palette.
- **Brand logos:** 3,477 [Simple Icons](https://simpleicons.org) logos (CC0, bundled as `simple-icons`) with `weight: "brand"` and the Simple Icons slug, for example `{ "kind": "icon", "icon": "whatsapp", "weight": "brand", "color": "whatsapp" }`. They render as one-colour native vectors. The icons are CC0 but the logos stay trademarks: show one only for a real integration, and follow the brand's own guidelines.
- **Optional icon search servers:** three third-party MCP servers can help the agent find icons beyond Phosphor. They need the internet, are not part of this repository, and their SVG never goes into a Blueprint: a chosen icon is saved as a PNG in `asset-library/inbox` with its collection's licence, then used as an image asset.
  - **Better Icons** (Iconify, about 200,000 icons in 150+ collections, MIT server): coloured and illustrated sets (Fluent Emoji, Noto, Streamline colour) and official brand logos (`logos`). Check each collection's licence.
  - **universal-icons** (`mcp-universal-icons`, 60,000+ icons from Material, Lucide, Heroicons, Phosphor, Tabler): compare one idea across sets.
  - **lucide-icons** (`lucide-icons-mcp`): exact Lucide names when the product's code uses Lucide.

  Register them in Claude Code, once per project (versions pinned):
  ```sh
  claude mcp add better-icons -- npx -y better-icons@1.0.4
  claude mcp add universal-icons -- npx -y mcp-universal-icons@1.1.0
  claude mcp add lucide-icons -- npx -y lucide-icons-mcp@0.1.67 --stdio
  ```

## Requirements

- macOS with **Figma Desktop**
- **Node.js 22.18+** (`node -v`)
- **ffmpeg**, optional: used for asset previews and resizing (`brew install ffmpeg`)
- No AI API keys. The MCP workflow is fully local.

## Quick start

```sh
npm ci
npm test
npm run plugin-id -- '<your Figma plugin id>'   # once; saves .figma-plugin-id and builds
npm run build                                  # later builds reuse the saved ID
```

1. **Import the plugin:** in Figma, choose **Plugins → Development → Import plugin from manifest…** and pick `dist/manifest.json`.
2. **Register the MCP server** with your AI client, using the absolute path to this repository:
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
3. **Install the design skill:** run `node scripts/sync-skill.mjs`. It copies `skills/figma-design` into `.claude/skills/` and `.agents/skills/`.
4. **Pair:** ask the agent for `get_connection_status`, then paste the approval code into the plugin. It connects as soon as a full code is pasted. The panel then shows *Ready.*, a live activity timeline, and *Back soon.* while it reconnects after a restart.
5. **Design:** run `/figma-design <brief>` in Claude Code or `$figma-design <brief>` in Codex.

Detailed steps, screenshots to expect and troubleshooting are in the [tutorial](docs/TUTORIAL.md).

## MCP tools

| Tool | Needs Figma approval | Purpose |
| --- | --- | --- |
| `get_connection_status` | — | Session state, or a pairing code. `{details:true}` adds bridge diagnostics. |
| `get_design_guidelines` | No | Blueprint quick reference, schema and examples, or one design-knowledge module |
| `get_design_references` | No | Up to 5 relevant principles from your curated `design-library/` |
| `search_assets` | No | Licensed images from `asset-library/`, by subject, mood, orientation and colour |
| `get_asset_preview` | No | A small preview of one asset |
| `get_available_fonts` | Yes | Exact family and style availability in Figma |
| `create_design` | Yes | Render a Blueprint v1 (or legacy DesignDocument v0.1). Returns the root node ID. With `appendTo` (a root or page ID from this session) it adds the design as a section inside one Auto Layout page container and also returns `pageId`: given a section ID it goes directly below that section (so it can be inserted before a footer); given the `pageId` it goes at the end. With `replace` (a section or root ID from this session) it swaps that layer in place: same position in the page, or the same x/y on the canvas. The old layer is removed only after the new one renders. |
| `inspect_design` | Yes | Read the approved page: a list of top-level frames, or a compact layer tree (type, size, Auto Layout with gap, padding, align and justify, fills, radius, strokes, text, fonts). `owned` marks layers created in this session. |
| `edit_design` | Yes | Typed edits to session layers: `text`, `fill`, `opacity`, `fontSize`, `move` (absolute or top-level), `resize`, `rename`, `remove`, `grid` (layout guide), `layout` (Auto Layout `gap`, `pad` as one value or `[top, right, bottom, left]`, `align`, `justify`), `order` (`index` among siblings, 0 first), `radius` (one value or four corners), `stroke` (`color`, `opacity`, `weight` as one value or four sides, `align`; weight 0 removes it) and `recolor` (every vector shape of an icon or vector group; refused on layers that hold text or a photo). Validated, all-or-nothing, removals last. A `text` edit on a layer with mixed styles keeps them per line: line *n* of the new text takes the colour, font and size that started line *n* of the old text (extra lines repeat the last line's style). Frames the agent created stay editable after reconnecting. The plugin remembers up to 200 of them per document, keeping page containers and their sections before loose variants, and a frame is restored only if it still exists with the same name. Your own frames stay read-only until you hand them over: select a top-level frame (or a page frame, which brings its sections; a page frame is a transparent vertical Auto Layout frame with no padding whose children are all frames, while a filled or padded frame such as a hero counts as one design and can be replaced whole) and click **Hand selection to the AI** in the plugin. The agent cannot do this itself. |
| `get_blueprint` | Yes | The blueprint a session section or root was rendered from, plus every `edit_design` change made to it since, in order, each with the layer path from the section (for example `Copy / Headline`). A child layer resolves to its nearest section. `create_design` keeps the source on the new root as plugin data (up to 70 000 characters; the log keeps the last 100 edits within 20 000 characters). Use it before rebuilding a section with `replace`. Changes made by hand in Figma are not logged, and sections rendered before bridge protocol 12 have no stored blueprint. |
| `export_design_preview` | Yes | PNG preview of a frame created in this session |
| `import_canvas_image` | Yes | Saves the image layer the user has selected on the approved page (for example, one placed with the Lummi Figma plugin) into `asset-library/`, with a title, source, licence and subjects. It takes no node ID, and the file stays local. |
| `import_canvas_reference` | Yes | Saves the image layer the user has selected on the approved page (for example, a screenshot of a website they like) into the private, git-ignored `design-library/inbox/` and re-indexes the library. Takes only a short title, which becomes the file name and the title in the index, no path or node ID, and shares the plugin command of `import_canvas_image`, so no plugin update is needed. A repeated import reuses the stored file. The reference is `pending` until the agent writes its analysis. |

## Libraries

- **`design-library/`:** reference screenshots (private, git-ignored) and their written analyses, used for principles, never copied. Add one by placing the screenshot on the connected Figma page, selecting the image layer and asking the agent to import and analyse it (`import_canvas_reference`), or put many in `design-library/inbox/` and ask for an analysis. See [design-library/README.md](design-library/README.md).
- **`asset-library/`:** your own or licensed photos (PNG, JPEG or GIF). For one or two photos, place the photo on the connected Figma page, select the image layer itself (not a frame or group) and ask the agent to import it, naming the source so the licence is recorded (`import_canvas_image`). For many photos at once, put them in `asset-library/inbox/` and run:
  ```sh
  node scripts/asset-library.mjs prepare   # ≤ 4 MB copies and metadata drafts
  node scripts/asset-library.mjs index     # gives each photo its ID
  node scripts/asset-library.mjs pending   # lists photos still missing subjects or a licence
  ```
  then fill in `metadata/<asset-id>.json` and run `index` again. Originals stay untouched. See [asset-library/README.md](asset-library/README.md). A transparent PNG cut-out with the same framing as its source photo (for example `asset-dfcffe13ea81` over `asset-b3a11de0a693`) can be layered above a headline to put the type behind the subject.

## Development

```sh
npm run typecheck
npm test                                              # unit and mock-plugin tests
TEST_MCP_LOOPBACK=1 node --test tests/bridge.test.mjs # real child-process bridge tests
npm run build
node scripts/sync-skill.mjs                           # after editing skills/figma-design
```

After changing code in `mcp/` or `src/`, rebuild, restart the AI client (in VS Code: **Developer: Reload Window**) and reopen the plugin. A running MCP server keeps its old code and tool list until it restarts. When the bridge protocol changes, the restarted client stops the older bridge by itself after verifying it is yours (same private secret and process); a newer or unverified bridge is never stopped. The plugin then reconnects by itself; pair again only if its 12-hour token has expired or you pressed Disconnect.

The design history and decisions are in [docs/](docs/): architecture in [05](docs/05-SYSTEM-ARCHITECTURE.md), Blueprint features in [13](docs/13-POC04B-EXPRESSIVENESS.md) and [14](docs/14-POC04C-COMPOSITION.md), references in [15](docs/15-POC04E-REFERENCES.md), assets in [16](docs/16-POC05A-ASSETS.md), the craft studies in [17](docs/17-STUDY-GRANGER.md) and [18](docs/18-STUDY-ATELIER-RESTRAINT.md).

The skill was rebuilt from first principles on 2026-12-08. It now holds only rules that apply to any brand: the process (brief, reference sections — matched closely when the user supplies one — two or three skeletons, a small labelled study board beside the page for taste choices the brief leaves open (hue, type pairing, density, mood) instead of options in text, critique, and a whole-page review after each section of a multi-section page: alternating dark and light grounds with one dark band, no two neighbouring sections with the same skeleton, no device twice, one block in the full primary, one heading style, agreeing names and numbers) in [SKILL.md](skills/figma-design/SKILL.md), and the modules [foundations](skills/figma-design/knowledge/foundations.md) (type scale with one size per role across the page, so every section heading matches and only the hero h1 is larger, 8-point spacing and one padding set per component, hugging chips, logos and action groups, with a centre-pinned menu, hierarchy, accessibility with colour never the only signal, states), [colour](skills/figma-design/knowledge/colour.md) (split from foundations on 2026-12-09: a brand hue chosen for its category, audience and culture, a pure, deep primary (no grey in it) that still carries white text, with a near-black deep and a light glint of the same hue, used in full on one or two blocks, colour roles from one tonal scale per hue, neutrals that dominate, a primary for brand and actions, and a named secondary hue with its own scale that marks one meaning at component scale (cards, chips) rather than section grounds or unseen dots (one hue alone only by choice), status colours as their own family apart from the brand hue, surfaces that separate from their ground (a lighter tone on dark grounds), at most three meaningful accents, and an audit that names each colour's role and scale step), [composition](skills/figma-design/knowledge/composition.md) (a grid per page, sections ordered by the visitor's questions with the reader's situation before the mechanism, content-led sections, no default boxes, rhythm with no device repeated across the page, balance with the shorter half of a split centred, one signature, product fragments with realistic data drawn from the real component's anatomy, an icon style chosen for the need, a new skeleton per brand), [copy](skills/figma-design/knowledge/copy.md) (the reader's moment, one promise, pain then explanation, specific words, a button that names the first step with one line answering the main doubt, names and numbers that agree across the frame, proof that is never invented, plain words, cutting, one format for money and time, and translating for the new reader), [imagery](skills/figma-design/knowledge/imagery.md) (sourcing, text in the photo's calm field with measured contrast, colours from the hero photo, a photo cut when it is too small to read, such as a pill inside a heading), [critique](skills/figma-design/knowledge/critique.md) (including: every element must mean something to a stranger without explanation, or be labelled or cut; a glance test, where a stranger can say in five seconds what a section offers and what to do; callouts touch what they explain or become the component's key; alignment follows the layout, centred only in a centred column and edge-aligned in a split; a metaphor object such as a receipt speaks the page's language (type and hairlines, not a separate card) and is never the only proof; equal columns of icon, title and text read ordinary, so scale varies and each claim gets a concrete fragment; an element that still does not fit after one asset change is removed, not replaced again; a favourite option is refined by clarifying or removing, never by adding layers) and [rubric](skills/figma-design/knowledge/rubric.md). `get_design_guidelines` serves the same seven modules. The previous skill, with its style files, house style and project recipes, is kept in [archive/skill-v1](archive/skill-v1/) for comparison only.

The optional OpenAI and Gemini adapters remain in `backend/` (`npm run backend`) for experiments. The MCP workflow does not use them.
