import { Point } from '../types/point.js';
import { reservation, type StreetLandmark } from '../settlement/street-landmarks.js';
import type { Block } from '../settlement/street-plan.js';
import { landmarkMarks, landmarkSlots } from './medieval-landmarks.js';
import type { RenderTheme } from './render-theme.js';

/** Fit the painted elevation to the empty space in its block. Use the same
 * street, wall and home clearance tests as the planner without moving a lot. */
export function medievalSite(
  site: StreetLandmark,
  block: Block,
  walls: { a: Point; b: Point }[],
  theme: RenderTheme,
  region?: string,
) {
  const id = site.compound ? 'sm-city-' + site.compound : site.symbol.split('--')[0];
  if (!landmarkSlots.test(id) || site.kind === 'warehouse') return site;
  const anchored =
    site.access ||
    site.primary ||
    site.compound ||
    site.kind === 'bathhouse' ||
    site.kind === 'temple-hall' ||
    site.kind === 'castle-keep' ||
    site.kind === 'palace-hall';
  const marks = landmarkMarks(id, theme, 0, site.angle, region);
  const points = marks.flatMap((m) => m.points);
  const { polygon, lots } = block;
  const nearby = walls.filter(({ a, b }) => {
    const { x, y } = site.centre;
    return (
      x >= Math.min(a.x, b.x) - 50 &&
      x <= Math.max(a.x, b.x) + 50 &&
      y >= Math.min(a.y, b.y) - 50 &&
      y <= Math.max(a.y, b.y) + 50
    );
  });
  let best = site;
  let score = 0;
  // The silhouette of a stepped gable often fits better on the page
  // axes. Compounds must always keep their original gate bearing.
  for (const angle of anchored ? [site.angle] : [site.angle, 0]) {
    const u = new Point(Math.cos(angle), Math.sin(angle));
    const xs = points.map(([x, y]) => x * u.x + y * u.y);
    const ys = points.map(([x, y]) => y * u.x - x * u.y);
    const w = Math.max(...xs) - Math.min(...xs) + 5;
    const h = Math.max(...ys) - Math.min(...ys) + 5;
    // Even a concave block with little spare frontage can keep the
    // surveyed drawing. Only replace it when the new fit buys us space.
    if (angle === site.angle) score = Math.min(site.width / w, site.height / h) * 0.99;
    const limit = Math.sqrt((site.width * site.height) / (w * h)) * (site.compound ? 1.16 : 1.68);
    const shifts = site.access ? [0] : [0, -1.6, 1.6, -3.2, 3.2];
    for (const dx of shifts)
      for (const dy of shifts) {
        const centre = new Point(site.centre.x + dx, site.centre.y + dy);
        const penalty = 1 - 0.016 * Math.hypot(dx, dy);
        let low = score / penalty,
          high = limit;
        if (low >= high) continue;
        for (let step = 0; step < 8; step++) {
          const scale = (high + low) / 2;
          const box = reservation(centre, u, w * scale, h * scale);
          let clear = box.inside(polygon) && !nearby.some((edge) => box.touches(edge, 5));
          for (let i = 0; clear && i < lots.length; i += 8) clear = !box.overlaps(lots, i);
          if (clear) low = scale;
          else high = scale;
        }
        if (low * penalty > score + 1e-6) {
          score = low * penalty;
          best = { ...site, centre, angle, width: w * low, height: h * low };
        }
      }
  }
  return best === site ? site : { ...best, artFit: true };
}

/** Low service roofs and market booths on unused frontages. These belong
 * to the landmark drawing and never enter the settlement's household list. */
export function medievalYard(site: StreetLandmark, block: Block, walls: { a: Point; b: Point }[]) {
  const { polygon, lots } = block;
  const booths = site.kind === 'market-hall';
  const max = site.access ? 10 : booths ? 7 : 4;
  const buildings: {
    centre: Point;
    angle: number;
    width: number;
    height: number;
    variant: number;
    symbol: string;
    artFit: true;
  }[] = [];
  const edges: { a: Point; b: Point }[] = [];
  function reserve({ centre, angle, width, height }: Pick<StreetLandmark, 'centre' | 'angle' | 'width' | 'height'>) {
    const c = (Math.cos(angle) * width) / 2,
      s = (Math.sin(angle) * width) / 2;
    const x = (Math.sin(angle) * height) / 2,
      y = (Math.cos(angle) * height) / 2;
    const points = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([u, v]) => new Point(centre.x + u * c - v * x, centre.y + u * s + v * y));
    for (let i = 0; i < 4; i++) edges.push({ a: points[i], b: points[(i + 1) % 4] });
    edges.push({ a: points[0], b: points[2] });
  }
  reserve(site);
  const building = reservation(
    site.centre,
    new Point(Math.cos(site.angle), Math.sin(site.angle)),
    site.width,
    site.height,
  );
  const access = site.access && { a: site.centre, b: site.access };
  const fronts = polygon
    .map((b, i) => {
      const a = polygon.at(i - 1)!;
      return { a, b, length: Math.hypot(b.x - a.x, b.y - a.y) };
    })
    .sort((a, b) => b.length - a.length);
  for (const { a, b, length } of fronts) {
    if (length < 2) continue;
    const u = new Point((b.x - a.x) / length, (b.y - a.y) / length);
    const angle = Math.atan2(u.y, u.x);
    const height = booths ? 3.3 : 4.45;
    for (let t = 0; t <= length; t += 1.1) {
      if (buildings.length >= max) return buildings;
      const centre = new Point(a.x + t * u.x - (height / 2 + 0.95) * u.y, a.y + t * u.y + (height / 2 + 0.95) * u.x);
      if (building.touches({ a: centre, b: centre }, 0)) continue;
      const variant = (block.seed + buildings.length) >>> 0;
      const width = booths ? 4.35 : 5.45 + (variant % 4) * 0.62;
      const box = reservation(centre, u, width, height);
      if (
        !box.inside(polygon) ||
        edges.some((e) => box.touches(e, 0.7)) ||
        (access && box.touches(access, 2.4)) ||
        walls.some((e) => box.touches(e, 5))
      )
        continue;
      let free = true;
      for (let i = 0; free && i < lots.length; i += 8) free = !box.overlaps(lots, i);
      if (!free) continue;
      const item = {
        centre,
        angle,
        width,
        height,
        variant: variant % 5,
        symbol: booths ? 'sm-market-booth' : 'sm-service-wing',
        artFit: true as const,
      };
      buildings.push(item);
      reserve(item);
      t += width - 0.5;
    }
  }
  return buildings;
}
