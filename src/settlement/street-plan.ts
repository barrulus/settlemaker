import { resolveWallType } from '../input/wall-type.js';
import { shapeMouths } from './street-mouths.js';
import { streetHenge, wantsHenge } from './street-henge.js';
import { streetJetties } from './fishing-jetties.js';
import { Point } from '../types/point.js';
import { SeededRandom } from '../utils/random.js';
import { classRank, isRoadClass, laneWidth } from '../village/route-class.js';
import type { Site, SiteRoute } from '../village/types.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { resolveSettlementEngine } from '../input/settlement-engine.js';
import { resolveDevelopment, residentialCapacity, type DevelopmentOptions } from './development.js';
import { inWater } from '../generator/water-index.js';
import { drySegments, nearestOnSegment } from '../generator/city-frontage.js';
import { oldTown, oldTownRadius, gateApproach } from './old-town.js';
import { sharedLanes, joinLanes } from './street-lanes.js';
import { boundsOfPoints, overlapsBounds } from '../geom/bounds.js';
import { MAX_BRIDGE_SPAN, prepareApproaches, type Link } from './template-plan.js';
import { HAMLET_PORT_LIMIT, portBody, oppositeRiverBank } from './template-harbour.js';
import { streetScale, urbanDensity } from './street-scale.js';
import { streetLots } from './street-lots.js';
import { assembleCore } from './street-core.js';
import { inlandDock, dockTarget } from './street-dock.js';
import { streetBasin, obstructs, near as nearSegment } from './street-basin.js';
import { bendStreets } from './street-bends.js';
import { gateSites, landmarkDemand, LARGE_CITY, reserveLandmarks, type Estate } from './street-landmarks.js';
import { streetWalls } from './street-walls.js';

export interface Block {
  polygon: Point[];
  fortified: boolean;
  courtWings?: number;
  seed: number;
  openness: number;
  lots: Float32Array;
  kind: 'market' | 'homes' | 'park' | 'shanty';
}
const unit = (a: number) => new Point(Math.cos(a), Math.sin(a));
const roadSide = 1.45;
const shantyShare = 0.08;
const edgeTolerance = 1e-8; // metres
const dist = Point.distance;
const average = (poly: Point[]) => {
  const p = new Point();
  for (const a of poly) p.addEq(a);
  return p.scale(1 / poly.length);
};
// Keep the half of a convex plot with n dot x <= d. Unchanged vertices
// stay shared until the final street setback.
function cut(poly: Point[], n: Point, d: number) {
  const out: Point[] = [];
  if (!poly.length) return out;
  let a = poly[poly.length - 1],
    h = a.dot(n) - d;
  for (const b of poly) {
    const k = b.dot(n) - d;
    if (h > 0 !== k > 0) {
      const f = h / (h - k);
      out.push(new Point(a.x + f * (b.x - a.x), a.y + f * (b.y - a.y)));
    }
    if (k <= 0) out.push(b);
    h = k;
    a = b;
  }
  return out;
}
function inset(poly: Point[], gap: number) {
  let out = poly;
  let a = poly[poly.length - 1];
  for (const b of poly) {
    const n = a.subtract(b).rotate90();
    if (n.length > 1e-6) out = cut(out, n, n.dot(a) - gap * n.length);
    a = b;
  }
  return out;
}
function extent(poly: Point[], n: Point) {
  let lo = Infinity,
    hi = -Infinity;
  for (const p of poly) {
    const v = p.dot(n);
    lo = Math.min(v, lo);
    hi = Math.max(v, hi);
  }
  return { lo, hi, span: hi - lo };
}
function area(poly: Point[]) {
  let sum = 0;
  let a = poly[poly.length - 1];
  for (const b of poly) {
    sum += a.x * b.y - a.y * b.x;
    a = b;
  }
  return sum * 0.5;
}

// Split only where a real finite segment encounters a plot. This keeps
// short streets from cutting a swathe through the rest of town.
function reserve(pieces: Point[][], a: Point, b: Point, width: number) {
  const axis = b.subtract(a);
  if (axis.length < 1e-6) return pieces;
  axis.normalize();
  const n = axis.rotate90(),
    k = a.dot(n),
    start = a.dot(axis) - width,
    end = b.dot(axis) + width;
  const out: Point[][] = [];
  for (const p of pieces) {
    const { lo, hi } = extent(p, n);
    // A continuation or right-angle turn can meet the existing setback
    // exactly. Ignore roundoff along both axes to avoid cutting it twice.
    if (hi <= k - width + edgeTolerance || lo >= k + width - edgeTolerance) {
      out.push(p);
      continue;
    }
    const interval = extent(p, axis);
    if (interval.hi <= start + edgeTolerance || interval.lo >= end - edgeTolerance) {
      out.push(p);
      continue;
    }
    const left = cut(p, n, k - width),
      right = cut(p, n.scale(-1), -k - width);
    if (area(left) > 65) out.push(left);
    if (area(right) > 65) out.push(right);
  }
  return out;
}

// Local perpendicular bisectors define irregular fields with identical
// boundaries on both sides. The closest sample is at most sqrt(2)*.9
// steps away, so bisectors beyond 2.55 steps cannot touch the field.
function fields(core: Point, heading: number, step: number, seed: number) {
  const u = unit(heading).scale(step),
    v = u.rotate90();
  const cache = new Map<number, Point>();
  function sample(i: number, j: number) {
    const key = i + j * 65536;
    let p = cache.get(key);
    if (!p) {
      const random = new SeededRandom(seed + key);
      p = core.add(u.scale(i + 0.8 * (random.float() - 0.5))).add(v.scale(j + 0.8 * (random.float() - 0.5)));
      cache.set(key, p);
    }
    return p;
  }
  return (i: number, j: number) => {
    const p = sample(i, j),
      r = step * 2;
    let poly = [
      new Point(p.x - r, p.y - r),
      new Point(p.x + r, p.y - r),
      new Point(p.x + r, p.y + r),
      new Point(p.x - r, p.y + r),
    ];
    for (let x = i - 3; x <= i + 3; x++)
      for (let y = j - 3; y <= j + 3; y++) {
        if (x === i && y === j) continue;
        const q = sample(x, y),
          n = q.subtract(p);
        if (n.dot(n) < 6.5 * step * step) poly = cut(poly, n, n.dot(q.add(p)) * 0.5);
      }
    return poly;
  };
}

// A street usually continues for several blocks. Within each old field,
// align terraces to its longest frontage. Stagger cross-streets between
// adjacent runs, with shorter and less regular runs in the centre.
function subdivide(
  poly: Point[],
  rng: SeededRandom,
  dense: boolean,
  fortified: boolean,
  emit: (p: Point[]) => void,
) {
  let u = new Point();
  let a = poly[poly.length - 1];
  for (const b of poly) {
    const edge = b.subtract(a);
    // Keep the first equal frontage on rectangular estate offcuts. A
    // reversal would apply the seeded splits from the opposite end.
    if (edge.length > u.length + edgeTolerance) u = edge;
    a = b;
  }
  u.normalize();
  const n = u.rotate90(),
    cross = extent(poly, n);
  const rows = Math.max(
    1,
    Math.round(
      cross.span / (fortified ? 22 + rng.float() * 3 : dense ? 25 + rng.float() * 7 : 27 + rng.float() * 11),
    ),
  );
  const pitch = cross.span / rows;
  const centre = average(poly);
  let rest = poly;
  for (let row = 1; row <= rows; row++) {
    const normal = n.add(u.scale((rng.float() - 0.5) * (dense ? 0.19 : 0.1)));
    const d = cross.lo + pitch * (row + (rng.float() - 0.5) * 0.22) + centre.dot(normal.subtract(n));
    const strip = row === rows ? rest : cut(rest, normal, d);
    if (row < rows) rest = cut(rest, normal.scale(-1), -d);
    if (area(strip) < 90) continue;
    const along = extent(strip, u);
    const count = Math.max(
      1,
      Math.round(along.span / (dense ? 31 + rng.float() * 15 : 47 + rng.float() * 29)),
    );
    let tail = strip;
    for (let j = 1; j < count; j++) {
      const dir = u.add(n.scale((rng.float() - 0.5) * 0.5));
      const pos =
        along.lo +
        (along.span * (j + (rng.float() - 0.5) * 0.42)) / count +
        average(strip).dot(dir.subtract(u));
      emit(cut(tail, dir, pos));
      tail = cut(tail, dir.scale(-1), -pos);
    }
    emit(tail);
  }
}

