import { compoundGlyph, specialBurgGroup, type SpecialBurgGroup } from '../input/burg-group.js';
import { Point } from '../types/point.js';
import { boundsOfPoints, createBoundsIndex } from '../geom/bounds.js';
import { pointInPolygon } from '../geom/point-in-polygon.js';
import { intersectLines } from '../geom/geom-utils.js';
import { nearestOnSegment } from '../generator/city-frontage.js';
import { inWater, type createWaterIndex } from '../generator/water-index.js';
import type { Site } from '../village/types.js';
import type { Segment } from './street-walls.js';
import type { Link } from './template-plan.js';
import type { Harbour } from './template-harbour.js';
import type { DevelopmentProfile } from './development.js';
import type { Block } from './street-plan.js';

// Painted extents in metres. The city kit's 64-unit viewBox spans 16 m.
// Keep these few measurements here so planning doesn't load the SVG catalogue.
const sizes = {
  fort: [36, 36],
  monastery: [33, 33],
  caravanserai: [37, 37],
  trading_post: [25, 24],
  chapel: [7.19, 13.69],
  church: [12.19, 14.19],
  cathedral: [42.57, 45.57],
  'temple-hall': [12.19, 14.19],
  inn: [15.19, 15.16],
  workshop: [12.13, 12.09],
  warehouse: [13.06, 14.06],
  guildhall: [14.13, 12.06],
  bathhouse: [12.13, 12.09],
  'market-hall': [15.16, 10.13],
  'palace-hall': [15.19, 11.19],
  'castle-keep': [14.19, 14.19],
} as const;

// The study build resolves every planned slot against the current regional art.
const symbolFor = (kind: string) => {
  const group = specialBurgGroup(kind);
  return group ? compoundGlyph(group) : 'sm-city-' + kind;
};
export const streetLandmarkSymbols = Object.keys(sizes).map(symbolFor);
type Kind = keyof typeof sizes;
export type Estate = SpecialBurgGroup | 'castle-keep' | 'palace-hall' | 'cathedral';
export const LARGE_CITY = 40000;
export interface StreetLandmark {
  primary?: true;
  /** Street at the end of the gate approach. */
  access?: Point;
  compound?: 'castle-bailey' | 'palace-open' | 'palace-court';
  kind: Kind;
  symbol: string;
  centre: Point;
  /** Rotation in radians from +x. The entrance faces local +y. */
  angle: number;
  width: number;
  height: number;
  block: number;
}

type Request = {
  kind: Kind;
  focus: 'market' | 'gate' | 'quay' | 'district';
  index: number;
  count: number;
};

export function landmarkDemand(site: Site, { quays, shelter }: Streets, profile: DevelopmentProfile) {
  const { population: pop, flags, routes } = site;
  const requests: Request[] = [];
  function request(kind: Kind, focus: Request['focus'], count = 1) {
    for (let index = 0; index < count; index++) requests.push({ kind, focus, index, count });
  }
  // FMG controls the presence of each feature. Population selects its
  // form. The same requests drive both parcel reservation and infill.
  const estates: Estate[] = [];
  const group = site.group;
  if (group) {
    estates.push(group);
    request(group, group === 'caravanserai' ? 'gate' : 'market');
  }
  if (flags.citadel && group !== 'fort') {
    const seat = pop >= LARGE_CITY ? 'palace-hall' : 'castle-keep';
    if (pop >= 450) estates.push(seat);
    request(seat, 'market');
  }
  if (flags.temple && group !== 'monastery') {
    if (pop >= 10000) estates.push('cathedral');
    request(pop >= 10000 ? 'cathedral' : pop >= 900 ? 'temple-hall' : 'chapel', 'market');
    request('church', 'district', Math.floor(pop / 5200));
  }
  if (group !== 'caravanserai' && pop >= 180 && (routes.length || flags.trade || pop >= 450)) request('inn', 'gate');
  if (pop >= 400 && flags.port) request('warehouse', 'quay', quays.length);
  if (group !== 'trading_post' && (flags.trade || (flags.plaza && pop >= 750))) request('market-hall', 'market');
  if (flags.capital || pop >= 1500) request('guildhall', 'market');
  if (pop >= 3500) request('bathhouse', 'market');
  // Count only prominent coaching inns and craft yards in the finder.
  // Ordinary trades also live in the shop houses along residential rows.
  request('inn', 'district', Math.floor(pop / 20000));
  if (pop >= 400) request('workshop', 'district', 1 + Math.floor(pop / 12000));
  // Estimate displaced homes before growth. The final fit uses their
  // actual occupancy, with housing taking priority on constrained sites.
  const target = requests.reduce((total, r) => {
    if (r.focus === 'quay' && shelter?.yard) return total;
    const occupancy =
      r.focus === 'district' && pop > 30000 ? profile.edgeOccupancy + 1 : profile.centreOccupancy;
    // Broad frontages such as inns can displace four homes in each of two rows.
    // Narrow lots in the walled core can require five frontages per row.
    const lots = specialBurgGroup(r.kind) ? 16 : sizes[r.kind][0] >= 14 ? (flags.walls ? 10 : 8) : 6;
    return total + lots * occupancy;
  }, pop);
  return { requests, target, estates };
}

