import type { Biome } from '../appearance/biomes.js';
import { groups, stamp } from './natural/stamps.js';
import { SeededRandom } from '../utils/random.js';
import type { RoomUse, UndergroundPlan } from './underground.js';

export const CAVE_ITEMS = ['chest', 'campfire', 'supplies', 'bones'] as const;
export const CAVE_CREATURES = ['bat', 'spider', 'snake', 'salamander'] as const;
export const UNDERGROUND_CONTENTS = {
  house: { items: ['book', 'lantern', 'key', 'supplies'], creatures: ['cat', 'dog', 'rat', 'spider'] },
  castle: { items: ['shield', 'chest', 'key', 'relic'], creatures: ['guard', 'dog', 'rat', 'ghost'] },
  cave: { items: CAVE_ITEMS, creatures: CAVE_CREATURES },
  dungeon: { items: ['chest', 'key', 'shield', 'supplies'], creatures: ['rat', 'spider', 'slime', 'snake'] },
  mine: {
    items: ['pickaxe', 'lantern', 'supplies', 'campfire'],
    creatures: ['bat', 'rat', 'beetle', 'salamander'],
  },
  crypt: { items: ['urn', 'relic', 'bones', 'chest'], creatures: ['ghost', 'spider', 'rat', 'bat'] },
} as const;
type Catalogue = (typeof UNDERGROUND_CONTENTS)[keyof typeof UNDERGROUND_CONTENTS];
export type CaveItem = Catalogue['items'][number];
export type CaveCreature = Catalogue['creatures'][number];
export type CaveSymbol = CaveItem | CaveCreature;
export interface CaveContents {
  /** One slot per chamber, in chamber number order. Null leaves a slot empty. */
  items: (CaveItem | null)[];
  creatures: (CaveCreature | null)[];
}

function scatter<T>(rng: SeededRandom, count: number, choices: readonly T[], fraction: number) {
  const indices = Array.from({ length: count }, (_, i) => i);
  const result = Array<T | null>(count).fill(null);
  const offset = rng.int(0, choices.length);
  for (let i = 0; i < Math.round(count * fraction); i++) {
    const [index] = indices.splice(rng.int(0, indices.length), 1);
    result[index] = choices[(i + offset) % choices.length];
  }
  return result;
}

// Preserve the seeded density and empty slots, with room-specific choices
// for the house presets. Manual edits still use the whole house catalogue.
const houseItems: Partial<Record<RoomUse, CaveItem>> = {
  'Meal floor': 'supplies',
  'Stone floor': 'lantern',
  'Cap floor': 'lantern',
  'Hopper floor': 'supplies',
  'Flour store': 'supplies',
  Forge: 'lantern',
  'Fuel store': 'supplies',
  'Tool room': 'key',
  Workshop: 'supplies',
  Warehouse: 'supplies',
  'Grain store': 'key',
  'Grain bin': 'supplies',
  'Weighing room': 'book',
  'Sales floor': 'book',
  Stockroom: 'key',
  'Packing room': 'supplies',
  'Temple hall': 'lantern',
  Sanctuary: 'lantern',
  Nave: 'book',
  Choir: 'book',
  Chancel: 'book',
  Scriptorium: 'book',
  'Chapter house': 'book',
  'Abbey church': 'book',
  Refectory: 'supplies',
  Infirmary: 'supplies',
  'Guest room': 'key',
  'Private suite': 'key',
  Reception: 'key',
  Treasury: 'key',
  'Counting office': 'book',
  Archives: 'book',
  Library: 'book',
  Study: 'book',
  'Council room': 'book',
  'Assembly hall': 'book',
  Kitchen: 'supplies',
  Pantry: 'supplies',
  'Cask store': 'supplies',
  Cellar: 'lantern',
  Taproom: 'lantern',
  'Drinking hall': 'lantern',
};

/** Separate random streams keep the two layers independent of the terrain. */
export function populateCave(plan: UndergroundPlan): CaveContents {
  const n = plan.chambers.length;
  const choices = UNDERGROUND_CONTENTS[plan.kind];
  const seed = plan.kind === 'cave' ? plan.seed : plan.seed ^ Math.imul(plan.level - 1, 0x9e3779b9);
  const items = scatter(new SeededRandom(seed ^ 0x61cb), n, choices.items, 0.65);
  const creatures = scatter(new SeededRandom(seed ^ 0x3417), n, choices.creatures, 0.55);
  if (plan.kind === 'house' && plan.preset) {
    plan.chambers.forEach(({ use }, i) => {
      if (items[i]) items[i] = houseItems[use] ?? items[i];
      if (
        creatures[i] &&
        ['Guest room', 'Bedroom', 'Private suite', 'Reception hall', 'Parlour'].includes(use)
      )
        creatures[i] = i % 2 ? 'dog' : 'cat';
      if (creatures[i] && plan.level === 0) creatures[i] = i % 2 ? 'rat' : 'spider';
    });
  }
  return { items, creatures };
}

// A centred 32-unit fragment for editor swatches. Namespace gradients
// so separate symbols can share the same page as a complete plan.
export function caveSymbol(kind: CaveSymbol, biome: Biome = 'temperate') {
  if (![...groups.Items, ...groups.Creatures].includes(kind)) throw new RangeError('Unknown cave symbol');
  const body = stamp(kind, biome)
    .replace(/^<svg[^>]*>|<\/svg>$/g, '')
    .replace(/(id="|url\(#)([\w-]+)/g, '$1swatch-' + kind + '-' + biome + '-$2');
  return '<g transform="scale(.32)" stroke-linecap="round" stroke-linejoin="round">' + body + '</g>';
}
