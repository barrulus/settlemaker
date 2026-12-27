import type { Plan } from './types.js';
import type { Position } from '../plan.js';
import type { Materials } from './materials.js';
import { box, dark, group, ink, light, line, pair, path, place, random, stroke, times } from './svg.js';

export const westEntry = (p: Plan) =>
  p.kind === 'cave' || (p.level === 1 && ['mine', 'crypt', 'dungeon'].includes(p.kind));

// The survey includes an unwalkable margin. Find the cap immediately west of
// the entrance, which need not be the westernmost feature of the entire plan.
export function openEntry(p: Plan, rings: Position[][]) {
  if (!westEntry(p)) return rings;
  const { x, y } = p.entrance;
  const rim = rings[0];
  let cap = -1,
    nearest = -Infinity;
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length];
    if (a.y <= y || b.y > y) return;
    const at = a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y);
    if (at < x && at > nearest) {
      cap = i;
      nearest = at;
    }
  });
  if (cap < 0) throw new Error('No west entrance on ' + p.kind);
  const points = rim.slice();
  if (p.kind === 'cave' || p.kind === 'mine') {
    // Flare both banks past the edge of the plate. Keep the point count
    // stable so the seeded rocks and rubble elsewhere stay in register.
    for (const sign of [-1, 1]) {
      const index = (k: number) => (cap + (sign === 1 ? 0 : 1) - sign * k + rim.length) % rim.length;
      let count = 0;
      while (count < rim.length && rim[index(count)].x < x + 0.45) count++;
      const bank = rim[index(count)];
      for (let i = 0; i < count; i++) {
        const t = i / count;
        const offset =
          (1 - t) * (p.kind === 'mine' ? 3.8 : 3.3) +
          t * Math.abs(bank.y - y) +
          0.14 * Math.sin(i * 2.1 + sign);
        points[index(i)] = { x: -4 + (bank.x + 4) * t, y: y + sign * offset };
      }
    }
  } else {
    // Straight stairwell cheeks continue off the plate.
    for (const i of [cap, (cap + 1) % rim.length]) points[i] = { ...rim[i], x: -2 };
  }
  return [points, ...rings.slice(1)];
}

function descent(m: Materials, ruined: boolean) {
  const rng = random(53);
  const c = m.stone;
  const steps = times(9, (i) => {
    const wear = ruined ? 0.08 + rng() * 0.26 : 0.04 + rng() * 0.06;
    const tread = dark(c, 0.07 + i * 0.042);
    return place(
      -4.6 + i * 0.58,
      0,
      path('M0-1.92H.57V1.92H0L' + pair(wear, 1.58) + 'V-1.45Z', tread, stroke(dark(c, 0.66), 0.048)) +
        line('M.48-1.86V1.86', light(tread, 0.48), 0.074) +
        line('M.21-1.55v.38m.06 2.1v.5', dark(c), 0.05, 0.55) +
        (ruined && i % 3 !== 1 ? line('M.55 1.1l-.29-.25 .13-.34-.3-.18', dark(c, 0.68), 0.054) : ''),
    );
  });
  const jambs = times(2, (i) =>
    place(
      0.9,
      i ? 2 : -2,
      box(-0.74, -0.64, 1.48, 1.28, dark(c, 0.58), 0.09) +
        box(-0.71, -0.72, 1.35, 1.25, c, 0.072, stroke(ink, 0.07)) +
        box(-0.51, -0.52, 0.96, 0.86, light(c, 0.24), 0.052, stroke(dark(c), 0.08)) +
        (ruined
          ? line('M-.56-.53l.55.3-.19.23.58.4', dark(c, 0.57), 0.09)
          : line('M-.31-.31h.57v.46h-.57Z', dark(c), 0.073)),
    ),
  );
  return group(steps + jambs, 'data-feature="stone-descent"');
}

export function entryArt(p: Plan, m: Materials) {
  if (!westEntry(p)) return '';
  const crypt = p.kind === 'crypt';
  // A two-tone cartographic arrow is legible over pale ice and dark stone.
  const arrow = path(
    'M-3.46-.16H-1.13L-1.55-.64 .2 0-1.55.64-1.13.16H-3.46L-3.11 0Z',
    ink,
    stroke('#f6ecd4', 0.116),
  );
  return group(
    place(p.entrance.x, p.entrance.y, (crypt ? descent(m, p.ruined) : '') + arrow),
    'data-feature="entrance" aria-label="Entrance from the west"',
  );
}
