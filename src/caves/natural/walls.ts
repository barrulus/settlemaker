import { oakDoor } from './fieldstone-building.js';
import type { Fitting } from '../underground.js';
import type { Plan, Building } from './types.js';
import type { Position } from '../plan.js';
import type { Materials } from './materials.js';
import {
  box,
  dark,
  dot,
  group,
  light,
  line,
  mix,
  n,
  pair,
  path,
  place,
  random,
  stroke,
  times,
  cream,
  ink,
  fade,
} from './svg.js';

// Survey rings run with walkable ground to the right. Collapse the quarter-metre
// raster steps on tower arcs and diagonal walls, retaining corners and door reveals.
function straighten(points: Position[]): Position[] {
  const a = points[0],
    b = points.at(-1)!,
    dx = b.x - a.x,
    dy = b.y - a.y;
  let error = 0.245 * Math.hypot(dx, dy),
    pivot = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = Math.abs((points[i].x - a.x) * dy - (points[i].y - a.y) * dx);
    if (d > error) {
      error = d;
      pivot = i;
    }
  }
  return pivot ? [...straighten(points.slice(0, pivot + 1)), ...straighten(points.slice(pivot))] : [a];
}
export function wallRings(p: Building) {
  if (p.preset === 'windmill') {
    const { x, y, halfWidth: r } = p.chambers[0];
    return [
      Array.from({ length: 64 }, (_, i) => ({
        x: x + r * Math.cos((i * Math.PI) / 32),
        y: y + r * Math.sin((i * Math.PI) / 32),
      })),
    ];
  }
  return p.rings.map((row) => {
    if (row.length < 10) return row;
    const k = Math.floor(row.length / 2);
    return [...straighten(row.slice(0, k + 1)), ...straighten([...row.slice(k), row[0]])];
  });
}

function courses(
  length: number,
  depth: number,
  size: number,
  rng: () => number,
  paint: (w: number, h: number, rng: () => number) => string,
) {
  const count = Math.max(1, Math.round(length / size));
  let x = 0;
  return times(count, (i) => {
    const end = i === count - 1 ? length : ((i + 1 + rng() * 0.38 - 0.19) * length) / count;
    const body = place(x, 0, paint(end - x, depth, rng));
    x = end;
    return body;
  });
}

// Each stone has a chipped arris, recessed mortar and one weathered face.
function block(base: string, w: number, h: number, rng: () => number) {
  const c = mix(dark(base, 0.31), light(base, 0.28), rng());
  const q = Math.min(w, h),
    a = 0.019,
    b = w - a,
    d = h - a;
  const bevel = q * (0.06 + rng() * 0.13),
    chip = q * rng() * 0.19;
  const points: [number, number][] = [
    [a, bevel],
    [bevel, a],
    [b - chip, a],
    [b, a + chip],
    [b, d - bevel],
    [b - bevel, d],
    [a + chip, d],
    [a, d - chip],
  ];
  const outline = 'M' + points.map((v) => pair(...v)).join(' ');
  return (
    path(outline + 'Z', c, stroke(dark(base, 0.6), 0.023)) +
    line(
      'M' + pair(a, d - chip) + 'V' + n(bevel) + 'L' + pair(bevel, a) + 'H' + n(b - chip),
      light(c, 0.66),
      q * 0.065,
      0.84,
    ) +
    path(
      'M' +
        pair(b, chip) +
        'V' +
        n(d - bevel) +
        'L' +
        pair(b - bevel, d) +
        'H' +
        n(a + chip) +
        'L' +
        pair(b - bevel * 1.45, d - q * 0.115) +
        'Z',
      dark(c, 0.33),
    ) +
    (rng() < 0.26
      ? line(
          'M' +
            pair(w * 0.38, a) +
            'l' +
            pair(q * 0.11, q * 0.16) +
            ' ' +
            pair(-q * 0.075, q * 0.07) +
            ' ' +
            pair(q * 0.15, q * 0.09),
          dark(c, 0.52),
          0.027,
          0.78,
        )
      : '') +
    line('M' + pair(w * 0.19, h * 0.32) + 'l' + pair(w * 0.28, -0.013), cream, 0.025, 0.26)
  );
}

