import { svgBody } from '../assets/art-files.js';
import { BIOMES, type Biome } from '../appearance/biomes.js';
import { UNDERGROUND_CONTENTS } from './contents.js';
import { regions } from './natural/materials.js';
import { mix } from './natural/svg.js';
import { PLAN_VIEW_BOX, planSlots, type PlanPackDefinition } from './plan-art.js';
import type { UndergroundKind } from './underground.js';

// Only dye, timber and stone change with the local building materials.
// Keep identifying marks, animal coats, flame and metal highlights intact.
function edition(body: string, biome: Biome) {
  if (biome === 'temperate') return body;
  const { cloth, wood, stone } = regions[biome];
  const palette = new Map<string, string>();
  const tones = (base: string, swatches: Record<string, number>) => {
    for (const [source, light] of Object.entries(swatches)) {
      palette.set(source, mix(base, light < 0 ? '#2d2329' : '#fff0cd', Math.abs(light)));
    }
  };
  tones(cloth, { '#844133': -0.18, '#ad6552': 0.12, '#c77f67': 0.34, '#6d3a31': -0.37 });
  tones(wood, { '#694532': -0.42, '#876346': -0.16, '#a37b55': 0.09, '#c2996b': 0.34, '#dbb789': 0.55 });
  tones(stone, { '#756962': -0.46, '#aa9985': -0.08, '#d7c7ac': 0.34 });
  return body.replace(/#[0-9a-f]{6}\b/g, (value) => palette.get(value) ?? value);
}

// Share one set of editable masters between the offline builder and web
// editor. Expand only the active generator, keeping artwork out of the core bundle.
export function fieldstonePack(
  generator: UndergroundKind,
  sources: ReadonlyMap<string, string>,
): PlanPackDefinition {
  const glyphs: NonNullable<PlanPackDefinition['glyphs']> = {};
  const masters = new Map<string, string>();
  for (const slot of planSlots(generator)) {
    const [name, biome] = slot.slice('sm-plan-'.length).split('--');
    const source = sources.get(name);
    if (source === undefined) continue;
    let body = masters.get(name);
    if (body === undefined) {
      body = svgBody(name + '.svg', source, PLAN_VIEW_BOX).replace(/>\s+</g, '><');
      masters.set(name, body);
    }
    glyphs[slot] = { body: edition(body, biome as Biome) };
  }
  for (const name of Object.values(UNDERGROUND_CONTENTS[generator]).flat()) {
    for (const biome of BIOMES) {
      if (!glyphs['sm-plan-' + name + '--' + biome])
        throw Error('Missing ' + generator + ' ' + name + ' ' + biome);
    }
  }
  return { version: 1, generator, id: 'fieldstone', name: 'Fieldstone', glyphs, scene: 'fieldstone' };
}
