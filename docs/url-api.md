# URL adapter contract

This guide describes the **library's URL codec** and the hosting contract
for a renderer at `https://settlemaker.com/fmg`. The URL envelope version remains
**1**. The npm library and hosted website have separate release cycles; a package
publication alone does not establish which generator a website is running.

`engine` and shared village themes require a renderer using SettleMaker 3.1
or later. Hosts still running 3.0.1 or older do not implement these additions.

Use the [library API](api.md) when your application generates maps itself. Use a
URL adapter when a host such as Azgaar's Fantasy Map Generator embeds a separately
deployed renderer. The optional Atlas exchange below requires a viewer with SVG export support.

## Endpoints and responsibility

| Path | Role |
| --- | --- |
| `/fmg` | Embedded renderer receiving a burg URL. |
| `/` | Human-facing application; do not use it as the burg-rendering endpoint. |
| `/symbols` | Artwork browsing, outside the input protocol. |

The host supplies the URL and owns its surrounding UI. The renderer parses it,
generates SVG and displays the map or a visible error. Hosts cannot
read a cross-origin iframe's model, GeoJSON or JavaScript result. Direct library
consumers can read those results without an iframe.

## Build a complete link

```js
import { encodeBurgParam } from 'settlemaker';

const burg = {
  name: 'Ashford', population: 300, biome: 'temperate',
  port: false, citadel: false, walls: false, plaza: true,
  temple: true, shanty: false, capital: false,
  roadBearings: [
    { bearing_deg: 36, kind: 'main', route_id: 'r17', through: true },
    { bearing_deg: 209, kind: 'main', route_id: 'r17', through: true },
    { bearing_deg: 117, kind: 'town', route_id: 'r23' },
  ],
};
const url = new URL('https://settlemaker.com/fmg');
url.searchParams.set('i', await encodeBurgParam(burg, 42));
console.log(url.href); // use as the iframe src or external-open link
```

