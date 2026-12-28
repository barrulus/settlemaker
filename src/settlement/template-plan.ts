import { fishingBanks } from './fishing-jetties.js';
import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { HAMLET_PORT_LIMIT, harbourCandidates, harbourReach, portJunction, type Harbour } from './template-harbour.js';
import { Point } from '../types/point.js';
import { SeededRandom } from '../utils/random.js';
import { boundsOfPoints, createBoundsIndex } from '../geom/bounds.js';
import { drySegments, nearestOnSegment } from '../generator/city-frontage.js';
import { inWater, snapshotWaterRings, createWaterIndex, waterIndex } from '../generator/water-index.js';
import { prepareWaterBoundary, waterFillRings, waterBoundarySegments } from '../village/water-boundary.js';
import type { Site } from '../village/types.js';

export interface Template {
  seed: number;
  radius: number;
  capacity: number;
  buildings: number;
  exits: number[];
  outlets?: number[];
}

interface Stamp {
  centre: Point;
  rotation: number;
  template: Template;
  parent: number;
  role: 'core' | 'satellite' | 'infill';
}

interface Exit {
  at: Point;
  angle: number;
  stamp: number;
}
export const MAX_BRIDGE_SPAN = 140;

export interface Link {
  course?: Point[];
  a: Point;
  b: Point;
  bridge?: [Point, Point];
  /** Existing pier tip to opposite bank. The dry trail resumes at a. */
  ferry?: [Point, Point];
  lane?: boolean;
  pathWidth?: number;
  inferred?: boolean;
  bearingDeg?: number;
}

const advance = (p: Point, angle: number, distance: number) =>
  new Point(p.x + Math.cos(angle) * distance, p.y + Math.sin(angle) * distance);
const origin = new Point(0, 0);
const radians = (bearing: number) => ((bearing - 90) * Math.PI) / 180;
const distanceTo = (p: Point, a: Point, b: Point) => Point.distance(p, nearestOnSegment(p, a, b));

/** Shared survey, berth and external road placement. The street planner
 * anchors routes at the market and optionally reserves space for walls. */
