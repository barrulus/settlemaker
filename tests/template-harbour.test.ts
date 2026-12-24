import { describe, expect, it } from 'vitest';
import { Point } from '../src/types/point.js';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { drySegments, nearestOnSegment } from '../src/generator/city-frontage.js';
import { inWater, snapshotWaterRings } from '../src/generator/water-index.js';
import { waterFillRings } from '../src/village/water-boundary.js';
import { templateSite } from '../src/settlement/template-site.js';
import { harbourCandidates } from '../src/settlement/template-harbour.js';

const port: AzgaarBurgInput = {
  name: 'Pool',
  population: 4000,
  port: true,
  walls: false,
  temple: false,
  capital: false,
  citadel: false,
  shanty: false,
  plaza: false,
  harbourSize: 'large',
  harbourWaterKind: 'lake',
};
const box = (x: number, y: number, u: number, v: number) => [
  new Point(x, y),
  new Point(u, y),
  new Point(u, v),
  new Point(x, v),
];
const lakes: AzgaarBurgInput = {
  ...port,
  waterfront: { shoreKind: 'lake', shoreFeatureId: 'west' },
  coastlineGeometry: [box(20, -3000, 3000, 3000), box(-3000, -3000, -100, 3000)],
  waterContext: {
    version: 1,
    status: 'measured',
    coordinateSpace: 'burg-local-metres',
    surveyRadiusM: 3000,
    geometryErrorM: 0,
    bodies: [
      { kind: 'lake', featureId: 'east', polygonIndices: [0], distanceM: 20, bearingDeg: 90 },
      { kind: 'lake', featureId: 'west', polygonIndices: [1], distanceM: 100, bearingDeg: 270 },
    ],
  },
};

function plan(input: AzgaarBurgInput) {
  const site = templateSite(input, 42);
  const water = snapshotWaterRings(waterFillRings(site.water)!);
  return { water, choices: harbourCandidates(site, input, water) };
}

describe('template harbour siting', () => {
  it('requires a port and honours the named lake over a closer lake or a survey cut', () => {
    expect(plan({ ...lakes, port: false }).choices).toEqual([]);
    expect(plan({ ...lakes, waterfront: { shoreKind: 'lake', shoreFeatureId: 'missing' } }).choices).toEqual([]);
    const { choices } = plan(lakes);
    expect(choices.length).toBeGreaterThan(1);
    expect(choices[0].shore.y).toBeCloseTo(0);
    for (const h of choices) {
      expect(h.shore.x).toBe(-100);
      expect(h.kind).toBe('lake');
      expect(h.inland.length).toBeCloseTo(1);
      expect(h.landing.x).toBeGreaterThan(-100);
      expect(h.basin.centre.length + h.basin.radius).toBeLessThan(3000);
    }
  });

  it('checks the full basin against islands and every pier against the wet union', () => {
    const input = {
      ...port,
      coastlineGeometry: [
        box(60, -800, 120, 800),
        box(120, -800, 180, 14),
        box(120, 17, 180, 800),
        box(180, -800, 800, 800),
      ],
    };
    const { choices, water } = plan(input);
    expect(choices.length).toBeGreaterThan(0);
    for (const { shore, landing, basin, piers } of choices) {
      expect(inWater(landing, water)).toBe(false);
      expect(drySegments(shore, landing, water)).toEqual([[shore, landing]]);
      expect(inWater(basin.centre, water)).toBe(true);
      for (const ring of water)
        for (let i = 1; i < ring.length; i++)
          expect(
            Point.distance(basin.centre, nearestOnSegment(basin.centre, ring[i - 1], ring[i])),
          ).toBeGreaterThan(basin.radius);
      expect(piers.length).toBeGreaterThan(0);
      for (const [a, b] of piers) {
        expect(drySegments(a, b, water)).toEqual([]);
        expect(inWater(b, water)).toBe(true);
        for (const ring of water)
          for (let i = 1; i < ring.length; i++)
            expect(Point.distance(b, nearestOnSegment(b, ring[i - 1], ring[i]))).toBeGreaterThan(2.3);
      }
    }
  });

  it('can reach dry ground from a submerged marker without moving the shoreline', () => {
    const input = { ...port, coastlineGeometry: [box(-15, -500, 500, 500)] };
    const { choices } = plan(input);
    expect(choices[0].shore.x).toBe(-15);
    expect(choices[0].landing.x).toBeLessThan(-15);
  });

  it('ignores the artificial end cap at the closest river station', () => {
    const input: AzgaarBurgInput = {
      ...port,
      harbourWaterKind: 'river',
      rivers: [{ centreline: [new Point(0, 60), new Point(0, 500)], widthM: 60, meander: false }],
    };
    const { choices } = plan(input);
    expect(choices.length).toBeGreaterThan(0);
    for (const h of choices) expect(Math.abs(h.shore.x)).toBe(30);
  });

  it('uses the named channel, scales down to its width and rejects missing or ambiguous rivers', () => {
    const river = (id: string, x: number) => ({
      id,
      centreline: [new Point(x, -500), new Point(x, 500)],
      widthM: 16,
      meander: false,
    });
    const input: AzgaarBurgInput = {
      ...port,
      harbourWaterKind: 'river',
      rivers: [river('a', -30), river('b', 120)],
    };
    expect(plan(input).choices).toEqual([]);
    expect(plan({ ...input, harbourRiverId: 'missing' }).choices).toEqual([]);
    const { choices } = plan({ ...input, harbourRiverId: 'b' });
    expect(choices.length).toBeGreaterThan(0);
    for (const h of choices) {
      expect(Math.abs(h.shore.x - 120)).toBe(8);
      expect(h.basin.centre.x + h.basin.radius).toBeLessThan(128);
      expect(h.basin.centre.x - h.basin.radius).toBeGreaterThan(112);
    }
  });
  it('fits a small river landing locally without widening a seven-metre channel', () => {
    const input: AzgaarBurgInput = {
      ...port,
      harbourWaterKind: 'river',
      rivers: [
        {
          widthM: 7,
          meander: false,
          centreline: [new Point(100, -800), new Point(100, 800)],
        },
      ],
    };
    const h = plan(input).choices[0];
    expect(h.piers).toHaveLength(1);
    expect(h.basin.radius).toBe(1.5);
    expect(h.basin.centre.x - h.basin.radius).toBeGreaterThan(96.5);
    expect(h.basin.centre.x + h.basin.radius).toBeLessThan(103.5);
  });
});