function beam(base: string, w: number, h: number, rng: () => number) {
  const c = mix(dark(base, 0.46), base, rng() * 0.84);
  const strap = Math.min(0.125, w * 0.13);
  return (
    box(0, 0, w, h, c, 0, stroke(dark(c, 0.55), 0.032)) +
    line('M.01 .046H' + n(w), light(c, 0.55), 0.046, 0.74) +
    line('M0 ' + n(h - 0.06) + 'H' + n(w), dark(c, 0.53), 0.09) +
    times(6, (i) =>
      line(
        'M' +
          pair(rng() * w * 0.3, (h * (i + 1)) / 7) +
          'q' +
          pair(w * 0.26, rng() * 0.12 - 0.06) +
          ' ' +
          pair((0.2 + rng() * 0.49) * w, 0),
        i % 2 ? cream : ink,
        0.017,
        0.33,
      ),
    ) +
    box(0.018, 0, strap, h, '#49423a') +
    dot(strap * 0.62, h * 0.5, 0.035, '#cbab77')
  );
}
function run(m: Materials, timber: boolean, w: number, length: number, rng: () => number) {
  if (timber) return courses(length, w, 3.5, rng, (a, b, r) => beam(m.wood, a, b, r));
  const count = w > 1.25 ? 2 : 1;
  return times(count, (i) =>
    place(
      0,
      (i * w) / count,
      courses(length, w / count, i === 0 ? 1.07 : 0.89, rng, (a, b, r) => block(m.stone, a, b, r)),
    ),
  );
}
export function walls(
  p: Building,
  m: Materials,
  rings: Position[][],
  d: string,
  width: number,
  timber: boolean,
) {
  const rng = random(p.seed + 923);
  const mortar = dark(timber ? m.wood : m.stone, 0.61);
  const surface = rings
    .map((row) =>
      row
        .map((a, i) => {
          const b = row[(i + 1) % row.length];
          const dx = b.x - a.x,
            dy = b.y - a.y,
            len = Math.hypot(dx, dy);
          if (len < 0.22) return '';
          const heading = Math.atan2(dy, dx);
          // Extend along the outer bisector to close corners between courses.
          const prev = row.at(i - 1)!,
            next = row[(i + 2) % row.length];
          const extra = (angle: number) => Math.min(width, Math.max(0, width * Math.tan(angle / 2)));
          const left = extra(heading - Math.atan2(a.y - prev.y, a.x - prev.x));
          const right = extra(Math.atan2(next.y - b.y, next.x - b.x) - heading);
          return place(
            a.x,
            a.y,
            place(-left, -width, run(m, timber, width, len + left + right, rng)),
            1,
            (heading * 180) / Math.PI,
          );
        })
        .join(''),
    )
    .join('');
  return group(
    line(d, dark(mortar), width * 2 + 0.08) + line(d, mortar, width * 2) + surface,
    'stroke-linejoin="miter" stroke-miterlimit="1.55"',
  );
}

export function curtain(m: Materials, length: number, seed = 41) {
  const rng = random(seed);
  const count = Math.max(1, Math.round(length / 1.82));
  const coping = times(count, (i) =>
    place(
      ((i + 0.1) * length) / count,
      -1.14,
      box(0.12, 0.26, 1.04, 0.84, dark(m.stone, 0.46)) + block(light(m.stone, 0.21), 1.03, 0.79, rng),
    ),
  );
  return (
    box(0, -0.9, length, 2.48, dark(m.stone, 0.59)) +
    place(0, -1, run(m, false, 2.18, length, rng)) +
    line('M0 1.16H' + n(length), dark(m.stone, 0.69), 0.13) +
    coping
  );
}

// Measure across the gap at the wall face. Crypt portals in particular vary
// independently of the type of door, including within the same survey.
export function openingWidth(p: Building, f: Fitting) {
  const [normal, along]: [keyof Position, keyof Position] = f.angle ? ['y', 'x'] : ['x', 'y'];
  let lo = Infinity,
    hi = Infinity;
  for (const row of p.rings)
    for (const v of row) {
      if (Math.abs(v[normal] - f[normal]) > 0.51) continue;
      const offset = v[along] - f[along];
      if (offset < 0) lo = Math.min(lo, -offset);
      if (offset > 0) hi = Math.min(hi, offset);
    }
  const width = lo + hi;
  // An open arch or a curved wall may lack a second jamb in the raster.
  if (!Number.isFinite(width) || width > 6) return f.kind === 'gate' ? 3 : p.kind === 'house' ? 1 : 2.5;
  return width;
}

