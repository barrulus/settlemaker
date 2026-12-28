import { inOutflow, riverSide } from './street-mouths.js';
import { SeededRandom } from '../utils/random.js';
import { Point } from '../types/point.js';
import { boundsOfPoints } from '../geom/bounds.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';
import { drySegments, nearestOnSegment } from '../generator/city-frontage.js';
import { createWaterIndex, inWater, waterIndex } from '../generator/water-index.js';
import { waterBoundarySegments } from '../village/water-boundary.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import type { Site } from '../village/types.js';
import { HAMLET_PORT_LIMIT, type Harbour } from './template-harbour.js';
import type { Link } from './template-plan.js';

interface Arm {
  scale: number;
  polygon: Point[];
  axis: Point[];
}

export interface Clearance {
  a: Point;
  b: Point;
  radius: number;
}

interface Pontoon {
  a: Point;
  b: Point;
  boats: [Point, Point][];
}

export interface Shelter {
  dock?: Point[];
  approach?: Point;
  yard?: [Point, Point];
  fishing: Pontoon[];
  arms: Arm[];
  entrance: [Point, Point];
}

const distance = (p: Point, a: Point, b: Point) => Point.distance(p, nearestOnSegment(p, a, b));

export function near(a: Point, b: Point, c: Point, d: Point, pad: number) {
  // Most berth pairs are too far apart to need exact segment distances.
  if (
    Math.max(a.x, b.x) + pad < Math.min(c.x, d.x) ||
    Math.max(c.x, d.x) + pad < Math.min(a.x, b.x) ||
    Math.max(a.y, b.y) + pad < Math.min(c.y, d.y) ||
    Math.max(c.y, d.y) + pad < Math.min(a.y, b.y)
  )
    return false;
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return (
    (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) ||
    Math.min(distance(a, c, d), distance(b, c, d), distance(c, a, b), distance(d, a, b)) <= pad
  );
}

export function obstructs(poly: Point[], a: Point, b: Point, pad: number) {
  return pointInPolygon(a, poly) || poly.some((p, i) => near(p, poly[(i + 1) % poly.length], a, b, pad));
}

/** Masonry arms built out from an uninterrupted stretch of exposed bank.
 * A quay beside a river mouth can remain outside the sheltered freight basin. */
