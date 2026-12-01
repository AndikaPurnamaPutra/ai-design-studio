# MCP-first architecture

Each agent session starts a thin STDIO MCP adapter (`mcp/index.ts`). The official MCP TypeScript SDK exposes five tools. All adapters share one bridge process (`mcp/daemon.ts`) that owns the private HTTP listener on IPv4 loopback (POC 04A.1). Figma plugin main polls with the documented Fetch API. React displays connection state and lets the user approve or disconnect. Native mutations stay in plugin main. Legacy OpenAI and Gemini adapters remain in the standalone backend experiment.

## Transport choice

| Option | Figma constraints | POC decision |
|---|---|---|
| HTTP polling | Figma documents Fetch from plugin main and local development allowlists. The main sandbox typings expose Fetch without an abort signal. | Use the established plugin main path with short polls every 750 ms and bounded waits. |
| WebSocket | The manifest supports WebSocket allowlists. The official main sandbox typings do not expose WebSocket. Existing local socket bridges can use the UI iframe, which adds CSP, handshake, and reconnect cases to test in Desktop. | Revisit if polling latency or load warrants it. |

The official Figma MCP transport and third-party local bridges informed this comparison. MCP uses STDIO here. HTTP serves only the private plugin-to-process link. [Figma networking](https://developers.figma.com/docs/plugins/making-network-requests/) · [Manifest](https://developers.figma.com/docs/plugins/manifest/) · [Figma MCP](https://developers.figma.com/docs/figma-mcp-server/) · [Local bridge example](https://github.com/david-buck/figma-local-bridge)

## Lifecycle and boundaries

- The status tool issues a random five-minute approval code. The user pastes it into Figma and approves. The bridge exchanges it once for a separate 128-bit token held in plugin main. Both are memory-only.
- The HTTP listener binds to 127.0.0.1:3848. It checks the localhost Host header and permitted Figma origins, accepts bounded JSON requests, and authenticates each poll, check, result, and disconnect. Lost heartbeats expire the session after 35 seconds.
- One session and one command can be active. Commands carry UUIDs and 20-second deadlines. The server accepts results for the delivered request and session only.
- Approval pins the current document and page. Main checks context throughout the command and obtains a live server check immediately before mutation. A detected page switch disconnects the bridge. If the result is lost after a successful render, inspect the canvas before retrying.
- MCP compiles a Blueprint into the existing DesignDocument before dispatch or accepts a full DesignDocument. Design creation validates with the existing Zod validator on both sides. The renderer retains font loading, Auto Layout, image fills, and rollback. PNG preview is scoped to frames created in the approved session and still on the approved page. Preview uses a 720 px default longest edge with a 320–1440 px request range and the existing 1.5 MB PNG cap. MCP reports decoded PNG size and dimensions in structured metadata.
- The bridge exposes only named design commands. It has no JavaScript execution, filesystem tools, Figma API tokens, or arbitrary node lookup.

## Shared bridge lifecycle (POC 04A.1)

Previously, every STDIO process bound port 3848 itself, and the second one exited with `EADDRINUSE` (`CONNECTION_CLOSED` in the client). The bridge now has a lifecycle separate from any client.

- **Discovery.** An adapter sends `/agent/hello` with a random nonce. The listener must answer with service `ai-design-studio-bridge`, protocol `1`, and an HMAC of the nonce made with the secret in `~/.ai-design-studio/bridge-<port>.json`. That directory is mode 0700 and the file is 0600, and a file readable by others is refused. The adapter sends the secret only after the proof matches. Any other listener is reported as `BRIDGE_PORT_IN_USE` or `BRIDGE_INCOMPATIBLE` and is never contacted again or terminated.
- **Start-up races.** When nothing is listening, the adapter starts a detached daemon and polls for up to 5 seconds. Several daemons may start at once, but only one wins the loopback bind. The others exit with code 0, and only the winner writes the state file, atomically. Adapters can start at most 3 daemons per minute, which prevents restart loops.
- **Clients.** Each adapter registers a client ID and token and sends a heartbeat every lease/3. The default lease is 30 seconds. A crashed adapter's lease expires, and if it owned the Figma session, that session ends. Other clients are not affected.
- **Authorization.** Approval codes are issued per client. A Figma session records the client that approved it, and only that client can run commands. Commands from that client run one at a time in arrival order, with up to 8 queued, and each has its own 20-second deadline. Results return only on the HTTP request that submitted the command.
- **Agent routes** (`/agent/*`) refuse any request carrying an `Origin` header, so browsers are excluded. Every route except `hello` requires the bearer secret.
- **Recovery and shutdown.** If the bridge disappears or forgets a client, the adapter rediscovers or restarts it once per call. After a restart, the Figma session must be approved again. The bridge exits after 60 seconds with no clients and no session, and on SIGTERM, SIGINT, or SIGHUP it removes its own state file. Adapters unregister when STDIO closes.
- **Limits.** One Figma plugin session at a time. The plugin protocol and the port are unchanged, so no plugin rebuild is needed. Environment variables `AI_DESIGN_STUDIO_BRIDGE_PORT`, `AI_DESIGN_STUDIO_HOME`, `AI_DESIGN_STUDIO_BRIDGE_IDLE_MS`, and `AI_DESIGN_STUDIO_CLIENT_LEASE_MS` exist only for isolated tests. The plugin always uses 3848.

SDK discovery and dispatch are tested in memory and over real STDIO and loopback with a simulated Figma client. Plugin commands and rendering are tested against a Figma API mock. The earlier legacy creation path was exercised in Desktop. The Blueprint path and configurable preview remain manual acceptance checks.
