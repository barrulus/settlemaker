import { describe, expect, it } from 'vitest';
import { Model } from '../src/generator/model.js';
import { Patch } from '../src/generator/patch.js';
import { Point } from '../src/types/point.js';
import { mapToGenerationParams } from '../src/input/azgaar-input.js';
import { createSettlementModel, parseSettlementUrl } from '../src/index.js';

describe('merging consecutive short junctions', () => {
  it('redirects every reference to a junction before removing duplicate vertices', async () => {
    const { burg } = await parseSettlementUrl(new URLSearchParams('pop=3000&seed=19'));
    const model = new Model(mapToGenerationParams(burg, 19));
    const a = new Point(0, 0), b = new Point(1, 0), c = new Point(2, 1);
    const first = new Patch([a, b, new Point(30, -30), new Point(-30, -30)]);
    const second = new Patch([c, a, new Point(-30, 30), new Point(30, 30)]);
    // The first contraction leaves two copies of a in this neighbour.
    // The second must redirect both of them to c.
    const neighbour = new Patch([b, a, c, new Point(30, 0), new Point(30, -30)]);
    model.patches = [first, second, neighbour];
    model.inner = [first, second];
    model['cellSize'] = 10;
    model['repairJunctions'] = true;
    model['optimizeJunctions']();
    for (const patch of model.patches) {
      expect(patch.shape.contains(a)).toBe(false);
      expect(patch.shape.contains(b)).toBe(false);
      expect(patch.shape.vertices.filter(v => v === c)).toHaveLength(1);
    }
  });

  it('generates Harbridge without losing residents or changing its seed', async () => {
    const parsed = await parseSettlementUrl(new URLSearchParams(
      'pop=111400&name=Harbridge&seed=19&roads=45:main:through&farmland=0',
    ));
    const model = createSettlementModel(parsed.burg, { seed: parsed.seedOverride, farmland: parsed.farmland });
    expect(model.seed).toBe(19);
    expect(model.residents).toMatchObject({ requested: 111400, assigned: 111400, unassigned: 0 });
    expect(model.degradedFlags).toEqual([]);
    expect(model.scene.layers.fields).toHaveLength(0);
    expect(model.scene.layers.roads.length).toBeGreaterThan(0);
  });
});
