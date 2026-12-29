import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Point } from '../src/types/point.js';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { templateSite } from '../src/settlement/template-site.js';
import { planStreetSettlement } from '../src/settlement/streets.js';
import { planStreets } from '../src/settlement/street-plan.js';
import { decodeBurgParam } from '../src/url/codec.js';
import { drySegments, nearestOnSegment } from '../src/generator/city-frontage.js';
import { inWater } from '../src/generator/water-index.js';
import { waterBoundarySegments } from '../src/village/water-boundary.js';

function riverBurg(population: number): AzgaarBurgInput {
  return {
    name: 'Distant port',
    population,
    engine: 'village',
    port: true,
    plaza: false,
    citadel: false,
    capital: false,
    shanty: false,
    walls: false,
    temple: false,
    harbourWaterKind: 'river',
    harbourRiverId: 'main',
    harbourSize: 'small',
    rivers: [
      { id: 'main', centreline: [new Point(940, -2000), new Point(940, 2000)], widthM: 40, meander: false },
    ],
  };
}

describe('street port siting', () => {
  it('gives Asgeirhavn a waterfront district on its own side of the wide lake outlet', async () => {
    const { burg, seed } = await decodeBurgParam(readFileSync('tests/fixtures/asgeirhavn.txt', 'utf8').trim());
    const plan = planStreetSettlement(burg, { seed });
    const dock = plan.harbour!;
    // The marker is almost 5 km away. Measure from the surveyed corner.
    const corner = new Point(4890.719, -1267.930);
    expect(dock.kind).toBe('lake');
    expect(Point.distance(dock.shore, corner)).toBeGreaterThan(250);
    expect(inWater(corner.add(new Point(-20, 25)), plan.water)).toBe(true);
    expect(inWater(corner.add(new Point(-100, 100)), plan.water)).toBe(false);
    const [arm] = plan.shelter!.arms;
    expect(arm.axis[0].x).toBeGreaterThan(dock.shore.x);
    expect(plan.shelter!.entrance.every(p => p.x < dock.shore.x)).toBe(true);
    expect(plan.bankDistanceM).toBeGreaterThan(150);
    expect(Point.distance(plan.core, dock.landing)).toBeLessThan(270);
    expect(plan.links.some(l => l.b === dock.landing)).toBe(true);
    expect(drySegments(plan.core, dock.landing, plan.water)).toEqual([[plan.core, dock.landing]]);
    expect(plan.links.some(l => l.bridge)).toBe(false);
    expect(plan.blocks.some(b => b.fortified && b.lots.length)).toBe(true);
    expect(plan.exits).toHaveLength(2);
    expect(plan.blocked).toEqual([]);
    expect(plan.unassigned).toBe(0);
  });

  it.each([-780, 780])('rounds both banks and shields the entrance from the river at x = %i', x => {
    const centreline = [new Point(x, 2000), new Point(x, -200)];
    if (x < 0) centreline.reverse();
    const input: AzgaarBurgInput = {
      ...riverBurg(5000), engine: 'auto', walls: true, plaza: true,
      harbourSize: 'large', harbourWaterKind: 'ocean', harbourRiverId: undefined,
      waterfront: { riverId: 'main', shoreKind: 'ocean' },
      coastlineGeometry: [[
        new Point(3000, 0), new Point(-3000, 0), new Point(-3000, -3000), new Point(3000, -3000),
      ]],
      rivers: [{ id: 'main', widthM: 180, meander: false, centreline }],
    };
    const saved = JSON.stringify(input);
    const plan = planStreetSettlement(input, { seed: 123, bends: false });
    expect(JSON.stringify(input)).toBe(saved);
    const dock = plan.harbour!;
    const side = Math.sign(x);
    expect((x - dock.shore.x) * side).toBeGreaterThan(240);
    expect((plan.shelter!.arms[0].axis[0].x - dock.shore.x) * side).toBeGreaterThan(0);
    expect(plan.shelter!.entrance.every(p => (p.x - dock.shore.x) * side < 0)).toBe(true);
    const unbuilt = planStreetSettlement({ ...input, port: false, waterfront: undefined }, { seed: 123, bends: false });
    expect(unbuilt.water).toEqual(plan.water);
    for (const sign of [-1, 1]) {
      const at = (d: number) => new Point(x + sign * (90 + d), d);
      expect(inWater(at(15), plan.water)).toBe(true);
      expect(inWater(at(55), plan.water)).toBe(false);
      const bank = plan.water.flat().filter(p => p.y >= 0 && p.y <= 110 && (p.x - x) * sign > 0 &&
        Math.abs(p.x - x) <= 200);
      expect(bank.length).toBeGreaterThan(8);
      for (let i = 1; i + 1 < bank.length; i++) {
        const incoming = bank[i].subtract(bank[i - 1]).norm();
        const outgoing = bank[i + 1].subtract(bank[i]).norm();
        expect(incoming.dot(outgoing)).toBeGreaterThan(0.97);
      }
    }
    expect(plan.unassigned).toBe(0);
  });

  it('keeps Ormanlı on Sazçay Fork with working piers on the lake', async () => {
    const { burg, seed } = await decodeBurgParam(readFileSync('tests/fixtures/ormanli.txt', 'utf8').trim());
    const plan = planStreetSettlement(burg, { seed });
    const line = burg.rivers!.find((river) => river.id === burg.waterfront!.riverId)!.centreline;
    const river = line.map(({ x, y }) => new Point(x, y));
    const distance = (p: Point) =>
      Math.min(...river.slice(1).map((b, i) => Point.distance(p, nearestOnSegment(p, river[i], b))));
    const dock = plan.harbour!;
    // The FMG marker is 3.7 km away. Check the banks through town, excluding
    // the lake itself and the short taper where the channel meets the shore.
    const surveyed = planStreetSettlement(burg, { seed, bends: false });
    const bankOffset = (s: typeof plan) => {
      const banks = s.water.flat().filter((p) => p.y < dock.shore.y - 60 && Point.distance(p, dock.shore) < 360);
      return Math.max(...banks.map(distance));
    };
    expect(bankOffset(surveyed)).toBeLessThan(3);
    expect(bankOffset(plan)).toBeGreaterThan(12);
    expect(Point.distance(dock.shore, surveyed.harbour!.shore)).toBeLessThan(0.01);
    expect(dock.kind).toBe('lake');
    expect(distance(plan.core)).toBeLessThan(100);
    expect(distance(dock.shore)).toBeLessThan(50);
    expect(inWater(plan.core, plan.water)).toBe(false);
    expect(dock.piers.length).toBeGreaterThan(0);
    expect(dock.piers.every(([, tip]) => inWater(tip, plan.water))).toBe(true);
    expect(plan.links.some((l) => l.b === dock.landing && !l.bridge)).toBe(true);
    expect(plan.links.some((l) => l.bridge)).toBe(true);
    expect(plan.blocked).toEqual([]);
    expect(plan.unassigned).toBe(0);
  });

  it.each([200, 210])('shelters a large lake port beside a wide river (offset %i)', offset => {
    // A reduced Ost Doril survey. Small changes to the river mouth leave
    // different lengths of exposed bank on the first coastal segment.
    const input: AzgaarBurgInput = {
      ...riverBurg(5464),
      walls: true,
      capital: true,
      citadel: true,
      roadBearings: [213, 343],
      harbourSize: 'large',
      harbourWaterKind: 'lake',
      harbourRiverId: undefined,
      waterfront: { riverId: 'main', shoreKind: 'lake' },
      coastlineGeometry: [[
        ...[-2000, -120, -80, -40, 0, 40, 80, 120, 160, 200, 2000].map(y => new Point(1200 - 0.43 * y, y)),
        new Point(4000, 2000), new Point(4000, -2000),
      ]],
      rivers: [{
        id: 'main', widthM: 384, meander: false,
        centreline: [new Point(-1800, -offset - 1290), new Point(2400, -offset + 516)],
      }],
    };
    const plan = planStreetSettlement(input, { seed: 4, bends: false });
    const dock = plan.harbour!;
    expect(dock.kind).toBe('lake');
    expect(dock.piers).toHaveLength(4);
    expect(plan.shelter?.arms).toHaveLength(1);
    expect(plan.links.some(l => l.b === dock.landing && !l.bridge)).toBe(true);
    expect(plan.unassigned).toBe(0);
    // Both the harbour and the opposite-bank framing point must lie on
    // the correct side of the surveyed channel, without cutting a new bank.
    const bank = (p: Point) => (p.y + offset - 0.43 * (p.x - 1200)) / Math.hypot(1, 0.43);
    expect(bank(plan.oppositeBank!)).toBeCloseTo(-192);
    expect(plan.shelter!.arms[0].polygon.every(p => bank(p) > 192)).toBe(true);
    expect(dock.piers.flat().every(p => bank(p) > 192)).toBe(true);
    const small = planStreetSettlement({ ...input, harbourSize: 'small' }, { seed: 4, bends: false });
    expect(small.harbour!.piers.length).toBeLessThanOrEqual(2);
    expect(small.water).toEqual(plan.water);
  });

  it('uses the named river mouth on a long coast and ignores a disconnected channel', () => {
    const town = riverBurg(4000);
    const input: AzgaarBurgInput = {
      ...town,
      harbourWaterKind: 'ocean',
      harbourRiverId: undefined,
      waterfront: { riverId: 'main', shoreKind: 'ocean' },
      coastlineGeometry: [
        [new Point(-4000, 500), new Point(4000, 500), new Point(4000, 4000), new Point(-4000, 4000)],
      ],
      rivers: [
        { id: 'other', widthM: 20, meander: false, centreline: [new Point(100, -2000), new Point(100, 800)] },
        ...town.rivers!,
      ],
    };
    const plan = planStreetSettlement(input, { seed: 42, bends: false });
    expect(plan.harbour?.kind).toBe('ocean');
    expect(plan.harbour!.shore.y).toBeCloseTo(500);
    expect(Math.abs(plan.core.x - 940)).toBeLessThan(120);

    // A channel ending inland must not draw the harbour away from the marker.
    input.rivers![1].centreline[1] = new Point(940, 300);
    const separate = planStreetSettlement(input, { seed: 42, bends: false });
    expect(separate.harbour?.kind).toBe('ocean');
    expect(separate.oppositeBank).toBeUndefined();
    expect(Math.abs(separate.core.x)).toBeLessThan(120);
  });

  it('sites the port of Hnaiwahaubith (Low Head) on the ocean shore beyond an internal survey seam', async () => {
    const { burg, seed } = await decodeBurgParam(readFileSync('tests/fixtures/low-head.txt', 'utf8').trim());
    const site = templateSite(burg, seed);
    const origin = new Point(0, 0);
    const distances = waterBoundarySegments(site.water).map(([a, b]) => nearestOnSegment(origin, a, b).length);
    expect(Math.min(...distances)).toBeCloseTo(1097.797, 2);
    expect(site.waterContextResult?.issues).toEqual([]);
    const plan = planStreets(site, seed, burg);
    expect(plan.harbour?.kind).toBe('ocean');
    expect(plan.quays).toHaveLength(1);
    const [quay] = plan.quays;
    expect(quay.piers).toHaveLength(4);
    expect(quay.piers.every(([, tip]) => inWater(tip, plan.water))).toBe(true);
    expect(inWater(quay.landing, plan.water)).toBe(false);
    expect(plan.links.some((l) => l.b === quay.landing)).toBe(true);
    expect(plan.shelter?.fishing).toHaveLength(4);
    expect(plan.links.filter((l) => l.bearingDeg != null)).toHaveLength(2);
    expect(plan.blocked).toEqual([]);
    expect(plan.unassigned).toBe(0);
  });

  it.each([
    [-400, 1959090347],
    [0, 39],
  ])('keeps the port when the closest bank cannot fit the town (river x = %i)', (x, seed) => {
    // Valkonotko reduced to a single wide FMG river with a submerged marker.
    const input: AzgaarBurgInput = {
      ...riverBurg(20984),
      engine: 'auto',
      walls: true,
      shanty: true,
      harbourSize: 'large',
      waterfront: { riverId: 'main' },
      waterContext: {
        version: 1, status: 'measured', coordinateSpace: 'burg-local-metres',
        surveyRadiusM: 12000, geometryErrorM: 0.5, bodies: [],
      },
      coastlineGeometry: [],
      rivers: [
        { id: 'main', centreline: [{ x, y: 2000 }, { x, y: -2000 }], widthM: 1380, meander: false },
      ],
    };
    const plan = planStreetSettlement(input, { seed });
    expect(plan.markerWet).toBe(true);
    expect(plan.harbour?.kind).toBe('river');
    const dock = plan.harbour!;
    expect(inWater(plan.core, plan.water)).toBe(false);
    expect(inWater(dock.landing, plan.water)).toBe(false);
    expect(dock.piers.length).toBeGreaterThan(0);
    expect(dock.piers.every(([, tip]) => inWater(tip, plan.water))).toBe(true);
    expect(plan.links.some((l) => !l.bridge && l.b === dock.landing)).toBe(true);
    expect(plan.unassigned).toBe(0);
  });

  it.each([12, 34, 81, 179])('grows a %i-person port around a single short pier on its actual bank', (n) => {
    const input = riverBurg(n);
    const site = templateSite(input, 7);
    const plan = planStreets(site, 7, input);
    expect(plan.unassigned).toBe(0);
    expect(plan.quays).toHaveLength(1);
    const dock = plan.harbour!;
    expect(dock.kind).toBe('river');
    expect(dock.piers).toHaveLength(1);
    expect(dock.shore.x).toBeCloseTo(920);
    expect(Point.distance(...dock.piers[0])).toBeLessThanOrEqual(7.5);
    expect(inWater(dock.piers[0][1], site.water)).toBe(true);
    expect(inWater(plan.core, site.water)).toBe(false);
    expect(Point.distance(plan.core, dock.landing)).toBeLessThan(55);
    expect(plan.links.some((l) => !l.bridge && Point.distance(l.b, dock.landing) < 0.01)).toBe(true);
    expect(plan.shelter).toBeUndefined();
  });
  it('retains the marker for a non-port and the same surveyed river', () => {
    const burg = riverBurg(12);
    const input = {
      ...burg,
      port: false,
      harbourWaterKind: undefined,
      harbourRiverId: undefined,
      harbourSize: undefined,
    };
    const site = templateSite(input, 7);
    const plan = planStreets(site, 7, input);
    expect(plan.coreOffsetM).toBe(0);
    expect(plan.quays).toHaveLength(0);
    expect(site.water).toEqual(templateSite(burg, 7).water);
  });
  it.each(['five-fords', 'berryboorne-gate'])(
    'uses separate dry warehouse plots in the reserved yard at %s',
    async (name) => {
      const { burg, seed } = await decodeBurgParam(
        readFileSync('tests/fixtures/' + name + '.txt', 'utf8').trim(),
      );
      const plan = planStreets(templateSite(burg, seed), seed, burg);
      const stores = plan.landmarks.filter((l) => l.kind === 'warehouse');
      expect(stores).toHaveLength(plan.quays.length);
      expect(stores.length).toBeGreaterThan(0);
      expect(plan.unassigned).toBe(0);
      const yard = plan.shelter!.yard!;
      for (const store of stores) {
        const b = plan.blocks[store.block];
        expect(b.kind).not.toBe('park');
        expect(b.lots).toHaveLength(0);
        expect(inWater(store.centre, plan.water)).toBe(false);
        expect(Point.distance(store.centre, nearestOnSegment(store.centre, ...yard))).toBeLessThan(0.01);
        expect(stores.every((l) => l === store || Point.distance(l.centre, store.centre) > 18)).toBe(true);
      }
    },
  );
});

