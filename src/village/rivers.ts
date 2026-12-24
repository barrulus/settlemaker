import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { Point } from '../types/point.js';
import { interpolate, intersectLines } from '../geom/geom-utils.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';
import { SeededRandom } from '../utils/random.js';
import { arcLengths, closestPointOnSegment, dist, sampleAt } from './geometry.js';
import { offsetPolyline } from './parcels/strip.js';

type River = NonNullable<AzgaarBurgInput['rivers']>[number];
// Derived banks belong to a single inferred input, never the serialized source
// survey. Keeping them on the river identity carries the physical geometry
// through planning without extending the public FMG transport contract.
const inferredBanks = new WeakMap<River, Point[][]>();
export function setInferredRiverBanks(river: River, banks: Point[][]): void {
  inferredBanks.set(river, banks);
}

/** Coarse river surveys become a sampled channel before roads or lots exist.
 * Detailed coastlineGeometry remains authoritative and is never distorted. */
export function riverPolygons(input: AzgaarBurgInput, seed: number, selectedIndices?: ReadonlySet<number>): Point[][] {
  return (input.rivers ?? []).flatMap((river, index) => {
    if (selectedIndices && !selectedIndices.has(index)) return [];
    const derived = inferredBanks.get(river);
    if (derived) return derived.map(ring => ring.map(p => new Point(p.x, p.y)));
    if (!(river.widthM > 0) || !Number.isFinite(river.widthM)) return [];
    const surveyed = river.centreline.map((p, i) => ({ point: new Point(p.x, p.y), width: river.widthsM?.[i] ?? river.widthM }))
      .filter(({ point, width }) => Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(width) && width > 0)
      .filter(({ point }, i, all) => i === 0 || dist(point, all[i - 1].point) > .001);
    const points = surveyed.map(p => p.point);
    if (points.length < 2) return [];
    if (river.meander === false || river.widthSource === 'fmg-local-width-model' || river.courseSource === 'fmg-catmull-rom-0.1') {
      // A surveyed course is already shaped. Resampling at fixed stations
      // would cut across bends and move authored banks by several metres.
      const halfWidths = surveyed.map(p => p.width / 2);
      return [[...offsetPolyline(points, halfWidths, 1),
        ...offsetPolyline(points, halfWidths, -1).reverse()]];
    }
    const acc = arcLengths(points), length = acc.at(-1)!;
    let anchor = 0, nearest = Infinity;
    for (let i = 1; i < points.length; i++) {
      const q = closestPointOnSegment(new Point(0, 0), points[i - 1], points[i]);
      if (dist(q, new Point(0, 0)) < nearest) { nearest = dist(q, new Point(0, 0)); anchor = acc[i - 1] + dist(points[i - 1], q); }
    }
    const rng = new SeededRandom(seed * 3571 + index * 7919 + 1013);
    const wavelength = Math.max(300, 30 * Math.sqrt(Math.max(1, input.population)));
    const amplitude = Math.min(40, wavelength * .075, length * .05);
    const phase = rng.float() * Math.PI * 2;
    const wave = (s: number) => Math.sin(s * Math.PI * 2 / wavelength + phase)
      + .18 * Math.sin(s * Math.PI * 2 / (wavelength * .57) + phase * 1.7);
    const steps = Math.ceil(length / 6), centreline: Point[] = [], halfWidths: number[] = [];
    let section = 1;
    for (let i = 0; i <= steps; i++) {
      const s = length * i / steps, p = sampleAt(points, acc, s).p;
      while (section < acc.length - 1 && s > acc[section]) section++;
      const fraction = (s - acc[section - 1]) / (acc[section] - acc[section - 1]);
      halfWidths.push((surveyed[section - 1].width * (1 - fraction) + surveyed[section].width * fraction) / 2);
      const a = sampleAt(points, acc, Math.max(0, s - 3)).p;
      const b = sampleAt(points, acc, Math.min(length, s + 3)).p;
      const tangent = dist(a, b);
      if (tangent < 1e-8) { centreline.push(p); continue; }
      // Fixed survey endpoints and the nearest burg station anchor the river.
      const fade = Math.sin(Math.min(1, Math.min(s, length - s) / 80) * Math.PI / 2) ** 2;
      const offset = amplitude * (wave(s) - wave(anchor)) * fade;
      centreline.push(new Point(p.x - (b.y - a.y) / tangent * offset, p.y + (b.x - a.x) / tangent * offset));
    }
    return [[...offsetPolyline(centreline, halfWidths, 1), ...offsetPolyline(centreline, halfWidths, -1).reverse()]];
  });
}

/** Fraction of the half-section that lies inside the receiving channel.
 * Use the first bank crossing, including a crossing at a surveyed vertex.
 * The small inset keeps the final seam submerged despite rounding. */
function submergedFraction(mid: Point, end: Point, parent: Point[]): number {
  const ray = end.subtract(mid);
  let first = Infinity;
  for (let i = 0; i < parent.length; i++) {
    const a = parent[i], b = parent[(i + 1) % parent.length];
    const hit = intersectLines(mid.x, mid.y, ray.x, ray.y, a.x, a.y, b.x - a.x, b.y - a.y);
    if (hit && hit.x > 0 && hit.x <= 1 && hit.y >= -1e-9 && hit.y <= 1 + 1e-9) first = Math.min(first, hit.x);
  }
  return Math.min(1, first * .97);
}