export function streetBasin(
  site: Site,
  input: AzgaarBurgInput | undefined,
  water: Point[][],
  quays: Harbour[],
  links: Link[],
): Shelter | undefined {
  const main = quays[0];
  if (!main || main.kind === 'river' || !input?.port || site.population < HAMLET_PORT_LIMIT) return;
  const along = main.inland.rotate90(),
    out = main.inland.scale(-1);
  const x = (p: Point) => p.subtract(main.shore).dot(along);
  const y = (p: Point) => p.subtract(main.shore).dot(out);
  const at = (u: number, v: number) => main.shore.add(along.scale(u)).add(out.scale(v));

  // The exposed coast splits at river mouths. Follow adjoining edges only,
  // stopping at the first gap or sharp turn, even if the far bank is parallel.
  const banks = (site.shorelines ?? waterBoundarySegments(site.water)).filter(
    ([a, b]) => x(b) - x(a) > 0.8 * Point.distance(a, b),
  );
  const shore = banks.find(([a, b]) => distance(main.shore, a, b) < 1e-5);
  if (!shore) return;
  const next = new Map(banks.map((edge) => [edge[0], edge]));
  const previous = new Map(banks.map((edge) => [edge[1], edge]));
  const bank = [shore];
  for (let edge = previous.get(shore[0]); edge; edge = previous.get(edge[0])) bank.push(edge);
  for (let edge = next.get(shore[1]); edge; edge = next.get(edge[1])) bank.push(edge);

  // Both corners of the working quay must land on the same bank edge.
  interface Root {
    u: number;
    v: number;
    slope: number;
  }
  function root(target: number, scale = 1): Root | undefined {
    return bank
      .flatMap(([a, b]) => {
        const left = x(a) + 14.1 * scale,
          right = x(b) - 14.1 * scale;
        if (left > right) return [];
        const u = Math.max(left, Math.min(right, target));
        if (Math.abs(u - target) > 26 * scale) return [];
        const slope = (y(b) - y(a)) / (x(b) - x(a));
        return [{ u, v: y(a) + (u - x(a)) * slope, slope }];
      })
      .sort((a, b) => Math.abs(a.u - target) - Math.abs(b.u - target))[0];
  }

  function arm(base: Root, side: number, head: number, end: number, scale = 1): Arm {
    // Local u runs into the basin. A splayed apron narrows to a
    // breakwater with a mitred elbow and bevelled pier head.
    const p = (u: number, v: number) => at(base.u + side * u, v);
    const reach = side * (head - base.u);
    const turn = Math.min(54 * scale, reach * 0.44, (end - base.v) * 0.25);
    const bend = end - turn,
      apron = base.v + (bend - base.v) * 0.58;
    const axis = [p(0, base.v), p(0, bend), p(turn, end), p(reach, end)];
    function edge(s: number) {
      const bevel = 6 * s * (Math.SQRT2 - 1);
      return [
        p(14 * s, base.v + side * 14 * s * base.slope),
        p(14 * s, apron),
        p(6 * s, apron + 10 * scale),
        p(6 * s, bend - bevel),
        p(turn + bevel, end - 6 * s),
        p(reach - 12 * scale, end - 6 * s),
        p(reach - 8 * scale, end - 8 * s),
        p(reach - 2 * scale, end - 8 * s),
        p(reach, end - 6 * s),
      ];
    }
    return { scale, axis, polygon: [...edge(-scale), ...edge(scale).reverse()] };
  }

  const edges = waterIndex(water) ?? createWaterIndex(water);
  // Water union rings hide the river channel where it enters a lake.
  // buildSite stores the original river strips after the coastal bodies.
  const rivers = input.rivers?.length ? site.water.slice(input.coastlineGeometry?.length || 1) : [];
  const riverEdges = createWaterIndex(rivers);
  const limit = site.surveyRadiusM ?? Infinity;
  const clear = (poly: Point[]) => {
    if (poly.some((p) => p.length >= limit)) return false;
    // The closing edge lies exactly on the shore. Check the rest against
    // dry intervals and also catch small islands entirely inside the work.
    for (let i = 1; i < poly.length; i++) if (drySegments(poly[i - 1], poly[i], water).length) return false;
    if (edges.query(boundsOfPoints(poly)).some(({ a }) => pointInPolygon(a, poly))) return false;
    if (
      riverEdges.query(boundsOfPoints(poly, 4)).some(({ a, b }) => obstructs(poly, a, b, 4)) ||
      rivers.some((ring) => pointInPolygon(poly[0], ring))
    )
      return false;
    if (links.some((l) => obstructs(poly, l.a, l.b, l.bridge ? 3.5 : 2.5))) return false;
    return quays.every(
      ({ quay, piers, basin }) =>
        !obstructs(poly, ...quay, 3) &&
        !obstructs(poly, basin.centre, basin.centre, basin.radius + 3) &&
        piers.every(([a, b]) => !obstructs(poly, a, b, 10)),
    );
  };

  function passage(arms: Arm[], { a, b, radius }: Clearance) {
    return (
      b.length + radius < limit &&
      !inOutflow(site, b, radius) &&
      inWater(b, water) &&
      !edges.query(boundsOfPoints([a, b], radius)).some((e) => near(a, b, e.a, e.b, radius)) &&
      !arms.some((arm) => obstructs(arm.polygon, a, b, radius)) &&
      !links.some((l) => near(a, b, l.a, l.b, radius + 3.5)) &&
      !quays.some((q) =>
        q.piers.some(([c, d]) => {
          // Boats lie alongside the shafts and stop short of the pier caps.
          return (
            near(a, b, c, d, radius + 4.8) ||
            near(a, b, c, d.add(c.subtract(d).norm(Math.min(4, Point.distance(c, d)))), radius + 9)
          );
        }),
      )
    );
  }

  // Build fishing pontoons only after reserving a continuous fairway from
  // each cargo berth. The deck is two metres wide and boats tie stern first.
  function shelter(arms: Arm[], entrance: [Point, Point], fairway: Clearance[]): Shelter {
    if (input?.fishing === false || input?.fishing === 'beach') return { arms, entrance, fishing: [] };
    const face = fishingRows(site, water, quays, links, arms, fairway, riverEdges);
    for (const { axis, polygon } of arms) {
      // The inner outline follows the pier head, neck and working apron.
      // Keep the chamfered corners clear for sight lines around the bends.
      const inward = axis[3].subtract(axis[2]).norm();
      const [base, apron, neck, bend, corner, head] = polygon.slice().reverse();
      face(corner, head, main.inland);
      face(base, apron, inward);
      face(neck, bend, inward);
    }
    return { arms, entrance, fishing: face.rows };
  }

  const upstream = riverSide(site, main.shore, along);
  const ordered = [...quays].sort((a, b) => x(a.shore) - x(b.shore));
  for (let count = ordered.length; count > 1; count--)
    for (let start = 0; start + count <= ordered.length; start++) {
      const docks = ordered.slice(start, start + count);
      // A closely sampled shore may only admit a narrower working quay.
      // Keep the same fairway, approach and arm lengths in that case.
      const lo = x(docks[0].quay[0]) - 56,
        hi = x(docks[count - 1].quay[1]) + 56;
      const scale = root(lo) && root(hi) ? 1 : 0.7;
      const left = root(lo, scale),
        right = root(hi, scale);
      if (!left || !right || right.u - left.u < 144) continue;
      const span = right.u - left.u;
      const depth = Math.max(
        ...docks.map(({ basin }) => y(basin.centre) + basin.radius),
        left.v + 60,
        right.v + 60,
      );
      const gap = Math.min(62, 30 + span * 0.08);
      for (const extension of [Math.min(100, span * 0.24), 42]) {
        const inner = depth + extension,
          outer = inner + gap * 0.65;
        const channel = left.u + span * (upstream > 0 ? 0.39 : 0.61);
        const arms = [
          arm(left, 1, channel - gap / 2, upstream > 0 ? inner : outer, scale),
          arm(right, -1, channel + gap / 2, upstream > 0 ? outer : inner, scale),
        ];
        if (!arms.every(({ polygon }) => clear(polygon))) continue;
        // Reserve a 24 m fairway from every turning circle, through the
        // staggered entrance and into open water beyond the longer arm.
        const approach = at(channel, inner - 32);
        const fairway = [{ a: approach, b: at(channel, outer + 40), radius: 12 }];
        for (const { basin } of docks) {
          const turn = at(x(basin.centre), inner - 32);
          fairway.push({ a: basin.centre, b: turn, radius: 12 }, { a: turn, b: approach, radius: 12 });
        }
        if (!fairway.every((route) => passage(arms, route))) continue;
        return shelter(arms, [arms[0].axis[3], arms[1].axis[3]], fairway);
      }
    }

  // A single landing needs just one dog-leg mole. Leave the opposite
  // flank open and check the side approach around the end of the wall.
  const { centre, radius } = main.basin;
  const scale = input.harbourSize === 'large' ? 0.62 : 0.39;
  // Root the arm on the river side, leaving the entrance downstream
  // of its shelter. If it cannot fit, try another berth along the shore.
  for (const side of upstream ? [-upstream] : [1, -1]) {
    const base = root(-side * (radius + 60 * scale), scale);
    if (!base || side * -base.u < radius + 20 * scale) continue;
    const head = side * (radius + 16 * scale);
    const end = y(centre) + radius + 48 * scale;
    if (end - base.v < 80 * scale) continue;
    const mole = arm(base, side, head, end, scale);
    if (!clear(mole.polygon)) continue;
    const turn = at(head + side * 54 * scale, y(centre));
    const width = Math.min(radius * 0.5, 12);
    const fairway = [
      { a: centre, b: turn, radius: width },
      { a: turn, b: turn.add(out.scale(end - y(centre) + 40 * scale)), radius: width },
    ];
    if (!fairway.every((route) => passage([mole], route))) continue;
    return shelter([mole], [mole.axis[3], at(head, y(centre))], fairway);
  }
}

