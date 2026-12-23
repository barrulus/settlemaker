import { describe, expect, it } from 'vitest';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { preserveRiverJunctions, riverNetwork, transformCourse } from '../src/input/river-junctions.js';
import { inferWaterfront } from '../src/input/waterfront.js';
import { resolveDevelopment } from '../src/settlement/development.js';
import { Point } from '../src/types/point.js';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import { riverPolygons } from '../src/village/rivers.js';

type River = NonNullable<AzgaarBurgInput['rivers']>[number];
const river = (id: string, ...stations: number[][]): River => ({
  id, meander: false, courseSource: 'fmg-catmull-rom-0.1', widthSource: 'fmg-local-width-model',
  centreline: stations.map(([x, y]) => ({ x, y })), widthsM: stations.map(([, , w]) => w ?? 20),
  widthM: stations.at(-1)![2] ?? 20,
});
const survey = (id: string, rivers: River[]): AzgaarBurgInput => ({
  name: 'Confluence', population: 1029, port: false, walls: false, citadel: false, plaza: true,
  temple: false, shanty: false, capital: false, coastlineGeometry: [], rivers, waterfront: { riverId: id },
  waterContext: { version: 1, status: 'measured', coordinateSpace: 'burg-local-metres',
    surveyRadiusM: 15000, geometryErrorM: .5, bodies: [] },
});
const infer = (input: AzgaarBurgInput) => inferWaterfront(input,
  resolveDevelopment(input.population, false, { preset: 'city' }), 7).input;
function joined(input: AzgaarBurgInput, tributary: number, parent: number) {
  const [channel] = riverPolygons(input, 7, new Set([parent]));
  const end = input.rivers![tributary].centreline.at(-1)!;
  expect(pointInPolygon(new Point(end.x, end.y), channel)).toBe(true);
}

