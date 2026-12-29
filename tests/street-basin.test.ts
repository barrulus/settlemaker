import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Point } from '../src/types/point.js';
import { parseSettlementUrl } from '../src/url/params.js';
import { decodeBurgParam } from '../src/url/codec.js';
import { drySegments, nearestOnSegment } from '../src/generator/city-frontage.js';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import { streetBasin, type Shelter } from '../src/settlement/street-basin.js';
import { planStreets } from '../src/settlement/street-plan.js';
import { templateSite } from '../src/settlement/template-site.js';

async function port(name: string, options: { small?: boolean; population?: number } = {}) {
  const { burg, seed } = await decodeBurgParam(
    readFileSync('tests/fixtures/' + name + '.txt', 'utf8').trim(),
  );
  if (options.small) burg.harbourSize = 'small';
  if (options.population) burg.population = options.population;
  const site = templateSite(burg, seed);
  const { water, quays, links, shelter } = planStreets(site, seed, burg, false);
  const basin = shelter!;
  for (const { axis, polygon } of basin.arms) {
    expect(axis).toHaveLength(4);
    expect(
      site.shorelines!.some(([a, b]) => Point.distance(axis[0], nearestOnSegment(axis[0], a, b)) < 1e-5),
    ).toBe(true);
    for (let i = 1; i < polygon.length; i++) {
      const a = polygon[i - 1],
        b = polygon[i];
      expect(drySegments(a, b, water)).toEqual([]);
      for (const {
        basin: { centre, radius },
      } of quays) {
        expect(pointInPolygon(centre, polygon)).toBe(false);
        expect(Point.distance(centre, nearestOnSegment(centre, a, b))).toBeGreaterThan(radius);
      }
    }
  }
  for (const { a, b, boats } of basin.fishing) {
    expect(
      basin.arms.some(({ polygon }) =>
        polygon.some(
          (p, i) => Point.distance(a, nearestOnSegment(a, p, polygon[(i + 1) % polygon.length])) < 1e-6,
        ),
      ),
    ).toBe(true);
    const direction = b.subtract(a).norm();
    for (const [stern, bow] of boats) {
      const length = Point.distance(stern, bow);
      expect(length).toBeGreaterThanOrEqual(6);
      expect(length).toBeLessThanOrEqual(10);
      expect(bow.subtract(stern).dot(direction)).toBeCloseTo(0);
      expect(Point.distance(stern, nearestOnSegment(stern, a, b))).toBeCloseTo(1.55);
    }
  }
  for (const [a, b] of fleet(basin)) {
    expect(drySegments(a, b, water)).toEqual([]);
    for (const {
      basin: { centre, radius },
    } of quays) {
      expect(Point.distance(centre, nearestOnSegment(centre, a, b))).toBeGreaterThan(radius + 1.2);
    }
  }
  return { site, burg, water, quays, links, basin };
}

function fleet(shelter: Shelter) {
  return shelter.fishing.flatMap(({ a, b, boats }) => [[a, b], ...boats]);
}