// Both dock walls and offshore moles offer protected moorings. At a
// dock the first 1.5 metres join the masonry edge at the waterline.
export function fishingRows(
  site: Site,
  water: Point[][],
  quays: Harbour[],
  links: Link[],
  arms: Arm[],
  fairway: Clearance[],
  riverEdges: ReturnType<typeof createWaterIndex>,
  dock = false,
) {
  const edges = waterIndex(water) ?? createWaterIndex(water);
  const limit = site.surveyRadiusM ?? Infinity;
  const fishing: Pontoon[] = [];
  const random = new SeededRandom(site.population);
  const reserved = [...fairway];
  for (const { quay, piers, basin } of quays) {
    reserved.push({ a: basin.centre, b: basin.centre, radius: basin.radius + 2 });
    reserved.push({ a: quay[0], b: quay[1], radius: 5 });
    for (const [a, b] of piers) reserved.push({ a, b, radius: 12 });
  }
  for (const { a, b, bridge } of links) reserved.push({ a, b, radius: bridge ? 3.5 : 2.5 });

  function room(a: Point, b: Point, wallStart = a) {
    const pad = 1.4;
    const bounds = boundsOfPoints([a, b], pad);
    return (
      Math.max(a.length, b.length) + pad < limit &&
      !edges.query(bounds).some((e) => near(a, b, e.a, e.b, pad)) &&
      !riverEdges.query(boundsOfPoints([a, b], pad + 4)).some((e) => near(a, b, e.a, e.b, pad + 4)) &&
      !arms.some((arm) => obstructs(arm.polygon, wallStart, b, pad)) &&
      !reserved.some((e) => near(a, b, e.a, e.b, pad + e.radius))
    );
  }

  function row(a: Point, direction: Point) {
    const boats: Pontoon['boats'] = [];
    const across = direction.rotate90();
    // Start the arm clearance test beyond the gangway attachment.
    const start = a.add(direction.scale(1.5));
    const attachment = dock ? start : a;
    const length = random.int(44, 59);
    let b = start;
    for (let d = 3.6; d < length; d += 3.35) {
      const station = a.add(direction.scale(d));
      const tip = station.add(direction.scale(1.7));
      if (!room(attachment, tip, start)) break;
      for (const side of [-1, 1]) {
        if (random.bool(0.11)) continue;
        const stern = station.add(across.scale(side * 1.55));
        const bow = stern.add(across.scale(side * (6 + 4 * random.float())));
        // Leave space to motor out of the berth beyond each bow.
        if (!room(station, bow.add(across.scale(side * 4)))) continue;
        boats.push([stern, bow]);
        b = tip;
      }
    }
    if (boats.length < 3) return;
    fishing.push({ a, b, boats });
    // Allow for the full length of the longest boat on each side and a
    // shared lane between adjacent rows even where slips are vacant.
    reserved.push({ a, b, radius: 17 });
  }

  function face(from: Point, to: Point, direction: Point) {
    const count = Math.floor((Point.distance(from, to) + 10) / 36);
    for (let i = 0; i < count; i++) row(from.add(to.subtract(from).scale((i + 0.5) / count)), direction);
  }

  return Object.assign(face, { rows: fishing });
}
