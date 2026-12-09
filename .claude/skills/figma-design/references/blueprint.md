# Blueprint v1

Send `{blueprint:{version:1,name,palette?,styles?,components?,root}}` to `create_design`. Only the root width must be an explicit fixed size. Palette values are six-digit hex or `$alias` references. Optional `variables: "Collection name"` turns every palette colour into a local Figma colour variable `color/<alias>` in that collection and binds fills, strokes and text colours to it. Existing variables with the same name are reused unchanged; use one collection per brand so later sections share it. A named style contains `font:{family,style}`, `fontSize`, `lineHeight` in pixels, and `color` as a palette alias.

| Kind | Fields and defaults |
| --- | --- |
| `stack` | Ordered `children`, `axis` (vertical by default), `gap`, `pad` (a number for all sides, or a `[top, right, bottom, left]` array; objects are rejected), `align`, `justify`, and optional `fill`. `wrap: true` (horizontal only) wraps rows with `rowGap` between them (defaults to `gap`). `clip: true` clips children. Defaults to fill width, hug height, zero spacing, and start alignment. |
| `text` | `text`, optional `style` alias, and inline `font`, `fontSize`, `lineHeight`, `color` overrides. `tracking` (percent of size, −20 to 100), `case` (`upper`, `lower`, `title`) and `textAlign` (`left`, `center`, `right`, `justify`) also work in styles. `valign` (`top`, `center`, `bottom`) needs a fixed or fill height. Defaults to hug width and height; with a width, height hugs and lines wrap. Supply all style fields inline if omitting the alias. |
| `rect` | Palette alias `fill`. Defaults to fill width and 1 px height. |
| `image` | Required `height`, optional `asset` (an `asset-…` ID returned by `search_assets`, or the bundled `placeholder` when omitted), and `crop` (`fill` by default or `fit`). Defaults to fill width. Never pass paths or URLs; the server resolves IDs and sends the bytes to Figma. |
| `icon` | `icon` (a Phosphor name such as `crown-simple`, `arrow-right`, `gift`, `t-shirt`), required `color` alias, optional `size` (square edge, default 24) and `weight` (`thin`, `light`, `regular` default, `bold`, `fill`, `duotone`). `weight: "brand"` takes a Simple Icons slug instead (`whatsapp`, `instagram`, `shopee`): a one-colour brand logo, only for a real integration. Renders a native, recoloured vector. Unknown names fail with suggestions. Use icons instead of text glyphs for UI symbols. |
| Paint (`stack`, `rect`) | `fillOpacity` (0–1) makes only the fill transparent, so children stay opaque. `blur` (0–100) adds a background blur; combine it with `fillOpacity` for glass over photos. `gradient: {angle?, stops:[{color, opacity?, at?}]}` is a linear gradient with 2–4 stops; angle 180 (default) runs top to bottom. Use either `fill` or `gradient`. A rect needs one of them. `shadow: {color, opacity?, x?, y?, blur?, spread?}` (defaults 0.12, 0, 8, 24, 0), or an array of two (a soft ambient plus a tight contact shadow), adds native drop shadows for lifted tiles, cards and notes. |
| `use` | `component`, optional `key`, optional `overrides` of that component root's fields, and optional `texts: {childKey: text}` that replaces the text of keyed text layers anywhere inside the component (string or runs). A dotted key such as `"place.city"` reaches a nested instance by its key or component name. |

