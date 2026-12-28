# SettleMaker documentation

These guides describe SettleMaker 5.0. The declarations shipped in `dist/`
and the corresponding [source](../src/index.ts) are the complete type reference.

## Start here

- [Migration to physical planning](migration-physical.md): breaking API and coordinate changes.

- [Shared physical planner](settlement-planning.md): development presets, mixed density, resident accounting, metre-based output and the expanded review.

- [Getting started](getting-started.md): install, generate a map, use TypeScript or a browser.
- [Gallery](gallery.md): current output across five biomes and both planners, plus Copperline.
- [Library API](api.md): input fields, engine selection, options, errors and reproducibility.
- [GeoJSON and coordinates](geojson.md): physical schema 1, local metres, IDs, road geometry and tiling.

- [Shared appearance and engine selection](appearance.md): themes for both planners and explicit village/city controls.

## Create a setting

- [Build an art set](art-sets.md) with the Verdigris starter and fixed-seed comparison maps.
- [Artwork directory](../artwork/README.md) with sources, generated files and a machine-readable slot index.
- [Skin authoring](skins.md): portable JSON, SVG slots, biome inheritance and validation.
- [Skin JSON schema](skins.schema.json): editor assistance for skin format 1.
- [Current symbol library](current-symbol-library.md): downloadable collections versus runtime slots.
- [Artwork integration](artwork-integration.md): how the planners place the current artwork.
- [Copperline](../symbols/copperline/README.md): a complete example skin for technological settings.

## Integrate an application

- [URL adapter contract](url-api.md): compressed inputs and presentation parameters for `/fmg` hosts.
- [Water context v1](water-context-v1.md): measured village water, precision, precedence and errors.
- [Scene and rendering](scene-schema.md): shared physical Scene v2, appearance controls and SVG embedding.
- [Embedding and zoom](fmg-embed-zoom.md): native preview navigation and camera reset.

## Maintain the project

- [Development](development.md): build, checks, documentation images and release workflow.
- [Example URLs](test-urls.md): reproducible fixtures for integration checks.
- [5.0.0 release notes](releases/5.0.0.md) introduce street block planning.
- [4.2.0 release notes](releases/4.2.0.md) cover river junctions and measured survey coverage.
- [4.1.0 release notes](releases/4.1.0.md) cover surveyed water, district crossings and interactive rendering.
- [4.0.0 release notes](releases/4.0.0.md): physical-only public APIs and migration.
- [3.1.0 release notes](releases/3.1.0.md): new planning and rendering APIs, artwork improvements and upgrade considerations.
- Earlier releases: [3.0.1](releases/3.0.1.md) and [3.0.0](releases/3.0.0.md).

## Contract versions

| Contract | Current value | Meaning |
| --- | --- | --- |
| npm package | 5.0.0 | A specific engine and documentation release. |
| Physical GeoJSON `metadata.schema_version` | 1 | Separate `settlemaker/physical-plan` contract in local metres. |
| `SettlementModel.version` | 1 | Physical planner model structure; generator revision is recorded separately. |
| `Scene.version` | 2 | Shared physical scene for both layouts. |
| URL envelope `v` | 1 | Compressed burg input for a URL adapter. |
| Skin `version` | 1 | Portable artwork and biome definition. |
| `waterContext.version` | 1 | Measured village-water input. |
| `BUILD_INFO.protocolVersion` | 1 | Retained-session worker integration handshake. |

A shared schema version does not imply identical fields in every engine's feature
properties. Check the [output reference](geojson.md) before sharing a renderer.
Cache against the package version, inputs, seed and rendering/skin configuration.

## Historical material

[Schema v3](schema-v3.md) records an earlier city-output migration. Files under
`plans/`, `superpowers/`, and older release notes record design discussions and
past behaviour; they are not the current API specification. Start from the guides
above when building a new integration.
