import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Point } from '../src/types/point.js';
import { SPECIAL_BURG_GROUPS } from '../src/input/burg-group.js';
import type { Site } from '../src/village/types.js';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import { nearestOnSegment, overlapsWater } from '../src/generator/city-frontage.js';
import { Polygon } from '../src/geom/polygon.js';
import { planStreets } from '../src/settlement/street-plan.js';
import { ART_GLYPHS, ART_INK } from '../src/assets/artwork-data.js';
import type { StreetLandmark } from '../src/settlement/street-landmarks.js';
import { decodeBurgParam } from '../src/url/codec.js';
import { templateSite } from '../src/settlement/template-site.js';

function village(population: number): Site {
  return {
    population,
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

function outline({ centre, width, height, angle }: StreetLandmark) {
  const u = new Point(Math.cos(angle), Math.sin(angle));
  const x = u.scale(width / 2),
    y = u.rotate90().scale(height / 2);
  return [
    centre.add(x).add(y),
    centre.add(x).subtract(y),
    centre.subtract(x).subtract(y),
    centre.subtract(x).add(y),
  ];
}

// Independent separating-axis check between a painted symbol and a bent lot.
function disjoint(a: Point[], b: Point[]) {
  for (const ring of [a, b]) {
    for (const [i, p] of ring.entries()) {
      const n = p.subtract(ring[(i + 1) % ring.length]).rotate90();
      const x = a.map((q) => q.dot(n)),
        y = b.map((q) => q.dot(n));
      if (Math.max(...x) < Math.min(...y) || Math.max(...y) < Math.min(...x)) return true;
    }
  }
  return false;
}

describe('landmarks on occupied streets', () => {
  it('does not reserve a residential plot for a retired village symbol', () => {
    const site = village(90);
    site.flags.plaza = site.flags.trade = false;
    const plan = planStreets(site, 17);
    expect(plan.landmarks).toEqual([]);
    expect(plan.blocks.some((b) => b.kind === 'market')).toBe(false);
    expect(plan.capacity).toBe(4 * plan.buildings);
    expect(plan.capacity).toBe(92);
  });
  it('only places landmarks with current artwork both inland and beside rivers', () => {
    const site = village(2000);
    for (const input of [site, { ...site, water: [], freshwaterIrrigation: false }]) {
      const plan = planStreets(input, 17);
      expect(plan.landmarks.length).toBeGreaterThan(0);
      for (const { symbol } of plan.landmarks) {
        expect(ART_GLYPHS[symbol]?.body, symbol).toBeTruthy();
        expect(ART_INK[symbol]?.bounds, symbol).toHaveLength(4);
      }
      expect(plan.unassigned).toBe(0);
    }
  });
  it('reserves real footprints inside dry blocks clear of homes, streets and walls', () => {
    const site = village(8500);
    site.flags.temple = true;
    site.flags.walls = true;
    const plan = planStreets(site, 17);
    expect(plan.landmarks.map((l) => l.kind)).toEqual(
      expect.arrayContaining(['church', 'market-hall', 'guildhall', 'inn', 'workshop']),
    );
    expect(new Set(plan.landmarks.map((l) => l.block)).size).toBe(plan.landmarks.length);
    for (const l of plan.landmarks) {
      const points = outline(l);
      const { lots, polygon } = plan.blocks[l.block];
      expect(points.every((p) => pointInPolygon(p, polygon))).toBe(true);
      expect(overlapsWater(new Polygon(points), plan.water)).toBe(false);
      for (const p of points) {
        for (const { a, b } of plan.walls)
          if (Point.distance(p, nearestOnSegment(p, a, b)) < 3.5) throw Error('Landmark intersects wall');
        for (const { course } of plan.links)
          for (let j = 1; j < course!.length; j++)
            if (Point.distance(p, nearestOnSegment(p, course![j - 1], course![j])) < 2.5)
              throw Error('Landmark intersects road');
      }
      for (let i = 0; i < lots.length; i += 8) {
        const lot = [0, 2, 4, 6].map((j) => new Point(lots[i + j], lots[i + j + 1]));
        expect(disjoint(points, lot)).toBe(true);
      }
    }
    expect(plan.buildings).toBe(plan.blocks.reduce((n, b) => n + b.lots.length / 8, 0));
    expect(plan.capacity).toBeGreaterThanOrEqual(site.population);
    expect(plan.capacity).toBeLessThan(site.population + 8);
  });
  it.each(SPECIAL_BURG_GROUPS)('keeps the %s clear of water and occupied lots across settlement sizes', group => {
    for (const [seed, population] of [[239, 1], [17, 95], [71, 799], [13, 8500]]) {
      const site = village(population);
      site.group = group;
      site.flags.walls = population > 1000;
      if (population === 1) site.routes = [];
      const plan = planStreets(site, seed);
      const primary = plan.landmarks.filter(l => l.primary);
      expect(primary).toHaveLength(1);
      expect(primary[0].kind).toBe(group);
      const ring = outline(primary[0]);
      expect(overlapsWater(new Polygon(ring), plan.water)).toBe(false);
      expect(plan.unassigned).toBe(0);
      for (const { lots } of plan.blocks) {
        for (let i = 0; i < lots.length; i += 8) {
          const lot = [0, 2, 4, 6].map(j => new Point(lots[i + j], lots[i + j + 1]));
          if (!disjoint(ring, lot)) throw Error(`Overlapping home at population ${population}, seed ${seed}`);
        }
      }
    }
  });

  it('does not invent FMG features from population or capital status', () => {
    const site = village(42000);
    site.flags = {
      citadel: false,
      capital: true,
      shanty: false,
      temple: false,
      plaza: false,
      walls: false,
      port: false,
      trade: false,
    };
    const plan = planStreets(site, 17);
    expect(plan.walls).toHaveLength(0);
    expect(plan.harbour).toBeUndefined();
    expect(plan.blocks.every((b) => b.kind !== 'market' && b.kind !== 'shanty')).toBe(true);
    expect(plan.landmarks.some((l) => l.kind === 'guildhall')).toBe(true);
    expect(
      plan.landmarks
        .map((l) => l.kind)
        .filter((k) => /castle|palace|temple|chapel|church|cathedral|market-hall|warehouse/.test(k)),
    ).toEqual([]);
  });
  it.each([39999, 40000])('uses one seat at %i when FMG requests a citadel', (population) => {
    const site = village(population);
    site.flags.citadel = true;
    site.flags.capital = population < 40000;
    const plan = planStreets(site, 17);
    expect(plan.landmarks.filter((l) => /castle|palace/.test(l.kind)).map((l) => l.kind)).toEqual([
      population < 40000 ? 'castle-keep' : 'palace-hall',
    ]);
    expect(plan.unassigned).toBe(0);
  });
  it('honours the small capital and disabled temple in Five Fords', async () => {
    const { burg, seed } = await decodeBurgParam(
      readFileSync('tests/fixtures/five-fords.txt', 'utf8').trim(),
    );
    const plan = planStreets(templateSite(burg, seed), seed, burg);
    expect(plan.landmarks.filter((l) => l.compound).map((l) => l.compound)).toEqual(['castle-bailey']);
    expect(plan.landmarks.some((l) => /temple|church|chapel|cathedral|palace/.test(l.kind))).toBe(false);
    expect(plan.blocks.some((b) => b.kind === 'shanty')).toBe(false);
  });
  it('keeps requested features in a small hamlet', () => {
    const site = village(26);
    site.flags.temple = true;
    site.flags.trade = false;
    const plan = planStreets(site, 17);
    expect(plan.landmarks.some((l) => l.kind === 'chapel')).toBe(true);
    expect(plan.blocks.filter((b) => b.kind === 'market')).toHaveLength(1);
    expect(plan.unassigned).toBe(0);
  });
  it('places port warehouses near landings and honours capital, citadel and temple flags', async () => {
    const { burg, seed } = await decodeBurgParam(
      readFileSync('tests/fixtures/berryboorne-gate.txt', 'utf8').trim(),
    );
    const plan = planStreets(templateSite(burg, seed), seed, burg);
    const estates = plan.landmarks.filter((l) => l.compound);
    expect(estates.map((l) => l.compound).sort()).toEqual(['palace-court']);
    const [cathedral] = plan.landmarks.filter((l) => l.kind === 'cathedral');
    const church = plan.landmarks.find((l) => l.kind === 'church')!;
    expect(cathedral.width).toBeGreaterThan(church.width * 3);
    expect(cathedral.height).toBeGreaterThan(church.height * 3);
    expect(plan.blocks[cathedral.block].lots).toHaveLength(0);
    expect(outline(cathedral).every((p) => pointInPolygon(p, plan.blocks[cathedral.block].polygon))).toBe(
      true,
    );
    expect(plan.landmarks.some((l) => l.kind === 'castle-keep' || l.kind === 'temple-hall')).toBe(false);
    const shanties = plan.blocks.filter((b) => b.kind === 'shanty');
    expect(shanties.length).toBeGreaterThan(0);
    expect(shanties.every((b) => !b.fortified && b.lots.length)).toBe(true);
    for (const l of estates) {
      const plot = plan.blocks[l.block];
      expect(plot.fortified).toBe(true);
      expect(plot.lots).toHaveLength(0);
      expect(l.width).toBeGreaterThanOrEqual(44);
      expect(l.height).toEqual(l.width);
      expect(outline(l).every((p) => pointInPolygon(p, plot.polygon))).toBe(true);
      expect(overlapsWater(new Polygon(outline(l)), plan.water)).toBe(false);
      const street = l.access!.subtract(l.centre);
      const normal = new Point(-Math.sin(l.angle), Math.cos(l.angle));
      expect(street.dot(normal)).toBeGreaterThan(l.width / 2);
    }
    expect(plan.landmarks.every(({ symbol }) => ART_GLYPHS[symbol])).toBe(true);
    expect(plan.landmarks.filter((l) => l.kind === 'inn')).toHaveLength(13);
    expect(plan.landmarks.filter((l) => l.kind === 'workshop')).toHaveLength(22);
    const warehouses = plan.landmarks.filter((l) => l.kind === 'warehouse');
    expect(warehouses.length).toBeGreaterThan(0);
    expect(warehouses.every((l) => plan.quays.some((q) => Point.distance(q.landing, l.centre) < 100))).toBe(
      true,
    );
    expect(plan.landmarks.map((l) => l.symbol)).toEqual(
      expect.arrayContaining(['sm-city-church', 'sm-city-palace-hall', 'sm-city-cathedral']),
    );
    expect(plan.unassigned).toBe(0);
  });
});
