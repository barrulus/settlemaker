import { expect, it } from 'vitest';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { inferWaterfront } from '../src/input/waterfront.js';
import { resolveDevelopment } from '../src/settlement/development.js';
import { buildSite } from '../src/village/site.js';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import { Point } from '../src/types/point.js';

type River = NonNullable<AzgaarBurgInput['rivers']>[number];
const course = (id: string, ...points: number[][]): River => ({
  id, widthM: 20, meander: false, courseSource: 'fmg-catmull-rom-0.1',
  centreline: points.map(([x, y]) => ({ x, y })),
});
const village = (rivers: River[]): AzgaarBurgInput => ({
  name: 'Lake village', population: 300, port: true, harbourWaterKind: 'lake',
  citadel: false, capital: false, plaza: true, walls: false, temple: false, shanty: false,
  waterfront: { riverId: 'local', shoreKind: 'lake', shoreFeatureId: 'pool' }, rivers,
  coastlineGeometry: [[{ x: -8000, y: 300 }, { x: 8000, y: 300 }, { x: 8000, y: 8000 }, { x: -8000, y: 8000 }]],
  waterContext: { version: 1, status: 'measured', coordinateSpace: 'burg-local-metres',
    surveyRadiusM: 8000, geometryErrorM: .5, bodies: [
      { kind: 'lake', featureId: 'pool', distanceM: 300, bearingDeg: 180, polygonIndices: [0] },
    ] },
});
const profile = resolveDevelopment(300, false, { preset: 'village' });

it('keeps a port on its own lake without inventing a mouth for a separate inland river', () => {
  const input = village([course('local', [-6500, -3200], [400, -2400])]);
  const placed = inferWaterfront(input, profile, 42);
  expect(placed.input.rivers).toEqual(input.rivers);
  expect(placed.adjustments.map(a => a.kind)).toEqual(['lake']);
  expect(placed.input.coastlineGeometry![0][0].y).toBeGreaterThan(0);
  expect(placed.input.coastlineGeometry![0][0].y).toBeLessThan(30);
});

it('flares the lake outlet without reversing flow or rotating the remote channel', () => {
  const input = village([course('local', [350, 6500], [350, -6500])]);
  const before = structuredClone(input);
  const placed = inferWaterfront(input, profile, 42);
  expect(input).toEqual(before);
  expect(placed.adjustments[1].rotationDeg).toBeUndefined();
  expect(placed.adjustments[1].mouthFlared).toBe(true);
  const line = placed.input.rivers![0].centreline;
  expect([line[0], line.at(-1)]).toEqual(input.rivers![0].centreline);
  expect(buildSite(placed.input, 42).water.every(r => !pointInPolygon(new Point(), r))).toBe(true);
});

it('uses a surveyed downstream mouth only for a tributary connected to that port', () => {
  const input = village([course('local', [-7500, -4600], [350, -4500]),
    course('main', [350, -6500], [350, -4500], [350, 6500])]);
  const { input: placed, adjustments } = inferWaterfront(input, profile, 42);
  expect(input.waterfront?.riverId).toBe('local');
  expect(placed.waterfront?.riverId).toBe('main');
  expect(adjustments.map(a => a.sourceId)).toEqual(['pool', 'local', 'main']);
  expect(adjustments.filter(a => a.mouthFlared).map(a => a.sourceId)).toEqual(['main']);
  expect(placed.rivers![0].centreline).toEqual(input.rivers![0].centreline);
  expect(placed.rivers![1].centreline).toContainEqual(placed.rivers![0].centreline.at(-1));
});

it('does not drag an inland bank across an unrelated intervening river', () => {
  const input = village([course('local', [-6000, -750], [6000, -750]),
    course('other', [-6000, -250], [6000, -150])]);
  input.waterfront = { riverId: 'local' };
  input.port = false;
  const placed = inferWaterfront(input, profile, 42);
  expect(placed.input.rivers).toEqual(input.rivers);
  expect(placed.adjustments).toEqual([]);
});

it('retains a previously exposed lake anchor when a shifted river bend would submerge it', () => {
  const input = village([course('local', [900, -6500], [900, 6500])]);
  input.waterfront = { riverId: 'local' };
  input.port = false;
  if (input.waterContext?.status !== 'measured') throw new Error('Missing survey');
  const baseline = inferWaterfront({ ...input, waterContext: { ...input.waterContext, bodies: [] }, coastlineGeometry: [] }, profile, 42);
  const anchor = baseline.input.rivers![0].centreline.find(p => p.y > 2200)!;
  const radius = Math.hypot(anchor.x, anchor.y), out = new Point(anchor.x, anchor.y).norm(), across = out.rotate90();
  const edge = (d: number, w: number) => out.scale(radius + d).add(across.scale(w));
  input.coastlineGeometry = [[edge(0, -250), edge(0, 250), edge(500, 250), edge(500, -250)]];
  input.waterContext.bodies[0] = { ...input.waterContext.bodies[0], distanceM: radius,
    bearingDeg: Math.atan2(anchor.x, -anchor.y) * 180 / Math.PI };
  const placed = inferWaterfront(input, profile, 42);
  expect(placed.adjustments[0].offsetM).toEqual(baseline.adjustments[0].offsetM);
  expect(buildSite(placed.input, 42).waterContextResult?.issues).not.toContainEqual({ code: 'water-context-conflict' });
});

it('keeps a distant outlet submerged when bringing an inland river towards a village', () => {
  const input = village([course('local', [-6000, -900], [0, -900], [1400, -900], [2400, -1400])]);
  input.port = false;
  input.waterfront = { riverId: 'local' };
  input.coastlineGeometry = [[{ x: -8000, y: -1200 }, { x: 8000, y: -1200 },
    { x: 8000, y: -8000 }, { x: -8000, y: -8000 }]];
  if (input.waterContext?.status !== 'measured') throw new Error('Missing survey');
  input.waterContext.bodies[0] = { ...input.waterContext.bodies[0], distanceM: 1200, bearingDeg: 0 };
  const { input: placed, adjustments } = inferWaterfront(input, profile, 42);
  expect(adjustments[0].offsetM.y).toBeGreaterThan(800);
  expect(placed.rivers![0].centreline.at(-1)!.y).toBeCloseTo(-1400);
  expect(placed.coastlineGeometry).toEqual(input.coastlineGeometry);
});
