import { SeededRandom } from '../utils/random.js';
import { survey, excavate, fitting, room, point } from './construction.js';
import type { Position } from './plan.js';
import type { BuiltPlan, CastleYard, RoomUse } from './underground.js';
import { chamber, opening, stair } from './building-parts.js';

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

// Design the defences and the inhabited ranges together, before cutting a floor.
// The hall faces south. Its two shoulders separate supplies from the garrison.
function castleLayout(seed: number, size: BuiltPlan['size']) {
  const rng = new SeededRandom(seed);
  const large = size === 'large',
    small = size === 'small';
  const half = (large ? 15 : small ? 11 : 13) + rng.int(0, 3);
  const kitchen = rng.bool() ? 1 : -1;
  const secondStair = large && rng.bool(0.7);
  const gateOffset = rng.int(-6, 7);
  const rearDepth = rng.int(9, 13);
  // The curtain can splay out, narrow towards the gate or follow a spur
  // on one side. Its changes of direction are defended by the watchtowers.
  const profile = rng.int(0, 3);
  // The first partition on both sides meets the inner gate wall.
  const ward = large ? rng.int(14, 17) : 0;
  const flanks = [-1, 1].map((side) => {
    const supplies = side === kitchen;
    const rooms: RoomUse[] = supplies
      ? small
        ? []
        : large
          ? ['Storeroom', 'Stables']
          : ['Stables']
      : large || (!small && rng.bool())
        ? ['Barracks', 'Armoury']
        : ['Barracks'];
    const bay = rng.int(10, 14);
    const depth = ward ? ward + bay : rooms.length * bay;
    const flare = profile === 0 || (profile === 2 && side === kitchen);
    const span = half + (flare ? rng.int(14, 21) : rng.int(5, 11));
    const watch = Math.max(depth + 12, (large ? 30 : small ? 17 : 22) + rng.int(-3, 6));
    return {
      side,
      supplies,
      rooms,
      bay,
      depth,
      span,
      watch,
      storeys: rng.int(1, 4),
      stair: !supplies || secondStair,
    };
  });
  const drums = large || (!small && profile !== 1);
  const gateY = Math.max(...flanks.map((f) => f.watch)) + (drums ? rng.int(10, 16) : rng.int(6, 11));
  return { half, rearDepth, gateOffset, gateY, flanks, drums, ward };
}

// Scan-convert the curtain wall, including the angled sides of the bailey.
// The same vertices are used to draw the paving on every storey.
function pave(p: BuiltPlan, outline: Position[], holes: Position[][] = []) {
  const r = p.resolution;
  for (let j = 0; j < p.height * r; j++) {
    const y = (j + 0.5) / r;
    const hits: number[] = [];
    for (const ring of [outline, ...holes])
      ring.forEach((a, k) => {
        const b = ring[(k + 1) % ring.length];
        if (a.y <= y !== b.y <= y) hits.push(a.x + ((y - a.y) * (b.x - a.x)) / (b.y - a.y));
      });
    if (!hits.length) continue;
    hits.sort((a, b) => a - b);
    for (let i = 1; i < hits.length; i += 2) {
      const first = Math.ceil(hits[i - 1] * r - 0.5),
        last = Math.ceil(hits[i] * r - 0.5);
      p.cells.fill(1, j * p.width * r + first, j * p.width * r + last);
    }
  }
}

// Set the height once per tower. A short drum only serves the wall walk,
// while a taller lookout has its own return flight above the battlements.
function watchtower(p: BuiltPlan, x: number, y: number) {
  const rng = new SeededRandom(p.seed ^ (x * 64) ^ (y * 16384));
  const top = Math.min(p.levels, rng.int(2, 5));
  if (p.level > top) {
    p.roofs!.push({ x, y, halfWidth: 5.5, halfHeight: 5.5, round: true });
    return;
  }
  const c = room(p, x, y, 5.5, 5.5, 'Watchtower', 'round');
  c.itemSite = point(x - 1.9, y);
  c.creatureSite = point(x + 1.9, y);
  stair(p, x, y - 2.35, top);
  if (p.level > 2) {
    // Above the wall walk the only access is the stair. The old doorway
    // becomes a firing slit overlooking the court.
    for (const d of [-1, 1]) {
      fitting(p, 'window', x + d * 6, y, 0);
      fitting(p, 'window', x, y + d * 6, 90);
    }
  }
}

