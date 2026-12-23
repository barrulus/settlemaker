import { expect, it } from 'vitest';
import { assembleSvg, createSettlementSession, type Scene } from '../src/index.js';
import { floraKinds } from '../src/assets/artwork.js';

function fixture(): Scene {
  const ring = [{ x: 1, y: 1 }, { x: 19, y: 1 }, { x: 19, y: 19 }, { x: 1, y: 19 }];
  return {
    version: 2, biome: 'temperate', metersPerUnit: 1, seed: 1, population: 500,
    bounds: { min_x: 0, min_y: 0, max_x: 100, max_y: 100 },
    layers: {
      water: { rings: [], synthetic: false }, fields: [], furrows: [], greens: [], roads: [], piers: [], walls: [],
      buildings: [{ id: 'a', kind: 'craftsmen', landmark: false, glyphBacked: true, ring }],
      symbols: [{ id: 'sm-house', buildingId: 'a', materialVariant: 1, artworkVariant: 0,
        at: { x: 10, y: 10 }, scale: 10, scaleY: 12, rotationDeg: 35, zBand: 'structure' }],
      vegetation: [{ kind: floraKinds('temperate')[0], at: { x: 50, y: 50 }, scale: 8, rotationDeg: 30 }],
    },
  };
}

it('replaces tiny native artwork, adds lit roofs, and restores exact close artwork at the same bounds', () => {
  const scene = fixture();
  const draw = (pixelsPerUnit: number) => assembleSvg(scene, { displayDetail: 'adaptive', pixelsPerUnit });
  const far = draw(.2);
  expect(far).toContain('id="roof-footprints"');
  expect(far).not.toContain('id="symbols"');
  expect(far).not.toContain('M1.00,1.00L19.00');
  expect(far).not.toContain('opacity=".16"');
  expect(far).toContain('<ellipse');
  expect(draw(1)).toContain('opacity=".16"');
  expect(assembleSvg(scene, { displayDetail: 'overview', pixelsPerUnit: 20 })).toContain('id="roof-footprints"');
  expect(draw(20)).toEqual(assembleSvg(scene, { pixelsPerUnit: 20 }));
  expect(draw(.2)).toBe(far);
});

it('uses projected size, preserves custom paint, and retains unrelated structures and compound buildings', () => {
  const scene = fixture(), house = scene.layers.symbols[0];
  scene.layers.symbols.push({ ...house, buildingId: 'b', scale: 60, scaleY: 60 },
    { ...house, buildingId: 'c', buildingIds: ['c', 'd'] },
    { id: 'sm-well', at: house.at, scale: 4, rotationDeg: 0, zBand: 'structure' });
  const svg = assembleSvg(scene, { displayDetail: 'adaptive', pixelsPerUnit: 1, theme: { buildingFill: '#123456' } });
  expect(svg).toContain('id="roof-footprints"');
  expect(svg).toContain('<path fill="#123456"');
  expect(svg).toContain('data-building-id="b"');
  expect(svg).toContain('data-building-ids="c d"');
  expect(svg).toContain('href="#glyph-sm-well"');
});

it('keeps adaptive rendering opt-in and leaves physical exports and the retained scene unchanged', () => {
  const session = createSettlementSession({ name: 'Oak', population: 2200, walls: true, plaza: true, temple: false,
    citadel: false, capital: false, shanty: false, port: false }, { seed: 73, farmland: true });
  const original = session.renderFull(), scene = JSON.stringify(session.scene);
  const view = session.renderView({ width: 100, detail: 'adaptive' });
  expect(view).toContain('id="fields"');
  expect(view).toContain('id="roof-footprints"');
  expect(view).not.toContain('data-field-glyph');
  expect(original).toContain('data-field-glyph');
  expect(session.renderView({ width: 100 })).not.toContain('id="roof-footprints"');
  expect(session.renderFull()).toBe(original);
  expect(JSON.stringify(session.scene)).toBe(scene);
});

it('shares distant turf paint without merging adjoining outlines or moving park walks', () => {
  const scene = fixture(), ring = scene.layers.buildings[0].ring;
  scene.layers.greens = [{ ring }, { ring, paths: [ring] }, { ring }];
  const overview = assembleSvg(scene, {displayDetail: 'overview', pixelsPerUnit: .3});
  const greens = overview.split('<g id="greens">')[1].split('<g id="shadows"')[0];
  expect(greens.match(/data-green-biome/g)).toHaveLength(2);
  expect(greens).toMatch(/<path d="[^"]+"\/><path d="[^"]+"\/><\/g>\s*<path class="park-path"/);
  expect(assembleSvg(scene).match(/data-green-biome/g)).toHaveLength(3);
});

it('combines distant tile strokes only within a single painted roof section', async () => {
  const { compactRoofStrokes } = await import('../src/output/display-detail.js');
  const stroke = (x: number) => `<path d="M${x},1L2,3" fill="none" stroke="#123" stroke-width=".1" opacity=".3"/>`;
  const roof = `<g data-roof-section="1" data-roof-material="tile">${stroke(1)}${stroke(2)}<path fill="red"/>${stroke(3)}</g>`;
  const compact = compactRoofStrokes(roof);
  expect(compact).toContain('d="M1,1L2,3M2,1L2,3"');
  expect(compact).toContain('<path fill="red"/>' + stroke(3));
  expect(compactRoofStrokes(stroke(1) + stroke(2))).toBe(stroke(1) + stroke(2));
});
