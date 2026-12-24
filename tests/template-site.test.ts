import { describe, expect, it } from 'vitest';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { templateSite } from '../src/settlement/template-site.js';
import { Point } from '../src/types/point.js';
import { riverPolygons } from '../src/village/rivers.js';
import { buildSite } from '../src/village/site.js';
import { assertWaterQuery, waterFillRings } from '../src/village/water-boundary.js';

const burg: AzgaarBurgInput = {
  name: 'Confluence',
  population: 12000,
  engine: 'city',
  port: true,
  citadel: false,
  walls: false,
  plaza: false,
  temple: false,
  shanty: false,
  capital: false,
};

function survey(distanceM = 1200): AzgaarBurgInput {
  return {
    ...burg,
    waterfront: { riverId: 'main', shoreKind: 'ocean' },
    coastlineGeometry: [
      [new Point(1200, -3000), new Point(3000, -3000), new Point(3000, 3000), new Point(1200, 3000)],
    ],
    waterContext: {
      version: 1,
      status: 'measured',
      coordinateSpace: 'burg-local-metres',
      surveyRadiusM: 3000,
      geometryErrorM: 0.5,
      bodies: [{ kind: 'ocean', distanceM, bearingDeg: 90, polygonIndices: [0] }],
    },
    rivers: [
      { id: 'main', centreline: [new Point(-2000, 0), new Point(500, 0)], widthM: 20, meander: false },
      { id: 'side', centreline: [new Point(-400, -300), new Point(0, 0)], widthM: 50, meander: false },
    ],
  };
}

describe('template site preparation', () => {
  it('keeps the measured coast and confluence at their surveyed locations even at a submerged marker', () => {
    const input = survey();
    const original = riverPolygons(input, 7);
    const site = templateSite(input, 7);
    const [coast, main, side] = site.water;
    expect(coast).toEqual(input.coastlineGeometry![0]);
    expect(site.shoreWaterKind).toBe('ocean');
    expect(site.waterContextResult).toEqual({ version: 1, status: 'measured', issues: [] });
    expect(main).toEqual(original[0]);
    expect(pointInPolygon(new Point(), main)).toBe(true);
    // Both corners of the oblique tributary's last section must be underwater.
    const end = side.length / 2;
    expect(pointInPolygon(side[end - 1], main)).toBe(true);
    expect(pointInPolygon(side[end], main)).toBe(true);
    expect(waterFillRings(site.water)).toHaveLength(2);
    expect(input).toEqual(survey());
    expect(riverPolygons(input, 7)).toEqual(original);
    expect(() => buildSite(input, 7)).toThrow('water-context-conflict');
  });

  it('still checks body summaries and survey coverage against the original marker', () => {
    const site = templateSite(survey(900), 7);
    expect(site.waterContextResult?.issues).toContainEqual({ code: 'water-context-conflict' });
    expect(() => assertWaterQuery(site.water, new Point(3001, 0))).toThrow('water-coverage-exceeded');
  });

  it('validates all river stations before trying to join their banks', () => {
    const input = survey();
    input.rivers![1].centreline = [];
    expect(() => templateSite(input, 7)).toThrow('water-context-invalid');
  });

  it('prepares a boundary for legacy rivers without a water context', () => {
    const site = templateSite({ ...burg, rivers: survey().rivers!.slice(0, 1) }, 7);
    expect(waterFillRings(site.water)).toHaveLength(1);
  });
});

it('checks the measured shoreline behind a river mouth and still flags incorrect distances', () => {
  for (const distance of [1200, 1194]) {
    const input = survey(distance);
    input.rivers = [
      { id: 'main', centreline: [new Point(200, 0), new Point(1400, 0)], widthM: 40, meander: false },
    ];
    const site = templateSite(input, 7);
    expect(site.waterContextResult?.issues).toEqual(
      distance === 1200 ? [] : [{ code: 'water-context-conflict' }],
    );
  }
});
