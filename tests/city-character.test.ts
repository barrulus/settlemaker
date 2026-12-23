import { describe, expect, it } from 'vitest';
import { Point } from '../src/index.js';
import { mapToGenerationParams } from '../src/input/azgaar-input.js';
import { Model } from '../src/generator/model.js';
import { Patch } from '../src/generator/patch.js';
import { buildAdjacency } from '../src/generator/adjacency.js';
import { cityUrbanity } from '../src/generator/city-character.js';
import { assignSprawl } from '../src/generator/zoning.js';

function grid(radius: number) {
  const vertices = new Map<string, Point>();
  const vertex = (x: number, y: number) => {
    const key = `${x},${y}`;
    if (!vertices.has(key)) vertices.set(key, new Point(x, y));
    return vertices.get(key)!;
  };
  const patches: Patch[] = [];
  for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) {
    patches.push(new Patch([vertex(x,y), vertex(x+1,y), vertex(x+1,y+1), vertex(x,y+1)]));
  }
  return patches;
}

describe('physical city outskirts', () => {
  it('skips oversized frontage and spends the remaining land on connected blocks', () => {
    const patches = grid(3);
    // Stretch one column while retaining shared edges and vertex identities.
    for (const v of new Set(patches.flatMap(p => p.shape.vertices))) if (v.x > 1) v.x += 1;
    const adjacency = buildAdjacency(patches);
    const inner = patches.filter(p => p.shape.centroid.length < 1);
    const large = patches.find(p => p.shape.centroid.x === 2 && p.shape.centroid.y === .5)!;
    assignSprawl({ patches, inner, adjacency, coreRadius: 1, population: 100000,
      roads: [{ direction: new Point(1, 0), weight: 1, rawWeight: 1 }],
      isBuildable: () => true, budget: 20, compact: true, areaBudget: 1.5, blockArea: 1 });
    const built = patches.filter(p => p.zone === 'suburb');
    expect(built).toHaveLength(1);
    expect(large.zone).toBe('wilderness');
    expect(built.every(p => adjacency.neighboursOf(p).some(n => n.zone !== 'wilderness'))).toBe(true);
  });

  it('carries urban access across a reserved bridge into the opposite-bank neighbourhood', () => {
    for (const bridged of [false, true]) {
      const params = mapToGenerationParams({ name: 'Two banks', population: 10000 }, 2);
      params.development = { coreBuildings: 100, texturePopulation: 10000, metresPerUnit: 3, landScale: 1 };
      const model = new Model(params);
      model.patches = grid(6);
      for (const p of model.patches) {
        const { x, y } = p.shape.centroid;
        p.zone = x < -1 && Math.abs(y) < 3 ? 'core'
          : x > 1 && x < 5 && Math.abs(y) < 3 ? 'suburb' : 'wilderness';
      }
      model.adjacency = buildAdjacency(model.patches);
      const far = model.patches.filter(p => p.zone === 'suburb');
      const landing = far.find(p => p.shape.centroid.x === 1.5 && p.shape.centroid.y === .5)!;
      if (bridged) model.riverSuburbPatches = [landing, ...far.filter(p => p !== landing)];
      const values = far.map(p => cityUrbanity(model, p));
      if (bridged) {
        expect(cityUrbanity(model, landing)).toBeGreaterThan(0);
        expect(Math.max(...values)).toBeGreaterThan(.2);
        expect(Math.max(...values)).toBeLessThan(1);
      } else expect(values.every(value => value === 0)).toBe(true);
    }
  });

  it('tapers every boundary of an asymmetric city, including its short sides', () => {
    const params = mapToGenerationParams({ name: 'Uneven city', population: 200000 }, 2);
    params.development = { coreBuildings: 100, texturePopulation: 10000, metresPerUnit: 3, landScale: 1 };
    const model = new Model(params);
    model.patches = grid(16);
    for (const p of model.patches) {
      const { x, y } = p.shape.centroid;
      p.zone = Math.abs(x)<1 && Math.abs(y)<1 ? 'core'
        : x>-5 && x<5 && y>-13 && y<5 ? 'suburb' : 'wilderness';
      p.withinCity = p.zone !== 'wilderness';
    }
    model.adjacency = buildAdjacency(model.patches);
    const edge = model.patches.filter(p => p.zone==='suburb'
      && model.adjacency!.neighboursOf(p).some(n=>!n.withinCity));
    expect(edge.length).toBeGreaterThan(40);
    for (const p of edge) expect(cityUrbanity(model,p)).toBeLessThan(.05);
    const core = model.patches.find(p=>p.zone==='core')!;
    expect(cityUrbanity(model,core)).toBe(1);
    const nearCore = model.patches.find(p=>p.shape.centroid.x===1.5 && p.shape.centroid.y===.5)!;
    expect(cityUrbanity(model,nearCore)).toBeGreaterThan(.8);
  });

  it.each([[1,0], [0,-1], [-1,0], [0,1]])('grows along the supplied route (%s, %s)', (x,y) => {
    const patches = grid(25), adjacency = buildAdjacency(patches);
    const inner = patches.filter(p=>p.shape.centroid.length<2);
    assignSprawl({ patches, inner, adjacency, coreRadius: 2, population: 200000,
      roads: [{direction: new Point(x,y), weight: 1, rawWeight: 1}],
      isBuildable: ()=>true, budget: 350, compact: true, seed: 2 });
    const built = patches.filter(p=>p.zone==='suburb' || p.zone==='core');
    const projection = built.map(p=>p.shape.centroid.x*x+p.shape.centroid.y*y);
    expect(Math.max(...projection)/-Math.min(...projection)).toBeGreaterThan(1.6);
    expect(built).toHaveLength(inner.length+350);
    const occupied = new Set(built), connected = new Set(inner), queue = [...inner];
    for (let i=0;i<queue.length;i++) for (const n of adjacency.neighboursOf(queue[i])) {
      if (occupied.has(n) && !connected.has(n)) { connected.add(n); queue.push(n); }
    }
    expect(connected.size).toBe(built.length);
  });
});
