# Agent instructions

Build a design-first, MCP-first Figma design system for frontend developers. Users bring their existing AI client and receive professional, distinctive, editable Figma UI. Website source code, deployment, and custom canvas editing are outside scope.

Read README.md and docs/ before implementation. Inspect the workspace and preserve user files. Treat architecture choices as provisional and document deviations. Keep the MCP workflow local and usable without external API keys. Retain prior provider adapters for optional experiments. Keep credentials backend-only and make paid API calls only with explicit approval.

Use the official MCP SDK and Figma Plugin API. Restrict actions to an explicitly approved local session and connected document/page. Validate inputs and results, bound payloads, correlate requests, and expire commands and sessions. Accept structured data only. Never execute AI-generated code or expose arbitrary filesystem or document access.

Reuse the existing schema and renderer. Bound tree depth and node count, load fonts before writing characters, apply Fill after appending to a valid Auto Layout parent, and roll back incomplete generated layers. Prefer independent variations and preserve existing user work.

Run typecheck, tests, and build. Distinguish mock tests, real loopback tests, and Figma Desktop or AI-client verification. Provide exact setup instructions and report limitations.

Keep documentation current: every change that affects setup, MCP tools, the plugin, the skill or the libraries must update README.md, docs/TUTORIAL.md (Bahasa Indonesia) and CHANGELOG.md in the same change.
