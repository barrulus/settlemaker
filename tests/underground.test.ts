import { describe, expect, it } from 'vitest';
import {
  planCave,
  symbolScale,
  isBuilding,
  renderCave,
  planUnderground,
  renderUnderground,
  populateCave,
  CAVE_SIZES,
  UNDERGROUND_CONTENTS,
  type UndergroundPlan,
} from '../src/caves/index.js';

function checkRoutes(p: UndergroundPlan) {
  const { cells, width, resolution: r } = p;
  const stride = width * r;
  const radius = 1.48 * symbolScale(p.kind);
  const at = (c: { x: number; y: number }) => Math.floor(c.x * r) + stride * Math.floor(c.y * r);
  const pending = [at(p.entrance)];
  const visited = new Uint8Array(cells.length);
  visited[pending[0]] = 1;
  for (const i of pending) {
    for (const n of [i - stride, i + stride, i - 1, i + 1]) {
      if (!cells[n] || visited[n]) continue;
      visited[n] = 1;
      pending.push(n);
    }
  }
  expect(cells.every((v, i) => v === visited[i])).toBe(true);
  expect(
    pending.every((i) => i > stride && i < cells.length - stride && i % stride > 0 && i % stride < stride - 1),
  ).toBe(true);
  for (const room of p.chambers) {
    for (const site of [room, room.itemSite, room.creatureSite]) {
      expect(visited[at(site)]).toBe(1);
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8;
        if (!visited[at({ x: site.x + radius * Math.cos(a), y: site.y + radius * Math.sin(a) })])
          throw new Error('Symbol overlaps a wall');
      }
    }
  }
}

describe('underground surveys', () => {
  for (const kind of ['dungeon', 'mine', 'crypt', 'house', 'castle'] as const) {
    it(kind + ' stays connected with and without side routes', () => {
      for (const size of CAVE_SIZES)
        for (const seed of [0, 1, 7, 63, 381, 17621, 4294967295]) {
          const basic = planUnderground({ kind, size, seed, loops: false });
          const full = planUnderground({ kind, size, seed });
          checkRoutes(basic);
          checkRoutes(full);
          expect(full.chambers).toEqual(basic.chambers);
          expect(full.cells.every((cell, i) => cell >= basic.cells[i])).toBe(true);
          expect(full.cells.some((cell, i) => cell > basic.cells[i])).toBe(true);
        }
    });
    it(kind + ' renders deterministic artwork, including its own contents', () => {
      const options = { kind, seed: 63, size: 'large' as const };
      const plan = planUnderground(options);
      const contents = populateCave(plan);
      const svg = renderUnderground(plan, contents);
      expect(svg).toEqual(renderUnderground(planUnderground(options), contents));
      expect(svg).not.toMatch(/NaN|Infinity|undefined|href="[^#]/);
      for (const name of [...UNDERGROUND_CONTENTS[kind].items, ...UNDERGROUND_CONTENTS[kind].creatures])
        expect(svg).toContain('data-symbol="' + name + '"');
      const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]));
      for (const ref of svg.matchAll(/href="#([^"]+)"/g)) expect(ids.has(ref[1]), ref[1]).toBe(true);
      const plain = renderUnderground(plan, { furnishings: false });
      expect(plain).not.toContain('data-symbol=');
      expect(plain).not.toContain('<title>');
      expect(plain.match(/id="rim" d="[^"]+"/)?.[0]).toBe(svg.match(/id="rim" d="[^"]+"/)?.[0]);
    });
  }
  it('keeps the natural cave API and rejects unsupported inputs', () => {
    expect(renderUnderground(planUnderground({ kind: 'cave', seed: 14 }))).toBe(
      renderCave(planCave({ seed: 14 })),
    );
    expect(() => planUnderground({ kind: 'mine', seed: NaN })).toThrow();
    expect(() => planUnderground({ kind: 'invalid' as 'mine', seed: 6 })).toThrow();
  });
});

