import type { resolveFieldBorders } from '../appearance/field-borders.js';
import { landscapeHash } from '../assets/flora-stands.js';
import { blend, cssHex } from './render-theme.js';

type Point = { x: number; y: number };
type Sample = Point & { owner: number; dx: number; dy: number };
type Plant = Point & { r: number; tree: boolean; variant: number };
type Pattern = ReturnType<typeof resolveFieldBorders>;

// Two adjacent street plots are each inset 2.5 m. A pair of close,
// parallel margins should read as a single planted boundary.
const separation = 6.6;
export const fieldBorderPadding = separation + 3;

/** Walk the actual bent parcel edges in metres. The phase follows the
 * whole ring rather than restarting at every short survey segment. */
export function fieldBorderPlants(
  rings: readonly (readonly Point[])[],
  seed: number,
  pattern: Pattern,
  blocked?: (x: number, y: number, r: number) => boolean,
): Plant[] {
  if (pattern === 'open') return [];
  const plants: Plant[] = [];
  const cells = new Map<string, Sample[]>();
  const rows = pattern === 'trees';
  const step = rows ? 5.8 : 1.48;
  // Stable priority is independent of the viewport, parcel order and the
  // fields dropped by climate filtering. Never advance the planner RNG.
  const plots = rings
    .flatMap((ring) => {
      if (ring.length < 3) return [];
      const owner = landscapeHash(Math.round(ring[0].x * 100), Math.round(ring[0].y * 100), seed ^ 0x26b3);
      if (pattern === 'mixed' && owner < 0.16) return [];
      return [{ ring, owner }];
    })
    .sort((a, b) => a.owner - b.owner);
  for (const { ring, owner } of plots) {
    const lengths = ring.map((p, i) => {
      const q = ring[(i + 1) % ring.length];
      return Math.hypot(q.x - p.x, q.y - p.y);
    });
    const perimeter = lengths.reduce((a, b) => a + b, 0);
    if (perimeter < 32) continue;
    const count = Math.round(perimeter / step);
    const pitch = perimeter / count;
    const key = Math.floor(owner * 0x7fffffff);
    const roll = (i: number, j: number) => landscapeHash(i, j, key);
    // Leave a cart entrance, plus some longer open runs in mixed country.
    const entrance = roll(0, 1) * perimeter;
    const opening = pattern === 'mixed' && roll(0, 2) < 0.5 ? perimeter * 0.19 : 4;
    let edge = 0,
      start = 0;
    for (let i = 0; i < count; i++) {
      const s = (i + 0.32 + 0.36 * roll(i, 3)) * pitch;
      const gap = Math.abs(s - entrance);
      if (Math.min(gap, perimeter - gap) < opening / 2 + 1.2) continue;
      while (edge < ring.length - 1 && start + lengths[edge] <= s) start += lengths[edge++];
      const a = ring[edge],
        b = ring[(edge + 1) % ring.length];
      const dx = (b.x - a.x) / lengths[edge],
        dy = (b.y - a.y) / lengths[edge];
      const jitter = (roll(i, 4) - 0.5) * (rows ? 0.85 : 0.52);
      const x = a.x + dx * (s - start) - dy * jitter,
        y = a.y + dy * (s - start) + dx * jitter;
      const cx = Math.floor(x / separation),
        cy = Math.floor(y / separation);
      let shared = false;
      for (let u = cx - 1; u <= cx + 1 && !shared; u++) {
        for (let v = cy - 1; v <= cy + 1 && !shared; v++) {
          shared =
            cells
              .get(u + ',' + v)
              ?.some(
                (p) =>
                  p.owner !== owner &&
                  Math.abs(dx * p.dx + dy * p.dy) > 0.9 &&
                  (x - p.x) ** 2 + (y - p.y) ** 2 < separation ** 2,
              ) ?? false;
        }
      }
      const cell = cx + ',' + cy;
      if (!cells.has(cell)) cells.set(cell, []);
      cells.get(cell)!.push({ owner, x, y, dx, dy });
      if (shared) continue;
      const tree = rows || (pattern === 'mixed' && i % 4 === 0 && roll(i, 5) < 0.31);
      const r = tree ? 1.85 + roll(i, 6) * 0.55 : 1.04 + roll(i, 6) * 0.43;
      if (blocked?.(x, y, r)) continue;
      plants.push({ x, y, r, tree, variant: Math.floor(roll(i, 7) * 8) });
    }
  }
  return plants.sort((a, b) => Number(a.tree) - Number(b.tree) || a.y - b.y);
}

/** Low scalloped shrubs. Each stamp has its own sunlit shoots and shadow. */
export function hedgeStamp(variant: number, leaf: string) {
  const base = /^#[\da-f]{6}/i.test(leaf) ? parseInt(leaf.slice(1, 7), 16) : 0x788647;
  const tone = (to: number, t: number) => cssHex(blend(base, to, t));
  const round = (v: number) => Math.round(v * 100) / 100;
  function tuft(x: number, y: number, size: number) {
    const at = (i: number, r: number) => {
      const a = (i * Math.PI) / 4 + variant;
      return round(x + Math.cos(a) * r * size) + ',' + round(y + Math.sin(a) * r * size);
    };
    let d = 'M' + at(0, 0.8);
    for (let i = 0; i < 8; i++)
      d += 'Q' + at(i + 0.5, 1.05 + landscapeHash(i, 1, variant) * 0.35) + ' ' + at(i + 1, 0.8);
    return d + 'Z';
  }
  return [
    { d: tuft(0.1, 0.17, 0.96), fill: tone(0x262111, 0.72), width: 0 },
    { d: tuft(0, 0, 1), fill: tone(0x253212, 0.35 + variant * 0.032), width: 0.084 },
    { d: tuft(-0.12 + Math.sin(variant) * 0.1, -0.18, 0.69), fill: tone(0xc4b35f, variant * 0.039), width: 0.041 },
    { d: tuft(-0.33 + Math.sin(variant) * 0.14, -0.39, 0.27), fill: tone(0xf0d987, 0.45), width: 0 },
  ];
}
