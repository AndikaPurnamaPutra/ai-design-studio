# Stack

TypeScript and Node.js 22.18+, the official Model Context Protocol TypeScript SDK with STDIO, and Node HTTP bound to loopback for the Figma bridge. The plugin uses React for its bridge panel, official Figma typings in main, esbuild for the plugin bundles, and Zod for shared design and message contracts. npm locks dependency versions and Node's built-in runner executes the tests.

The standalone provider experiment retains the OpenAI and Gemini adapters. The MCP process does not use those adapters or load provider configuration. The POC has no database, hosted authentication, deployment, or external asset pipeline.

Use the Figma-assigned development plugin ID in the build. See the [README](../README.md) for setup.