describe('surveyed river junctions', () => {
  // Reduced FMG centreline and width samples from Five Fords, in local metres.
  it('preserves both junctions at Lebbiwabb, including the centimetre rounding difference', () => {
    const input = survey('1926', [
      river('1926', [-15119.21, 2750.1, 28.93], [-13470.21, 2317.46, 30.17], [-3572.6, 218.24, 35.45],
        [-3260, -3.06, 35.91], [-2943.17, -135.4, 36.26], [-2912.92, -144.84, 36.29],
        [-2879.45, -154.8, 36.29], [-2439.72, -258.61, 36.36], [-514.18, -513.99, 36.56],
        [-3.5, -560.19, 36.6], [878.36, -628.8, 36.68], [3122.12, -756.39, 37.03]),
      river('2231', [-15028.25, 2172.92, 12.01], [-13470.21, 2317.46, 13.62]),
      river('2828', [-15034.22, -14855.12, 3.34], [-6756.28, -8755.57, 5.24],
        [-3358.87, -232.23, 14.03], [-3123.27, -183.73, 14.89], [-2938.09, -149.17, 16.04], [-2912.91, -144.84, 16.61]),
    ]);
    const placed = infer(input);
    expect(riverNetwork(input).joins).toEqual([{ tributary: 1, parent: 0 }, { tributary: 2, parent: 0 }]);
    joined(placed, 1, 0);
    joined(placed, 2, 0);
    expect(placed.rivers![1]).toEqual(input.rivers![1]);
    expect(placed.rivers![0].centreline[0]).toEqual(input.rivers![0].centreline[0]);
  });

  it('keeps Bridgeton dry when the Cherryrun meets the Hawkwater at the source marker', () => {
    const input = survey('2036', [
      river('2018', [1468.21, -8046.68, 7.49], [1836.05, -4360.51, 11.15], [387.61, -288.18, 20.17],
        [85.61, -61.51, 21.65], [22.31, -15.83, 22.25], [0, 0, 22.84]),
      river('2036', [8193.43, -4965.43, 10.02], [1421.37, -2777.42, 13.87], [345.99, -426.6, 17.36],
        [79.88, -79.26, 18.03], [20.36, -19.23, 18.16], [0, 0, 18.21], [-20.4, 18.65, 18.24],
        [-83.58, 73.03, 18.34], [-172.22, 142.04, 18.47], [-1485.43, 733.98, 20.09], [-3234.78, 4602.72, 96.21]),
    ]);
    const before = JSON.stringify(input), placed = infer(input);
    expect(JSON.stringify(input)).toBe(before);
    expect(placed).toEqual(infer(input));
    joined(placed, 0, 1);
    expect(riverPolygons(placed, 7).every(r => !pointInPolygon(new Point(), r))).toBe(true);
  });

  it.each(['head', 'trunk'])('keeps chained joins when the selected river is %s', id => {
    const input = survey(id, [
      river('head', [-5000, -900], [-1000, -900]),
      river('middle', [-1000, -3000], [-1000, -900], [-1000, 400]),
      river('trunk', [-9000, 400], [9000, 400]),
      river('other', [1300, -3000], [1300, 400.1]),
    ]);
    const placed = infer(input);
    joined(placed, 0, 1);
    joined(placed, 1, 2);
    expect(placed.rivers![3]).toBe(input.rivers![3]);
    for (const r of placed.rivers!) expect(r.widthsM).toHaveLength(r.centreline.length);
  });

  it('does not promote clipped tips, headwaters, shared outlets or distinct reaches to tributaries', () => {
    const input = survey('main', [
      river('main', [-16000, 0], [16000, 0]),
      river('clip', [15000, 500], [15000, 0]),
      river('source', [20, 0], [20, 200]),
      river('outlet', [100, -300], [20, 200]),
      river('branch', [1000, 1000], [1000, 0]),
      river('branch', [2000, 2000], [2000, 1000]),
    ]);
    expect(riverNetwork(input)).toEqual({ joins: [{ tributary: 4, parent: 0 }], connected: new Set([0, 4]), outlets: [[2, 3]] });
  });

  it('accepts only common FMG interior vertices beyond the guaranteed radius', () => {
    const input = survey('main', [
      river('main', [-16000, 0], [15120, 0], [16000, 0]),
      river('authored', [15120, 500], [15120, 0]),
      river('clip', [15100, 500], [15100, 0]),
    ]);
    expect(riverNetwork(input).joins).toEqual([{ tributary: 1, parent: 0 }]);
  });

  it('follows a refined receiving bend without extending the correction to distant reaches', () => {
    const input = survey('main', [
      river('upper', [-1000, -80], [0, -80]),
      river('lower', [0, -1000], [0, -80], [0, 0]),
      river('main', [-3000, 0], [3000, 0]),
    ]);
    const placed = [...input.rivers!];
    placed[2] = river('main', [-3000, 0], [-300, 60], [300, 60], [3000, 0]);
    const rivers = preserveRiverJunctions(input, placed, p => p, 7);
    joined({ ...input, rivers }, 0, 1);
    joined({ ...input, rivers }, 1, 2);
    expect(rivers[1].centreline[0]).toEqual(input.rivers![1].centreline[0]);
    expect(rivers[1].centreline.at(-1)).toEqual({ x: 0, y: 60 });
  });

  it('samples long segments only where the displacement varies, interpolating local widths', () => {
    const source = river('trunk', [-8000, 0, 4], [8000, 0, 44]);
    const warped = transformCourse(source, p => new Point(p.x, Math.max(0, 300 - Math.abs(p.x))));
    expect(warped.centreline).toEqual([new Point(-8000, 0), new Point(-300, 0), new Point(0, 300),
      new Point(300, 0), new Point(8000, 0)]);
    warped.centreline.forEach(({ x }, i) => expect(warped.widthsM![i]).toBeCloseTo(24 + x / 400));
    expect(transformCourse(source, p => p)).toEqual(source);
  });

  it('leaves the original survey and its cached banks untouched when shaping an unplaced join', () => {
    const input = survey('main', [
      river('main', [-8000, 500], [8000, 500]),
      river('side', [-4000, -2500, 50], [0, 500, 50]),
    ]);
    delete input.waterfront;
    const before = riverPolygons(input, 7);
    const rivers = preserveRiverJunctions(input, input.rivers!, p => p, 7);
    expect(rivers).toEqual(input.rivers);
    expect(riverPolygons(input, 7)).toEqual(before);
    expect(riverPolygons({ ...input, rivers }, 7)).not.toEqual(before);
  });
});
