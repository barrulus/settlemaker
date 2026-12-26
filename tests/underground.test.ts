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
          expect(p.links.map((l) => l.to).sort()).toEqual(
            [p.level - 1, p.level + 1].filter((n) => n >= 1 && n <= 5),
          );
          const svg = renderUnderground(p, { furnishings: false });
          for (const { x, y, to, kind: via } of p.links) {
            const other = floors[to - 1];
            if (other.kind === 'cave') throw new Error('Expected built plan');
            expect(other.links).toContainEqual({ x, y, to: p.level, kind: via });
            if (to < p.level) expect(p.entrance).toEqual({ x, y });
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
  it('keeps the courtyard below a hollow upper gallery and aligns all four towers', () => {
    const ground = planUnderground({ kind: 'castle', seed: 381 });
    const above = planUnderground({ kind: 'castle', seed: 381, level: 2 });
    if (ground.kind !== 'castle' || above.kind !== 'castle') throw new Error('Expected castle');
    const centre =
      ((ground.height / 2) * ground.resolution * ground.width + ground.width / 2) * ground.resolution;
    expect(ground.cells[centre]).toBe(1);
    expect(above.cells[centre]).toBe(0);
    expect(ground.chambers.filter((c) => c.shape === 'round')).toHaveLength(4);
    expect(above.chambers.filter((c) => c.shape === 'round')).toEqual(
      ground.chambers.filter((c) => c.shape === 'round'),
    );
    expect(ground.chambers.map((c) => c.use)).toContain('Gatehouse');
    expect(above.chambers.map((c) => c.use)).toContain('Throne room');
  });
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
