# Default drawing sources

For a custom style with no engine changes, follow [Build an art set](../../docs/art-sets.md).
For changes to the built-in artwork, edit the sources here and rebuild from
the repository root. The builders write downloadable files under `symbols/`.

| Collection | Edit here | Builder in `scripts/` |
| --- | --- | --- |
| Village | `village-buildings.mjs`, `burg-groups.mjs`, `village-footprints.json` | `build-village-symbols.mjs` |
| City | `medieval-*.mjs`, `city-landmarks.mjs`, `roof-sections.mjs` | `build-city-symbols.mjs` |
| Landscape | `landscape.mjs`, `farms.mjs`, `landscape-gallery.mjs` | `build-landscape-symbols.mjs` |
| Greens | `greens.mjs` and the existing surveyed outlines | `build-green-symbols.mjs` |
| Infrastructure | `infrastructure.mjs` | `build-infrastructure-symbols.mjs` |
| Markers | `markers.mjs` | `build-marker-symbols.mjs` |
| Plans | [Natural stamps and materials](../../src/caves/natural/) | `build-plan-symbols.mjs` after TypeScript compilation |

Use `npm run art:rebuild` for a complete pass. For a focused edit, run the
corresponding builder, then `npm run build:art` and `npm run art:index`.
Village house edits also require the landscape builder to refresh the
embedded houses. Update the PNG sheets with `node scripts/render-symbol-previews.mjs`.
Run `npm run art:check` before sharing. The [runtime guide](../../src/assets/README.md)
explains where each output is consumed.
