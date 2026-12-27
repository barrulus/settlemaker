import { SeededRandom } from '../utils/random.js';

export const CAVE_TYPES = ['limestone', 'volcanic', 'glacial'] as const;
export const CAVE_SIZES = ['small', 'medium', 'large'] as const;
export const CAVE_WATER = ['dry', 'pools', 'flooded'] as const;
export interface CaveOptions {
  seed: number;
  type?: (typeof CAVE_TYPES)[number];
  size?: (typeof CAVE_SIZES)[number];
  water?: (typeof CAVE_WATER)[number];
}
export interface Position {
  x: number;
  y: number;
}
interface Hall extends Position {
  radius: number;
}
export interface Chamber extends Hall {
  itemSite: Position;
  creatureSite: Position;
}
export interface CavePlan extends Required<CaveOptions>, Survey {
  kind: 'cave';
}
export interface Survey {
  width: number;
  height: number;
  entrance: Position;
  chambers: Chamber[];
  /** Row-major survey at four samples per metre. 0 rock, 1 dry floor, 2 water. */
  cells: Uint8Array;
  resolution: number;
}
export const resolution = 4;
const tau = Math.PI * 2;
const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y);

// Choose well-separated centres without aligning the chambers to a lattice.
function chambersFor(rng: SeededRandom, width: number, height: number, count: number) {
  const rooms: Hall[] = [];
  while (rooms.length < count) {
    let best = -Infinity;
    let next: Hall | undefined;
    for (let i = 0; i < 32; i++) {
      const radius = 5.6 + 3.4 * rng.float();
      const x = radius + 5 + rng.float() * (width - 2 * radius - 10);
      const y = radius + 5 + rng.float() * (height - 2 * radius - 10);
      const score = Math.min(24, ...rooms.map((room) => distance(room, { x, y }) - room.radius)) + rng.float() * 3;
      if (score > best) {
        best = score;
        next = { x, y, radius };
      }
    }
    rooms.push(next!);
  }
  // Leave a stretch of rock between the actual rims, including on the
  // crowded side of a large cave. Move the centres before shrinking rooms.
  for (let pass = 0; pass < 24; pass++) {
    for (const a of rooms) {
      for (const b of rooms) {
        if (a === b) continue;
        const d = distance(a, b);
        const gap = d - a.radius - b.radius;
        if (gap >= 5.5) continue;
        const push = (5.5 - gap) / (2 * d);
        a.x += (a.x - b.x) * push;
        a.y += (a.y - b.y) * push;
      }
      const inset = a.radius + 3;
      a.x = Math.max(inset + 4, Math.min(width - inset, a.x));
      a.y = Math.max(inset, Math.min(height - inset, a.y));
    }
  }
  for (const a of rooms) {
    for (const b of rooms) {
      if (a === b) continue;
      const deficit = a.radius + b.radius + 4.5 - distance(a, b);
      if (deficit > 0) {
        a.radius -= deficit / 2;
        b.radius -= deficit / 2;
      }
    }
  }
  return rooms.sort((a, b) => a.x - b.x);
}

// Connect the nearest unvisited chamber, then restore a few short bypasses.
function links(rooms: Hall[], rng: SeededRandom) {
  const pairs = rooms
    .flatMap((a, i) => rooms.slice(i + 1).map((b) => ({ a, b, length: distance(a, b) })))
    .sort((u, v) => u.length - v.length);
  const reached = new Set([rooms[0]]);
  const paths: typeof pairs = [];
  while (reached.size < rooms.length) {
    const edge = pairs.find(({ a, b }) => reached.has(a) !== reached.has(b))!;
    reached.add(edge.a);
    reached.add(edge.b);
    paths.push(edge);
  }
  const extras = pairs.filter((edge) => !paths.includes(edge) && edge.length < 34);
  for (let i = 0; i < Math.floor(rooms.length / 4) && extras.length; i++) {
    paths.push(...extras.splice(rng.int(0, Math.min(4, extras.length)), 1));
  }
  return paths;
}