function crossWall(p: BuiltPlan, gate: Position, halfWidth: number) {
  const r = p.resolution;
  for (let j = (gate.y - 0.5) * r; j < (gate.y + 0.5) * r; j++) {
    const mid = j * p.width * r + gate.x * r;
    p.cells.fill(0, mid - halfWidth * r, mid - 1.5 * r);
    p.cells.fill(0, mid + 1.5 * r, mid + halfWidth * r);
  }
}

// Rasterise the inside edge of the same polygons used by the courtyard.
// Restrict to the paved footprint, including at concave turns and around
// the inner castle. Never fill the open space between two curtains.
function wallWalk(p: BuiltPlan) {
  const { outline, yards, walkWidth, innerGate } = p.court!;
  const r = p.resolution,
    stride = p.width * r;
  const mask = { ...p, cells: new Uint8Array(p.cells.length) };
  for (const ward of yards ?? [{ outline, holes: [] }]) {
    mask.cells.fill(0);
    pave(mask, ward.outline, ward.holes);
    ward.outline.forEach((a, i) => {
      const b = ward.outline[(i + 1) % ward.outline.length];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const length2 = dx * dx + dy * dy;
      if (!length2) return;
      const left = Math.max(0, Math.floor((Math.min(a.x, b.x) - walkWidth) * r));
      const right = Math.min(stride, Math.ceil((Math.max(a.x, b.x) + walkWidth) * r));
      const top = Math.max(0, Math.floor((Math.min(a.y, b.y) - walkWidth) * r));
      const bottom = Math.min(p.height * r, Math.ceil((Math.max(a.y, b.y) + walkWidth) * r));
      for (let j = top; j < bottom; j++) {
        for (let k = left; k < right; k++) {
          const cell = j * stride + k;
          if (!mask.cells[cell]) continue;
          const x = (k + 0.5) / r - a.x,
            y = (j + 0.5) / r - a.y;
          const t = Math.max(0, Math.min(1, (x * dx + y * dy) / length2));
          if ((x - dx * t) ** 2 + (y - dy * t) ** 2 <= walkWidth ** 2) p.cells[cell] = 1;
        }
      }
    });
  }
  if (innerGate) {
    const w = outline[0].x - innerGate.x;
    excavate(p, innerGate, w, walkWidth + 0.5);
    // The cross wall itself is solid below. Keep only its gateway open.
    crossWall(p, innerGate, w);
  }
}

export function castle(seed: number, size: BuiltPlan['size'], loops: boolean, level: number, levels: number) {
  const p = castleFloor(seed, size, loops, level, levels);
  if (level === 2) wallWalk(p);
  // Tower slots must retain their indices if adding a storey makes the
  // keep habitable on this floor. The editor saves room contents by index.
  if (level >= 4) p.chambers.sort((a, b) => Number(b.shape === 'round') - Number(a.shape === 'round'));
  return p;
}

