import { SeededRandom } from '../utils/random.js';
import { survey, excavate, fitting, room, point } from './construction.js';
import type { Position } from './plan.js';
import type { BuiltPlan, RoomUse } from './underground.js';

function chamber(p: BuiltPlan, left: number, top: number, right: number, bottom: number, use: RoomUse) {
  const c = room(p, (left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2, use);
  const offset = p.kind === 'house' ? 1.17 : 1.9;
  c.itemSite = point(c.x - offset, c.y);
  c.creatureSite = point(c.x + offset, c.y);
  return c;
}

// A zero-degree opening crosses a vertical wall. Extend into both rooms
// so doors in the curved tower walls actually meet the walkable floor.
function opening(p: BuiltPlan, x: number, y: number, angle: number, gate = false) {
  const span = gate ? 1.5 : p.kind === 'house' ? 0.5 : 0.75;
  const depth = p.kind === 'house' ? 0.5 : 1;
  excavate(p, point(x, y), angle ? span : depth, angle ? depth : span);
  fitting(p, gate ? 'gate' : 'door', x, y, angle);
}

// All flights in a shaft share a single landing. The first shaft is the
// reference entrance for direct links to upper floors.
function stair(p: BuiltPlan, x: number, y: number) {
  if (p.level > 1 && !p.links.length) p.entrance = point(x, y);
  for (const to of [p.level - 1, p.level + 1]) {
    if (to >= 1 && to <= p.levels) p.links.push({ kind: 'stairs', x, y, to });
  }
}

export function house(seed: number, size: BuiltPlan['size'], loops: boolean, level: number, levels: number) {
  // Keep the envelope, load-bearing partitions and landings in register.
  const rng = new SeededRandom(seed);
  const [baseWidth, baseHeight, bays] = { small: [22, 17, 2], medium: [26, 20, 2], large: [30, 25, 3] }[size];
  const envelope = new SeededRandom(seed ^ 0xaf21);
  const width = baseWidth + envelope.int(0, 4),
    height = baseHeight + envelope.int(0, 3);
  const p = survey('house', seed, size, width, height, level, levels);
  const x = width / 2,
    front = height - 3,
    back = 3;
  const split = back + (size === 'small' ? 5 : 6) + rng.int(-1, 2) * 0.25;
  const hall = chamber(p, x - 2.75, split + 0.5, x + 2.75, front, level === 1 ? 'Entrance hall' : 'Landing');
  const rear = chamber(
    p,
    x - 2.75,
    back,
    x + 2.75,
    split,
    level === 1 ? 'Dining room' : level % 2 ? 'Study' : 'Bedroom',
  );
  opening(p, x, split + 0.25, 90);
  fitting(p, 'window', rear.x, back - 0.25, 90);
  if (level === 1) {
    p.entrance = point(x, front + 0.5);
    opening(p, x, front + 0.25, 90);
  } else fitting(p, 'window', x, front + 0.25, 90);
  stair(p, hall.x, hall.y - 1.55);
  const lowSide = rng.bool() ? -1 : 1;
  const lowHeight = rng.bool(0.72) ? 1 : rng.int(2, 4);
  const depthJitter = rng.int(-1, 2) * 0.5;
  p.roofs = [];
  const kitchenSide = rng.bool() ? -1 : 1;
  const privateRooms: RoomUse[] = ['Bedroom', 'Study', 'Nursery', 'Bedroom', 'Library', 'Bedroom'];
  for (const side of [-1, 1]) {
    const inside = x + side * 3.25;
    const outside = side === -1 ? 2.5 : width - 2.5;
    if (side === lowSide && level > lowHeight) {
      p.roofs.push({
        x: (outside + inside) / 2,
        y: (front + back) / 2,
        halfWidth: Math.abs(outside - inside) / 2,
        halfHeight: (front - back) / 2,
        round: false,
      });
      fitting(p, 'window', x + side * 3, rear.y, 0);
      fitting(p, 'window', x + side * 3, hall.y, 0);
      continue;
    }
    const groundRooms: RoomUse[] =
      side === kitchenSide
        ? ['Kitchen', size === 'small' ? 'Bedroom' : bays === 3 ? 'Pantry' : 'Study', 'Study']
        : ['Parlour', bays === 3 ? 'Library' : 'Bedroom', 'Bedroom'];
    let top = back;
    for (let i = 0; i < bays; i++) {
      const bottom =
        i === bays - 1 ? front : i === 0 ? split : Math.round((split + front) * 2) / 4 + depthJitter;
      const use =
        level === 1
          ? groundRooms[i]
          : privateRooms[((side === 1 ? bays : 0) + i + level - 2) % privateRooms.length];
      const c = chamber(p, Math.min(inside, outside), top, Math.max(inside, outside), bottom, use);
      // Each room has a direct exit to the central hall or dining room.
      const doorY = i === 0 ? Math.min(c.y, split - 1) : Math.max(c.y, split + 1.5);
      opening(p, x + side * 3, Math.round(doorY * 4) / 4, 0);
      fitting(p, 'window', outside + side * 0.25, c.y, 0);
      if (i === 0) fitting(p, 'window', c.x, top - 0.25, 90);
      if (i === bays - 1) fitting(p, 'window', c.x, bottom + 0.25, 90);
      if (i && loops) opening(p, inside + side * 2, top - 0.25, 90);
      top = bottom + 0.5;
    }
  }
  return p;
}

interface Wing extends Position {
  storeys: number;
  use: RoomUse;
  parent?: Position;
  turret?: boolean;
}

// Lay out the entire keep before selecting a floor. Chambers grow from an
// existing range, so a short range can never leave a floating room above it.
function keep(rng: SeededRandom, size: BuiltPlan['size']) {
  const side = rng.bool() ? 1 : -1;
  const main = { x: 18 * side, y: -6, storeys: Infinity, use: 'Stair tower' as const, turret: true };
  const secondary = size === 'large' && rng.bool(0.7);
  const wings: Wing[] = [
    main,
    {
      x: -18 * side,
      y: -6,
      storeys: secondary ? Infinity : rng.int(1, 4),
      use: secondary ? 'Stair tower' : 'Kitchen',
      turret: secondary,
    },
    { x: 6 * side, y: -18, storeys: Infinity, use: secondary ? 'Kitchen' : 'Chapel' },
    { x: -6 * side, y: -18, storeys: Infinity, use: 'Guardroom' },
  ];
  const uses: RoomUse[] = [
    'Pantry',
    'Armoury',
    'Barracks',
    'Study',
    'Storeroom',
    'Library',
    'Workshop',
    'Chapel',
  ];
  // A service range can continue down either edge of the court. Its
  // ground-floor rooms have doors into the yard and into the keep.
  const service = rng.bool() ? 1 : -1;
  if (rng.bool(0.87)) {
    const parent = wings.find((w) => w.x === service * 18)!;
    wings.push({
      x: parent.x,
      y: 6,
      parent,
      storeys: Math.min(parent.storeys, rng.int(1, 3)),
      use: 'Workshop',
    });
  }
  const count = { small: 2, medium: 4, large: 7 }[size] + rng.int(0, 3);
  const direction = rng.bool() ? side : -side;
  const ridge = rng.bool();
  const taken = (x: number, y: number) => wings.some((r) => r.x === x && r.y === y);
  for (let i = 0; i < count; i++) {
    const choices = wings.flatMap((parent) =>
      [
        [12, 0],
        [-12, 0],
        [0, -12],
        [0, 12],
      ].flatMap(([dx, dy]) => {
        const x = parent.x + dx,
          y = parent.y + dy;
        if (
          Math.abs(x) > (size === 'large' ? 42 : 30) ||
          y < -30 ||
          y > -6 ||
          (y === -6 && Math.abs(x) < 18) ||
          taken(x, y)
        )
          return [];
        // Some keeps follow a long ridge. Others grow back from the hall.
        const weight = (ridge ? Math.abs(x) : -y) + (x * direction > 0 ? 10 : 0);
        return [{ x, y, parent, score: rng.float() * 45 + weight }];
      }),
    );
    const { x, y, parent } = choices.reduce((a, b) => (a.score > b.score ? a : b));
    const storeys = Math.min(parent.storeys, i === 0 ? 1 : rng.int(2, 5));
    wings.push({
      x,
      y,
      parent,
      storeys,
      use: uses[i % uses.length],
      turret: i >= 1 && !parent.turret && rng.bool(0.33),
    });
  }
  return wings;
}

// Scan-convert the curtain wall, including the angled sides of the bailey.
// The same vertices are used to draw the paving on every storey.
function pave(p: BuiltPlan, outline: Position[]) {
  const r = p.resolution;
  for (let j = 0; j < p.height * r; j++) {
    const y = (j + 0.5) / r;
    const hits: number[] = [];
    outline.forEach((a, k) => {
      const b = outline[(k + 1) % outline.length];
      if (a.y <= y !== b.y <= y) hits.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
    });
    if (!hits.length) continue;
    const first = Math.ceil(Math.min(...hits) * r - 0.5),
      last = Math.ceil(Math.max(...hits) * r - 0.5);
    p.cells.fill(1, j * p.width * r + first, j * p.width * r + last);
  }
}

export function castle(seed: number, size: BuiltPlan['size'], loops: boolean, level: number, levels: number) {
  const rng = new SeededRandom(seed);
  const wings = keep(rng, size);
  const depth = rng.int(24, 31);
  const gateX = rng.int(-5, 6);
  // The flanking towers stand on different spurs of the outer wall.
  const spurs = [-1, 1].map((side) => {
    const range = wings.some((w) => w.y === 6 && w.x === side * 18);
    return {
      side,
      range,
      x: side * (range ? 11.5 : rng.int(13, 26)),
      y: range ? 18 : depth - rng.int(6, 12),
      tower: range || rng.bool(0.64),
    };
  });
  if (!spurs.some((s) => s.tower)) spurs[0].tower = true;
  const [west, east] = spurs;
  const court = [
    point(-11.5, 0.5),
    point(11.5, 0.5),
    point(east.x, east.y - 4),
    point(east.x, east.y + 4),
    point(gateX + 5.5, depth),
    point(gateX - 5.5, depth),
    point(west.x, west.y + 4),
    point(west.x, west.y - 4),
  ];
  const left = Math.floor(Math.min(...wings.map((w) => w.x), west.x - 6));
  const right = Math.ceil(Math.max(...wings.map((w) => w.x), east.x + 6));
  const top = Math.min(...wings.map((w) => w.y));
  const ox = 9 - left,
    oy = 9 - top;
  const p = survey('castle', seed, size, right - left + 18, oy + depth + 15, level, levels);
  const ground = level === 1;
  p.roofs = [];
  p.court = {
    outline: court.map((q) => point(ox + q.x, oy + q.y)),
    centre: point(ox, oy + depth / 2),
    depth,
    gate: point(ox + gateX, oy + depth + 6.5),
  };
  if (ground) {
    pave(p, p.court.outline);
    const c = p.court.centre;
    const halfWidth = 11.5;
    p.chambers.push({
      ...c,
      use: 'Courtyard',
      shape: 'square',
      halfWidth,
      halfHeight: depth / 2 - 0.5,
      radius: halfWidth,
      itemSite: point(c.x - 1.9, c.y),
      creatureSite: point(c.x + 1.9, c.y),
    });
    p.entrance = point(ox + gateX, oy + depth + 12);
    opening(p, ox + gateX, oy + depth + 0.5, 90, true);
    opening(p, p.entrance.x, p.entrance.y, 90, true);
    opening(p, ox, oy, 90, true);
  }
  // The hall and its rear apartments form the tall part of the keep.
  const hall: RoomUse[] = ['Great hall', 'Throne room', 'Library', 'Chapel', 'Barracks'];
  chamber(p, ox - 11.5, oy - 11.5, ox + 11.5, oy - 0.5, hall[level - 1]);
  const upper: RoomUse[] = ['Study', 'Bedroom', 'Armoury', 'Library', 'Guardroom', 'Barracks'];
  const onFloor = (w: Wing) => w.storeys >= level;
  const adjacent = (a: Position, b: Position) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 12;
  const join = (a: Position, b: Position) =>
    opening(p, ox + (a.x + b.x) / 2, oy + (a.y + b.y) / 2, a.x === b.x ? 90 : 0);
  for (const [i, w] of wings.entries()) {
    const x = ox + w.x,
      y = oy + w.y;
    if (!onFloor(w)) {
      p.roofs.push({ x, y, halfWidth: 5.5, halfHeight: 5.5, round: !!w.turret });
      continue;
    }
    if (ground && w.y === 6 && loops) opening(p, ox + Math.sign(w.x) * 12, y, 0);
    if (w.turret) {
      const stairs = w.use === 'Stair tower' && levels > 1;
      const c = room(p, x, y, 5.5, 5.5, stairs ? 'Stair tower' : 'Watchtower', 'round');
      c.itemSite = point(x - 1.9, y);
      c.creatureSite = point(x + 1.9, y);
      if (stairs) stair(p, x, y - 2.35);
    } else {
      const use = ground ? w.use : upper[(i + level) % upper.length];
      const leaf = w.parent && !wings.some((v) => v !== w.parent && adjacent(w, v));
      if (leaf && w.parent && w.parent.x !== w.x) {
        const dir = Math.sign(w.x - w.parent.x);
        const inner = x - dir * 2.25;
        chamber(p, inner - 3.25, y - 5.5, inner + 3.25, y + 5.5, use);
        const outer = x + dir * 3.75;
        const annex = chamber(
          p,
          outer - 1.75,
          y - 5.5,
          outer + 1.75,
          y + 5.5,
          ground ? 'Strongroom' : 'Wardrobe',
        );
        annex.itemSite = point(outer, y - 1.9);
        annex.creatureSite = point(outer, y + 1.9);
        opening(p, x + dir * 1.5, y, 0);
      } else if (leaf && w.y < -6) {
        chamber(p, x - 5.5, y - 1, x + 5.5, y + 5.5, use);
        chamber(p, x - 5.5, y - 5.5, x + 5.5, y - 2, ground ? 'Strongroom' : 'Wardrobe');
        opening(p, x, y - 1.5, 90);
      } else chamber(p, x - 5.5, y - 5.5, x + 5.5, y + 5.5, use);
      for (const dir of [-1, 1]) {
        const outside = !wings.some((v) => onFloor(v) && v.x === w.x && v.y === w.y + dir * 12);
        if (outside && !(dir === 1 && Math.abs(w.x) === 6 && w.y === -18))
          fitting(p, 'window', x, y + dir * 6, 90);
      }
    }
    const parent = w.parent ?? point(Math.sign(w.x) * 6, -6);
    join(w, parent);
    if (loops) for (const v of wings.slice(0, i)) if (v !== parent && onFloor(v) && adjacent(w, v)) join(w, v);
  }
  // The gatehouse and outlying defences stop below the upper apartments.
  const gate = p.court.gate;
  if (ground) {
    // A vaulted entry passage has a small guard post on either side.
    const passage = chamber(p, gate.x - 2, gate.y - 5.5, gate.x + 2, gate.y + 5.5, 'Gatehouse');
    passage.itemSite = point(gate.x, gate.y - 2);
    passage.creatureSite = point(gate.x, gate.y + 2);
    for (const side of [-1, 1]) {
      const x = gate.x + side * 4.25;
      const post = chamber(p, x - 1.25, gate.y - 5.5, x + 1.25, gate.y + 5.5, 'Guard post');
      post.itemSite = point(x, gate.y - 2);
      post.creatureSite = point(x, gate.y + 2);
      opening(p, gate.x + side * 2.5, gate.y, 0);
      fitting(p, 'window', x, gate.y + 6, 90);
    }
  } else p.roofs.push({ ...gate, halfWidth: 5.5, halfHeight: 5.5, round: false });
  for (const s of spurs) {
    const x = ox + s.x + s.side * 6,
      y = oy + s.y;
    if (!ground) {
      p.roofs.push({ x, y, halfWidth: 5.5, halfHeight: 5.5, round: s.tower });
      continue;
    }
    if (s.range) opening(p, x, oy + 12, 90);
    if (s.tower) room(p, x, y, 5.5, 5.5, 'Watchtower', 'round');
    else chamber(p, x - 5.5, y - 5.5, x + 5.5, y + 5.5, 'Armoury');
    opening(p, ox + s.x + s.side * 0.5, y, 0);
  }
  return p;
}
