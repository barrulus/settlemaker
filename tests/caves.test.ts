import { describe, it, expect } from 'vitest';
import {
  populateCave,
  CAVE_ITEMS,
  CAVE_CREATURES,
  planCave,
  renderCave,
  CAVE_TYPES,
  CAVE_SIZES,
  type CavePlan,
} from '../src/caves/index.js';
import { boundaries } from '../src/caves/contours.js';

function survey(plan: CavePlan) {
  const { width, cells, resolution: r, entrance, chambers } = plan;
  const stride = width * r;
  const index = (p: { x: number; y: number }) => Math.floor(p.x * r) + Math.floor(p.y * r) * stride;
  const queue = [index(entrance)];
  const seen = new Set(queue);
  for (const i of queue) {
    for (const next of [i - 1, i + 1, i - stride, i + stride])
      if (cells[next] === 1 && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
  }
  expect(cells[queue[0]]).toBe(1);
  expect(chambers.every((c) => seen.has(index(c)))).toBe(true);
  expect(seen.size).toBe(cells.filter((x) => x === 1).length);
  expect(
    cells.every(
      (x, i) => !x || (i % stride > 0 && i % stride < stride - 1 && i >= stride && i < cells.length - stride),
    ),
  ).toBe(true);
}

describe('caves', () => {
  it.each(CAVE_TYPES)('keeps a dry path to every %s chamber, including at high water', (type) => {
    for (const size of CAVE_SIZES)
      for (const seed of [0, 1, 17, 10539, 4294967295]) {
        const options = { seed, type, size };
        const dry = planCave({ ...options, water: 'dry' });
        const normal = planCave(options);
        const high = planCave({ ...options, water: 'flooded' });
        survey(high);
        const { chambers, resolution: r } = high;
        for (const c of chambers) {
          for (const other of chambers) {
            if (c === other) continue;
            const separation = Math.hypot(c.x - other.x, c.y - other.y) - c.radius - other.radius;
            expect(separation).toBeGreaterThanOrEqual(4.5 - 1e-6);
          }
          for (const p of [c.itemSite, c.creatureSite]) {
            expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeGreaterThan(2.5);
            for (let j = -6; j <= 6; j++)
              for (let i = -6; i <= 6; i++) {
                const x = Math.floor(p.x * r) + i,
                  y = Math.floor(p.y * r) + j;
                if (
                  Math.hypot((x + 0.5) / r - p.x, (y + 0.5) / r - p.y) < 1.49 &&
                  high.cells[y * high.width * r + x] !== 1
                )
                  throw new Error('Artwork overlaps rock or water');
              }
          }
        }
        expect(normal.cells.includes(2)).toBe(true);
        expect(dry.cells.includes(2)).toBe(false);
        expect(high.cells.every((v, k) => v > 0 === dry.cells[k] > 0 && v >= normal.cells[k])).toBe(true);
        expect(boundaries(normal, 2).length).toBeGreaterThan(0);
        expect(boundaries(high, 1).length).toBeGreaterThan(0);
      }
  });

  it('recreates the same illustration without consuming shared state', () => {
    const a = planCave({ seed: 278 });
    const svg = renderCave(a);
    const keyed = renderCave(a, { grid: 1.5, numbers: true });
    expect(keyed.match(/<text /g)).toHaveLength(a.chambers.length);
    expect(keyed).toContain('id="squares"');
    expect(svg).not.toMatch(/<text |squares|NaN|Infinity|undefined|href="(?!#|data:image\/png;base64,[A-Za-z0-9+/]+=*")/);
    expect(renderCave(planCave({ seed: 278 }))).toBe(svg);
    expect(renderCave(planCave({ seed: 279 }))).not.toBe(svg);
  });

  it('keeps the same rock formations as pools fill', () => {
    const rocks = (water: CavePlan['water']) =>
      renderCave(planCave({ seed: 381, water }))
        .split('id="formations"')[1]
        .split('fill="url(#flecks)"')[0];
    expect(rocks('dry')).toBe(rocks('flooded'));
  });

  it('populates independent layers and preserves the survey and illustration underneath', () => {
    const plan = planCave({ seed: 381 });
    const contents = populateCave(plan);
    expect(populateCave(planCave({ seed: 381, water: 'flooded' }))).toEqual(contents);
    const plain = renderCave(plan);
    const loot = renderCave(plan, { items: contents.items });
    const populated = renderCave(plan, contents);
    for (const kind of CAVE_ITEMS) expect(loot).toContain('data-symbol="' + kind + '"');
    for (const kind of CAVE_CREATURES) {
      expect(loot).not.toContain('data-symbol="' + kind + '"');
      expect(populated).toContain('data-symbol="' + kind + '"');
    }
    expect(plain).not.toContain('data-symbol=');
    expect(plain.split('id="formations"')[1].split('</g>')[0]).toBe(
      populated.split('id="formations"')[1].split('</g>')[0],
    );
    expect(renderCave(plan)).toBe(plain);
  });

  it('rejects invalid seeds and spacings', () => {
    for (const seed of [-1, 2 ** 32, 1.3, NaN]) expect(() => planCave({ seed })).toThrow(RangeError);
    expect(() => renderCave(planCave({ seed: 1 }), { grid: Infinity })).toThrow(RangeError);
  });
});
