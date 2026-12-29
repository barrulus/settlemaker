import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import { polygonArea } from '../src/village/dressing/parcel-cut.js';
import { illustrateRivers } from '../src/settlement/street-rivers.js';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Point } from '../src/types/point.js';
import type { Site } from '../src/village/types.js';
import { decodeBurgParam } from '../src/url/codec.js';
import { planStreetSettlement } from '../src/settlement/streets.js';
import { planStreets } from '../src/settlement/street-plan.js';
import { near } from '../src/settlement/street-basin.js';
import { oldTown } from '../src/settlement/old-town.js';
import { createWaterIndex } from '../src/generator/water-index.js';
import { templateSite } from '../src/settlement/template-site.js';
import { drySegments, nearestOnSegment, overlapsWater } from '../src/generator/city-frontage.js';
import { Polygon } from '../src/geom/polygon.js';

function town(): Site {
  return {
    population: 1029,
    surveyRadiusM: 3000,
    flags: { port: false, walls: false, trade: true, temple: false, plaza: true },
    biome: 'temperate',
    freshwaterIrrigation: true,
    water: [[new Point(-3000, -52), new Point(3000, -52), new Point(3000, -32), new Point(-3000, -32)]],
    routes: [
      { type: 'main', through: true, bearingDeg: 0 },
      { type: 'main', through: true, bearingDeg: 90 },
    ],
  };
}