// Reserve complete civic sites before terrace subdivision. A square fits
// a convex parcel if its centre clears each edge by the projection of
// the square's two half axes onto that edge normal.
interface Parcel {
  piece: Point[];
  fortified: boolean;
  develop: (poly: Point[], fortified: boolean, estate?: Estate) => void;
}

function reserveEstates(parcels: Parcel[], core: Point, kinds: Estate[], size: number) {
  const candidates = parcels
    .map((parcel) => {
      const { piece } = parcel;
      let u = new Point();
      for (let i = 0; i < piece.length; i++) {
        const side = piece[i].subtract(piece.at(i - 1)!);
        if (side.length > u.length + edgeTolerance) u = side;
      }
      u.normalize();
      const v = u.rotate90();
      for (let span = size; span >= 31; span -= 6) {
        let space = piece;
        for (let i = 0; i < piece.length && space.length; i++) {
          const p = piece[i],
            n = piece
              .at(i - 1)!
              .subtract(p)
              .rotate90();
          const margin = ((Math.abs(n.dot(u)) + Math.abs(n.dot(v))) * span) / 2;
          space = cut(space, n, p.dot(n) - margin);
        }
        if (area(space) <= 0) continue;
        const centre = average(space);
        const distance = dist(centre, core);
        if (distance < span * 0.65) continue;
        return {
          parcel,
          u,
          v,
          centre,
          span,
          score: distance - span * 3.5 + (span < size - 12 ? 45 : 0) - (parcel.fortified ? 180 : 0),
        };
      }
    })
    .filter((c) => !!c)
    .sort((a, b) => a.score - b.score);
  const selected = new Set<Parcel>();
  for (const [index, kind] of kinds.entries()) {
    const site = candidates[index];
    if (!site) break;
    const { parcel, u, v, centre, span } = site;
    selected.add(parcel);
    let plot = parcel.piece;
    for (const axis of [u, u.scale(-1), v, v.scale(-1)]) {
      const stop = centre.dot(axis) + span / 2;
      const rest = cut(plot, axis.scale(-1), -stop);
      if (area(rest) > 135) parcel.develop(rest, parcel.fortified);
      plot = cut(plot, axis, stop);
    }
    parcel.develop(plot, parcel.fortified, kind);
  }
  for (const p of parcels) if (!selected.has(p)) p.develop(p.piece, p.fortified);
}

// Keep the requested compass bearing on the outgoing road. The deck itself
// should cross the local channel, even when the road runs almost along it.
function turnAcrossRiver(network: ReturnType<typeof prepareApproaches>, road: Link) {
  if (!road.bridge || road.bearingDeg == null) return;
  const { edges, water, connect, harbour, limit, links } = network;
  const [near, far] = road.bridge;
  const direction = far.subtract(near).norm();
  const span = dist(near, far);

  function bankNormal(p: Point) {
    const bank = edges.query(boundsOfPoints([p], 0.01))
      .find(({ a, b }) => dist(p, nearestOnSegment(p, a, b)) < 0.01);
    if (!bank) return;
    const normal = bank.b.subtract(bank.a).rotate90().norm();
    return normal.dot(direction) < 0 ? normal.scale(-1) : normal;
  }
  const left = bankNormal(near), right = bankNormal(far);
  if (!left || !right) return;
  // Leave an approach within about 14 degrees of both bank normals alone.
  const originalAlignment = Math.min(left.dot(direction), right.dot(direction));
  if (originalAlignment > 0.97) return;

  // A road grazing a bend can enter and leave the same bank. Take it
  // around the bend on dry land instead of spanning the river lengthwise.
  if (left.dot(right) < 0) {
    const middle = near.add(far).scale(0.5);
    const inland = right.subtract(left).norm();
    for (const offset of [12, 24, 48]) {
      const bend = middle.add(inland.scale(offset));
      const beyond = bend.add(direction.scale(span / 2 + 40));
      if (bend.length >= limit || beyond.length >= limit) continue;
      const approach = connect(road.a, bend, harbour, true);
      const onward = connect(bend, beyond, harbour, true);
      if (!approach || approach.bridge || !onward || onward.bridge) continue;
      if (edges.query(boundsOfPoints([road.a, bend, beyond], 3)).some(({ a, b }) =>
        nearSegment(road.a, bend, a, b, 3) || nearSegment(bend, beyond, a, b, 3))) continue;
      return { approach, deck: undefined, onward };
    }
    return;
  }

  // Probe from inside the existing crossing. Recompute the normals at the
  // new landings on a bend, and keep a dry straight run behind each end.
  let best: { approach: Link; deck: Link; onward: Link; cost: number } | undefined;
  for (const fraction of [0.05, 0.25, 0.5, 0.75]) {
    const mid = near.add(far.subtract(near).scale(fraction));
    let cross = left.add(right).norm();
    for (let pass = 0; pass < 3; pass++) {
      const probe = cross.scale(span + 12);
      const start = drySegments(mid, mid.subtract(probe), water)[0]?.[0];
      const end = drySegments(mid, mid.add(probe), water)[0]?.[0];
      if (!start || !end) break;
      const u = bankNormal(start), v = bankNormal(end);
      if (!u || !v) break;
      const deckAxis = cross;
      cross = u.add(v).norm();
      const alignment = Math.min(u.dot(deckAxis), v.dot(deckAxis));
      const length = dist(start, end);
      if (alignment < 0.94 || alignment <= originalAlignment || length >= span || deckAxis.dot(direction) < 0.1)
        continue;
      const setback = Math.min(9, start.subtract(road.a).dot(deckAxis) - 1);
      if (setback < 4) continue;
      const entry = start.subtract(deckAxis.scale(setback)), exit = end.add(deckAxis.scale(9));
      const beyond = exit.add(direction.scale(40));
      if (entry.length >= limit || exit.length >= limit || beyond.length >= limit) continue;
      if (entry.subtract(road.a).dot(direction) < 3) continue;
      const cost = length + (1 - alignment) * span + dist(near, start) * 0.08;
      if (best && best.cost <= cost) continue;
      const approach = connect(road.a, entry, harbour, true);
      const deck = connect(entry, exit, harbour, true);
      const onward = connect(exit, beyond, harbour, true);
      if (!approach || approach.bridge || !deck?.bridge || !onward || onward.bridge) continue;
      if (links.some((l) => l !== road && l.bridge && nearSegment(entry, exit, ...l.bridge, 8))) continue;
      best = { approach, deck, onward, cost };
    }
  }
  return best;
}

