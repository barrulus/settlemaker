import { templateSite } from '../src/settlement/template-site.js';
import { describe, expect, it } from 'vitest';
import { Point } from '../src/types/point.js';
import { nearestOnSegment } from '../src/generator/city-frontage.js';
import { inWater } from '../src/generator/water-index.js';
import type { Site } from '../src/village/types.js';
import { planTemplates, type Template } from '../src/settlement/template-plan.js';

const districts: Template[] = [200, 600, 1500, 4500].map((capacity, seed) => ({
  seed,
  capacity,
  buildings: Math.ceil(capacity / 6),
  radius: Math.sqrt(capacity) * 2,
  exits: [0, Math.PI / 2, Math.PI, Math.PI * 1.5],
}));

function example(): Site {
  return {
    population: 21000,
    biome: 'temperate',
    surveyRadiusM: 2000,
    freshwaterIrrigation: true,
    water: [[new Point(30, -3000), new Point(70, -3000), new Point(70, 3000), new Point(30, 3000)]],
    routes: [
      { type: 'main', bearingDeg: 90, through: true },
      { type: 'town', bearingDeg: 270, through: false },
    ],
    flags: { port: false, walls: false, trade: false, temple: false },
  };
}

describe('experimental neighbourhood placement', () => {
  it('repeats the seed and accounts for actual template and terrace capacity', () => {
    const result = planTemplates(example(), districts, 42);
    expect(planTemplates(example(), districts, 42)).toEqual(result);
    expect(planTemplates(example(), districts, 43).stamps).not.toEqual(result.stamps);
    expect(result.stamps[0].role).toBe('core');
    expect(result.stamps.some((s) => s.role === 'satellite')).toBe(true);
    expect(result.terraces.length).toBeGreaterThan(0);
    expect(result.capacity).toBe(
      result.stamps.reduce((n, s) => n + s.template.capacity, 0) + result.terraces.length * 48,
    );
    expect(result.buildings).toBe(
      result.stamps.reduce((n, s) => n + s.template.buildings, 0) + result.terraces.length * 8,
    );
    expect(result.unassigned).toBe(Math.max(0, example().population - result.capacity));
  });

  it('connects each child to a previous district at real exits and marks river crossings', () => {
    const site = example();
    const { stamps, links, water, blocked } = planTemplates(site, districts, 42);
    const atExit = (index: number, point: Point) => {
      const { template, rotation, centre } = stamps[index];
      return template.exits.some(
        (a) =>
          Point.distance(
            point,
            centre.add(new Point(Math.cos(a + rotation), Math.sin(a + rotation)).scale(template.radius)),
          ) < 1e-6,
      );
    };
    for (let i = 1; i < stamps.length; i++) {
      expect(stamps[i].parent).toBeLessThan(i);
      expect(atExit(stamps[i].parent, links[i - 1].a)).toBe(true);
      expect(atExit(i, links[i - 1].b)).toBe(true);
    }
    expect(links.filter((l) => l.bearingDeg !== undefined).length + blocked.length).toBe(site.routes.length);
    expect(links.some((l) => l.bridge)).toBe(true);
    for (const { a, b, bridge } of links) {
      expect(inWater(a, water) || inWater(b, water)).toBe(false);
      if (bridge) expect(inWater(bridge[0].add(bridge[1]).scale(0.5), water)).toBe(true);
      else expect(a.x < 30 === b.x < 30).toBe(true);
    }
  });

  it('keeps whole neighbourhoods and terraces dry and inside the survey', () => {
    const site = example();
    const { stamps, terraces, water } = planTemplates(site, districts, 42);
    function check(p: Point, r: number) {
      expect(inWater(p, water)).toBe(false);
      expect(p.length + r).toBeLessThanOrEqual(site.surveyRadiusM!);
      for (const ring of water)
        for (let i = 1; i < ring.length; i++)
          expect(Point.distance(p, nearestOnSegment(p, ring[i - 1], ring[i]))).toBeGreaterThanOrEqual(r);
    }
    stamps.forEach(({ centre, template }, i) => {
      check(centre, template.radius);
      for (const s of stamps.slice(0, i))
        expect(Point.distance(s.centre, centre)).toBeGreaterThanOrEqual(template.radius + s.template.radius);
    });
    terraces.forEach((t) => check(t.centre, 18));
  });

  it('uses different street plots and keeps the planted gaps clear of water and houses', () => {
    const { terraces, stamps, greens, water } = planTemplates(example(), districts, 42);
    expect(new Set(terraces.map((t) => t.variant)).size).toBeGreaterThan(1);
    expect(greens.length).toBeGreaterThan(0);
    for (const p of greens) {
      expect(inWater(p, water)).toBe(false);
      for (const s of stamps) expect(Point.distance(p, s.centre)).toBeGreaterThanOrEqual(s.template.radius + 9);
      for (const t of terraces) expect(Point.distance(p, t.centre)).toBeGreaterThanOrEqual(24);
    }
  });

  it('reports missing capacity when no dry footprint fits', () => {
    const site = { ...example(), surveyRadiusM: 10 };
    const plan = planTemplates(site, districts, 42);
    expect(plan.stamps).toEqual([]);
    expect(plan.unassigned).toBe(site.population);
    expect(plan.blocked).toHaveLength(site.routes.length);
  });
});

