# POC 05A — Real image assets

Agents can now fill images with the user's own local images instead of the bundled placeholder. The change is additive: Blueprints without `asset` IDs compile, transfer and render exactly as before.

## Flow

| Step | Where | What |
| --- | --- | --- |
| Index | `scripts/asset-library.mjs index` | Hash, real format and size from the signature, deduplication, metadata merge, optional ffmpeg previews |
| Search | MCP `search_assets` (read-only, no Figma approval) | Deterministic ranking; returns IDs and compact metadata |
| Preview | MCP `get_asset_preview` (read-only) | One small image, only on request |
| Author | Blueprint `{kind:"image", asset:"asset-…", height, crop}` | IDs only; paths and URLs fail validation |
| Resolve | `create_design` in the MCP server | Indexed, ready, unchanged files only; provenance taken from metadata; bytes attached as base64 to the bridge command |
| Render | Plugin | Signature and limit re-check; one `figma.createImage` per asset ID; native `IMAGE` fill on a rectangle |

Image bytes go from the MCP server to the bridge to the plugin. AI-facing tool results contain IDs and metadata only; `create_design` still returns `{nodeId}`.

## Search

- **Inputs:** `query` (3–300 chars), optional `orientation`, `aspect` (w/h, 0.2–5), `tone`, `temperature` and `k` (1–6, default 3).
- **Matching:** query words, adjacent-word pairs (so "window light" matches `window-light`) and simple plural stemming, expanded with synonyms from `asset-library/vocabulary.json`.
- **Weights:**

  | Signal | Score |
  | --- | --- |
  | Subject match | +5 each |
  | Category match | +4 |
  | Mood or art-direction match | +2 each |
  | Colour word | +1 |
  | Orientation | +3 if it matches, −3 if not |
  | Aspect | up to +2, by log-ratio closeness |
  | Tone, temperature | +1 if it matches, −1 if not |

- **Ranking:** an asset needs a text match to appear, so orientation alone never surfaces an unrelated image. Ties break by match count, then ID.
- **Eligibility:** only assets with subjects and a recorded licence are searchable.

## Limits and safety

| Rule | Value |
| --- | --- |
| Formats | PNG, JPEG, GIF, detected from the file signature; the extension must agree |
| Per image | ≤ 4,000,000 bytes, ≤ 4096 px per side, ≤ 16.8 M decoded pixels |
| Per design | ≤ 6 distinct library images, ≤ 10,000,000 raw bytes |
| Bridge `/agent/execute` body | ≤ 15.4 MB (other routes keep 2.1 MB) |
| Bridge protocol | 2 (older bridges are reported as incompatible) |
| File names | Taken from the index only; no slashes or leading dots; links and folders are ignored |
| Integrity | SHA-256 re-checked on every use; changed or missing files are refused |
| Remote URLs | Never fetched |

Session approval, page pinning, the pre-mutation `/check` and rollback are unchanged. Images are created before any layer, so bad bytes fail without touching the page.

## Line-length investigation (AURA HEALTH)

The AURA report labelled line length "Fail" while stating ≈50 characters, which was inside its own range. That label was a reporting error: the evaluator in `mcp/evaluate.ts` passes a 440 px, 18 px paragraph (≈49 estimated characters).

The investigation did find a documentation defect:
- The evaluator and `rubric.md` use 35–90 estimated characters (width ÷ (fontSize × 0.5)).
- `critique.md` called 45–75 a deterministic pass/fail check.

`critique.md` now states the evaluator's range and keeps 45–75 as the typography target. A test in `tests/knowledge.test.mjs` keeps the three in agreement and covers the AURA case.

## Measurements

Bytes, measured on 2026-12-01. Estimated tokens are bytes ÷ 4.

| Payload | Before (04E) | After |
| --- | --- | --- |
| Tool discovery (8 tools) | 3,340 | 4,444 (+1,104, ≈ +276 tokens) |
| `search_assets` + `get_asset_preview` definitions | — | 727 + 375 |
| Quick guidelines | 1,987 | 2,130 (+143) |
| Skill `SKILL.md` | 3,571 | 3,990 (+419) |
| `critique.md` | 1,860 | 2,006 (+146) |

Search results on the three synthetic samples:

