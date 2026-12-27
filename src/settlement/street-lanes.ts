import { Point } from '../types/point.js';
import { boundsOfPoints, createBoundsIndex, overlapsBounds } from '../geom/bounds.js';
import { nearestOnSegment } from '../generator/city-frontage.js';
import type { createWaterIndex } from '../generator/water-index.js';
import { near, obstructs } from './street-basin.js';
import type { Link } from './template-plan.js';
import type { Segment } from './street-walls.js';

// Index the supporting lines before setbacks or bends. One long frontage
// can meet several shorter blocks. Only the shared intervals are public.
export function sharedLanes(plots: Point[][]) {
  interface Side {
    lo: number;
    hi: number;
    forward: boolean;
    next?: Side;
  }
  const lines = new Map<number, Side>();
  const lanes: number[] = [];
  for (const plot of plots) {
    let a = plot.at(-1)!;
    for (const b of plot) {
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const horizontal = Math.abs(dx) >= Math.abs(dy);
      const x = horizontal ? a.x : a.y,
        y = horizontal ? a.y : a.x;
      a = b;
      const span = horizontal ? dx : dy;
      if (Math.abs(span) < 0.1) continue;
      const slope = (horizontal ? dy : dx) / span;
      const intercept = y - slope * x;
      const key = Math.round(slope * 1e6) * 1e9 + Math.round(intercept * 10000) + (horizontal ? 0 : 4e15);
      const forward = span > 0,
        lo = forward ? x : x + span,
        hi = forward ? x + span : x;
      const next = lines.get(key);
      for (let side = next; side; side = side.next) {
        if (side.forward === forward) continue;
        const start = Math.max(lo, side.lo),
          end = Math.min(hi, side.hi);
        if (end - start < 0.1) continue;
        const v = slope * start + intercept,
          w = slope * end + intercept;
        if (horizontal) lanes.push(start, v, end, w);
        else lanes.push(v, start, w, end);
      }
      lines.set(key, { lo, hi, forward, next });
    }
  }
  return lanes;
}

