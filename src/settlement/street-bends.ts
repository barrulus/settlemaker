import { Point } from '../types/point.js';
import { boundsOfPoints } from '../geom/bounds.js';

import type { Link } from './template-plan.js';
import type { createWaterIndex } from '../generator/water-index.js';
import type { Segment } from './street-walls.js';

// Neighbouring streets share the same smooth displacement. Sampling it once
// per grid node keeps the cost independent of the number of houses per row.
// Attenuate near surveyed water, the survey cut, gates and fixed endpoints.
export function bendStreets(
  blocks: { polygon: Point[]; lots: Float32Array; kind?: string }[],
  links: Link[],
  walls: Segment[],
  core: Point,
  edges: ReturnType<typeof createWaterIndex>,
  limit: number,
  phase: number,
  growth: number,
  lanes: number[],
  crops: Point[][] = [],
) {
  const step = 8 + 13 * growth;
  const pitch = 5 + 5 * growth;
  const pins = [core];
  for (const l of links) if (l.bearingDeg != null) pins.push(l.a, l.b);
  const bounds = boundsOfPoints(blocks[0]?.polygon ?? [], step * 2);
  for (const block of blocks)
    for (const p of block.polygon) {
      bounds.min_x = Math.min(bounds.min_x, p.x - step * 2);
      bounds.min_y = Math.min(bounds.min_y, p.y - step * 2);
      bounds.max_x = Math.max(bounds.max_x, p.x + step * 2);
      bounds.max_y = Math.max(bounds.max_y, p.y + step * 2);
    }
  const extra = 144 * (1 - growth);
  const min_x = bounds.min_x - extra,
    min_y = bounds.min_y - extra,
    max_x = bounds.max_x + extra,
    max_y = bounds.max_y + extra;
  // Long approaches to remote ports can extend well beyond the occupied
  // bounds. Leave the distant section in its surveyed coordinates.
  if (!blocks.length) return new Float32Array(0);
  const width = Math.ceil((max_x - min_x) / step) + 1,
    height = Math.ceil((max_y - min_y) / step) + 1;
  if (width * height > 500000) {
    // Preserve the length prefixes when the displacement grid is too big.
    const plain = new Float32Array((lanes.length / 4) * 5);
    for (let i = 0, j = 0; i < lanes.length; i += 4) {
      plain[j++] = 2;
      for (let k = 0; k < 4; k++) plain[j++] = lanes[i + k];
    }
    return plain;
  }
  const dx = new Float32Array(width * height),
    dy = new Float32Array(width * height);
  const padding = step * 4;
  // Visit nodes within reach of each bank once, avoiding a spatial
  // index query for every inland point.
  const clear = new Float32Array(dx.length).fill(padding ** 2);
  function protect(a: Point, b: Point) {
    const lo = Math.max(0, Math.ceil((Math.min(a.x, b.x) - padding - min_x) / step));
    const hi = Math.min(width - 1, Math.floor((Math.max(a.x, b.x) + padding - min_x) / step));
    const top = Math.max(0, Math.ceil((Math.min(a.y, b.y) - padding - min_y) / step));
    const bottom = Math.min(height - 1, Math.floor((Math.max(a.y, b.y) + padding - min_y) / step));
    const u = b.x - a.x,
      v = b.y - a.y,
      d = u * u + v * v || 1;
    for (let j = top; j <= bottom; j++)
      for (let i = lo; i <= hi; i++) {
        const x = min_x + i * step - a.x,
          y = min_y + j * step - a.y;
        const t = Math.max(0, Math.min(1, (x * u + y * v) / d));
        const k = j * width + i;
        clear[k] = Math.min(clear[k], (x - t * u) ** 2 + (y - t * v) ** 2);
      }
  }
  for (const p of pins) protect(p, p);
  for (const { a, b } of edges.query({
    min_x: min_x - padding,
    max_x: max_x + padding,
    min_y: min_y - padding,
    max_y: max_y + padding,
  }))
    protect(a, b);
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const x = min_x + i * step,
        y = min_y + j * step;
      const room = Math.min(limit - Math.sqrt(x * x + y * y), Math.sqrt(clear[j * width + i]));
      const weight = Math.min(
        (room / step - 1.6) / 2.4,
        i / 2,
        j / 2,
        (width - 1 - i) / 2,
        (height - 1 - j) / 2,
      );
      if (weight <= 0) continue;
      const u = x / step,
        v = y / step;
      const s = step * weight * (0.51 + 0.02 * growth);
      dx[j * width + i] =
        s * (Math.sin(0.29 * v + 0.09 * u + phase) + 0.34 * Math.sin(0.53 * v - 0.24 * u - phase));
      dy[j * width + i] =
        s * (Math.sin(0.34 * u - 0.08 * v - phase) + 0.34 * Math.cos(0.58 * u + 0.21 * v + phase));
    }
  // Sample hundreds of thousands of corners into one reusable point.
  const bent = new Point();
  function sample(x: number, y: number) {
    const u = (x - min_x) / step,
      v = (y - min_y) / step,
      i = Math.floor(u),
      j = Math.floor(v);
    bent.x = x;
    bent.y = y;
    if (i < 0 || j < 0 || i >= width - 1 || j >= height - 1) return;
    const k = i + j * width,
      a = u - i,
      b = v - j;
    const l = (1 - a) * (1 - b),
      r = a * (1 - b),
      m = (1 - a) * b,
      n = a * b;
    bent.x += l * dx[k] + r * dx[k + 1] + m * dx[k + width] + n * dx[k + width + 1];
    bent.y += l * dy[k] + r * dy[k + 1] + m * dy[k + width] + n * dy[k + width + 1];
  }
  function at(p: Point) {
    sample(p.x, p.y);
    return bent.x === p.x && bent.y === p.y ? p : new Point(bent.x, bent.y);
  }
  function append(points: Point[], a: Point, b: Point, spacing = pitch) {
    const count = Math.ceil(Point.distance(a, b) / spacing);
    for (let i = 1; i < count; i++) {
      const t = i / count;
      sample(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      points.push(new Point(bent.x, bent.y));
    }
    points.push(at(b));
  }
  function bendRing(polygon: Point[], spacing = pitch) {
    const ring: Point[] = [];
    let a = polygon.at(-1)!;
    for (const b of polygon) {
      append(ring, a, b, spacing);
      a = b;
    }
    return ring;
  }
  for (let i = 0; i < crops.length; i++) crops[i] = bendRing(crops[i]);
  for (const block of blocks) {
    const { lots } = block;
    // A long chord can cut across the narrow setback of a shanty.
    // Trace those boundaries at the scale of the shallowest roofs.
    block.polygon = bendRing(block.polygon, block.kind === 'shanty' ? 2 : pitch);
    for (let i = 0; i < lots.length; i += 2) {
      sample(lots[i], lots[i + 1]);
      lots[i] = bent.x;
      lots[i + 1] = bent.y;
    }
  }
  // Pack one length-prefixed polyline per lane, using the same bend as
  // the adjoining houses. Long approaches and bridges remain separate.
  let size = 0;
  for (let i = 0; i < lanes.length; i += 4) {
    const dx = lanes[i + 2] - lanes[i],
      dy = lanes[i + 3] - lanes[i + 1];
    size += 3 + 2 * Math.ceil(Math.sqrt(dx * dx + dy * dy) / pitch);
  }
  const packed = new Float32Array(size);
  for (let i = 0, j = 0; i < lanes.length; i += 4) {
    const x = lanes[i],
      y = lanes[i + 1],
      dx = lanes[i + 2] - x,
      dy = lanes[i + 3] - y;
    const count = Math.ceil(Math.sqrt(dx * dx + dy * dy) / pitch);
    packed[j++] = count + 1;
    for (let k = 0; k <= count; k++) {
      sample(x + (dx * k) / count, y + (dy * k) / count);
      packed[j++] = bent.x;
      packed[j++] = bent.y;
    }
  }
  // Bridge decks stay straight. The polyline at each end meets the exact
  // abutment. Hold the surveyed approach endpoints for bearing checks.
  for (const link of links) {
    const course = [at(link.a)];
    if (link.bridge) {
      append(course, link.a, link.bridge[0]);
      course.push(link.bridge[1]);
      append(course, link.bridge[1], link.b);
    } else append(course, link.a, link.b);
    link.course = course;
  }
  const runs = walls.splice(0);
  for (const { a, b } of runs) {
    const line = [at(a)];
    append(line, a, b);
    for (let i = 1; i < line.length; i++) walls.push({ a: line[i - 1], b: line[i] });
  }
  return packed;
}