export function prepareApproaches(
  site: Site,
  catalogue: Template[],
  seed: number,
  input?: AzgaarBurgInput,
  anchor: 'district' | 'market' = 'district',
  reserveRadius = 0,
  targetQuays = 0,
) {
  const random = new SeededRandom(seed);
  const stamps: Stamp[] = [];
  const links: Link[] = [];
  const exits: Exit[] = [];
  if (!waterFillRings(site.water)) prepareWaterBoundary(site.water, site.surveyRadiusM ?? Infinity);
  const water = snapshotWaterRings(waterFillRings(site.water)!);
  const edges = waterIndex(water) ?? createWaterIndex(water);
  const shore = createBoundsIndex(
    (site.shorelines ?? []).flatMap((line) =>
      line.slice(1).map((b, i) => ({ bounds: boundsOfPoints([line[i], b]), value: { a: line[i], b } })),
    ),
  );
  const limit = site.surveyRadiusM ?? Infinity;

  const pool = catalogue.filter(
    (t) => t.exits.length && (anchor === 'market' || t.capacity > 0) && t.radius > 0,
  );
  const directions = site.routes.map((route) => radians(route.bearingDeg));

  let harbour: Harbour | undefined;
  function nearQuay(p: Point, r: number) {
    return (
      harbour && (distanceTo(p, harbour.landing, harbour.shore) < r || distanceTo(p, ...harbour.quay) < r + 3)
    );
  }

  function fits(p: Point, radius: number) {
    const r = radius + 3;
    if (p.length + r > limit || nearQuay(p, r)) return false;
    if (stamps.some((s) => Point.distance(p, s.centre) < s.template.radius + r)) return false;
    if (links.some((l) => distanceTo(p, l.a, l.b) < r)) return false;
    if (inWater(p, water)) return false;
    return !edges.query(boundsOfPoints([p], r)).some((e) => distanceTo(p, e.a, e.b) < r);
  }

  function connect(a: Point, b: Point, dock = harbour, fromMarket = false): Link | undefined {
    // A new span must not obstruct navigation through a reserved basin
    // or cut across the piers. Allow for the bridge deck in the viewer.
    if (
      dock &&
      (distanceTo(dock.basin.centre, a, b) < dock.basin.radius + 3.25 ||
        dock.piers.some(([root, tip]) => distanceTo(root, a, b) < 5.55 || distanceTo(tip, a, b) < 5.55))
    )
      return;
    if (!fromMarket && stamps.some((s) => distanceTo(s.centre, a, b) < s.template.radius - 0.01)) return;
    const dry = drySegments(a, b, water);
    if (dry[0]?.[0] !== a || dry.at(-1)?.[1] !== b) return;
    if (dry.length === 1) return { a, b };
    if (dry.length !== 2 || !site.freshwaterIrrigation) return;
    const left = dry[0][1],
      right = dry[1][0];
    // Only one bank-to-bank span. Never cross an exposed sea or lake bank.
    if (
      Point.distance(left, right) < 1e-6 ||
      Point.distance(left, right) > MAX_BRIDGE_SPAN ||
      [left, right].some((p) => shore.query(boundsOfPoints([p], 1)).some((e) => distanceTo(p, e.a, e.b) < 1))
    )
      return;
    return { a, b, bridge: [left, right] };
  }

  function add(stamp: Stamp, usedExit = -1) {
    const { centre, rotation, template } = stamp;
    const index = stamps.push(stamp) - 1;

    template.exits.forEach((exit, i) => {
      if (i === usedExit) return;
      const angle = rotation + exit;
      exits.push({ at: advance(centre, angle, template.radius), angle, stamp: index });
    });
  }

  // Search near the burg first. Narrow headlands can take a smaller core.
  const target = Math.min(7400, site.population * 0.62);
  const ranked = pool.map((t, i) => ({
    t,
    cost:
      anchor === 'market'
        ? i
        : Math.abs(Math.log(t.capacity / target)) -
          Math.min(5, t.exits.length) * 0.09 +
          random.float() * 0.15,
  }));
  ranked.sort((a, b) => a.cost - b.cost);
  // A port needs both a clear basin and a dry way into town. The marker
  // may itself be submerged, so test access from the proposed gate.
  const radius = Math.sqrt(site.population);
  const { marketWalk, shoreReach } = harbourReach(site, input);
  const estuary = input && anchor === 'market' ? portJunction(site, input) : undefined;
  const junction = estuary?.focus;
  let focus = origin;
  let docks: Harbour[] = [];
  if (input?.port && junction) {
    docks = harbourCandidates(site, input, water, junction);
    if (docks.length) focus = junction;
  }
  // On a long, obstructed bank the only usable berth may still be at the marker.
  if (input && !docks.length) docks = harbourCandidates(site, input, water);
  const banks = waterBoundarySegments(site.water);
  const bearingTo = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
  const heading = directions[0] ?? random.float() * Math.PI * 2;
  const nearby = banks
    .map(([a, b]) => ({ a, b, p: nearestOnSegment(origin, a, b) }))
    .filter(({ p }) => p.length < limit)
    .sort((a, b) => a.p.length - b.p.length)
    .slice(0, 24);
  const markerWet = inWater(origin, water);
  // A distant berth must not drag the town along the river. Allow enough
  // movement to clear the bank plus one district for a difficult approach.
  const minimumShift = markerWet ? (nearby[0]?.p.length ?? 0) : 0;
  function localCentre(radius: number) {
    if (radius + 3 > limit) return;
    if (fits(origin, radius)) return origin;
    let best: Point | undefined;
    for (const { a, b, p } of nearby) {
      const centre = p.add(
        b
          .subtract(a)
          .norm()
          .rotate90()
          .scale(-radius - 4),
      );
      if ((!best || centre.length < best.length) && fits(centre, radius)) best = centre;
    }
    // At corners the perpendicular projection can be on the wrong side
    // of a second bank. Only search the unresolved area around the marker.
    for (let i = 1; i <= 8; i++) {
      const shift = minimumShift + (i * radius) / 4;
      if (best && shift >= best.length) break;
      for (let j = 0; j < 24; j++) {
        const p = advance(origin, heading + (j * Math.PI) / 12, shift);
        if (fits(p, radius)) return p;
      }
    }
    return best;
  }
  const townRadius = reserveRadius || radius * 1.25;
  const nearMouth = (p: Point) => !!estuary && Point.distance(p, estuary.mouth) <= 3 * townRadius;
  // The survey origin can be kilometres from the mouth. Search from the
  // chosen market, keeping the same bank and a dry route to the landing.
  function roomAtMouth(start: Point, plaza: number, dock?: Harbour) {
    if (!estuary || site.population < HAMLET_PORT_LIMIT || !nearMouth(start)) return;
    // Leave room for a waterfront district on a wide channel. On a
    // narrower river keep the bridgehead within reach of the market.
    const desired = estuary.width > MAX_BRIDGE_SPAN
      ? Math.min(townRadius * 1.4, radius * 2.4)
      : townRadius * 0.8;
    for (const clearance of [desired, desired * 0.75]) {
      if (clearance <= plaza || fits(start, clearance)) break;
      for (let i = 1; i <= 8; i++) {
        let best: Point | undefined;
        for (let j = 0; j < 24; j++) {
          const p = advance(start, heading + (j * Math.PI) / 12, (i * clearance) / 4);
          if (!fits(p, clearance) || drySegments(start, p, water)[0]?.[1] !== p) continue;
          if (!dock) return p;
          if (best && Point.distance(p, dock.landing) >= Point.distance(best, dock.landing)) continue;
          const link = connect(p, dock.landing, dock);
          if (link && !link.bridge) best = p;
        }
        if (best) return best;
      }
    }
  }
  // Multi-quay docks can instead serve a town across a short bridge.
  const reserve =
    targetQuays >= 2 &&
    reserveRadius > 0 &&
    site.freshwaterIrrigation &&
    docks.length &&
    docks[0].kind !== 'river' &&
    !markerWet &&
    docks[0].shore.length < reserveRadius
      ? localCentre(reserveRadius)
      : undefined;
  const inlandCentre =
    reserve &&
    reserve.length <= 1.35 * reserveRadius &&
    drySegments(origin, reserve, water)[0]?.[1] === reserve
      ? reserve
      : undefined;
  for (const { t } of ranked) {
    if (!docks.length) break;
    const local = localCentre(t.radius);
    // When a marker sits in an unbuildable sliver of land or water,
    // use the nearest viable berth as a last dry anchor.
    const maxShift = (local ? minimumShift : docks[0].shore.length) + 2 * t.radius + 32;
    let best: { dock: Harbour; centre: Point; angle: number; link: Link; cost: number } | undefined;
    // Prefer the opposite bank when a short bridge leaves the historic
    // waterfront intact. Keep the original search as a fallback.
    if (inlandCentre) {
      for (const dock of docks) {
        const distance = Point.distance(inlandCentre, dock.landing);
        if (distance > reserveRadius * 3 || distance < reserveRadius) continue;
        const angle = bearingTo(inlandCentre, dock.landing);
        const link = connect(advance(inlandCentre, angle, t.radius), dock.landing, dock);
        if (!link?.bridge || Point.distance(link.bridge[1], dock.landing) < 32) continue;
        const cost = distance + Point.distance(...link.bridge);
        if (!best || cost < best.cost) best = { dock, centre: inlandCentre, angle, link, cost };
      }
    }
    // A port grows from a usable landing. A dry survey marker can be
    // well outside the entire settlement, particularly beside FMG rivers.
    // Keep a nearby centre, otherwise search inland from the named bank.
    // A large port can keep a nearby survey marker even without excavation.
    // Only impose that distance on a new centre while trying an inland dock.
    // Prefer the working reach of a generated river to a one-boat
    // landing on a bend a few metres closer to the original marker.
    const berthCredit = input?.river && docks[0].kind === 'river' ? 16 : 0;
    const portReach = docks[0].kind === 'river' ? 0 : shoreReach;
    const walk = Math.max(t.radius + 18, marketWalk, portReach);
    if (
      !best &&
      anchor === 'market' &&
      (focus !== origin || !local || docks.every((d) => Point.distance(local, d.landing) > walk))
    ) {
      // At a generated estuary keep space on both sides of a hamlet's
      // market, even when its first choice is a narrow spit.
      const clearance = input?.river && site.syntheticCoast ? Math.max(26, t.radius) : t.radius;
      const setback = Math.max(
        clearance + 14,
        radius * (site.flags.walls ? 1.65 : 1.1),
        targetQuays ? portReach : 0,
      );
      for (const dock of docks) {
        const normal = dock.inland.atan();
        for (const offset of [0, 0.4, -0.4, 0.8, -0.8]) {
          const centre = advance(dock.landing, normal + offset, setback);
          const cost =
            Point.distance(focus, centre) + 0.2 * Point.distance(focus, dock.shore) + Math.abs(offset) * 8
            - berthCredit * dock.piers.length;
          if ((best && cost >= best.cost) || !fits(centre, clearance)) continue;
          const angle = bearingTo(centre, dock.landing);
          const link = connect(advance(centre, angle, t.radius), dock.landing, dock);
          if (link && !link.bridge) best = { dock, centre, angle, link, cost };
        }
      }
    }
    if (!best) {
      for (const dock of docks) {
        const { landing, inland } = dock;
        const normal = Math.atan2(inland.y, inland.x);
        for (const offset of [null, 0, 0.4, -0.4, 0.8, -0.8]) {
          const centre = offset === null ? local : advance(landing, normal + offset, t.radius + 14);
          // Only a dock-driven relocation needs a shift limit. A narrow island
          // can put the nearest bank much closer than the first buildable centre.
          if (!centre || (offset !== null && centre.length > maxShift)) continue;
          const distance = Point.distance(centre, landing);
          const cost = centre.length + distance * 0.3 - dock.basin.radius - berthCredit * dock.piers.length;
          if (
            distance < t.radius + 8 ||
            (best && cost >= best.cost) ||
            (offset !== null && !fits(centre, t.radius))
          )
            continue;
          const angle = bearingTo(centre, landing);
          const link = connect(advance(centre, angle, t.radius), landing, dock);
          if (!link) continue;
          const total = cost + (link.bridge ? 100 : 0);
          if (!best || total < best.cost) best = { dock, centre, angle, link, cost: total };
        }
      }
    }
    if (!best) continue;
    harbour = best.dock;
    const inland = !best.link.bridge && roomAtMouth(best.centre, t.radius, harbour);
    if (inland) {
      best.centre = inland;
      best.angle = bearingTo(inland, harbour.landing);
      best.link = { a: advance(inland, best.angle, t.radius), b: harbour.landing };
    }
    // Face a real gate onto the quay. Prefer an orientation where the
    // remaining gates already line up with the external approaches.
    const options = t.exits
      .map((angle, i) => {
        const rotation = best.angle - angle;
        const alignment = directions.reduce(
          (sum, d) =>
            sum + Math.max(-1, ...t.exits.map((exit, j) => (i === j ? -1 : Math.cos(exit + rotation - d)))),
          0,
        );
        return { i, rotation, alignment };
      })
      .sort((a, b) => b.alignment - a.alignment);
    add(
      { centre: best.centre, template: t, rotation: options[0].rotation, parent: -1, role: 'core' },
      options[0].i,
    );
    links.push(best.link);
    break;
  }
  if (!stamps.length) {
    // An FMG cell association can put the drawn river kilometres from its
    // marker. Keep the survey fixed and approach the nearest dry bank.
    // A builder settlement without a harbour still belongs on the coast.
    // At an estuary, approach the mouth so both bodies are in the town.
    const coastal = site.syntheticCoast && input && !input.port && (input.river || !input.rivers?.length);
    const target = coastal && junction ? junction : origin;
    const frontage = coastal ? site.shorelines ?? [] : fishingBanks(site, input);
    const nearestBank = anchor === 'market' ? frontage
      .map(([a, b]) => ({ a, b, p: nearestOnSegment(target, a, b) }))
      .sort((u, v) => Point.distance(u.p, target) - Point.distance(v.p, target)) : [];
    for (const { t } of ranked) {
      let centre = localCentre(t.radius);
      // Leave space for the first row of houses on narrow headlands.
      const setback = coastal ? Math.max(32, t.radius + 8) : t.radius + 4;
      if (nearestBank.length && (target !== origin || nearestBank[0].p.length > setback)) {
        for (const { a, b, p } of nearestBank) {
          if (!coastal && p.length > nearestBank[0].p.length + 2 * setback) break;
          const candidate = p.subtract(b.subtract(a).rotate90().norm(setback));
          if (!fits(candidate, coastal ? setback - 5 : t.radius)) continue;
          if (!coastal && !markerWet && drySegments(origin, candidate, water)[0]?.[1] !== candidate) continue;
          centre = candidate;
          break;
        }
      }
      if (!centre) continue;
      centre = roomAtMouth(centre, t.radius) ?? centre;
      const angle =
        !directions.length && nearby.length && nearby[0].p.length < t.radius * 2
          ? bearingTo(centre, nearby[0].p)
          : heading;
      add({ centre, template: t, rotation: angle - t.exits[0], parent: -1, role: 'core' });
      break;
    }
  }
  const core = stamps[0]?.centre ?? origin;
  let bankDistanceM = Infinity;
  for (const [a, b] of banks) {
    const p = nearestOnSegment(core, a, b);
    if (p.length <= limit) bankDistanceM = Math.min(bankDistanceM, Point.distance(core, p));
  }

  // Reserve incoming roads before growing districts. A road may branch
  // at the same gate as a neighbourhood link. Keep the FMG bearing even
  // where a route needs to start at a different gate to clear the water.
  const reach = Math.max((stamps[0]?.template.radius ?? 0) * 1.5, Math.sqrt(site.population) * 3.2);
  // A road just past a crossing can otherwise stop on the far bank.
  // Reserve its dry continuation before placing the next neighbourhood.
  function approachLink(start: Point, end: Point, angle: number, fromMarket = false) {
    if (end.length >= limit) return;
    const link = connect(start, end, harbour, fromMarket);
    if (!link?.bridge || Point.distance(link.bridge[1], end) >= 24) return link;
    for (const length of [60, 24]) {
      const beyond = advance(link.bridge[1], angle, length);
      if (beyond.length >= limit) continue;
      const extended = connect(start, beyond, harbour, fromMarket);
      if (extended?.bridge) return extended;
    }
    return undefined;
  }
  function approach(bearingDeg: number, distance: number) {
    const angle = radians(bearingDeg);
    const gates = exits
      .filter((e) => Math.cos(e.angle - angle) >= 0)
      .sort(
        (a, b) =>
          Point.distance(a.at, core) -
          Point.distance(b.at, core) +
          100 * (Math.cos(b.angle - angle) - Math.cos(a.angle - angle)),
      );
    for (const scale of [1, 0.65, 0.35, 0.15]) {
      for (const exit of gates) {
        const length = Math.max(12, distance * scale);
        const end = advance(exit.at, angle, length);
        const link = approachLink(exit.at, end, angle);
        if (!link) continue;
        links.push({ ...link, bearingDeg });
        return true;
      }
    }
    return false;
  }
  // Recheck only obstructed approaches once using newly available gates.
  function divert(bearingDeg: number) {
    if (approach(bearingDeg, reach * 0.42)) return true;
    // A gate facing along the coast can lead to a short bend inland
    // before the road turns onto its required compass bearing.
    for (const exit of exits) {
      for (const turn of [0, 0.7, -0.7]) {
        const bend = advance(exit.at, exit.angle + turn, 30);
        const end = advance(bend, radians(bearingDeg), Math.max(12, reach * 0.35));
        if (bend.length >= limit || end.length >= limit || Point.distance(end, exit.at) < 12) continue;
        const start = connect(exit.at, bend);
        if (!start || start.bridge) continue;
        const link = approachLink(bend, end, radians(bearingDeg));
        if (!link) continue;
        links.push(start, { ...link, bearingDeg });
        return true;
      }
    }
    return false;
  }
  return {
    atMouth: nearMouth(core),
    docks,
    approachLink,
    bearingTo,
    directions,
    random,
    stamps,
    links,
    exits,
    water,
    edges,
    limit,
    pool,
    harbour,
    nearQuay,
    fits,
    connect,
    add,
    markerWet,
    core,
    bankDistanceM,
    reach,
    approach,
    divert,
    banks,
  };
}