// In the landmark's local frame, the two box axes and the segment normal
// are the only possible separating axes. This catches narrow intrusions
// between corners, including the concave edges of bent street blocks.
export function reservation(centre: Point, u: Point, width: number, height: number) {
  function crosses(ax: number, ay: number, bx: number, by: number, pad: number) {
    const x = ax - centre.x,
      y = ay - centre.y,
      dx = bx - centre.x,
      dy = by - centre.y;
    const a = x * u.x + y * u.y,
      b = y * u.x - x * u.y;
    const c = dx * u.x + dy * u.y,
      d = dy * u.x - dx * u.y;
    const w = width / 2 + pad,
      h = height / 2 + pad;
    return (
      Math.min(a, c) <= w &&
      Math.max(a, c) >= -w &&
      Math.min(b, d) <= h &&
      Math.max(b, d) >= -h &&
      Math.abs(a * d - b * c) <= w * Math.abs(d - b) + h * Math.abs(c - a)
    );
  }
  function touches({ a, b }: Segment, pad: number) {
    return crosses(a.x, a.y, b.x, b.y, pad);
  }
  function inside(polygon: Point[]) {
    let a = polygon.at(-1)!;
    for (const b of polygon) {
      if (crosses(a.x, a.y, b.x, b.y, 0.55)) return false;
      a = b;
    }
    return pointInPolygon(centre, polygon);
  }
  function overlaps(lots: Float32Array, start: number) {
    let inside = true;
    for (let i = start, j = start + 6; i < start + 8; j = i, i += 2) {
      if (crosses(lots[j], lots[j + 1], lots[i], lots[i + 1], 0.75)) return true;
      if ((lots[i] - lots[j]) * (centre.y - lots[j + 1]) < (lots[i + 1] - lots[j + 1]) * (centre.x - lots[j]))
        inside = false;
    }
    return inside;
  }
  return { inside, overlaps, touches };
}

function middle(polygon: Point[]) {
  const p = new Point();
  for (const q of polygon) p.addEq(q);
  return p.scale(1 / polygon.length);
}

// The walls and approaches are still straight here. Only the search target
// uses these coordinates. Fit and clearance use the final bent geometry.
export function gateSites(links: Link[], walls: Segment[]) {
  const gates: Point[] = [];
  for (const { a, b } of links) {
    const d = b.subtract(a);
    for (const { a: p, b: q } of walls) {
      const t = intersectLines(a.x, a.y, d.x, d.y, p.x, p.y, q.x - p.x, q.y - p.y);
      if (t && t.x >= 0 && t.x <= 1 && t.y >= 0 && t.y <= 1) gates.push(a.add(d.scale(t.x)));
    }
  }
  return gates;
}

interface Streets {
  core: Point;
  links: Link[];
  quays: Harbour[];
  shelter?: { yard?: [Point, Point] };
  water: Point[][];
  edges: ReturnType<typeof createWaterIndex>;
}

const ROAD_CLEARANCE = 2.5;
const GATE_REACH = 4;