function castleFloor(seed: number, size: BuiltPlan['size'], loops: boolean, level: number, levels: number) {
  const form = new SeededRandom(seed ^ 0x34362).float();
  if (form >= 0.3)
    return enclosures(
      seed,
      size,
      loops,
      level,
      levels,
      form < 0.53 ? 'crag' : form < 0.77 || size === 'small' ? 'ridge' : 'concentric',
    );
  const { half, rearDepth, gateOffset, gateY, flanks, drums, ward } = castleLayout(seed, size);
  const x = Math.max(...flanks.map((f) => f.span)) + 15;
  const y = rearDepth + 26;
  const p = survey('castle', seed, size, 2 * x, y + gateY + 17, level, levels);
  const ground = level === 1;
  const roofs: NonNullable<BuiltPlan['roofs']> = [];
  p.roofs = roofs;
  const gate = point(x + gateOffset, y + gateY + 6);
  const centre = point(x, y + (gateY + ward) / 2);
  const curtains: [Position, Position][] = [];
  const innerGate = ward ? point(x, y + ward) : undefined;
  // Walk clockwise round the actual open court. Only exposed stretches
  // need a curtain wall. The ranges form the rest of the enclosure.
  const sides = flanks.map(({ side, depth, span, watch }) => {
    const corner = point(x + side * (half + 11.5), y + depth + 0.5);
    const outer = x + side * span;
    const shoulder = point(outer, y + watch - 4);
    const turn = point(outer, y + watch + 4);
    const foot = point(gate.x + side * (drums ? 13.5 : 5.5), y + gateY - 0.5);
    const flankX = x + side * (half + 12.85);
    curtains.push(
      [point(flankX, y - 12.55), point(flankX, corner.y + 0.4)],
      [corner, point(outer + side, shoulder.y + 0.5)],
      [point(outer + side, turn.y - 0.5), foot],
      [foot, point(gate.x + side * 2, foot.y)],
    );
    if (innerGate) curtains.push([point(x + side * half, innerGate.y), point(x + side * 1.5, innerGate.y)]);
    return [
      point(x + side * (half - 0.5), y + 0.5),
      point(x + side * (half - 0.5), y + depth + 0.5),
      corner,
      shoulder,
      turn,
      foot,
    ];
  });
  const outline = [...sides[1], ...sides[0].reverse()];
  // The rear apartments form the back wall of the keep.
  for (const { side, supplies } of flanks) {
    const edge = y - 22 - rearDepth + (supplies ? 3 : 0) - 0.85;
    curtains.push(
      [point(x, edge), point(x + side * (half + 0.85), edge)],
      [point(x + side * (half + 0.85), edge), point(x + side * (half + 0.85), y - 22)],
    );
  }
  p.court = { centre, depth: gateY, gate, outline, curtains, innerGate, walkWidth: 4 };
  if (ground) {
    pave(p, outline);
    // Only the central rectangle is guaranteed to be paved. The editor
    // uses the polygon for the irregular parts beside the flanking walls.
    const w = half - 0.5;
    p.chambers.push({
      ...centre,
      use: 'Courtyard',
      shape: 'square',
      halfWidth: w,
      halfHeight: (gateY - ward) / 2 - 0.5,
      radius: w,
      itemSite: point(x - 1.9, centre.y),
      creatureSite: point(x + 1.9, centre.y),
    });
    if (innerGate) {
      // A transverse wall separates the garrison yard from the inner ward.
      crossWall(p, innerGate, w);
      chamber(p, x - w, y + 0.5, x + w, innerGate.y - 0.5, 'Inner ward');
      opening(p, x, innerGate.y, 90, true);
    }
    p.entrance = point(gate.x, gate.y + 6.5);
    opening(p, x, y, 90, true);
  }

  function tower(tx: number, ty: number, use: RoomUse, active: boolean) {
    if (!active) {
      roofs.push({ x: tx, y: ty, halfWidth: 5.5, halfHeight: 5.5, round: true });
      return;
    }
    const c = room(p, tx, ty, 5.5, 5.5, use, 'round');
    c.itemSite = point(tx - 1.9, ty);
    c.creatureSite = point(tx + 1.9, ty);
    if (use === 'Stair tower') stair(p, tx, ty - 2.35);
  }

  // Public hall and audience chamber below, paired private apartments
  // above. Both halves have their own door onto the stair gallery.
  const galleryY = y - 18.5;
  // Leave a final lookout level above the pitched roofs of tall keeps.
  const aboveKeep = levels >= 4 && level === levels;
  if (aboveKeep) roofs.push({ x, y: y - 11, halfWidth: half - 0.5, halfHeight: 10.5, round: false });
  else chamber(p, x - half + 0.5, y - 21.5, x + half - 0.5, y - 15.5, 'Gallery');
  if (level <= 2)
    chamber(p, x - half + 0.5, y - 14.5, x + half - 0.5, y - 0.5, ground ? 'Great hall' : 'Throne room');
  const apartments: RoomUse[][] = [
    ['Bedroom', 'Study'],
    ['Library', 'Study'],
  ];
  for (const [index, flank] of flanks.entries()) {
    const { side, supplies, stair: shaft, storeys, depth, span, watch, bay, rooms } = flank;
    const at = (distance: number) => x + side * distance;
    const range = (a: number, b: number, top: number, bottom: number, use: RoomUse) => {
      return chamber(p, at(side < 0 ? b : a), top, at(side < 0 ? a : b), bottom, use);
    };
    const bayX = at(half / 2);
    if (!aboveKeep) opening(p, bayX, y - 15, 90);
    if (level > 2 && !aboveKeep) range(0.5, half - 0.5, y - 14.5, y - 0.5, apartments[level - 3][index]);
    if (!aboveKeep && (!ground || half >= 12)) fitting(p, 'window', bayX, y, 90);

    // A projecting chapel and the steward's office back onto the gallery.
    // Higher floors step back independently of the two stair positions.
    const back = y - 22 - rearDepth + (supplies ? 3 : 0);
    const rearHeight = supplies ? 2 : 3;
    if (level <= rearHeight) {
      const use = ground ? (supplies ? 'Study' : 'Chapel') : supplies ? 'Library' : 'Bedroom';
      range(0.5, half - 0.5, back + 0.5, y - 22.5, use);
      opening(p, bayX, y - 22, 90);
      fitting(p, 'window', bayX, back, 90);
    } else {
      roofs.push({
        x: bayX,
        y: (back + y - 22) / 2,
        halfWidth: (half - 1) / 2,
        halfHeight: (y - 23 - back) / 2,
        round: false,
      });
      if (!aboveKeep) fitting(p, 'window', bayX, y - 22, 90);
    }

    // Keep towers anchor both ends of the gallery. A flight never relies
    // on a lower service wing for access to the next floor.
    const tx = at(half + 6);
    const active = shaft || level <= storeys;
    tower(tx, galleryY, shaft && levels > 1 ? 'Stair tower' : 'Watchtower', active);
    if (active && !aboveKeep) opening(p, at(half), galleryY, 0);
    else if (active || !aboveKeep) fitting(p, 'window', at(half), galleryY, 0);

    // The hall gives directly onto a kitchen and a guardroom. Each has
    // its own secure annex. The yard doors provide a separate service route.
    if (level <= storeys) {
      const use = ground ? (supplies ? 'Kitchen' : 'Guardroom') : supplies ? 'Bedroom' : 'Study';
      range(half + 0.5, half + 8, y - 12, y - 0.5, use);
      const annex = range(
        half + 9,
        half + 11.5,
        y - 12,
        y - 0.5,
        ground ? (supplies ? 'Pantry' : rooms.length > 1 ? 'Strongroom' : 'Armoury') : 'Wardrobe',
      );
      annex.itemSite = point(annex.x, annex.y - 1.9);
      annex.creatureSite = point(annex.x, annex.y + 1.9);
      opening(p, at(half), y - 6, 0);
      opening(p, at(half + 8.5), y - 6, 0);
      if (loops && ground) opening(p, tx, y - 12.5, 90);
      fitting(p, 'window', at(half + 12), y - 6, 0);
    } else {
      roofs.push({ x: tx, y: y - 6.25, halfWidth: 5.5, halfHeight: 5.75, round: false });
      if (!aboveKeep) fitting(p, 'window', at(half), y - 6, 0);
    }
    // The barracks and stores have direct yard access, even when the
    // optional internal service doors are closed.
    if (ground) {
      if (!depth || (loops && rooms[0] !== 'Stables')) opening(p, at(half + 4), y, 90);
      for (const [i, use] of rooms.entries()) {
        const top = y + i * (ward || bay);
        const bottom = top + (!i && ward ? ward : bay);
        const c = range(half + 0.5, half + 11.5, top + 0.5, bottom - 0.5, use);
        opening(p, at(half), c.y, 0);
        fitting(p, 'window', at(half + 12), c.y, 0);
        if (i && loops && !ward) opening(p, tx, top, 90);
      }
    } else if (depth)
      roofs.push({ x: tx, y: y + depth / 2, halfWidth: 5.5, halfHeight: (depth - 1) / 2, round: false });

    // Drums cover the flanks. A smaller keep has a single vaulted
    // gatehouse with two guard chambers instead of paired gate towers.
    watchtower(p, at(span + 6), y + watch);
    if (drums) {
      const postX = gate.x + side * 8.5;
      tower(postX, gate.y, 'Guard post', level <= 2);
      if (side === -1 && level <= 2) stair(p, postX, gate.y - 2.35, Math.min(levels, 2));
    } else if (level <= 2) {
      const gx = gate.x + side * 4.25;
      const post = chamber(p, gx - 1.25, gate.y - 5.5, gx + 1.25, gate.y + 5.5, 'Guard post');
      post.itemSite = point(gx, gate.y - 2);
      post.creatureSite = point(gx, gate.y + 2);
      fitting(p, 'window', gx, gate.y + 6, 90);
    }
    if (level <= 2) {
      opening(p, at(span + 0.5), y + watch, 0);
      opening(p, gate.x + side * 2.5, gate.y, 0);
    }
  }
  if (level <= 2) {
    const entry = chamber(
      p,
      gate.x - 2,
      gate.y - 5.5,
      gate.x + 2,
      gate.y + 5.5,
      ground ? 'Gatehouse' : 'Winch room',
    );
    entry.itemSite = point(gate.x, gate.y - 2);
    entry.creatureSite = point(gate.x, gate.y + 2);
    opening(p, gate.x, gate.y - 6, 90, ground);
    if (ground) opening(p, gate.x, gate.y + 6, 90, true);
    else {
      fitting(p, 'window', gate.x, gate.y + 6, 90);
      opening(p, x, y, 90);
    }
  } else roofs.push({ ...gate, halfWidth: drums ? 2 : 5.5, halfHeight: 5.5, round: false });
  return p;
}