// Shared plot boundaries stop at the last pair of neighbours. Close short
// gaps to the actual bent road, without tracing the outer edge of a garden.
// Append ordinary lanes so the viewer, SVG and water audit see the same path.
export function joinLanes(
  lanes: Float32Array,
  links: Link[],
  blocks: { polygon: Point[] }[],
  walls: Segment[],
  edges: ReturnType<typeof createWaterIndex>,
) {
  if (!lanes.length) return lanes;
  const ends = new Map<number, { i: number; step: number; line: number } | null>();
  const reach = 30;
  const extent = boundsOfPoints([]);
  function endpoint(i: number, step: number, line: number) {
    // Match shared junctions to a centimetre across the survey.
    const key = Math.round(lanes[i] * 100) * 1e8 + Math.round(lanes[i + 1] * 100);
    ends.set(key, ends.has(key) ? null : { i, step, line });
    extent.min_x = Math.min(extent.min_x, lanes[i] - reach);
    extent.max_x = Math.max(extent.max_x, lanes[i] + reach);
    extent.min_y = Math.min(extent.min_y, lanes[i + 1] - reach);
    extent.max_y = Math.max(extent.max_y, lanes[i + 1] + reach);
  }
  for (let i = 0; i < lanes.length;) {
    const count = lanes[i++];
    const line = i;
    endpoint(i, 1, line);
    i += count * 2;
    endpoint(i - 2, -1, line);
  }
  // Match a T to the actual side of a through lane, not just its end
  // vertices. Only snap a loose tip, never move shared junctions.
  const sidesOfLanes = [];
  for (let i = 0; i < lanes.length;) {
    const count = lanes[i++];
    const line = i;
    let a = new Point(lanes[i], lanes[i + 1]);
    for (let k = 1; k < count; k++) {
      i += 2;
      const b = new Point(lanes[i], lanes[i + 1]);
      sidesOfLanes.push({ bounds: boundsOfPoints([a, b]), value: { a, b, line } });
      a = b;
    }
    i += 2;
  }
  const local = createBoundsIndex(sidesOfLanes);
  const roads = createBoundsIndex(
    links.flatMap(({ course, bridge, lane }) => {
      const parts = [];
      if (course && !lane)
        for (let i = 1; i < course.length; i++) {
          const a = course[i - 1],
            b = course[i];
          if (bridge && a === bridge[0] && b === bridge[1]) continue;
          // Ignore kilometres of approach beyond the inhabited streets.
          const bounds = boundsOfPoints([a, b]);
          if (overlapsBounds(bounds, extent))
            parts.push({ bounds, value: { a, b, start: i === 1, last: i === course.length - 1 } });
        }
      return parts;
    }),
  );
  // A rejected sliver of land can interrupt several streets at once.
  // Match their ends in a local grid. Long gaps need occupied frontage
  // on both sides, so a lone row never acquires a perimeter road.
  const span = 36;
  type End = { a: Point; forward: Point; line: number };
  type Gap = Segment & { length: number; turn: boolean; corridor: boolean };
  const grid = new Map<number, End[]>();
  const joins: Gap[] = [];
  function propose(a: Point, b: Point, length: number, corridor = false, turn = false) {
    const blocked = (s: Segment) => near(s.a, s.b, a, b, 2.2);
    if (walls.some(blocked) || edges.query(boundsOfPoints([a, b], 2.2)).some(blocked)) return;
    joins.push({ a, b, length, corridor, turn });
  }
  let trimmed = lanes;
  for (const end of ends.values()) {
    if (!end) continue;
    const { i, step, line } = end;
    const j = i + step * 2;
    const a = new Point(lanes[i], lanes[i + 1]);
    const forward = a.subtract(new Point(lanes[j], lanes[j + 1])).norm();
    // Shorten a spur that runs past a crossing. A very short last
    // segment must not be reversed, or extended through a garden.
    let overrun = Math.min(3, Math.hypot(a.x - trimmed[j], a.y - trimmed[j + 1]) - 0.01);
    let hit: Point | undefined;
    const nearby = boundsOfPoints([a], 3);
    for (const side of [...local.query(nearby), ...roads.query(nearby)]) {
      if ('line' in side && side.line === line) continue;
      const tangent = side.b.subtract(side.a);
      const det = tangent.x * forward.y - tangent.y * forward.x;
      if (Math.abs(det) < 0.25 * tangent.length || !det) continue;
      const v = a.subtract(side.a);
      const t = (v.x * forward.y - v.y * forward.x) / det;
      const distance = (tangent.x * v.y - tangent.y * v.x) / det;
      if (t < -1e-5 || t > 1.00001 || distance < -0.01 || distance > overrun) continue;
      hit = side.a.add(tangent.scale(t));
      overrun = distance;
    }
    if (hit) {
      if (overrun > 0.01) {
        if (trimmed === lanes) trimmed = lanes.slice();
        trimmed[i] = hit.x;
        trimmed[i + 1] = hit.y;
      }
      continue;
    }
    let b: Point | undefined,
      gap = reach;
    // Try the existing heading, then a turn of at most eight degrees
    // either way around a narrow plot corner. Only one can be selected.
    const bends = [0, 0.14, -0.14].map((turn) => ({
      turn,
      ray: forward.add(forward.rotate90().scale(turn)).norm(),
      run: 18,
      hit: undefined as Point | undefined,
    }));
    const junctions = new Set<Point>();
    for (const road of roads.query(boundsOfPoints([a], reach))) {
      const q = nearestOnSegment(a, road.a, road.b);
      const d = Point.distance(a, q);
      if (d < gap) {
        gap = d;
        b = q;
      }
      // At an oblique junction the perpendicular shortcut can cut across
      // the last garden. Retain the first crossing straight ahead as a
      // fallback, subject to the same lot, bank and wall checks below.
      const tangent = road.b.subtract(road.a);
      const span = tangent.length;
      for (const bend of bends) {
        const { ray } = bend;
        const det = ray.x * tangent.y - ray.y * tangent.x;
        if (Math.abs(det) <= 0.55 * span) continue;
        const delta = road.a.subtract(a);
        const along = (delta.x * tangent.y - delta.y * tangent.x) / det;
        const t = (delta.x * ray.y - delta.y * ray.x) / det;
        if (along > 0 && along < bend.run && t >= 0 && t <= 1) {
          bend.hit = road.a.add(tangent.scale(t));
          bend.run = along;
        }
      }
      if (road.start) junctions.add(road.a);
      if (road.last) junctions.add(road.b);
    }
    // The main road covers the final metre. Never send a second
    // connector back across the road when the lane already reaches it.
    if (gap < 2.2) continue;
    for (const { hit, run, turn } of bends) {
      if (hit && run > gap + 0.1) propose(a, hit, run, false, turn !== 0);
    }
    for (const side of local.query(boundsOfPoints([a], 5))) {
      if (side.line === line) continue;
      const q = nearestOnSegment(a, side.a, side.b);
      if (Point.distance(q, side.a) < 0.05 || Point.distance(q, side.b) < 0.05) continue;
      const d = Point.distance(a, q);
      if (d > 0.05 && d <= 5 && d < gap && forward.dot(q.subtract(a)) >= 0.75 * d) {
        gap = d;
        b = q;
      }
    }
    if (b && forward.dot(b.subtract(a)) >= gap * (gap > 14 ? 0.85 : gap > 6 ? 0.4 : -0.25))
      propose(a, b, gap, gap > 21);
    // At a fork the closest projection may be on the far side of a
    // block. The actual road junction can still be directly accessible.
    for (const q of junctions) {
      const d = Point.distance(a, q);
      if (d < reach && d > gap + 0.1 && forward.dot(q.subtract(a)) >= -0.55 * d) propose(a, q, d, d > 7);
    }
    const cell = Math.floor(a.x / span) * 1e7 + Math.floor(a.y / span);
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++) {
        const neighbours = grid.get(cell + x * 1e7 + y);
        if (!neighbours) continue;
        for (const other of neighbours) {
          const d = Point.distance(a, other.a);
          if (d > span || d < 0.05 || other.line === line) continue;
          const dir = other.a.subtract(a);
          if (forward.dot(dir) < -0.6 * d || other.forward.dot(dir) > 0.6 * d) continue;
          propose(a, other.a, d, d > 7);
        }
      }
    if (!grid.has(cell)) grid.set(cell, []);
    grid.get(cell)!.push({ a, forward, line });
  }
  if (!joins.length) return trimmed;
  // Keep the wheel tracks clear of the final plot polygons.
  const clearance = 0.8;
  const index = createBoundsIndex(
    joins.map((value) => ({
      bounds: boundsOfPoints([value.a, value.b], value.corridor ? 6 : clearance),
      value,
    })),
  );
  const clear = new Set(joins);
  const sides = new Map<Gap, number>();
  for (const { polygon } of blocks) {
    for (const gap of index.query(boundsOfPoints(polygon))) {
      if (!clear.has(gap)) continue;
      // A bent lane sometimes already starts within 80 cm of its own
      // plot. Permit that pinch only within the first metre, moving away
      // from the plot. Never cross the plot itself, even at the junction.
      if (obstructs(polygon, gap.a, gap.b, clearance) && (
        !gap.turn || gap.length <= 1 ||
        obstructs(polygon, gap.a, gap.b, 0.65) ||
        obstructs(polygon, gap.a.add(gap.b.subtract(gap.a).norm(1)), gap.b, clearance)
      )) {
        clear.delete(gap);
        continue;
      }
      if (!gap.corridor || sides.get(gap) === 3) continue;
      const middle = gap.a.add(gap.b).scale(0.5);
      const offset = gap.b.subtract(gap.a).rotate90().norm(6);
      let mask = sides.get(gap) ?? 0;
      if (obstructs(polygon, middle, middle.add(offset), 0.01)) mask |= 1;
      if (obstructs(polygon, middle, middle.subtract(offset), 0.01)) mask |= 2;
      sides.set(gap, mask);
    }
  }
  // Use turns as a last resort. Keep only the shortest connection in
  // each direction so nearby corners form a single junction.
  const chosen: Segment[] = [];
  const exits = new Map<Point, Point[]>();
  for (const gap of [...clear].sort((a, b) => Number(a.turn) - Number(b.turn) || a.length - b.length)) {
    if (gap.corridor && sides.get(gap) !== 3) continue;
    const { a, b } = gap;
    const dir = b.subtract(a).norm();
    if (exits.get(a)?.some((d) => d.dot(dir) > 0.45) || exits.get(b)?.some((d) => d.dot(dir) < -0.45))
      continue;
    if (!exits.has(a)) exits.set(a, []);
    if (!exits.has(b)) exits.set(b, []);
    exits.get(a)!.push(dir);
    exits.get(b)!.push(dir.scale(-1));
    chosen.push(gap);
  }
  if (!chosen.length) return trimmed;
  const result = new Float32Array(lanes.length + chosen.length * 5);
  result.set(trimmed);
  let i = lanes.length;
  for (const { a, b } of chosen) {
    result.set([2, a.x, a.y, b.x, b.y], i);
    i += 5;
  }
  return result;
}