function streetNetwork(
  site: Site,
  seed: number,
  input: AzgaarBurgInput | undefined,
  targetQuays: number,
  reserveRadius: number,
) {
  // Reserve a dry plaza with approaches at any compass bearing. Its size
  // represents public space alone and contributes no residential capacity.
  const plaza = Math.min(38, 6 + Math.sqrt(site.population) * 0.83);
  const exits = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
  const options = [plaza, plaza * 0.6, 4].map((radius) => ({
    seed,
    radius,
    capacity: 0,
    buildings: 0,
    exits,
  }));
  const network = prepareApproaches(
    site,
    options,
    seed,
    input,
    'market',
    reserveRadius,
    targetQuays,
  );
  const { links, core, stamps, approach, divert, banks, connect, limit } = network;
  const reach = Math.sqrt(site.population) * 3.55;
  // FMG leaves the crossing type open. A through trail aimed across a
  // wide river can use the port. Keep the water passage separate from
  // dry street geometry and the land reserved for building frontages.
  function ferryTrail(route: SiteRoute, dir: Point): Link | undefined {
    const { harbour, water, edges } = network;
    if (
      !input ||
      harbour?.kind !== 'river' ||
      isRoadClass(route.type) ||
      !route.through ||
      route.followsRiver !== false ||
      harbour.inland.dot(dir) > -0.9 ||
      links.some((l) => l.ferry)
    )
      return;
    const [root, tip] = harbour.piers[0];
    const [dry] = drySegments(tip, tip.add(dir.scale(600)), water);
    if (!dry) return;
    const [bank, end] = dry;
    // The first dry interval must be on this same surveyed river, with
    // enough ground for the landing and a usable stretch of trail.
    if (dist(root, bank) <= MAX_BRIDGE_SPAN || dist(bank, end) < 60 || !portBody(site, input)?.owns(bank))
      return;
    const a = bank.add(dir.scale(5));
    const b = bank.add(dir.scale(Math.min(120, dist(bank, end) - 10)));
    if (a.length >= limit || b.length >= limit) return;
    if (edges.query(boundsOfPoints([a, b], 3)).some((e) => nearSegment(a, b, e.a, e.b, 3))) return;
    return { a, b, ferry: [tip, bank] };
  }
  function route(r: SiteRoute) {
    const { bearingDeg } = r;
    const dir = unit(((bearingDeg - 90) * Math.PI) / 180);
    // In a hamlet even a straight approach may end short of the near
    // bank. Check for a crossing before accepting that first dry leg.
    const start =
      ferryTrail(r, dir) ?? network.approachLink(core, core.add(dir.scale(reach)), dir.atan(), true);
    if (start) {
      links.push({ ...start, bearingDeg });
      return true;
    }
    if (approach(bearingDeg, reach) || divert(bearingDeg)) return true;
    // A flooded marker may face a lake along the requested bearing.
    // Take the turn further inland before trying that direction again.
    for (const turn of network.exits) {
      for (const step of [65, 120, 200]) {
        const bend = core.add(unit(turn.angle).scale(step));
        if (bend.length >= limit) continue;
        const spur = connect(core, bend, network.harbour, true);
        if (!spur || spur.bridge) continue;
        const branch = network.approachLink(bend, bend.add(dir.scale(step * 0.55)), dir.atan());
        if (branch) {
          links.push(spur, { ...branch, bearingDeg });
          return true;
        }
      }
    }
    return false;
  }
  const blocked = site.routes.filter((r) => !route(r)).map((r) => r.bearingDeg);
  const gates = links.map((l) => ({ start: l.a, link: l }));
  for (const { link } of gates) {
    const turn = turnAcrossRiver(network, link);
    if (!turn) continue;
    const { approach, deck, onward } = turn;
    const route = site.routes.find((r) => r.bearingDeg === link.bearingDeg);
    if (route && !isRoadClass(route.type)) {
      approach.pathWidth = laneWidth(route.type);
      if (deck) deck.pathWidth = approach.pathWidth;
    }
    links.push(approach);
    if (deck) links.push(deck);
    delete link.bridge;
    Object.assign(link, onward);
  }
  // Join each approach right through to the market. The connector lies
  // wholly inside the dry reservation.
  const radius = stamps[0]?.template.radius ?? 0;
  for (const { start, link: l } of gates) {
    if (start === core || dist(core, start) > radius + 0.01) continue;
    if (l.b === network.harbour?.landing) l.a = core;
    else links.push({ a: core, b: start });
  }
  const bridges = links.filter((l) => l.bridge);
  // Turned decks already have both approaches, even though the bearing
  // now belongs to the road beyond them. Only new local spans need links.
  const firstMunicipal = bridges.length;
  // Larger towns also need cross-river local streets, especially where
  // FMG only supplied the port. Sample real bank normals at intervals.
  const localCrossing = site.population >= 5000 || (network.atMouth && streetScale(site.population) === 1);
  if (site.freshwaterIrrigation && localCrossing) {
    const candidates: { p: Point; n: Point; d: number }[] = [];
    const range = reach * 0.73;
    for (const [a, b] of banks) {
      const v = b.subtract(a),
        length = v.length;
      if (!length || dist(core, nearestOnSegment(core, a, b)) > range) continue;
      v.normalize();
      const along = core.subtract(a).dot(v);
      for (let t = Math.max(0, along - range); t <= Math.min(length, along + range); t += 95) {
        const p = a.add(v.scale(t)),
          d = dist(core, p);
        if (d < range) candidates.push({ p, n: v.rotate90(), d });
      }
    }
    candidates.sort((a, b) => a.d - b.d);
    // A short spit can fit a 50–60 m crossing and an approach, while
    // a 110 m probe already runs out into the sea beyond the far bank.
    const probes = network.atMouth ? [110, 165, 85, 60] : [110, 165, 60];
    for (const { p, n } of candidates) {
      if (bridges.length >= Math.min(7, 1 + Math.floor(Math.sqrt(site.population) / 85))) break;
      if (bridges.some((l) => l.bridge!.some((q) => dist(q, p) < 225))) continue;
      for (const span of probes) {
        const a = p.add(n.scale(-64)),
          b = p.add(n.scale(span));
        if (a.length >= limit || b.length >= limit) continue;
        const road = connect(a, b);
        if (!road?.bridge || dist(road.bridge[1], b) < 20) continue;
        links.push(road);
        bridges.push(road);
        break;
      }
    }
  }
  // Connect the ends of successive municipal bridges with riverside
  // streets where both ends share a bank. No additional FMG approaches.
  const ends = [core];
  for (const bridge of bridges.slice(firstMunicipal)) {
    for (const p of [bridge.a, bridge.b]) {
      let best: Link | undefined,
        distance = 490;
      for (const q of ends) {
        const d = dist(q, p);
        if (d >= distance || d < 5) continue;
        const link = connect(q, p, network.harbour, q === core);
        if (!link || link.bridge) continue;
        best = link;
        distance = d;
      }
      if (best) links.push(best);
      ends.push(p);
    }
  }
  // Reserve a dock after mandatory roads and bridge approaches, before
  // extending optional streets or placing any houses.
  const main = network.harbour;
  let dock = targetQuays
    ? inlandDock(site, input, main, network.water, links, core, reserveRadius, targetQuays)
    : undefined;
  // A river mouth can leave room for piers but no safe breakwater.
  // Keep the town fixed and try nearby sites along the same bank.
  // Multiple quays share a basin and must be assessed together later.
  const shoreQuays = Math.min(5, 1 + Math.floor(site.population / 55000));
  const seekShelter =
    !targetQuays &&
    shoreQuays === 1 &&
    input?.harbourSize === 'large' &&
    input.waterfront?.riverId &&
    main &&
    main.kind !== 'river' &&
    !streetBasin(site, input, network.water, [main], links);
  if (!dock && (targetQuays || seekShelter) && main && main.kind !== 'river') {
    const access = links.findIndex((l) => l.b === main.landing && !l.bridge && l.a === core);
    if (access >= 0) {
      for (const berth of network.docks) {
        if (seekShelter && berth.piers.length < Math.max(2, main.piers.length)) continue;
        if (berth === main || dist(berth.shore, main.shore) > 150 || main.inland.dot(berth.inland) < 0.8)
          continue;
        if (network.atMouth && dist(berth.landing, core) > reach) continue;
        const road = connect(core, berth.landing, berth, true);
        if (
          !road ||
          road.bridge ||
          links.some(
            (l, i) =>
              i !== access &&
              (dist(berth.basin.centre, nearestOnSegment(berth.basin.centre, l.a, l.b)) <
                berth.basin.radius + 4 ||
                berth.piers.some((p) => nearSegment(...p, l.a, l.b, 6))),
          )
        )
          continue;
        const proposed = links.slice();
        proposed[access] = road;
        if (seekShelter) {
          if (!streetBasin(site, input, network.water, [berth], proposed)) continue;
        } else {
          dock = inlandDock(site, input, berth, network.water, proposed, core, reserveRadius, targetQuays);
          if (!dock) continue;
        }
        links[access] = road;
        network.harbour = berth;
        break;
      }
    }
  }
  const basin = dock?.shelter.dock,
    yard = dock?.shelter.yard;
  // Grow cross streets on both sides of the river. Remember the outer
  // ends separately from any short access roads to the enclosed dock.
  const branches: Link[] = [];
  if (site.population >= LARGE_CITY && !site.routes.length) {
    const random = new SeededRandom(seed);
    for (const bridge of bridges) {
      if (bridge.b === network.harbour?.landing) continue;
      for (const start of [bridge.a, bridge.b]) {
        let p = start;
        let angle = start.subtract(start === bridge.a ? bridge.b : bridge.a).atan();
        for (let i = 0; i < 3; i++) {
          angle += (random.float() - 0.5) * 0.67;
          const q = p.add(unit(angle).scale(reach * (0.09 + 0.06 * random.float())));
          if (dist(q, core) > reach * 0.72 || q.length >= limit) break;
          if ((basin && obstructs(basin, p, q, 5)) || (yard && nearSegment(...yard, p, q, 19))) break;
          // Keep optional cross streets off the reserved freight frontage.
          if (!dock && shoreQuays > 1 && network.atMouth &&
              network.docks.some(d => dist(d.shore, nearestOnSegment(d.shore, p, q)) < 45)) break;
          const link = connect(p, q);
          if (!link || link.bridge) break;
          links.push(link);
          p = q;
        }
        if (p !== start) branches.push(links.at(-1)!);
      }
    }
  }
  if (dock) {
    links.push(...dock.access);
    return {
      ...network,
      blocked,
      branches,
      bridges,
      quays: dock.quays,
      water: dock.water,
      edges: dock.edges,
      shelter: dock.shelter,
    };
  }
  // A large port can use more than one berth. Grow a connected waterfront
  // along this same measured bank, never cutting a new basin from the land.
  const quays = network.harbour ? [network.harbour] : [];
  if (network.harbour && network.harbour.kind !== 'river' && input?.harbourSize === 'large') {
    for (const dock of network.docks) {
      if (quays.length >= shoreQuays) break;
      if (dock.inland.dot(network.harbour.inland) < 0.76 || dock.piers.length < 2) continue;
      if (
        quays.some(
          (q) =>
            dist(q.shore, dock.shore) < 78 ||
            dist(q.basin.centre, dock.basin.centre) < q.basin.radius + dock.basin.radius + 6,
        )
      )
        continue;
      if (links.some((l) => dist(dock.shore, nearestOnSegment(dock.shore, l.a, l.b)) < 45)) continue;
      const near = quays.reduce((a, b) =>
        dist(a.landing, dock.landing) < dist(b.landing, dock.landing) ? a : b,
      );
      if (dist(near.landing, dock.landing) > 155) continue;
      const road = connect(near.landing, dock.landing, dock);
      if (
        !road ||
        road.bridge ||
        quays.some(
          (q) => dist(q.basin.centre, nearestOnSegment(q.basin.centre, road.a, road.b)) < q.basin.radius + 4,
        )
      )
        continue;
      links.push(road);
      // Fishing, cargo and open wharves alternate. Reuse validated
      // pier axes and only shorten them, leaving the turning basin free.
      const size = [1, 0.59, 0.84, 0.73][quays.length % 4];
      const piers = dock.piers
        .filter((_, i) => quays.length % 2 === 0 || i % 2 === 0)
        .map(([a, b]): [Point, Point] => [a, a.add(b.subtract(a).scale(size))]);
      quays.push({ ...dock, piers });
    }
  }
  return { ...network, blocked, branches, bridges, quays, shelter: undefined };
}

