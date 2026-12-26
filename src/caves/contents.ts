import { SeededRandom } from '../utils/random.js';
import type { CavePlan } from './plan.js';

export const CAVE_ITEMS = ['chest', 'campfire', 'supplies', 'bones'] as const;
export const CAVE_CREATURES = ['bat', 'spider', 'snake', 'salamander'] as const;
export type CaveItem = (typeof CAVE_ITEMS)[number];
export type CaveCreature = (typeof CAVE_CREATURES)[number];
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

/** Separate random streams keep the two layers independent of the terrain. */
export function populateCave(plan: CavePlan): CaveContents {
  const n = plan.chambers.length;
  return {
    items: scatter(new SeededRandom(plan.seed ^ 0x61cb), n, CAVE_ITEMS, 0.65),
    creatures: scatter(new SeededRandom(plan.seed ^ 0x3417), n, CAVE_CREATURES, 0.55),
  };
}

// Small ink drawings in a 32-unit square centred at the origin. The editor
// swatches and the downloadable map use the very same vectors.
const symbols: Record<CaveSymbol, string> = {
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
