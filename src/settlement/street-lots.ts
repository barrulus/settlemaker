import type { Point } from '../types/point.js';
import { SeededRandom } from '../utils/random.js';

const MIN_WIDTH = 4.8;
const MIN_DEPTH = 6.7;

interface Street {
  start: Point;
  ux: number;
  uy: number;
  length: number;
  priority: number;
}

/** Pack street-facing rectangles into a convex, positive-area block already
 * inset from its roads. Each group of eight numbers starts with the frontage,
 * then returns along the back wall, in the same winding as the block. */
export function streetLots(
  polygon: Point[],
  seed: number,
  openness: number,
  limit: number,
  fortified = false,
  fronts?: number[],
  shanty = false,
): Float32Array {
  if (polygon.length < 3 || limit < 1) return new Float32Array(0);
  const random = new SeededRandom(seed);
  const minWidth = shanty ? 3.7 : MIN_WIDTH;
  const minDepth = shanty ? 4.7 : MIN_DEPTH;
  const streets: Street[] = [];
  let capacity = 0;
  for (let i = 0; i < polygon.length; i++) {
    const start = polygon[i],
      end = polygon[(i + 1) % polygon.length];
    const dx = end.x - start.x,
      dy = end.y - start.y;
    const length = Math.sqrt(dx * dx + dy * dy);
    if (length < 1e-8) continue;
    streets.push({
      start,
      ux: dx / length,
      uy: dy / length,
      length,
      priority: length * (1 + 0.1 * random.float()),
    });
    capacity += Math.floor(length / minWidth);
  }

  // Let longer rows take the corners. At similar lengths, vary which street
  // gets the corner from one block to the next.
  streets.sort((a, b) => b.priority - a.priority);
  const lots = new Float32Array(Math.min(capacity, Math.floor(limit)) * 8);
  const open = Math.max(0, Math.min(1, openness));
  let used = 0;
  for (const street of streets) {
    if (used === lots.length) break;
    const { start, ux, uy, length } = street;
    if (length < minWidth) continue;

    // At the village edge leave the back garden open to the fields.
    // Match an inset frontage to its actual shared lane or main road.
    let from = 0,
      to = length;
    if (fronts) {
      // Adjacent plots can share just part of a long side. Merge touching
      // intervals and use the longest frontage for this row.
      const spans: [number, number][] = [];
      for (let i = 0; i < fronts.length; i += 4) {
        const x = fronts[i] - start.x,
          y = fronts[i + 1] - start.y;
        const u = fronts[i + 2] - start.x,
          v = fronts[i + 3] - start.y;
        const offset = x * uy - y * ux;
        if (offset < 0.9 || offset > 3.2 || Math.abs(u * uy - v * ux - offset) > 0.01) continue;
        const a = x * ux + y * uy,
          b = u * ux + v * uy;
        const l = Math.max(0, Math.min(a, b)),
          r = Math.min(length, Math.max(a, b));
        if (r > l) spans.push([l, r]);
      }
      spans.sort((a, b) => a[0] - b[0]);
      let left = 0,
        right = 0;
      from = to = 0;
      for (const [l, r] of spans) {
        if (l > right + 0.1) left = l;
        right = Math.max(right, r);
        if (right - left > to - from) {
          from = left;
          to = right;
        }
      }
      if (to - from < minWidth) continue;
    }
    const setback = 0.12 + open * (0.6 + 1.6 * random.float());
    const depth = shanty ? 5.6 + 1.5 * random.float() : 8.9 + random.float();
    // On clipped blocks try a shallower row before giving up the street.
    for (const maxDepth of [depth, minDepth]) {
      const back = setback + maxDepth;
      let lo = Math.max(0.06, from),
        hi = Math.min(to, length - 0.06);

      // In this street's coordinates (along, inward), each other boundary
      // gives one linear constraint on the whole row. Check the more
      // restrictive of the front and back walls against that half-plane.
      for (const side of streets) {
        if (side === street) continue;
        const slope = side.ux * uy - side.uy * ux;
        const inward = side.ux * ux + side.uy * uy;
        const distance = side.ux * (start.y - side.start.y) - side.uy * (start.x - side.start.x);
        const needed = 0.04 - distance - inward * (inward < 0 ? back : setback);
        if (slope > 0) lo = Math.max(lo, needed / slope);
        else if (slope < 0) hi = Math.min(hi, needed / slope);
        else if (needed > 0) hi = lo;
      }
      if (hi - lo < minWidth) continue;

      // Exclude the projection of each earlier house close enough to touch
      // this row. Keep the longer continuous run when a house splits it.
      for (let i = 0; i < used && hi - lo >= minWidth; i += 8) {
        let left = Infinity,
          right = -Infinity,
          nearest = Infinity;
        for (let j = i; j < i + 8; j += 2) {
          const x = lots[j] - start.x,
            y = lots[j + 1] - start.y;
          const along = x * ux + y * uy;
          left = Math.min(left, along);
          right = Math.max(right, along);
          nearest = Math.min(nearest, y * ux - x * uy);
        }
        if (nearest > back + 0.15) continue;
        if (left - lo > hi - right) hi = Math.min(hi, left - 0.15);
        else lo = Math.max(lo, right + 0.15);
      }
      const span = hi - lo;
      if (span < minWidth) continue;

      const gap = shanty
        ? 0.15 + 0.4 * random.float()
        : fortified
          ? 0.08
          : 0.16 + 0.25 * random.float() + open * (3 + 3 * random.float());
      const count = Math.min(
        (lots.length - used) / 8,
        Math.floor((span + gap) / (minWidth + gap)),
        Math.round((span + gap) / ((shanty ? 4.4 : fortified ? 5.12 : 5.8) + gap)),
      );
      const width = Math.min(shanty ? 5.1 : 6.4, (span - gap * (count - 1)) / count);
      const spare = span - count * width - (count - 1) * gap;
      let along = lo + spare * random.float();
      let adjustment = 0;
      for (let i = 0; i < count; i++) {
        // Jitter shared plot boundaries without changing the row's total width.
        const next = i + 1 === count ? 0 : (random.float() - 0.5) * Math.min(1.1, width - minWidth);
        const w = width + next - adjustment;
        const front = setback + random.float() * Math.min(0.32 + open, maxDepth - minDepth);
        const rear = back - random.float() * Math.min(fortified ? 0.65 : 2.1, back - front - minDepth);
        const x = start.x + ux * along,
          y = start.y + uy * along;
        lots[used++] = x - uy * front;
        lots[used++] = y + ux * front;
        lots[used++] = x + ux * w - uy * front;
        lots[used++] = y + uy * w + ux * front;
        lots[used++] = x + ux * w - uy * rear;
        lots[used++] = y + uy * w + ux * rear;
        lots[used++] = x - uy * rear;
        lots[used++] = y + ux * rear;
        along += w + gap;
        adjustment = next;
      }
      break;
    }
  }
  return lots.subarray(0, used);
}
