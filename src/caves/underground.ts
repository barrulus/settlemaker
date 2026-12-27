import { house, castle } from './buildings.js';
import { housePreset } from './house-presets.js';
import { RELIGIOUS_PRESETS, isReligiousPreset, religiousHouse } from './religious.js';
import { INDUSTRIAL_PRESETS, industrialHouse, isIndustrialPreset } from './industrial.js';
export { RELIGIOUS_PRESETS, isReligiousPreset, INDUSTRIAL_PRESETS, isIndustrialPreset };
import { survey, excavate, fitting, room, point } from './construction.js';
import { SeededRandom } from '../utils/random.js';
import {
  CAVE_SIZES,
  planCave,
  type Survey,
  type Position,
  type CavePlan,
  type CaveOptions,
  type Chamber,
} from './plan.js';

export const UNDERGROUND_KINDS = ['cave', 'dungeon', 'mine', 'crypt', 'house', 'castle'] as const;
export type UndergroundKind = (typeof UNDERGROUND_KINDS)[number];
export const HOUSE_PRESETS = [
  'house',
  'inn',
  'tavern',
  'guildhall',
  'manor',
  ...RELIGIOUS_PRESETS,
  ...INDUSTRIAL_PRESETS,
] as const;
export type HousePreset = (typeof HOUSE_PRESETS)[number];

export function firstLevel(kind: UndergroundKind, levels: number, preset?: HousePreset) {
  return kind === 'house' && preset === 'inn' && levels > 1 ? 0 : 1;
}

export const MAX_LEVELS = 5;
export function supportsLevels(kind: UndergroundKind) {
  return isBuilding(kind) || kind === 'dungeon' || kind === 'mine';
}

/** Above-ground floors for buildings, excluding the inn cellar. */
export function defaultLevels(
  kind: UndergroundKind,
  preset: HousePreset = 'house',
  size: CaveOptions['size'] = 'medium',
) {
  if (kind !== 'house') return supportsLevels(kind) ? 3 : 1;
  switch (preset) {
    case 'smithy':
    case 'workshop':
    case 'tavern':
    case 'temple':
      return 1;
    case 'house':
    case 'church':
      return size === 'small' ? 1 : 2;
    case 'manor':
    case 'guildhall':
    case 'inn':
      return size === 'large' ? 3 : 2;
    case 'windmill':
    case 'cathedral':
      return 3;
    default:
      return 2;
  }
}

export function isBuilding(kind: UndergroundKind) {
  return kind === 'house' || kind === 'castle';
}

// Dungeons and crypts share masonry damage with buildings, but descend underground.
export function supportsRuins(kind: UndergroundKind) {
  return isBuilding(kind) || kind === 'dungeon' || kind === 'crypt';
}

/** Scale all tokens and their hit targets to the size of the rooms. */
export function symbolScale(kind: UndergroundKind) {
  return kind === 'house' ? 0.42 : kind === 'castle' ? 0.68 : 1;
}