// Preserve each FMG approach and bridge. Reserve its onward route before
// subdividing the plots, so new houses face the road and never obstruct it.
function extendRoads(
  network: ReturnType<typeof streetNetwork>,
  { population, routes }: Site,
  heading: number,
) {
  const { links, core, edges, limit, quays, shelter } = network;
  const exits: Link[] = [];
  // A hamlet's measured port can be kilometres beyond its housing.
  // The far landing is part of the visible settlement too. Extend all
  // trails beyond that footprint so fitting the crossing never shows caps.
  const portReach = Math.max(
    0,
    ...quays.map((q) => dist(core, q.shore)),
    ...links.filter((l) => l.ferry).map((l) => dist(core, l.a)),
  );
  const run = Math.max(420, Math.sqrt(population) * 11, portReach * 1.6 + 250);
  const margin = Math.max(125, Math.sqrt(population) * 4, portReach + 100);

  function nearBank(a: Point, b: Point, pad: number) {
    return edges.query(boundsOfPoints([a, b], pad)).some((e) => nearSegment(a, b, e.a, e.b, pad));
  }
  function clearQuays(a: Point, b: Point) {
    if (shelter?.yard && nearSegment(...shelter.yard, a, b, 19)) return false;
    for (const q of quays) {
      if (
        dist(q.basin.centre, nearestOnSegment(q.basin.centre, a, b)) < q.basin.radius + 4 ||
        nearSegment(...q.quay, a, b, 7)
      )
        return false;
    }
    return true;
  }
  function clearRoad(a: Point, b: Point, clearance: number) {
    return clearQuays(a, b) && !nearBank(a, b, clearance);
  }
  const turns = [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90];
  // Try the surveyed heading first. Where a bank cuts across it, take
  // the shallowest dry turn available. A short leg can clear a headland.
  function onward(a: Point, heading: number, length: number): Link | undefined {
    const clearance = nearBank(a, a, 7) ? 3 : 7;
    for (let span = length; span >= 12; span /= 2) {
      for (const turn of turns) {
        const b = a.add(unit(heading + (turn * Math.PI) / 180).scale(span));
        if (b.length < limit && clearRoad(a, b, clearance)) return { a, b };
      }
    }
  }
  const access = links.filter((l) => quays.some((q) => l.b === q.landing));
  const hamlet = population < HAMLET_PORT_LIMIT;
  if ((hamlet || links.some((l) => l.ferry)) && !routes.some((r) => isRoadClass(r.type))) {
    for (const link of access) link.pathWidth = laneWidth('trail');
  }
  const cutsAccess = ({ a, b }: Link) =>
    access.some((l) => l.a !== a && l.b !== a && l.a !== b && l.b !== b && nearSegment(a, b, l.a, l.b, 2.8));

  // At a fork the only dry escape can lead back through the landing.
  // Try a clear path on the requested side first, then one short river
  // crossing with dry approaches. Never bridge a dock or coastal water.
  function escapeFork(a: Point, direction: Point) {
    let crossing: Link | undefined;
    let cost = Infinity;
    for (const turn of turns) {
      const dir = unit(direction.atan() + (turn * Math.PI) / 180);
      const b = a.add(dir.scale(run));
      if (b.length >= limit || cutsAccess({ a, b }) || !clearQuays(a, b)) continue;
      if (links.some((l) => l.a !== a && l.b !== a && nearSegment(a, b, l.a, l.b, 3))) continue;
      if (!nearBank(a, b, 4)) return { a, b };
      if (shelter || Math.abs(turn) > 60 || !hamlet) continue;
      const span = network.connect(a, b, network.harbour, true);
      if (!span?.bridge) continue;
      const [near, far] = span.bridge;
      const length = dist(near, far);
      if (length > 40 || dist(a, near) < 7 || dist(far, b) < 24) continue;
      if (nearBank(a, near.subtract(dir.scale(5)), 3) || nearBank(far.add(dir.scale(5)), b, 3)) continue;
      const score = length + Math.abs(turn) * 0.25;
      if (score < cost) {
        crossing = span;
        cost = score;
      }
    }
    return crossing;
  }
  const local: { road: Link; route: SiteRoute; leg: Link; exit: Link }[] = [];
  for (const road of links.slice()) {
    if (road.bearingDeg == null) continue;
    const route = routes.find((r) => r.bearingDeg === road.bearingDeg);
    if (route && !isRoadClass(route.type)) road.pathWidth = laneWidth(route.type);
    // A setback measured along the road can leave its painted edge in
    // water at an acute angle. Move the turn back along the same bearing
    // until the entire width clears the bank, retaining the far abutment.
    const direction = road.b.subtract(road.a).norm();
    const length = dist(road.bridge?.[1] ?? road.a, road.b);
    let leg: Link | undefined;
    let dryEnd: Point | undefined;
    // Bound the search even for kilometre-long approaches.
    for (let back = 0; back < length - 3; back += Math.max(2, length / 32)) {
      const p = back ? road.b.subtract(direction.scale(back)) : road.b;
      if (nearBank(p, p, 4)) continue;
      dryEnd ??= p;
      leg = onward(p, direction.atan(), run);
      if (leg) break;
    }
    if (!leg) {
      road.b = dryEnd ?? road.b;
      exits.push(road);
      continue;
    }
    road.b = leg.a;
    let next: Link | undefined;
    if (dist(core, leg.b) < margin) {
      const continuation = onward(leg.b, leg.b.subtract(leg.a).atan(), run);
      if (continuation && dist(core, continuation.b) > dist(core, leg.b)) next = continuation;
      // At a river mouth the shallowest turn can lead into a pocket
      // between the two banks. Try following either bank from the same
      // junction, accepting the detour only if it reaches open country.
      // Two very short legs can still both end inside the bend.
      if (!next || dist(core, next.b) < margin) {
        const side = direction.rotate90().scale(dist(leg.a, leg.b));
        for (const bend of [leg.a.add(side), leg.a.subtract(side)]) {
          if (bend.length >= limit || !clearRoad(leg.a, bend, 7)) continue;
          const escape = onward(bend, bend.subtract(leg.a).atan(), run);
          if (!escape || dist(core, escape.b) < margin) continue;
          leg = { a: leg.a, b: bend };
          next = escape;
          break;
        }
      }
    }
    const reversed = (next ?? leg).b.subtract(road.a).dot(direction) < 0;
    if (access.length && !road.bridge && (reversed || cutsAccess(leg) || (next && cutsAccess(next)))) {
      const escape = escapeFork(leg.a, direction);
      if (escape) {
        leg = escape;
        next = undefined;
        if (leg.bridge) network.bridges.push(leg);
      }
    }
    if (
      hamlet && route && !route.through && route.routeId == null &&
      route.followsRiver == null && route.relief == null &&
      road.a === core && !road.bridge && !leg.bridge && !road.ferry
    ) {
      local.push({ road, route, leg, exit: next ?? leg });
    }
    if (road.pathWidth) {
      leg.pathWidth = road.pathWidth;
      if (next) next.pathWidth = road.pathWidth;
    }
    links.push(leg);
    if (next) links.push(next);
    exits.push(next ?? leg);
  }
  // A track heading straight for the landing can serve both purposes.
  // Branch at its turn rather than carving out a sliver beside the pier.
  if (hamlet) {
    for (const spur of access) {
      if (spur.a !== core || spur.bridge) continue;
      const junction = links
        .filter(
          (l) =>
            l.a === core &&
            l.bearingDeg != null &&
            !l.bridge &&
            dist(l.b, spur.b) > 2 &&
            dist(l.b, spur.b) < dist(core, spur.b) &&
            (dist(l.b, nearestOnSegment(l.b, core, spur.b)) < 5 ||
              links.some((out) => out.a === l.b && nearSegment(out.a, out.b, core, spur.b, 0.01))) &&
            !links.some(
              (out) =>
                out !== spur &&
                out !== l &&
                out.a !== l.b &&
                out.b !== l.b &&
                nearSegment(out.a, out.b, l.b, spur.b, 1),
            ) &&
            !nearBank(l.b, spur.b, 3) &&
            clearQuays(l.b, spur.b),
        )
        .sort((x, y) => dist(x.b, spur.b) - dist(y.b, spur.b))[0];
      if (!junction) continue;
      spur.a = junction.b;
      // A local track aimed at the pier can end there. Do not send it
      // back through the village in search of a second way out.
      const track = local.find(({ road }) => road === junction);
      if (track && junction.pathWidth && track.exit.b.subtract(core).dot(junction.b.subtract(core)) < 0) {
        const { leg, exit } = track;
        links.splice(links.indexOf(leg), 1);
        if (exit !== leg) links.splice(links.indexOf(exit), 1);
        exits.splice(exits.indexOf(exit), 1);
        local.splice(local.indexOf(track), 1);
        spur.pathWidth = junction.pathWidth;
      }
    }
  }
  // A bank can turn different bearings into parallel roads through a
  // hamlet. Share the stronger approach up to a fork outside the houses.
  // Keep both compass legs and exits, and leave surveyed routes alone.
  const candidates = local
    .filter(({ leg, exit }) => leg === exit)
    .sort((a, b) => classRank(a.route.type) - classRank(b.route.type));
  for (const [i, { road: main, leg: trunk }] of candidates.entries()) {
    if (main.a !== core || dist(trunk.a, trunk.b) < 2 * margin) continue;
    const axis = trunk.b.subtract(trunk.a).norm();
    for (const { road, leg } of candidates.slice(i + 1)) {
      const dir = road.b.subtract(road.a).norm();
      if (
        road.a !== core ||
        axis.dot(leg.b.subtract(leg.a).norm()) < 0.96 ||
        Math.abs(axis.dot(dir)) > 0.9 ||
        dist(trunk.a, leg.a) > 60 ||
        links.some((l) => l !== leg && (l.a === road.b || l.b === road.b && l !== road))
      ) continue;
      const fork = trunk.a.add(axis.scale(margin));
      const turn = fork.add(dir.scale(18));
      const end = turn.add(axis.scale(run));
      if (end.length >= limit || !clearRoad(fork, turn, 5) || !clearRoad(turn, end, 7)) continue;
      const crosses = (a: Point, b: Point) => links.some((l) =>
        l !== leg && l !== road && l !== trunk && nearSegment(a, b, l.a, l.b, 5),
      );
      if (crosses(fork, turn) || crosses(turn, end)) continue;
      // Let the roads diverge again where the bank allows it.
      const away = -Math.sign(axis.rotate90().dot(dir));
      const open = fork.add(unit(axis.atan() + away * Math.PI / 12).scale(dist(fork, trunk.b)));
      if (open.length < limit && clearRoad(fork, open, 7) && !crosses(fork, open)) trunk.b = open;
      links.push({ a: trunk.a, b: fork, pathWidth: trunk.pathWidth });
      trunk.a = fork;
      road.a = fork;
      road.b = leg.a = turn;
      leg.b = end;
      break;
    }
  }
  // With no surveyed approaches, a large city still needs roads to its
  // hinterland. Continue existing bridge streets first, then fan out from
  // the market through unused sectors. Never infer a bridge or FMG bearing.
  if (!routes.length && population >= LARGE_CITY && network.stamps.length) {
    const target = Math.min(5, 2 + Math.floor(Math.sqrt(population) / 150));
    function extend(start: Point, direction: number) {
      if (exits.length >= target) return;
      const length = Math.min(run, limit - start.length - 8);
      if (length < run * 0.65) return;
      for (const turn of [0, 1, -1, 2, -2, 3, -3]) {
        const dir = unit(direction + (turn * Math.PI) / 12);
        if (start !== core && dir.dot(start.subtract(core).norm()) < 0.35) continue;
        const b = start.add(dir.scale(length));
        const outward = b.subtract(core).norm();
        if (exits.some((e) => outward.dot(e.b.subtract(core).norm()) > 0.8)) continue;
        if (!clearRoad(start, b, 7)) continue;
        const leg = { a: start, b, inferred: true };
        links.push(leg);
        exits.push(leg);
        return;
      }
    }
    // A remote pair of abutments may have no riverside street back to
    // the market. Do not turn an isolated stub into a regional route.
    const connected = new Set([core]);
    let previous;
    do {
      previous = connected.size;
      for (const { a, b } of links) {
        if (connected.has(a)) connected.add(b);
        else if (connected.has(b)) connected.add(a);
      }
    } while (connected.size !== previous);
    for (const { a, b } of network.branches) if (connected.has(b)) extend(b, b.subtract(a).atan());
    for (let i = 0; i < 8; i++) extend(core, heading + (i * Math.PI) / 4);
  }
  return exits;
}