// Packed lanes are arranged as length-prefixed polylines. Only unpack
// segments close enough to connect to one of the four possible entrances.
function nearbyLanes(polygon: Point[], lanes: Float32Array) {
  const { min_x, min_y, max_x, max_y } = boundsOfPoints(polygon, GATE_REACH);
  const nearby = [];
  for (let k = 0; k < lanes.length;) {
    const n = lanes[k++];
    for (let j = 1; j < n; j++, k += 2) {
      const ax = lanes[k],
        bx = lanes[k + 2],
        ay = lanes[k + 1],
        by = lanes[k + 3];
      if (
        Math.max(ax, bx) < min_x ||
        Math.min(ax, bx) > max_x ||
        Math.max(ay, by) < min_y ||
        Math.min(ay, by) > max_y
      )
        continue;
      nearby.push({ a: new Point(ax, ay), b: new Point(bx, by) });
    }
    k += 2;
  }
  return nearby;
}

export function reserveLandmarks(
  requests: Request[],
  { core, links, quays, water, edges, shelter }: Streets,
  blocks: Block[],
  occupancies: number[],
  spare: number,
  walls: Segment[],
  gates: Point[],
  estateBlocks: Map<Estate, number>,
  lanes: Float32Array,
) {
  const landmarks: StreetLandmark[] = [];
  if (!requests.length || !blocks.length) return landmarks;
  const market = blocks.find((b) => b.kind === 'market');
  const centre = market ? middle(market.polygon) : core;
  const homes: { block: number; p: Point }[] = [];
  for (let block = 0; block < blocks.length; block++) {
    const b = blocks[block];
    // The inner huts face passages too narrow for a civic frontage.
    if (b.kind !== 'shanty' && b.lots.length) homes.push({ block, p: middle(b.polygon) });
  }

  const occupied = new Set<number>();
  const obstacles = walls.map((w) => ({
    bounds: boundsOfPoints([w.a, w.b]),
    value: { ...w, pad: 3.5, road: false },
  }));
  for (const link of links) {
    const line = link.course ?? [link.a, link.b];
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i];
      obstacles.push({ bounds: boundsOfPoints([a, b]), value: { a, b, pad: ROAD_CLEARANCE, road: true } });
    }
  }
  const obstaclesIndex = createBoundsIndex(obstacles);
  // The four original corners are evenly spaced in the sampled square.
  // Test the whole rotated site after bending, including the open court.
  // Face the gate towards a real lane or approach, favouring the square.
  for (const [kind, block] of estateBlocks) {
    const b = blocks[block],
      polygon = b.polygon;
    const position = middle(polygon);
    if (polygon.length % 4) continue;
    const sides = polygon.length / 4;
    const bounds = boundsOfPoints([position], 52);
    const barriers = obstaclesIndex.query(bounds);
    const streets = nearbyLanes(polygon, lanes);
    for (const line of barriers) if (line.road) streets.push(line);
    const choices = [];
    for (let i = 0; i < 4; i++) {
      const a = polygon.at(i * sides - 1)!,
        end = polygon[(i + 1) * sides - 1];
      const u = a.subtract(end).norm();
      const front = a.add(end).scale(0.5);
      let distance = Infinity,
        access: Point | undefined;
      for (const line of streets) {
        const p = nearestOnSegment(front, line.a, line.b);
        const d = Point.distance(p, front);
        if (d < distance && d <= GATE_REACH) {
          distance = d;
          access = p;
        }
      }
      if (!access) continue;
      const score = distance + Point.distance(front, centre) * 0.15;
      choices.push({ u, score, access });
    }
    choices.sort((a, b) => a.score - b.score);
    const banks = edges.query(bounds);
    if (inWater(position, water)) continue;
    // A cathedral has its own close, at up to three times the
    // authored scale. Even a constrained close keeps the church hierarchy.
    const cathedral = kind === 'cathedral';
    const group = specialBurgGroup(kind);
    const [w, h] = cathedral || group ? sizes[kind] : [64, 64];
    search: for (let height = h; height >= (group ? 16 : 26); height -= 2) {
      const width = cathedral || group ? (height * w) / h : height;
      for (const { u, access } of choices) {
        const box = reservation(position, u, width, height);
        if (
          !box.inside(polygon) ||
          barriers.some((s) => box.touches(s, s.pad)) ||
          banks.some((s) => box.touches(s, 1))
        )
          continue;
        const compound = cathedral || group
          ? undefined
          : kind === 'castle-keep'
            ? 'castle-bailey'
            : width >= 44
              ? 'palace-court'
              : 'palace-open';
        landmarks.push({
          kind,
          ...(group ? { primary: true as const } : {}),
          compound,
          access,
          symbol: symbolFor(kind),
          centre: position,
          angle: u.atan(),
          width,
          height,
          block,
        });
        b.kind = 'homes';
        break search;
      }
    }
  }
  // Excavated ports already reserve a working yard behind the quay road.
  // Place a real warehouse on each frontage, without displacing residents.
  const yard = shelter?.yard;
  const allocated = new Set<number>();
  if (yard) {
    const [width, height] = sizes.warehouse;
    for (const r of requests) {
      if (r.focus !== 'quay') continue;
      const { landing, inland } = quays[r.index];
      const position = nearestOnSegment(landing, ...yard);
      const u = inland.rotate90();
      const box = reservation(position, u, width, height);
      const bounds = boundsOfPoints([position], 16);
      if (
        Point.distance(position, yard[0]) < 10 ||
        Point.distance(position, yard[1]) < 10 ||
        obstaclesIndex.query(bounds).some((s) => box.touches(s, s.pad)) ||
        edges.query(bounds).some((s) => box.touches(s, 1)) ||
        inWater(position, water)
      )
        continue;
      const polygon = [
        [-9, -9],
        [9, -9],
        [9, 9],
        [-9, 9],
      ].map(([x, y]) => position.add(u.scale(x)).add(u.rotate90().scale(y)));
      const block = blocks.length;
      blocks.push({
        polygon,
        fortified: false,
        seed: r.index,
        openness: 0,
        lots: new Float32Array(0),
        kind: 'homes',
      });
      occupancies.push(0);
      landmarks.push({
        kind: 'warehouse',
        symbol: symbolFor('warehouse'),
        block,
        centre: position,
        width,
        height,
        angle: u.atan(),
      });
      occupied.add(block);
      allocated.add(r.index);
    }
  }
  if (!homes.length || spare <= 0) return landmarks;
  const approaches = links.filter((l) => l.bearingDeg != null || l.inferred);
  // The outermost inhabited block along the route is the entrance in an open town.
  if (!gates.length)
    for (const road of approaches) {
      const u = road.b.subtract(road.a).norm();
      const v = u.rotate90();
      let best = 0,
        gate = core;
      for (const { p } of homes) {
        const d = p.subtract(core);
        const score = d.dot(u) - 2 * Math.abs(d.dot(v));
        if (score > best) {
          gate = core.add(u.scale(d.dot(u)));
          best = score;
        }
      }
      gates.push(gate);
    }
  // A city without surveyed approaches can still have municipal bridges
  // or a road to the wharves. Prefer a bridge approach to an ordinary street.
  if (!gates.length && links.length) gates.push(links.find((l) => l.bridge)?.a ?? links[0].b);
  function place(kind: Kind, search: typeof homes, aim: Point, reach = Infinity, scale = 1) {
    const nearby = search.filter(({ block, p }) => !occupied.has(block) && Point.distance(p, aim) < reach);
    nearby.sort((a, b) => Point.distance(a.p, aim) - Point.distance(b.p, aim));
    for (const { block } of nearby.slice(0, 18)) {
      const { polygon, lots } = blocks[block];
      const width = sizes[kind][0] * scale,
        height = sizes[kind][1] * scale;
      const fronts = [];
      for (let i = 0; i < lots.length; i += 8) {
        const a = new Point(lots[i], lots[i + 1]),
          b = new Point(lots[i + 2], lots[i + 3]);
        const u = a.subtract(b).norm(),
          front = a.add(b).scale(0.5);
        const score = Point.distance(front, aim);
        fronts.push({ front, u, score });
      }
      fronts.sort((a, b) => a.score - b.score);
      for (const { front, u } of fronts) {
        const position = front.subtract(u.rotate90().scale(height / 2 + 1));
        if (kind === 'warehouse' && Point.distance(position, aim) >= 100) continue;
        const box = reservation(position, u, width, height);
        if (!box.inside(polygon)) continue;
        const bounds = boundsOfPoints([position], Math.max(16, Math.hypot(width, height) / 2 + 4));
        if (obstaclesIndex.query(bounds).some((s) => box.touches(s, s.pad))) continue;
        if (edges.query(bounds).some((s) => box.touches(s, 1)) || inWater(position, water)) continue;
        const displaced = new Set<number>();
        for (let i = 0; i < lots.length; i += 8) if (box.overlaps(lots, i)) displaced.add(i);
        const cost = displaced.size * occupancies[block];
        if (cost > spare) continue;
        spare -= cost;
        let used = 0;
        for (let i = 0; i < lots.length; i += 8) {
          if (displaced.has(i)) continue;
          lots.copyWithin(used, i, i + 8);
          used += 8;
        }
        blocks[block].lots = lots.subarray(0, used);
        occupied.add(block);
        landmarks.push({
          kind,
          ...(specialBurgGroup(kind) ? { primary: true as const } : {}),
          symbol: symbolFor(kind),
          block,
          centre: position,
          width,
          height,
          angle: u.atan(),
        });
        return true;
      }
    }
    return false;
  }

  for (const r of requests) {
    if (r.focus === 'quay' && allocated.has(r.index)) continue;
    if ((r.focus === 'market' || specialBurgGroup(r.kind)) && landmarks.some((l) => l.kind === r.kind)) continue;
    // No room for a cathedral close. A parish church can still serve the
    // centre without pretending a house-sized cathedral fits on the lot.
    const kind = r.kind === 'cathedral' ? 'church' : r.kind;
    let target = centre;
    let candidates = homes;
    if (r.focus === 'district') {
      // Blocks are in growth order. Search a bounded neighbourhood per
      // district rather than rescoring the whole city for every building.
      const index = Math.floor((homes.length * (r.index + 0.5)) / r.count);
      candidates = homes.slice(Math.max(0, index - 5), index + 6);
      target = homes[index].p;
    } else if (r.focus === 'market') {
      candidates = homes.slice(0, 48);
    } else if (r.focus === 'quay') {
      target = quays[r.index].landing;
    } else if (gates.length) {
      target = gates[0];
    }
    if (place(kind, candidates, target, r.focus === 'quay' ? 90 : r.focus === 'gate' ? 110 : Infinity))
      continue;
    if (specialBurgGroup(kind)) {
      for (const scale of [.85, .7, .55, .45, .35, .3]) if (place(kind, homes, target, Infinity, scale)) break;
      continue;
    }
    // Another entrance can have occupied frontages when the first opens
    // onto unbuilt land or crosses a river.
    if (r.focus === 'gate' && gates.slice(1).some((gate) => place(kind, homes, gate, 110))) continue;
    // Constrained frontages may only accommodate a smaller building.
    // Keep its proportions, street access and the same clearance tests.
    if (r.focus === 'quay' || kind === 'inn' || kind === 'workshop') {
      // Growth order can put all eleven candidates on the same narrow
      // street. Include adjacent streets on the compact frontage retry.
      if (r.focus === 'district') candidates = homes.filter(({ p }) => Point.distance(p, target) < 120);
      const reach = r.focus === 'quay' ? 115 : kind === 'inn' ? 110 : Infinity;
      for (const scale of [0.9, 0.8]) if (place(kind, candidates, target, reach, scale)) break;
    }
    // A small keep or chapel can share a short frontage in a hamlet.
    if (kind === 'chapel' || kind === 'castle-keep')
      for (const scale of [0.8, 0.6, 0.45]) if (place(kind, candidates, target, Infinity, scale)) break;
  }
  // Thin the newest rows first. Keep inhabited streets instead of
  // emptying entire blocks when fewer lots were needed than expected.
  for (const keep of [1, 0]) {
    for (let i = blocks.length - 1; i >= 0 && spare > 0; i--) {
      const b = blocks[i];
      if (!b.lots.length) continue;
      const n = Math.min(keep ? 1 : Infinity, b.lots.length / 8 - keep, Math.floor(spare / occupancies[i]));
      if (n <= 0) continue;
      b.lots = b.lots.subarray(0, b.lots.length - 8 * n);
      if (!b.lots.length && !occupied.has(i)) b.kind = 'park';
      spare -= n * occupancies[i];
    }
  }
  return landmarks;
}
