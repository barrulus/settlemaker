import { SeededRandom } from '../utils/random.js';
import { chamber, opening, stair } from './building-parts.js';
import { excavate, fitting, point, survey } from './construction.js';
import type { BuiltPlan, HousePreset, RoomUse } from './underground.js';
import type { IndustrialPreset } from './industrial.js';
import type { ReligiousPreset } from './religious.js';

// Build around a public room with a service wing and a quieter private wing.
// Pick the envelope and bearing walls before choosing the current floor.
export function housePreset(
  preset: Exclude<HousePreset, 'house' | ReligiousPreset | IndustrialPreset>,
  seed: number,
  size: BuiltPlan['size'],
  loops: boolean,
  level: number,
  levels: number,
) {
  const rng = new SeededRandom(seed);
  const tier = { small: 0, medium: 1, large: 2 }[size];
  const service = rng.bool() ? 1 : -1;
  const wing = 6 + tier + rng.int(0, 3);
  const span = { inn: 14, tavern: 11, guildhall: 10, manor: 11 }[preset] + tier * 2 + rng.int(0, 3);
  const depth = { inn: 15, tavern: 12, guildhall: 19, manor: 18 }[preset] + tier * 2 + rng.int(0, 3);
  const width = span + 2 * wing + 6;
  const height = depth + (preset === 'manor' ? 10 : 6);
  const p = survey('house', seed, size, width, height, level, levels);
  p.preset = preset;
  const roofs: NonNullable<BuiltPlan['roofs']> = [];
  p.roofs = roofs;
  const centre = width / 2,
    left = centre - span / 2,
    right = centre + span / 2;
  const rear = (height - depth) / 2,
    front = rear + depth;
  const ground = level === 1;
  const upper = level > 1;
  const window = (x: number, y: number, angle = 90) => fitting(p, 'window', x, y, angle);
  const across = (x: number, y: number) => opening(p, x, y, 90);
  const main = (use: RoomUse, top: number, bottom: number) => chamber(p, left, top, right, bottom, use);
  const wall = (side: number) => centre + side * (span / 2 + 0.25);
  const wingX = (side: number) => wall(side) + side * (wing / 2 + 0.25);
  function bay(
    side: number,
    use: RoomUse,
    top: number,
    bottom: number,
    doorY: number | null = (top + bottom) / 2,
  ) {
    const x = wingX(side);
    chamber(p, x - wing / 2, top, x + wing / 2, bottom, use);
    if (doorY !== null) opening(p, wall(side), doorY, 0);
    if (level !== 0) window(x + side * (wing / 2 + 0.25), (top + bottom) / 2, 0);
  }
  function roof(side: number, top = rear, bottom = front) {
    roofs.push({
      x: wingX(side),
      y: (top + bottom) / 2,
      halfWidth: wing / 2,
      halfHeight: (bottom - top) / 2,
      round: false,
    });
    window(wall(side), (top + bottom) / 2, 0);
  }
  function divide(side: number, y: number) {
    across(wingX(side), y);
  }
  if (ground) {
    p.entrance = point(centre, front + 0.5);
    across(centre, front + 0.25);
  }
  if (level !== 0) {
    for (const d of [-1, 1]) {
      window(centre + d * span * 0.31, rear - 0.25);
      if (!upper || preset !== 'inn') window(centre + d * span * 0.31, front + 0.25);
    }
  }

  if (preset === 'inn') {
    const split = rear + 6;
    const count = tier + 2;
    const pitch = (span + 0.5) / count;
    // A separate stair landing lets travellers reach their rooms without
    // passing through another bedroom. The same flight continues below.
    main(level === 0 ? 'Cellar' : ground ? 'Reception' : 'Landing', rear, split - 0.25);
    stair(p, centre, rear + 1.32, levels, levels > 1 ? 0 : 1);
    if (level === 0) {
      main('Cask store', split + 0.25, front);
      across(centre + (count % 2 ? 0 : 1.25), split);
      bay(service, 'Pantry', rear, split - 0.25);
      bay(service, 'Storeroom', split + 0.25, front);
      if (loops) divide(service, split);
    } else if (ground) {
      main('Taproom', split + 0.25, front);
      // Open bays under the guest-room doors. Timber posts stand directly
      // beneath the upstairs partitions and leave the reception accessible.
      for (let i = 0; i < count; i++) {
        const x = left - 0.25 + (i + 0.5) * pitch;
        excavate(p, point(x, split), pitch / 2 - 0.25, 0.25);
        if (i) fitting(p, 'pillar', x - pitch / 2, split);
      }
      for (const side of [-1, 1]) {
        bay(side, side === service ? 'Kitchen' : 'Study', rear, split - 0.25);
        bay(
          side,
          side === service ? 'Dining room' : 'Back room',
          split + 0.25,
          front,
          side === service || loops ? (split + 0.25 + front) / 2 : null,
        );
        divide(side, split);
      }
    } else {
      for (let i = 0; i < count; i++) {
        const x = left - 0.25 + (i + 0.5) * pitch;
        chamber(p, x - pitch / 2 + 0.25, split + 0.25, x + pitch / 2 - 0.25, front, 'Guest room');
        across(x, split);
        window(x, front + 0.25);
      }
      for (const side of [-1, 1]) {
        if (level > (side === service ? 1 : 2 + tier)) roof(side);
        else {
          bay(side, 'Parlour', rear, split - 0.25);
          bay(side, 'Guest room', split + 0.25, front, null);
          divide(side, split);
        }
      }
    }
  } else if (preset === 'tavern') {
    // The public space runs the full depth. Only the proprietor's wing
    // contains a stair. A low lean-to shelters the kitchen and ale stores.
    const split = rear + Math.floor(depth / 2);
    const home = -service;
    stair(p, wingX(home), rear + 1.35);
    if (ground) {
      main('Drinking hall', rear, front);
      bay(service, 'Kitchen', rear, split - 0.25);
      bay(service, 'Cask store', split + 0.25, front);
      if (loops) divide(service, split);
    } else {
      main(level % 2 === 0 ? 'Parlour' : 'Study', rear, split - 0.25);
      main('Bedroom', split + 0.25, front);
      across(centre, split);
      roof(service);
    }
    bay(home, ground ? 'Entrance hall' : 'Landing', rear, split - 0.25);
    bay(
      home,
      ground ? 'Back room' : 'Study',
      split + 0.25,
      front,
      ground || loops ? (split + 0.25 + front) / 2 : null,
    );
    divide(home, split);
  } else if (preset === 'guildhall') {
    const lobby = front - 6,
      offices = rear + Math.floor((lobby - rear) * 0.46);
    main(ground ? 'Assembly hall' : 'Council room', rear, lobby - 0.25);
    main(ground ? 'Entrance hall' : 'Landing', lobby + 0.25, front);
    stair(p, centre - service * (span / 2 - 2.25), front - 1.5);
    across(centre, lobby);
    for (const side of [-1, 1]) {
      const records = side === service;
      if (level > (records ? 2 : 3)) {
        roof(side);
        continue;
      }
      // The treasury can only be entered from the counting office.
      bay(
        side,
        records ? (ground ? 'Treasury' : 'Archives') : 'Study',
        rear,
        offices - 0.25,
        records ? null : (rear + offices) / 2,
      );
      bay(side, records ? 'Counting office' : ground ? 'Archives' : 'Library', offices + 0.25, lobby - 0.25);
      if (records || loops) divide(side, offices);
      bay(side, ground ? (records ? 'Counting office' : 'Parlour') : 'Study', lobby + 0.25, front);
      if (loops) divide(side, lobby);
    }
  } else {
    // The paired projecting wings frame the entrance. The servants' range
    // has a continuous passage through pantry, kitchen and servants' hall.
    const split = rear + Math.floor(depth * 0.53);
    const top = rear - 2,
      bottom = front + 2;
    main(ground ? 'Banquet hall' : 'Private suite', rear, split - 0.25);
    main(ground ? 'Reception hall' : 'Landing', split + 0.25, front);
    stair(p, centre + service * (span / 2 - 2.3), split + 1.75);
    across(centre, split);
    for (const side of [-1, 1]) {
      const staff = side === service;
      if (level > (staff ? (size === 'large' ? 2 : 1) : 2 + tier)) {
        roof(side, top, bottom);
        continue;
      }
      const a = top + Math.floor((bottom - top) / 3);
      const b = bottom - Math.floor((bottom - top) / 3);
      const uses: RoomUse[] = ground
        ? staff
          ? ['Kitchen', 'Pantry', 'Servants’ hall']
          : ['Library', 'Study', 'Parlour']
        : staff
          ? ['Storeroom', 'Bedroom', 'Bedroom']
          : ['Study', 'Nursery', 'Bedroom'];
      bay(side, uses[0], top, a - 0.25, (rear + a) / 2);
      bay(side, uses[1], a + 0.25, b - 0.25, staff ? null : split + 1.5);
      bay(side, uses[2], b + 0.25, bottom, (b + front) / 2);
      if (loops || staff) {
        divide(side, a);
        divide(side, b);
      }
      window(wingX(side), top - 0.25);
      window(wingX(side), bottom + 0.25);
    }
  }
  return p;
}
