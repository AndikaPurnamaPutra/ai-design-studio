# POC 03 payload benchmark

Run `node scripts/benchmark-mcp.mjs` from the repository root. The baseline uses the completed POC 02 audit. The script measures current SDK discovery and tool results over in-memory MCP. It replays the Baskerville and Avenir entries from the earlier Desktop font response through the new filter. Create returns a simulated root ID.

| Payload | Before bytes | After bytes | Before estimated tokens | After estimated tokens |
| --- | ---: | ---: | ---: | ---: |
| Tool discovery | 1,842 | 2,440 | 461 | 610 |
| Font response | 44,286 | 288 | 11,072 | 72 |
| Guidelines response | 6,302 | 917 | 1,576 | 229 |
| FORMA create arguments | 5,443 | 2,896 | 1,361 | 724 |
| Create success response | 61 | 17 | 15 | 4 |
| Total | 57,934 | 6,558 | 14,484 | 1,640 |

Sizes are UTF-8 bytes of compact JSON for discovery and arguments, and raw inner text for results. The total covers these five payloads. It excludes JSON-RPC envelopes, ancillary calls and arguments, approval, prompts, and images. Estimated tokens are bytes divided by four and rounded. The measured payload reduction is 88.7% for this sample, including a 46.8% reduction in create arguments. Discovery grew because it now advertises typed font filters and preview bounds. Actual client token usage and caching were not measured. The legacy create arguments still measure 5,443 bytes.

The font comparison uses the two exact families queried for the earlier original Desktop composition. The fixture itself uses Inter and Playfair Display. Those names were outside the observed baseline slice or absent on that host. The filtered path checks the complete list before applying limits.

Preview metrics are separate from text estimates. The SDK test records a **760 × 555 px, 5,833-byte PNG** from the bundled asset as a simulated export. Mock plugin tests check the default and custom scale requests. Desktop acceptance should record the actual FORMA exports at default and detailed resolutions. See the [Desktop checklist](../README.md#pair-and-test-in-figma-desktop).

The [FORMA parity test](../tests/blueprint.test.mjs) compares both validated inputs, excluding specification IDs. The 24-node tree preserves order, names, typography, dimensions, colors, Auto Layout, and image properties. The same test file compiles a separate editorial composition with local components. SDK and Figma API mocks cover dispatch and renderer behavior. Visual comparison and interactive resizing require Desktop.