describe('ports on generated coasts', () => {
  const town: AzgaarBurgInput = {
    name: 'Westport', population: 4000, biome: 'temperate', oceanBearing: 90,
    port: true, walls: true, plaza: true, temple: true, citadel: false, capital: false, shanty: false,
    roadBearings: [20, 145, 270].map(bearing_deg => ({ kind: 'main', through: false, bearing_deg })),
  };
  it.each([4000, 20000])('fits dry access and a navigable dock at population %i', population => {
    const burg = { ...town, population, harbourSize: population > 10000 ? 'large' as const : undefined };
    const site = templateSite(burg, 1);
    const before = JSON.stringify(site.water);
    const plan = planStreets(site, 1, burg);
    expect(plan.shelter?.dock).toBeDefined();
    expect(plan.shelter?.arms).toHaveLength(0);
    expect(plan.quays).toHaveLength(1);
    const quay = plan.quays[0];
    expect(quay.piers).toHaveLength(population === 4000 ? 2 : 4);
    expect(inWater(quay.basin.centre, site.water)).toBe(false);
    expect(inWater(quay.basin.centre, plan.water)).toBe(true);
    expect(quay.piers.every(([, tip]) => inWater(tip, plan.water))).toBe(true);
    expect(plan.links.some(l => l.b === quay.landing)).toBe(true);
    expect(plan.links.every(l => (l.course ?? [l.a, l.b]).every(p => !inWater(p, plan.water)))).toBe(true);
    expect(plan.unassigned).toBe(0);
    expect(JSON.stringify(site.water)).toBe(before);
  });
  it('joins the four southern streets to the patrol lane and the temple lane to the main fork', () => {
    const plan = planStreets(templateSite(town, 2), 2, town);
    const { lanes } = plan;
    const streets: Point[][] = [];
    for (let i = 0; i < lanes.length;) {
      const count = lanes[i++];
      const street = [];
      for (let j = 0; j < count; j++) street.push(new Point(lanes[i++], lanes[i++]));
      streets.push(street);
    }
    // Reproduction from the close-up of Westport. Each approach has
    // a second, transverse lane at its tip, inside the southern wall.
    for (const [x, y] of [[218.35, 59.29], [246.94, 60.42], [272.69, 54.07], [292.89, 50.09]]) {
      const end = new Point(x, y);
      const touching = streets.filter(street => street.slice(1).some((q, i) =>
        Point.distance(end, nearestOnSegment(end, street[i], q)) < 0.1));
      expect(touching.length).toBeGreaterThanOrEqual(2);
    }
    // The garden west of the temple blocks the perpendicular route.
    expect(streets.some(street =>
      Point.distance(street[0], new Point(222.11, -8.09)) < 0.25 &&
      Point.distance(street.at(-1)!, new Point(230.72, -19.89)) < 0.25)).toBe(true);
    expect(streets.some(street =>
      Point.distance(street[0], new Point(263, 3)) < 0.2 &&
      Point.distance(street.at(-1)!, plan.core) < 0.01)).toBe(true);
  });

  it('keeps a small port outside and falls back when a cut does not fit', () => {
    for (const [burg, seed] of [
      [{ ...town, harbourSize: 'small' }, 1], [{ ...town, population: 800 }, 1], [town, 2],
    ] as const) {
      const result = planStreets(templateSite(burg, seed), seed, burg);
      expect(result.shelter?.dock).toBeUndefined();
      expect(result.quays.length).toBeGreaterThan(0);
    }
  });
});
