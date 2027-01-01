# Fieldstone

The SVGs here are the editable masters for an optional plan art set. Preserve the centred `-50 -50 100 100` view box and the slot name in the filename. The drawings use timber, stone and cloth tones from the settlement palette. Reserve dark marks for details such as joints, overlapping forms and metal fittings.

Run `npm run build:fieldstone` from the engine root with Node 24. The [builder](../../scripts/build-fieldstone.mjs) writes one JSON per generator in each of two folders under `output/fieldstone/`. Pass an alternative destination with `npm run build:fieldstone -- ../fieldstone`.

- **portable** uses the existing version 1 format. It replaces all editor items and creatures plus selected furnishings in five biomes. Unspecified drawings and room placement come from Natural.
- **full** also sets `"scene": "fieldstone"`. This requires an engine with [Fieldstone interiors](../../src/caves/natural/fieldstone-building.ts) and [caverns](../../src/caves/natural/fieldstone-cavern.ts). The renderer adapts paving, doors, furniture placement, rock and water to the survey. The original masonry is retained.

Choose the JSON matching the active generator in Artwork → Load JSON. For a browser bundle with the scene support, run `npm run build:lib` after compiling the engine. Building these files leaves the site's engine pin and default artwork unchanged.

The review uses seed 17 for caves, mines, crypts, dungeons and castles, and 381 for houses. Keep the same room, zoom, biome, preset and placed symbols when comparing revisions.

See the [SettleMaker art credits](../../symbols/CREDITS) and [symbol licence](../../symbols/LICENSE).
