# Blueprint v1

Send `{blueprint:{version:1,name,palette?,styles?,components?,root}}` to `create_design`. Only the root width must be an explicit fixed size. Palette values are six-digit hex or `$alias` references. A named style contains `font:{family,style}`, `fontSize`, `lineHeight` in pixels, and `color` as a palette alias.

| Kind | Fields and defaults |
| --- | --- |
| `stack` | Ordered `children`, `axis` (vertical by default), `gap`, `pad` (all sides or top/right/bottom/left), `align`, `justify`, and optional `fill`. Defaults to fill width, hug height, zero spacing, and start alignment. |
| `text` | `text`, optional `style` alias, and inline `font`, `fontSize`, `lineHeight`, `color` overrides. Defaults to hug width and height. Supply all style fields inline if omitting the alias. |
| `rect` | Palette alias `fill`. Defaults to fill width and 1 px height. |
| `image` | Required `height`, optional `asset` (bundled `placeholder`), and `crop` (`fill` by default or `fit`). Defaults to fill width. |
| `use` | `component`, optional `key`, and optional `overrides` of that component root's fields. |

Concrete nodes accept optional `name`, `key`, `width`, and `height`. Align and justify accept `start`, `center`, and `end`. Justify also accepts `space-between`. Text with hug width must hug height. Rectangles and images cannot hug. Stable keys and aliases start with a lowercase letter and contain up to 48 lowercase letters, digits, or hyphens.

Component definitions are concrete nodes, optionally with instances nested in stacks. Set the root key at each instance. Overrides can change the component root's name, sizing, and kind-specific properties other than its kind, children, or key. Descendant keys are local to the instance. Keyed instances keep their keyed descendants' specification IDs when reordered. Expanded trees are limited to 200 nodes and 12 levels.

```json
{
  "blueprint": {
    "version": 1,
    "name": "Field Notes",
    "palette": {"paper": "#EFE5D6", "ink": "#2C241D"},
    "styles": {"title": {"font": {"family": "Inter", "style": "Regular"}, "fontSize": 76, "lineHeight": 84, "color": "ink"}},
    "root": {"kind": "stack", "width": 1440, "pad": 56, "gap": 32, "fill": "paper", "children": [
      {"kind": "text", "key": "headline", "text": "Field Notes", "style": "title"},
      {"kind": "image", "name": "Replaceable landscape study", "height": 440}
    ]}
  }
}
```

Use the MCP `examples` module for another composition. Use `schema` to check the current server's authoring contract.