describe('street block study', () => {
  // Simulate the last-bit differences in trigonometry between JS engines.
  it.each([
    { population: 5100, seed: 3, walls: false },
    { population: 15000, seed: 1, walls: true },
  ])('keeps the same plots along a straight approach (pop. $population)', ({ population, seed, walls }) => {
    function layout(bearingDeg: number) {
      const site = town();
      site.population = population;
      site.water = [];
      site.freshwaterIrrigation = false;
      site.flags = { ...site.flags, walls, citadel: walls, temple: walls };
      site.routes = [{ type: 'main', through: true, bearingDeg }];
      const { blocks, buildings, capacity } = planStreets(site, seed);
      return { buildings, capacity, plots: blocks.map((b) => [b.seed, b.kind, b.lots.length]) };
    }
    expect(layout(1 + 1e-12)).toEqual(layout(1));
  });
  it('keeps the same wall alignment when several inland shifts preserve the full area', () => {
    const edges = createWaterIndex([
      [new Point(-2000, -100), new Point(2000, -100), new Point(2000, -300), new Point(-2000, -300)],
    ]);
    const walls = (heading: number) => oldTown(new Point(), 800, 1, heading, edges, 3000)!.walls;
    const original = walls(0);
    const shifted = walls(1e-14);
    expect(shifted).toHaveLength(original.length);
    shifted.forEach(({ a }, i) => expect(Point.distance(a, original[i].a)).toBeLessThan(1e-8));
  });

  it.each([false, true])('grows gradually at former population cutoffs (walls %s)', (walls) => {
    const site = town();
    site.flags.walls = walls;
    for (const population of [1000, 2000, 4000]) {
      for (const seed of [17, 51, 77]) {
        const a = planStreets({ ...site, population }, seed);
        const b = planStreets({ ...site, population: population + 1 }, seed);
        expect(Math.abs(a.buildings - b.buildings)).toBeLessThan(a.buildings * 0.03);
        for (const [i, plan] of [a, b].entries()) {
          expect(plan.capacity).toBeGreaterThanOrEqual(population + i);
          expect(plan.capacity).toBeLessThan(population + i + 8);
          expect(plan.blocked).toEqual([]);
          expect(plan.walls.length > 0).toBe(walls);
        }
      }
    }
  });
  it('keeps a thousand residents in a single town even where the road crosses the river', () => {
    const plan = planStreets(town(), 17);
    expect(planStreets(town(), 17)).toEqual(plan);
    expect(plan.blocks.filter((b) => b.kind === 'market')).toHaveLength(1);
    expect(plan.links.filter((l) => l.bridge)).toHaveLength(1);
    expect(plan.blocks.every((b) => b.polygon.every((p) => p.y > -32))).toBe(true);
    expect(plan.buildings).toBe(plan.blocks.reduce((n, b) => n + b.lots.length / 8, 0));
    expect(plan.capacity).toBeGreaterThanOrEqual(1029);
    expect(plan.capacity).toBeLessThan(1037);
    expect(plan.walls).toHaveLength(0);
  });
  it.each([72, 76])('turns a %i° approach clear of a shallow riverbank before the map edge', (bearingDeg) => {
    const site = town();
    site.routes = [{ type: 'main', through: true, bearingDeg }];
    const plan = planStreets(site, 17);
    const [approach] = plan.links.filter((l) => l.bearingDeg != null);
    const onward = plan.links.find((l) => l.a === approach.b)!;
    expect(approach.bearingDeg).toBe(bearingDeg);
    expect(onward.course![0]).toEqual(approach.course!.at(-1));
    expect(plan.exits).toEqual([onward.course!.at(-1)]);
    expect(plan.exits[0].x).toBeGreaterThan(350);
    expect(plan.exits[0].length).toBeLessThan(site.surveyRadiusM!);
    expect(plan.links.some((l) => l.bridge)).toBe(false);
    // The nearest bank is y = -32. Include half the road and bank strokes.
    for (const road of [approach, onward])
      expect(road.course!.every((p) => p.y > -32 + 2.25 + 0.4)).toBe(true);
    expect(plan.unassigned).toBe(0);
  });
  it('extends a road facing a river mouth past the narrow corner between bank and coast', () => {
    const site = town();
    site.population = 10;
    site.flags.trade = site.flags.plaza = false;
    site.routes = [{ type: 'main', through: true, bearingDeg: 123 }];
    site.water = [[
      new Point(-1000, -330), new Point(25, 44), new Point(238, -1000), new Point(245, -1000),
      new Point(32, 46), new Point(1000, 410), new Point(1000, 2000), new Point(-1000, 2000),
    ]];
    const plan = planStreets(site, 17);
    const [road, bend, onward] = plan.links;
    expect(road.bearingDeg).toBe(123);
    expect(bend.a).toBe(road.b);
    expect(onward.a).toBe(bend.b);
    expect(plan.exits).toEqual([onward.course!.at(-1)]);
    expect(Point.distance(plan.exits[0], plan.core)).toBeGreaterThan(350);
    for (const { a, b } of plan.links) expect(drySegments(a, b, plan.water)[0]?.[1]).toBe(b);
  });
  it.each([false, true])('keeps Snagdab’s three trail exits distinct across the river (bends %s)', async (bends) => {
    const encoded = readFileSync('tests/fixtures/snagdab.txt', 'utf8').trim();
    const { burg, seed } = await decodeBurgParam(encoded);
    const input = bends ? illustrateRivers(burg, seed) : burg;
    const site = templateSite(input, seed);
    const plan = planStreets(site, seed, input);
    expect(plan.exits).toHaveLength(3);
    expect(plan.unassigned).toBe(0);
    expect(plan.blocked).toEqual([]);
    expect(plan.links.some((l) => l.bridge)).toBe(false);
    expect(plan.links.filter((l) => l.ferry)).toHaveLength(1);
    const crossing = plan.links.find((l) => l.ferry)!;
    expect(crossing.bearingDeg).toBeCloseTo(230.47, 2);
    const [tip, bank] = crossing.ferry!;
    expect(plan.harbour!.piers.some(([, p]) => p === tip)).toBe(true);
    expect(drySegments(tip, bank, plan.water)).toEqual([]);
    expect(drySegments(bank, crossing.a, plan.water)).toEqual([[bank, crossing.a]]);
    expect(plan.links.find((l) => l.b === plan.harbour!.landing)?.pathWidth).toBe(2);
    for (const { bearingDeg } of site.routes) {
      const start = plan.links.find((l) => l.bearingDeg === bearingDeg)!;
      const leg = plan.links.find((l) => l.a === start.b)!;
      expect(start.pathWidth).toBe(2);
      expect(leg.pathWidth).toBe(2);
      expect(plan.exits).toContain(leg.course!.at(-1));
      // The continuation must leave in the requested sector, even when
      // the first few metres already have the right compass bearing.
      const angle = ((bearingDeg - 90) * Math.PI) / 180;
      const direction = new Point(Math.cos(angle), Math.sin(angle));
      expect(leg.b.subtract(plan.core).norm().dot(direction)).toBeGreaterThan(0.85);
    }
  });

  it('requires a through trail with evidence that it leaves the riverbank', async () => {
    const encoded = readFileSync('tests/fixtures/snagdab.txt', 'utf8').trim();
    const { burg, seed } = await decodeBurgParam(encoded);
    for (const change of [{ through: false }, { followsRiver: true }, { followsRiver: undefined }]) {
      const site = templateSite(burg, seed);
      const trail = site.routes.find((r) => r.followsRiver === false)!;
      Object.assign(trail, change);
      expect(planStreets(site, seed, burg).links.some((l) => l.ferry)).toBe(false);
    }
  });

  it.each([false, true])('keeps Seven Bridges trails clear of the landing (bends %s)', async (bends) => {
    const encoded = readFileSync('tests/fixtures/seven-bridges.txt', 'utf8').trim();
    const { burg, seed } = await decodeBurgParam(encoded);
    const input = bends ? illustrateRivers(burg, seed) : burg;
    const site = templateSite(input, seed);
    const plan = planStreets(site, seed, input);
    const landing = plan.links.find((l) => l.b === plan.harbour!.landing)!;
    expect(landing.pathWidth).toBe(2);
    expect(plan.harbour!.piers).toHaveLength(1);
    expect(plan.exits).toHaveLength(3);
    expect(plan.unassigned).toBe(0);
    expect(plan.blocked).toEqual([]);
    for (const { bearingDeg } of site.routes) {
      const start = plan.links.find((l) => l.bearingDeg === bearingDeg)!;
      const leg = plan.links.find((l) => l.a === start.b)!;
      expect(start.pathWidth).toBe(1.2);
      expect(leg.pathWidth).toBe(start.pathWidth);
      expect(leg.b.subtract(start.a).dot(start.b.subtract(start.a))).toBeGreaterThan(0);
      expect(near(landing.a, landing.b, leg.a, leg.b, 1.6)).toBe(false);
      expect(plan.exits).toContain(leg.course!.at(-1));
    }
    const bridges = plan.links.filter((l) => l.bridge);
    expect(bridges).toHaveLength(1);
    const span = bridges[0];
    const dry = drySegments(span.a, span.b, plan.water);
    expect(dry).toHaveLength(2);
    expect(span.bridge).toEqual([dry[0][1], dry[1][0]]);
    expect(Point.distance(...span.bridge!)).toBeLessThan(40);
  });

  it('builds up the supplied main roads without obstructing them', () => {
    const plan = planStreets({ ...town(), water: [], population: 8500 }, 94);
    for (const l of plan.links.filter((l) => l.bearingDeg != null)) {
      const course = l.course!;
      expect(course[0]).toEqual(l.a);
      expect(course.at(-1)).toEqual(l.b);
      expect(course.some((q) => Point.distance(q, nearestOnSegment(q, l.a, l.b)) > 2)).toBe(true);
      let close = 0;
      for (const { lots } of plan.blocks)
        for (let i = 0; i < lots.length; i += 8) {
          const p = new Point((lots[i] + lots[i + 2]) / 2, (lots[i + 1] + lots[i + 3]) / 2);
          const distance = Math.min(
            ...course.slice(1).map((q, k) => Point.distance(p, nearestOnSegment(p, course[k], q))),
          );
          if (distance < 6) close++;
          if (distance < 2.25) throw Error('House inside road footprint');
        }
      expect(close).toBeGreaterThan(10);
    }
  });
  it('only infers dry hinterland roads when there are no FMG approaches', () => {
    const site = { ...town(), population: 40000, surveyRadiusM: 5000, water: [] };
    const supplied = planStreets(site, 51);
    expect(supplied.links.some((l) => l.inferred)).toBe(false);
    expect(supplied.exits).toHaveLength(site.routes.length);
    const island = boxIsland();
    const confined = planStreets({ ...site, routes: [], water: island }, 51);
    expect(confined.exits).toHaveLength(0);
    function boxIsland() {
      return [4800, 1000].map((s) => [
        new Point(-s, -s),
        new Point(s, -s),
        new Point(s, s),
        new Point(-s, s),
      ]);
    }
  });
  it('retains measured water, gates and access to the quays in a major river port', async () => {
    const encoded = readFileSync('tests/fixtures/berryboorne-gate.txt', 'utf8').trim();
    const { burg, seed } = await decodeBurgParam(encoded);
    const site = templateSite(burg, seed);
    const plan = planStreets(site, seed, burg);
    expect(plan.unassigned).toBe(0);
    expect(plan.quays.length).toBeGreaterThan(1);
    expect(plan.links.filter((l) => l.bridge).length).toBeGreaterThan(1);
    expect(plan.quays.every((q) => plan.links.some((l) => l.b === q.landing))).toBe(true);
    expect(plan.blocks.some((b) => overlapsWater(new Polygon(b.polygon), plan.water))).toBe(false);
    expect(plan.walls.length).toBeGreaterThan(0);
    expect(plan.walls.every(({ a, b }) => drySegments(a, b, plan.water)[0]?.[1] === b)).toBe(true);
    expect(plan.blocks.some((b) => b.kind === 'park')).toBe(true);
  });
});