The codec uses Web Platform globals, including
`CompressionStream('deflate-raw')` and `DecompressionStream('deflate-raw')`.
Verify support in the host environment. The library provides no compression
polyfill. The full [input reference](api.md#burg-input) is shared with direct
library calls; always supply all required flags explicitly.

## FMG climate and local biome

Send the burg cell’s Köppen code in `koppen` and its local biome name in
`biome`. For example, `/fmg?name=Aldford&pop=10500&seed=253415&koppen=Cfc&biome=Temperate%20deciduous%20forest`
selects subpolar oceanic terrain with deciduous vegetation.

For `?i=` and `#i=` links, put both fields inside the existing `burg` object
before encoding. Flat input parameters alongside `i` are ignored. Keep the
version, seed, water survey, road data and other burg fields unchanged.
Omit an unavailable climate. An unknown code falls back to the existing
biome behaviour. An unknown local biome uses the climate’s default plants.

## Compressed payload

`i=` contains this envelope:

```json
{
  "v": 1,
  "burg": {
    "name": "Ashford",
    "population": 300,
    "koppen": "Cfc",
    "biome": "Temperate deciduous forest",
    "port": false,
    "citadel": false,
    "walls": false,
    "plaza": true,
    "temple": true,
    "shanty": false,
    "capital": false
  },
  "seed": 42
}
```

Encoding is JSON → UTF-8 → raw DEFLATE → unpadded base64url. Raw DEFLATE has no
zlib/gzip header. `encodeBurgParam` and `decodeBurgParam` implement this envelope;
`encodeJsonParam` and `decodeJsonParam` provide the generic JSON codec used by
presentation overrides.

`v` must equal 1. `seed` is optional; otherwise generation derives it from the
burg name. The decoder checks the envelope, a plausible name/population, the optional engine choice and any
water context. It is not complete validation of every burg field. Validate
untrusted integration data before calling generation.

An optional envelope field `geometryEncoding: 'xy-tuples'` packs each point in
`burg.coastlineGeometry` and `burg.rivers[].centreline` as `[x, y]`. The decoder
expands these lossless coordinate arrays before validating the normal input.
Widths, river identifiers, body associations and all other fields are unchanged.
Envelopes without this marker retain object points `{x, y}`.

The hosted viewer also accepts compressed input in `#i=...`, keeping large water
surveys out of the HTTP request target. Fragment input takes precedence over
query input; presentation options remain in the query. Changing the fragment
regenerates the displayed settlement. Older viewer deployments must be updated
before an integration starts emitting fragment links or compact geometry.

`i=` takes precedence over **all flat data fields**, including a flat `seed` or `engine`.
A malformed `i=` is an error, not permission to retry with flat fields.
Presentation parameters remain separate and apply after input decoding.

## Roads

Send one record per **actual land approach**, with its independently measured
clockwise bearing from north. Keep both sides of a continuing route even when
they are not 180 degrees apart; use the same `route_id` for those two records.
`through: true` is a hint and never creates an exit.

| Source meaning | `group` | `kind` |
| --- | --- | --- |
| Known land-road class | `roads` | `royal`, `main`, `market`, `town`, `local` |
| Known trail class | `trails` | `trail`, `footpath` |
| Road group without a class | `roads` | `road` |
| Trail group without a class | `trails` | `foot` |
| Sea, air or trade-only network without a land approach | — | Exclude from land approaches. |

Do not transmit UI labels such as `"roads / royal"` as a kind. `local` is accepted,
but an adapter should not invent it for missing source classes. `relief` and
`followsRiver` carry optional city growth hints. See [road inputs](api.md#roads).

Village approaches preserve source provenance as they join shared internal
streets. Drawn village street classes can change to `town`, `local` or `footpath`;
a small roadside hamlet can retain a major through road. City outputs use their
legacy road/foot categories and gate matching. Do not assume identical feature
counts or names in both engines.

An explicit `roadBearings: []` means no external approaches. Omitted approaches
also produce none in villages; the city planner retains its legacy random-gate
fallback when the field is absent.

## Water and physical units

The [water-context v1 specification](water-context-v1.md) applies to both physical
layouts through their shared site reader.

| Input | Both layouts |
| --- | --- |
| `coastlineGeometry` | Filled polygons in burg-local metres |
| `rivers` | Centreline, positive `widthM`, optional per-vertex `widthsM` and `meander: false` |
| `oceanBearing` | Generated coast fallback |
| `waterContext` | Validated survey/unknown-unit mode |

Positive x points east and positive y south. Do not send geographic coordinates
or old city mesh coordinates. `port` controls infrastructure, not water
visibility. A `coastal` biome chooses artwork but does not itself add an ocean.

A nonempty `coastlineGeometry` array represents **filled areas**, not bank lines.
Include all relevant water polygons and preserve narrow channels and bends. For
rivers, supply a centreline with width or a filled polygon, not duplicate
representations. `followsRiver` alone creates no water.

`widthsM`, when present, must contain one positive metre width per centreline
vertex. `meander: false` preserves supplied bends. FMG flow-model estimates carry
`widthSource: 'fmg-local-width-model'`; these produce an `approximate` water result
and a `water-river-width-modelled` diagnostic in the metadata. They do not claim measured
river-bank accuracy. An optional river `id` retains source identity.
`courseSource: 'fmg-catmull-rom-0.1'` identifies an adaptively flattened smooth
FMG course. It is preserved without additional procedural meandering.

For a river-port city, set `port: true`, `harbourWaterKind: 'river'`, and
`harbourRiverId` matching the associated `rivers[].id`. The physical planner can
place the town beside that bank while preserving the river's original geometry.
The source burg stays at `(0, 0)`; output `placement.offsetM` records the generated
town centre. This metadata is included in the model, preview session and GeoJSON.
An unmatched river identifier does not select another nearby river.

FMG cell adjacency can instead express the semantic relationship
`waterfront: { riverId?, shoreKind?: 'ocean' | 'lake', shoreFeatureId? }`.
This explicitly authorizes local waterfront inference: marker offsets do not
separate the settlement from its associated water. It works for hamlets, villages
and cities independently of `port`, and can request both river and coast.
Associated source geometry must be included even when the cartographic marker
lies outside that river's normal survey reach. The result reports approximate
placement and the applied transformations. Exact surveyed inputs without this
relationship continue to retain their water coordinates.

For measured water, carry summaries, polygon associations, declared geometry
error and survey coverage together. An empty measured survey suppresses the
legacy coast; unknown units remain a diagnostic state. URL compression/length
problems must not fall back to a flat URL that loses measured-water semantics.
Simplify only within the declared physical error budget, or show an encoding error.
There is no automatic iframe resurvey protocol.

## Flat parameters

The flat tier is convenient for manual examples:

```text
https://settlemaker.com/fmg?name=Ashford&pop=300&seed=2&biome=temperate&plaza=1&temple=1&roads=18:main,142:town,267:local
```

| Parameter | Parsed meaning |
| --- | --- |
| `group` | Optional [burg group](api.md#special-burgs), equivalent to `burg.group` in the packed input. |
| `name` | Name; default derived from seed/population if omitted. |
| `pop` | Finite population; defaults to 300. |
| `engine` | `auto` (default), `village` or `city`; saved as `burg.engine` in compressed inputs. Invalid values throw an `engine` error. |
| `seed` | Optional numeric seed. |
| `port`, `citadel`, `walls`, `plaza`, `temple`, `shanty`, `capital`, `trade` | True for `1` or `true`; otherwise false. |
| `biome` | Local vegetation and cover with a valid `koppen`. On its own accepts a native region, FMG biome, Köppen code or class name. |
| `koppen` | Köppen code or class name. Sets climate, terrain colours, regional architecture and crops. |
| `urbanDensity`, `coreCapacity` | Optional positive numbers. |
| `oceanBearing` | Generates a coast at this bearing, clockwise from north in degrees. Omit for an inland settlement. |
| `river` | `1` generates a seeded river. With a coast, it flows into the sea. Supplied water surveys take precedence. |
| `riverBearing` | Downstream direction in degrees clockwise from north for `river=1`. Omit for a seeded direction. If present, `oceanBearing` takes precedence. |
| `wallType` | With `walls=1`, choose `palisade`, `rubble` or `curtain`. Omit for Auto. Through 1,000 residents the default is wood, or rubble in deserts. Larger settlements use stone curtains. |
| `henge` | `1` requests one roadside stone circle where a dry clearing fits. `0` disables it. Omit for an 8% chance in village layouts. Independent of `temple`. |
| `fishing` | `1` requests fishing piers. `beach` requests a single shore landing for a skiff. Both work with or without a harbour. `0` disables them. Omit to keep automatic FMG behaviour. |
| `harbourSize` | Use `port=1` with `small` or `large` on a river or coast. Omit `port` for no harbour. Large coastal ports with at least 10,000 residents can excavate an inland dock on a supplied coastline or one generated from `oceanBearing`. If there is no safe site, the port uses the original shore without reserving land for a dock. |
| `roads` | Comma-separated `bearing[:class[:through]]` records. |

`roads=36:main:through,209:main:through,117:town` supplies all three approaches.
Bearings wrap into `[0, 360)`; default class is `main`. Valid flat classes are the
seven land classes in `ROUTE_CLASS_ORDER`; legacy/group aliases are not accepted
by this flat syntax. Invalid classes or continuation tokens throw a `roads` error.
Flat records cannot carry route IDs, relief, river following or measured water.

With no data fields, `parseSettlementUrl` chooses a demo input and seed. That
includes a URL containing only presentation fields. A URL with explicit input and
a resolved seed is reproducible within the same deployed generator version; the
bare demo URL intentionally is not.

## Countryside

The `farmland` query option applies to both flat and compressed inputs. Omit it
to include fields and outer woodland up to 1,000 residents and skip them above
1,000, regardless of layout. Use `farmland=1` for the full landscape or
`farmland=0` for the closer settlement frame. This preserves rural homes,
population and water data. Pass the parsed override to the generation options.
For a fragment payload put the option before the hash, as in
`/fmg?farmland=1#i=…`.

## Presentation

| Parameter | Used by | Meaning |
| --- | --- | --- |
| `fieldBorders` | Both | `auto` (default), `open`, `hedges` or `trees`. Field planting changes the drawing only. |
| `theme` | Both | Named palette; omitted retains natural biome colours. |
| `style` | Both | Compressed JSON with partial `RenderTheme` overrides. |
| `villageTheme` | Village | One of `temperate`, `desert`, `tundra`, `tropical`, `coastal`. |

With farmland enabled, temperate and coastal biomes, grassland, temperate
deciduous forest and temperate rainforest support planted margins. With no
explicit biome, the climate alone determines eligibility. For Cfa, Cfb, Dfa,
Dfb or an unspecified climate, `auto` mixes hedges and occasional trees,
using hedges alone on the coast. Csa, Csb, Dsa and Dsb use rows of trees.
Other combinations keep open margins even with a planting override.
Use `fieldBorders=open` to keep the fields without planting their boundaries.

Shared palette keys are `default`, `classic`, `parchment`, `blueprint`, `bw`, `ink`,
`night`, `ancient`, `colour`, `simple`. `default` aliases `parchment`; `classic` selects the
original classic palette. The parser returns the name; a renderer must validate it against
`PALETTES` and display an unknown-palette error itself.

`style` accepts hex colour fields, nullable water colours, finite theme numbers
and a finite `{dx, dy}` shadow offset. Unknown fields/wrong value shapes are dropped
by `sanitizeThemeOverrides`. Accepted material keys include `smInk`, `smStone`,
`smTimber`, `smVoid`, `smCanopy1`, `smCanopy2`, alongside the geometry style fields in
[RenderTheme](../src/output/render-theme.ts). This is not arbitrary CSS.

Historical `villageTheme` links are translated into shared regional surface
colours in `themeOverrides`. Unknown names still throw a `villageTheme` error.
New integrations should use `biome`, `theme` and `style`. Explicit `style` fields
take precedence over migrated regional colours. All generation is physical.

**Skins are a direct library feature.** There is no `skin=` URL option, remote skin
fetch, or embedded skin definition in this protocol. A host that offers a skin
picker must explicitly load a definition and pass the resulting handle to the
library API. There is also no `symbols=` or `fit=` URL option in this parser.

## Implementing a renderer

```js
import { parseSettlementUrl, generateSettlement } from 'settlemaker';

// In a browser page:
const parsed = await parseSettlementUrl(new URLSearchParams(location.search));
const result = generateSettlement(parsed.burg, {
  seed: parsed.seedOverride,
  farmland: parsed.farmland,
  fieldBorders: parsed.fieldBorders,
  theme: parsed.paletteName,
  style: parsed.themeOverrides,
});
// Display result.svg. Inspect result.model.waterContextResult for diagnostics.
```

Wrap parsing/generation in your page's error handler. `UrlCodecError.reason` can
be `base64`, `inflate`, `json`, `version`, `shape`, `villageTheme`, `roads`, `engine` or `farmland`.
Fatal water errors use `WaterContextError.waterContextResult`. Keep errors visible
without interaction in previews. Successful maps retain nonfatal issues in
model and session metadata without a diagnostic banner. See
[embedding and zoom](fmg-embed-zoom.md).

## Deployment and compatibility

Pin the renderer to a tested library release before enabling the corresponding
measured-water inputs in the sending application.
Validate preview and external-open links together. Do not infer website support
from the npm `latest` tag.

Payload v1 evolves through optional additions. Breaking changes to the envelope
require a new version; decoders reject an unsupported version. Geometry changes
can occur without a URL or GeoJSON version bump, so save the package/build version
with any cached preview or generated IDs.

[Current generated fixtures and preview links](gallery.md) · [Input API](api.md)

## Atlas SVG exchange

On deployments supporting this exchange, keep the existing link and set
`atlas=1` in its query, for example `/fmg?atlas=1#i=…`. Pass the full URL to
a new iframe with a layout size. The survey lives in the fragment and never
reaches the HTTP server. An HTTP fetch of this URL returns viewer HTML.

1. Install a message listener, then navigate the frame. On load, send
   `frame.contentWindow.postMessage({ type: 'settlemaker:export-svg' }, url.origin)`.
2. Accept a reply only from that frame and the expected origin. The viewer
   replies once with `{ type: 'settlemaker:svg', image }` after the plan and
   artwork are ready. The image is an `image/svg+xml` Blob or null on failure.
3. Decode a temporary object URL in an image, draw it at the desired resolution,
   then revoke the URL. Clean up the listener and frame on success, failure
   or timeout. FMG uses a 20 second timeout and embeds a 1,600 px wide JPEG.

Ordinary previews stay interactive. This exchange uses browser messages and
requires no cross-origin HTTP read permission.
