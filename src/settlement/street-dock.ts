import { inOutflow, riverSide } from './street-mouths.js';
import { Point } from '../types/point.js';
import type { Site } from '../village/types.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { portBody, type Harbour } from './template-harbour.js';
import type { Link } from './template-plan.js';
import { near, fishingRows, obstructs, type Clearance, type Shelter } from './street-basin.js';
import { boundsOfPoints } from '../geom/bounds.js';
import { createWaterIndex, indexOwnedWater, inWater, waterIndex } from '../generator/water-index.js';
import { drySegments, nearestOnSegment } from '../generator/city-frontage.js';

// Splice a single entrance into the exposed bank beside the original landing.
// Walk the ring so a nearby headland or the far side of a river cannot be
// mistaken for the continuation of the chosen shoreline.
// At freight scale the mouth is 56 m wide at the coast
// and narrows to 44 m between the stone piers.
const offset = 24;
function mouth(
  ring: Point[], start: number, side: number, main: Harbour, scale: number, owns: (p: Point) => boolean,
) {
  const at = (i: number) => ring[(start + side * i + ring.length) % ring.length];
  const along = main.inland.rotate90().scale(side);
  const u = (p: Point) => p.subtract(main.shore).dot(along);
  const ends: Point[] = [];
  let first = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = at(i),
      b = at(i + 1);
    const span = u(b) - u(a);
    if (span < 0.85 * Point.distance(a, b) || span < 1e-7 || !owns(a.add(b).scale(0.5))) return;
    while (ends.length < 2) {
      const station = (offset + (ends.length ? 118 : 62)) * scale;
      if (u(b) < station) break;
      if (!ends.length) first = i;
      const p = a.add(b.subtract(a).scale((station - u(a)) / span));
      if (Math.abs(p.subtract(main.shore).dot(main.inland)) > 10) return;
      ends.push(p);
    }
    if (ends.length === 2) {
      const retained = Array.from({ length: ring.length + first - i }, (_, j) => at(i + 1 + j));
      return { near: ends[0], far: ends[1], retained };
    }
  }
}

// A generated coast can supply its own bank. Only a measured large
// port may alter surveyed water, retaining the existing FMG thresholds.
const freightPopulation = 10000;
export function dockTarget(site: Site, input?: AzgaarBurgInput) {
  if (!site.flags.port || !input?.port || input.harbourSize === 'small') return 0;
  if (site.syntheticCoast) {
    if (site.population < 2500) return 0;
    if (!input.harbourSize) return 1;
  } else if (!input.coastlineGeometry?.length || input.harbourSize !== 'large' ||
             site.population < freightPopulation) return 0;
  return Math.max(1, Math.min(4, Math.floor(site.population / 55000)));
}

// The old landing is a survey anchor. Once the basin is cut, carts should
// enter the quay road at the closest accessible inland corner. Keep a bridge
// on its original alignment and avoid narrow forks at either end.
function dockJunction(
  core: Point,
  corners: Point[],
  streets: Link[],
  edges: ReturnType<typeof createWaterIndex>,
  yard: [Point, Point] | undefined,
) {
  const acute = Math.cos((20 * Math.PI) / 180);
  corners.sort((a, b) => Point.distance(core, a) - Point.distance(core, b));
  return corners.find((p) => {
    if (yard && near(core, p, ...yard, 19)) return false;
    if (edges.query(boundsOfPoints([core, p], 5)).some((e) => near(core, p, e.a, e.b, 5))) return false;
    const direction = p.subtract(core).norm();
    return !streets.some(({ a, b }) => {
      if (a === core || b === core) return (a === core ? b : a).subtract(core).norm().dot(direction) > acute;
      if (a === p || b === p) return (a === p ? b : a).subtract(p).norm().dot(direction) < -acute;
      return near(core, p, a, b, 6);
    });
  });
}

/** Excavate on land only where a large working port has enough room for
 * both a sheltered dock and a perimeter road. Keep the survey immutable. */