describe('walled old town', () => {
  it('keeps the market and dense housing inside one dry circuit at Berryboorne Gate', async () => {
    const { burg, seed } = await decodeBurgParam(
      readFileSync('tests/fixtures/berryboorne-gate.txt', 'utf8').trim(),
    );
    for (const survey of [burg, illustrateRivers(burg, seed)]) {
      const { core, blocks, walls, water, unassigned, links, harbour, shelter, bankDistanceM, exits } =
        planStreets(templateSite(survey, seed), seed, survey);
      const inferred = links.filter((l) => l.inferred);
      expect(inferred.length).toBeGreaterThanOrEqual(3);
      expect(exits).toHaveLength(inferred.length);
      for (const road of inferred) {
        expect(road.bearingDeg).toBeUndefined();
        expect(road.bridge).toBeUndefined();
        expect(road.a === core || links.some((l) => l.b === road.a)).toBe(true);
        expect(drySegments(road.a, road.b, water)[0]?.[1]).toBe(road.b);
        expect(Point.distance(road.b, core)).toBeGreaterThan(3500);
      }
      expect(shelter?.dock).toBeDefined();
      expect(bankDistanceM).toBeGreaterThan(230);
      expect(core.length).toBeLessThan(350);
      expect(drySegments(new Point(), core, water)[0]?.[1]).toBe(core);
      const quayRoad = links.find((l) => l.a === core && l.b === shelter?.approach);
      expect(quayRoad?.bridge).toBeDefined();
      expect(links.some((l) => l.b === harbour?.landing)).toBe(true);
      expect(drySegments(core, shelter!.approach!, water)).toHaveLength(2);
      const ring = walls.map((w) => w.a);
      expect(polygonArea(ring)).toBeGreaterThan(175000);
      expect(walls.every(({ b }, i) => Point.distance(b, ring[(i + 1) % ring.length]) < 1e-5)).toBe(true);
      expect(pointInPolygon(core, ring)).toBe(true);
      expect(overlapsWater(new Polygon(ring), water)).toBe(false);
      expect(blocks.some((b) => b.fortified && b.kind === 'market')).toBe(true);
      const inner = blocks.filter((b) => b.fortified);
      expect(inner.reduce((n, b) => n + b.lots.length / 8, 0)).toBeGreaterThan(2000);
      expect(inner.every((b) => b.polygon.every((p) => pointInPolygon(p, ring)))).toBe(true);
      const density = (rows: typeof blocks) =>
        rows.reduce((n, b) => n + b.lots.length / 8, 0) /
        rows.reduce((a, b) => a + polygonArea(b.polygon), 0);
      expect(density(inner)).toBeGreaterThan(1.3 * density(blocks.filter((b) => !b.fortified)));
      expect(unassigned).toBe(0);
    }
  });
  it('leaves a way out of a walled settlement without adding an FMG approach', () => {
    const site = town();
    site.flags.walls = true;
    site.routes = [];
    for (const population of [1000, 6000]) {
      const { links, walls, core } = planStreets({ ...site, population }, 51);
      const ring = walls.map((w) => w.a);
      expect(pointInPolygon(core, ring)).toBe(true);
      // A local bridge approach can already serve as the gate road.
      const exits = links.filter(
        (l) => pointInPolygon(l.course![0], ring) !== pointInPolygon(l.course!.at(-1)!, ring),
      );
      expect(exits).toHaveLength(1);
      if (population === 1000) expect(exits[0].lane).toBe(true);
      else expect(exits[0].bridge).toBeDefined();
      expect(links.every((l) => l.bearingDeg == null)).toBe(true);
    }
  });
});