describe('linked levels', () => {
  for (const kind of ['dungeon', 'mine', 'house', 'castle'] as const) {
    it(kind + ' has aligned, reciprocal routes between every floor', () => {
      for (const size of CAVE_SIZES) {
        const options = { kind, seed: 381, size, levels: 5 };
        const floors = Array.from({ length: 5 }, (_, i) => planUnderground({ ...options, level: i + 1 }));
        for (const p of floors) {
          if (p.kind === 'cave') throw new Error('Expected built plan');
          checkRoutes(p);
          expect([...new Set(p.links.map((l) => l.to))].sort()).toEqual(
            [p.level - 1, p.level + 1].filter((n) => n >= 1 && n <= 5),
          );
          const svg = renderUnderground(p, { furnishings: false });
          if (p.level > 1) {
            const landing = p.links.find((l) => l.to === p.level - 1)!;
            expect(p.entrance).toEqual({ x: landing.x, y: landing.y });
          }
          for (const { x, y, to, kind: via } of p.links) {
            const other = floors[to - 1];
            if (other.kind === 'cave') throw new Error('Expected built plan');
            expect(other.links).toContainEqual({ x, y, to: p.level, kind: via });
            expect(svg).toContain('data-level="' + to + '"');
            expect(
              p.cells[Math.floor(y * p.resolution) * p.width * p.resolution + Math.floor(x * p.resolution)],
            ).toBe(1);
            if (isBuilding(kind)) {
              expect(svg).toContain(`aria-label="${to > p.level ? 'Up' : 'Down'} to level ${to}"`);
              expect(other.chambers.map((c) => c.use)).not.toEqual(p.chambers.map((c) => c.use));
            } else expect(other.cells.some((v, i) => v !== p.cells[i])).toBe(true);
          }
        }
        const flat = planUnderground({ ...options, levels: 1 });
        if (flat.kind === 'cave') throw new Error('Expected built plan');
        expect(flat.links).toEqual([]);
        expect(flat.chambers.some((r) => r.use === 'Hoist' || r.use === 'Stairwell')).toBe(false);
        expect(flat.cells.every((v, i) => v === floors[0].cells[i])).toBe(true);
      }
    });
  }
  it('rejects undefined floors and depth outside the supported range', () => {
    for (const [level, levels] of [
      [0, 3],
      [2, 1],
      [1, 6],
      [1.5, 3],
      [1, 2.5],
    ])
      expect(() => planUnderground({ kind: 'mine', seed: 1, level, levels })).toThrow();
    expect(() => planUnderground({ kind: 'cave', seed: 1, levels: 2 })).toThrow();
  });
  it('gives crypts two independent approaches and a third via the optional aisle', () => {
    for (const loops of [false, true]) {
      const p = planUnderground({ kind: 'crypt', seed: 20, loops });
      if (p.kind !== 'crypt') throw new Error('Expected crypt');
      const apse = p.chambers.at(-1)!;
      const gates = p.fittings.filter((f) => f.kind === 'gate' && f.x >= apse.x - apse.halfWidth);
      expect(gates.length).toBe(loops ? 3 : 2);
      // Either gallery can be sealed without cutting off the mausoleum.
      for (const dir of [-1, 1]) {
        const copy = p.cells.slice();
        const stride = p.width * p.resolution;
        for (let i = 0; i < copy.length; i++)
          if ((Math.floor(i / stride) / p.resolution - apse.y) * dir > 2) copy[i] = 0;
        checkRoutes({ ...p, cells: copy, chambers: [apse] });
      }
    }
  });
  it('adds crosscuts between deep workings without adding track', () => {
    const p = planUnderground({ kind: 'mine', seed: 381, size: 'large' });
    const basic = planUnderground({ kind: 'mine', seed: 381, size: 'large', loops: false });
    if (p.kind !== 'mine' || basic.kind !== 'mine') throw new Error('Expected mine');
    expect(p.rails).toEqual(basic.rails);
    for (const dir of [-1, 1]) {
      const depth = (y: number) => dir * (y - p.height / 2);
      expect(p.chambers.filter((c) => depth(c.y) > 35)).toHaveLength(5);
      expect(
        p.cells.some((cell, i) => cell > basic.cells[i] && depth(i / p.width / p.resolution ** 2) > 30),
      ).toBe(true);
    }
  });
});

