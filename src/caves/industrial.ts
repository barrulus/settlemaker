import { SeededRandom } from '../utils/random.js';
import { chamber, opening, stair, verticalLinks } from './building-parts.js';
import { fitting, point, room, survey } from './construction.js';
import type { BuiltPlan, BuiltRoom, RoomUse } from './underground.js';

export const INDUSTRIAL_PRESETS = [
  'windmill',
  'watermill',
  'smithy',
  'workshop',
  'warehouse',
  'granary',
  'shop',
] as const;
export type IndustrialPreset = (typeof INDUSTRIAL_PRESETS)[number];
export function isIndustrialPreset(value?: string): value is IndustrialPreset {
  return INDUSTRIAL_PRESETS.some((preset) => preset === value);
}

function millFloor(level: number, levels: number, wind: boolean): RoomUse {
  if (levels === 1 || level === 2) return 'Stone floor';
  if (level === 1) return 'Meal floor';
  if (wind && level === levels) return 'Cap floor';
  return 'Hopper floor';
}

function drive(p: BuiltPlan, c: BuiltRoom) {
  p.mill = { shaft: point(c.x, c.y) };
  // Reserve the centreline for the gears and two stone spindles.
  c.itemSite = point(c.x - 2.7, c.y - 2.6);
  c.creatureSite = point(c.x + 2.7, c.y - 2.6);
  return p.mill;
}

