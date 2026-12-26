import { SeededRandom } from '../utils/random.js';
import {
  CAVE_SIZES,
  planCave,
  resolution,
  type Survey,
  type Position,
  type CavePlan,
  type CaveOptions,
  type Chamber,
} from './plan.js';

export const UNDERGROUND_KINDS = ['cave', 'dungeon', 'mine', 'crypt'] as const;
export type UndergroundKind = (typeof UNDERGROUND_KINDS)[number];
export interface UndergroundOptions extends CaveOptions {
  kind?: UndergroundKind;
  /** Side connections in addition to the routes required for access. */
  loops?: boolean;
}
export type RoomUse =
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
  shape: 'square' | 'octagon' | 'rock';
}
export interface Fitting extends Position {
  kind: 'door' | 'gate' | 'support' | 'stairs' | 'cart' | 'pillar';
  angle: number;
}
export interface BuiltPlan extends Survey {
  kind: Exclude<UndergroundKind, 'cave'>;
  seed: number;
  size: NonNullable<CaveOptions['size']>;
  chambers: BuiltRoom[];
  fittings: Fitting[];
  rails: Position[][];
}
export type UndergroundPlan = CavePlan | BuiltPlan;
const point = (x: number, y: number) => ({ x, y });
const length = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y);
const choose = <T>(rng: SeededRandom, list: T[]) => list[rng.int(0, list.length)];

function survey(
  kind: BuiltPlan['kind'],
  seed: number,
  size: BuiltPlan['size'],
  width: number,
  height: number,
): BuiltPlan {
  return {
    kind,
    seed,
    size,
    width,
    height,
    resolution,
    entrance: point(4, height / 2),
    chambers: [],
    fittings: [],
    rails: [],
    cells: new Uint8Array(width * height * resolution ** 2),
  };
}

function excavate(p: BuiltPlan, centre: Position, w: number, h: number, cut = 0) {
  const r = p.resolution;
  for (let j = Math.floor((centre.y - h) * r); j < (centre.y + h) * r; j++) {
    const y = Math.abs((j + 0.5) / r - centre.y);
    for (let i = Math.floor((centre.x - w) * r); i < (centre.x + w) * r; i++) {
      const x = Math.abs((i + 0.5) / r - centre.x);
      if (x <= w && y <= h && x + y <= w + h - cut) p.cells[j * p.width * r + i] = 1;
    }
  }
}

function room(
  p: BuiltPlan,
  x: number,
  y: number,
  w: number,
  h: number,
  use: RoomUse,
  shape: BuiltRoom['shape'] = 'square',
) {
  const c: BuiltRoom = {
    x,
    y,
    radius: Math.hypot(w, h),
    halfWidth: w,
    halfHeight: h,
    shape,
    use,
    itemSite: point(x - 2.75, y),
    creatureSite: point(x + 2.75, y),
  };
  p.chambers.push(c);
  excavate(p, c, w, h, shape === 'square' ? 0 : Math.min(w, h) * 0.53);
  return c;
}
function fitting(p: BuiltPlan, kind: Fitting['kind'], x: number, y: number, angle = 0) {
  p.fittings.push({ kind, x, y, angle });
}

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

function dungeon(seed: number, size: BuiltPlan['size'], loops: boolean) {
  const rng = new SeededRandom(seed);
  const [cols, rows, count] = { small: [3, 2, 5], medium: [4, 3, 9], large: [5, 4, 17] }[size];
  const p = survey('dungeon', seed, size, cols * 22 + 8, rows * 20 + 4);
  // Grow a connected subset of rooms. The west entrance and the stairs in
  // the farthest room are chosen before any extra connections are added.
  const nodes = new Map<number, BuiltRoom>();
  const links = new Set<number>();
  const adjacent = (i: number) =>
    [i - 1, i + 1, i - cols, i + cols].filter(
      (j) => j >= 0 && j < cols * rows && (Math.floor(i / cols) === Math.floor(j / cols) || i % cols === j % cols),
    );
  const roles: RoomUse[] = ['Great hall', 'Vault', 'Barracks', 'Library', 'Cell block', 'Sanctum', 'Storeroom'];
  const first = rng.int(0, rows) * cols;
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
      wide || use === 'Sanctum' || (rng.bool(0.2) && use !== 'Cell block' && use !== 'Barracks')
        ? 'octagon'
        : 'square',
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
  const start = add(first, 'Guardroom');
  p.entrance.y = start.y;
  hall(p, [p.entrance, start]);
  fitting(p, 'stairs', 5, start.y);
  fitting(p, 'door', start.x - start.halfWidth, start.y);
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
    const closing = tree ? frontier.filter(({ j }) => adjacent(j).filter((k) => nodes.has(k)).length > 1) : [];
    const { i, j } = choose(rng, closing.length ? closing : outward.length ? outward : frontier);
    const pos = rng.int(0, roles.length);
    const role = roles[pos];
    roles.splice(pos, 1);
    if (!roles.length)
      roles.push('Library', 'Great hall', 'Storeroom', 'Barracks', 'Guardroom', 'Vault', 'Cell block', 'Sanctum');
    add(j, role);
    join(i, j);
  }
  const last = p.chambers.reduce((a, b) => (length(start, a) > length(start, b) ? a : b));
  last.use = 'Stairwell';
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
  return p;
}

