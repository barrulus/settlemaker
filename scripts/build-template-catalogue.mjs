// Offline experiment. Keep these assets out of the production engine bundle.
import { createSettlementModel } from '../dist/index.js';
import { finishDistrict } from './template-boundaries.mjs';
import { Point } from '../dist/types/point.js';
import { drySegments } from '../dist/generator/city-frontage.js';
import { snapshotWaterRings } from '../dist/generator/water-index.js';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const destination = resolve(process.argv[2] ?? 'output/templates');
await mkdir(destination, { recursive: true });
const catalogue = [];
for (const population of [60, 130, 280, 650, 1500, 3200, 5800, 9200]) {
  for (let variant = 0; variant < 4; variant++) {
    const seed = 912 + population + variant;
    const roadBearings = [
      [0, 120, 240],
      [0, 92, 175, 265],
      [0, 85, 165, 215, 305],
      [0, 64, 204, 290],
    ][variant];
    const input = {
      name: 'Template',
      population,
      port: false,
      walls: false,
      engine: 'city',
      plaza: true,
      temple: variant !== 0,
      capital: false,
      shanty: false,
      citadel: false,
      roadBearings,
    };
    const model = createSettlementModel(input, { seed, farmland: false });
    const { buildings: all, roads, greens, ground, vegetation } = model.scene.layers;
    const points = all.filter((b) => b.kind !== 'farm').flatMap((b) => b.ring);
    const xs = points.map((p) => p.x),
      ys = points.map((p) => p.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
      cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const xy = (p) => [Math.round((p.x - cx) * 10) / 10, Math.round((p.y - cy) * 10) / 10];
    // A distant farmhouse can almost double the space reserved for a
    // neighbourhood. Cut at a dense block edge and count only complete lots.
    const outer = (b) => Math.max(...b.ring.map((p) => Math.hypot(...xy(p))));
    const sorted = all.map(outer).sort((a, b) => a - b);
    const radius = Math.ceil(sorted[Math.floor(sorted.length * 0.78)]) + 3;
    // A circle is useful for fast clearance tests, but it should not
    // prescribe a neighbourhood's skyline. Stop building along a few
    // irregular approaches, keeping whole plots on both sides of a street.
    const gardens = [];
    const buildings = all.filter((b) => {
      if (b.kind === 'farm' || outer(b) > radius - 3) return false;
      if (radius < 70 || b.kind === 'market') return true;
      const [x, y] = xy(b.ring[0]);
      const a = Math.atan2(y, x);
      const edge = Math.max(0, Math.sin(3 * a + seed) + 0.6 * Math.cos(5 * a - seed) + 0.25 * Math.sin(8 * a));
      if (Math.hypot(x, y) < radius * (1 - 0.24 * edge)) return true;
      gardens.push(b.ring.map(xy));
      return false;
    });
    const ids = new Set(buildings.map((b) => b.id));
    const capacity = model.buildings.reduce((total, b) => total + (ids.has(b.id) ? b.capacity : 0), 0);
    const streets = roads.map((r) => [r.role === 'trunk' ? 1 : 0, r.path.map(xy)]);
    // Normalise through roads to outward paths. Connectors join the
    // same paths at the edge of the reserved footprint.
    const exits = [];
    for (const [trunk, line] of streets) {
      if (!trunk || line.length < 2) continue;
      if (Math.hypot(...line[0]) > Math.hypot(...line.at(-1))) line.reverse();
      const j = line.findIndex((p) => Math.hypot(...p) >= radius);
      if (j < 1) continue;
      const [x, y] = line[j - 1],
        dx = line[j][0] - x,
        dy = line[j][1] - y;
      const a = dx * dx + dy * dy,
        b = x * dx + y * dy;
      const t = (Math.sqrt(b * b + a * (radius * radius - x * x - y * y)) - b) / a;
      const end = [x + t * dx, y + t * dy];
      line.splice(j, line.length, end);
      exits.push(Math.atan2(end[1], end[0]));
    }
    if (!capacity || model.residents.unassigned) continue;
    const data = {
      roofs: buildings.map((b) => b.ring.map(xy)),
      trees: vegetation
        .map((tree) => [...xy(tree.at), Math.round(tree.scale * 4) / 10])
        .filter(([x, y, r]) => Math.hypot(x, y) + r < radius),
      markets: buildings.flatMap((b, i) => (b.kind === 'market' ? [i] : [])),
      squares: greens.filter((g) => g.purpose === 'civic' && g.surface === 'paved').map((g) => g.ring.map(xy)),
      parks: greens.filter((g) => !g.surface && g.purpose !== 'private').map((g) => g.ring.map(xy)),
      paving: [
        ...(ground ?? []).filter((g) => g.surface === 'paved'),
        ...greens.filter((g) => g.surface === 'paved'),
      ].map((g) => g.ring.map(xy)),
      streets,
    };
    // Set aside the open plots for small planted gardens. Never count a
    // garden towards capacity. Render the adjoining streets over the trees.
    for (const [i, ring] of gardens.entries()) {
      const x = ring.reduce((n, p) => n + p[0], 0) / ring.length;
      const y = ring.reduce((n, p) => n + p[1], 0) / ring.length;
      if (i % 4 !== 0) data.trees.push([x, y, 1.5 + (i % 4) * 0.31]);
      if (i % 3 !== 0) data.parks.push(ring);
    }
    // Add outlets from peripheral lanes when the original trunk network
    // does not branch enough. Test a clear strip through the roof polygons.
    const roofs = snapshotWaterRings(data.roofs.map((ring) => ring.map(([x, y]) => new Point(x, y))));
    const ends = streets
      .flatMap(([, line]) => [line[0], line.at(-1)])
      .filter((p) => Math.hypot(...p) < radius && Math.hypot(...p) > radius * 0.56)
      .sort((p, q) => Math.hypot(...q) - Math.hypot(...p));
    for (const [x, y] of ends) {
      if (exits.length >= 5) break;
      const angle = Math.atan2(y, x);
      if (exits.some((a) => Math.cos(a - angle) > 0.65)) continue;
      const u = Math.cos(angle),
        v = Math.sin(angle);
      const end = [radius * u, radius * v];
      if (
        ![-1.5, 0, 1.5].every((d) => {
          const a = new Point(x + d * v, y - d * u),
            b = new Point(end[0] + d * v, end[1] - d * u);
          const dry = drySegments(a, b, roofs);
          return dry.length === 1 && dry[0][0] === a && dry[0][1] === b;
        })
      )
        continue;
      streets.push([1, [[x, y], end]]);
      exits.push(angle);
    }
    const outlets = finishDistrict(data, radius, exits);
    await writeFile(resolve(destination, seed + '.json'), JSON.stringify(data));
    catalogue.push({ seed, radius, exits, outlets, capacity, buildings: buildings.length });
  }
}
await writeFile(resolve(destination, 'index.json'), JSON.stringify(catalogue));
console.log(catalogue.map((t) => [t.seed, t.radius, t.capacity, t.exits.length]));