function noiseField(rng: SeededRandom) {
  const values = Float32Array.from({ length: 256 * 256 }, () => rng.float() * 2 - 1);
  const at = (x: number, y: number) => values[(x & 255) + 256 * (y & 255)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    const u = ease(x - i),
      v = ease(y - j);
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  };
}

/** Keep only the accessible component. Small isolated puddles become floor. */
function connected(cells: Uint8Array, stride: number, start: number) {
  const visited = new Uint8Array(cells.length);
  const queue = new Int32Array(cells.length);
  function flood(first: number, terrain?: number) {
    visited[first] = 1;
    queue[0] = first;
    let tail = 1;
    for (let i = 0; i < tail; i++) {
      const k = queue[i];
      for (const n of [k - 1, k + 1, k - stride, k + stride]) {
        if (visited[n] || !cells[n] || (terrain && cells[n] !== terrain)) continue;
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    return tail;
  }
  flood(start);
  for (let i = 0; i < cells.length; i++) if (!visited[i]) cells[i] = 0;
  visited.fill(0);
  for (let i = 0; i < cells.length; i++)
    if (cells[i] === 2 && !visited[i]) {
      const area = flood(i, 2);
      if (area < 24) for (let j = 0; j < area; j++) cells[queue[j]] = 1;
    }
  // A shelf cut off by a pool has no usable approach at this water level.
  visited.fill(0);
  flood(start, 1);
  for (let i = 0; i < cells.length; i++) if (!visited[i] && cells[i] === 1) cells[i] = 2;
}

export function planCave({ seed, type = 'limestone', size = 'medium', water = 'pools' }: CaveOptions): CavePlan {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new RangeError('Expected an unsigned 32-bit cave seed');
  if (!CAVE_TYPES.includes(type) || !CAVE_SIZES.includes(size) || !CAVE_WATER.includes(water))
    throw new RangeError('Unknown cave option');
  const rng = new SeededRandom(seed);
  const [width, height, count] = { small: [61, 44, 5], medium: [86, 60, 9], large: [119, 81, 17] }[size];
  const halls = chambersFor(rng, width, height, count);
  const entrance = { x: 4, y: halls[0].y };
  const stride = width * resolution;
  const cells = new Uint8Array(stride * height * resolution);
  const field = new Float32Array(cells.length).fill(-100);
  const trail = new Float32Array(cells.length).fill(4);
  const ice = type === 'glacial',
    lava = type === 'volcanic';
  const strike = rng.float() * Math.PI;
  // Union ellipses in a distance field. A narrow reserved centre line through
  // every passage survives both the wall erosion and a rising water table.
  function carve(p: Position, r: number, aspect = 1, angle = 0, clearance = 0) {
    const reach = r + 3;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const left = Math.max(0, Math.floor((p.x - reach) * resolution));
    const right = Math.min(stride, Math.ceil((p.x + reach) * resolution));
    const bottom = Math.min(height * resolution, Math.ceil((p.y + reach) * resolution));
    for (let j = Math.max(0, Math.floor((p.y - reach) * resolution)); j < bottom; j++) {
      const y = (j + 0.5) / resolution - p.y;
      for (let i = left; i < right; i++) {
        const x = (i + 0.5) / resolution - p.x,
          k = j * stride + i;
        const a = x * cos + y * sin,
          b = (y * cos - x * sin) / aspect;
        field[k] = Math.max(field[k], r - Math.sqrt(a * a + b * b));
        if (clearance) trail[k] = Math.min(trail[k], Math.sqrt(x * x + y * y) - clearance);
      }
    }
  }
  const routes = links(halls, rng);
  const chambers: Chamber[] = [];
  for (const c of halls) {
    const azimuth = ice ? strike + rng.float() * 0.45 : rng.float() * tau;
    carve(c, c.radius, ice ? 0.64 : lava ? 0.92 : 0.79, azimuth, 2.1);
    // Reserve a dry shelf either side of the centre, clear of its number.
    // The same shelves exist on an empty map, even at high water.
    function shelf(side: number) {
      const x = c.x + side * 2.65 * Math.cos(azimuth);
      const y = c.y + side * 2.65 * Math.sin(azimuth);
      carve({ x, y }, 1.5, 1, 0, 1.5);
      return { x, y };
    }
    chambers.push({ ...c, itemSite: shelf(1), creatureSite: shelf(-1) });
    for (let i = 0; i < (lava ? 2 : 5); i++) {
      const a = ice ? azimuth + Math.PI * (i % 2) + rng.float() * 0.55 : rng.float() * tau;
      carve(
        { x: c.x + c.radius * 0.61 * Math.cos(a), y: c.y + c.radius * 0.61 * Math.sin(a) },
        c.radius * (0.27 + rng.float() * 0.19),
        0.7,
        a,
      );
    }
  }
  // Tunnels get a smaller erosion amplitude. A large surface ripple at a
  // tunnel mouth can otherwise erase the neck between neighbouring halls.
  const hallDepth = field.slice();
  field.fill(-100);
  function passage(a: Position, b: Position, entry = false) {
    const length = distance(a, b),
      angle = Math.atan2(b.y - a.y, b.x - a.x);
    const phase = rng.float() * tau;
    const bend = entry ? 0 : Math.min(5, length * 0.26) * (rng.bool() ? 1 : -1);
    const steps = Math.ceil(length * 3);
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const swing = ice ? 1 - Math.abs(2 * t - 1) : Math.sin(t * Math.PI) * (0.7 + 0.55 * Math.sin(phase + 6 * t));
      const d = bend * swing;
      const p = { x: a.x + (b.x - a.x) * t - Math.sin(angle) * d, y: a.y + (b.y - a.y) * t + Math.cos(angle) * d };
      const throat = Math.min(t, 1 - t) * length;
      const radius = (lava ? 1.29 : 1.05) + 0.23 * Math.sin(phase + 11 * t);
      carve(p, entry ? 1.28 : Math.min(radius, 0.9 + 0.04 * Math.abs(throat - 6)), 1, 0, 0.78);
    }
  }
  passage(entrance, chambers[0], true);
  for (const { a, b } of routes) passage(a, b);
  const noise = noiseField(rng);
  // Select the waterline from this cave's own low points. The same
  // depressions fill first at both water settings, regardless of cave size.
  const levels = new Float32Array(cells.length);
  const basins: number[] = [];
  for (let j = resolution * 2; j < (height - 2) * resolution; j++) {
    for (let i = resolution * 2; i < stride - 2 * resolution; i++) {
      const k = j * stride + i;
      if (field[k] < -2.6 && hallDepth[k] < -2.6) continue;
      const x = (i + 0.5) / resolution,
        y = (j + 0.5) / resolution;
      const roughness = 1.35 * noise(x / 3, y / 3) + 0.68 * noise(x, y) + 0.29 * noise(x * 2.6, y * 2.6);
      const depth = Math.max(hallDepth[k] + roughness * (lava ? 0.7 : 1), field[k] + roughness * 0.36);
      if (trail[k] < 0) cells[k] = 1;
      else if (depth > 0) {
        cells[k] = 1;
        if (water === 'dry' || depth < 0.32) continue;
        const basin = noise(x / 7 + 52, y / 7) + 0.35 * noise(x / 2 + 52, y / 2) + Math.min(depth, 4) * 0.19;
        levels[k] = basin - 0.8 * Math.max(0, 1.05 + noise(x, y) * 0.47 - trail[k]);
        basins.push(k);
      }
    }
  }
  basins.sort((a, b) => levels[b] - levels[a]);
  const fill = basins.length * (water === 'flooded' ? 0.56 : 0.2);
  for (let i = 0; i < fill; i++) cells[basins[i]] = 2;
  connected(cells, stride, Math.floor(entrance.y * resolution) * stride + Math.floor(entrance.x * resolution));
  return { kind: 'cave', seed, type, size, water, width, height, resolution, cells, entrance, chambers };
}