export interface UndergroundOptions extends CaveOptions {
  kind?: UndergroundKind;
  /** Side connections in addition to the routes required for access. */
  loops?: boolean;
  preset?: HousePreset;
  /** Buildings start at ground floor 1. Multi-storey inns also have a cellar at 0. */
  level?: number;
  levels?: number;
}
export type RoomUse =
  | 'Meal floor'
  | 'Stone floor'
  | 'Hopper floor'
  | 'Cap floor'
  | 'Flour store'
  | 'Forge'
  | 'Fuel store'
  | 'Tool room'
  | 'Finishing room'
  | 'Warehouse'
  | 'Packing room'
  | 'Grain store'
  | 'Grain bin'
  | 'Weighing room'
  | 'Sales floor'
  | 'Stockroom'
  | 'Portico'
  | 'Colonnade'
  | 'Temple hall'
  | 'Sanctuary'
  | 'Vestry'
  | 'Narthex'
  | 'Nave'
  | 'Side aisle'
  | 'Chancel'
  | 'Choir'
  | 'Crossing'
  | 'Transept'
  | 'Apse'
  | 'Baptistry'
  | 'Bell tower'
  | 'Belfry'
  | 'Organ loft'
  | 'Upper gallery'
  | 'Ringing chamber'
  | 'Cloister'
  | 'Abbey church'
  | 'Chapter house'
  | 'Scriptorium'
  | 'Refectory'
  | 'Dormitory'
  | 'Infirmary'
  | 'Abbot’s quarters'
  | 'Taproom'
  | 'Guest room'
  | 'Reception'
  | 'Cellar'
  | 'Drinking hall'
  | 'Cask store'
  | 'Back room'
  | 'Assembly hall'
  | 'Counting office'
  | 'Treasury'
  | 'Archives'
  | 'Council room'
  | 'Reception hall'
  | 'Banquet hall'
  | 'Servants’ hall'
  | 'Private suite'
  | 'Entrance hall'
  | 'Landing'
  | 'Kitchen'
  | 'Dining room'
  | 'Parlour'
  | 'Bedroom'
  | 'Study'
  | 'Pantry'
  | 'Nursery'
  | 'Watchtower'
  | 'Stair tower'
  | 'Strongroom'
  | 'Wardrobe'
  | 'Armoury'
  | 'Gatehouse'
  | 'Winch room'
  | 'Guard post'
  | 'Courtyard'
  | 'Inner ward'
  | 'Middle ward'
  | 'Gallery'
  | 'Stables'
  | 'Throne room'
  | 'Guardroom'
  | 'Vault'
  | 'Library'
  | 'Barracks'
  | 'Cell block'
  | 'Great hall'
  | 'Storeroom'
  | 'Sanctum'
  | 'Stairwell'
  | 'Ossuary'
  | 'Burial vault'
  | 'Chapel'
  | 'Mausoleum'
  | 'Ore face'
  | 'Hoist'
  | 'Workshop'
  | 'Loading bay';

export interface BuiltRoom extends Chamber {
  halfWidth: number;
  halfHeight: number;
  use: RoomUse;
  shape: 'square' | 'octagon' | 'rock' | 'round';
}
export interface Fitting extends Position {
  kind: 'door' | 'gate' | 'support' | 'cart' | 'pillar' | 'window';
  angle: number;
}
export interface LevelLink extends Position {
  to: number;
  kind: 'stairs' | 'hoist';
}
export interface Roof extends Position {
  halfWidth: number;
  halfHeight: number;
  round: boolean;
}
export interface CastleYard {
  use: 'Courtyard' | 'Middle ward' | 'Inner ward';
  centre: Position;
  outline: Position[];
  route: Position[];
  holes: Position[][];
}
export interface BuiltPlan extends Survey {
  preset?: HousePreset;
  /** The mill shaft stays fixed while the shell steps back around it. */
  mill?: { shaft: Position; wheel?: Position };
  /** Visible through a gallery or cloister, outside the active floor. */
  openBelow?: Pick<BuiltRoom, 'use' | 'x' | 'y' | 'halfWidth' | 'halfHeight'>[];
  garden?: Position & { halfWidth: number; halfHeight: number };
  /** The lower silhouette stays visible, but never contributes walkable cells. */
  roofs?: Roof[];
  court?: {
    outline: Position[];
    centre: Position;
    depth: number;
    gate: Position;
    curtains: [Position, Position][];
    innerGate?: Position;
    yards?: CastleYard[];
    /** Width of the wall walk on the inside of each ward. */
    walkWidth: number;
  };
  kind: Exclude<UndergroundKind, 'cave'>;
  seed: number;
  size: NonNullable<CaveOptions['size']>;
  chambers: BuiltRoom[];
  fittings: Fitting[];
  rails: Position[][];
  level: number;
  levels: number;
  links: LevelLink[];
}
export type UndergroundPlan = CavePlan | BuiltPlan;
const length = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y);
const choose = <T>(rng: SeededRandom, list: T[]) => list[rng.int(0, list.length)];

/** A passage is dug one axis at a time. Fittings sit on the actual wall
 * crossings so a stepped corridor can never leave a door out in the rock. */
