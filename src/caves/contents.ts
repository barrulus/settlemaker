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

// Small ink drawings in a 32-unit square centred at the origin. The editor
// swatches and the downloadable map use the very same vectors.
const symbols: Record<CaveSymbol, string> = {
  book: `<g transform="rotate(-16)"><rect x="-9" y="-11" width="18" height="23" rx="2" fill="#784b32"/><path d="M-7 7H9V10H-7Z" fill="#fff1cb"/><rect x="-9" y="-12" width="18" height="20" rx="2" fill="#a73e31"/><path d="M-5-12V8M-2-2L2-7 6-2 2 3Z" stroke="#efc878"/></g>`,
  cat: `<path d="M5 10Q16 7 12-6" stroke-width="5"/><path d="M5 10Q16 7 12-6" stroke="#e49643" stroke-width="2.4"/>
    <ellipse cy="4" rx="7" ry="9" fill="#db8637"/><path d="M-9-2L-9-13-3-9H3L9-13 9-2Q0 9-9-2Z" fill="#f5b355"/>
    <path d="M-5-5V-3M5-5V-3M-1-1H1M-8-1L-13-2M8-1L13-2"/><path d="M-3 6H3L2 11H-2Z" fill="#fff2cc" stroke="none"/>`,
  dog: `<path d="M4 10Q13 10 12 2" stroke-width="4"/><ellipse cy="4" rx="7.5" ry="9" fill="#a46842"/>
    <path d="M-7 3H7V6H-7Z" fill="#b93823"/><ellipse cy="-4" rx="9" ry="8" fill="#dda066"/>
    <path d="M-6-11Q-14-10-12 0Q-9 3-6-11ZM6-11Q14-10 12 0Q9 3 6-11Z" fill="#663f2a"/>
    <ellipse cy=".5" rx="5" ry="3.5" fill="#fff0cd"/><path d="M-4-6V-5M4-6V-5M-1-1H1" stroke-width="2.5"/>`,
  guard: `<path d="M-9 12L-7 0H6L9 12Z" fill="#a63f2e"/><path d="M-7-3H7V4L0 8-7 4Z" fill="#788895"/>
    <path d="M-9-3Q-9-12 0-12Q9-12 9-3V-1H-9Z" fill="#c4cfd0"/><path d="M0-12V6M-7 1H7" stroke-width="2.4"/>
    <path d="M-2-12H2V-1H-2Z" fill="#e7ae48"/><path d="M-10 4L-5 2 0 4Q0 11-5 13Q-10 11-10 4Z" fill="#365875"/><path d="M-5 4V10M-8 6H-2" stroke="#ffcf70"/>`,
  key: `<g transform="rotate(-42)"><path d="M-4-2H13V4H10V2H7V6H4V2H-4Z" fill="#e7a943"/>
  <circle cx="-7" r="6.5" fill="#ffd669"/><circle cx="-7" r="3" fill="#644126"/>
  <path d="M-10-3Q-7-6-4-3M1-.5H11" stroke="#fff5aa"/></g>`,
  shield: `<path d="M-11-9L0-13 11-9Q12 6 0 13Q-12 6-11-9Z" fill="#d2a555"/>
  <path d="M-8-7L0-10V10Q-9 4-8-7Z" fill="#8b3230"/><path d="M0-10L8-7Q9 4 0 10Z" fill="#f3dfb4"/>
  <path d="M0-6L4-1 0 5-4-1Z" fill="#ecb74a"/>`,
  pickaxe: `<path d="M-9 11L7-11" stroke-width="5.5"/><path d="M-9 11L7-11" stroke="#c37d3e" stroke-width="2.5"/>
  <path d="M-8-13Q11-13 13 6L5-4 2-6Z" fill="#83999c"/><path d="M-5-12Q6-10 10 0" stroke="#dce2d5"/>`,
  lantern: `<circle r="15" stroke="none" fill="#f9a922" opacity=".3"/><circle cy="-9" r="4.5" stroke-width="2"/>
  <path d="M-7-6H7V9H-7Z" fill="#ffbd34"/><path d="M-3 6L0-4 3 6Z" stroke="none" fill="#fffaab"/>
  <path d="M-4-9H4L9-5H-9ZM-7 7H7L9 11H-9Z" fill="#9d5b2b"/><path d="M-5-5L-4 7M5-5L4 7"/>`,
  urn: `<path d="M-7-10H7L5-6C15-1 7 6 4 9L6 12H-6L-4 9C-7 6-15-1-5-6Z" fill="#b8643f"/>
  <path d="M-8-3H8L9 2H-9Z" fill="#e4bb68"/><path d="M-6 0L-3-2 0 0 3-2 6 0M-6-7H6M-4 9H4"/>
  <ellipse cy="-10" rx="7" ry="2" fill="#594239"/>`,
  relic: `<path d="M-12 8L-14-7-6-1 0-11 6-1 14-7 12 8Z" fill="#eab04d"/>
  <path d="M-11 4H11V9H-11Z" fill="#ffe390"/><path d="M0-4L4 1 0 6-4 1Z" fill="#b92738"/>
  <circle cx="-8" cy="3" r="1.8" fill="#3a928e"/><circle cx="8" cy="3" r="1.8" fill="#3a928e"/>`,
  rat: `<path d="M-6 4Q-15 3-12-6Q-10-11-4-10" stroke="#7a423e" stroke-width="2.1"/>
  <path d="M-9 0C-7-10 2-9 7-3L14 4Q4 10-4 7Q-11 6-9 0Z" fill="#77645d"/>
  <circle cx="2" cy="-4" r="4" fill="#d49b89"/><circle cx="7" cy="1" r="1.3" fill="#241916"/>
  <path d="M10 4L13 9M6 4L9 10" stroke-width=".9"/>`,
  slime: `<path d="M-13 6Q-12 2-9 0Q-9-10 0-11Q9-10 10 1Q18 6 10 10H-9Q-14 11-13 6Z" fill="#7caf50"/>
  <path d="M-8 0Q-7-8 0-8" stroke="#d7f999" stroke-width="3"/>
  <path d="M-3 0V3M5 0V3" stroke-width="3"/><path d="M0 5Q1 6 2 5"/>`,
  ghost: `<path d="M-11 11Q-8 7-10 0C-14-18 12-17 10-2Q9 7 13 10L6 7 2 12-2 8-6 12-7 8Z" fill="#d7f4e9"/>
  <path d="M-6-6Q-4-10 2-9" stroke="white" stroke-width="2"/>
  <path d="M-4-3V0M4-3V0" stroke-width="3.5"/><ellipse cy="4" rx="1.7" ry="2" fill="#31474b"/>`,
  beetle: `<path d="M-5-6L-10-7-12-11M5-6L10-7 12-11M-7 0H-12L-14-2M7 0H12L14-2M-6 6L-10 8-11 12M6 6L10 8 11 12" stroke-width="2.2"/>
  <ellipse cy="2" rx="8" ry="10" fill="#2c7d71"/><path d="M0-4V12M-4-8L-6-12M4-8L6-12"/>
  <path d="M-6-5Q0-16 6-5Q0 0-6-5Z" fill="#24363c"/><path d="M-5 1V5M4 0V4" stroke="#b3d379" stroke-width="2"/>`,
  chest: `<rect x="-12" y="-10" width="24" height="20" rx="3" fill="#884529"/>
    <path fill="#c87534" d="M-12 0V-6Q-12-10-7-10H7Q12-10 12-6V0Z"/>
    <path d="M-10-6H10M-10 5H10" stroke="#efb65c"/>
    <path fill="#f5bb48" d="M-9-10H-6V10H-9ZM6-10H9V10H6Z"/>
    <path d="M-12 0H12"/><rect x="-3.5" y="-2" width="7" height="7" rx="1" fill="#ffdf71"/>
    <path d="M0 .4V2.3" stroke-width="2"/>`,
  campfire: `<circle r="14" fill="#ffba39" stroke="none" opacity=".29"/>
    <path d="M-10 5L9 11M-9 11L10 5" stroke-width="5"/>
    <path d="M-10 5L9 11M-9 11L10 5" stroke="#a35930" stroke-width="2"/>
    <path d="M-1 7C-8 7-11 1-7-7L-4-3Q2-8-1-14Q8-10 6-3L9-5C12 2 7 7-1 7Z" fill="#eb5726"/>
    <path d="M-2 6Q-6 4-4 0L-2 2 2-6Q9 6-2 6Z" fill="#ffe85b" stroke="none"/>`,
  supplies: `<g transform="rotate(-12)">
    <rect x="-11" y="-11" width="16" height="17" rx="1" fill="#bd793d"/>
    <path d="M-9-9L3 4M-9 4L3-9" stroke-width="4"/>
    <path d="M-9-9L3 4M-9 4L3-9" stroke="#ebbd7b" stroke-width="2"/></g>
    <path d="M-2 1V7C-2 13 12 13 12 7V1" fill="#9d5932"/>
    <ellipse cx="5" cy="1" rx="7" ry="6" fill="#e8ae5e"/>
    <path d="M-2 4Q5 11 12 4M1-2L8 3M3-3L10 2" fill="none"/>`,
  bones: `<path d="M-10 3L10 11M10 3L-10 11" stroke-width="5"/>
    <path d="M-10 3L10 11M10 3L-10 11" stroke="#fff5ce" stroke-width="2"/>
    <path d="M-5 1C-13-1-10-12 0-12S13-1 5 1L4 6H-4Z" fill="#fff6dc"/>
    <g fill="#49352c" stroke="none"><circle cx="-4" cy="-4" r="2.7"/><circle cx="4" cy="-4" r="2.7"/>
    <path d="M0-2L2 1H-2Z"/></g><path d="M-1 4V6M1 4V6"/>`,
  bat: `<path d="M0-2Q-6-12-15-8Q-11-5-12 3Q-7 0-6 7Q-2 4 0 10Q2 4 6 7Q7 0 12 3Q11-5 15-8Q6-12 0-2Z" fill="#51435f"/>
    <path d="M-11-7Q-6-7-5 3M11-7Q6-7 5 3" fill="none" stroke="#99819e"/>
    <path d="M-4-7L0-4 4-7 3 1 0 6-3 1Z" fill="#342538"/>
    <path d="M-1.5-2V-1M1.5-2V-1" stroke="#ffc27a"/>`,
  spider: `<path d="M-12-6L-8-10-3-3M-13 1L-9-4-3 0M-12 8L-10 2-4 1M-8 12L-7 7-2 3M12-6L8-10 3-3M13 1L9-4 3 0M12 8L10 2 4 1M8 12L7 7 2 3" stroke-width="2.2" fill="none"/>
    <ellipse cy="-4" rx="6" ry="7" fill="#342c35"/><circle cy="4" r="4.5" fill="#463341"/>
    <path d="M-3-8L0-6 3-8 0-1Z" fill="#e3513c" stroke="none"/>
    <path d="M-1.5 5V6M1.5 5V6" stroke="#ffe8b8"/>`,
  snake: `<path d="M-12 9C-4 13 9 11 8 5S-9 6-9-1 4-8 5-5" fill="none" stroke-width="7"/>
    <path d="M-12 9C-4 13 9 11 8 5S-9 6-9-1 4-8 5-5" fill="none" stroke="#559050" stroke-width="4"/>
    <path d="M-10 9Q1 12 5 8M-5 1Q1 1 6 3M-6-4L0-6" stroke="#f6d556" fill="none" stroke-dasharray="1 4"/>
    <path d="M10-7L13-9M13-9L13-12M13-9H15" fill="none" stroke="#ae3926"/>
    <path d="M1-8L6-11 11-8 10-4 4-2 2-3Z" fill="#79a448"/>
    <circle cx="6.5" cy="-7" r="1.3" fill="#251909"/>`,
  salamander: `<path d="M-3-3L-9-6-10-9M2-1L10 0 11-3M-2 2L-9 3-8 7M-1 5L3 11 7 11" stroke-width="3" fill="none"/>
    <path d="M10-12Q13-6 6-4C3 0 6 6-4 8Q-10 9-12 14Q-13 6-6 4C2 1-6-3 0-7Q1-14 10-12Z" fill="#ca542c"/>
    <path d="M-7 6L0 2 1-4 4-8" stroke="#ffcf59" stroke-width="2.3" stroke-dasharray="1 4" fill="none"/>
    <path d="M5-10H6M8-7H9" stroke-width="2.4"/>`,
};

export function caveSymbol(kind: CaveSymbol) {
  if (!Object.hasOwn(symbols, kind)) throw new RangeError('Unknown cave symbol');
  return `<g stroke="#332422" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.45" fill="none">${symbols[kind]}</g>`;
}
