# Natural plans

The 81 drawings in this collection have five regional editions each. Every file under
`individual/` is a standalone 100-unit SVG centred on the origin. The
[manifest](symbols.json) lists IDs, view boxes, categories, tags and biomes.
The drawings use the [symbol licence](../LICENSE) and [credits](../CREDITS).

The six plan generators share this artwork. The renderer fits walls, doors, stairs and
entrances to live surveys. It keeps cave geology independent of the biome and places
ore only at working faces. Moss and mushrooms are available for manual use.
Crypts and ruined plans omit light sources. A lantern in a saved ruined building
remains in its slot with the lamp extinguished.

```js
import { planUnderground, renderUnderground } from 'settlemaker';

const plan = planUnderground({ kind: 'house', preset: 'tavern', seed: 381 });
const svg = renderUnderground(plan, { biome: 'coastal' });
```

Pass the same biome option to `renderCave` or the editor's `caveSymbol`.
The default is temperate. Other choices are coastal, desert, tropical and tundra.
The plan itself is unchanged when switching palettes.

Run `npm run build:plans` from the engine root to regenerate the collection from
`src/caves/natural/stamps.ts`. The ground texture in full maps is an embedded
seamless grain tile. The outdoor trees and shrubs in `textures.ts` are the ten
Natural plant samples listed in `materials.ts`, from the SettleMaker Web
Natural catalogue at a596fc2. Individual downloads contain only vectors.
