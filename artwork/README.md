# Artwork directory

To draw a new settlement style, start with [Build an art set](../docs/art-sets.md).
To find an existing piece, look up its exact ID in [index.json](index.json).
The index belongs to the engine version recorded in the file.

| Area | Location | What belongs here |
| --- | --- | --- |
| Authoring | [scripts/art](../scripts/art/README.md), [plan artwork](../src/caves/natural/) | Building forms, materials, landscapes, infrastructure and stamps. Edit these sources to change defaults. |
| Runtime | [src/assets](../src/assets/README.md) | Placement metadata, measured bounds, generated glyphs, compatibility data and skin validation. The registry combines authored and procedural artwork. |
| Community sets | [sets](sets/), [Moon Glass](../docs/examples/moon-glass.skin.json), [Copperline](../symbols/copperline/README.md) | Versioned JSON. Add a standalone `*.skin.json` file under `sets/` with credits and preview notes alongside it. Published examples keep their original paths. |
| Downloads and previews | [symbols](../symbols/), [gallery](../docs/gallery.md) | Collection manifests, individual SVGs, sprites, review sheets and rendered examples. Local review builds go in `output/`. |
| Archive | `artwork/archive/` in a source checkout | Historical comparisons only. Excluded from the published package, runtime and drawing catalogue. |

## Reading the index

- `drawings[id]` gives a path relative to the engine root, source view box, collection and any silhouette or housing variant count.
- `slots[id]` gives the runtime view box, anchor, footprint, rotation, layer, minimum scale and measured ink bounds when available. Only these IDs are accepted by a settlement skin.
- `sets` lists validated examples. `coverage` counts distinct replacement IDs across all presets. `tokens` lists the default material values.

The seven collections contain 1,277 drawings. Of the 713 skin slots, 671 have matching drawings and 42 exist only in the runtime. The website adds its own procedural examples. Plans have their own renderer. Keep the ID and role of a piece even if it shares an outline with another.

## Maintaining a source checkout

Run `npm run art:index` after changing manifests, slots or example sets. Run `npm run art:check` to catch missing or undeclared drawings, stale runtime modules, stale metadata and invalid examples. Use `npm run art:rebuild` when changing default artwork. This rewrites the generated collections and review sheets, including the marker ZIP, and requires Python 3. It builds village before landscape, then compiles the registry before rebuilding plans and Copperline. Run `npm run docs:images` separately for the public map gallery. Review generated diffs before committing. Fonts and raster libraries can change PNG bytes even when the SVGs are identical.

See [NOTICE](../NOTICE), [credits](../symbols/CREDITS) and the [symbol licence](../symbols/LICENSE) for redistribution terms. The default symbol collections and the Copperline example have different terms.