describe('FMG shanty district', () => {
  it('follows the tight river bend alongside the shacks', () => {
    const plan = planStreetSettlement({
      name: 'Fox', population: 20000, walls: true, plaza: true, temple: true, port: false,
      citadel: false, capital: false, shanty: true, river: true, roadBearings: [15, 140, 265],
    }, { seed: 13 });
    const district = plan.blocks.filter(b => b.kind === 'shanty');
    expect(district.length).toBeGreaterThan(0);
    for (const { lots, polygon } of district) {
      for (let i = 0; i < lots.length; i += 2) {
        expect(pointInPolygon(new Point(lots[i], lots[i + 1]), polygon)).toBe(true);
      }
    }
  });


  it.each([1200, 5000])('keeps huts together on dry outer blocks at population %i', population => {
    const site = town();
    site.population = population;
    site.flags.walls = population === 5000;
    site.flags.shanty = true;
    const plan = planStreets(site, 1);
    const district = plan.blocks.filter(b => b.kind === 'shanty');
    expect(district.length).toBeGreaterThan(0);
    expect(plan.landmarks.every(l => plan.blocks[l.block].kind !== 'shanty')).toBe(true);
    expect(plan.unassigned).toBe(0);
    expect(plan.capacity).toBeLessThan(population + 8);
    const huts = district.reduce((n, b) => n + b.lots.length / 8, 0);
    expect(huts).toBeGreaterThan(population * 0.01);
    expect(huts).toBeLessThanOrEqual(Math.ceil(population * 0.08 / 4));
    for (const [i, b] of district.entries()) {
      expect(b.fortified).toBe(false);
      expect(b.lots.length).toBeGreaterThan(0);
      if (i) {
        expect(district.slice(0, i).some(other =>
          b.polygon.some(p => other.polygon.some(q => Point.distance(p, q) < 12)),
        )).toBe(true);
      }
      for (let j = 0; j < b.lots.length; j += 8) {
        const ring = Array.from({ length: 4 }, (_, k) => new Point(b.lots[j + 2 * k], b.lots[j + 2 * k + 1]));
        expect(ring.every(p => pointInPolygon(p, b.polygon))).toBe(true);
        expect(overlapsWater(new Polygon(ring), plan.water)).toBe(false);
      }
    }
  });
});
