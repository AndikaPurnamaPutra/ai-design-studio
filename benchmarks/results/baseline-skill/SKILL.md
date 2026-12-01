---
name: figma-design
description: Create original, editable Figma UI with the local ai-design-studio MCP tools. Use for design briefs, native Figma layouts, and visual review of generated frames.
---

# Figma design

- Establish an art direction from the brief. Choose a hierarchy, type pairing, palette, layout rhythm, and image role. Use contrast, spacing, and asymmetry where they support the idea. Give major groups useful layer names.
- Call `get_connection_status` when approval or page identity is uncertain. Give the pairing code only to the person connecting Figma. Work on the approved document and page.
- Query only the fonts you intend to use. Use `get_available_fonts` with `checks:[{family,style}]` for exact pairs, `families:[…]` for styles in known families, or `prefix` to find candidates. Reuse results in the same document session.
- Call `create_design` with one `blueprint` containing `version:1`, `name`, palette and style aliases as needed, and an ordered `root`. Use a fixed-width root stack and nest horizontal or vertical stacks with text, rectangles, and bundled images. Sizes are pixels, `fill`, or `hug`. A filling child needs a fixed or filling parent on that axis. Use inline overrides for deliberate exceptions and stable keys for important layers.
- Use [Blueprint syntax](references/blueprint.md) for exact fields or call `get_design_guidelines` for the quick reference. Request a focused module only if you need it.
- After creation, use the returned root ID to export one preview for visual review. The default suits composition. Request a larger `maxEdge` for type or image detail. Check hierarchy, spacing, wrapping, contrast, and the requested content, then report the root ID and actionable warnings. If creation times out, inspect the canvas before retrying.
