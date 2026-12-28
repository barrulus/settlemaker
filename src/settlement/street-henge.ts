import { landscapeHash } from '../assets/flora-stands.js';
import { hengeKinds } from '../assets/infrastructure-art.js';
import { inWater } from '../generator/water-index.js';
import { boundsOfPoints, createBoundsIndex } from '../geom/bounds.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';
import { Point } from '../types/point.js';
import {
  STONE_CIRCLE_CHANCE,
  STONE_CIRCLE_FOOTPRINT_RADIUS_M,
  STONE_CIRCLE_VEG_CLEAR_M,
} from '../village/stone-circle.js';
import { near, type Shelter } from './street-basin.js';
import type { Block } from './street-plan.js';
import type { Harbour } from './template-harbour.js';
import type { Link, prepareApproaches } from './template-plan.js';

const clearance = STONE_CIRCLE_FOOTPRINT_RADIUS_M + STONE_CIRCLE_VEG_CLEAR_M;
const variants = [11, 42, 74];
type Segment = { a: Point; b: Point; pad: number };

export function wantsHenge(seed: number, village: boolean, requested?: boolean) {
  return requested ?? (village && landscapeHash(71, 43, seed) < STONE_CIRCLE_CHANCE);
}

/** Work from the finished streets so a monument never displaces homes or changes a bridge.
 * The access ends inside the entrance, which faces down in the unrotated artwork. */
export function streetHenge(
  seed: number,
  { links, core, edges, limit, water }: ReturnType<typeof prepareApproaches>,
  blocks: Block[],
  walls: { a: Point; b: Point }[],
  lanes: Float32Array,
  crops: Point[][],
  quays: Harbour[],
  shelter?: Shelter,
) {
  if (!blocks.length) return;
  const roads: Segment[] = [];
  function road(line: Point[], pad: number) {
    for (let i = 1; i < line.length; i++) roads.push({ a: line[i - 1], b: line[i], pad });
  }
  for (const link of links) road(link.course ?? [link.a, link.b], (link.pathWidth ?? 4.5) / 2);
  const approaches = roads.length;
  for (let i = 0; i < lanes.length;) {
    const count = lanes[i++],
      path = [];
    for (let j = 0; j < count; j++) path.push(new Point(lanes[i++], lanes[i++]));
    road(path, 1.1);
  }
  const barriers: Segment[] = walls.map(({ a, b }) => ({ a, b, pad: 6 }));
  for (const q of quays) {
    barriers.push({ a: q.landing, b: q.shore, pad: 5 });
    for (const [a, b] of [q.quay, ...q.piers]) barriers.push({ a, b, pad: 8 });
  }
  const rings = blocks.map((b) => b.polygon);
  if (shelter?.dock) rings.push(shelter.dock);
  for (const arm of shelter?.arms ?? []) rings.push(arm.polygon);
  const parcels = createBoundsIndex(rings.map((value) => ({ value, bounds: boundsOfPoints(value) })));
  const streets = createBoundsIndex(
    roads.map((value) => ({
      value,
      bounds: boundsOfPoints([value.a, value.b], value.pad),
    })),
  );
  const circuit = walls.map((w) => w.a);
  let reach = 0;
  for (const block of blocks) for (const p of block.polygon) reach = Math.max(reach, Point.distance(core, p));
  let best: { centre: Point; access: Link; angle: number; score: number; fields: Point[][] } | undefined;

  function consider(start: Point, normal: Point, offset: number, pathMargin = 1.5) {
    const centre = start.add(normal.scale(offset));
    const distance = Point.distance(centre, core);
    let score = distance + offset * 0.65;
    if (centre.length + clearance > limit || distance > reach + 56 || (best && score >= best.score)) return;
    const box = boundsOfPoints([centre, start], clearance);
    const hits = ({ a, b, pad }: Segment) => near(centre, centre, a, b, clearance + pad);
    if (streets.query(boundsOfPoints([centre], clearance)).some(hits)) return;
    const obstructs = (a: Point, b: Point, pad = 0) =>
      near(centre, centre, a, b, clearance + pad) || near(start, centre, a, b, pathMargin + pad);
    const overlaps = (ring: Point[]) =>
      pointInPolygon(centre, ring) || ring.some((p, i) => obstructs(p, ring[(i + 1) % ring.length]));
    if (parcels.query(box).some(overlaps) || pointInPolygon(centre, circuit)) return;
    if (barriers.some(({ a, b, pad }) => obstructs(a, b, pad))) return;
    if (inWater(centre, water) || edges.query(box).some(({ a, b }) => obstructs(a, b, 2))) return;
    // Prefer uncultivated ground. Only release a fringe field if open land is distant.
    const fields = crops.filter(overlaps);
    score += fields.length * 38;
    if (best && score >= best.score) return;
    best = {
      centre,
      fields,
      score,
      angle: Math.atan2(normal.x, -normal.y),
      access: { a: start, b: centre.subtract(normal.scale(4)), lane: true, pathWidth: 1.4 },
    };
  }

  // Prefer the approaches. Short internal lanes are a fallback on enclosed sites.
  for (const [i, { a, b }] of roads.entries()) {
    if (i >= approaches && best) break;
    const axis = b.subtract(a),
      length = axis.length;
    if (length < 0.01) continue;
    axis.normalize();
    const projection = core.subtract(a).dot(axis);
    const from = Math.max(0, projection - reach - 100),
      to = Math.min(length, projection + reach + 100);
    const count = Math.ceil((to - from) / 7);
    for (let j = 0; j < count; j++) {
      const start = a.add(axis.scale(from + ((j + 0.5) * (to - from)) / count));
      for (const side of [-1, 1])
        for (const offset of [25, 34, 44]) consider(start, axis.rotate90().scale(side), offset);
    }
  }
  // A roadless hamlet may consist of just one plot. Start the path at the
  // verge of an exposed frontage, keeping even its round cap outside the plot.
  if (!best) {
    for (const { polygon, lots, fortified } of blocks) {
      if (!lots.length || fortified) continue;
      let a = polygon.at(-1)!;
      for (const b of polygon) {
        const edge = b.subtract(a);
        if (edge.length > 2) {
          const middle = a.add(b).scale(0.5);
          const normal = edge.rotate90().norm();
          if (normal.dot(middle.subtract(core)) < 0) normal.scaleEq(-1);
          const start = middle.add(normal);
          if (!pointInPolygon(start, polygon)) consider(start, normal, 27, 0.8);
        }
        a = b;
      }
    }
  }
  if (!best) return;
  const { centre, angle, access, fields } = best;
  for (const field of fields) crops.splice(crops.indexOf(field), 1);
  links.push(access);
  const variant = Math.floor(landscapeHash(97, 23, seed) * variants.length);
  const family = hengeKinds[Math.floor(landscapeHash(31, 89, seed) * hengeKinds.length)];
  return { centre, angle, clearance, family, seed: variants[variant], variant: 'abc'[variant] };
}