/** Grow dry street blocks around the historic centre. Population changes
 * the amount of occupied frontage, never the scale of a roof. */
export function planStreets(
  site: Site,
  seed: number,
  input?: AzgaarBurgInput,
  excavate = true,
  development?: DevelopmentOptions,
  farmland = false,
) {
  site = shapeMouths(site, input);
  const { population } = site;
  const automatic = input?.engine === undefined || input.engine === 'auto';
  const profile = resolveDevelopment(population, site.flags.walls, {
    preset: automatic ? 'city' : resolveSettlementEngine(population, input.engine),
    ...development,
  });
  // Automatic growth adds upper floors gradually. Keep an integer occupancy
  // per block, with the continuous mean for wall and landmark reservations.
  const density = automatic && development?.centreOccupancy == null ? urbanDensity(population) : 1;
  const centreOccupancy = profile.edgeOccupancy + density * (profile.centreOccupancy - profile.edgeOccupancy);
  const growth = streetScale(population);
  const blend = (village: number, city: number) => village * (1 - growth) + city * growth;
  // Let the enclosed district grow beyond 10,000 residents in a metropolis.
  const walledPopulation = site.flags.walls
    ? (development?.corePopulation ??
      Math.ceil(
        blend(
          population * (site.flags.shanty ? 1 - shantyShare : 1),
          Math.max(profile.corePopulation ?? 0, population * 0.08),
        ),
      ))
    : 0;
  const houses = walledPopulation / centreOccupancy;
  const targetQuays = excavate ? dockTarget(site, input) : 0;
  const reserveRadius = houses ? oldTownRadius(houses) : 0;

  let network = streetNetwork(site, seed, input, targetQuays, reserveRadius);
  // Excavation is provisional until the quay, fairway and access roads fit.
  // Replan the approaches with no setback if every candidate was rejected.
  // Keep the large surface berths and the original shoreline in that case.
  if (targetQuays && !network.shelter && network.docks.length && network.docks[0].kind !== 'river') {
    network = streetNetwork(site, seed, input, 0, reserveRadius);
  }
  const {
    links,
    blocked,
    water,
    harbour,
    markerWet,
    bankDistanceM,
    core,
    edges,
    limit,
    stamps,
    bridges,
    quays,
    shelter: inland,
  } = network;
  const blocks: Block[] = [];
  const radius = Math.sqrt(population) * 2.6;
  // Leave room for the principal courtyard even at hamlet populations.
  const step = blend(Math.max(site.group ? 55 : 36, Math.min(62, radius)), Math.min(183, 100 + radius * 0.085));
  const phase = new SeededRandom(seed).float() * Math.PI * 2;
  const avenue = links.find((l) => l.bearingDeg != null);
  const heading = avenue
    ? avenue.b.subtract(avenue.a).atan()
    : harbour
      ? harbour.inland.rotate90().atan()
      : phase;
  const axis = unit(heading),
    normal = axis.rotate90();
  const town = walledPopulation ? oldTown(core, houses, seed, heading, edges, limit) : undefined;
  if (town) {
    const gate = gateApproach(
      core,
      town.walls,
      links,
      (a, b) => b.length < limit && drySegments(a, b, water)[0]?.[1] === b,
    );
    if (gate) links.push(gate);
  }
  const exits = extendRoads(network, site, heading);
  const plotsForLanes: Point[][] = [];
  const occupancies: number[] = [];
  // Grow provisional rows for civic sites too. Their final footprints
  // can displace homes only if enough housing remains for the population.
  const { requests, target, estates } = landmarkDemand(site, network, { ...profile, centreOccupancy });
  // A castle and a cathedral need separate parcels even where the river
  // cuts through the centre. Include the next half field in that search.
  const denseRadius = Math.max(92, Math.min(radius * 0.48, 315));
  const estateRadius = Math.min(315, denseRadius + (estates.length > 1 ? step / 2 : 0));

  // Single-storey huts use edge occupancy. Allow a cluster of up to five
  // in a small village, still subject to the overall population budget.
  const hutTarget = site.flags.shanty ? Math.max(5, Math.ceil(population * shantyShare / profile.edgeOccupancy)) : 0;
  const shantyPlots = new Set<Point[]>();
  let hutCount = 0;
  let shantyCentre: Point | undefined;
  function countShanty(plot: Point[], lots: Float32Array) {
    if (!lots.length) return;
    shantyPlots.add(plot);
    shantyCentre ??= average(plot);
    hutCount += lots.length / 8;
  }
  function lotLimit(occupancy: number, shanty: boolean) {
    const remaining = Math.ceil((target - capacity) / occupancy);
    return shanty ? Math.min(remaining, hutTarget - hutCount) : remaining;
  }

  // A small settlement may consist almost entirely of edge plots. Once
  // the provisional blocks fill, fit its rows to streets that really exist.
  // If this leaves a shortfall, continue growth from the same frontier.
  function fitFrontages() {
    const fronts = sharedLanes(plotsForLanes);
    for (const { a, b } of links) fronts.push(a.x, a.y, b.x, b.y);
    if (!fronts.length) return;
    capacity = 0;
    hutCount = 0;
    shantyPlots.clear();
    shantyCentre = undefined;
    for (const [i, block] of blocks.entries()) {
      if (block.kind !== 'homes' && block.kind !== 'shanty') continue;
      const occupancy = occupancies[i];
      const shanty = block.kind === 'shanty';
      block.lots = streetLots(
        block.polygon,
        block.seed,
        block.openness,
        lotLimit(occupancy, shanty),
        false,
        // The first outer terraces may also face open ground. Phase them
        // in a block at a time, keeping the remaining rows on real lanes.
        !growth || new SeededRandom(block.seed).float() >= growth ? fronts : undefined,
        shanty,
        shantyCentre,
      );
      if (shanty) countShanty(plotsForLanes[i], block.lots);
      capacity += (occupancy * block.lots.length) / 8;
    }
  }
  const field = fields(core, heading, step, seed);
  const frontage: Link[] = links.slice();
  for (const dock of quays) frontage.push({ a: dock.quay[0], b: dock.quay[1] });
  const distanceToStreet = (p: Point, streets: Link[]) => {
    let d = Infinity;
    for (const l of streets) d = Math.min(d, dist(p, nearestOnSegment(p, l.a, l.b)));
    return d;
  };
  const dryConnection = (a: Point, b: Point) =>
    !edges.query(boundsOfPoints([a, b])).length || drySegments(a, b, water)[0]?.[1] === b;
  // Probe a short path back to the nearest occupied streets. For surveyed
  // river sites the first block on another bank needs a real crossing.
  // Compare the original block edges before the 1.45 m street inset.
  // Shared streets may be staggered, or separated by a 3.2 m avenue.
  function touches(poly: Point[], other: Point[], gap: number) {
    let a = other[other.length - 1];
    for (const b of other) {
      const dx = b.x - a.x,
        dy = b.y - a.y,
        length = dx * dx + dy * dy || 1;
      for (const p of poly) {
        const x = p.x - a.x,
          y = p.y - a.y;
        const t = Math.max(0, Math.min(1, (dx * x + dy * y) / length));
        if ((x - t * dx) ** 2 + (y - t * dy) ** 2 < gap ** 2) return true;
      }
      a = b;
    }
    return false;
  }
  const developed = new Map<number, { p: Point; plot?: Point[]; fortified?: boolean }[]>();
  const bucket = (x: number, y: number) => x + 65536 * y;
  function record(p: Point, plot?: Point[], fortified?: boolean) {
    const k = bucket(Math.floor(p.x / 80), Math.floor(p.y / 80));
    const list = developed.get(k);
    if (list) list.push({ p, plot, fortified });
    else developed.set(k, [{ p, plot, fortified }]);
  }
  record(core);
  // Activate a crossing only when development reaches a bank. The short
  // continuation on the opposite side can then host the next frontage.
  const available = growth ? bridges.slice() : [];
  // A short crossing at the mouth opens a second centre of trade. Give
  // nearby plots a place in the queue, but only extendAcross can open
  // their bank, once a connected street reaches this end of the bridge.
  const bridgeheads = network.atMouth && growth ? bridges.map(({ bridge }) => {
    const [a, b] = bridge!;
    return dist(core, a) < dist(core, b) ? b : a;
  }) : [];
  function extendAcross(p: Point) {
    for (let i = available.length - 1; i >= 0; i--) {
      const span = available[i];
      const ends = span.bridge!;
      for (const side of [0, 1]) {
        const bank = ends[side],
          other = ends[1 - side];
        if (dist(p, bank) > 64 * growth) continue;
        const direction = bank.subtract(other).norm(7);
        const near = bank.add(direction),
          far = other.subtract(direction);
        const end = side === 0 ? span.b : span.a;
        if (!dryConnection(p, near) || !dryConnection(far, end)) continue;
        record(far);
        // The first plot can face the approach beyond the bridge apron.
        if (network.atMouth && dist(far, end) > 20) record(far.add(end.subtract(far).norm(20)));
        available.splice(i, 1);
        break;
      }
    }
  }
  extendAcross(core);
  // A single dry neighbour is sufficient. Check the same bucket and
  // adjacent sides before the four less likely diagonal buckets.
  const row = bucket(0, 1);
  const neighbours = [0, -1, 1, -row, row, -row - 1, row + 1, -row + 1, row - 1];
  function reached(p: Point, polygon: Point[], shantyOnly = false) {
    const key = bucket(Math.floor(p.x / 80), Math.floor(p.y / 80));
    for (const delta of neighbours) {
      const list = developed.get(key + delta);
      if (!list) continue;
      for (let k = list.length - 1; k >= 0; k--) {
        const { p: a, plot, fortified } = list[k];
        if (shantyOnly && (!plot || !shantyPlots.has(plot))) continue;
        const d = dist(a, p);
        if (d > 78) continue;
        const gap = fortified ? 15 : 4.5;
        if (plot ? touches(polygon, plot, gap) || touches(plot, polygon, gap) : d < 40) {
          if (dryConnection(a, p)) return true;
        }
      }
    }
    return false;
  }
  let capacity = 0;
  let market = false;
  const parcels: Parcel[] = [];
  const estateBlocks = new Map<Estate, number>();
  type Plot = {
    estate?: Estate;
    fortified: boolean;
    polygon: Point[];
    p: Point;
    score: number;
    street: number;
    seed: number;
  };
  function prepare(i: number, j: number, plots: Plot[]) {
    const original = field(i, j);
    const rng = new SeededRandom(seed + 1731 * i - 13517 * j);
    let pieces = [original];
    for (const { a, b } of edges.query(boundsOfPoints(original, 7))) {
      pieces = reserve(pieces, a, b, 4.5);
      if (!pieces.length) return;
    }
    pieces = pieces.filter((p) => !inWater(average(p), water));
    if (!pieces.length) return;
    const centre = average(original);
    const nearby = frontage.filter(
      ({ a, b }) => dist(centre, nearestOnSegment(centre, a, b)) < step * 2 + radius * 0.15 + 25,
    );
    for (const { a, b } of nearby) {
      pieces = reserve(pieces, a, b, 1.6);
    }
    for (const dock of quays)
      if (dist(centre, dock.shore) < step * 2 + 100) {
        pieces = reserve(pieces, ...dock.quay, 16);
        pieces = reserve(pieces, dock.landing, dock.shore, 3);
      }
    if (inland?.yard) pieces = reserve(pieces, ...inland.yard, 14);
    const distance = dist(centre, core);
    function develop(piece: Point[], fortified: boolean) {
      if (
        estates.length &&
        distance < estateRadius &&
        area(piece) > 31 ** 2 &&
        piece.every((q) => q.length <= limit)
      ) {
        parcels.push({ piece, fortified, develop: divide });
      } else divide(piece, fortified);
    }
    function divide(piece: Point[], fortified: boolean, estate?: Estate) {
      if (estate) {
        const p = average(piece);
        plots.push({ estate, fortified, polygon: piece, p, score: dist(p, core), street: 0, seed });
        return;
      }
      subdivide(piece, rng, distance < denseRadius, fortified, (polygon) => {
        if (area(polygon) < 135 || polygon.some((q) => q.length > limit)) return;
        const p = average(polygon),
          v = p.subtract(core);
        const street = distanceToStreet(p, nearby);
        const x = v.dot(axis),
          y = v.dot(normal);
        // Longer development along the valley or principal road. Broad
        // undulations leave wedges of country between the arterial routes.
        const band = Math.sin(x / (step * 1.35) + phase) * Math.cos(y / (step * 1.6) - phase);
        const slope = Math.sin((x + y * 0.35) / (step * 0.76) - phase);
        let rank =
          Math.sqrt(0.78 * x * x + 1.26 * y * y) *
          (1 + blend(0.04, 0.18) * band + blend(0.025, 0.095) * slope);
        for (const head of bridgeheads) {
          const viaBridge = radius * 0.62 + dist(p, head);
          if (viaBridge < rank && dryConnection(head, p)) rank = viaBridge;
        }
        const score =
          rank * (1 - blend(0.125, 0.25) * Math.max(0, 1 - street / (radius * 0.15 + 25))) +
          rng.float() * step * 0.13;
        plots.push({ fortified, polygon, p, score, street, seed: rng.int(1, 2147483646) });
      });
    }
    const besideWall = town && overlapsBounds(boundsOfPoints(original), town.bounds);
    for (const piece of pieces) {
      if (besideWall) town.divide(piece, develop);
      else develop(piece, false);
    }
  }
  function occupy(plot: Plot) {
    const { p, seed, street, fortified } = plot;
    if (!fortified && !reached(p, plot.polygon)) return false;
    const polygon = inset(plot.polygon, fortified ? 1.05 : roadSide);
    if (area(polygon) < 70) return true;
    const rng = new SeededRandom(seed);
    const d = dist(p, core);
    const yard = Math.sin(p.x / 74 + phase) * Math.cos(p.y / 96 - phase);
    let openness = 0;
    if (!fortified) {
      const garden = Math.max(0, Math.min(0.42, 0.05 + (0.45 * d) / Math.max(60, radius) + 0.09 * yard));
      const district = Math.max(
        town ? 0.18 : 0,
        Math.min(
          1,
          (d / Math.max(90, radius) - 0.26) * 0.82 +
            0.22 * yard +
            rng.float() * 0.18 -
            (street < 24 ? 0.25 : 0),
        ),
      );
      openness = blend(garden, district);
    }
    const rural =
      profile.ruralPopulation > 0 && !fortified && capacity >= population - profile.ruralPopulation;
    if (rural) openness = 1;
    const central = !market && d < 65 && (population < 450 || (area(polygon) > 175 && area(polygon) < 950));
    const square =
      site.flags.plaza &&
      !plot.estate &&
      (central ||
        (population >= 20000 &&
          street < 28 &&
          d > 215 &&
          area(polygon) > 250 &&
          area(polygon) < 810 &&
          rng.bool(0.052)));
    const park =
      !fortified &&
      !square &&
      growth > 0 &&
      street > 32 &&
      d > 65 &&
      rng.bool(growth * (yard > 0.48 ? 0.22 : 0.034));
    // Start on an outer plot large enough for a cluster. Extend only
    // across a shared lane or a dry gap to an existing shanty plot.
    const shanty =
      hutCount < hutTarget &&
      !fortified &&
      !park &&
      !square &&
      !plot.estate &&
      capacity >= population * 0.6 &&
      (shantyCentre ? reached(p, plot.polygon, true) : area(polygon) >= Math.min(450, population * 0.5));
    if (shanty) openness = 0.08;
    // A large port spreads inland as the shore restricts its reach.
    // Use occupied share for the population gradient so that a house
    // beyond the nominal radius is not automatically a rural cottage.
    const urbanity = fortified
      ? 1
      : blend(1 - openness, 1 - Math.min(1, (0.8 * capacity) / population + 0.2 * openness));
    const full = rural || shanty ? profile.edgeOccupancy : residentialCapacity(profile, urbanity);
    // The fixed plot seed spreads the change across blocks, even when every
    // house inside a wall would otherwise switch occupancy on the same day.
    const occupancy =
      density === 1
        ? full
        : profile.edgeOccupancy + Math.floor(density * (full - profile.edgeOccupancy) + seed / 2147483647);
    const lots =
      park || square || plot.estate
        ? new Float32Array(0)
        : streetLots(
            polygon,
            seed,
            openness,
            lotLimit(occupancy, shanty),
            fortified,
            undefined,
            shanty,
            shantyCentre,
          );
    if (!lots.length && !park && !square && !plot.estate) return true;
    const block: Block = {
      fortified,
      polygon,
      seed,
      openness,
      lots,
      kind: square ? 'market' : park ? 'park' : shanty ? 'shanty' : 'homes',
    };
    if (plot.estate) {
      estateBlocks.set(plot.estate, blocks.length);
      block.kind = 'park'; // stays open if the bent site cannot admit the kit
    }
    if (shanty) countShanty(plot.polygon, lots);
    if (square) market = true;
    plotsForLanes.push(plot.polygon);
    occupancies.push(occupancy);
    blocks.push(block);
    capacity += (lots.length / 8) * occupancy;
    if (growth < 1 && !town && population >= 450 && capacity >= target) {
      fitFrontages();
    }
    record(p, plot.polygon, fortified);
    if (available.length) extendAcross(p);
    return true;
  }
  // Stage just the nearest fields. If a coast, small island or extensive
  // park cuts supply, keep the existing plots and extend the frontier.
  let previous = -1;
  let range = Math.max(1, Math.ceil((radius * (bankDistanceM < radius ? 1.7 : 1.36)) / step));
  const maxRange = Math.min(Math.ceil((limit + core.length) / step) + 2, Math.ceil((radius * 6) / step) + 7);
  const waiting: Plot[] = [];
  const crops: Point[][] = [];
  while (capacity < target && stamps.length) {
    range = Math.min(range, maxRange);
    const plots: Plot[] = waiting.splice(0);
    for (let i = -range; i <= range; i++)
      for (let j = -range; j <= range; j++) {
        if (previous >= 0 && i * i + j * j <= (previous + 0.5) ** 2) continue;
        if (i * i + j * j > (range + 0.5) ** 2) continue;
        prepare(i, j, plots);
      }
    if (parcels.length) {
      reserveEstates(parcels, core, estates, population >= LARGE_CITY ? 73 : blend(37, 55));
      parcels.length = estates.length = 0;
    }
    plots.sort((a, b) => (site.group ? Number(b.estate === site.group) - Number(a.estate === site.group) : 0)
      || Number(b.fortified) - Number(a.fortified) || a.score - b.score);
    // Revisit infill as soon as one of its neighbouring streets opens.
    let next = 0;
    for (const plot of plots) {
      if (capacity >= target) {
        // Remaining surveyed parcels have already been cut around roads
        // and water. Keep a belt of fields without moving any housing.
        if (!farmland || crops.length >= 24 + Math.ceil(radius * 0.3)) break;
        if (!plot.fortified && !plot.estate && plot.street > 8 && plot.seed % 5 !== 0) {
          const ring = inset(plot.polygon, 2.5);
          if (area(ring) > 260) crops.push(ring);
        }
        continue;
      }
      if (!occupy(plot)) waiting.push(plot);
      if (waiting.length && blocks.length >= next) {
        next = blocks.length + Math.round(blend(1, 24));
        for (let i = 0; i < waiting.length && capacity < target;) {
          if (occupy(waiting[i])) waiting.splice(i, 1);
          else i++;
        }
      }
    }
    if (range === maxRange) break;
    previous = range;
    range = Math.ceil(range * 1.38);
  }
  // Unoccupied land alongside a new lane remains a green, not a house block.
  if (growth < 1)
    for (const b of blocks)
      if ((b.kind === 'homes' || b.kind === 'shanty') && !b.lots.length) b.kind = 'park';
  // If a confined site cannot take a full circuit, fortify only the first
  // dry residential plot. Never extend a fallback across a bridge.
  const refuge = !town && walledPopulation ? blocks.find((b) => b.lots.length) : undefined;
  const walls = town?.walls ?? (refuge ? streetWalls([refuge], [], water) : []);
  const lanes = sharedLanes(plotsForLanes);
  if (town && town.patrol.length >= 3) {
    // Bend the walk with the wall, at exactly the same scale as the lanes.
    let a = town.patrol.at(-1)!;
    for (const b of town.patrol) {
      if (dist(a, b) > 1e-5) lanes.push(a.x, a.y, b.x, b.y);
      a = b;
    }
  }
  const shelter = inland ?? streetBasin(site, input, water, quays, links);
  const gates = gateSites(links, walls);
  const packedLanes = bendStreets(blocks, links, walls, core, edges, limit, phase, growth, lanes, crops);
  const landmarks = reserveLandmarks(
    requests,
    network,
    blocks,
    occupancies,
    capacity - population,
    walls,
    gates,
    estateBlocks,
    packedLanes,
  );
  capacity = 0;
  let buildings = 0;
  const civic = new Set(landmarks.map((l) => l.block));
  for (const [i, b] of blocks.entries()) {
    if (b.fortified && !civic.has(i)) assembleCore(b);
    buildings += b.lots.length / 8;
    capacity += (occupancies[i] * b.lots.length) / 8;
  }
  const joined = joinLanes(packedLanes, links, blocks, walls, edges);
  const jetties = shelter?.fishing.length ? [] : streetJetties(site, input, core, blocks, walls, links, joined,
    quays, shelter?.dock ? [shelter.dock] : shelter?.arms.map(arm => arm.polygon));
  const waterfront = quays.concat(jetties);
  const henge = wantsHenge(seed, resolveSettlementEngine(population, input?.engine) === 'village', input?.henge)
    ? streetHenge(seed, network, blocks, walls, joined, crops, waterfront, shelter) : undefined;
  return {
    henge,
    landmarks,
    water,
    port: site.flags.port,
    harbour: quays[0],
    quays: waterfront,
    shelter,
    markerWet,
    core,
    oppositeBank: oppositeRiverBank(site, input, core, water, harbour),
    bankDistanceM: Number.isFinite(bankDistanceM) ? bankDistanceM : undefined,
    coreOffsetM: core.length,
    blocks,
    occupancies,
    crops,
    links,
    blocked,
    exits: exits.map((l) => l.course?.at(-1) ?? l.b),
    wallType: resolveWallType(population, site.biome, input?.wallType),
    walls,
    lanes: joined,
    buildings,
    capacity,
    unassigned: Math.max(0, population - capacity),
  };
}
