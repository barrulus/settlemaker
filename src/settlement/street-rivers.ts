import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { validateWaterContext } from '../input/water-context.js';
import { templateSite } from './template-site.js';
import { distantPortJunction, MIN_LANDING_WIDTH } from './template-harbour.js';
import { streetScale } from './street-scale.js';
import { riverNetwork } from '../input/river-junctions.js';
import { Point } from '../types/point.js';
import { nearestOnSegment } from '../generator/city-frontage.js';
import { createWaterIndex } from '../generator/water-index.js';
import { boundsOfPoints } from '../geom/bounds.js';

// Local illustration for the street study. Never change a source
// survey in place. Apply one cross-valley displacement to all the channels
// before preparing their banks, so buildings and crossings use the same water.
export function illustrateRivers(input: AzgaarBurgInput, seed: number): AzgaarBurgInput {
  const rivers = input.rivers;
  if (!rivers?.length) return input;
  validateWaterContext(input);
  const growth = streetScale(input.population);
  const reach = Math.min(3800, Math.max(390, Math.sqrt(input.population) * 7));
  const wavelength = 230 * (1 - growth) + growth * Math.min(930, Math.max(320, reach * 0.46));
  const origin = new Point();
  const coast = createWaterIndex(
    (input.coastlineGeometry ?? []).map((r) => r.map((p) => new Point(p.x, p.y))),
  );
  const fixed = rivers
    .flatMap((r) => [r.centreline[0], r.centreline.at(-1)!])
    .map((p) => new Point(p.x, p.y));
  // Find the same exposed junction as the harbour planner before shaping
  // any banks. A lakeside town may be kilometres from the marker and from
  // the nearest point on its river. Only river ports need a navigable width.
  const riverId = input.waterfront?.riverId;
  const portRiver =
    input.port && (input.harbourRiverId ?? (input.harbourWaterKind === 'river' ? riverId : undefined));
  const junction =
    input.port && riverId && !portRiver && input.coastlineGeometry?.length
      ? distantPortJunction(templateSite(input, seed), input)
      : undefined;
  const reference = junction ?? origin;
  const target = !input.port || junction ? riverId : portRiver;
  let nearest = Infinity;
  let axis: Point | undefined;
  let focus = origin;
  let priority = 0;
  for (const { id, centreline, widthsM, widthM } of rivers) {
    const selected = !!target && id === target;
    if (priority && !selected) continue;
    for (let i = 1; i < centreline.length; i++) {
      const a = new Point(centreline[i - 1].x, centreline[i - 1].y),
        b = new Point(centreline[i].x, centreline[i].y);
      if (Point.distance(a, b) <= 0.01) continue;
      // Long, narrow headwaters can put the first usable landing more
      // than a kilometre downstream. Project onto the berthable interval.
      const wa = widthsM?.[i - 1] ?? widthM,
        wb = widthsM?.[i] ?? widthM;
      const berthable = portRiver && Math.max(wa, wb) >= MIN_LANDING_WIDTH;
      const rank = !selected ? 0 : berthable ? 2 : 1;
      if (rank < priority) continue;
      let q: Point;
      if (rank === 2 && Math.min(wa, wb) < MIN_LANDING_WIDTH) {
        const cut = a.add(b.subtract(a).scale((MIN_LANDING_WIDTH - wa) / (wb - wa)));
        q = nearestOnSegment(reference, wa < wb ? cut : a, wa < wb ? b : cut);
      } else q = nearestOnSegment(reference, a, b);
      const distance = Point.distance(reference, q);
      if (rank > priority || distance < nearest) {
        axis = b.subtract(a).norm();
        nearest = distance;
        priority = rank;
        focus = selected && (junction || nearest > reach * 0.4) ? q : origin;
      }
    }
  }
  if (!axis || (!priority && nearest >= reach)) return input;
  const u = axis,
    n = u.rotate90(),
    amp = wavelength * 0.061;
  const phase = ((seed % 997) * 2 * Math.PI) / 997;
  const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
  const { joins } = riverNetwork(input);
  const modified = rivers.map((r, index) => {
    if (!r.courseSource && !r.widthSource && r.meander !== false) return r;
    const { centreline: line, widthsM } = r;
    const centreline: Point[] = [];
    const widths: number[] = [];
    const ends = joins.filter((j) => j.parent === index).map((j) => fixed[2 * j.tributary + 1]);
    const splits = new Map<number, Set<number>>();
    const pinned = new Set<number>();
    const locked = new Set<number>();
    if (ends.length)
      for (let i = 1; i < line.length; i++) {
        const a = new Point(line[i - 1].x, line[i - 1].y),
          b = new Point(line[i].x, line[i].y);
        for (const p of ends) {
          // A join at an existing vertex only fixes that vertex. Locking
          // the segments on both sides left long straight banks in ports.
          if (Point.distance(p, a) < 0.021) pinned.add(i - 1);
          else if (Point.distance(p, b) < 0.021) pinned.add(i);
          else {
            const hit = nearestOnSegment(p, a, b);
            if (Point.distance(p, hit) >= 0.021) continue;
            const length = Point.distance(a, b);
            if (length > 40) {
              const stops = splits.get(i) ?? new Set<number>();
              stops.add(Point.distance(a, hit) / length);
              splits.set(i, stops);
              continue;
            }
            locked.add(i);
            pinned.add(i - 1);
            pinned.add(i);
          }
        }
      }
    let station = 0;
    const spacing = Math.min(10, wavelength / 32);
    for (let i = 1; i < line.length; i++) {
      const a = new Point(line[i - 1].x, line[i - 1].y),
        b = new Point(line[i].x, line[i].y);
      if (i === 1) {
        centreline.push(a);
        widths.push(widthsM?.[0] ?? r.widthM);
      }
      const length = Point.distance(a, b);
      const breaks = splits.get(i);
      const steps =
        locked.has(i) || Point.distance(focus, nearestOnSegment(focus, a, b)) > reach
          ? 1
          : Math.min(512, Math.max(1, Math.ceil(length / spacing)));
      const samples = breaks && joinSamples(steps, breaks);
      for (let j = 1; j <= (samples?.length ?? steps); j++) {
        const t = samples ? samples[j - 1] : j / steps;
        const p = t === 1 ? b : new Point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
        const width = widthsM ? (t === 1 ? widthsM[i] : widthsM[i - 1] * (1 - t) + widthsM[i] * t) : r.widthM;
        let fade = smooth((reach - Point.distance(p, focus)) / (wavelength * 0.65));
        if (fade && !breaks?.has(t) && !locked.has(i) && !(t === 1 && pinned.has(i))) {
          const pad = amp * 6 + width;
          for (const edge of coast.query(boundsOfPoints([p], pad))) {
            const d = Point.distance(p, nearestOnSegment(p, edge.a, edge.b));
            fade = Math.min(fade, smooth((d - width * 0.65 - amp) / (4 * amp)));
          }
          let bankFade = fade;
          for (const q of fixed) {
            const d = Point.distance(q, p);
            fade = Math.min(fade, smooth(d / (amp * 4)));
            bankFade = Math.min(bankFade, smooth(d / 18));
          }
          if (fade > 0) {
            const local = p.subtract(focus);
            const s = (local.dot(u) * Math.PI * 2) / wavelength;
            const wave = 0.8 * Math.sin(s) + 0.28 * Math.sin(1.66 * s + phase) - 0.28 * Math.sin(phase);
            // A tributary perpendicular to the valley has constant s.
            // Bend it across the other axis of the same displacement field.
            const cross = 0.58 * Math.sin((local.dot(n) * 8) / wavelength);
            centreline.push(p.add(n.scale(amp * fade * wave)).add(u.scale(amp * fade * cross)));
            // A smaller, independent variation in the bank spacing keeps
            // the two sides from tracing identical parallel curves.
            const d = station + length * t;
            const ripple = 0.65 * Math.sin(d / 17 + phase) + 0.35 * Math.sin(d / 7.6 - phase);
            // Bank texture must not turn shallow water into a usable port.
            const room =
              portRiver && r.id === portRiver ? Math.abs(width - MIN_LANDING_WIDTH) * 0.65 : Infinity;
            widths.push(width + Math.min(5, width * 0.09, room) * ripple * bankFade);
            continue;
          }
        }
        centreline.push(p);
        widths.push(width);
      }
      station += length;
    }
    return { ...r, centreline, widthsM: widths };
  });
  return { ...input, rivers: modified };
}

// Keep exact junctions inside long survey segments. Drop the nearest
// regular sample to avoid inserting a tiny edge beside each junction.
function joinSamples(steps: number, joins: Set<number>): number[] {
  const stations = new Set(Array.from({ length: steps }, (_, i) => (i + 1) / steps));
  for (const t of joins) {
    const nearest = Math.round(t * steps);
    if (nearest < steps) stations.delete(nearest / steps);
  }
  return [...new Set([...stations, ...joins])].sort((a, b) => a - b);
}
