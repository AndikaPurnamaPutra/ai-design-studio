---
name: figma-design
description: Create original, editable Figma UI with the local ai-design-studio MCP tools. Use for design briefs, native Figma layouts, and visual review of generated frames.
---

# Figma design

Think like a designer, not a template. Every rule is a principle, never a layout. If a file is missing, call `get_design_guidelines` with its name.

## Read

| When | File |
| --- | --- |
| Always | [foundations](knowledge/foundations.md), [colour](knowledge/colour.md), [composition](knowledge/composition.md), [copy](knowledge/copy.md) |
| The design has photos | [imagery](knowledge/imagery.md) |
| After every preview | [critique](knowledge/critique.md); [rubric](knowledge/rubric.md) only for benchmarks or a borderline score |
| Writing a Blueprint | [syntax](references/blueprint.md) |

The user's fonts, colours, copy, assets and frames override everything here.

## Process

1. **Brief.** Name the audience, the one action, three specific adjectives (not "modern, clean") and the proof. Assume the rest; ask only when the brand or purpose is unknown.
2. **References.** Call `get_design_references` once with the brief (skip when the user fixed the style). For the section you are designing, open the matching section in the references and write down why it works: structure, scale, image use, density. Borrow principles, never layouts, copy or images. Exception: when the user hands you a reference and asks for a section like it, its structure, scale, placement and restraint are the brief; match them closely and change only content and brand.
3. **Skeletons.** Sketch two or three genuinely different structures for the page or section, in words. Check each against [composition](knowledge/composition.md) and the user's past feedback, pick one, and say why in a short direction card (≤ 120 words: idea, type, grid, colour, imagery, signature). A taste choice the brief leaves open (hue, type pairing, density, mood) is shown, never only written: one small board beside the page, "Study — <question>", with 2–4 labelled options on the real content; recommend one, say why, let the user pick.
4. **Setup.** `get_connection_status` when the session is uncertain. `get_available_fonts` with `checks` for only the faces you use. Photos per [imagery](knowledge/imagery.md). Icons: built-in Phosphor names for UI glyphs; when a moment needs a crafted, coloured or brand icon, search the optional icon servers (Better Icons for colour sets and logos, universal-icons to compare sets, Lucide when the product uses it), then bring the choice in as a licensed asset. Never paste their SVG into a Blueprint.
5. **Render.** One `create_design` call. Name groups and images. Add a section below another with `appendTo` its ID; redo one in place with `replace`. No new frame unless the user asks for variants, or a study board (step 3).
6. **Look.** Export one preview of the returned root and run [critique](knowledge/critique.md). Fix small issues with `inspect_design` and `edit_design` (text, colour, spacing, alignment, order, radius, stroke, icon colour); revise structure at most once, starting from `get_blueprint`.
7. **Page review.** With two or more sections, after each new or rebuilt one, preview the whole page container unasked: grounds alternate with one dark band; neighbours never share a skeleton or split direction; no device twice (list each section's); one block in the full primary; one heading style; names and numbers agree. Fix up to three findings, worst first; name the rest.
8. **Report.** Root ID, the chosen skeleton and why, assets and licences, deterministic results, self-assessed scores labelled as such, and what is still weak.

Show only work that passed the critique. If creation times out, inspect the canvas before retrying.

## Learning

When the user or a designer corrects a design, write the lesson where it belongs: a principle that holds for any brand goes into a knowledge file, in one line; anything about one brand, photo or layout stays in that project's notes. Never copy a layout from a past project to the next one.