/** Experimental planner. Reserve the entire footprint before looking at a
 * single roof. Only the small catalogue index is needed during planning. */
export function planTemplates(site: Site, catalogue: Template[], seed: number, input?: AzgaarBurgInput) {
  const {
    bearingTo,
    directions,
    random,
    stamps,
    links,
    exits,
    water,
    edges,
    limit,
    pool,
    harbour,
    nearQuay,
    fits,
    connect,
    add: place,
    markerWet,
    core,
    bankDistanceM,
    reach,
    approach,
    divert,
  } = prepareApproaches(site, catalogue, seed, input);
  const terraces: { centre: Point; angle: number; variant: number }[] = [];
  let capacity = stamps[0]?.template.capacity ?? 0,
    buildings = stamps[0]?.template.buildings ?? 0;
  function add(stamp: Stamp, usedExit: number) {
    place(stamp, usedExit);
    capacity += stamp.template.capacity;
    buildings += stamp.template.buildings;
  }
  const pending = site.routes.filter((route) => !approach(route.bearingDeg, reach));
  const trunkCount = links.length;
  // Grow around trunk exits. Prefer compact growth along incoming routes.
  // Reserve smaller layouts for marginal land between the larger centres.
  const frontageTarget = site.population >= 2000 ? Math.floor(site.population * 0.135) : 0;
  while (exits.length && capacity < site.population - frontageTarget && stamps.length < 256) {
    const remaining = site.population - capacity - frontageTarget;
    const reserve = Math.min(11000, site.population * 0.11);
    const infill = remaining <= reserve + 120;
    const band = Math.min(7200, Math.max(950, site.population / 9));
    const desired = infill
      ? Math.min(remaining, 320 + random.float() * 450)
      : Math.min(remaining - reserve, band * (0.3 + random.float() * 0.82));
    const choices = pool
      .filter((t) => t.capacity <= remaining + 100 && (infill || t.exits.length >= 2 || exits.length > 4))
      .map((t) => ({ t, cost: Math.abs(Math.log(t.capacity / desired)) + random.float() * 0.6 }));
    choices.sort((a, b) => a.cost - b.cost);
    const candidates = exits.map((exit) => ({
      exit,
      score: Point.distance(core, exit.at) + random.float() * 80,
    }));
    candidates.sort((a, b) => a.score - b.score);
    let best: { stamp: Stamp; link: Link; exit: Exit; used: number; cost: number } | undefined;
    for (const { t } of choices) {
      for (const { exit } of candidates) {
        for (const offset of [0, 0.55, -0.55, 1.08, -1.08]) {
          const angle = exit.angle + offset;
          const gap = 6 + random.float() * Math.min(20, t.radius / 4);
          for (const length of [gap, gap + 145]) {
            const centre = advance(exit.at, angle, length + t.radius);
            const bearing = bearingTo(core, centre);
            const alignment = Math.max(0, ...directions.map((d) => Math.cos(d - bearing)));
            const cost =
              Point.distance(centre, core) * (1 - 0.16 * alignment) + length * 0.45 + Math.abs(offset) * 40;
            if ((best && cost >= best.cost) || !fits(centre, t.radius)) continue;
            const link = connect(exit.at, advance(exit.at, angle, length));
            if (!link || (length > gap && !link.bridge)) continue;
            const used = random.int(0, t.exits.length);
            const rotation = angle + Math.PI - t.exits[used];
            best = {
              stamp: {
                centre,
                rotation,
                template: t,
                parent: exit.stamp,
                role: infill || t.capacity < 1000 ? 'infill' : 'satellite',
              },
              link,
              exit,
              used,
              cost,
            };
          }
        }
      }
      if (best) break;
    }
    if (!best) break;
    exits.splice(exits.indexOf(best.exit), 1);
    links.push(best.link);
    add(best.stamp, best.used);
  }

  const blocked = pending.filter((route) => !divert(route.bearingDeg)).map((r) => r.bearingDeg);
  // Keep the child links in stamp order for consumers of the plan.
  links.push(...links.splice(0, trunkCount));
  // Close short gaps between neighbouring centres so travel need not
  // always pass back through the parent. Leave space for frontage lanes.
  const paired = new Set<Exit>();
  const bridges = links.filter((l) => l.bridge);
  for (const exit of exits) {
    if (paired.has(exit)) continue;
    let best: { other: Exit; link: Link } | undefined;
    let nearest = 175;
    for (const other of exits) {
      if (other.stamp <= exit.stamp || paired.has(other) || stamps[other.stamp].parent === exit.stamp)
        continue;
      const distance = Point.distance(exit.at, other.at);
      if (distance >= nearest) continue;
      const angle = Math.atan2(other.at.y - exit.at.y, other.at.x - exit.at.x);
      if (Math.cos(exit.angle - angle) < 0.3 || Math.cos(other.angle - angle) > -0.3) continue;
      const link = connect(exit.at, other.at);
      if (!link || (link.bridge && bridges.some((l) => Point.distance(l.bridge![0], link.bridge![0]) < 180)))
        continue;
      best = { other, link };
      nearest = distance;
    }
    if (best) {
      paired.add(exit);
      paired.add(best.other);
      links.push(best.link);
      if (best.link.bridge) bridges.push(best.link);
    }
  }
  // A lane has eight houses with access along its centreline. Keep
  // parcel corners within 16 m, allowing a separate margin at banks.
  const blocks = createBoundsIndex(
    stamps.map((s) => ({ bounds: boundsOfPoints([s.centre], s.template.radius), value: s })),
  );
  const streets = createBoundsIndex(links.map((l) => ({ bounds: boundsOfPoints([l.a, l.b]), value: l })));
  const cells = new Map<number, typeof terraces>();
  const tile = 32;
  const key = (x: number, y: number) => x * 65536 + y;
  // Keep the short access roads clear of earlier lots, and later lots
  // clear of earlier roads. A road can touch the end of its own row.
  type Access = { centre: Point; angle: number; half: number };
  const accesses = new Map<number, Access[]>();
  function throughPlot(plot: { centre: Point; angle: number }, road: Access) {
    const dx = plot.centre.x - road.centre.x,
      dy = plot.centre.y - road.centre.y;
    const u = Math.abs(Math.cos(plot.angle - road.angle)),
      v = Math.abs(Math.sin(plot.angle - road.angle));
    return (
      Math.abs(dx * Math.cos(plot.angle) + dy * Math.sin(plot.angle)) < 11.6 + road.half * u &&
      Math.abs(dy * Math.cos(plot.angle) - dx * Math.sin(plot.angle)) < 10 + road.half * v &&
      Math.abs(dy * Math.cos(road.angle) - dx * Math.sin(road.angle)) < 10 * u + 11.6 * v
    );
  }
  function addToGrid<T>(grid: Map<number, T[]>, item: T & { centre: Point }) {
    const k = key(Math.floor(item.centre.x / tile), Math.floor(item.centre.y / tile));
    const bucket = grid.get(k);
    if (bucket) bucket.push(item);
    else grid.set(k, [item]);
  }
  function placeRow(centre: Point, angle: number, road: Access) {
    const x = Math.floor(centre.x / tile),
      y = Math.floor(centre.y / tile);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++) {
        const others = cells.get(key(i, j));
        if (accesses.get(key(i, j))?.some((link) => throughPlot({ centre, angle }, link))) return false;
        if (others)
          for (const t of others) {
            const dx = centre.x - t.centre.x,
              dy = centre.y - t.centre.y;
            if (dx * dx + dy * dy > 32 * 32) continue;
            // Reject overlapping oriented plots, including rotated corners.
            const u = Math.abs(Math.cos(t.angle - angle)),
              v = Math.abs(Math.sin(t.angle - angle));
            const separate = (a: number) =>
              Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) >= 11.9 * (1 + u) + 10 * v ||
              Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) >= 10 * (1 + u) + 11.9 * v;
            if (!separate(angle) && !separate(t.angle)) return false;
          }
      }
    const bounds = boundsOfPoints([centre], 18);
    if (
      centre.length + 18 > limit ||
      nearQuay(centre, 18) ||
      blocks.query(bounds).some((s) => Point.distance(centre, s.centre) < s.template.radius + 15.6) ||
      streets.query(bounds).some((l) => distanceTo(centre, l.a, l.b) < 16) ||
      edges.query(bounds).some((e) => distanceTo(centre, e.a, e.b) < 18) ||
      inWater(centre, water)
    )
      return false;
    const rx = Math.floor(road.centre.x / tile),
      ry = Math.floor(road.centre.y / tile);
    for (let i = rx - 1; i <= rx + 1; i++)
      for (let j = ry - 1; j <= ry + 1; j++) {
        if (cells.get(key(i, j))?.some((t) => throughPlot(t, road))) return false;
      }
    const row = { centre, angle, variant: random.int(0, 32) };
    terraces.push(row);
    addToGrid(cells, row);
    addToGrid(accesses, road);
    capacity += 48;
    buildings += 8;
    return true;
  }

  // Let minor streets continue beyond the original district, prioritising
  // interstitial land and the harbour before expanding into the countryside.
  const mouths = exits.filter((e) => !paired.has(e));
  stamps.forEach(({ centre, rotation, template }, stamp) => {
    for (const a of template.outlets ?? []) {
      const angle = rotation + a;
      mouths.push({ at: advance(centre, angle, template.radius), angle, stamp });
    }
  });
  const reserveFrontage: Exit[] = [];
  for (const road of links) {
    const distance = Point.distance(road.a, road.b);
    if (distance < 42) continue;
    const angle = bearingTo(road.a, road.b);
    for (let i = 25; i < distance - 12; i += 30 + random.float() * 54) {
      const at = advance(road.a, angle, i);
      if (inWater(at, water)) continue;
      // Thin out rural frontage. Give adjacent blocks in town priority.
      const remote = Point.distance(core, at) > reach * 0.62 && random.bool(0.85);
      for (const side of [-1, 1]) {
        const queue = remote || !random.bool(0.75) ? reserveFrontage : mouths;
        queue.push({ at, angle: angle + (side * Math.PI) / 2, stamp: -1 });
      }
    }
  }
  // Split a lane into short runs. At each bend reserve enough space for
  // corner plots on either side, and try sideways growth before sprawl.
  const branches: { at: Point; angle: number }[] = [];
  const junctions: typeof branches = [];
  function branch(at: Point, angle: number, turn: number, forward: number) {
    const bend = advance(at, angle, forward);
    const next = angle + turn;
    const p = advance(bend, next, 12);
    if (
      drySegments(at, bend, water)[0]?.[1] !== bend ||
      blocks
        .query(boundsOfPoints([at, bend]))
        .some((s) => distanceTo(s.centre, at, bend) < s.template.radius - 0.01)
    )
      return false;
    if (!placeRow(p, next, { centre: advance(at, angle, forward / 2), angle, half: forward / 2 }))
      return false;
    const last = links.at(-1);
    if (last?.a !== at || Point.distance(last.b, bend) > 1e-6) links.push({ a: at, b: bend, lane: true });
    if (Math.abs(turn) > 1) junctions.push({ at: bend, angle });
    branches.push({ at: advance(p, next, 12), angle: next });
    return true;
  }
  function junction(at: Point, angle: number, initial: boolean) {
    const side = random.bool(0.5) ? 1 : -1;
    const distance = initial ? 17 : 12;
    const bend = Math.PI / 2 + (random.float() - 0.5) * 0.045;
    const straight = random.bool(0.34) && branch(at, angle, (random.float() - 0.5) * 0.5, initial ? 6 : 4);
    if (capacity >= site.population) return;
    const left = branch(at, angle, side * bend, distance);
    if (capacity < site.population) branch(at, angle, -side * bend, distance);
    if (capacity < site.population && !straight && (!left || random.bool(0.65)))
      branch(at, angle, (random.float() - 0.5) * 0.55, initial ? 5 : 3);
  }
  mouths.sort((a, b) => Point.distance(a.at, core) - Point.distance(b.at, core));
  for (const { at, angle } of mouths) {
    if (capacity >= site.population) break;
    junction(at, angle, true);
  }
  branches.sort((a, b) => Point.distance(a.at, core) - Point.distance(b.at, core));
  let cursor = 0;
  function expand() {
    while (cursor < branches.length && capacity < site.population) {
      const { at, angle } = branches[cursor++];
      junction(at, angle, false);
    }
  }
  expand();
  // A constrained site may have no free gates. Only then use the spare
  // road frontage, still checking the full dry footprint and access.
  for (const { at, angle } of reserveFrontage) {
    if (capacity >= site.population) break;
    junction(at, angle, true);
    expand();
  }
  // Use the third arm of a T junction if the outward branches have
  // folded back on themselves. Start past the backs of the corner plots.
  for (const { at, angle } of junctions) {
    if (capacity >= site.population) break;
    if (branch(at, angle, 0, 16)) expand();
  }
  // Leave pocket greens on unused dry plots beside streets. The largest
  // tree crown stays inside the eight metre reserve.
  const greens: Point[] = [];
  const laneIndex = createBoundsIndex(
    links.filter((l) => l.lane).map((l) => ({ bounds: boundsOfPoints([l.a, l.b]), value: l })),
  );
  for (const { at, angle } of mouths) {
    if (random.bool(0.48)) continue;
    for (const side of [-1, 1]) {
      const p = advance(at, angle + side * 0.74, 18 + random.float() * 17);
      const bounds = boundsOfPoints([p], 10);
      if (
        p.length + 9 > limit ||
        nearQuay(p, 10) ||
        blocks.query(bounds).some((s) => Point.distance(s.centre, p) < s.template.radius + 9) ||
        streets.query(bounds).some((l) => distanceTo(p, l.a, l.b) < 10) ||
        laneIndex.query(bounds).some((l) => distanceTo(p, l.a, l.b) < 10) ||
        edges.query(bounds).some((e) => distanceTo(p, e.a, e.b) < 10) ||
        inWater(p, water)
      )
        continue;
      const x = Math.floor(p.x / tile),
        y = Math.floor(p.y / tile);
      let clear = true;
      for (let i = x - 1; i <= x + 1 && clear; i++)
        for (let j = y - 1; j <= y + 1; j++) {
          if (cells.get(key(i, j))?.some((t) => Point.distance(t.centre, p) < 24)) clear = false;
        }
      if (clear && !greens.some((g) => Point.distance(g, p) < 17)) greens.push(p);
    }
  }
  return {
    greens,
    markerWet,
    port: site.flags.port,
    harbour,
    coreOffsetM: stamps[0]?.centre.length,
    bankDistanceM: stamps.length && Number.isFinite(bankDistanceM) ? bankDistanceM : undefined,
    stamps,
    terraces,
    links,
    blocked,
    capacity,
    buildings,
    unassigned: Math.max(0, site.population - capacity),
    water,
  };
}