function crypt(seed: number, size: BuiltPlan['size'], loops: boolean) {
  const rng = new SeededRandom(seed);
  const bays = { small: 2, medium: 4, large: 6 }[size];
  const p = survey('crypt', seed, size, 20 * bays + 31, 58);
  p.entrance.x = 6;
  const y = p.entrance.y;
  const apse = point(p.width - 13, y);
  hall(p, [p.entrance, apse], 2.75);
  fitting(p, 'stairs', 7, y);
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
      hall(p, [point(x, y), r]);
      fitting(p, 'gate', x, r.y - dir * h, 90);
      fitting(p, 'pillar', x - 5, y + dir * 2);
      fitting(p, 'pillar', x + 5, y + dir * 2);
      if (loops && previous[side] && (i % 2 === 1 || i === bays - 1)) connect(p, previous[side], r, true);
      previous[side] = r;
    }
  }
  room(p, apse.x, apse.y, 9, 10, 'Mausoleum', 'octagon');
  fitting(p, 'gate', apse.x - 9, y);
  return p;
}

/** A haulage drift follows a shallow grade. Each side working is reached
 * from a station on the drift and ends in a cluster of rough rock cuts. */
function mine(seed: number, size: BuiltPlan['size'], loops: boolean) {
  const rng = new SeededRandom(seed);
  const bays = { small: 2, medium: 4, large: 6 }[size];
  const p = survey('mine', seed, size, 23 * bays + 24, 72);
  const drift = [p.entrance];
  const sides: BuiltRoom[][] = [[], []];
  const phase = rng.float() * Math.PI * 2;
  const sideLinks: [Position, Position][] = [];
  const tool = new SeededRandom(seed ^ 0x1563);
  function tunnel(a: Position, b: Position, radius: number) {
    const n = Math.ceil(length(a, b) * 2);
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
  for (let i = 0; i < bays; i++) {
    const x = 16 + i * 23;
    const y = 36 + Math.round(4 * Math.sin(i * 1.6 + phase));
    const station = point(x, y);
    drift.push(station);
    for (const [side, dir] of [-1, 1].entries()) {
      const r = working(
        x + rng.int(-4, 5),
        y + dir * rng.int(15, 24),
        i === 0 && side === 0 ? 'Workshop' : i === bays - 1 && side === 1 ? 'Hoist' : 'Ore face',
      );
      const elbow = point(x + rng.int(-4, 5), y + dir * 8);
      tunnel(station, elbow, 1.45);
      tunnel(elbow, r, 1.45);
      if (r.use === 'Hoist' || r.use === 'Workshop') {
        const end = point(elbow.x + (r.x - elbow.x) * 0.44, elbow.y + (r.y - elbow.y) * 0.44);
        p.rails.push([station, elbow, end]);
      }
      const angle = (Math.atan2(elbow.y - y, elbow.x - x) * 180) / Math.PI;
      fitting(p, 'support', (x + elbow.x) / 2, (y + elbow.y) / 2, angle);
      const previous = sides[side].at(-1);
      if (previous && i % 2 === side) {
        const mid = point((previous.x + r.x) / 2, (previous.y + r.y) / 2 + dir * 3);
        sideLinks.push([previous, mid], [mid, r]);
      }
      sides[side].push(r);
    }
  }
  const end = working(p.width - 11, 36, 'Loading bay');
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
  if (loops) for (const [a, b] of sideLinks) tunnel(a, b, 1.15);
  p.rails.push(drift);
  return p;
}

export function planUnderground({
  kind = 'cave',
  size = 'medium',
  seed,
  loops = true,
  ...options
}: UndergroundOptions): UndergroundPlan {
  if (
    !CAVE_SIZES.includes(size) ||
    !UNDERGROUND_KINDS.includes(kind) ||
    !Number.isSafeInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff
  )
    throw new RangeError('Invalid underground map options');
  if (kind === 'cave') return planCave({ seed, size, ...options });
  if (kind === 'crypt') return crypt(seed, size, loops);
  if (kind === 'mine') return mine(seed, size, loops);
  return dungeon(seed, size, loops);
}