function hall(p: BuiltPlan, points: Position[], radius = 1.25) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    excavate(
      p,
      point((a.x + b.x) / 2, (a.y + b.y) / 2),
      Math.abs(b.x - a.x) / 2 + radius,
      Math.abs(b.y - a.y) / 2 + radius,
    );
  }
}
function connect(p: BuiltPlan, a: BuiltRoom, b: BuiltRoom, horizontal: boolean) {
  const x = Math.round((a.x + b.x) / 2),
    y = Math.round((a.y + b.y) / 2);
  if (horizontal) {
    hall(p, [a, point(x, a.y), point(x, b.y), b]);
    fitting(p, 'door', a.x + a.halfWidth, a.y);
    fitting(p, 'door', b.x - b.halfWidth, b.y);
  } else {
    hall(p, [a, point(a.x, y), point(b.x, y), b]);
    fitting(p, 'door', a.x, a.y + a.halfHeight, 90);
    fitting(p, 'door', b.x, b.y - b.halfHeight, 90);
  }
}

// Keep the public seed constant. Adding a deeper level never rerolls the floors above it.
function floorSeed(seed: number, level: number) {
  return seed ^ Math.imul(level - 1, 0x9e3779b9);
}

function link(p: BuiltPlan, r: BuiltRoom, to: number) {
  const mine = p.kind === 'mine';
  r.use = mine ? 'Hoist' : 'Stairwell';
  const y = r.y + (r.y < p.height / 2 ? -3.35 : 3.35);
  p.links.push({ x: r.x, y, to, kind: mine ? 'hoist' : 'stairs' });
  if (to < p.level) p.entrance = point(r.x, y);
}

function dungeon(
  seed: number,
  size: BuiltPlan['size'],
  loops: boolean,
  level: number,
  levels: number,
  landing?: BuiltRoom,
) {
  const rng = new SeededRandom(floorSeed(seed, level));
  const [cols, rows, count] = { small: [3, 2, 5], medium: [4, 3, 9], large: [5, 4, 17] }[size];
  const p = survey('dungeon', seed, size, cols * 22 + 8, rows * 20 + 4, level, levels);
  // Grow a connected subset of rooms. The west entrance and the stairs in
  // the farthest room are chosen before any extra connections are added.
  const nodes = new Map<number, BuiltRoom>();
  const links = new Set<number>();
  const adjacent = (i: number) =>
    [i - 1, i + 1, i - cols, i + cols].filter(
      (j) =>
        j >= 0 && j < cols * rows && (Math.floor(i / cols) === Math.floor(j / cols) || i % cols === j % cols),
    );
  const roles: RoomUse[] = [
    'Great hall',
    'Vault',
    'Barracks',
    'Library',
    'Cell block',
    'Sanctum',
    'Storeroom',
  ];
  const first = landing
    ? Math.round((landing.y - 12) / 20) * cols + Math.round((landing.x - 17) / 22)
    : rng.int(0, rows) * cols;
  function add(id: number, use: RoomUse) {
    const x = 17 + 22 * (id % cols) + rng.int(-2, 3);
    const y = 12 + 20 * Math.floor(id / cols) + rng.int(-1, 2);
    const wide = use === 'Great hall';
    const r = room(
      p,
      x,
      y,
      wide ? 8 : rng.int(6, 9),
      wide ? 7 : rng.int(5, 8),
      use,
      wide || use === 'Sanctum' || (rng.bool(0.2) && use === 'Guardroom') ? 'octagon' : 'square',
    );
    nodes.set(id, r);
    return r;
  }
  function join(i: number, j: number) {
    const a = Math.min(i, j),
      b = Math.max(i, j);
    const key = a * cols * rows + b;
    if (links.has(key)) return;
    links.add(key);
    connect(p, nodes.get(a)!, nodes.get(b)!, b - a === 1);
  }
  let start: BuiltRoom;
  if (landing) {
    start = room(p, landing.x, landing.y, landing.halfWidth, landing.halfHeight, 'Stairwell', landing.shape);
    nodes.set(first, start);
    link(p, start, level - 1);
  } else {
    start = add(first, 'Guardroom');
    p.entrance.y = start.y;
    hall(p, [p.entrance, start]);
    fitting(p, 'door', start.x - start.halfWidth, start.y);
  }
  while (nodes.size < count) {
    const frontier = [...nodes.keys()].flatMap((i) =>
      adjacent(i)
        .filter((j) => !nodes.has(j))
        .map((j) => ({ i, j })),
    );
    // Prefer an unvisited row or column while the plan is still compact.
    const occupied = [...nodes.keys()];
    const outward = frontier.filter(
      ({ j }) =>
        !occupied.some((k) => k % cols === j % cols) ||
        !occupied.some((k) => Math.floor(k / cols) === Math.floor(j / cols)),
    );
    // Reserve a loop on the final step if we haven't grown any yet. A
    // corner of the traversed grid has a fourth square adjoining both arms.
    const tree =
      nodes.size === count - 1 &&
      occupied.every((i) =>
        adjacent(i).every((j) => !nodes.has(j) || links.has(Math.min(i, j) * cols * rows + Math.max(i, j))),
      );
    const closing = tree
      ? frontier.filter(({ j }) => adjacent(j).filter((k) => nodes.has(k)).length > 1)
      : [];
    const { i, j } = choose(rng, closing.length ? closing : outward.length ? outward : frontier);
    const pos = rng.int(0, roles.length);
    const role = roles[pos];
    roles.splice(pos, 1);
    if (!roles.length)
      roles.push(
        'Library',
        'Great hall',
        'Storeroom',
        'Barracks',
        'Guardroom',
        'Vault',
        'Cell block',
        'Sanctum',
      );
    add(j, role);
    join(i, j);
  }
  const last = p.chambers.reduce((a, b) => (length(start, a) > length(start, b) ? a : b));
  if (level < levels) link(p, last, level + 1);
  if (loops) {
    const extras = [...nodes.keys()].flatMap((i) =>
      adjacent(i)
        .filter((j) => i < j && nodes.has(j) && !links.has(i * cols * rows + j))
        .map((j) => ({ i, j })),
    );
    for (let n = 0; extras.length && n < Math.ceil(count / 5); n++) {
      const [{ i, j }] = extras.splice(rng.int(0, extras.length), 1);
      join(i, j);
    }
  }
  return { plan: p, landing: last };
}

