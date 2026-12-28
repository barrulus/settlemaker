# Build a Natural art pack

## Choose your generator

On **Symbols → Build your own art set**, choose the download for your renderer. The street viewer uses the same pack for towns and villages. The physical library offers separate village and city starters. All three use the same settlement format, so you can reuse compatible drawings across them. The six [plan generators](#house-castle-cave-dungeon-mine-and-crypt-packs) each have their own format target.

| Natural ZIP | SVG slots | When to use it |
| --- | ---: | --- |
| Street viewer | 520 | 436 standard slots plus 84 plants available through custom biome lists |
| Physical village | 335 | Village buildings, compounds, towers, flora and fields |
| Physical city | 413 | City architecture, rural homes, wells, compounds, towers, flora and fields |
| House | 270 | All house presets, including mills and temples |
| Castle | 215 | Castle rooms, defences, yards and ruins |
| Cave | 60 | Rock formations and chamber contents |
| Dungeon | 130 | Fittings, contents and access between floors |
| Mine | 80 | Ore, supports, carts, tools and hoists |
| Crypt | 95 | Tombs, sanctuaries and damage |

Counts include regional variants. Shared files count once per ZIP. The full settlement reference retains all 693 slots, including 117 without an identified placement in the current generators. Download **Generator coverage** to look up each ID. A conditional slot needs the right layout, feature or preset. Biome mixes depend on planting and crop selection. An empty generator list marks a reference drawing or procedural example.

## Replace a settlement drawing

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
- Use paths, circles, rectangles, ellipses, lines, polygons, polylines, groups, local gradients or local clip paths. Put paints and transforms on inner elements. Export plain SVG without scripts, text, external references, CSS or embedded images. Keep each fragment below 250,000 characters.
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

`climates.json` lists all 30 FMG Köppen codes, names, legend colours and Natural profiles. Use `biome=Cwb` or `koppen=Cwb` on an FMG URL. Pass `biome: 'Cwb'` in the library. For a combined FMG input, pass `koppen: 'Cwb'` and a local `biome` such as `Grassland`. Explicit pack plant lists override the local defaults. To override that class, use a lowercase `cwb` biome key and its terrain base in your pack. FMG legend colours identify classes and do not recolour the ground.

Each profile has a `terrain` record. Its `cover`, planting rate, cultivated fraction and Natural colours affect the settlement even at town scale. Cfc uses coastal building drawings with slate roofs and scattered pasture. The street renderer also draws heath, rock seams and peat pools. Cfb uses dense woodland and a mix of meadow, grain and orchard.

For a custom Cfc pack, use `"cfc": { "base": "coastal" }` under `biomes` to inherit the climate. Replace regional icons or change the plant and field lists as needed. Choosing a different base drops that class's terrain defaults. Editing `climates.json` has no effect because it is a reference file.

For the street map’s wild ground, edit both the `a` and `b` variants of these files under `icons/`. To limit the change to Cfc, put them under `biomes/cfc/` instead.

- `sm-flora-rock-lichen-a--tundra.svg` supplies scattered rocks and exposed slate across scrub regions.
- `sm-flora-maritime-heath-a--coastal.svg` and `sm-flora-dune-sedge-a--coastal.svg` supply coastal scrub. Cold regions use heather and sedge tussocks. Dry regions use sage scrub and bunchgrass.

Peat pools follow the terrain seed. The street SVG embeds wild ground at the export scale. Zoom in before saving a detailed view.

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

## House, castle, cave, dungeon, mine and crypt packs

In the generator, use **Menu → Artwork → Download Natural icons**. Each ZIP covers one generator, including preset-specific fittings and every regional edition it uses. All house presets share the house pack. Two generators may draw the same object, such as a bat, but load independent replacements.

1. Unzip the cave pack. Keep `"generator": "cave"` in `pack.json`. Choose an ID and name.
2. Replace `icons/sm-plan-bat--temperate.svg` with the SVG below. The origin is the centre of a 100-unit square. Put all paint on the inner elements.
3. Load the folder under **Artwork**. Choose Temperate, select a chamber and add a bat. Check the picker, map and exported SVG.
4. Save portable JSON to share the edits. Reload it under **Artwork** in a cave. Switching generators keeps each choice in this tab. Restore Natural clears just the current generator.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100">
  <path fill="#783871" d="M-44-20 -8-10 0-23 8-10 44-20 26 12 12 8 0 28 -12 8 -26 12Z"/>
</svg>
```

For Node, run `npm run art:pack -- path/to/cave my.cave.json`. Use `createPlanArt(JSON.parse(...))` with the saved JSON or pass a map of relative filenames and text to `readPlanPack` first. Here is the equivalent single-override definition.

```js
import { createPlanArt, planUnderground, renderUnderground } from 'settlemaker';

const art = createPlanArt({
  version: 1, generator: 'cave', id: 'violet', name: 'Violet',
  glyphs: {
    'sm-plan-bat--temperate': {
      body: '<path fill="#783871" d="M-44-20 -8-10 0-23 8-10 44-20 26 12 12 8 0 28 -12 8 -26 12Z"/>',
    },
  },
});
const plan = planUnderground({ kind: 'cave', seed: 381 });
const svg = renderUnderground(plan, { art, biome: 'temperate', creatures: ['bat'] });
```

Use `planSlots('house')` to list valid IDs. Plan packs use the five Natural regions. Custom climates and planting lists apply to settlements. Survey geometry, fitted doors, walls, tracks and surface textures remain procedural. The plans gallery includes six standalone studies without a placement route. The ZIPs also include the trees, fallen doors and split altars used outside the gallery.

Include credits, licence, tested engine version and a sample seed with your pack.
Retain the Natural licence and credits when redistributing its drawings.
