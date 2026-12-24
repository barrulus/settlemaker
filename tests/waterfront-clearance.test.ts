import { afterEach, expect, it, vi } from 'vitest';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { WaterContextError } from '../src/input/water-context.js';
import { inferWaterfront } from '../src/input/waterfront.js';
import { resolveDevelopment } from '../src/settlement/development.js';
import { Point } from '../src/types/point.js';
import * as rivers from '../src/village/rivers.js';
import * as boundaries from '../src/village/water-boundary.js';

// A wider tributary overlaps the chosen bank, forcing an outward search.
const fork: AzgaarBurgInput = {
  name: 'Fork', population: 300, port: false, walls: false, capital: false, citadel: false,
  plaza: true, temple: false, shanty: false, waterfront: { riverId: 'local' },
  rivers: [
    { id: 'local', widthM: 20, meander: false, centreline: [
      { x: -600, y: -600 }, { x: 0, y: -600 }, { x: 0, y: 0 }, { x: 0, y: 600 },
    ] },
    { id: 'side', widthM: 36, meander: false, centreline: [{ x: 2, y: -600 }, { x: 0, y: 300 }] },
  ],
};
const profile = resolveDevelopment(fork.population, false, { preset: 'village' });
const place = () => inferWaterfront(fork, profile, 2).adjustments[0].offsetM;
const reference = 34.661426537455306; // Full-union search, 27 trial unions.
afterEach(() => vi.restoreAllMocks());

it('keeps the physical confluence placement and dissolves the winning trial', () => {
  const unions = vi.spyOn(boundaries, 'prepareWaterBoundary');
  expect(place().x).toBe(reference);
  const trials = unions.mock.calls.filter(([, , mode]) => mode === 'trial');
  expect(trials.length).toBeLessThan(5);
  expect(trials.some(([water]) => water[0][0].x === -600 + reference)).toBe(true);
});

function addTrialRing(extra: Point[]) {
  const polygons = rivers.riverPolygons;
  vi.spyOn(rivers, 'riverPolygons').mockImplementation((input, seed, selected) => {
    const rings = polygons(input, seed, selected);
    return selected ? [...rings, extra] : rings;
  });
}

it('defers a retraced spur inside the dry disk to the dissolved boundary', () => {
  addTrialRing([new Point(90, -20), new Point(100, -20), new Point(100, 20), new Point(90, 20),
    new Point(90, 0), new Point(1, 0), new Point(90, 0)]);
  const unions = vi.spyOn(boundaries, 'prepareWaterBoundary');
  expect(place().x).toBe(reference);
  expect(unions.mock.calls.filter(([, , mode]) => mode === 'trial').length).toBeGreaterThan(20);
});

it('keeps a twice-wound bank wet even when all raw edges miss the disk', () => {
  const loop = [new Point(-100, -100), new Point(100, -100), new Point(100, 100), new Point(-100, 100)];
  addTrialRing([...loop, ...loop]);
  expect(place).toThrow('usable dry bank');
});

it('repeats the search with full unions if the provisional correction cannot be clipped', () => {
  const prepare = boundaries.prepareWaterBoundary;
  vi.spyOn(boundaries, 'prepareWaterBoundary').mockImplementation((water, radius, mode, key) => {
    if (mode === 'trial' && water[0][0].x === -600 + reference) {
      throw new WaterContextError('water-context-invalid', 'Folded trial');
    }
    prepare(water, radius, mode, key);
  });
  // Reference from the full search rejecting this same correction.
  expect(place().x).toBe(34.67834109612297);
});

it('honours a failed intermediate shoreline union even when the final correction would clip', () => {
  const input: AzgaarBurgInput = { ...fork, waterfront: { riverId: 'local', shoreKind: 'ocean' },
    coastlineGeometry: [[{ x: -1500, y: 600 }, { x: 1500, y: 600 }, { x: 1500, y: 1600 }, { x: -1500, y: 1600 }]] };
  const shift = () => inferWaterfront(input, profile, 2).adjustments[1].offsetM.x;
  const first = shift();
  expect(first).toBeCloseTo(-70.351145326, 8);
  const prepare = boundaries.prepareWaterBoundary;
  vi.spyOn(boundaries, 'prepareWaterBoundary').mockImplementation((water, radius, mode, key) => {
    // Reject an intermediate correction on the preferred side. The chosen
    // correction itself clips successfully, so validating only it misses this.
    if (mode === 'trial' && water[0][0].x > -680 && water[0][0].x < -679) {
      throw new WaterContextError('water-context-invalid', 'Coincident mouth edges');
    }
    prepare(water, radius, mode, key);
  });
  expect(shift()).toBe(-first);
});