function crypt(seed: number, size: BuiltPlan['size'], loops: boolean) {
  const rng = new SeededRandom(seed);
  const bays = { small: 2, medium: 4, large: 6 }[size];
  const p = survey('crypt', seed, size, 20 * bays + 31, 58);
  p.entrance.x = 6;
  const y = p.entrance.y;
  const apse = point(p.width - 13, y);
  // The procession splits at the vestibule. Both galleries reach the
  // mausoleum independently, even without the optional cross passages.
  const fork = point(17, y);
  hall(p, [p.entrance, fork], 2);
  const cross = rng.int(1, bays);
  const previous: BuiltRoom[] = [];
  for (let i = 0; i < bays; i++) {
    const x = 17 + 20 * i;
    const w = rng.int(6, 9),
      h = rng.int(5, 8);
    const dy = rng.int(14, 18);
    const octagon = rng.bool(0.45) && h > 5 && w > 6;
    for (const [side, dir] of [-1, 1].entries()) {
      const use: RoomUse = i === bays - 1 ? 'Chapel' : rng.bool(0.6) ? 'Burial vault' : 'Ossuary';
      const r = room(p, x, y + dir * dy, w, h, use, octagon ? 'octagon' : 'square');
      if (previous[side]) connect(p, previous[side], r, true);
      if (i === 0 || (loops && (i === cross || (i !== bays - 1 && i % 2 === 0)))) {
        hall(p, [point(x, y), r], 1.75);
        fitting(p, 'gate', x, r.y - dir * h, 90);
        for (const dx of [-1, 1]) fitting(p, 'pillar', x + dx * 1.1, y + dir * 3);
      }
      if (i === bays - 1) {
        hall(p, [r, point(apse.x, r.y), apse]);
        fitting(p, 'door', x + w, r.y);
        fitting(p, 'gate', apse.x, y + dir * 10, 90);
      }
      previous[side] = r;
    }
  }
  room(p, apse.x, apse.y, 9, 10, 'Mausoleum', 'octagon');
  if (loops) {
    // A direct funeral aisle stops at a third gate.
    hall(p, [fork, apse], 2.75);
    fitting(p, 'gate', apse.x - 9, y);
    for (let i = 0; i < bays; i++)
      for (const side of [-1, 1]) {
        fitting(p, 'pillar', 22 + 20 * i, y + side * 2);
        fitting(p, 'pillar', 28 + 20 * i, y + side * 2);
      }
  }
  return p;
}