describe('planning around fixed water', () => {
  const port = {
    name: 'Dry gate',
    population: 6000,
    port: true,
    walls: false,
    temple: false,
    capital: false,
    citadel: false,
    shanty: false,
    plaza: false,
    harbourWaterKind: 'ocean' as const,
    coastlineGeometry: [
      [new Point(-12, -2000), new Point(2000, -2000), new Point(2000, 2000), new Point(-12, 2000)],
    ],
    roadBearings: [270, 180],
  };
  it('moves a flooded centre, reserves the harbour and keeps a gate and dry access free', () => {
    const site = templateSite(port, 17);
    const result = planTemplates(site, districts, 17, port);
    const { harbour, links, stamps, water } = result;
    expect(result.markerWet).toBe(true);
    expect(harbour?.shore.x).toBe(-12);
    expect(result.bankDistanceM).toBeCloseTo(-12 - stamps[0].centre.x);
    expect(result.coreOffsetM).toBeGreaterThan(stamps[0].template.radius);
    expect(harbour?.kind).toBe('ocean');
    expect(inWater(harbour!.basin.centre, water)).toBe(true);
    const access = links.find((l) => l.b === harbour?.landing)!;
    expect(access.bridge).toBeUndefined();
    const { centre, template, rotation } = stamps[0];
    const gate = access.a.subtract(centre);
    expect(gate.length).toBeCloseTo(template.radius);
    expect(template.exits.some((e) => Math.cos(e + rotation - Math.atan2(gate.y, gate.x)) > 0.999999)).toBe(true);
    expect(result.blocked).toEqual([]);
    const approaches = links.filter((l) => l.bearingDeg !== undefined);
    expect(approaches.map((l) => l.bearingDeg)).toEqual(port.roadBearings);
    for (const l of approaches) {
      expect(Point.distance(l.a, centre)).toBeCloseTo(template.radius);
      const d = l.b.subtract(l.a);
      expect(Math.cos(Math.atan2(d.y, d.x) - ((l.bearingDeg! - 90) * Math.PI) / 180)).toBeCloseTo(1);
    }
    for (const s of stamps.slice(1))
      for (const l of [access, ...approaches]) {
        expect(Point.distance(s.centre, nearestOnSegment(s.centre, l.a, l.b))).toBeGreaterThan(s.template.radius);
      }
    expect(planTemplates(site, districts, 17, port)).toEqual(result);
  });

  it('uses a single river crossing for a remote harbour instead of moving a dry town across the river', () => {
    const input = {
      ...port,
      coastlineGeometry: [port.coastlineGeometry[0].map((p) => new Point(p.x + 1000, p.y))],
      rivers: [{ widthM: 45, meander: false, centreline: [new Point(510, -2000), new Point(510, 2000)] }],
    };
    const result = planTemplates(templateSite(input, 8), districts, 8, input);
    expect(result.harbour?.shore.x).toBe(988);
    expect(result.coreOffsetM).toBe(0);
    expect(result.links.find((l) => l.b === result.harbour?.landing)?.bridge).toBeDefined();
  });

  it('leaves a dry continuation when a trade route reaches the far bank', () => {
    const site = { ...example(), population: 200, routes: example().routes.slice(0, 1) };
    const { links } = planTemplates(site, [districts[0]], 42);
    const road = links.find((l) => l.bearingDeg === 90)!;
    expect(road.bridge).toBeDefined();
    expect(Point.distance(road.b, road.bridge![1])).toBeGreaterThanOrEqual(24);
  });

  it('adds frontage from a reserved road when no free district exits remain', () => {
    const only = { ...districts[0], exits: [0] };
    const site = { ...example(), population: 1200, water: [], routes: example().routes.slice(0, 1) };
    for (const seed of [8, 15, 17, 39, 42, 63, 96]) {
      const result = planTemplates(site, [only], seed);
      expect(result.links.some((l) => l.bearingDeg === 90)).toBe(true);
      expect(result.terraces.length).toBeGreaterThan(0);
      expect(result.unassigned).toBe(0);
    }
  });
});