| Query | Response |
| --- | --- |
| "warm clinician portrait, window light" (k = 3) | 380 B |
| "calm landscape horizon" | 716 B |
| No match | 84 B |
| Six-word query, k = 6 | 1,029 B |

A library image adds about 30 bytes to `create_design` arguments. In the loopback test, a 3.4 MB PNG travels through the bridge as about 4.6 MB of base64, outside the AI context.

## Tests

| Type | File | Covers |
| --- | --- | --- |
| Unit | `tests/assets.test.mjs` | Indexing, deduplication, rejection reasons, metadata validation, signature inspection, deterministic search, bounds, traversal and ID rejection, hash integrity, count and byte budgets, MCP tools, CLI parity |
| Mock plugin | `tests/plugin.test.mjs` | Native image fills, crop and sizing, radius and opacity, repeated assets sharing one image, bad and missing bytes failing before any layer, rollback |
| Real loopback | `tests/bridge.test.mjs` | A real 3.4 MB image travels MCP → bridge → plugin poll for the approved client only; another client is refused; unknown IDs are never dispatched |

## Acceptance results (2026-12-01)

**Figma Desktop and live MCP** (document "Speedtest", page "test generate", bridge protocol 2):

| Check | Result |
| --- | --- |
| `search_assets` and `get_asset_preview` listed and working | Verified; the preview returned the 384×512 ffmpeg JPEG |
| Rendering (root `4326:2856`) | Verified, no warnings or errors |
| Native image fills, Fill and Fit crops, aspect ratios | Verified in the preview |
| Uniform, per-corner and full radius; opacity | Verified in the preview |
| Clipping on and off | Verified in the preview |
| Asset reuse (arch ×3, horizon ×2, circle ×2) | Verified in the preview |
| Text over an image | Verified in the preview |
| Integrity: a disposable fixture (`asset-51a9b9cfff6c`) was indexed, found by search, then rewritten without re-indexing | `create_design` failed with "changed since indexing; re-index the library", even with a valid asset beside it |
| Unknown ID (`asset-000000000000`) | Failed with "Unknown asset" |
| Failed resolution leaves the page alone | Both failures were raised in the MCP server before dispatch, and the bridge stayed idle with 0 queued, so no command reached Figma. The page was not inspected visually |
| Cleanup | The fixture, its metadata and its preview were removed, and the library re-indexed |

**Automated only** (mock plugin or loopback, not observed in Figma):
- Repeated asset IDs share one `figma.createImage` hash (`tests/plugin.test.mjs`). The MCP server attaches each ID's bytes once (`tests/assets.test.mjs` and the loopback test).
- Bad or missing image bytes fail before any layer exists.
- Rollback after image layers exist.
- Legacy and 04B/04C fixtures render unchanged in the mock plugin.

**Still manual:**
- Check the Fill panel for the shared image and the Fill/Fit scale modes.
- Replace an image in the Fill panel.
- Re-render `forma-blueprint.json`, `expressive-blueprint.json` and `composition-blueprint.json` in Desktop.

**Library observation:** user images were present in the live inbox during the check, and none were modified.
- `Harrison Lin.png` is indexed but untagged, so it is not searchable.
- Three files exceed 4 MB.
- One file name starts with a space.

Those four files are rejected by the existing rules.

## Figma Desktop acceptance steps

1. Run `npm run build`, then reload the development plugin in Figma Desktop. The old plugin build cannot read image-bearing commands.
2. Run `node scripts/asset-library.mjs samples`, then `node scripts/asset-library.mjs index`. Or add your own images and metadata as described in `asset-library/README.md`.
3. Quit every MCP client so the protocol 1 bridge exits. Restart one client and check that `search_assets` and `get_asset_preview` are listed. Approve the session.
4. Call `search_assets` with `{query:"warm calm arch window light", orientation:"portrait"}`. Expect "Warm arch with window light" first.
5. Call `create_design` with a Blueprint that uses that ID twice:
   - one at `height: 600` with `radius: 12` and `opacity: 0.9`;
   - one at `width: 200, height: 200, crop: "fit"`;
   - plus one image without `asset`.
