import { Point } from '../types/point.js';
import { obbOverlap, type Obb } from '../village/parcels/overlap.js';
import { SeededRandom } from '../utils/random.js';

const MIN_WIDTH = 4.8;
const MIN_DEPTH = 6.7;
const HUT_WIDTH = 3.5;
const PASSAGE = 0.22;
const SEAM = 0.025;
const HUT_SETBACK = 0.55; // Leave room for the subsequent street bend.

interface Street {
  start: Point;
  ux: number;
  uy: number;
  length: number;
  priority: number;
}

// Start at a usable frontage, then grow inwards from the walls of existing
// huts. Breadth-first growth keeps even a partially occupied cluster together.
function shantyLots(
  sides: Street[], street: Street, from: number, to: number, random: SeededRandom, limit: number,
): Float32Array {
  const huts: Obb[] = [];
  const lots: number[] = [];

  function place(hut: Obb, host?: Obb) {
    const { center, tangent, normal, halfW, halfD } = hut;
    if (sides.some(({ start, ux, uy }) => {
      const distance = ux * (center.y - start.y) - uy * (center.x - start.x);
      const reach = halfW * Math.abs(ux * tangent.y - uy * tangent.x)
        + halfD * Math.abs(ux * normal.y - uy * normal.x);
      return distance < reach + HUT_SETBACK - 1e-8;
    })) return false;
    if (huts.some(other => other !== host && obbOverlap(hut, other, -PASSAGE))) return false;
    huts.push(hut);
    const u = tangent.scale(halfW), v = normal.scale(halfD);
    const front = center.subtract(v), back = center.add(v);
    for (const p of [front.subtract(u), front.add(u), back.add(u), back.subtract(u)]) lots.push(p.x, p.y);
    return true;
  }

  // A lean-to borrows a full side or back wall. Both ends follow the same
  // street bend as the host, with just a seam between their eaves. The
  // shallow roof faces outwards and counts as a dwelling in its own right.
  function attach(host: Obb) {
    const { center, tangent, normal, halfW, halfD } = host;
    const side = random.bool() ? 1 : -1;
    const first = tangent.scale(side), last = tangent.scale(-side);
    const walls = random.bool(0.35) ? [normal, first, last] : [first, normal, last];
    let joined = false;
    for (const outward of walls) {
      const rear = outward === normal;
      const width = rear ? halfW : halfD;
      const depth = width * (0.47 + 0.14 * random.float());
      const offset = (rear ? halfD : halfW) + SEAM + depth;
      if (!place({
        center: center.add(outward.scale(offset)),
        tangent: outward.rotate90(),
        normal: outward.scale(-1),
        halfW: width,
        halfD: depth,
      }, host)) continue;
      // Some shacks support a second lean-to on the opposite wall.
      if (joined || huts.length >= limit || !random.bool(0.55)) return;
      joined = true;
    }
  }

  // Leave a passage between groups and turn each group independently.
  function build(origin: Point, along: Point, span: number) {
    const inward = along.rotate90();
    for (let trial = 0; trial < 8; trial++) {
      const halfW = HUT_WIDTH / 2 + random.float() * 0.85;
      const halfD = halfW * (0.95 + random.float() * 0.14);
      const angle = (random.float() - 0.5) * 0.82;
      const c = Math.cos(angle), s = Math.sin(angle);
      const tangent = along.scale(c).add(inward.scale(s));
      const normal = tangent.rotate90();
      const depth = halfW * Math.abs(s) + halfD * c;
      const gap = (huts.length ? PASSAGE : HUT_SETBACK) + random.float() ** 2 * 0.60;
      const center = origin.add(along.scale(span * (random.float() - 0.5))).add(inward.scale(depth + gap));
      const hut = { center, tangent, normal, halfW, halfD };
      if (!place(hut)) continue;
      if (huts.length < limit && random.bool(0.61)) attach(hut);
      return;
    }
  }

  const axis = new Point(street.ux, street.uy);
  build(street.start.add(axis.scale((from + to) / 2)), axis, (to - from) * 0.55);
  for (let i = 0; i < huts.length && huts.length < limit; i++) {
    const { center, tangent, normal, halfW, halfD } = huts[i];
    for (const sign of [1, -1]) {
      if (huts.length >= limit) break;
      build(center.add(normal.scale(halfD * sign)), tangent.scale(sign), halfW * 2);
      if (huts.length >= limit) break;
      build(center.subtract(tangent.scale(halfW * sign)), normal.scale(sign), halfD * 2);
    }
  }
  return Float32Array.from(lots);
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
  towards?: Point,
): Float32Array {
  if (polygon.length < 3 || limit < 1) return new Float32Array(0);
  const random = new SeededRandom(seed);
  const minWidth = shanty ? HUT_WIDTH : MIN_WIDTH;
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
      // A partial cluster should start on the side facing the existing huts.
      priority: shanty && towards
        ? -Math.hypot(start.x + dx / 2 - towards.x, start.y + dy / 2 - towards.y)
        : length * (1 + 0.1 * random.float()),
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
    if (shanty) {
      const cluster = shantyLots(streets, street, from, to, random, Math.floor(limit));
      if (cluster.length) return cluster;
      continue;
    }
    const setback = 0.12 + open * (0.6 + 1.6 * random.float());
    const depth = 8.9 + random.float();
    // On clipped blocks try a shallower row before giving up the street.
    for (const maxDepth of [depth, MIN_DEPTH]) {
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

      const gap = fortified
        ? 0.08
        : 0.16 + 0.25 * random.float() + open * (3 + 3 * random.float());
      const count = Math.min(
        (lots.length - used) / 8,
        Math.floor((span + gap) / (minWidth + gap)),
        Math.round((span + gap) / ((fortified ? 5.12 : 5.8) + gap)),
      );
      const width = Math.min(6.4, (span - gap * (count - 1)) / count);
      const spare = span - count * width - (count - 1) * gap;
      let along = lo + spare * random.float();
      let adjustment = 0;
      for (let i = 0; i < count; i++) {
        // Jitter shared plot boundaries without changing the row's total width.
        const next = i + 1 === count ? 0 : (random.float() - 0.5) * Math.min(1.1, width - minWidth);
        const w = width + next - adjustment;
        const front = setback + random.float() * Math.min(0.32 + open, maxDepth - MIN_DEPTH);
        const rear = back - random.float() * Math.min(fortified ? 0.65 : 2.1, back - front - MIN_DEPTH);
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
