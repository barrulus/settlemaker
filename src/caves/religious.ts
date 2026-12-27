import { SeededRandom } from '../utils/random.js';
import { chamber, opening, stair } from './building-parts.js';
import { excavate, fitting, point, survey } from './construction.js';
import type { BuiltPlan, RoomUse } from './underground.js';

export const RELIGIOUS_PRESETS = ['temple', 'church', 'cathedral', 'monastery'] as const;
export type ReligiousPreset = (typeof RELIGIOUS_PRESETS)[number];
export function isReligiousPreset(value?: string): value is ReligiousPreset {
  return RELIGIOUS_PRESETS.some((preset) => preset === value);
}

type Options = {
  seed: number;
  size: BuiltPlan['size'];
  level: number;
  levels: number;
  preset: ReligiousPreset;
};

// Dimensions run between wall centrelines. An arch cuts through the shared
// wall, while a door also carries an editable plan's usual fitting.
function layout(options: Options, width: number, height: number) {
  const { seed, size, preset, level, levels } = options;
  const p = survey('house', seed, size, width, height, level, levels);
  p.preset = preset;
  p.roofs = [];
  const cx = width / 2;
  const room = (l: number, t: number, r: number, b: number, use: RoomUse, top = levels, open = false) => {
    if (level <= top) {
      const c = chamber(p, l + 0.25, t + 0.25, r - 0.25, b - 0.25, use);
      if (c.halfWidth < 1.9) {
        c.itemSite = point(c.x, c.y - 1.17);
        c.creatureSite = point(c.x, c.y + 1.17);
      }
    } else {
      const box = {
        x: (l + r) / 2,
        y: (t + b) / 2,
        halfWidth: (r - l) / 2 - 0.25,
        halfHeight: (b - t) / 2 - 0.25,
      };
      if (open && level === 2) (p.openBelow ??= []).push({ ...box, use });
      else p.roofs!.push({ ...box, round: false });
    }
  };
  const door = (x: number, y: number, angle = 0) => opening(p, x, y, angle);
  const window = (x: number, y: number, angle = 0) => fitting(p, 'window', x, y, angle);
  const pillar = (x: number, y: number) => fitting(p, 'pillar', x, y);
  const arch = (x: number, y: number, span: number, angle = 90) => {
    excavate(p, point(x, y), angle ? span / 2 : 0.25, angle ? 0.25 : span / 2);
  };
  if (level === 1) {
    p.entrance = point(cx, height - 3 + 0.25);
    door(cx, height - 3, 90);
  }
  return { p, cx, room, door, window, pillar, arch };
}

