import { expect, it } from 'vitest';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { illustrateRivers } from '../src/settlement/street-rivers.js';
import { riverNetwork } from '../src/input/river-junctions.js';

const input: AzgaarBurgInput = {
  name: 'Fork',
  population: 1029,
  port: false,
  walls: false,
  citadel: false,
  plaza: true,
  temple: false,
  shanty: false,
  capital: false,
  rivers: [
    {
      id: 'main',
      centreline: [-400, -150, -20, 20, 150, 400].map((x) => ({ x, y: 0 })),
      widthsM: [10, 12, 14, 16, 18, 20],
      widthM: 20,
      courseSource: 'fmg-catmull-rom-0.1',
      widthSource: 'fmg-local-width-model',
      meander: false,
    },
    {
      id: 'side',
      centreline: [
        { x: 0, y: -300 },
        { x: 0, y: 0 },
      ],
      widthM: 8,
      courseSource: 'fmg-catmull-rom-0.1',
      meander: false,
    },
  ],
};
it('adds repeatable local detail without moving endpoints or the confluence on its parent segment', () => {
  const saved = structuredClone(input);
  const bent = illustrateRivers(input, 42);
  expect(input).toEqual(saved);
  expect(bent).toEqual(illustrateRivers(input, 42));
  const [main, side] = bent.rivers!;
  expect(main.centreline.some((p) => Math.abs(p.y) > 2)).toBe(true);
  expect(main.widthsM).toHaveLength(main.centreline.length);
  expect(main.widthsM![0]).toBe(10);
  expect(main.widthsM!.at(-1)).toBe(20);
  for (const [i, r] of [main, side].entries()) {
    const original = input.rivers![i].centreline;
    expect(r.centreline[0]).toMatchObject(original[0]);
    expect(r.centreline.at(-1)).toMatchObject(original.at(-1)!);
  }
  expect(main.centreline.filter((p) => Math.abs(p.x) <= 20).map(({ x, y }) => [x, y])).toEqual([
    [-20, 0],
    [20, 0],
  ]);
  expect(riverNetwork(bent).joins).toMatchObject([{ parent: 0, tributary: 1 }]);
});
it('tapers bends at a surveyed shoreline', () => {
  const coastlineGeometry = [
    [
      { x: 150, y: -500 },
      { x: 500, y: -500 },
      { x: 500, y: 500 },
      { x: 150, y: 500 },
    ],
  ];
  const bent = illustrateRivers({ ...input, coastlineGeometry }, 42);
  expect(bent.coastlineGeometry).toEqual(coastlineGeometry);
  expect(bent.rivers![0].centreline.find((p) => p.x === 150)?.y).toBe(0);
});

it('changes the illustrated bend scale gradually as the town spreads', () => {
  const river = (population: number) => illustrateRivers({ ...input, population }, 42).rivers![0].centreline;
  const before = river(2000);
  const after = river(2001);
  expect(after).toHaveLength(before.length);
  expect(after.every((p, i) => Math.abs(p.y - before[i].y) < 0.01)).toBe(true);
  expect(river(4000)).not.toEqual(before);
});

it('illustrates the landing on a distant port river and varies both banks', () => {
  const river = {
    ...input.rivers![0],
    centreline: [-500, 500].map((x) => ({ x, y: 900 })),
    widthM: 25,
    widthsM: [25, 25],
  };
  const port: AzgaarBurgInput = {
    ...input,
    port: true,
    population: 12,
    harbourWaterKind: 'river',
    harbourRiverId: 'main',
    rivers: [input.rivers![1], river],
  };
  const saved = structuredClone(port);
  const [, bent] = illustrateRivers(port, 123).rivers!;
  expect(port).toEqual(saved);
  expect(bent.centreline.some((p) => Math.abs(p.y - 900) > 5)).toBe(true);
  expect(bent.widthsM).toHaveLength(bent.centreline.length);
  expect(Math.max(...bent.widthsM!) - Math.min(...bent.widthsM!)).toBeGreaterThan(2);
  expect(bent.widthsM!.every((w) => w >= 22.75 && w <= 27.25)).toBe(true);
});

it('follows a distant non-port river even where it is too narrow for a berth', () => {
  const river = {
    ...input.rivers![0],
    centreline: [-600, 600, 2400].map((x) => ({ x, y: 1400 })),
    widthsM: [4, 4, 12],
  };
  const town = { ...input, waterfront: { riverId: 'main' }, rivers: [input.rivers![1], river] };
  const [side, main] = illustrateRivers(town, 42).rivers!;
  expect(side.centreline).toEqual(input.rivers![1].centreline);
  expect(main.centreline.some((p) => Math.abs(p.x) < 150 && Math.abs(p.y - 1400) > 5)).toBe(true);
  expect(main.centreline.at(-1)).toMatchObject(river.centreline.at(-1)!);
});

it('centres the bends at the first stretch wide enough for a skiff', () => {
  const river = {
    ...input.rivers![0],
    centreline: [0, 2000].map((x) => ({ x, y: 900 })),
    widthsM: [5, 7],
    widthM: 7,
  };
  const [bent] = illustrateRivers(
    { ...input, population: 10, port: true, harbourRiverId: 'main', rivers: [river] },
    42,
  ).rivers!;
  expect(bent.centreline.some((p) => p.x > 1150 && Math.abs(p.y - 900) > 4)).toBe(true);
  expect(bent.centreline.every((p, i) => p.x >= 1150 || bent.widthsM![i] < 6.15)).toBe(true);
});

it.each(
  [
    [-400, 0, 400],
    [-310, 400],
  ].map((xs) => ({ xs })),
)('bends both sides of a junction on $xs and its perpendicular tributary', ({ xs }) => {
  const main = { ...input.rivers![0], centreline: xs.map((x) => ({ x, y: 0 })), widthsM: xs.map(() => 18) };
  const result = illustrateRivers({ ...input, rivers: [main, input.rivers![1]] }, 42);
  const [parent, side] = result.rivers!;
  expect(riverNetwork(result).joins).toMatchObject([{ parent: 0, tributary: 1 }]);
  expect(parent.centreline.some((p) => Math.hypot(p.x, p.y) < 1e-6)).toBe(true);
  for (const sign of [-1, 1])
    expect(parent.centreline.some((p) => sign * p.x > 0 && Math.abs(p.y) > 2)).toBe(true);
  expect(side.centreline.some((p) => Math.abs(p.x) > 2)).toBe(true);
});
