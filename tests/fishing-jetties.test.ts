import { describe, expect, it } from 'vitest';
import { planStreetSettlement, createSettlementModel, exportSettlement, renderSettlement, type AzgaarBurgInput } from '../src/index.js';
import { drySegments, nearestOnSegment, overlapsWater, polygonsOverlap } from '../src/generator/city-frontage.js';
import { Polygon } from '../src/geom/polygon.js';
import { roadCorridor } from '../src/geom/road-corridor.js';
import { Point } from '../src/types/point.js';
import { pointInPolygon } from '../src/geom/point-in-polygon.js';

const point = (p: { x: number; y: number }) => new Point(p.x, p.y);

// Reduced FMG cases. A lake lies to the west and the designated river runs
// to the east. The source river still needs local waterfront alignment.
function town(name: string, population: number, riverId: string, widthM: number): AzgaarBurgInput {
  return {
    name, population, port: false, walls: false, citadel: false, capital: false, plaza: false, temple: false, shanty: false,
    roadBearings: [name === 'Elmbend' ? 146 : 271],
    waterfront: { riverId },
    rivers: [{ id: riverId, widthM, centreline: [{ x: 1500, y: -8000 }, { x: 1500, y: 8000 }], meander: false }],
    coastlineGeometry: [[{ x: -150, y: -8000 }, { x: -8000, y: -8000 }, { x: -8000, y: 8000 }, { x: -150, y: 8000 }]],
    waterContext: { version: 1, status: 'measured', coordinateSpace: 'burg-local-metres', surveyRadiusM: 8000,
      geometryErrorM: .5, bodies: [{ kind: 'lake', distanceM: 150, bearingDeg: 270, polygonIndices: [0] }] },
  };
}

describe('non-port fishing jetties', () => {
  it.each([
    ['Elmbend', 3138, '2079', 49, 1077827282],
    ["Everard's Ford", 3186, '4403', 817, 304922325],
    ['Small village', 300, 'brook', 10, 1077827282],
  ] as const)('connects small decks to the streets of %s on its own river', (name, population, id, width, seed) => {
    const input = town(name, population, id, width);
    if (name === 'Elmbend') input.rivers!.unshift({ id: 'other', widthM: 40, meander: false,
      centreline: [{ x: -90, y: -8000 }, { x: -90, y: 8000 }] });
    const model = createSettlementModel(input, { seed });
    const L = model.scene.layers;
    expect(L.harbours ?? []).toHaveLength(0);
    expect(L.piers.length).toBeGreaterThanOrEqual(2);
    expect(L.piers.length).toBeLessThanOrEqual(5);
    const water = L.water.rings.map(r => r.map(point));
    const wet = (p: Point) => water.some(r => pointInPolygon(p, r));
    for (const [i, pier] of L.piers.entries()) {
      expect(pier).toMatchObject({ kind: 'fishing-jetty', riverId: id });
      expect(pier.harbourId).toBeUndefined();
      const [a,b,c,d] = pier.ring.map(point);
      expect([a,b,c,d].map(wet)).toEqual([false, false, true, true]);
      expect([a,b,c,d].every(p => p.x > 0)).toBe(true);
      expect(Point.distance(a,b)).toBeLessThan(2);
      const root = a.add(b).scale(.5), tip = c.add(d).scale(.5);
      const dry = drySegments(root, tip, water);
      expect(dry).toHaveLength(1);
      expect(Point.distance(dry[0][1], tip)).toBeLessThanOrEqual(Math.min(width / 3, 7) + .01);
      const deck = new Polygon([a,b,c,d]);
      for (const bridge of L.bridges ?? []) for (let j = 1; j < bridge.path.length; j++)
        expect(polygonsOverlap(deck, roadCorridor(bridge.path[j-1], bridge.path[j], bridge.width))).toBe(false);
      const access = L.roads.find(r => r.id === `access:jetty:${i}`)!;
      const [from,to] = access.path.map(point);
      expect(Point.distance(root, to)).toBeLessThan(1e-6);
      expect(overlapsWater(roadCorridor(from, to, access.width!), water)).toBe(false);
      expect(L.roads.some(r => !r.access && r.path.slice(1).some((p,j) =>
        Point.distance(from, nearestOnSegment(from, point(r.path[j]), point(p))) < 1e-6))).toBe(true);
    }

    const features = exportSettlement(model).features.filter(f => f.properties?.layer === 'pier');
    expect(features).toHaveLength(L.piers.length);
    expect(features[0].properties).toEqual({ layer: 'pier', kind: 'fishing-jetty', river_id: id });
    const { x, y } = L.piers[0].ring[0];
    const svg = renderSettlement(model, { bounds: { min_x: x-10, min_y: y-10, max_x: x+10, max_y: y+10 } });
    expect(svg).toContain('data-pier="fishing-jetty"');
    expect(svg).not.toContain('class="pier"');
    expect(svg).not.toContain('id="harbour-ground"');
  });

  it.each([
    ['Elmbend', 3138, '2079', 49, 1077827282, 1333],
    ["Everard's Ford", 3186, '4403', 817, 304922325, 6075],
  ] as const)('places the street plan for %s at its named bank without moving the survey', (name, pop, id, width, seed, distance) => {
    const input = town(name, pop, id, width);
    input.rivers![0].centreline.forEach(p => { p.x = distance + width / 2; });
    const options = { seed, bends: false };
    const control = planStreetSettlement({ ...input, waterfront: undefined }, options);
    expect(control.coreOffsetM).toBe(0);
    expect(control.quays).toHaveLength(0);
    const plan = planStreetSettlement(input, options);
    expect(plan.water).toEqual(control.water);
    expect(plan.unassigned).toBe(0);
    expect(plan.bankDistanceM).toBeLessThan(60);
    expect(plan.port).toBe(false);
    expect(plan.harbour).toBeUndefined();
    expect(plan.shelter).toBeUndefined();
    expect(plan.quays.length).toBeGreaterThanOrEqual(2);
    for (const q of plan.quays) {
      expect(q).toMatchObject({ fishing: true, riverId: id, kind: 'river' });
      expect(q.shore.x).toBeCloseTo(distance);
      expect(q.piers).toHaveLength(1);
      const [a,b] = q.piers[0];
      expect(Point.distance(a,b)).toBeLessThanOrEqual(7.01);
      expect(plan.water.some(r => pointInPolygon(b, r))).toBe(true);
      expect(plan.links.some(l => l.b === q.landing && l.lane)).toBe(true);
    }
  });

  it('keeps a declared port on its existing harbour plan', () => {
    const input = town('River port', 3200, 'main', 80);
    const { layers } = createSettlementModel({ ...input, port: true, harbourSize: 'small',
      harbourWaterKind: 'river', harbourRiverId: 'main' }, { seed: 2 }).scene;
    expect(layers.harbours?.[0].kind).toBe('river');
    expect(layers.piers.some(p => p.kind === 'fishing-jetty')).toBe(false);
  });

  it('skips streams too narrow to fish from and rivers without a waterfront relationship', () => {
    const input = town('Brook', 300, 'brook', 4);
    expect(createSettlementModel(input).scene.layers.piers).toHaveLength(0);
    const nearby = town('Nearby', 300, 'nearby', 40);
    delete nearby.waterfront;
    nearby.rivers![0].centreline.forEach(p => { p.x = 40; });
    expect(createSettlementModel(nearby).scene.layers.piers).toHaveLength(0);
  });
});