// A ward is a walkable polygon with explicit wall runs. Separate the
// inhabited range from the curtain so ridges can turn or change width.
function enclosures(
  seed: number,
  size: BuiltPlan['size'],
  loops: boolean,
  level: number,
  levels: number,
  form: 'crag' | 'ridge' | 'concentric',
) {
  const rng = new SeededRandom(seed ^ 0xf72a1);
  const tier = { small: 0, medium: 1, large: 2 }[size];
  const extra = rng.int(0, 5) + tier * 3;
  const first = 36 + extra;
  const last = first + 24 + rng.int(0, 6) + tier * 4;
  const width = form === 'ridge' ? last + 63 : form === 'crag' ? 80 + extra : 120;
  const height = form === 'ridge' ? 64 : form === 'crag' ? 63 + extra : 106 + extra;
  const p = survey('castle', seed, size, width, height, level, levels);
  const ground = level === 1;
  const roofs: NonNullable<BuiltPlan['roofs']> = [];
  p.roofs = roofs;
  const curtains: [Position, Position][] = [];
  const yards: CastleYard[] = [];
  type XY = [number, number];
  const wall = (...points: XY[]) => {
    for (let i = 1; i < points.length; i++) curtains.push([point(...points[i - 1]), point(...points[i])]);
  };
  function yard(use: CastleYard['use'], at: XY, vertices: XY[], route: XY[], voids: XY[][] = []) {
    const coords = ([x, y]: XY) => point(x, y);
    const outline = vertices.map(coords),
      centre = coords(at),
      holes = voids.map((v) => v.map(coords));
    yards.push({ use, centre, outline, holes, route: route.map(coords) });
    if (!ground) return;
    pave(p, outline, holes);
    p.chambers.push({
      ...centre,
      use,
      shape: 'square',
      halfWidth: 4,
      halfHeight: 3,
      radius: 4,
      itemSite: point(centre.x - 1.9, centre.y),
      creatureSite: point(centre.x + 1.9, centre.y),
    });
  }
  const door = (x: number, y: number, angle = 0, gate = false) => {
    if (level <= 2) opening(p, x, y, angle, ground && gate);
  };
  function range(left: number, top: number, right: number, bottom: number, use: RoomUse) {
    if (ground || (level === 2 && (use === 'Gatehouse' || use === 'Guard post'))) {
      const c = chamber(p, left, top, right, bottom, !ground && use === 'Gatehouse' ? 'Winch room' : use);
      if (c.halfWidth < 3) {
        c.itemSite = point(c.x, c.y - 1.9);
        c.creatureSite = point(c.x, c.y + 1.9);
      }
    } else
      roofs.push({
        x: (left + right) / 2,
        y: (top + bottom) / 2,
        halfWidth: (right - left) / 2,
        halfHeight: (bottom - top) / 2,
        round: false,
      });
  }
  // A vaulted western entrance. Both flanking chambers open onto the
  // passage, never directly to the outside or through the curtain.
  function entrance(y: number) {
    range(4, y - 2, 15, y + 2, 'Gatehouse');
    for (const d of [-1, 1]) {
      const cy = y + d * 5;
      range(4, cy - 2, 15, cy + 2, 'Guard post');
      door(9.5, y + d * 2.5, 90);
    }
    if (ground) p.entrance = point(3.5, y);
    if (ground) door(3.5, y, 0, true);
    else if (level === 2) fitting(p, 'window', 3.5, y, 0);
    door(15.5, y, 0, true);
    return point(9.5, y);
  }
  // The hall faces the ward. At one end is its permanent stair drum,
  // at the other the shorter kitchen with a private chamber above it.
  function hall(x: number, y: number, face: number, side: number) {
    const tx = x + side * 18;
    if (level === levels && levels >= 4) {
      roofs.push(
        { x, y, halfWidth: 11.5, halfHeight: 6, round: false },
        { x: x - side * 18, y, halfWidth: 5.5, halfHeight: 6, round: false },
      );
      room(p, tx, y, 5.5, 5.5, 'Stair tower', 'round');
      stair(p, tx, y - 2.35);
      fitting(p, 'window', x + side * 12, y, 0);
      return;
    }
    if (level <= 2) {
      chamber(p, x - 11.5, y - 6, x + 11.5, y + 6, ground ? 'Great hall' : 'Throne room');
    } else {
      // Private rooms occupy the two bays above the public hall. The room
      // nearest the stair is always the less private of the two.
      const inner: RoomUse[] = ['Bedroom', 'Library'];
      for (const d of [-1, 1]) {
        const cx = x + d * 6;
        chamber(p, cx - 5.5, y - 6, cx + 5.5, y + 6, d === side ? 'Study' : inner[level - 3]);
      }
      opening(p, x, y, 0);
    }
    room(p, tx, y, 5.5, 5.5, levels > 1 ? 'Stair tower' : 'Watchtower', 'round');
    stair(p, tx, y - 2.35);
    opening(p, x + side * 12, y, 0);
    door(x, y + face * 6.5, 90, true);
    const sx = x - side * 18;
    if (level <= (size === 'small' ? 1 : 2)) {
      const sx1 = sx + side * 1.75;
      chamber(p, sx1 - 3.75, y - 6, sx1 + 3.75, y + 6, ground ? 'Kitchen' : 'Bedroom');
      const storeX = sx - side * 4.25;
      const store = chamber(p, storeX - 1.25, y - 6, storeX + 1.25, y + 6, ground ? 'Pantry' : 'Wardrobe');
      store.itemSite = point(storeX, y - 1.9);
      store.creatureSite = point(storeX, y + 1.9);
      opening(p, sx - side * 2.5, y, 0);
      opening(p, x - side * 12, y, 0);
      if (ground && loops) door(sx1, y + face * 6.5, 90);
    } else roofs.push({ x: sx, y, halfWidth: 5.5, halfHeight: 6, round: false });
    for (const d of [-1, 1]) fitting(p, 'window', x + d * 6, y - face * 6.5, 90);
  }

  let gate: Position;
  if (form === 'ridge') {
    // Three independently defended wards along a narrowing ridge. Offset
    // the two cross gates so the main entrance has no straight line to the hall.
    const a = first,
      b = last,
      c = b + 48,
      low = rng.int(26, 31),
      high = rng.int(34, 38);
    const bend = 15 + rng.int(0, 3);
    yard(
      'Courtyard',
      [(16 + a) / 2, 32],
      [
        [16, 25],
        [a - 6, 17],
        [a, 17],
        [a, 46],
        [21, 43],
        [16, 39],
      ],
      [
        [16, 32],
        [a - 5, low],
        [a, low],
      ],
    );
    yard(
      'Middle ward',
      [(a + b) / 2, 30],
      [
        [a + 1, 17],
        [a + 9, bend],
        [b - 4, bend],
        [b, 22],
        [b, 43],
        [b - 8, 50],
        [a + 10, 50],
        [a + 1, 46],
      ],
      [
        [a + 1, low],
        [b - 8, high],
        [b, high],
      ],
    );
    yard(
      'Inner ward',
      [b + 22, 33],
      [
        [b + 1, 22],
        [c, 22],
        [c, 34],
        [c - 10, 44],
        [b + 10, 44],
        [b + 1, 43],
      ],
      [
        [b + 1, high],
        [b + 25, high],
        [b + 25, 22],
      ],
    );
    gate = entrance(32);
    wall([16, 25], [a - 6, 17], [a + 0.5, 17], [a + 9, bend], [b - 4, bend], [b + 0.5, 22]);
    wall([16, 39], [21, 43], [a + 0.5, 46], [a + 10, 50], [b - 8, 50], [b + 0.5, 43], [b + 10, 44]);
    wall([c - 10, 44], [c, 34], [c, 22]);
    for (const [x, top, bottom, openingY] of [
      [a + 0.5, 17, 46, low],
      [b + 0.5, 22, 43, high],
    ]) {
      wall([x, top], [x, openingY - 1.5]);
      wall([x, openingY + 1.5], [x, bottom]);
      door(x, openingY, 0, true);
    }
    watchtower(p, a + 16, bend - 6.5);
    door(a + 16, bend - 0.5, 90);
    watchtower(p, c + 6.5, 28);
    door(c + 0.5, 28);
    range(a + 10, 51, b - 7, 60, 'Guardroom');
    if (ground) door((a + b + 3) / 2, 50.5, 90);
    range(b + 10, 45, b + 24, 55, 'Barracks');
    range(b + 25, 45, c - 10, 55, 'Armoury');
    if (ground) {
      door(b + 17, 44.5, 90);
      door(b + 31, 44.5, 90);
    }
    hall(b + 25, 15, 1, -1);
  } else if (form === 'crag') {
    // Short, angled enclosure on a spur. Most of the wall has no attached
    // buildings. The hall backs onto the south edge, opposite a lone lookout.
    const h = height - 19,
      east = width - 9,
      mid = 39 + extra,
      tip = rng.int(14, 19);
    const offset = rng.int(0, 5),
      centre = 40 + offset;
    const top: XY[] = [
      [16, 21],
      [26, tip],
      [mid - 6, 15],
      [mid + 6, 15],
      [east - 6, tip + 2],
      [east, 28],
    ];
    const lower: XY[] = [
      [east, h - 5],
      [centre + 24, h],
      [centre - 24, h],
      [16, 35],
    ];
    yard('Courtyard', [mid, 28], top.concat(lower), [
      [16, 28],
      [centre + 3, 28],
      [centre, h],
    ]);
    gate = entrance(28);
    wall(...top.slice(0, 3), [mid - 1.5, 15]);
    wall([mid + 1.5, 15], ...top.slice(3));
    wall(lower[0], lower[1]);
    wall(lower[2], lower[3]);
    watchtower(p, mid, 8.5);
    door(mid, 14.5, 90);
    hall(centre, h + 7, -1, 1);
    // A square flanking chamber sits astride the exposed eastern face.
    range(east + 1, 28, east + 6, h - 5, 'Guardroom');
    if (ground) door(east + 0.5, (h + 23) / 2);
  } else {
    // A continuous outer passage wraps around the inner work. Subtract its
    // footprint before cutting the gate so there is no shortcut through a wall.
    const y = height - 17,
      south = y - 14,
      gy = 47 + rng.int(-5, 6);
    const outer: XY[] = [
      [16, gy - 7],
      [16, 21],
      [29, 8],
      [91, 8],
      [104, 21],
      [104, y - 10],
      [94, y],
      [26, y],
      [16, y - 10],
      [16, gy + 7],
    ];
    const inner: XY[] = [
      [35, 18],
      [85, 18],
      [85, 32],
      [85, south - 11],
      [97, south - 11],
      [97, south + 2],
      [67, south + 2],
      [67, south + 8],
      [53, south + 8],
      [53, south + 2],
      [23, south + 2],
      [23, south - 11],
      [35, south - 11],
    ];
    yard(
      'Courtyard',
      [60, y - 3],
      outer,
      [
        [16, gy],
        [22, gy],
        [22, y - 13],
        [30, y - 5],
        [60, y - 5],
        [60, south + 8],
      ],
      [inner],
    );
    yard(
      'Inner ward',
      [60, 52],
      [
        [36, 32],
        [84, 32],
        [84, 39],
        [72, 39],
        [72, south - 9],
        [84, south - 9],
        [84, south],
        [36, south],
        [36, south - 9],
        [48, south - 9],
        [48, 39],
        [36, 39],
      ],
      [
        [60, south],
        [60, 32],
      ],
    );
    gate = entrance(gy);
    wall(...outer);
    wall([35, 32], [35, 18], [85, 18], [85, 32]);
    wall([36, 32], [36, 39]);
    wall([84, 32], [84, 39]);
    for (const d of [-1, 1]) {
      const side = 60 + d * 24;
      const x = 60 + d * 30.5;
      wall([side, south], [60 + d * 2, south]);
      wall([side, 39], [side, south - 9]);
      watchtower(p, x, south - 4.5);
      door(side + d * 0.5, south - 4.5);
      const tx = 60 + d * 18;
      const split = Math.floor((south + 30) / 2);
      range(tx - 5.5, 40, tx + 5.5, split - 0.5, d === 1 ? 'Armoury' : 'Chapel');
      range(tx - 5.5, split + 0.5, tx + 5.5, south - 10, d === 1 ? 'Barracks' : 'Stables');
      if (ground) {
        door(tx - d * 6, 46);
        door(tx - d * 6, split + 5);
        if (loops) door(tx, split, 90);
      }
      watchtower(p, 60 + d * 23, y + 6.5);
      door(60 + d * 23, y + 0.5, 90);
    }
    range(54, south + 1, 66, south + 7, 'Gatehouse');
    door(60, south + 0.5, 90, true);
    door(60, south + 7.5, 90, true);
    if (level === 2) excavate(p, point(60, south + 9), 1.5, 1.5);
    hall(60, 25, 1, 1);
  }
  const { outline, centre } = yards[0];
  p.court = { outline, centre, gate, depth: height, curtains, yards, walkWidth: 4 };
  return p;
}