// Local x follows the threshold. Timber leaves are viewed edge-on, pivoting
// at iron pintles. Draw them ajar to preserve the view through the passage.
export function portal(m: Materials, width: number, gate: boolean, timber = false, ruined = false) {
  if (m.fieldstone && !ruined) return oakDoor(m, width, gate);
  const half = width / 2;
  const depth = Math.min(0.94, width * 0.43);
  const jamb = depth * 0.37;
  const c = timber ? m.wood : m.stone;
  const iron = '#3c3730';
  const base = timber ? dark(m.floor, 0.12) : light(m.stone, 0.06);
  const sill =
    box(-half, -depth / 2, width, depth, base, 0.02, stroke(dark(c, 0.5), 0.034)) +
    line('M' + pair(-half, -depth * 0.41) + 'h' + n(width), light(base, 0.57), 0.042) +
    line('M' + pair(-half, depth * 0.42) + 'h' + n(width), dark(base), 0.05) +
    times(gate ? 3 : 1, (i) =>
      line(
        'M' + pair(-half + (width * (i + 1)) / (gate ? 4 : 2), -depth * 0.36) + 'v' + n(depth * 0.72),
        dark(base),
        0.028,
      ),
    );
  const rng = random(width * 250);
  const pillars = times(2, (i) =>
    place(
      (i ? half : -half) - jamb / 2,
      -depth * 0.57,
      box(0, 0, jamb, depth * 1.14, dark(c, 0.49), 0.016, stroke(dark(c, 0.6), 0.027)) +
        (timber
          ? place(jamb, 0, beam(c, depth * 1.14, jamb, rng), 1, 90)
          : times(2, (j) => place(0, j * depth * 0.57, block(c, jamb, depth * 0.57, rng)))) +
        box(jamb * 0.1, depth * 0.49, jamb * 0.8, depth * 0.16, iron, 0.015),
    ),
  );
  const len = (width - jamb) / (gate ? 2 : 1);
  const thick = Math.min(0.285, depth * 0.38);
  const leaf =
    box(0, -thick * 0.5, len, thick, dark(m.wood, 0.23), 0.014, stroke(ink, 0.033)) +
    line('M0 ' + n(-thick * 0.24) + 'H' + n(len - 0.025), light(m.wood, 0.46), 0.034) +
    line('M0 ' + n(thick * 0.18) + 'H' + n(len - 0.025), dark(m.wood, 0.63), 0.029) +
    times(5, (i) =>
      line('M' + pair((len * (i + 1)) / 6, -thick * 0.46) + 'v' + n(thick * 0.96), ink, 0.018, 0.57),
    ) +
    times(2, (i) =>
      place(
        i ? len * 0.84 : len * 0.08,
        0,
        box(0, -thick * 0.6, thick * 0.52, thick * 1.2, iron) + dot(thick * 0.26, 0, thick * 0.12, cream),
      ),
    ) +
    dot(0, 0, thick * 0.54, iron) +
    dot(0, 0, thick * 0.21, '#c8af88');
  return (
    sill +
    pillars +
    (ruined
      ? place(0, depth * 0.12, '<use xlink:href="#fallen-door"/>', width / 100, -11)
      : times(gate ? 2 : 1, (i) => {
          const x = (i ? 1 : -1) * (half - jamb / 2),
            angle = i ? 125 : gate ? 55 : 39;
          return (
            fade(place(x + 0.08, 0.09, box(0, -thick * 0.54, len, thick * 1.44, ink), 1, angle), 0.31) +
            place(x, 0, leaf, 1, angle)
          );
        }))
  );
}
export function doorway(p: Building, f: Fitting, m: Materials) {
  const width = openingWidth(p, f);
  const house = p.kind === 'house';
  // Keep the swing away from the altar, throne and kitchen furniture.
  const side = f.angle ? 'y' : 'x';
  const room = p.chambers.find(
    (c) => Math.abs(c.x - f.x) <= c.halfWidth + 0.55 && Math.abs(c.y - f.y) <= c.halfHeight + 0.55,
  );
  const entry = p.level === 1 && Math.hypot(p.entrance.x - f.x, p.entrance.y - f.y) < 0.6;
  const clearRoom =
    !entry &&
    (p.kind === 'dungeon' ||
      (p.kind === 'crypt' && f.kind === 'door') ||
      room?.use === 'Kitchen' ||
      room?.use === 'Parlour');
  const flip = (room && room[side] < f[side] ? -1 : 1) * (clearRoom ? -1 : 1);
  const angle = (f.angle ? 0 : -90) + (flip < 0 ? 180 : 0);
  const step = house ? 0.38 : 0.66;
  const landing = entry
    ? place(
        f.x,
        f.y + 0.18,
        times(
          3,
          (i) =>
            box(
              -width / 2 - 0.09 - i * 0.07,
              i * step,
              width + 0.18 + i * 0.14,
              step,
              light(m.stone, 0.18 + i * 0.07),
              0.02,
              stroke(dark(m.stone), 0.039),
            ) +
            line(
              'M' + pair(-width / 2 - 0.06 - i * 0.07, i * step + 0.048) + 'h' + n(width + 0.12 + i * 0.14),
              cream,
              0.048,
              0.76,
            ),
        ),
      )
    : '';
  return (
    landing +
    place(f.x, f.y, portal(m, width, f.kind === 'gate', house && m.biome !== 'desert', p.ruined), 1, angle)
  );
}
