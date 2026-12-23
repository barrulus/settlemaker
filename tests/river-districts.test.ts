import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createSettlementModel, decodeBurgParam } from '../src/index.js';
import { Polygon } from '../src/geom/polygon.js';
import { Point } from '../src/types/point.js';
import { nearestOnSegment, overlapsWater } from '../src/generator/city-frontage.js';
import { snapshotWaterRings, inWater } from '../src/generator/water-index.js';
import type { ScenePoint } from '../src/scene/scene.js';

const point = ({ x, y }: ScenePoint) => new Point(x, y);

it('keeps Berryboorne Gate’s outer districts dry and connects their streets upstream', async () => {
  const payload = readFileSync(new URL('./fixtures/berryboorne-gate.txt', import.meta.url), 'utf8').trim();
  const { burg, seed } = await decodeBurgParam(payload);
  const stages: string[] = [];
  const model = createSettlementModel(burg, { seed, onStageTiming: t => stages.push(t.stage) });
  const { water, bridges, roads, harbours } = model.scene.layers;
  expect(model.residents.assigned).toBe(259984);
  expect(model.degradedFlags).toEqual([]);
  expect(harbours).toHaveLength(1);
  expect(stages.filter(s => s === 'layout')).toHaveLength(1);
  const rings = snapshotWaterRings(water.rings.map(r => r.map(point)));
  const suburbs = model.districts.filter(d => d.settlementRole === 'urban' && !d.insideWalls && d.character !== 'civic');
  expect(suburbs.length).toBeGreaterThan(1000);
  expect(suburbs.filter(d => overlapsWater(new Polygon(d.boundary.map(point)), rings)).map(d => d.id)).toEqual([]);

  // The old centre had the only bridge. Additional decks must meet streets
  // on both banks without adding any external FMG approaches.
  expect(bridges).toHaveLength(5);
  const streets = roads.filter(r => r.role === 'street');
  const centres = bridges!.map(b => {
    const [a, z] = b.path.map(point);
    const mid = a.add(z).scale(.5);
    expect(inWater(a, rings) || inWater(z, rings)).toBe(false);
    expect(inWater(mid, rings)).toBe(true);
    return mid;
  });
  const links = roads.filter(r => r.kind === 'artery' && r.path.length === 4 && centres.some(p =>
    Point.distance(p, nearestOnSegment(p, point(r.path[1]), point(r.path[2]))) < 1e-5));
  expect(links).toHaveLength(4);
  for (const link of links) for (const end of [link.path[0], link.path.at(-1)!]) {
    expect(streets.some(s => s.path.some(p => p.x === end.x && p.y === end.y))).toBe(true);
  }
  expect(Math.max(...centres.flatMap(p => centres.map(q => Point.distance(p, q))))).toBeGreaterThan(1300);
}, 30000);
