# Build a Natural art pack

## Replace a drawing

1. In the settlement generator open **Appearance → Download Natural icons**. Unzip the file. The same download is under **Build your own art set** on the Symbols page.
2. Rename your pack in `pack.json`. Use a lowercase `id` such as `river-towns`. Leave `version` at 1.
3. Open `icons/sm-city-row-house-a.svg`. Keep its view box and filename. Replace the contents with your drawing. Try the complete example below for an obvious change.
4. Choose **Appearance → Load folder** and select the folder containing `pack.json`. Pick Temperate and zoom in on a city. Try a different seed if that house type is absent.
5. Choose **Save portable JSON** to distribute the edits. Use **Load JSON** on another map or **Restore Natural artwork** to unload. Shared map links omit local artwork. Save SVG or PNG to share the rendered result.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <path d="M10 16H54V50H10Z" fill="#8d5542" stroke="#352826"/>
  <path d="M10 16L32 32L54 16ZM10 50L32 32L54 50Z" fill="#e2a863"/>
  <circle cx="32" cy="32" r="8" fill="#386267" stroke="#352826"/>
</svg>
```

## Choose slots

`slots.json` lists the IDs, anchors and boxes. `street: true` marks the standard street icons and compound parts. The physical village and city renderers share the wider registry. A slot only appears when the planner selects its feature. The street overview uses simplified geometry. Zoom in or inspect an SVG export to check detail.

- One file replaces every material variant of that slot. Regional IDs differ. For example, `sm-house--desert.svg` affects desert houses. An optional `sm-house--desert.sil.svg` supplies a matching shadow with `fill="currentColor"`.
- Omit files you do not change. Keep `natural.json` intact. It records original file hashes so untouched drawings continue to inherit Natural.
- Use paths, circles, rectangles, ellipses, lines, polygons, polylines, groups or local clip paths. Put paints and transforms on inner elements. Export plain SVG without scripts, text, external references, CSS or embedded images. Keep each fragment below 250,000 characters.
- Streets, walls, water and harbours include procedural geometry. Street fields use crop textures. Physical field tiles use SVG slots. Plan stamps and map markers have separate renderers.

## Add a biome

Download **Fenland biome example**, load its JSON and choose **Biome → Fenland**. Look for pollarded willows beside meadows. The example changes the tree outline, plant selection and field rotation. It also accepts `marshland` as an alias.

To make your own, add a key under `biomes` in `pack.json`. Put regional drawings in `biomes/fenland/<slot>.svg`. They override global drawings only in this biome.

```json
{
  "version": 1,
  "id": "river-towns",
  "name": "River towns",
  "biomes": {
    "fenland": {
      "base": "temperate",
      "aliases": ["marshland"],
      "flora": ["sm-flora-willow-a--temperate", "sm-flora-birch-b--temperate"],
      "wetFlora": ["sm-flora-reedbed-a--temperate"],
      "fields": ["sm-field-hay-meadow--temperate"]
    }
  }
}
```

Choose a terrain base from `temperate`, `desert`, `tundra`, `tropical`, `coastal` or `steppe`. Omit lists to inherit defaults. Repeat a slot to increase its frequency. Base terrain still controls where farmland and water can occur.

`climates.json` lists all 30 FMG Köppen codes, names, legend colours and Natural profiles. Use `biome=Cwb` or `koppen=Cwb` on an FMG URL. Pass `biome: 'Cwb'` in the library. A burg can also supply `koppen` when `biome` is absent. To override that class, use a lowercase `cwb` biome key and its terrain base in your pack. FMG legend colours identify classes and do not recolour the ground.

## Use the physical engines

From the engine checkout run `npm run art:pack -- path/to/folder my-set.skin.json`, or save the JSON in the builder. Run `npm run art:preview -- my-set.skin.json fenland` for fixed-seed comparisons. This Node example assumes a pack defining Fenland.

```js
import { readFile, writeFile } from 'node:fs/promises';
import { createSkin, generateSettlement } from 'settlemaker';

const skin = createSkin(JSON.parse(await readFile('my-set.skin.json', 'utf8')));
for (const engine of ['village', 'city']) {
  const input = {
    name: 'Reedbank', biome: 'fenland', population: engine === 'city' ? 3000 : 300,
    port: false, citadel: false, walls: false, plaza: true, temple: true,
    shanty: false, capital: false, roadBearings: [18, 142, 267],
  };
  const map = generateSettlement(input, { engine, seed: 42, farmland: true, skin });
  await writeFile(engine + '.svg', map.svg);
}
```

Include credits, licence, tested engine version and a sample seed with your pack.
Retain the Natural licence and credits when redistributing its drawings.
