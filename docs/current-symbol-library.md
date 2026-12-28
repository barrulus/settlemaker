# Current symbol library

Settlemaker ships seven default artwork collections containing **1,277 drawings**.
These are the current authoring and download sources, distinct from the runtime
slots used by the generator and by portable skins.

| Collection | Drawings | Contents | Manifest |
| --- | ---: | --- | --- |
| [Natural plans](../symbols/plans/README.md) | 405 | Caves, mines, rooms, defences, fixtures and contents | [symbols.json](../symbols/plans/symbols.json) |
| Village | 69 | Rural dwellings, landmarks and special burg compounds | [symbols.json](../symbols/village/symbols.json) |
| City | 170 | Urban buildings, religious forms and landmark kits | [symbols.json](../symbols/city/symbols.json) |
| Infrastructure | 165 | Walls, gates, bridges, henges and supporting structures | [symbols.json](../symbols/infrastructure/symbols.json) |
| Landscape | 372 | Flora, field textures and agricultural forms | [symbols.json](../symbols/landscape/symbols.json) |
| Greens | 60 | Biome-specific green and ground variants | [symbols.json](../symbols/greens/symbols.json) |
| Markers | 36 | Map markers, separate from automatic settlement placement | [markers.json](../symbols/markers/markers.json) |

Counts exclude structure silhouettes and combined sprites. Twenty city and
thirteen village slots each carry eight appearances in their collection’s
`housing-variants.json`. These appearances share slots and count once per slot. Every drawing has a
standalone SVG: markers sit directly in their collection directory; the other
collections use `individual/`. View boxes vary; preserve their aspect ratios.
A drawing's presence in a download does not promise the engine automatically
places it or that a portable skin can add a new placement category.

## Runtime slots and portable skins

The [generated artwork index](../artwork/index.json) joins the collections to
the current skin contract by exact ID. Follow the [art set guide](art-sets.md)
to test a replacement against the public SVG renderer.

The public `SKIN_SLOTS` catalogue contains **693 supported runtime slots**,
including compatibility IDs. It provides each slot's view box, anchor, footprint,
rotation, z-band and minimum scale. Use it as the exact contract when replacing
engine artwork. For example, some native field slots use 32-unit art boxes even
when other authoring assets have larger coordinate systems.

```js
import { SKIN_SLOTS, SKIN_TOKENS } from 'settlemaker';
console.log(Object.keys(SKIN_SLOTS).length);
console.log(SKIN_SLOTS['sm-house']);
console.log(SKIN_TOKENS);
```

The only built-in artwork is `NATURAL_SET`. The [art pack guide](art-sets.md)
covers downloading and editing SVGs, JSON export and custom biome profiles.

[Skin authoring](skins.md) explains inert SVG fragments, tokens, silhouettes,
partial coverage and inherited biomes. [Artwork integration](artwork-integration.md)
explains how existing planners select and fit the drawings. The [gallery](gallery.md)
shows actual public-API output rather than assembled catalogue illustrations.

## Source and licensing

Collection authoring lives under `scripts/art/` and the `build-*-symbols.mjs`
scripts. `scripts/build-runtime-art.mjs` compiles the current reviewed assets and
placement measurements into browser-safe source modules. See
[regeneration](artwork-integration.md#source-and-regeneration).

The seven default collections use [CC BY 4.0 with a rendered-output exception](../symbols/LICENSE),
with attribution in [CREDITS](../symbols/CREDITS). The engine's code license and the default
artwork license are separate; `NOTICE` records the scopes and provenance.
