# Design schema — initial contract

Document: version, project metadata, tokens, assets, root node. Nodes have unique id, name, type, sizing and styles. Supported types for POC: frame, text, rectangle, image. Frame has children, direction, gap, padding, alignment, width/height modes. Text has characters, font family/style, size, color, line height. Image has asset ID and crop mode. Fixed dimensions must be positive; FILL requires a valid auto-layout parent; HUG only where supported. Root uses fixed width. Bound node count, nesting depth, text length and numeric ranges. Reject unknown node types and invalid references. Never eval model output.

Illustrative fixture fragment (not final executable schema):
```json
{"version":"0.1","project":{"name":"FORMA"},"root":{"id":"hero","name":"Hero","type":"frame","layout":{"direction":"vertical","gap":32,"padding":64,"widthMode":"fixed","width":1440,"heightMode":"hug"},"children":[{"id":"heading","name":"Heading","type":"text","content":"Spaces with intention.","style":{"fontFamily":"Inter","fontStyle":"Regular","fontSize":96,"color":"#242620"}}]}}
```

Codex should formalize and test one consistent schema, with fixtures conforming to it. Separate schema validation from Figma rendering. Use available fonts with documented fallbacks.

## Blueprint v1 authoring

The [portable syntax reference](../skills/figma-design/references/blueprint.md) describes the compact authoring contract. The MCP process compiles Blueprints to the existing v0.1 document and validates the expanded result before dispatch. The native renderer receives the same schema in both workflows.

The compiler bounds authored and expanded trees, resolves aliases, rejects component cycles, and assigns deterministic specification IDs. Explicit stable keys survive reordering of the keyed node. Anonymous IDs derive from position. Component descendants are scoped to each instance. Specification IDs and actual Figma node IDs serve different purposes. Incremental edits remain deferred until the mapping and revision semantics are verified.