Concrete nodes accept optional `name`, `key`, `width`, `height`, `opacity` (0–1), and `minWidth`/`maxWidth`/`minHeight`/`maxHeight` on fill or hug axes. Stacks, rects and images also accept `radius` (number or `[topLeft, topRight, bottomRight, bottomLeft]`), `stroke` (palette alias), `strokeWidth` (number or `[top, right, bottom, left]`, default 1) and `strokeAlign` (`inside` by default, `center`, `outside`); `strokeOpacity` (0–1) makes a quiet hairline from a strong colour; `strokeWidth`, `strokeAlign` and `strokeOpacity` need `stroke`. Stacks accept `grid: {columns, gutter, margin, baseline?}` (a Figma layout guide; toggle with Ctrl+G); give every root a layout guide chosen for the page (see the composition module; whole-pixel columns), e.g. 12 / 20 / 40 or 10 / 24 / 64. Every node accepts `rotate` (−180 to 180 degrees, clockwise, around its centre) for tilted stickers, tags or photos; prefer it on positioned nodes. Prefer gap, pad and per-side strokes over empty spacer stacks and 1 px rule rects. Align and justify accept `start`, `center`, and `end`. Justify also accepts `space-between`. Text with hug width must hug height. Rectangles and images cannot hug. Stable keys and aliases start with a lowercase letter and contain up to 48 lowercase letters, digits, or hyphens.

Positioning: `x` and `y` (pixels from the parent's top-left; negative or beyond the parent is allowed) take a node out of Auto Layout flow without moving its siblings. `pin: [horizontal, vertical]` sets resize constraints (`left`, `right`, `center`, `stretch`, `scale` × `top`, `bottom`, `center`, `stretch`, `scale`; default `left`, `top`). Positioned nodes need pixel or hug sizes (stacks default to hug) and cannot use min/max; the root cannot be positioned. Later siblings draw above earlier ones, so list a backdrop first and an overlay last. A parent with `clip: true` crops overflow; otherwise it shows.

Mixed styles: `text` may be an array of strings and runs, `{text, style?, font?, fontSize?, lineHeight?, color?, tracking?, case?, underline?}`. Runs inherit the node's style and override only what they set; paragraph settings (`textAlign`, `valign`) stay on the node.

Component definitions are concrete nodes, optionally with instances nested in stacks. Set the root key at each instance. Use `texts` to give each instance its own copy, such as a list of event rows. With top-level `figmaComponents: true`, every stack component that is used becomes a native Figma main component in a "<name> — Components" frame beside the design, and each use becomes an instance: root overrides and `texts` are instance overrides, so a designer can restyle every row from the main component. Sections appended to the same page share one Components frame and reuse identical mains. Overrides can change the component root's name, sizing, and kind-specific properties other than its kind, children, or key. Descendant keys are local to the instance. Keyed instances keep their keyed descendants' specification IDs when reordered. Expanded trees are limited to 200 nodes and 12 levels.

```json
{
  "blueprint": {
    "version": 1,
    "name": "Field Notes",
    "palette": {"paper": "#EFE5D6", "ink": "#2C241D"},
    "styles": {
      "title": {"font": {"family": "Inter", "style": "Regular"}, "fontSize": 76, "lineHeight": 84, "color": "ink", "tracking": -2},
      "label": {"font": {"family": "Inter", "style": "Medium"}, "fontSize": 12, "lineHeight": 16, "color": "ink", "tracking": 10, "case": "upper"}
    },
    "root": {"kind": "stack", "width": 1440, "pad": 56, "gap": 32, "fill": "paper", "children": [
      {"kind": "text", "key": "headline", "style": "title", "text": ["Field ", {"text": "Notes", "style": "label", "fontSize": 76, "lineHeight": 84}]},
      {"kind": "stack", "name": "Plate", "radius": 8, "clip": true, "children": [
        {"kind": "image", "name": "Replaceable landscape study", "height": 440},
        {"kind": "text", "name": "Plate number", "text": "01", "style": "title", "color": "paper", "x": 24, "y": 340, "pin": ["left", "bottom"]}
      ]},
      {"kind": "stack", "name": "Caption row", "axis": "horizontal", "pad": [16, 0, 0, 0], "stroke": "ink", "strokeWidth": [1, 0, 0, 0], "justify": "space-between", "children": [
        {"kind": "text", "text": "Plate I. Coastal study", "style": "label"},
        {"kind": "text", "text": "Photograph replaceable", "style": "label", "opacity": 0.7}
      ]}
    ]}
  }
}
```

Use the MCP `examples` module for another composition. Use `schema` to check the current server's authoring contract.