describe('building interiors', () => {
  it('keeps the court open to the sky and the gatehouse at ground level', () => {
    const ground = planUnderground({ kind: 'castle', seed: 381 });
    const above = planUnderground({ kind: 'castle', seed: 381, level: 2 });
    if (ground.kind !== 'castle' || above.kind !== 'castle') throw new Error('Expected castle');
    const c = ground.court!.centre;
    const centre = (c.y * ground.width * ground.resolution + c.x) * ground.resolution;
    expect(ground.cells[centre]).toBe(1);
    expect(above.cells[centre]).toBe(0);
    expect(ground.chambers.filter((r) => r.use === 'Guard post')).toHaveLength(2);
    expect(above.chambers.some((r) => r.use === 'Gatehouse')).toBe(false);
    expect(above.chambers.some((r) => r.use === 'Throne room')).toBe(true);
  });

  it.each(['castle', 'house'] as const)(
    'carries each %s staircase through all storeys and steps the roof back',
    (kind) => {
      const silhouettes = new Set<string>();
      for (let seed = 0; seed < 16; seed++) {
        const options = { kind, seed, levels: 5, size: 'large' as const };
        const base = planUnderground(options);
        if (base.kind === 'cave') throw new Error();
        const shafts = base.links.map(({ x, y }) => ({ x, y }));
        const box = base.chambers.map((c) => [c.x, c.y, c.halfWidth, c.halfHeight]);
        silhouettes.add(JSON.stringify(box));
        if (kind === 'house') {
          const horizontal = base.chambers.map((c) => [c.x - c.halfWidth, c.x + c.halfWidth]);
          expect(new Set(horizontal.map((pair) => pair.join(','))).size).toBe(3);
          expect(new Set(base.chambers.map((c) => c.y - c.halfHeight)).size).toBe(3);
        }
        let previous = base;
        for (let level = 2; level <= 5; level++) {
          const p = planUnderground({ ...options, level });
          if (p.kind === 'cave') throw new Error();
          expect(p.cells.every((v, i) => !v || previous.cells[i] === 1)).toBe(true);
          expect(p.links).toHaveLength(shafts.length * (level === 5 ? 1 : 2));
          for (const shaft of shafts) {
            const targets = p.links.filter((l) => l.x === shaft.x && l.y === shaft.y).map((l) => l.to);
            expect(targets).toEqual(level === 5 ? [4] : [level - 1, level + 1]);
            if (kind === 'castle')
              expect(
                p.chambers.some(
                  (r) =>
                    r.shape === 'round' &&
                    r.use === 'Stair tower' &&
                    Math.hypot(r.x - shaft.x, r.y - shaft.y) < r.halfWidth,
                ),
              ).toBe(true);
          }
          for (const roof of p.roofs!)
            expect(
              p.cells[
                Math.floor(roof.y * p.resolution) * p.width * p.resolution + Math.floor(roof.x * p.resolution)
              ],
            ).toBe(0);
          previous = p;
        }
        expect(previous.chambers.length).toBeLessThan(base.chambers.length);
      }
      expect(silhouettes.size).toBeGreaterThan(6);
    },
  );
  it('keeps the entrance at ground level and private rooms upstairs', () => {
    const house = planUnderground({ kind: 'house', seed: 781 });
    const upper = planUnderground({ kind: 'house', seed: 781, level: 2 });
    if (house.kind !== 'house' || upper.kind !== 'house') throw new Error('Expected house');
    expect(house.chambers.map((c) => c.use)).toEqual(
      expect.arrayContaining(['Kitchen', 'Dining room', 'Entrance hall']),
    );
    expect(upper.chambers.map((c) => c.use)).toEqual(expect.arrayContaining(['Landing', 'Bedroom']));
    expect(house.fittings.filter((f) => f.kind === 'window').length).toBeGreaterThan(4);
    expect(
      upper.cells[
        Math.floor(house.entrance.y * house.resolution) * house.width * house.resolution +
          house.entrance.x * house.resolution
      ],
    ).toBe(0);
  });
});