export function religiousHouse(
  preset: ReligiousPreset,
  seed: number,
  size: BuiltPlan['size'],
  loops: boolean,
  level: number,
  levels: number,
) {
  const options = { preset, seed, size, level, levels };
  const rng = new SeededRandom(seed);
  const tier = { small: 0, medium: 1, large: 2 }[size];
  const hand = rng.bool() ? 1 : -1;
  const sides = [hand, -hand];
  const ground = level === 1;
  const bays = 4 + tier + rng.int(0, 3);

  if (preset === 'temple') {
    // A columned forecourt leads through the cella to a raised altar.
    // Above it the three sides of the gallery face the open central hall.
    const half = 6 + tier + rng.int(0, 2),
      width = 2 * half + 18;
    const rear = 3,
      altar = rear + 8 + tier,
      porch = altar + bays * 3,
      end = porch + 6;
    const { p, cx, room, door, arch, window, pillar } = layout(options, width, end + 3);
    room(cx - half, rear, cx + half, altar, ground ? 'Sanctuary' : level === 2 ? 'Archives' : 'Study');
    room(cx - half, altar, cx + half, porch, 'Temple hall', 1, true);
    room(3, porch, width - 3, end, ground ? 'Portico' : 'Upper gallery', 2);
    for (const d of sides) {
      const edge = cx + d * half,
        outer = edge + d * 6,
        x = edge + d * 3;
      const l = x - 3,
        r = x + 3;
      const top = d === hand ? levels : 2;
      room(
        l,
        rear,
        r,
        altar,
        ground ? (d === hand ? 'Vestry' : 'Treasury') : d === hand ? 'Landing' : 'Library',
        top,
      );
      if (d === hand) stair(p, x, rear + 2);
      if (level <= top) {
        door(edge, (rear + altar) / 2);
        window(x, rear, 90);
      }
      room(l, altar, r, porch, ground ? 'Colonnade' : 'Upper gallery', 2);
      if (level <= 2) {
        arch(x, porch, 3.5);
        if (d === hand || loops) door(x, altar, 90);
        for (let i = 0; i < bays; i++) {
          const y = altar + 1.5 + 3 * i;
          window(outer, y);
          if (ground) arch(edge, y, 2, 0);
        }
        for (let i = 0; i <= bays; i++) {
          pillar(edge, altar + 3 * i);
          pillar(outer - d, altar + 3 * i);
        }
        for (let i = 0; i < 3; i++) pillar(cx + d * (1.75 + (i * (half + 3)) / 3), end - 1);
      }
      window(cx + d * half * 0.5, rear, 90);
    }
    if (ground) {
      arch(cx, altar, half);
      arch(cx, porch, half + 1);
    }
    return p;
  }

  if (preset === 'monastery') {
    // A continuous covered walk around a square garth. All four ranges
    // open onto it, so closing the optional internal doors never cuts access.
    const range = 8 + tier + rng.int(0, 2),
      walk = 4,
      gap = 12 + 2 * tier + rng.int(0, 4);
    const width = 6 + 2 * (range + walk) + gap;
    const north = 12 + tier,
      south = north + walk * 2 + gap + 4,
      end = south + 8;
    const { p, cx, room, door, arch, window, pillar } = layout(options, width, end + 3);
    const left = 3 + range,
      right = width - left;
    const mid = (north + south) / 2;
    p.garden = { x: cx, y: mid, halfWidth: gap / 2, halfHeight: (south - north) / 2 - walk };
    room(left, 3, right, north, ground ? 'Abbey church' : 'Dormitory', 2);
    room(left, north, right, north + walk, 'Cloister', 2);
    room(left, south - walk, right, south, 'Cloister', 2);
    room(left, south, right, end, ground ? 'Entrance hall' : 'Landing');
    stair(p, cx, south + 1.75);
    if (level <= 2) {
      door(cx, north, 90);
      for (const d of sides) {
        door(cx + d * 4, south, 90);
        for (let i = 0; i < 3; i++) window(cx + d * (2.5 + 3 * i), 3, 90);
      }
    }
    if (!ground) for (const d of sides) window(cx + d * 4, end, 90);
    for (const d of sides) {
      const inner = d === 1 ? right : left;
      const x = inner + (d * range) / 2,
        outer = inner + d * range;
      const a = x - range / 2,
        b = x + range / 2;
      const near = inner - (d * walk) / 2,
        staff = d === hand;
      room(near - walk / 2, north + walk, near + walk / 2, south - walk, 'Cloister', 2);
      room(a, 3, b, north, staff ? 'Vestry' : 'Library', 2);
      const top = staff ? 2 : 1;
      room(a, north, b, mid, ground ? (staff ? 'Chapter house' : 'Kitchen') : 'Scriptorium', top);
      room(a, mid, b, south, ground ? (staff ? 'Scriptorium' : 'Refectory') : 'Dormitory', top);
      const frontTop = staff ? levels : 3;
      room(
        a,
        south,
        b,
        end,
        ground ? (staff ? 'Study' : 'Infirmary') : staff ? 'Abbot’s quarters' : 'Bedroom',
        frontTop,
      );
      if (level <= frontTop) {
        door(inner, south + 4);
        window(x, end, 90);
      }
      if (level <= 2) {
        door(inner, d === 1 ? 4.5 : (3 + north) / 2);
        window(x, 3, 90);
        arch(near, north + walk, walk - 0.5);
        arch(near, south - walk, walk - 0.5);
        const rail = inner - d * walk;
        for (let i = 0; i <= bays; i++) pillar(rail, north + walk + ((gap + 4) * i) / bays);
        for (let i = 1; i < bays; i++)
          pillar(left + walk + (gap * i) / bays, d === 1 ? north + walk : south - walk);
      }
      if (level <= top) {
        for (const y of [(north + mid) / 2, (mid + south) / 2]) {
          door(inner, y);
          window(outer, y - 2);
          window(outer, y + 2);
        }
        if (loops) {
          door(x, mid, 90);
          door(x, north, 90);
        }
      }
    }
    return p;
  }

  // A parish church and cathedral share a nave and a western entrance.
  // Only the cathedral has a crossing, transepts, choir and paired towers.
  const cathedral = preset === 'cathedral';
  const half = (cathedral ? 6 : 5) + tier,
    aisle = 5 + tier,
    outside = half + aisle;
  const span = outside + (cathedral ? 8 + tier : 1);
  const apse = 3 + 7 + tier,
    choir = apse + (cathedral ? 9 + tier : 0);
  const nave = choir + (cathedral ? 10 + tier : 0);
  const front = nave + (bays + (cathedral ? 2 : 0)) * 3.5,
    end = front + 7;
  const { p, cx, room, door, arch, pillar, window } = layout(options, 2 * span + 6, end + 3);
  room(cx - half, 3, cx + half, apse, cathedral ? 'Apse' : 'Chancel', 1);
  if (ground) {
    // Chamfer only the two end corners, preserving the full chancel arch.
    const r = p.resolution,
      stride = p.width * r;
    for (let j = 0; j < 3 * r; j++) {
      const start = (3 * r + 1 + j) * stride;
      for (const d of sides) {
        const edge = start + (cx + d * half) * r;
        const cut = 3 * r - j;
        p.cells.fill(0, edge + (d === 1 ? -cut : 0), edge + (d === 1 ? 0 : cut));
      }
    }
    window(cx, 3, 90);
    arch(cx, apse, half + 1);
  }
  if (cathedral) {
    room(cx - half, apse, cx + half, choir, 'Choir', 1);
    room(cx - half, choir, cx + half, nave, 'Crossing', 1, true);
    if (ground) {
      arch(cx, choir, half + 2);
      arch(cx, nave, half + 2);
    }
  }
  room(cx - half, nave, cx + half, front, 'Nave', 1, true);
  const otherTower = cathedral ? Math.min(levels, 2 + rng.int(0, 3)) : 1;
  const bridge = cathedral ? otherTower : 2;
  room(
    cx - half,
    front,
    cx + half,
    end,
    ground ? 'Narthex' : level === 2 ? 'Organ loft' : 'Ringing chamber',
    bridge,
  );
  if (level <= 2) arch(cx, front, half);
  if (level === 2) excavate(p, point(cx, front - 1.5), half - 0.25, 1.25);
  if (!ground && level <= bridge) window(cx, end, 90);
  for (const d of sides) {
    const inner = cx + d * half,
      edge = cx + d * outside;
    const x = (inner + edge) / 2;
    const l = Math.min(inner, edge),
      right = Math.max(inner, edge);
    if (cathedral) {
      const tip = cx + d * span;
      room(Math.min(tip, inner), choir, Math.max(tip, inner), nave, 'Transept', 1);
      room(l, apse, right, choir, d === hand ? 'Vestry' : 'Chapel', 1);
      room(Math.min(tip, edge), apse + 2, Math.max(tip, edge), choir, 'Chapel', 1);
      if (ground) {
        arch(inner, (choir + nave) / 2, 6, 0);
        door(x, choir, 90);
        door((tip + edge) / 2, choir, 90);
        window(tip, (choir + nave) / 2);
        window(x, apse, 90);
        window((tip + edge) / 2, apse + 2, 90);
        if (loops) door(inner, (apse + choir) / 2);
        for (const y of [choir, nave]) pillar(inner, y);
      }
    } else if (d === hand) {
      room(l, 3.5, right, apse, 'Vestry', 1);
      if (ground) {
        door(x, apse, 90);
        if (loops) door(inner, apse - 2);
        window(edge, apse - 3);
      }
    }
    room(l, nave, right, front, ground ? 'Side aisle' : 'Upper gallery', 2);
    if (level <= 2) {
      const count = (front - nave) / 3.5;
      for (let i = 0; i < count; i++) {
        const y = nave + (i + 0.5) * 3.5;
        window(edge, y);
        if (ground) arch(inner, y, 2.5, 0);
        pillar(inner, nave + (i + 1) * 3.5);
      }
      if (ground && cathedral) arch(x, nave, 3);
    }
    const main = d === hand,
      height = main ? levels : otherTower;
    const outer = edge + d;
    const towerX = (inner + outer) / 2;
    room(
      Math.min(inner, outer),
      front,
      Math.max(inner, outer),
      end,
      !main && !cathedral
        ? 'Baptistry'
        : ground
          ? 'Bell tower'
          : level === height
            ? 'Belfry'
            : 'Ringing chamber',
      height,
    );
    if (level <= height) {
      if (main || cathedral) stair(p, towerX, front + 1.65, height);
      if (level <= bridge) door(inner, front + 3.5);
      window(outer, front + 3.5);
      window(towerX, end, 90);
      if (ground && loops) door(x, front, 90);
    }
    // The organ loft feeds both galleries even above the low baptistry.
    if (level === 2) arch(inner, front - 1.75, 1.75, 0);
  }
  return p;
}
