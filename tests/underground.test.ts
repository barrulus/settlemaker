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
  HOUSE_PRESETS,
  firstLevel,
  UNDERGROUND_CONTENTS,
  type UndergroundPlan,
} from '../src/caves/index.js';

function explore(p: UndergroundPlan) {
  const { cells, width, resolution: r } = p;
  const stride = width * r;
  const at = (c: { x: number; y: number }) => Math.floor(c.x * r) + stride * Math.floor(c.y * r);
  // Above the wall walk, isolated towers are reached via the floor below.
  // Each landing must also have a matching flight on that floor.
  const pending =
    p.kind === 'castle' && p.level > 2
      ? p.links.filter((l) => l.to === p.level - 1).map(at)
      : [at(p.entrance)];
  const visited = new Uint8Array(cells.length);
  for (const index of pending) visited[index] = 1;
  for (const i of pending) {
    for (const n of [i - stride, i + stride, i - 1, i + 1]) {
      if (!cells[n] || visited[n]) continue;
      visited[n] = 1;
      pending.push(n);
    }
  }
  return { visited, pending, stride, at };
}

function checkRoutes(p: UndergroundPlan) {
  const { cells } = p;
  const radius = 1.48 * symbolScale(p.kind);
  const { visited, pending, stride, at } = explore(p);
  expect(cells.every((v, i) => v === visited[i])).toBe(true);
  expect(
    pending.every(
      (i) => i > stride && i < cells.length - stride && i % stride > 0 && i % stride < stride - 1,
    ),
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
      expect(svg).not.toMatch(/NaN|Infinity|undefined|href="(?!#|data:image\/png;base64,[A-Za-z0-9+/]+=*")/);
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

describe('ruined structures', () => {
  it.each(['house', 'castle', 'dungeon', 'crypt'] as const)(
    'keeps the %s survey, stairs and contents intact',
    (kind) => {
      const levels = kind === 'crypt' ? 1 : 5;
      for (const level of levels === 1 ? [1] : [1, 2, 5]) {
        const plan = planUnderground({ kind, seed: 381, level, levels });
        const survey = structuredClone(plan);
        const contents = populateCave(plan);
        const intact = renderUnderground(plan, contents);
        const options = { ...contents, condition: 'ruined' as const };
        const ruins = renderUnderground(plan, options);
        expect(ruins).toContain('id="ruins"');
        expect(ruins).toContain('href="#chip"');
        expect(ruins).not.toMatch(/NaN|Infinity|undefined|#fb8a32|#f5922d/);
        expect(ruins).toBe(renderUnderground(plan, options));
        expect(ruins.match(/id="rim" d="[^"]+"|data-(?:level|symbol)="[^"]+"/g)).toEqual(
          intact.match(/id="rim" d="[^"]+"|data-(?:level|symbol)="[^"]+"/g),
        );
        const unfurnished = renderUnderground(plan, { ...options, furnishings: false });
        expect(unfurnished.split('id="ruins"')[1]).toBe(ruins.split('id="ruins"')[1]);
        expect(plan).toEqual(survey);
        expect(renderUnderground(plan, { ...contents, condition: 'intact' })).toBe(intact);
      }
    },
  );

  it.each(['crypt', 'dungeon'] as const)('uses damaged %s fittings without changing the loot', (kind) => {
    for (const size of CAVE_SIZES) {
      const plan = planUnderground({ kind, seed: 381, size });
      const svg = renderUnderground(plan, { condition: 'ruined' });
      expect(svg).not.toContain('data-symbol=');
      expect(svg).not.toContain('href="#beam"');
      expect(svg).toContain('href="#fallen-door"');
      const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
      for (const ref of svg.matchAll(/href="#([^"]+)"/g)) expect(ids.has(ref[1]), ref[1]).toBe(true);
      if (kind === 'crypt') {
        expect(svg).toContain('href="#s-broken-tomb"');
        expect(svg).toContain('href="#s-split-altar"');
        const plain = renderUnderground(plan, { condition: 'ruined', furnishings: false });
        expect(plain).not.toContain('href="#s-broken-tomb"');
      } else expect(svg).not.toContain('id="s-broken-tomb"');
    }
  });

  it.each(['cave', 'mine'] as const)('leaves %s renders alone', (kind) => {
    const plan = planUnderground({ kind, seed: 0 });
    expect(renderUnderground(plan, { condition: 'ruined' })).toBe(renderUnderground(plan));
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

describe('house presets', () => {
  it.each([
    ['house', 1, 2, 2],
    ['inn', 2, 2, 3],
    ['tavern', 1, 1, 1],
    ['manor', 2, 2, 3],
    ['guildhall', 2, 2, 3],
    ['temple', 1, 1, 1],
    ['church', 1, 2, 2],
    ['cathedral', 3, 3, 3],
    ['monastery', 2, 2, 2],
    ['windmill', 3, 3, 3],
    ['watermill', 2, 2, 2],
    ['smithy', 1, 1, 1],
    ['workshop', 1, 1, 1],
    ['warehouse', 2, 2, 2],
    ['granary', 2, 2, 2],
    ['shop', 2, 2, 2],
  ] as const)('chooses the %s floor count by size unless overridden', (preset, small, medium, large) => {
    for (const size of CAVE_SIZES) {
      const options = { kind: 'house', seed: 381, preset, size } as const;
      const expected = { small, medium, large }[size];
      const p = planUnderground(options);
      if (p.kind !== 'house') throw new Error();
      expect(p.levels).toBe(expected);
      expect(p.links.some((l) => l.to === 2)).toBe(expected > 1);
      expect(planUnderground({ ...options, levels: 4, level: 4 }).level).toBe(4);
    }
  });

  it.each([
    ['windmill', ['Meal floor'], 'Stone floor'],
    ['watermill', ['Meal floor', 'Flour store', 'Counting office'], 'Stone floor'],
    ['smithy', ['Forge', 'Fuel store', 'Tool room'], 'Workshop'],
    ['workshop', ['Workshop', 'Tool room', 'Finishing room'], 'Finishing room'],
    ['warehouse', ['Warehouse', 'Loading bay', 'Counting office'], 'Hoist'],
    ['granary', ['Grain bin', 'Grain store', 'Weighing room'], 'Hoist'],
    ['shop', ['Sales floor', 'Stockroom', 'Counting office'], 'Bedroom'],
    ['temple', ['Portico', 'Temple hall', 'Sanctuary', 'Colonnade'], 'Upper gallery'],
    ['church', ['Nave', 'Chancel', 'Baptistry', 'Bell tower'], 'Organ loft'],
    ['cathedral', ['Apse', 'Choir', 'Crossing', 'Transept', 'Chapel', 'Nave'], 'Belfry'],
    ['monastery', ['Cloister', 'Chapter house', 'Abbey church', 'Refectory', 'Scriptorium'], 'Dormitory'],
    ['inn', ['Taproom', 'Kitchen', 'Reception'], 'Guest room'],
    ['tavern', ['Drinking hall', 'Kitchen', 'Back room', 'Cask store'], 'Bedroom'],
    ['guildhall', ['Assembly hall', 'Counting office', 'Treasury'], 'Council room'],
    ['manor', ['Banquet hall', 'Reception hall', 'Kitchen', 'Servants’ hall'], 'Private suite'],
  ] as const)('gives the %s distinct public and private rooms', (preset, uses, upstairs) => {
    const options = { kind: 'house', preset, seed: 381, levels: 2 } as const;
    const base = planUnderground(options),
      upper = planUnderground({ ...options, level: 2 });
    if (base.kind !== 'house' || upper.kind !== 'house') throw new Error();
    expect(base.chambers.map((c) => c.use)).toEqual(expect.arrayContaining([...uses]));
    expect(upper.chambers.some((c) => c.use === upstairs)).toBe(true);
    const svg = renderUnderground(base, populateCave(base));
    expect(svg).toContain('<title>' + uses[0] + '</title>');
    expect(renderUnderground(planUnderground(options), populateCave(base))).toEqual(svg);
    expect(renderUnderground(base, { furnishings: false })).not.toContain('<title>' + uses[0] + '</title>');
    const ruins = renderUnderground(base, { condition: 'ruined' });
    expect(ruins).toContain('id="ruins"');
    expect(ruins.match(/id="rim" d="[^"]+"|data-level="[^"]+"/g)).toEqual(
      svg.match(/id="rim" d="[^"]+"|data-level="[^"]+"/g),
    );
    if (preset === 'guildhall') {
      const treasury = base.chambers.find((c) => c.use === 'Treasury')!;
      const doors = base.fittings.filter(
        (f) =>
          f.kind === 'door' &&
          Math.abs(f.x - treasury.x) <= treasury.halfWidth + 0.25 &&
          Math.abs(f.y - treasury.y) <= treasury.halfHeight + 0.25,
      );
      expect(doors).toHaveLength(1);
      expect(doors[0].y).toBe(treasury.y + treasury.halfHeight + 0.25);
    }
  });

  it.each(['temple', 'church', 'cathedral', 'monastery'] as const)(
    'keeps the %s void clear and routes its stairs through the correct tower',
    (preset) => {
      const options = { kind: 'house', preset, seed: 381, levels: 2 } as const;
      const ground = planUnderground(options);
      const upper = planUnderground({ ...options, level: 2 });
      const flat = planUnderground({ ...options, levels: 1 });
      if (ground.kind !== 'house' || upper.kind !== 'house' || flat.kind !== 'house') throw new Error();
      expect(flat.links).toHaveLength(0);
      expect(ground.links).toHaveLength(preset === 'cathedral' ? 2 : 1);
      const locations = upper.garden ? [upper.garden] : upper.openBelow!;
      expect(locations.length).toBeGreaterThan(0);
      for (const pos of locations) {
        const i =
          Math.floor(pos.y * upper.resolution) * upper.width * upper.resolution +
          Math.floor(pos.x * upper.resolution);
        expect(upper.cells[i]).toBe(0);
        expect(ground.cells[i]).toBe(preset === 'monastery' ? 0 : 1);
      }
      const svg = renderUnderground(upper);
      expect(svg).toContain(preset === 'monastery' ? 'id="cloister-garden"' : 'id="open-below"');
      expect(svg).not.toMatch(/undefined|NaN|Infinity/);
      const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
      for (const ref of svg.matchAll(/href="#([^"]+)"/g)) expect(ids.has(ref[1]), ref[1]).toBe(true);
      if (preset === 'cathedral') {
        expect(ground.chambers.filter((c) => c.use === 'Transept')).toHaveLength(2);
        expect(ground.links[0].x).not.toBe(ground.links[1].x);
      }
    },
  );

  it.each(HOUSE_PRESETS)('supports and connects every %s floor with aligned stairs', (preset) => {
    for (const size of CAVE_SIZES)
      for (const seed of [0, 381, 4294967295])
        for (const loops of [false, true]) {
          const options = { kind: 'house', size, preset, seed, levels: 5, loops } as const;
          const first = firstLevel('house', 5, preset);
          const floors = Array.from({ length: 6 - first }, (_, i) => {
            const p = planUnderground({ ...options, level: i + first });
            if (p.kind !== 'house') throw new Error();
            return p;
          });
          for (const [i, p] of floors.entries()) {
            checkRoutes(p);
            if (i) {
              const lower = floors[i - 1];
              const [small, big] = p.level === 1 ? [lower, p] : [p, lower];
              expect(small.cells.every((v, j) => !v || big.cells[j])).toBe(true);
            }
            expect([...new Set(p.links.map((l) => l.to))]).toEqual(
              [p.level - 1, p.level + 1].filter((l) => l >= first && l <= 5),
            );
            for (const { x, y, to, kind } of p.links) {
              expect(floors[to - first].links).toContainEqual({ kind, x, y, to: p.level });
              expect(
                p.cells[Math.floor(y * p.resolution) * p.width * p.resolution + Math.floor(x * p.resolution)],
              ).toBe(1);
            }
          }
        }
  });

  it.each(['windmill', 'watermill'] as const)('aligns the %s drive across floors', (preset) => {
    const options = { kind: 'house', preset, seed: 381 } as const;
    const floors = [1, 2, 3, 4].map((level) => {
      const p = planUnderground({ ...options, level, levels: 4 });
      if (p.kind !== 'house' || !p.mill) throw new Error();
      const svg = renderUnderground(p, { furnishings: false });
      expect(svg).toContain('id="mill-drive"');
      expect(svg.match(/class="millstone"/g)?.length ?? 0).toBe(level === 2 ? 2 : 0);
      const room = p.chambers[0];
      expect(p.mill.shaft).toEqual({ x: room.x, y: room.y });
      if (preset === 'watermill') {
        expect(Math.abs(p.mill.wheel!.x - room.x)).toBeGreaterThan(room.halfWidth);
        expect(svg).toContain('id="waterwheel"');
      } else {
        expect(room.shape).toBe('round');
        expect(p.mill.wheel).toBeUndefined();
      }
      return p;
    });
    for (const [i, p] of floors.entries()) {
      expect(p.mill).toEqual(floors[0].mill);
      if (i && preset === 'windmill')
        expect(p.chambers[0].halfWidth).toBeLessThan(floors[i - 1].chambers[0].halfWidth);
    }
    expect(renderUnderground(planUnderground({ ...options, levels: 1 }))).toContain('class="millstone"');
  });

  it.each(['warehouse', 'granary'] as const)('has separate %s stairs and a goods hoist', (preset) => {
    const p = planUnderground({ kind: 'house', preset, seed: 381, level: 2, levels: 3 });
    if (p.kind !== 'house') throw new Error();
    for (const to of [1, 3]) {
      const links = p.links.filter((link) => link.to === to);
      expect(links.map((l) => l.kind)).toEqual(['stairs', 'hoist']);
      expect(links[0].y).not.toBe(links[1].y);
    }
    expect(renderUnderground(p, { condition: 'ruined' })).toContain('data-access="hoist"');
  });

  it('keeps the ordinary house default and reserves floor zero for multi-storey inns', () => {
    const options = { kind: 'house', seed: 381 } as const;
    expect(planUnderground(options)).toEqual(planUnderground({ ...options, preset: 'house' }));
    expect(() => planUnderground({ ...options, level: 0 })).toThrow();
    expect(() => planUnderground({ ...options, preset: 'inn', levels: 1, level: 0 })).toThrow();
    const flat = planUnderground({ ...options, preset: 'inn', levels: 1 });
    if (flat.kind !== 'house') throw new Error();
    expect(flat.links).toHaveLength(0);
    const cellar = planUnderground({ ...options, preset: 'inn', level: 0 });
    if (cellar.kind !== 'house') throw new Error();
    expect(cellar.fittings.every((f) => f.kind !== 'window')).toBe(true);
    expect(renderUnderground(cellar)).toContain('data-level="1"');
    expect(renderUnderground(planUnderground({ ...options, preset: 'inn' }))).toContain('Down to cellar');
  });
});

describe('building interiors', () => {
  it.each([
    [42, 'small', 1, 0, 3],
    [64, 'large', 3, 0, 5],
    [17, 'large', 2, 1, 5],
  ] as const)(
    'requires passage through each gate to reach the hall for seed %i',
    (seed, size, count, holes, gates) => {
      const p = planUnderground({ kind: 'castle', seed, size, loops: false });
      if (p.kind !== 'castle') throw new Error();
      checkRoutes(p);
      const yards = p.court!.yards!;
      expect(yards).toHaveLength(count);
      expect(yards[0].holes).toHaveLength(holes);
      const hall = p.chambers.find((c) => c.use === 'Great hall')!;
      const entrances = p.fittings.filter((f) => f.kind === 'gate');
      expect(entrances).toHaveLength(gates);
      for (const gate of entrances) {
        if (gate.x === p.entrance.x && gate.y === p.entrance.y) continue;
        const cells = p.cells.slice();
        const { resolution: r } = p;
        for (let i = 0; i < 3 * r; i++) {
          const d = (i + 0.5) / r - 1.5;
          const x = gate.x + (gate.angle === 90 ? d : 0);
          const y = gate.y + (gate.angle === 0 ? d : 0);
          cells[Math.floor(x * r) + p.width * r * Math.floor(y * r)] = 0;
        }
        const { visited, at } = explore({ ...p, cells });
        expect(visited[at(hall)]).toBe(0);
      }
    },
  );

  it('groups the household, garrison and gate around a defensible approach', () => {
    for (const size of CAVE_SIZES) {
      for (const seed of [9, 13, 16, 381]) {
        const p = planUnderground({ kind: 'castle', seed, size, loops: false });
        if (p.kind !== 'castle') throw new Error();
        const find = (use: (typeof p.chambers)[number]['use']) => p.chambers.find((c) => c.use === use)!;
        const gate = find('Gatehouse'),
          hall = find('Great hall'),
          gallery = find('Gallery');
        expect(gate.x).toBe(p.entrance.x);
        expect(gate.y).toBeGreaterThan(p.court!.centre.y);
        expect(hall.x).toBe(p.court!.centre.x);
        expect(gallery.y).toBeLessThan(hall.y);
        const gateposts = p.chambers.filter((c) => c.use === 'Guard post');
        expect(gateposts).toHaveLength(2);
        for (const c of gateposts) {
          expect(c.y).toBe(gate.y);
          if (size !== 'medium') expect(c.shape).toBe(size === 'small' ? 'square' : 'round');
        }
        const kitchen = find('Kitchen'),
          pantry = find('Pantry'),
          guard = find('Guardroom');
        expect(kitchen.y).toBe(pantry.y);
        expect(Math.abs(kitchen.x - pantry.x)).toBe(kitchen.halfWidth + pantry.halfWidth + 1);
        expect((kitchen.x - hall.x) * (guard.x - hall.x)).toBeLessThan(0);
        for (const use of ['Armoury', 'Barracks'] as const)
          expect(Math.sign(find(use).x - hall.x)).toBe(Math.sign(guard.x - hall.x));
        for (const tower of p.chambers.filter((c) => c.shape === 'round' && c.use !== 'Guard post')) {
          if (tower.y < hall.y) expect(tower.y).toBe(gallery.y);
          else {
            expect(tower.use).toBe('Watchtower');
            expect(
              p.court!.outline.filter((q) => Math.abs(q.x - tower.x) === 6 && Math.abs(q.y - tower.y) === 4),
            ).toHaveLength(2);
          }
        }
        expect(!!p.court!.innerGate).toBe(size === 'large');
        if (p.court!.innerGate) {
          const g = p.court!.innerGate;
          expect(find('Inner ward').y).toBeLessThan(g.y);
          expect(find('Courtyard').y).toBeGreaterThan(g.y);
          expect(p.fittings).toContainEqual({ ...g, kind: 'gate', angle: 90 });
          // The inner gate is the sole opening across the dividing wall.
          const stride = p.width * p.resolution;
          const row = g.y * p.resolution * stride;
          const start = (g.x - gallery.halfWidth) * p.resolution;
          const stop = (g.x + gallery.halfWidth) * p.resolution;
          expect(p.cells.slice(row + start, row + stop).filter(Boolean)).toHaveLength(3 * p.resolution);
        }
      }
    }
  });

  it.each([17, 42, 64, 381])(
    'connects the gate loft and flanking towers by a wall walk for seed %i',
    (seed) => {
      for (const size of CAVE_SIZES) {
        const options = { kind: 'castle', size, seed, loops: false, levels: 4 } as const;
        const base = planUnderground(options);
        const walk = planUnderground({ ...options, level: 2 });
        const high = planUnderground({ ...options, level: 4 });
        if (base.kind !== 'castle' || walk.kind !== 'castle' || high.kind !== 'castle') throw new Error();
        checkRoutes(walk);
        expect(renderUnderground(walk, { furnishings: false })).toContain('id="wall-walk"');
        for (const c of base.chambers.filter((r) => r.use === 'Gatehouse' || r.use === 'Watchtower')) {
          const use = c.use === 'Gatehouse' ? 'Winch room' : 'Watchtower';
          expect(walk.chambers).toContainEqual(expect.objectContaining({ x: c.x, y: c.y, use }));
        }
        const hall = base.chambers.find((c) => c.use === 'Great hall')!;
        expect(
          high.roofs!.some(
            (r) => Math.abs(hall.x - r.x) < r.halfWidth && Math.abs(hall.y - r.y) < r.halfHeight,
          ),
        ).toBe(true);
        expect(high.chambers.every((c) => c.shape === 'round')).toBe(true);
        expect(high.links.length).toBeGreaterThan(0);
        expect(high.links.every((l) => l.to === 3)).toBe(true);
        checkRoutes(high);
        const extended = planUnderground({ ...options, level: 4, levels: 5 });
        expect(extended.chambers.slice(0, high.chambers.length)).toEqual(high.chambers);
      }
    },
  );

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
    'keeps %s stairs continuous until their own roof and supports every floor',
    (kind) => {
      const silhouettes = new Set<string>();
      for (let seed = 0; seed < 16; seed++) {
        const options = { kind, seed, levels: 5, size: 'large' as const };
        const base = planUnderground(options);
        if (base.kind === 'cave') throw new Error();
        const shaft = ({ x, y }: { x: number; y: number }) => `${x},${y}`;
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
          const incoming = previous.links
            .filter((l) => l.to === level)
            .map(shaft)
            .sort();
          const down = p.links
            .filter((l) => l.to === level - 1)
            .map(shaft)
            .sort();
          const up = p.links
            .filter((l) => l.to === level + 1)
            .map(shaft)
            .sort();
          expect(down).toEqual(incoming);
          expect(down.length).toBeGreaterThan(0);
          expect(up.every((s) => down.includes(s))).toBe(true);
          if (kind === 'house') expect(up).toEqual(level === 5 ? [] : down);
          else {
            checkRoutes(p);
            for (const link of p.links)
              expect(
                p.chambers.some(
                  (r) => r.shape === 'round' && Math.hypot(r.x - link.x, r.y - link.y) < r.halfWidth,
                ),
              ).toBe(true);
            if (level === 5) {
              expect(up).toEqual([]);
              expect(down.length).toBeLessThan(base.links.length);
            }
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