/** Keep the rail grade gentle. Beyond the stations, fan out into staggered
 * workings, blind prospecting cuts and winding crosscuts between ore faces. */
function mine(seed: number, size: BuiltPlan['size'], loops: boolean, level: number, levels: number) {
  const localSeed = floorSeed(seed, level);
  const rng = new SeededRandom(localSeed);
  const bays = { small: 2, medium: 4, large: 6 }[size];
  const p = survey('mine', seed, size, 28 * bays + 24, 108, level, levels);
  const centre = p.height / 2;
  const drift: Position[] = level === 1 ? [p.entrance] : [];
  const sides: BuiltRoom[][] = [[], []];
  const phase = rng.float() * Math.PI * 2;
  const sideLinks: Position[][] = [];
  const tool = new SeededRandom(localSeed ^ 0x1563);
  function tunnel(a: Position, b: Position, radius: number) {
    const n = Math.max(1, Math.ceil(length(a, b) * 2));
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        x = a.x + (b.x - a.x) * t,
        y = a.y + (b.y - a.y) * t;
      excavate(p, point(x, y), radius, radius, 0.55 * radius);
      const chip = 0.65 + tool.float() * 0.62;
      excavate(
        p,
        point(x + (tool.float() - 0.5) * radius * 2, y + (tool.float() - 0.5) * radius * 2),
        chip,
        chip,
        0.55,
      );
    }
  }
  function working(x: number, y: number, use: RoomUse) {
    const r = room(p, x, y, rng.int(5, 8), rng.int(5, 7), use, 'rock');
    for (let i = 0; i < 19; i++) {
      const a = rng.float() * Math.PI * 2;
      const q = point(x + Math.cos(a) * (r.halfWidth - 0.7), y + Math.sin(a) * (r.halfHeight - 0.7));
      const span = 1.25 + rng.float() * 1.5;
      excavate(p, q, span, span * 0.8, span * 0.5);
    }
    return r;
  }
  function winding(a: Position, b: Position) {
    const steps = Math.max(3, Math.round(length(a, b) / 6));
    const points = [a];
    for (let i = 1; i < steps; i++) {
      points.push(
        point(
          a.x + ((b.x - a.x) * i) / steps + rng.int(-2, 3),
          a.y + ((b.y - a.y) * i) / steps + rng.int(-2, 3),
        ),
      );
    }
    return [...points, b];
  }
  function dig(path: Position[], radius = 1.3) {
    for (let i = 1; i < path.length; i++) tunnel(path[i - 1], path[i], radius);
  }
  for (let i = 0; i < bays; i++) {
    const x = 18 + i * 28;
    const y = centre + Math.round(4 * Math.sin(i * 1.6 + phase));
    const station = point(x, y);
    drift.push(station);
    for (const [side, dir] of [-1, 1].entries()) {
      // The two lift sites alternate at opposite ends of the drift. Reserve
      // both locations even on a single level so adding depth keeps room IDs.
      const west = i === 0 && side === 0,
        east = i === bays - 1 && side === 1;
      const anchor = west || east;
      const r = working(
        anchor ? x : x + rng.int(-5, 6),
        centre + dir * (anchor ? 20 : rng.int(16, 24)),
        west ? 'Workshop' : 'Ore face',
      );
      if (anchor) {
        const to = (level % 2 === 1 ? east : west) ? level + 1 : level - 1;
        if (to >= 1 && to <= levels) link(p, r, to);
      }
      const elbow = point(x + rng.int(-4, 5), y + dir * 7);
      dig([station, elbow, r], 1.45);
      if (anchor) {
        const end = point(elbow.x + (r.x - elbow.x) * 0.4, elbow.y + (r.y - elbow.y) * 0.4);
        p.rails.push([station, elbow, end]);
      }
      fitting(
        p,
        'support',
        (x + elbow.x) / 2,
        (y + elbow.y) / 2,
        (Math.atan2(elbow.y - y, elbow.x - x) * 180) / Math.PI,
      );
      sides[side].push(r);
    }
  }
  const end = working(p.width - 11, centre, 'Loading bay');
  end.itemSite = point(end.x, end.y - 2.75);
  end.creatureSite = point(end.x, end.y + 2.75);
  drift.push(point(end.x - 2, end.y));
  for (let i = 1; i < drift.length; i++) {
    const a = drift[i - 1],
      b = drift[i];
    tunnel(a, b, 2.1);
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    for (const t of [0.33, 0.72]) fitting(p, 'support', a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, angle);
    if (i % 2 === 0) fitting(p, 'cart', (a.x + b.x) / 2, (a.y + b.y) / 2, angle);
  }
  for (const [side, dir] of [-1, 1].entries()) {
    const near = sides[side];
    let previous: BuiltRoom | undefined;
    for (let i = 1; i < bays; i++) {
      const a = near[i - 1],
        b = near[i];
      const far = working(4 + 28 * i + rng.int(-4, 5), centre + dir * rng.int(37, 44), 'Ore face');
      const [from, other] = rng.bool() ? [a, b] : [b, a];
      // Split before reaching the outer chamber. One heading follows the
      // seam to a dead end. Some seams run on to the next mining district.
      const junction = point(from.x + rng.int(-4, 5), centre + dir * rng.int(29, 33));
      dig(winding(from, junction));
      dig(winding(junction, far));
      const heading = from === a ? -1 : 1;
      const tip = point(
        Math.max(5, Math.min(p.width - 5, junction.x + heading * rng.int(6, 11))),
        centre + dir * rng.int(36, 46),
      );
      dig(winding(junction, tip), 1.05);
      if (previous && rng.bool(0.55)) sideLinks.push(winding(previous, far));
      sideLinks.push(winding(far, other));
      if ((i + side) % 2 === 0 || rng.bool(0.3)) sideLinks.push(winding(a, b));
      previous = far;
    }
  }
  if (loops) for (const path of sideLinks) dig(path, 1.15);
  p.rails.push(drift);
  return p;
}

