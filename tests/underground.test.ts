import { describe, expect, it } from 'vitest';
import {
  planCave,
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
        if (!visited[at({ x: site.x + 1.48 * Math.cos(a), y: site.y + 1.48 * Math.sin(a) })])
          throw new Error('Symbol overlaps a wall');
      }
    }
  }
}

describe('underground surveys', () => {
  for (const kind of ['dungeon', 'mine', 'crypt'] as const) {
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
      const options = { kind, seed: 63 };
      const plan = planUnderground(options);
      const contents = populateCave(plan);
      const svg = renderUnderground(plan, contents);
      expect(svg).toEqual(renderUnderground(planUnderground(options), contents));
      expect(svg).not.toMatch(/NaN|Infinity|undefined|href="[^#]/);
      for (const name of [...UNDERGROUND_CONTENTS[kind].items, ...UNDERGROUND_CONTENTS[kind].creatures])
        expect(svg).toContain('data-symbol="' + name + '"');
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