describe('village fishing access', () => {
  const village: AzgaarBurgInput = {
    name: 'Aldford', population: 90, oceanBearing: 167, fishing: 'beach', port: false, walls: false,
    citadel: false, capital: false, plaza: false, temple: false, shanty: false,
    roadBearings: [{ bearing_deg: 330, kind: 'trail' }],
  };

  it.each([
    { population: 20, roadBearings: [], walls: false, seed: 1 },
    { population: 20, walls: true, seed: 3 },
    { population: 90, river: true, walls: true, seed: 777353 },
    { population: 90, river: true, oceanBearing: undefined, seed: 7 },
  ])('connects a dry path to the shore without creating a harbour ($population, $seed)', ({ seed, ...params }) => {
    for (const fishing of ['beach', true] as const) {
      const plan = planStreetSettlement({ ...village, ...params, fishing }, { seed });
      expect(plan.port).toBe(false);
      expect(plan.harbour).toBeUndefined();
      expect(plan.shelter).toBeUndefined();
      expect(plan.quays).toHaveLength(1);
      const [landing] = plan.quays;
      expect(landing.fishing).toBe(true);
      expect(landing.piers).toHaveLength(fishing === 'beach' ? 0 : 1);
      expect(!!landing.beach).toBe(fishing === 'beach');
      expect(plan.links.some(l => l.lane && l.b === landing.landing)).toBe(true);
      for (const { a, b, pathWidth } of plan.links.filter(l => l.lane && l.pathWidth === 1.2)) {
        const path = roadCorridor(a, b, pathWidth!);
        expect(overlapsWater(path, plan.water)).toBe(false);
        for (const wall of plan.walls)
          expect(polygonsOverlap(path, roadCorridor(wall.a, wall.b, 6))).toBe(false);
      }
    }
  });

  it('keeps a beach distinct from a pier in the physical plan, SVG and GeoJSON', () => {
    const model = createSettlementModel({ ...village, oceanBearing: undefined, river: true, roadBearings: [330] }, { seed: 7 });
    const features = exportSettlement(model).features;
    expect(features.filter(f => f.properties?.layer === 'pier')).toHaveLength(0);
    expect(features.find(f => f.properties?.layer === 'beach')?.properties?.kind).toBe('beach-landing');
    expect(renderSettlement(model)).toContain('data-landing="beach"');
  });
});