export function inlandDock(
  site: Site,
  input: AzgaarBurgInput | undefined,
  main: Harbour | undefined,
  water: Point[][],
  links: Link[],
  core: Point,
  reserveRadius: number,
  target: number,
) {
  if (!target || !main || main.kind === 'river' || !input) return;
  // Exclude the artificial closing edges of a generated ocean and unrelated rivers.
  const body = portBody(site, input);
  if (!body || body.kind !== main.kind) return;
  // Use smaller craft and a single working quay for a market town. Leave
  // room for a two-way road, but omit the freight warehouse reservation.
  const scale = site.population < freightPopulation || input.harbourSize !== 'large' ? 0.55 : 1;
  const edges = waterIndex(water) ?? createWaterIndex(water);
  const edge = edges
    .query(boundsOfPoints([main.shore], 0.001))
    .find((e) => Point.distance(main.shore, nearestOnSegment(main.shore, e.a, e.b)) < 1e-5);
  if (!edge) return;
  const ring = water[edge.ring];
  const limit = site.surveyRadiusM ?? Infinity;
  const upstream = riverSide(site, main.shore, main.inland.rotate90());
  for (const side of upstream ? [-upstream] : [-1, 1]) {
    const cut = mouth(ring, ring.indexOf(side === 1 ? edge.a : edge.b), side, main, scale, body.owns);
    if (!cut) continue;
    const u = main.inland.rotate90().scale(side),
      v = main.inland;
    const at = (x: number, y: number) => main.shore.add(u.scale((x + offset) * scale)).add(v.scale(y * scale));
    for (let count = target; count >= Math.min(2, target); count--) {
      const width = 168 + count * 88,
        front = 54,
        back = front + 134 + count * 19;
      // The basin flares out from a narrow throat, with chamfers at the
      // inland corners. The outer strip is wide enough for warehouses.
      const dock = [
        cut.near,
        at(68, front + 8),
        at(52, front + 30),
        at(52, back - 43),
        at(97, back),
        at(width - 55, back),
        at(width, back - 56),
        at(width, front + 30),
        at(width - 25, front),
        at(130, front),
        at(112, front - 12),
        cut.far,
      ];
      if (
        dock.some((p) => p.length + 24 >= limit) ||
        obstructs(dock, core, core, Math.max(42, reserveRadius)) ||
        links.some((l) => obstructs(dock, l.a, l.b, 14))
      )
        continue;
      // Require an uninterrupted dry site including the quay road. Also
      // catch an entire stream or pond inside the proposed excavation.
      const apron = [at(35, 22), at(width + 18, 22), at(width + 18, back + 18), at(35, back + 18)];
      if (
        inWater(apron[0], water) ||
        edges.query(boundsOfPoints(apron, 4)).some((e) => obstructs(apron, e.a, e.b, 4))
      )
        continue;
      // Verify both sides of the cut down to the original coast. A river
      // mouth or a second channel must never be absorbed by the dock.
      if (
        [0, 10].some((i) => {
          const dry = drySegments(dock[i], dock[i + 1], water);
          return (
            dry.length !== 1 ||
            Point.distance(dock[i], dry[0][0]) > 1e-5 ||
            Point.distance(dock[i + 1], dry[0][1]) > 1e-5
          );
        })
      )
        continue;
      const yard: [Point, Point] | undefined = scale === 1 ? [at(137, 23), at(width - 32, 23)] : undefined;
      if (
        yard &&
        (links.some((l) => near(...yard, l.a, l.b, 19)) ||
          edges.query(boundsOfPoints(yard, 16)).some((e) => near(...yard, e.a, e.b, 16)))
      )
        continue;
      const outline = [...dock, ...cut.retained];
      if (side < 0) outline.reverse();
      const effective = indexOwnedWater(water.map((r, j) => (j === edge.ring ? outline : r)));
      const index = waterIndex(effective) ?? createWaterIndex(effective);
      // A clear fairway (24 m at freight scale) must lead to every turning
      // circle, with room for the bow to swing clear of the end of each pier.
      const lane = at(90, front + 92),
        offshore = at(90, -58);
      const fairway: Clearance[] = [
        { a: offshore, b: lane, radius: 12 * scale },
        { a: lane, b: at(width - 75, front + 92), radius: 12 * scale },
      ];
      if (
        !inWater(offshore, water) || inOutflow(site, offshore, 12 * scale) ||
        fairway.some(
          ({ a, b, radius }) =>
            Math.max(a.length, b.length) + radius > limit ||
            index.query(boundsOfPoints([a, b], radius)).some((e) => near(a, b, e.a, e.b, radius)) ||
            links.some((l) => near(a, b, l.a, l.b, radius + 4)),
        )
      )
        continue;
      // The four corners around the inland face are potential junctions.
      const quays: Harbour[] = [];
      const corners = [
        at(40, back - 38),
        at(92, back + 11),
        at(width - 50, back + 11),
        at(width + 11, back - 51),
      ];
      const road = [at(40, 32), ...corners, at(width + 11, front + 25), at(width - 19, front - 14)];
      const inland = v.scale(-1),
        along = inland.rotate90();
      for (let i = 0; i < count; i++) {
        const x = width - 76 - i * 88;
        const shore = at(x, front),
          landing = at(x, front - 14);
        const pierCount = scale === 1 ? [4, 2, 4, 3][i] : 2;
        const piers = Array.from({ length: pierCount }, (_, k): [Point, Point] => {
          const a = shore.add(along.scale(32 * scale * ((2 * k + 1) / pierCount - 1)));
          return [a, a.add(v.scale([35, 24, 31, 27][i] * scale))];
        });
        quays.push({
          kind: main.kind,
          shore,
          landing,
          inland,
          piers,
          quay: [shore.subtract(along.scale(32 * scale)), shore.add(along.scale(32 * scale))],
          basin: { centre: at(x, front + 66), radius: 28 * scale },
        });
        road.push(landing);
      }
      // Moving the cut away from the river must not strand the actual
      // landing beyond the reach of the town's streets.
      if (upstream && Point.distance(core, quays[0].landing) > Math.sqrt(site.population) * 3.55) continue;
      // Only a freight yard needs the service road past the final landing.
      if (yard) road.push(at(128, front - 14));
      const access = road.slice(1).map((b, i) => ({ a: road[i], b }));
      const approach = links.find(
        (l) => l.a === core && l.b === main.landing && !l.bridge && l.bearingDeg == null,
      );
      const junction =
        approach && dockJunction(core, corners, links.filter((l) => l !== approach).concat(access), index, yard);
      if (!junction) access.unshift({ a: main.landing, b: road[0] });
      if (
        access.some(({ a, b }) => {
          const dry = drySegments(a, b, effective);
          return dry.length !== 1 || dry[0][0] !== a || dry[0][1] !== b;
        })
      )
        continue;
      if (approach && junction) approach.b = junction;
      const riverEdges = createWaterIndex(site.water.slice(body.coastRingCount));
      const face = fishingRows(site, effective, quays, [...links, ...access], [], fairway, riverEdges, true);
      for (let i = 2; input.fishing !== false && input.fishing !== 'beach' && i < 7; i++) {
        const a = dock[i],
          b = dock[i + 1];
        face(a, b, b.subtract(a).rotate90().norm(side));
      }
      const shelter: Shelter = {
        dock,
        yard,
        approach: junction ?? main.landing,
        entrance: [cut.near, cut.far],
        arms: [],
        fishing: face.rows,
      };
      return { water: effective, edges: index, quays, access, shelter };
    }
  }
}
