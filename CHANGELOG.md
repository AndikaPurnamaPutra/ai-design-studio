# Changelog

User-facing changes to the plugin, MCP tools, skill and libraries. Newest first. Every change that affects setup, tools or behaviour must add an entry here and update [README.md](README.md) and [docs/TUTORIAL.md](docs/TUTORIAL.md) where relevant.

## 2026-12-01

### Added
- **Granger craft study** ([docs/17](docs/17-STUDY-GRANGER.md)): exact values from a reference Figma file, now part of the design knowledge (extreme grotesque wordmarks, one strong hero photo, object over wordmark).
- **Asset preparation** (`node scripts/asset-library.mjs prepare [--dry-run]`): safe file names, ≤ 4 MB derivatives in `asset-library/prepared/`, and metadata drafts that hold only computed facts. Originals are never changed.
- **Real image assets**: `search_assets` and `get_asset_preview` MCP tools. `image.asset` accepts indexed `asset-…` IDs; bytes travel to the plugin outside the AI context ([docs/16](docs/16-POC05A-ASSETS.md)).
- **Reference retrieval**: the `get_design_references` MCP tool over the curated `design-library/` ([docs/15](docs/15-POC04E-REFERENCES.md)).
- **Documentation**: a step-by-step [tutorial](docs/TUTORIAL.md) (Bahasa Indonesia) and this changelog.

### Changed
- Maximum text size raised from 256 to **640 px** for display wordmarks.
- Bridge protocol is now **2**. Restart every AI client after updating.
- `critique.md` states the evaluator's 35–90 character measure check (45–75 stays the typography target).

### Fixed
- `prepare` now reads WebP dimensions instead of encoding WebP images to a square.

## 2026-11-30

### Added
- **Blueprint composition**: absolute positioning (`x`, `y`, `pin`), layering and mixed-style text runs ([docs/14](docs/14-POC04C-COMPOSITION.md)).
- **Blueprint expressiveness**: tracking, case, alignment, strokes, radius, opacity, clipping, wrap and min/max sizes ([docs/13](docs/13-POC04B-EXPRESSIVENESS.md)).
- **Design knowledge modules** and the `figma-design` skill ([docs/12](docs/12-POC04A-KNOWLEDGE.md)).
- **Shared bridge** for multiple simultaneous Claude Code and Codex sessions.