describe('sheltered ports on an unexcavated bank', () => {
  it('encloses the freight quays at Berryboorne Gate and leaves the river mouth open', async () => {
    const { basin, quays, site, burg } = await port('berryboorne-gate');
    expect(basin.arms).toHaveLength(2);
    const boats = basin.fishing.flatMap((p) => p.boats);
    expect(boats.length).toBeGreaterThan(100);
    // The closest pair of centre lines must accommodate both beams.
    const crowded = boats.some(([a, b], i) =>
      boats
        .slice(i + 1)
        .some(
          ([c, d]) =>
            Point.distance(a, nearestOnSegment(a, c, d)) < 2.4 ||
            Point.distance(b, nearestOnSegment(b, c, d)) < 2.4 ||
            Point.distance(c, nearestOnSegment(c, a, b)) < 2.4 ||
            Point.distance(d, nearestOnSegment(d, a, b)) < 2.4,
        ),
    );
    expect(crowded).toBe(false);
    const q = quays[0];
    const x = (p: Point) => p.subtract(q.shore).dot(q.inland.rotate90());
    const [left, right] = basin.arms.map(({ axis }) => x(axis[0]));
    expect(quays.length).toBeGreaterThanOrEqual(4);
    expect(quays.every(({ shore }) => x(shore) > left && x(shore) < right)).toBe(true);
    const [a, b] = basin.entrance;
    expect(x(b) - x(a)).toBeGreaterThan(40);
    // The right arm now shields the entrance from the river.
    expect(a.subtract(b).dot(q.inland)).toBeGreaterThan(20);
    expect((x(a) + x(b)) / 2).toBeLessThan((left + right) / 2);
    // Preserve a 24 m fairway on the seaward course between the heads.
    const channel = (x(a) + x(b)) / 2;
    const offshore = a.subtract(q.shore).dot(q.inland) + 32;
    for (const line of fleet(basin)) {
      for (const p of line) {
        if (p.subtract(q.shore).dot(q.inland) < offshore)
          expect(Math.abs(x(p) - channel)).toBeGreaterThan(13);
      }
    }
    const rivers = site.water.slice(burg.coastlineGeometry!.length);
    for (const { polygon } of basin.arms) {
      expect(polygon.every((p) => x(p) < x(new Point(-42, 124)))).toBe(true);
      expect(rivers.some((ring) => polygon.some((p) => pointInPolygon(p, ring)))).toBe(false);
    }
  });

  it('shelters Five Fords with a single mole and scales it to a smaller landing', async () => {
    const large = await port('five-fords');
    const small = await port('five-fords', { small: true });
    expect(large.basin.fishing.flatMap((p) => p.boats).length).toBeGreaterThan(20);
    expect(small.basin.fishing.length).toBeGreaterThan(0);
    for (const { basin, quays } of [large, small]) {
      expect(basin.arms).toHaveLength(1);
      const { axis } = basin.arms[0];
      const { inland, shore } = quays[0];
      const across = inland.rotate90();
      expect(axis[0].subtract(shore).dot(across) * axis[3].subtract(shore).dot(across)).toBeLessThan(0);
    }
    expect(small.basin.arms[0].scale).toBeLessThan(large.basin.arms[0].scale);
  });

  it('fits two narrower quay roots on a closely sampled shore when the waterfront grows', async () => {
    const { basin, quays } = await port('five-fords', { population: 134000 });
    expect(quays.length).toBeGreaterThan(1);
    expect(basin.arms).toHaveLength(2);
    expect(Point.distance(...basin.entrance)).toBeGreaterThan(40);
  });

  it('rejects islands wholly inside a quay, road crossings, survey cuts and river berths', async () => {
    const { site, burg, water, quays, links, basin } = await port('five-fords');
    const { axis } = basin.arms[0];
    const { shore, inland } = quays[0];
    const mid = axis[0].add(axis[1]).scale(0.5);
    const mirror = (p: Point) =>
      p.subtract(inland.rotate90().scale(2 * p.subtract(shore).dot(inland.rotate90())));
    const island = (p: Point) => [
      p.add(new Point(1, 0)),
      p.add(new Point(0, 1)),
      p.subtract(new Point(1, 1)),
    ];
    const { a, b } = basin.fishing[0];
    const rock = a.add(b).scale(0.5);
    const rerouted = streetBasin(site, burg, [...water, island(rock)], quays, links)!;
    expect(rerouted.arms).toEqual(basin.arms);
    expect(fleet(rerouted).every(([c, d]) => Point.distance(rock, nearestOnSegment(rock, c, d)) > 1.4)).toBe(
      true,
    );
    const blocked = [...water, island(mid), island(mirror(mid))];
    expect(streetBasin(site, burg, blocked, quays, links)).toBeUndefined();
    const channel = basin.entrance[1];
    const approach = [...water, island(channel), island(mirror(channel))];
    expect(streetBasin(site, burg, approach, quays, links)).toBeUndefined();
    expect(streetBasin(site, burg, water, quays, [...links, { a: mid, b: mirror(mid) }])).toBeUndefined();
    expect(
      streetBasin({ ...site, surveyRadiusM: shore.length + 50 }, burg, water, quays, links),
    ).toBeUndefined();
    expect(streetBasin(site, burg, water, [{ ...quays[0], kind: 'river' }], links)).toBeUndefined();
  });
});

