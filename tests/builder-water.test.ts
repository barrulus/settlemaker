import { describe, expect, it } from 'vitest';
import { inWater } from '../src/generator/water-index.js';
import type { AzgaarBurgInput } from '../src/input/azgaar-input.js';
import { withBuilderRiver } from '../src/settlement/builder-river.js';
import { planStreetSettlement } from '../src/settlement/streets.js';
import { parseSettlementUrl } from '../src/url/params.js';

const town: AzgaarBurgInput = {
  name: 'Westford', population: 500, port: false, walls: true, citadel: false,
  temple: false, shanty: false, capital: false, plaza: true, roadBearings: [45, 175, 260],
};

describe('builder water', () => {
  it('accepts a river without a port and distinguishes fishing off from automatic', async () => {
    const { burg } = await parseSettlementUrl(new URLSearchParams('river=1&fishing=0'));
    expect(burg).toMatchObject({ river: true, fishing: false, port: false });
    expect(burg.oceanBearing).toBeUndefined();
    expect((await parseSettlementUrl(new URLSearchParams('river=1'))).burg.fishing).toBeUndefined();
  });

  it('uses the same channel across harbour and fishing choices and protects supplied surveys', () => {
    const input = { ...town, river: true };
    const river = withBuilderRiver(input, 32);
    expect(withBuilderRiver({ ...input, port: true, fishing: true }, 32).rivers).toEqual(river.rivers);
    expect(withBuilderRiver(input, 33).rivers).not.toEqual(river.rivers);
    expect(withBuilderRiver(river, 33)).toBe(river);
    expect(input).not.toHaveProperty('rivers');
  });

  it('rotates an inland river clockwise from north without changing the bends or adding a coast', async () => {
    const { burg } = await parseSettlementUrl(new URLSearchParams('river=1&riverBearing=0'));
    expect(burg.riverBearing).toBe(0);
    expect(burg.oceanBearing).toBeUndefined();
    const course = (riverBearing: number) => withBuilderRiver({ ...burg, riverBearing }, 42).rivers![0];
    const north = course(0), east = course(90);
    expect(north.centreline.at(-1)!.y).toBeLessThan(north.centreline[0].y);
    expect(east.widthsM).toEqual(north.widthsM);
    for (const [i, p] of north.centreline.entries()) {
      expect(east.centreline[i].x).toBeCloseTo(-p.y);
      expect(east.centreline[i].y).toBeCloseTo(p.x);
    }
  });

  it('directs coastal rivers out to sea even with a saved inland bearing', () => {
    const input = { ...town, river: true, oceanBearing: 0 };
    expect(withBuilderRiver({ ...input, riverBearing: 180 }, 7).rivers).toEqual(withBuilderRiver(input, 7).rivers);
  });

  for (const population of [40, 4200]) {
    for (const [kind, water] of [
      ['river', { river: true }],
      ['coast', { oceanBearing: 0 }],
      ['estuary', { river: true, oceanBearing: 90 }],
    ] as const) {
      it(`supports independent harbours and fishing for ${kind} maps with ${population} residents`, () => {
        const input = { ...town, ...water, population };
        for (const harbourSize of [undefined, 'small', 'large'] as const) {
          const port = !!harbourSize;
          const plan = (fishing: boolean) =>
            planStreetSettlement({ ...input, port, harbourSize, fishing }, { seed: 7 });
          const off = plan(false), on = plan(true);
          expect(on.core).toEqual(off.core);
          expect(on.buildings).toBeGreaterThan(0);
          expect(inWater(on.core, on.water)).toBe(false);
          expect(on.harbour?.kind).toBe(port ? kind === 'river' ? 'river' : 'ocean' : undefined);
          expect(off.harbour).toEqual(on.harbour);
          expect(off.quays.some(q => q.fishing)).toBe(false);
          expect(off.shelter?.fishing.length ?? 0).toBe(0);
          expect(on.quays.some(q => q.fishing) || !!on.shelter?.fishing.length).toBe(true);
          for (const quay of on.quays) {
            expect(inWater(quay.landing, on.water)).toBe(false);
            for (const [, tip] of quay.piers) expect(inWater(tip, on.water)).toBe(true);
          }
        }
      });
    }
  }

  it('reserves a longer working quay for a large river port even in a hamlet', () => {
    const piers = (harbourSize: 'small' | 'large') => planStreetSettlement(
      { ...town, population: 40, river: true, port: true, harbourSize }, { seed: 7 },
    ).harbour!.piers;
    expect(piers('large').length).toBeGreaterThan(piers('small').length);
  });

  it.each([
    { seed: 312, population: 40, oceanBearing: 90, roadBearings: [45, 175, 260], port: false },
    { seed: 10, population: 85, oceanBearing: 290, roadBearings: [150, 286], port: true },
  ])('leaves room for houses at a narrow river mouth (seed $seed)', ({ seed, ...input }) => {
    const plan = planStreetSettlement({ ...town, ...input, river: true, fishing: true, harbourSize: 'small' }, { seed });
    expect(plan.unassigned).toBe(0);
    expect(plan.buildings).toBeGreaterThan(0);
  });
});