6. In Figma, check:
   - both library layers show the arch image;
   - the Fill panel shows one shared image, set to Fill and Fit respectively;
   - the third layer shows the geometric placeholder;
   - corner radius and opacity are applied;
   - replacing the image in the Fill panel works.
7. Edit the PNG in `inbox/` without re-indexing, then render again. Expect "changed since indexing" and no new layers.
8. Render `tests/fixtures/forma-blueprint.json`, `expressive-blueprint.json` and `composition-blueprint.json`; they should match earlier renders.

## Limitations

- **Tagging:** subjects, mood, art direction and colour come from metadata a person writes. The indexer does not analyse pixels, and colour is never computed.
- **Previews:** these need ffmpeg at index time. Without it, only files ≤ 1 MB can be previewed, as originals.
- **Formats:** WebP, HEIC, SVG and remote URLs are not supported. There is no crop offset or focal-point control beyond Fill and Fit.
- **Sample assets:** the three samples are abstract and synthetic. The library has no real photography, so photographic briefs fall back to the placeholder until the user adds images.
- **Payloads:** large images make the bridge command large (up to about 13.4 MB of base64 per design). That is fine on localhost, but no time limit is measured inside Figma.
- **Verification:** no Figma Desktop or real AI-client verification has been performed yet.

## POC 05A.1 — Asset preparation (2026-12-01)

The `prepare [--dry-run]` command in `scripts/asset-library.mjs` (logic in `scripts/asset-prepare.mjs`) uses ffmpeg, which was already used for previews. There are no new dependencies, and the MCP protocol, renderer and Blueprint schema are unchanged.
- **Indexer:** reads `prepared/` and skips inbox originals that have an up-to-date derivative (matched by SHA-256 in `prepared/manifest.json`).
- **Index entries:** gain `folder`, written only for prepared assets.

**Results on the five user photographs.** All are opaque RGB PNGs. Originals were verified byte-identical before and after (SHA-256).

| Original | Bytes | Derivative | Bytes | Size | PSNR vs original |
| --- | --- | --- | --- | --- | --- |
| ` Georgi Kalaydzhiev.png` (leading space) | 6,018,247 | `Georgi Kalaydzhiev.jpg` | 1,203,273 | 2670×1781, unchanged | 42.0 dB |
| `A. C.png` | 6,789,923 | `A. C.jpg` | 1,253,700 | 2670×1780, unchanged | 42.5 dB |
| `Arlind Photography.png` | 4,417,400 | `Arlind Photography.jpg` | 763,385 | 2670×1780, unchanged | 43.7 dB |
| `laura adai.png` | 7,057,133 | `laura adai.jpg` | 1,952,021 | 2670×1780, unchanged | 40.0 dB |
| `Harrison Lin.png` | 3,092,777 | used as-is | — | 1287×1931 | — |

- **Runs:** preparation took about 1.2 s. A second run reported every file unchanged and created no drafts.
- **Index:** 8 files, 8 unique, 3 ready (the synthetic samples), 0 rejected.
- **Drafts:** five metadata drafts were created with computed colour only.
- **Still pending confirmation** (all five photographs are untagged and unavailable for design):
  - subjects, category, mood, art direction;
  - author, source URL and licence.
- **Titles:** these are the file names. Several look like personal names; they are not recorded as authors and should be confirmed or replaced.

**Tests:** `tests/asset-prepare.test.mjs` (requires ffmpeg) covers:
- name normalization;
- dry run writing nothing;
- an oversized opaque image becoming a ≤ 4 MB JPEG at full size;
- an oversized transparent image becoming an RGBA PNG with its aspect ratio kept;
- a byte copy for name-only fixes;
- collision suffixes without overwriting;
- untouched originals and idempotence;
- drafts that contain no invented fields;
- unverified assets staying unavailable;
- re-preparing a changed original.

**Running servers:** an MCP server started before this change rejects the new index (`Unrecognized key: "folder"`) until it is restarted. Libraries without prepared files remain readable by older servers.

**Limitations:**
- ICC profiles and EXIF orientation are not carried into derivatives. This only matters for wide-gamut or camera-rotated sources; these PNGs have neither.
- Transparency is detected on a 128 px sample, so a few isolated transparent pixels could be missed.
- WebP inputs are converted, but HEIC is not supported.