export function planUnderground({
  kind = 'cave',
  size = 'medium',
  seed,
  loops = true,
  level = 1,
  preset = 'house',
  levels = defaultLevels(kind, preset, size),
  ...options
}: UndergroundOptions): UndergroundPlan {
  if (
    !Number.isInteger(level) ||
    !Number.isInteger(levels) ||
    level < firstLevel(kind, levels, preset) ||
    (kind === 'house' && !HOUSE_PRESETS.includes(preset)) ||
    level > levels ||
    levels > MAX_LEVELS ||
    (levels > 1 && !supportsLevels(kind)) ||
    !CAVE_SIZES.includes(size) ||
    !UNDERGROUND_KINDS.includes(kind) ||
    !Number.isSafeInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  )
    throw new RangeError('Invalid underground map options');
  if (kind === 'cave') return planCave({ seed, size, ...options });
  if (kind === 'house') {
    if (preset === 'house') return house(seed, size, loops, level, levels);
    if (isReligiousPreset(preset)) return religiousHouse(preset, seed, size, loops, level, levels);
    if (isIndustrialPreset(preset)) return industrialHouse(preset, seed, size, loops, level, levels);
    return housePreset(preset, seed, size, loops, level, levels);
  }
  if (kind === 'castle') return castle(seed, size, loops, level, levels);
  if (kind === 'crypt') return crypt(seed, size, loops);
  if (kind === 'mine') return mine(seed, size, loops, level, levels);
  // Recreate the stair chain from the seed, including on a direct link to a
  // lower level. Only the requested survey needs its extra corridors.
  let floor = dungeon(seed, size, loops && level === 1, 1, levels);
  for (let depth = 2; depth <= level; depth++)
    floor = dungeon(seed, size, loops && level === depth, depth, levels, floor.landing);
  return floor.plan;
}
