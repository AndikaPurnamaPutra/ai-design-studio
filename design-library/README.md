# Design library

A private, local library of visual references the user likes. It turns them into short, reusable principles and a taste profile, without fine-tuning, embeddings or external services.

```
inbox/      original images (git-ignored; never modified, moved or uploaded)
analysis/   one JSON per reference: <id>.json
patterns/   patterns.json: cross-reference patterns with supporting IDs and frequency
profiles/   taste-profile.json: preliminary, evolving preference model
index.json  generated inventory (do not edit by hand)
```

## Commands

```
node scripts/design-library.mjs index              # inventory + status, incremental
node scripts/design-library.mjs validate           # schema + hash checks
node scripts/design-library.mjs pending 5          # next batch to analyse
node scripts/design-library.mjs normalize          # write controlled-vocabulary tags into analyses
node scripts/design-library.mjs search "<brief>" 3 # same output as the get_design_references MCP tool
```

## Schema (version 1)

Defined and validated with zod in `scripts/design-library.mjs`.
- Index entry: `id` (`ref-` + first 12 hex of SHA-256, stable across renames), `file`, `sha256`, `bytes`, `format`, `width`/`height` (read from the file header, or null), `title` (filename only, unverified), `source` {url, author, license} (null unless the user supplies them), `duplicates`, `status` (pending · analyzed · stale), `analysis`.
- Analysis: category, styles, personality, summary, direction; typography, hierarchy, composition, grid, whitespace, imagery, layering, components, each split into `observed` and `interpreted`; color with `approxHex` (estimated from a preview); techniques, principles, weaknesses; `blueprint` {feasible, gaps}; `retrieval` tags; `uncertain`; and `method` / `inspected` recording how the image was actually seen.

## Incremental ingestion

1. Drop images into `inbox/`, then run `index`. Hashes deduplicate identical files under any name.
2. Run `pending 5`, make previews outside the repo (for example `sips --resampleWidth 1000`, cropped into viewport-height segments), and inspect them visually. Batches of at most five.
3. Write `analysis/<id>.json` with the file's `sha256`, run `index` and `validate`. Save after every batch.
4. An image whose bytes change gets a new ID; an analysis whose hash no longer matches is marked `stale`. Unchanged images are never re-analysed.
5. After each batch, update `patterns.json` frequencies and the profile.

Never record fonts, measurements, sources or licences that can't be seen or weren't supplied. Mark anything unreadable as uncertain or leave it pending.

## Rights and privacy

The references are third-party work. They stay local and git-ignored, are not published, and are never used as assets in generated designs. Analyses keep only abstract principles; do not copy layouts one-to-one, branding, copy or images. Add a source only when the user provides it.

## Retrieval and skill integration

Implemented in `mcp/references.ts` and exposed as the read-only MCP tool `get_design_references`; see docs/15-POC04E-REFERENCES.md in the repository (not in releases) for scoring, confidence, coverage and measurements. New analyses must use tags from `vocabulary.json` (or add aliases there) and then run `normalize`.

## Token budget

| Item | Size |
| --- | --- |
| Reference response (k = 3) | 0.2–0.9 KB (~54–228 tokens) |
| Full taste profile | 3.9 KB (~980 tokens); not loaded by default |
| Pattern library | 15.5 KB; maintenance only, never at runtime |
| Full analysis | ~3.4–4.2 KB each; open one only when needed |
| Image preview | on demand only |
