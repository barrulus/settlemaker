# Build an art set

A settlement skin is a versioned JSON file. Start with two drawings and inherit the remaining artwork. Village and city layouts share this format.

If you downloaded this guide from the Style library, save the starter JSON and the artwork index with it.
The file links below refer to a SettleMaker source checkout. To use the downloaded starter directly,
save it as `my-set.skin.json` and follow **Apply the JSON in an application**.

## Preview the starter

From a source checkout with Node 24 and dependencies installed, run

```sh
npm run art:preview
```

Open the four SVGs in `output/skin-preview/verdigris/`. Compare the default and skinned village, then the city. Look for green roofs with gold ridges. The [Verdigris starter](../artwork/sets/verdigris.skin.json) uses seed 42 in the preview, with 300 and 3,000 residents respectively.

## Draw your first replacement

1. Copy the starter to `my-set.skin.json`. Give it a lowercase slug in `id`, a display `name` and version 1. Keep the original editable drawings separately.
2. Find a key in `slots` in the [artwork index](../artwork/index.json). For `sm-house-tiled`, draw in a 64 × 64 box centred at 32,32. Use the [original cottage](../symbols/village/individual/sm-house-tiled.svg) for size and orientation. Keep within the measured `inkBounds` to avoid overlapping adjacent lots.
3. Put inner SVG elements in `body`. Remove the outer SVG, editor metadata, styles and scripts. Use plain paths, shapes and groups with presentation attributes. Escape quotes in JSON. A paint such as `var(--verdigris-light, #78cabb)` can follow a material token. For a shadow, put the matching outline in `sil` using `currentColor` without an offset.
4. Keep exact regional IDs. One replacement covers that slot’s housing variants. A desert house needs its own override. The slot box takes precedence over the download box. Henges use 64 units at runtime and 96 in the source. Field tiles repeat on a 32-unit grid.
5. Run `npm run art:preview -- my-set.skin.json temperate`. Change the biome and try other seeds in your application. Check fit, clipping, shadows, seams and zoom. A valid key can be absent from a particular map.

## Apply the JSON in an application

Use the named SVG API from the installed package. Save this as `draw.mjs` next to the definition and run `node draw.mjs`.

```js
import { readFileSync, writeFileSync } from 'node:fs';
import { createSkin, generateSettlement } from 'settlemaker';

const skin = createSkin(JSON.parse(readFileSync('my-set.skin.json', 'utf8')));
const burg = {
  name: 'Beacon', biome: 'temperate', roadBearings: [18, 142, 267],
  walls: false, plaza: true, temple: true, port: false, shanty: false,
};
for (const engine of ['village', 'city']) {
  const city = engine === 'city';
  const input = { ...burg, population: city ? 3000 : 300, citadel: city, capital: city };
  const { svg } = generateSettlement(input, { engine, skin, seed: 42, farmland: true });
  writeFileSync(engine + '.svg', svg);
}
```

In a browser, read the JSON from a file or fetch it yourself. Send the JSON to workers and call `createSkin` in the same engine instance that renders the map. Store the source JSON, version, biome and seed for later use.

## Other renderers and distribution

The default v5 street planner supplies geometry. Its viewer uses selected regional packs and separate procedural painters. The web repository’s local street study offers **Map colours → Load skin**. The production map URL cannot load a skin. Roads, walls and some ground fills use procedural artwork. The six [plan generators](../symbols/plans/README.md) use separate stamps and biome options.

See [Moon Glass](examples/moon-glass.skin.json) for biome inheritance, [Copperline](../symbols/copperline/README.md) for full coverage and the [skin reference](skins.md) for allowed SVG. Share your JSON with a preview, sample input, coverage notes, credits and licence. Check [NOTICE](../NOTICE) before redistributing existing drawings.
