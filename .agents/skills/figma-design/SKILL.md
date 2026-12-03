---
name: figma-design
description: Create original, editable Figma UI with the local ai-design-studio MCP tools. Use for design briefs, native Figma layouts, and visual review of generated frames.
---

# Figma design

Workflow: Brief → References → Knowledge → Direction → Assets → Composition → Blueprint → Render → Critique. Read only routed files. If unavailable, call `get_design_guidelines` with the same module name (e.g. `brief`, `style-editorial`).

## Router

| Step | Read |
| --- | --- |
| References (once per task) | Call `get_design_references` `{brief}`; without MCP, run `node scripts/design-library.mjs search "<brief>"` instead, never both. Skip when the user fixed the style, fonts and colours. |
| Brief and direction (always) | [brief](knowledge/brief.md), [direction](knowledge/direction.md), [antipatterns](knowledge/antipatterns.md), [house style](knowledge/house-style.md), [foundations](knowledge/foundations.md), [interface](knowledge/interface.md), one style file |
| Style by brief signal | architecture, culture → [editorial](knowledge/styles/editorial.md) · institutions, precision → [swiss](knowledge/styles/swiss.md) · fashion, hospitality → [luxury](knowledge/styles/luxury.md) · music, art → [brutalist](knowledge/styles/brutalist.md) · film, games, events → [cinematic](knowledge/styles/cinematic.md) · food, wellness, outdoor → [organic](knowledge/styles/organic.md) · developer, B2B → [technical](knowledge/styles/technical.md) · consumer, kids, community → [playful](knowledge/styles/playful.md) · sport, fitness, product → [sport](knowledge/styles/sport.md) |
| Design system (only open decisions) | [typography](knowledge/typography.md), [color](knowledge/color.md), [rhythm](knowledge/rhythm.md) |
| Assets (photography only) | [imagery](knowledge/imagery.md); `search_assets` once after the direction card |
| Composition | [grid](knowledge/grid.md), [craft](knowledge/craft.md); [story](knowledge/story.md) for multi-section pages, [imagery](knowledge/imagery.md) for images |
| Blueprint | [syntax](references/blueprint.md) |
| Critique (always) | [critique](knowledge/critique.md); add [rubric](knowledge/rubric.md) for benchmarks or borderline scores, [a11y](knowledge/a11y.md) for text on photos (measure it) or dark palettes |

User-supplied fonts, colours or copy override the knowledge files. A brief may blend two styles; read at most two style files.

## Steps

1. Interpret the brief. Assume sensible defaults; ask only when the brand or purpose is unknown.
2. Retrieve references once (see router). Borrow principles, never layouts, branding, copy or imagery. On `weak` coverage, design from the brief alone. Show a direction card of at most 120 words: concept, personality, audience, type, composition, colour, imagery, and one line naming borrowed principles with their reference IDs. Continue without waiting for confirmation.
3. Call `get_connection_status` when approval or page is uncertain; give the pairing code only to the person connecting.
4. If the direction needs photography, follow [imagery](knowledge/imagery.md): search once, use returned IDs as `image.asset`, credit `attribution`, else keep the placeholder and say why. Never source images from design references.
5. Check only fonts you use with `get_available_fonts` `checks:[{family,style}]`. Reuse results in the session.
6. Call `create_design` once with `{blueprint:{version:1,name,palette,styles,root}}`. Aliases and keys: lowercase, digits, hyphens. Name major groups and images. `appendTo` a section ID adds below it, `pageId` at the end; `replace` (its ID) redoes one in place.
7. Export one preview of the returned root. Use a larger `maxEdge` only for detail.
8. Critique against the rubric. Fix small issues in place (`inspect_design`, then `edit_design`); revise structure once, as a new root. Report the root ID, assets used with their licences (or why the placeholder stayed), scores labelled as self-assessment, deterministic results, and warnings. If creation times out, inspect the canvas before retrying.
