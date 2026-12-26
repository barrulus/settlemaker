import { SeededRandom } from '../utils/random.js';
import { survey, excavate, fitting, room, point } from './construction.js';
import type { BuiltPlan, BuiltRoom, RoomUse } from './underground.js';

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

function stair(p: BuiltPlan, c: BuiltRoom, x: number, y: number, odd: boolean) {
  const to = (p.level % 2 === 1) === odd ? p.level + 1 : p.level - 1;
  if (to < 1 || to > p.levels) return;
  p.links.push({ kind: 'stairs', x: c.x + x, y: c.y + y, to });
  if (to < p.level) p.entrance = point(c.x + x, c.y + y);
}

export function house(seed: number, size: BuiltPlan['size'], loops: boolean, level: number, levels: number) {
  // Keep the envelope, load-bearing partitions and landings in register.
  const rng = new SeededRandom(seed);
  const [width, height, bays] = { small: [22, 17, 2], medium: [26, 20, 2], large: [30, 25, 3] }[size];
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
  stair(p, hall, -1.22, -1.52, true);
  stair(p, hall, 1.22, 1.52, false);
  const kitchenSide = rng.bool() ? -1 : 1;
  const privateRooms: RoomUse[] = ['Bedroom', 'Study', 'Nursery', 'Bedroom', 'Library', 'Bedroom'];
  for (const side of [-1, 1]) {
    const inside = x + side * 3.25;
    const projection = rng.int(0, bays);
    const foot = front + rng.int(-2, 4) * 0.5;
    const head = back + rng.int(-2, 3) * 0.5;
    const groundRooms: RoomUse[] =
      side === kitchenSide
        ? ['Kitchen', size === 'small' ? 'Bedroom' : bays === 3 ? 'Pantry' : 'Study', 'Study']
        : ['Parlour', bays === 3 ? 'Library' : 'Bedroom', 'Bedroom'];
    let top = head;
    for (let i = 0; i < bays; i++) {
      const bottom =
        i === bays - 1 ? foot : Math.round((head + ((foot - head) * (i + 1)) / bays) * 2) / 2 - 0.25;
      const outside =
        x + side * (x - 2.25 - (i === projection ? 0 : rng.int(2, size === 'small' ? 4 : 5) * 0.5));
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

export function castle(seed: number, size: BuiltPlan['size'], loops: boolean, level: number, levels: number) {
  const rng = new SeededRandom(seed);
  const [baseWidth, baseHeight, bays] = { small: [54, 42, 1], medium: [62, 50, 2], large: [70, 60, 3] }[size];
  const width = baseWidth + rng.int(0, 4) * 2;
  const height = baseHeight + rng.int(0, 3) * bays;
  const p = survey('castle', seed, size, width, height, level, levels);
  const x = width / 2,
    y = height / 2;
  const ground = level === 1;
  // Both storeys and towers share fixed bearings. The south gate opens
  // into the court. Above it a narrow gallery surrounds an open void.
  if (ground) {
    p.entrance = point(x, height - 4);
    chamber(p, 14, 14, width - 14, height - 14, 'Courtyard');
    opening(p, x, height - 4.5, 90, true);
  } else {
    for (const j of [15, height - 15]) excavate(p, point(x, j), x - 14, 1);
    for (const i of [15, width - 15]) excavate(p, point(i, y), 1, y - 14);
  }
  opening(p, x, height - 13.5, 90, true);
  if (loops) opening(p, x, 13.5, 90, true);
  const serviceSide = rng.bool() ? 1 : -1;
  const northStairSide = rng.bool() ? -1 : 1;
  for (const north of [true, false]) {
    const cy = north ? 9 : height - 9;
    const span = Math.min(x - 23, Math.floor((x - 15.5) * 0.45) + rng.int(-1, 2));
    const hall: RoomUse = ground ? 'Great hall' : level === 2 ? 'Throne room' : 'Library';
    const gate: RoomUse = ground ? 'Gatehouse' : 'Guardroom';
    const centre = chamber(p, x - span, cy - 4, x + span, cy + 4, north ? hall : gate);
    const pair: RoomUse[] = north
      ? ground
        ? ['Kitchen', 'Chapel']
        : ['Study', 'Bedroom']
      : ground
        ? ['Armoury', 'Guardroom']
        : ['Barracks', 'Library'];
    if (north || !ground)
      for (const offset of [-1, 1])
        fitting(p, 'window', centre.x + offset * span * 0.5, cy + (north ? -4.5 : 4.5), 90);
    for (const side of [-1, 1]) {
      const cx = side < 0 ? 9 : width - 9;
      const inner = x + side * (span + 1),
        outer = cx - side * 6.5;
      const use = pair[side === serviceSide ? 0 : 1];
      const c = chamber(p, Math.min(inner, outer), cy - 4, Math.max(outer, inner), cy + 4, use);
      fitting(p, 'window', c.x, cy + (north ? -4.5 : 4.5), 90);
      opening(p, inner - side * 0.5, cy, 0);
      opening(p, cx - side * 6, cy, 0);
      opening(p, cx, cy + (north ? 6 : -6), 90);
      const tower = room(p, cx, cy, 5.5, 5.5, 'Watchtower', 'round');
      tower.itemSite = point(cx - 1.9, cy);
      tower.creatureSite = point(cx + 1.9, cy);
      if (side === (north ? northStairSide : -northStairSide)) stair(p, tower, 0, north ? -2.55 : 2.55, north);
    }
  }
  for (const side of [-1, 1]) {
    const cx = side < 0 ? 9 : width - 9;
    const step = (height - 30) / bays;
    const uses: RoomUse[] = ground
      ? ['Barracks', 'Storeroom', 'Armoury', 'Guardroom', 'Pantry', 'Workshop']
      : ['Bedroom', 'Study', 'Guardroom', 'Chapel', 'Library', 'Barracks'];
    for (let i = 0; i < bays; i++) {
      const top = 15.5 + i * step;
      const c = chamber(
        p,
        cx - 4,
        top,
        cx + 4,
        top + step - 1,
        uses[(i + (side === serviceSide ? 0 : bays) + level - 1) % uses.length],
      );
      if (i) opening(p, cx, top - 0.5, 90);
      if (loops) opening(p, cx - side * 4.5, c.y, 0);
      fitting(p, 'window', cx + side * 4.5, c.y, 0);
    }
  }
  return p;
}
