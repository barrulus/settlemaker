# SettleMaker

**Generate settlement maps. Bring your own world.**

Version 5 introduces a street block planner for villages and cities. It fits
homes, civic buildings, roads, walls and working harbours around the supplied
water geometry. The physical model API remains available for existing
SVG and GeoJSON integrations. See the
[5.0.0 release notes](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/releases/5.0.0.md)
and [migration guide](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/migration-physical.md).

SettleMaker is a procedural map engine for Node.js and browsers. Give it a
settlement's population, roads, terrain and seed; get an SVG map, local GeoJSON
and a model you can inspect. The physical planner combines dispersed village
plots and dense city blocks with shared landscape, rendering, resident accounting
and GeoJSON in metres. Use the default export `planStreetSettlement` for the web viewer’s street geometry.
The named `generateSettlement` examples below use the physical model API.
See the [migration guide](docs/migration-physical.md) for the retired API.

The bundled artwork depicts medieval settlements. Portable **skins** can replace
buildings, vegetation, field textures and material colours for your own setting,
without forking the engine. Copperline includes industrial, steampunk and modern
examples. The city generator builds on
[watabou's TownGeneratorOS](https://github.com/watabou/TownGeneratorOS).

<p align="center">
  <a href="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/temperate-village.svg"><img src="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/temperate-village.png" width="420" alt="Ashford: a generated temperate village with individual homes, roads and fields" /></a>
  <a href="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/temperate-city.svg"><img src="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/temperate-city.png" width="420" alt="Thornwall: a generated walled city using the current city artwork" /></a>
</p>

Ashford, population 300, and Thornwall, population 10,000. Both are real
`generateSettlement` outputs, seed 2. Click an image for the full SVG.
[Explore the gallery and exact inputs](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/gallery.md).

## Install and generate a map

```sh
npm install settlemaker
```

The package uses **ES modules** and includes TypeScript declarations. Save this
as `generate.mjs` and run `node generate.mjs`:

```js
import { writeFile } from 'node:fs/promises';
import { generateSettlement } from 'settlemaker';

const burg = {
  name: 'Ashford',
  population: 300,
  biome: 'temperate',
  port: false,
  citadel: false,
  walls: false,
  plaza: true,
  temple: true,
  shanty: false,
  capital: false,
  roadBearings: [
    { bearing_deg: 18, kind: 'main', route_id: 'north-road' },
    { bearing_deg: 142, kind: 'town', route_id: 'south-road' },
    { bearing_deg: 267, kind: 'local', route_id: 'west-road' },
  ],
};

const result = generateSettlement(burg, { seed: 2 });
await writeFile('ashford.svg', result.svg);
await writeFile('ashford.geojson', JSON.stringify(result.geojson, null, 2));
console.log(result.kind); // 'planned'
console.log(result.model.development.preset); // 'village'
```

For a city of any size, set `engine: 'city'` on the burg. Set `engine: 'village'`
to keep a large settlement rural. Omitting it retains automatic selection at
1,000 people. `walls`, `citadel`,
`plaza` and `temple` describe requested features; their treatment depends on the
planner and available geometry. Use `generateSettlement` as your normal entry
point. `planSettlement` is an equivalent explicit planning entry point.

CommonJS callers can use `await import('settlemaker')` inside an async function.
In a browser app, import from `settlemaker` through your bundler, or serve the
standalone ESM file `node_modules/settlemaker/dist/settlemaker.browser.js` yourself.
The engine needs no rendering service or runtime artwork downloads.

[Node, browser and TypeScript setup](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/getting-started.md)

## What the engine produces

| Output | What you can use it for |
| --- | --- |
| `svg` | A complete vector map with embedded artwork; display, save or rasterize it. |
| `geojson` | Buildings, streets, water and shared physical features in **local metres**, with version and scale metadata. These are not longitude/latitude coordinates. |
| `model` | A `SettlementModel` with physical geometry, development settings and resident accounting. |
| `model.degradedFlags` | Requested features that generation could not place. |
| `model.waterContextResult` | Diagnostics when using the measured-water contract. |

With `engine: 'auto'` (the default), population **1–1,000** selects the village
planner; larger populations select the city planner. Explicit selection removes
that boundary. Both layouts return the same physical model and GeoJSON contract in
local metres. Use `development` for explicit density and resident allocation settings.

Layouts and SVGs are repeatable for the same inputs, seed, rendering options and
package version. Physical GeoJSON has no changing timestamp. Save the
input, seed, package version and any skin alongside output you want to reproduce.

[API and input reference](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/api.md)
· [GeoJSON, scale and identity](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/geojson.md)

## Cave maps

`planCave` creates a single level with a western entrance. The same unsigned
32-bit seed, geology and size give the same footprint at every water level.

```js
import { planCave, renderCave, populateCave } from 'settlemaker';

const cave = planCave({ seed: 381, type: 'limestone', size: 'medium', water: 'pools' });
const contents = populateCave(cave);
contents.items[0] = 'chest';
contents.creatures[0] = null;
const svg = renderCave(cave, { grid: 1.5, numbers: true, ...contents });
```

Choose `limestone`, `volcanic` or `glacial` geology. Sizes `small`, `medium` and
`large` place 5, 9 and 17 chambers joined by narrower passages.
The `dry`, `pools` and `flooded` settings keep a dry route to every centre.
The planning example shows the defaults for all options except the required seed.

The plan uses metres, with the top left at the origin and y increasing downwards.
`cells` is a row-major survey with `width * resolution` columns, where 0 is rock,
1 is dry floor and 2 is water. The SVG smooths the survey outlines. The optional
grid spacing is in metres and numbers follow the order of `chambers`, starting
at 1. Both overlays default to off.

The optional `items` and `creatures` arrays follow the same order. Each
chamber reserves a dry `itemSite` and `creatureSite`. Use `populateCave` to
generate both arrays or supply your own entries from `CAVE_ITEMS` and
`CAVE_CREATURES`. A null entry leaves that position empty. Omit either
array from `renderCave` to hide that entire layer.

## Dungeons, mines and crypts

Use `planUnderground` to choose a dungeon, mine, crypt or natural cave.
The same seed and settings produce the same layout. Dungeons and mines
default to three levels and accept one to five. Caves and crypts have one.
Count levels downwards from 1 at the surface.

```ts
import { planUnderground, renderUnderground, populateCave } from 'settlemaker';

const plan = planUnderground({ kind: 'mine', seed: 381, size: 'medium', loops: true, level: 2, levels: 3 });
const svg = renderUnderground(plan, {
  ...populateCave(plan),
  numbers: true,
  furnishings: true,
});
```

Each call returns one floor. On built maps, `plan.links` contains the
coordinates, type and destination (`to`) for each stair or hoist. Request the
same options with `level` set to that destination for the matching landing.
Only the top floor has an exterior entrance. Stairs and hoists stay visible
when furnishings are hidden. Single-level maps have no vertical links.

Dungeons join purpose-built rooms with corridors. Mines branch from a cart
track into winding headings and crosscuts. Crypts have two burial galleries
leading to the mausoleum and an optional central aisle. For these
three dry layouts, set `loops: false` to omit extra passages or render with
`furnishings: false` to hide room artwork. The item and creature catalogues
are available in `UNDERGROUND_CONTENTS[plan.kind]`. Use `kind: 'cave'` for
natural geology and water options.

## Houses and castles

The same API supports buildings. Level 1 is the ground floor and increasing
numbers go upstairs. Castles default to three floors. For houses,
`defaultLevels('house', preset, size)` gives the automatic count.

| Floors | Buildings |
| --- | --- |
| 1 | Smithy, workshop, tavern, temple, small house and small church |
| 2 | Watermill, warehouse, granary, shop, monastery, medium and large houses and churches, small and medium inns, manors and guildhalls |
| 3 | Windmill, cathedral, large inn, large manor and large guildhall |

Choose one to five with `levels` for any building. Each stair has a return
link at the same coordinates on the adjoining floor.

```ts
import { planUnderground, renderUnderground, populateCave } from 'settlemaker';

const house = planUnderground({ kind: 'house', seed: 381 });
const keep = planUnderground({ kind: 'castle', seed: 381, level: 2 });
const home = renderUnderground(house, populateCave(house));
const upper = renderUnderground(keep, { numbers: true });
const ruined = renderUnderground(keep, { condition: 'ruined' });
```

The ordinary house has a rectangular ground floor. Multi-storey houses have a staircase in the hall.
Set `kind: 'house'` and choose a `preset` from `HOUSE_PRESETS`. The default
`house` retains the original plan. Alternatives include `inn`, `tavern`,
`guildhall` and `manor`. The `RELIGIOUS_PRESETS` group adds `temple`, `church`,
`cathedral` and `monastery`. They use the same door, stair, furnishing and
ruin options. On the second floor, `plan.openBelow` records the spaces
visible beneath galleries. `plan.garden` describes the monastery garden.
Neither is walkable on that floor. Cathedrals can have two stair flights to
the same floor, distinguished by their coordinates.

The `INDUSTRIAL_PRESETS` group includes `windmill`, `watermill`, `smithy`,
`workshop`, `warehouse`, `granary` and `shop`. Both mills expose the shared
drive position as `plan.mill.shaft`. The watermill adds `plan.mill.wheel`
outside the building. A one-floor mill includes the stones on the ground
floor. In taller mills they occupy the second floor. The drive and exterior
machinery remain visible with `furnishings: false`. Warehouses and granaries
provide both `stairs` and `hoist` links between adjacent floors.

```ts
const inn = { kind: 'house', preset: 'inn', seed: 381, levels: 2 } as const;
const taproom = planUnderground(inn);
const cellar = planUnderground({ ...inn, level: 0 });
const guestRooms = planUnderground({ ...inn, level: 2 });
```

`levels` counts above-ground floors. An inn with two or more floors also
has a cellar, numbered 0. `firstLevel(kind, levels, preset)` gives the lowest
valid level. Follow `plan.links` for the destinations of each flight.

The castle seed and size determine the approach to the great hall. A
courtyard castle (medium, 381) has a flanked gatehouse, service and garrison
wings and a rear gallery. Large versions add a cross wall and an inner gate.
A crag castle (small, 42) has a side entrance into a compact angular court.
A ridge castle (large, 64) divides a long site into three successive wards.
A concentric castle (large, 17) surrounds an inner ward with an outer
passage and turns the approach through a second gatehouse.

Castle floor 2 connects the keep, gatehouse winch rooms and flanking towers
by wall walks. Each spiral stair runs continuously to its own tower's top.
Above the wall walk, separate towers can only be reached via lower floors.
For pathfinding, follow `plan.links` at matching coordinates across floors.
Use `loops: false` to omit extra doors.

The optional render setting `condition: 'ruined'` adds damage to houses,
castles, dungeons and crypts without changing the survey, level links or
item positions. `supportsRuins(kind)` indicates availability. Structural
damage remains visible when furnishings are hidden. Omit the condition or
set `condition: 'intact'` to restore the original drawing.

In castles the floor count sets the tallest tower. At four or five floors
the highest landing overlooks the keep roof. Lower wings
end independently. Their roofs and the courtyard below are visible on upper
floors and excluded from the walkable survey. `plan.roofs` describes those
roof sections. `plan.court?.outline` gives the first courtyard boundary.
For crag, ridge and concentric plans, `plan.court?.yards` describes each
ward's outline, holes and approach route. The concentric outer ward has a
hole for the inner enclosure.

`UNDERGROUND_CONTENTS.house` includes pets and household items, and
`UNDERGROUND_CONTENTS.castle` includes guards and heraldic equipment.

## Biomes, roads and water

The default artwork covers **temperate, desert, tundra, tropical and coastal**
settlements. These select different buildings, vegetation and landscape rules;
changing a biome can change the generated layout. A coastal artwork choice alone
does not supply a shoreline: provide water geometry or `oceanBearing`.

<p align="center">
  <img src="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/desert-village.png" width="280" alt="Qasra: desert village with native buildings and field textures" />
  <img src="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/tundra-village.png" width="280" alt="Snowmere: tundra village with snowy roofs and natural ground" />
  <img src="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/tropical-village.png" width="280" alt="Reedbank: tropical village beside a supplied river" />
</p>

Supply every real road approach independently, using clockwise bearings from
north. `through: true` describes a continuing route; it does not create an
opposite exit. Use route IDs to retain provenance through shared streets and city
gates.

Water can come from filled polygons, village river centrelines, or a generated
coast from `oceanBearing`. Both physical layouts support measured `waterContext`
and polygon/river input in local metres. `port` requests infrastructure, rather than controlling whether
water is visible.

[Road and water inputs](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/api.md#roads)
· [Measured-water contract](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/water-context-v1.md)

## Shared themes and independent population

Using `burg` from the first example:

```js
const largeVillage = generateSettlement(
  { ...burg, population: 2000, engine: 'village', biome: 'desert' },
  { seed: 2, theme: 'blueprint' },
);
const smallCity = generateSettlement(
  { ...burg, population: 800, engine: 'city', biome: 'desert' },
  { seed: 2, theme: 'blueprint' },
);
```

Both planners use the same regional ground, water and material colours. Omit
`theme` for natural biome colours, or choose `night`, `blueprint`, `parchment`,
`classic`, `bw`, `ink`, `ancient`, `colour` or `simple`. `default` is an alias for
`parchment`. Themes recolour the artwork without changing settlement geometry;
biomes can change both artwork and planning. Skins replace artwork for your setting.

## Make it your own

Start with the [art set guide](docs/art-sets.md) and [artwork directory](artwork/README.md).

A skin is a JSON document loaded with `createSkin`. It can replace exact SVG
slots, set material tokens and define named biomes that inherit existing terrain
behaviour. Partial skins inherit any artwork they omit.

Using `burg` from the first example:

```js
import { createSkin } from 'settlemaker';

const skin = createSkin({
  version: 1,
  id: 'moon-glass',
  name: 'Moon Glass',
  tokens: { '--sm-stone': '#badcea' },
  biomes: {
    lunar: {
      base: 'tundra',
      village: { ground: '#68748c' },
      city: { paper: '#68748c' },
    },
  },
});

const moonVillage = generateSettlement(
  { ...burg, biome: 'lunar' },
  { seed: 2, skin },
);
await writeFile('moon-village.svg', moonVillage.svg);
```

For artwork replacement, `SKIN_SLOTS` supplies the supported IDs, view boxes,
anchors and placement constraints. Skin format 1 exposes **713 runtime slots**.
The downloadable default artwork contains **1,277 drawings**; catalogue drawings
and runtime slots serve different purposes.

<p align="center">
  <a href="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/copperline-village.svg"><img src="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/copperline-village.png" width="420" alt="Copperline industrial artwork applied to the village engine" /></a>
  <a href="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/copperline-city.svg"><img src="https://raw.githubusercontent.com/barrulus/settlemaker/v5.0.0/docs/examples/gallery/copperline-city.png" width="420" alt="Copperline steampunk artwork applied to the city engine" /></a>
</p>

Copperline covers all runtime slots and supplies `industrial`, `steampunk` and
`modern` presets. Skins change presentation and select an existing biome base;
they do not add new planning algorithms, occupancy rules or GeoJSON categories.
Some roads, walls and bridges are generated geometry rather than replaceable SVG
slots. Read the authoring guide for the supported controls and limits.

[Create a skin](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/skins.md)
· [JSON schema](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/skins.schema.json)
· [Copperline](https://github.com/barrulus/settlemaker/blob/v5.0.0/symbols/copperline/README.md)
· [Artwork catalogue](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/current-symbol-library.md)

## Choose your integration

| Task | Guide |
| --- | --- |
| Generate and save maps in Node or a browser app | [Getting started](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/getting-started.md) |
| Understand every input and rendering option | [Library API](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/api.md) |
| Join features, place output on a map or crop tiles | [GeoJSON and coordinates](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/geojson.md) |
| Embed the separately hosted renderer in an iframe | [URL adapter contract](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/url-api.md) |
| Render an existing city scene | [Scene and rendering contract](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/scene-schema.md) |
| Draw a complete alternative setting | [Skin authoring](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/skins.md) |
| Build, test or regenerate documentation | [Development](https://github.com/barrulus/settlemaker/blob/v5.0.0/docs/development.md) |

The npm library runs in your application. The website at
[settlemaker.com](https://settlemaker.com) is a separate application with its own
deployment cycle. Publishing an npm release does not update that site. The URL
codec does not transport skins or fetch arbitrary skin files.

## License and attribution

The engine is **GPL-3.0-only**. See
[LICENSE](https://github.com/barrulus/settlemaker/blob/v5.0.0/LICENSE) and
[NOTICE](https://github.com/barrulus/settlemaker/blob/v5.0.0/NOTICE) for the terms,
upstream attribution and dependency notices.

The seven default artwork collections are distributed under **CC BY 4.0 with a
rendered-output exception**, described in
[symbols/LICENSE](https://github.com/barrulus/settlemaker/blob/v5.0.0/symbols/LICENSE).
Their [credits](https://github.com/barrulus/settlemaker/blob/v5.0.0/symbols/CREDITS)
ship with the package. **Copperline is GPL-3.0-only** and is outside that artwork
exception. Keep each collection's terms with redistributed artwork.
