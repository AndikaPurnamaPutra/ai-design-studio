# PRD — MCP-first proof of concept

The primary user is a frontend developer who wants an editable, high-fidelity design from an agent such as Codex, Claude Code, or Cursor. The developer supplies the brief in their agent and explicitly connects the Figma Desktop plugin on the intended page.

## Initial workflow

1. Install the local MCP server in the client and open the Figma development plugin.
2. Request an approval code from the agent and paste it into the plugin.
3. Ask the agent to get design guidelines and available fonts, then create one desktop hero using the shared design document.
4. Inspect native layers in Figma and optionally export a PNG preview of a frame created in the active session.
5. Disconnect the plugin. FORMA remains an offline renderer test.

## Acceptance

- The client discovers the five STDIO tools without an external AI service key.
- The bridge shows its session, active page, command activity, and actionable failures.
- Valid requests create separate editable frames with nested Auto Layout, named text layers, and replaceable image fills. The tool returns the actual Figma node ID after creation.
- Invalid requests, timeouts, and disconnects settle without leaving the interface busy. Failed rendering rolls back incomplete layers. Preview is scoped to frames created in the approved session.
- Human review assesses art direction, typography, contrast, image placement, and reflow. Automated tests cover protocol and renderer behavior. Figma Desktop and IDE acceptance are tracked separately.

Later work may explore whole pages, references, variants, reusable components, and revisions. The POC excludes website code, deployment, arbitrary document operations, hosted authentication, and automatic provider calls.
