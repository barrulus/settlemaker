import { describe, expect, it } from 'vitest';
import { drySegments, nearestOnSegment } from '../src/generator/city-frontage.js';
import { Point } from '../src/types/point.js';
import { bearingVector } from '../src/village/geometry.js';
import { inWater } from '../src/generator/water-index.js';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { withBuilderRiver } from '../src/settlement/builder-river.js';
import { planStreetSettlement } from '../src/settlement/streets.js';
import { parseSettlementUrl } from '../src/url/params.js';

const town: AzgaarBurgInput = {
  name: 'Westford', population: 500, port: false, walls: true, citadel: false,
  temple: false, shanty: false, capital: false, plaza: true, roadBearings: [45, 175, 260],
};

describe('builder water', () => {
  it('accepts a river without a port and distinguishes fishing off from automatic', async () => {
    const { burg } = await parseSettlementUrl(new URLSearchParams('river=1&fishing=0'));
    expect(burg).toMatchObject({ river: true, fishing: false, port: false });
    expect(burg.oceanBearing).toBeUndefined();
    expect((await parseSettlementUrl(new URLSearchParams('river=1'))).burg.fishing).toBeUndefined();
  });

  it('uses the same channel across harbour and fishing choices and protects supplied surveys', () => {
    const input = { ...town, river: true };
    const river = withBuilderRiver(input, 32);
    expect(withBuilderRiver({ ...input, port: true, fishing: true }, 32).rivers).toEqual(river.rivers);
    expect(withBuilderRiver(input, 33).rivers).not.toEqual(river.rivers);
    expect(withBuilderRiver(river, 33)).toBe(river);
    expect(input).not.toHaveProperty('rivers');
  });

  it('rotates an inland river clockwise from north without changing the bends or adding a coast', async () => {
    const { burg } = await parseSettlementUrl(new URLSearchParams('river=1&riverBearing=0'));
    expect(burg.riverBearing).toBe(0);
    expect(burg.oceanBearing).toBeUndefined();
    const course = (riverBearing: number) => withBuilderRiver({ ...burg, riverBearing }, 42).rivers![0];
    const north = course(0), east = course(90);
    expect(north.centreline.at(-1)!.y).toBeLessThan(north.centreline[0].y);
    expect(east.widthsM).toEqual(north.widthsM);
    for (const [i, p] of north.centreline.entries()) {
      expect(east.centreline[i].x).toBeCloseTo(-p.y);
      expect(east.centreline[i].y).toBeCloseTo(p.x);
    }
  });

  it('directs coastal rivers out to sea even with a saved inland bearing', () => {
    const input = { ...town, river: true, oceanBearing: 0 };
    expect(withBuilderRiver({ ...input, riverBearing: 180 }, 7).rivers).toEqual(withBuilderRiver(input, 7).rivers);
  });

  it.each([true, false])('sets the town back from a mouth and grows across a short bridge (port %s)', async port => {
    const { burg, seedOverride: seed } = await parseSettlementUrl(new URLSearchParams({
      name: 'Aldford', pop: '4700', seed: '1479', walls: '1', plaza: '1', citadel: '1', temple: '1',
      oceanBearing: '68', river: '1', harbourSize: 'large', port: port ? '1' : '0',
      roads: '18:main,142:town,267:local',
    }));
    const plan = planStreetSettlement(burg, { seed });
    expect(plan.bankDistanceM).toBeGreaterThan(85);
    expect(!!plan.harbour).toBe(port);
    const [near, far] = plan.links.find(l => l.bridge)!.bridge!;
    expect(Point.distance(near, far)).toBeLessThan(70);
    const across = plan.blocks.filter(b => b.kind === 'homes' && b.lots.length &&
      drySegments(plan.core, b.polygon[0], plan.water).length === 2);
    expect(across.length).toBeGreaterThan(3);
    expect(plan.blocked).toEqual([]);
    expect(plan.unassigned).toBe(0);
  });

  it.each([4, 7])('connects a short spit without a supplied cross-river road (seed %i)', seed => {
    const plan = planStreetSettlement({
      ...town, population: 4200, port: true, river: true, oceanBearing: 90,
      harbourSize: 'small', roadBearings: [], citadel: true,
    }, { seed });
    // Seed 7 needs a shorter approach before the sea. On seed 4 the
    // first houses face the continuation beyond the bridge apron.
    const spans = plan.links.filter(l => l.bridge);
    expect(spans).toHaveLength(1);
    const [a, b] = spans[0].bridge!;
    const landing = Point.distance(plan.core, a) < Point.distance(plan.core, b) ? b : a;
    expect(plan.blocks.some(block => block.kind === 'homes' && block.lots.length &&
      block.polygon.some(p => Point.distance(p, landing) < 60 &&
        drySegments(plan.core, p, plan.water).length === 2))).toBe(true);
    expect(plan.unassigned).toBe(0);
  });

  it.each([25, 777353])('shares the north road at Aldford and keeps the relocated pier accessible (seed %i)', async seed => {
    const { burg } = await parseSettlementUrl(new URLSearchParams({
      name: 'Aldford', pop: '90', seed: String(seed), walls: '1', plaza: '1', citadel: '1', port: '1',
      oceanBearing: '167', river: '1', harbourSize: 'large', fishing: '0', biome: 'temperate',
      roads: '326:royal,109:royal,173:trail,289:town',
    }));
    const plan = planStreetSettlement(burg, { seed });
    expect(plan.unassigned).toBe(0);
    expect(plan.blocked).toEqual([]);
    // At 777353 the flare moves the pier east of the returning track.
    // At 25 the track still lines up and can end at the landing.
    expect(plan.exits).toHaveLength(seed === 25 ? 3 : 4);
    const approach = (deg: number) => plan.links.find(l => l.bearingDeg === deg)!;
    for (const deg of [326, 109, 173, 289]) {
      const { a, b } = approach(deg);
      expect(b.subtract(a).norm().dot(bearingVector(deg))).toBeCloseTo(1);
    }
    const fork = approach(289).a;
    expect(Point.distance(fork, plan.core)).toBeGreaterThan(100);
    expect(plan.links.some(l => l.a === approach(326).b && l.b === fork)).toBe(true);
    const access = plan.links.filter(l => l.a === approach(173).b);
    expect(access).toHaveLength(1);
    if (seed === 25) expect(access[0].b).toBe(plan.harbour!.landing);
    else expect(plan.links.some(l => l.a === plan.core && l.b === plan.harbour!.landing)).toBe(true);
    for (const { a, b } of plan.links) expect(drySegments(a, b, plan.water)[0]?.[1]).toBe(b);

    const through = planStreetSettlement({ ...burg, roadBearings: burg.roadBearings!.map(
      r => typeof r === 'number' ? r : { ...r, through: true },
    ) }, { seed });
    expect(through.exits).toHaveLength(4);
    expect(through.links.filter(l => l.bearingDeg != null && l.a === through.core)).toHaveLength(4);
  });

  it.each([
    [4500, 27], // Aldford's footpath originally followed the channel for 114 m.
    [1000, 0],  // A short approach leaves little room to turn at the near bank.
    [8000, 105], // The royal road grazes a meander and can stay on dry land.
  ])('fits bridges to both banks at population %i and bearing %i', async (population, bearing) => {
    const params = new URLSearchParams({
      name: 'Aldford', pop: String(population), seed: '910671', walls: '1', plaza: '1',
      river: '1', riverBearing: String(bearing), fishing: '1', roads: '343:main,110:royal,252:footpath',
    });
    const { burg, seedOverride } = await parseSettlementUrl(params);
    const plan = planStreetSettlement(burg, { seed: seedOverride, farmland: true });
    const crossings = plan.links.filter(l => l.bridge);
    expect(crossings.length).toBeGreaterThan(0);
    expect(plan.blocked).toEqual([]);
    expect(plan.unassigned).toBe(0);
    expect(plan.exits).toHaveLength(3);
    for (const degrees of [343, 110, 252]) {
      const road = plan.links.find(l => l.bearingDeg === degrees)!;
      expect(road.b.subtract(road.a).norm().dot(bearingVector(degrees))).toBeCloseTo(1);
    }
    if (bearing === 27) {
      expect(crossings).toHaveLength(2);
      const footbridge = crossings.find(l => l.pathWidth === 1.2)!;
      expect(plan.links.filter(l => l.b === footbridge.a)).toHaveLength(1);
      expect(plan.links.find(l => l.b === footbridge.a)?.pathWidth).toBe(1.2);
      expect(plan.links.find(l => l.a === footbridge.b)?.bearingDeg).toBe(252);
    }
    for (const link of crossings) {
      const [near, far] = link.bridge!;
      const axis = far.subtract(near).norm();
      const dry = drySegments(link.a, link.b, plan.water);
      expect(dry).toHaveLength(2);
      expect([dry[0][1], dry[1][0]]).toEqual(link.bridge);
      expect(Point.distance(near, far)).toBeLessThan(1.15 * (25 + Math.sqrt(population) * .42));
      for (const end of [near, far]) {
        const banks = plan.water.flatMap(ring => ring.map((a, i) => [a, ring[(i + 1) % ring.length]]))
          .filter(([a, b]) => Point.distance(end, nearestOnSegment(end, a, b)) < .001);
        expect(banks.length).toBeGreaterThan(0);
        for (const [a, b] of banks) expect(Math.abs(axis.dot(b.subtract(a).norm()))).toBeLessThan(.2);
      }
    }
  });

  for (const population of [40, 4200]) {
    for (const [kind, water] of [
      ['river', { river: true }],
      ['coast', { oceanBearing: 0 }],
      ['estuary', { river: true, oceanBearing: 90 }],
    ] as const) {
      it(`supports independent harbours and fishing for ${kind} maps with ${population} residents`, () => {
        const input = { ...town, ...water, population };
        for (const harbourSize of [undefined, 'small', 'large'] as const) {
          const port = !!harbourSize;
          const plan = (fishing: boolean) =>
            planStreetSettlement({ ...input, port, harbourSize, fishing }, { seed: 7 });
          const off = plan(false), on = plan(true);
          expect(on.core).toEqual(off.core);
          expect(on.buildings).toBeGreaterThan(0);
          expect(inWater(on.core, on.water)).toBe(false);
          expect(on.harbour?.kind).toBe(port ? kind === 'river' ? 'river' : 'ocean' : undefined);
          expect(off.harbour).toEqual(on.harbour);
          expect(off.quays.some(q => q.fishing)).toBe(false);
          expect(off.shelter?.fishing.length ?? 0).toBe(0);
          expect(on.quays.some(q => q.fishing) || !!on.shelter?.fishing.length).toBe(true);
          for (const quay of on.quays) {
            expect(inWater(quay.landing, on.water)).toBe(false);
            for (const [, tip] of quay.piers) expect(inWater(tip, on.water)).toBe(true);
          }
        }
      });
    }
  }

  it('reserves a longer working quay for a large river port even in a hamlet', () => {
    const piers = (harbourSize: 'small' | 'large') => planStreetSettlement(
      { ...town, population: 40, river: true, port: true, harbourSize }, { seed: 7 },
    ).harbour!.piers;
    expect(piers('large').length).toBeGreaterThan(piers('small').length);
  });

  it.each([
    { seed: 312, population: 40, oceanBearing: 90, roadBearings: [45, 175, 260], port: false },
    { seed: 10, population: 85, oceanBearing: 290, roadBearings: [150, 286], port: true },
  ])('leaves room for houses at a narrow river mouth (seed $seed)', ({ seed, ...input }) => {
    const plan = planStreetSettlement({ ...town, ...input, river: true, fishing: true, harbourSize: 'small' }, { seed });
    expect(plan.unassigned).toBe(0);
    expect(plan.buildings).toBeGreaterThan(0);
  });
});