/** Only downstream joins confirmed on the source survey are eligible. Bank
 * registration belongs to the placed copies, never to the input survey. */
export function shapeRiverJunctions(input: AzgaarBurgInput, joins: readonly { tributary: number; parent: number }[],
  seed: number, outlets: readonly [number, number][] = []): void {
  const rivers = input.rivers!;
  // Several tributaries can feed one parent. Reuse its sampled banks for
  // this pass, always preferring the latest blend for chained confluences.
  const sampled: Point[][][] = [];
  const banks = (i: number) => inferredBanks.get(rivers[i])
    ?? (sampled[i] ??= riverPolygons(input, seed, new Set([i])));
  for (const { tributary, parent } of joins) {
    const [receiver] = banks(parent);
    if (receiver) blendBanks(rivers[tributary], banks(tributary), receiver);
  }
  // At a shared downstream station neither channel supplies a receiving
  // bank. Round the two ends into one another at the narrower local width.
  // Never extend across a gap introduced during placement, or toward a new
  // body of water. Limit the extra arc to the existing dry town clearance.
  if (!outlets.length) return;
  const radius = new Map<number, number>();
  const tip = (i: number) => rivers[i].centreline.at(-1)!;
  const halfWidth = (i: number) => (rivers[i].widthsM?.at(-1) ?? rivers[i].widthM) / 2;
  for (const [i, j] of outlets) {
    if (Math.hypot(tip(i).x - tip(j).x, tip(i).y - tip(j).y) > .02) continue;
    const r = Math.min(halfWidth(i), halfWidth(j));
    radius.set(i, Math.min(radius.get(i) ?? Infinity, r));
    radius.set(j, Math.min(radius.get(j) ?? Infinity, r));
  }
  if (!radius.size) return;
  const origin = new Point();
  const allBanks = rivers.map((_, i) => banks(i));
  const clearance = Math.min(...allBanks.flat().map(ring => distanceToBank(origin, ring)));
  for (const [i, r] of radius) {
    const end = new Point(tip(i).x, tip(i).y);
    let limit = Math.min(r, end.length - clearance);
    for (const ring of input.coastlineGeometry ?? []) limit = Math.min(limit, distanceToBank(end, ring) - .01);
    for (const [j, rings] of allBanks.entries()) {
      if (j === i || outlets.some(([a, b]) => a === i && b === j || b === i && a === j)) continue;
      for (const ring of rings) limit = Math.min(limit, distanceToBank(end, ring) - .01);
    }
    if (limit > .02) blendBanks(rivers[i], allBanks[i], limit);
  }
}

function distanceToBank(p: Point, ring: { x: number; y: number }[]): number {
  let nearest = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    nearest = Math.min(nearest, dist(p, closestPointOnSegment(p, new Point(a.x, a.y), new Point(b.x, b.y))));
  }
  return nearest;
}

/** An oblique or wide tributary can project its corners onto dry land even
 * with coincident centrelines. Ease the banks inward within the original
 * strip. Keep the surveyed course, upstream widths and coastal patches. */
function blendBanks(river: River, [ring, ...patches]: Point[][], target: Point[] | number): void {
  if (!ring || ring.length % 2) return;
  // offsetPolyline emits paired bank vertices in opposite order.
  const n = ring.length / 2;
  const left = ring.slice(0, n), right = ring.slice(n).reverse();
  const centres = left.map((a, i) => interpolate(a, right[i]));
  const end = centres[n - 1], width = dist(left[n - 1], right[n - 1]);
  if (width < .001) return;
  let l: number, r: number;
  if (typeof target === 'number') {
    l = r = Math.min(1, target * 2 / width);
  } else {
    if (!pointInPolygon(end, target)) return;
    l = submergedFraction(end, left[n - 1], target);
    r = submergedFraction(end, right[n - 1], target);
    if (l === 1 && r === 1) return;
  }

  const lengths = arcLengths(centres), length = lengths[n - 1];
  const reach = Math.min(length, 1.5 * width);
  if (reach < .001) return;
  // Sample even a long, straight last leg. Retain all original vertices so
  // interpolation cannot cut across a bend or alter the upstream profile.
  const stations = new Set(lengths);
  for (let i = 1; i <= 16; i++) stations.add(length - reach * i / 16);
  const a: Point[] = [], b: Point[] = [];
  let section = 1;
  for (const s of [...stations].sort((a, b) => a - b)) {
    while (section < n - 1 && s > lengths[section]) section++;
    const f = (s - lengths[section - 1]) / (lengths[section] - lengths[section - 1] || 1);
    const at = (side: Point[]) => f === 1 ? side[section] : interpolate(side[section - 1], side[section], f);
    const p = at(left), q = at(right);
    const t = Math.max(0, 1 - (length - s) / reach);
    const ease = t * t * (3 - 2 * t);
    a.push(interpolate(p, q, (1 - l) * ease / 2));
    b.push(interpolate(q, p, (1 - r) * ease / 2));
  }
  if (typeof target === 'number') {
    const normal = a.at(-1)!.subtract(end), tangent = normal.rotate90().scale(-1);
    for (let i = 1; i < 32; i++) {
      const angle = Math.PI * i / 32;
      a.push(end.add(normal.scale(Math.cos(angle))).add(tangent.scale(Math.sin(angle))));
    }
  }
  setInferredRiverBanks(river, [[...a, ...b.reverse()], ...patches]);
}