describe('inland docks', () => {
  async function aldford(roads = '46:local,135:trail,219:local') {
    const params = new URLSearchParams(
      'name=Aldford&pop=10099&seed=336681&walls=1&plaza=1&port=1&oceanBearing=53&harbourSize=large',
    );
    params.set('roads', roads);
    const { burg, seedOverride: seed } = await parseSettlementUrl(params);
    return { burg, seed: seed!, site: templateSite(burg, seed!) };
  }

  it('excavates the generated Aldford coast and brings its four piers inside the basin', async () => {
    const { burg, site, seed } = await aldford();
    expect(site.syntheticCoast).toBeDefined();
    const original = JSON.stringify(site.water);
    const small = planStreets(site, seed, { ...burg, harbourSize: 'small' });
    const plan = planStreets(site, seed, burg);
    expect(small.shelter?.dock).toBeUndefined();
    expect(small.harbour?.piers).toHaveLength(2);
    expect(JSON.stringify(site.water)).toBe(original);
    expect(plan.shelter?.dock).toBeDefined();
    const dock = plan.shelter!.dock!;
    expect(plan.harbour!.piers).toHaveLength(4);
    for (const [root, tip] of plan.harbour!.piers) {
      expect(pointInPolygon(tip, dock)).toBe(true);
      expect(drySegments(root, tip, small.water)).toHaveLength(1);
      expect(drySegments(root, tip, plan.water)).toHaveLength(0);
    }
    expect(plan.links.filter((l) => l.bearingDeg != null).map((l) => l.bearingDeg)).toEqual([46, 135, 219]);
    expect(plan.links.every((l) => drySegments(l.a, l.b, plan.water)[0]?.[1] === l.b)).toBe(true);
    expect(plan.blocked).toEqual([]);
    expect(plan.unassigned).toBe(0);
  });

  it('takes a separate gate to the inland quay instead of shadowing the 46° road to the coast', async () => {
    const { burg, site, seed } = await aldford();
    const { core, links, shelter, quays } = planStreets(site, seed, burg);
    const junction = shelter!.approach!;
    const approach = links.find((l) => l.a === core && l.b === junction)!;
    const highway = links.find((l) => l.bearingDeg === 46)!;
    const direction = junction.subtract(core).norm();
    expect(approach.bearingDeg).toBeUndefined();
    expect(direction.dot(highway.b.subtract(highway.a).norm())).toBeLessThan(Math.cos(Math.PI / 6));
    expect(Point.distance(core, junction)).toBeLessThan(Point.distance(core, highway.b));
    // The approach meets both arms of the perimeter at one real junction.
    expect(links.filter((l) => l.a === junction || l.b === junction)).toHaveLength(3);
    const reachable = new Set([junction]);
    for (const p of reachable) {
      for (const { a, b } of links) {
        if (a === p) reachable.add(b);
        if (b === p) reachable.add(a);
      }
    }
    expect(quays.every((q) => reachable.has(q.landing))).toBe(true);
  });

  it('releases the inland setback when approach roads block both sides of the harbour', async () => {
    const { burg, site, seed } = await aldford('23:local,83:local');
    const plan = planStreets(site, seed, burg);
    const open = planStreets(site, seed, burg, false);
    expect(plan.shelter?.dock).toBeUndefined();
    expect(plan.harbour?.piers).toHaveLength(4);
    expect(Point.distance(plan.core, plan.harbour!.landing)).toBeLessThan(200);
    expect(plan.core).toEqual(open.core);
    expect(plan.water).toEqual(open.water);
    expect(plan.links).toEqual(open.links);
    expect(plan.blocked).toEqual([]);
    expect(plan.unassigned).toBe(0);
  });

  it('fits a compact basin beside Five Fords without moving the market or either royal road', async () => {
    const { burg, seed } = await decodeBurgParam(
      readFileSync('tests/fixtures/five-fords.txt', 'utf8').trim(),
    );
    const site = templateSite(burg, seed);
    const open = planStreets(site, seed, burg, false);
    const plan = planStreets(site, seed, burg);
    expect(plan.shelter?.dock).toBeDefined();
    expect(plan.shelter?.arms).toHaveLength(0);
    expect(plan.quays).toHaveLength(1);
    expect(plan.harbour).toBe(plan.quays[0]);
    expect(plan.shelter!.fishing.length).toBeGreaterThan(0);
    expect(plan.core.length).toBe(0);
    expect(plan.unassigned).toBe(0);
    const roads = (p: typeof plan) =>
      p.links.filter((l) => l.bearingDeg != null).map(({ a, b, bearingDeg }) => ({ a, b, bearingDeg }));
    expect(roads(plan)).toEqual(roads(open));
    expect(Point.distance(plan.core, plan.shelter!.approach!)).toBeLessThan(
      Point.distance(open.core, open.harbour!.landing),
    );
    const basin = plan.quays[0].basin.centre;
    expect(drySegments(basin, plan.core, open.water)).toHaveLength(1);
    expect(drySegments(basin, plan.core, plan.water)[0][0]).not.toBe(basin);
    for (const [a, b] of fleet(plan.shelter!)) expect(drySegments(a, b, plan.water)).toHaveLength(0);
    expect(planStreets(site, seed, { ...burg, harbourSize: 'small' }).shelter?.dock).toBeUndefined();
  });
  it('opens one entrance on the surveyed coast and keeps ships, fishing boats and roads apart', async () => {
    const { site, burg, water: original } = await port('berryboorne-gate');
    const { seed } = await decodeBurgParam(
      readFileSync('tests/fixtures/berryboorne-gate.txt', 'utf8').trim(),
    );
    const before = JSON.stringify(site.water);
    const plan = planStreets(site, seed, burg);
    const { dock, entrance, fishing } = plan.shelter!;
    expect(dock).toBeDefined();
    expect(JSON.stringify(site.water)).toBe(before);
    expect(plan.unassigned).toBe(0);
    expect(plan.quays.length).toBeGreaterThanOrEqual(3);
    expect(fishing.flatMap((f) => f.boats).length).toBeGreaterThan(150);
    expect(entrance).toEqual([dock![0], dock!.at(-1)]);
    const h = plan.harbour!,
      out = entrance[0].add(entrance[1]).scale(0.5);
    // The working quay faces into the dock, away from open water.
    const start = out.add(h.inland.scale(45));
    const end = out.subtract(h.inland.scale(145));
    expect(drySegments(start, end, original).length).toBe(1);
    expect(drySegments(start, end, plan.water)).toHaveLength(0);
    for (const [a, b] of fleet(plan.shelter!)) {
      expect(drySegments(a, b, plan.water)).toHaveLength(0);
      for (const p of [a, b]) expect(Point.distance(p, nearestOnSegment(p, start, end))).toBeGreaterThan(13);
    }
    expect(plan.harbour).toBe(plan.quays[0]);
    for (const q of plan.quays) {
      for (const [root, tip] of q.piers) {
        expect(pointInPolygon(tip, dock!)).toBe(true);
        expect(pointInPolygon(root.add(tip).scale(0.5), dock!)).toBe(true);
        expect(drySegments(root, tip, plan.water)).toHaveLength(0);
      }
      expect(drySegments(q.shore, q.basin.centre, original)).toHaveLength(1);
      expect(drySegments(q.shore, q.basin.centre, plan.water)).toHaveLength(0);
      for (const [a, b] of fleet(plan.shelter!))
        expect(Point.distance(q.basin.centre, nearestOnSegment(q.basin.centre, a, b))).toBeGreaterThan(
          q.basin.radius,
        );
    }
    expect(
      plan.links.filter((l) => !l.bridge).every((l) => drySegments(l.a, l.b, plan.water)[0]?.[1] === l.b),
    ).toBe(true);
    const again = planStreets(site, seed, burg);
    expect(again.shelter).toEqual(plan.shelter);
    expect(again.buildings).toBe(plan.buildings);
  });
});