export function industrialHouse(
  preset: IndustrialPreset,
  seed: number,
  size: BuiltPlan['size'],
  loops: boolean,
  level: number,
  levels: number,
) {
  const rng = new SeededRandom(seed);
  const tier = { small: 0, medium: 1, large: 2 }[size];
  const side = rng.bool() ? 1 : -1;
  const ground = level === 1;
  const make = (width: number, height: number) => {
    const p = survey('house', seed, size, width, height, level, levels);
    p.preset = preset;
    p.roofs = [];
    return p;
  };
  if (preset === 'windmill') {
    const foot = 8.5 + tier + rng.int(0, 4) * 0.5;
    const radius = foot - (level - 1) * 0.5;
    const x = foot + 3,
      y = foot + 6;
    const p = make(2 * x, y + foot + 3);
    const round = room(p, x, y, radius, radius, millFloor(level, levels, true), 'round');
    drive(p, round);
    stair(p, x + side * 2.25, y + 3.95);
    if (ground) {
      p.entrance = point(x, y + radius + 0.25);
      opening(p, x, y + radius + 0.25, 90);
    } else fitting(p, 'window', x, y + radius + 0.25, 90);
    for (const d of [-1, 1]) fitting(p, 'window', x + d * (radius + 0.25), y);
    if (level < levels) fitting(p, 'window', x, y - radius - 0.25, 90);
    return p;
  }

  // Room boundaries are measured to the middle of each half-metre wall.
  // Every upper doorway has support at the same position below it.
  const jitter = () => rng.int(0, 3);
  const wing = 6 + tier + jitter();
  const [span, depth] = {
    watermill: [15 + 2 * tier + wing + 5, 15 + 2 * tier],
    smithy: [13 + wing + tier, 13 + 2 * tier],
    workshop: [12 + 2 * tier, 12 + tier + wing],
    warehouse: [22 + 4 * tier, 23 + 3 * tier],
    granary: [17 + 2 * tier, 22 + 5 * tier],
    shop: [12 + 2 * tier, 15 + 2 * tier],
  }[preset];
  const width = span + 6 + jitter(),
    height = depth + 6 + jitter();
  const p = make(width, height);
  const left = 3,
    right = width - 3,
    back = 3,
    front = height - 3,
    cx = width / 2,
    cy = height / 2;
  const door = (x: number, y: number, angle = 0) => opening(p, x, y, angle);
  const window = (x: number, y: number, angle = 0) => fitting(p, 'window', x, y, angle);
  const entry = (x: number, wide = false) => {
    if (ground) {
      p.entrance = point(x, front + 0.25);
      opening(p, x, front, 90, wide);
    } else window(x, front, 90);
  };
  const bay = (l: number, t: number, r: number, b: number, use: RoomUse) =>
    chamber(p, l + 0.25, t + 0.25, r - 0.25, b - 0.25, use);
  const roof = (l: number, t: number, r: number, b: number) =>
    p.roofs!.push({
      x: (l + r) / 2,
      y: (t + b) / 2,
      halfWidth: (r - l) / 2 - 0.25,
      halfHeight: (b - t) / 2 - 0.25,
      round: false,
    });

  if (preset === 'watermill') {
    // A narrow strip is reserved on the wheel side, outside the survey.
    const l = left + (side > 0 ? wing : 5),
      r = right - (side > 0 ? 5 : wing);
    const hall = bay(l, back, r, front, millFloor(level, levels, false));
    const end = side > 0 ? r : l,
      wall = side > 0 ? l : r;
    const mill = drive(p, hall);
    mill.wheel = point(end + side * 2, cy);
    entry(hall.x, true);
    stair(p, hall.x - side * 3, front - 2);
    for (const d of [-1, 1]) {
      window(end, cy + d * 5);
      window(hall.x + d * 4, back, 90);
    }
    const annex = wall - side * wing;
    if (level <= 1 + tier) {
      const a = Math.min(wall, annex),
        b = Math.max(wall, annex);
      bay(a, back, b, cy, ground ? 'Flour store' : 'Storeroom');
      bay(a, cy, b, front, ground ? 'Counting office' : 'Bedroom');
      for (const y of [(back + cy) / 2, (front + cy) / 2]) {
        door(wall, y);
        window(annex, y);
      }
      if (loops) door((wall + annex) / 2, cy, 90);
    } else roof(Math.min(annex, wall), back, Math.max(annex, wall), front);
  } else if (preset === 'smithy') {
    const wall = side > 0 ? right - wing : left + wing;
    const outer = side > 0 ? right : left;
    const l = side > 0 ? left : wall,
      r = side > 0 ? wall : right;
    const x = (l + r) / 2;
    entry(x, true);
    stair(p, x - side * 4, front - 2);
    if (ground) bay(l, back, r, front, 'Forge');
    else {
      bay(l, back, r, cy, level === 2 ? 'Workshop' : 'Bedroom');
      bay(l, cy, r, front, 'Landing');
      door(x, cy, 90);
    }
    window(side > 0 ? left : right, ground ? cy : (back + cy) / 2);
    if (ground) {
      const a = Math.min(wall, outer),
        b = Math.max(wall, outer);
      bay(a, back, b, cy, 'Fuel store');
      bay(a, cy, b, front, 'Tool room');
      door(wall, back + 3);
      door(wall, front - 3);
      if (loops) door((wall + outer) / 2, cy, 90);
      window(outer, front - 3);
    } else roof(Math.min(wall, outer), back, Math.max(wall, outer), front);
  } else if (preset === 'shop' || preset === 'workshop') {
    const shop = preset === 'shop';
    const split = shop ? back + 7 + tier : front - wing;
    const wall = cx + side * (shop ? 1.5 : 1);
    const a = side > 0 ? left : wall,
      b = side > 0 ? wall : right;
    const inner = side > 0 ? right : left;
    const mainX = (a + b) / 2,
      sideX = (wall + inner) / 2;
    const top = shop ? back : split,
      bottom = shop ? split : front;
    entry(shop ? cx : mainX, !shop);
    stair(
      p,
      shop ? mainX : mainX - side * Math.min(1.94, (b - a) / 2 - 2),
      shop ? back + 1.65 : front - 1.65,
    );
    bay(a, top, b, bottom, ground ? (shop ? 'Stockroom' : 'Finishing room') : 'Landing');
    bay(
      Math.min(inner, wall),
      top,
      Math.max(inner, wall),
      bottom,
      ground ? (shop ? 'Counting office' : 'Tool room') : 'Bedroom',
    );
    door(wall, (top + bottom) / 2);
    door(mainX, split, 90);
    if (loops) door(sideX, split, 90);
    window(inner, (top + bottom) / 2);
    if (shop) {
      bay(left, split, right, front, ground ? 'Sales floor' : level % 2 === 0 ? 'Parlour' : 'Study');
      for (const d of [-1, 1]) window(cx + d * (width / 2 - 5.5), front, 90);
      window(sideX, back, 90);
    } else {
      bay(left, back, right, split, ground ? 'Workshop' : level === 2 ? 'Finishing room' : 'Storeroom');
      for (const d of [-1, 1]) window(cx + d * 3.5, back, 90);
      window(sideX, front, 90);
    }
    window(left, (shop ? split + front : back + split) / 2);
    window(right, (shop ? split + front : back + split) / 2);
  } else {
    const grain = preset === 'granary';
    const half = grain ? 3.5 : 4.5,
      split = front - 7;
    const a = cx - half,
      b = cx + half;
    entry(cx, true);
    stair(p, cx, back + 1.75);
    verticalLinks(p, cx + side * 1.46, split + 1.58, 'hoist');
    bay(a, split, b, front, ground ? 'Loading bay' : 'Hoist');
    door(cx, split, 90);
    window(cx, back, 90);
    if (grain) bay(a, back, b, split, 'Grain store');
    else bay(left, back, right, split, 'Warehouse');
    for (const d of [-1, 1]) {
      const outer = d === 1 ? right : left,
        inside = cx + d * half;
      const l = Math.min(outer, inside),
        r = Math.max(outer, inside);
      const count = grain ? 3 + tier : 3;
      for (let i = 0; i < count; i++) {
        const top = back + Math.round(((split - back) * i) / count);
        const bottom = back + Math.round(((split - back) * (i + 1)) / count);
        if (grain) {
          bay(l, top, r, bottom, 'Grain bin');
          door(inside, (top + bottom) / 2);
          if (i && loops) door((l + r) / 2, top, 90);
        }
        window(outer, (top + bottom) / 2);
      }
      const admin = d === side;
      if (level <= (admin ? 2 : 1)) {
        bay(
          l,
          split,
          r,
          front,
          ground ? (admin ? 'Counting office' : grain ? 'Weighing room' : 'Packing room') : 'Storeroom',
        );
        door(inside, split + 3.5);
        if (loops) door((l + r) / 2, split, 90);
        window((l + r) / 2, front, 90);
      } else roof(l, split, r, front);
    }
  }
  return p;
}
