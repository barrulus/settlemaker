import { BIOMES, type Biome } from '../appearance/biomes.js';
import { svgBody, unchanged } from '../assets/art-files.js';
import { skinSvg } from '../assets/skin-svg.js';
import { groups, stamp } from './natural/stamps.js';
import { UNDERGROUND_CONTENTS, type CaveSymbol } from './contents.js';
import { UNDERGROUND_KINDS, type UndergroundKind } from './underground.js';

// Drawings referenced by scenes, room furnishings and access points, including
// upper floors, industrial and religious presets, and both damage states.
// Doors, curtain walls and rails are drawn to fit the survey, not stamped.
const fittings: Record<UndergroundKind, string> = {
  cave: 'basalt ice limestone scree',
  mine: 'brazier cart crates hoist ore scree support workbench',
  dungeon: 'bars bed bench bookcase brazier chair column crates debris fallen-door lectern moss rack relic rug stairs standard table',
  crypt: 'altar broken-column broken-tomb column debris fallen-door moss ossuary rug sarcophagus split-altar',
  house: 'tree-a tree-b altar anvil barrel bed bench bookcase brazier broken-column chair chest column counter crates debris desk fallen-door firewood font forge grain-bin hearth hoist keep lectern mill-drive millstone moss pew produce rack relic rug sacks settee split-altar stairs standard stove table waterwheel well winch window workbench',
  castle: 'tree-a tree-b altar barrel bars bed bench bookcase brazier cart chair column counter crates debris desk fallen-door firewood hearth keep lectern moss rack rug sacks split-altar stairs standard stove table tower training-post well winch window',
};

export const PLAN_VIEW_BOX = '-50 -50 100 100';
export function planSlots(generator: UndergroundKind): string[] {
  if (!UNDERGROUND_KINDS.includes(generator)) throw Error('Choose a plan pack with a valid generator');
  const { items, creatures } = UNDERGROUND_CONTENTS[generator];
  const names = new Set([...fittings[generator].split(' '), ...items, ...creatures]);
  return [...names].sort().flatMap(name => BIOMES.map(biome => 'sm-plan-' + name + '--' + biome));
}

export interface PlanPackDefinition {
  version: 1;
  generator: UndergroundKind;
  id: string;
  name: string;
  /** Opt in to a built-in surface treatment. Imported artwork never supplies executable code. */
  scene?: 'fieldstone';
  glyphs?: Record<string, { body: string }>;
}
declare const validated: unique symbol;
export interface PlanArt {
  readonly generator: UndergroundKind;
  readonly name: string;
  readonly id: string;
  readonly scene?: 'fieldstone';
  readonly [validated]: true;
}
const packs = new WeakMap<PlanArt, Map<string, string>>();

export function createPlanArt(def: PlanPackDefinition): PlanArt {
  if (!def || def.version !== 1 || typeof def.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(def.id)
      || typeof def.name !== 'string' || !def.name.trim()
      || (def.scene !== undefined && def.scene !== 'fieldstone')
      || Object.keys(def).some(k => !['version', 'generator', 'name', 'id', 'glyphs', 'scene'].includes(k)))
    throw Error('Expected a version 1 plan pack with a lowercase id, name and generator');
  const allowed = new Set(planSlots(def.generator));
  const bodies = new Map<string, string>();
  if (def.glyphs !== undefined) {
    if (!def.glyphs || typeof def.glyphs !== 'object' || Array.isArray(def.glyphs)) throw Error('Expected plan glyphs');
    for (const [id, glyph] of Object.entries(def.glyphs)) {
      if (!allowed.has(id)) throw Error(id + ': unknown slot for ' + def.generator);
      if (typeof glyph?.body !== 'string' || !glyph.body.trim() || Object.keys(glyph).length !== 1)
        throw Error(id + ': expected a drawing with a body');
      bodies.set(id, skinSvg(glyph.body, id, 'custom-' + id));
    }
  }
  const art = Object.freeze({ generator: def.generator, name: def.name, id: def.id, ...(def.scene ? { scene: def.scene } : {}) }) as PlanArt;
  packs.set(art, bodies);
  return art;
}

export function planDrawing(art: PlanArt | undefined, kind: UndergroundKind, name: string, biome: Biome) {
  if (art === undefined) return undefined;
  const bodies = packs.get(art);
  if (!bodies || art.generator !== kind) throw Error('Expected validated artwork for ' + kind);
  return bodies.get('sm-plan-' + name + '--' + biome);
}

export async function readPlanPack(files: ReadonlyMap<string, string>): Promise<PlanPackDefinition> {
  const manifest = files.get('pack.json');
  if (!manifest) throw Error('Choose the folder containing pack.json.');
  const def: PlanPackDefinition = JSON.parse(manifest);
  createPlanArt(def);
  const allowed = new Set(planSlots(def.generator));
  const originals = JSON.parse(files.get('natural.json') ?? '{}');
  for (const [file, svg] of files) {
    if (!/\.svg$/i.test(file)) continue;
    const id = /^icons\/(sm-plan-[a-z-]+)\.svg$/.exec(file)?.[1];
    if (!id || !allowed.has(id)) throw Error(file + ': unknown slot for ' + def.generator);
    if (await unchanged(svg, originals[file])) continue;
    const glyphs = def.glyphs ??= {};
    if (glyphs[id]) throw Error(file + ': duplicate drawing in pack.json');
    glyphs[id] = { body: svgBody(file, svg, PLAN_VIEW_BOX) };
  }
  createPlanArt(def);
  return def;
}

// A centred 32-unit fragment for editor swatches. Namespace gradients
// so separate symbols can share the same page as a complete plan.
export function caveSymbol(kind: CaveSymbol, biome: Biome = 'temperate', art?: PlanArt) {
  if (![...groups.Items, ...groups.Creatures].includes(kind)) throw new RangeError('Unknown cave symbol');
  const custom = art && planDrawing(art, art.generator, kind, biome);
  const body = (custom ?? stamp(kind, biome))
    .replace(/^<svg[^>]*>|<\/svg>$/g, '')
    .replace(/(id="|url\(#)([\w-]+)/g, '$1swatch-' + kind + '-' + biome + '-$2');
  return '<g transform="scale(.32)" stroke-linecap="round" stroke-linejoin="round">' + body + '</g>';
}
