import { expect, it } from 'vitest';
import { createSettlementSession, createSkin, parseSettlementUrl } from '../src/index.js';

const aldford = async () => parseSettlementUrl(new URLSearchParams(
  'name=Aldford&pop=7000&seed=173566&walls=1&plaza=1&roads=5%3Atown%2C108%3Amain%2C228%3Amain',
));

it('renders Medieval deterministically on the same Aldford survey and frames only the full sheet', async () => {
  const { burg, seedOverride } = await aldford();
  const session = createSettlementSession(burg, { seed: seedOverride });
  const natural = session.renderFull();
  const appearance = { theme: 'medieval' } as const;
  const svg = session.renderFull(appearance);
  expect(svg).toContain('data-medieval="home"');
  expect(svg).toContain('data-medieval="hall"');
  expect(svg).toContain('data-medieval="walls"');
  expect(svg).toContain('data-medieval="tree"');
  expect(svg.match(/data-medieval="frame"/g)).toHaveLength(1);
  expect(svg).not.toMatch(/NaN|undefined|Infinity/);
  expect(svg.match(/data-building-id="[^"]+"/g)).toEqual(natural.match(/data-building-id="[^"]+"/g));
  expect(session.renderView({ appearance })).not.toContain('data-medieval="frame"');
  expect(session.renderFull(appearance)).toBe(svg);
  expect(natural).not.toContain('data-medieval');
  expect(session.renderFull()).toBe(natural);
});

it('respects an imported house drawing and custom ink', async () => {
  const { burg, seedOverride } = await aldford();
  const skin = createSkin({ version: 1, id: 'test', name: 'Test', glyphs: {
    'sm-city-row-house-a': { body: '<path class="test-house" d="M20 20H44V44Z"/>' },
  } });
  const session = createSettlementSession(burg, { seed: seedOverride, skin });
  const svg = session.renderFull({ theme: 'medieval', style: { smInk: '#123abc' } });
  expect(svg).toContain('class="test-house"');
  expect(svg).toContain('stroke="#123abc"');
});

it('keeps the three cathedral finials upright on rotated and stretched sites', async () => {
  const { PALETTES, themeFrom, medievalBuilding } = await import('../src/index.js');
  const { landmarkMarks } = await import('../src/output/medieval-landmarks.js');
  const theme = themeFrom(PALETTES.medieval);
  const marks = landmarkMarks('sm-city-cathedral', theme, 0);
  const finials = marks.flatMap(({ points, weight }, i) => weight === 1.6 && points.length === 2 ? [i] : []);
  expect(finials).toHaveLength(3);
  for (const angle of [0, 0.72, 1.58, 3.14, 4.4]) {
    const stretch = 0.74;
    const art = medievalBuilding('sm-city-cathedral--temperate', [0, 0, 56, 59], 0, theme, angle, stretch)!;
    for (const i of finials) {
      const [x, y, , , u, v] = art.strokes[i].d.match(/-?[\d.]+/g)!.map(Number);
      const dx = u - x, dy = (v - y) * stretch;
      expect(Math.abs(dx * Math.cos(angle) - dy * Math.sin(angle))).toBeLessThan(0.025);
      expect(dx * Math.sin(angle) + dy * Math.cos(angle)).toBeLessThan(-1);
    }
  }
});

it('gives each civic building and shanty shelter a distinct silhouette', async () => {
  const { PALETTES, themeFrom, medievalBuilding } = await import('../src/index.js');
  const theme = themeFrom(PALETTES.medieval);
  const ids = [
    ...['cathedral', 'church', 'chapel', 'market-hall', 'guildhall', 'inn', 'bathhouse', 'workshop',
      'warehouse', 'castle-keep', 'castle-bailey'].map(id => 'sm-city-' + id),
    'sm-tent', 'sm-hide-tent', 'sm-lean-to', 'sm-shack',
  ];
  const silhouettes = ids.map(id => medievalBuilding(id, [0, 0, 64, 64], 1, theme, 1.23)!.silhouette);
  expect(new Set(silhouettes).size).toBe(ids.length);
  expect(silhouettes.join('')).not.toMatch(/undefined|NaN|Infinity/);
});

it.each(['castle-keep', 'castle-bailey', 'palace-hall', 'palace-open', 'palace-court'])(
  'surrounds %s with four stone walls and a raised gate on the approach side', async kind => {
    const { PALETTES, themeFrom } = await import('../src/index.js');
    const { landmarkMarks } = await import('../src/output/medieval-landmarks.js');
    const theme = themeFrom(PALETTES.medieval);
    for (const angle of [0, -1.53, 1.93, 3.6]) {
      const marks = landmarkMarks('sm-city-' + kind, theme, 0, angle);
      // Undo the projection at wall-walk height. Roofs and corner towers
      // alone must not pass for the continuous perimeter of the yard.
      const c = Math.cos(angle), s = Math.sin(angle);
      const unproject = ([x, y]: number[], z: number) => [
        Math.round(2 * (x * c + (y + z) * s)) / 2, Math.round(2 * ((y + z) * c - x * s)) / 2,
      ];
      const [w, d] = unproject(marks[0].points[2], 0);
      expect(Math.min(w, d)).toBeGreaterThan(25);
      const tops = marks.filter(m => m.fill !== 'none' && m.points.length === 4);
      const rectangles = (z: number) => tops.map(({ points }) =>
        [...unproject(points[0], z), ...unproject(points[2], z)]);
      expect(rectangles(kind.startsWith('palace') ? 7 : 9)).toEqual(expect.arrayContaining([
        [-w, -d - 2, w, -d + 2],
        [-w - 2, -d, -w + 2, d],
        [w - 2, -d, w + 2, d],
        [-w, d - 2, -9, d + 2],
        [9, d - 2, w, d + 2],
      ]));
      expect(rectangles(11)).toContainEqual([-9, d - 2.5, 9, d + 2.5]);
    }
  },
);

it('fits civic grounds to vacant land while retaining the planned citadel gate', async () => {
  const { planStreetSettlement, themeFrom, PALETTES } = await import('../src/index.js');
  const { reservation } = await import('../src/settlement/street-landmarks.js');
  const { medievalSite, medievalYard } = await import('../src/output/medieval-sites.js');
  const { Point } = await import('../src/types/point.js');
  const { burg, seedOverride } = await parseSettlementUrl(new URLSearchParams(
    'name=Aldford&seed=173566&pop=3000&walls=1&plaza=1&shanty=1&temple=1&citadel=1&capital=1&henge=1&roads=5%3Atown%2C108%3Amain%2C228%3Amain',
  ));
  const map = planStreetSettlement(burg, { seed: seedOverride, farmland: true });
  const theme = themeFrom(PALETTES.medieval);
  expect(map.landmarks.some(l => l.compound === 'castle-bailey')).toBe(true);
  for (const site of map.landmarks) {
    const block = map.blocks[site.block];
    const before = block.lots.slice();
    const fitted = medievalSite(site, block, map.walls, theme);
    if (site.access) {
      expect(fitted.centre).toEqual(site.centre);
      expect(fitted.angle).toBe(site.angle);
    }
    const yard = medievalYard(fitted, block, map.walls);
    if (site.kind === 'market-hall') expect(yard.some(item => item.symbol === 'sm-market-booth')).toBe(true);
    for (const item of [fitted, ...yard]) {
      const u = new Point(Math.cos(item.angle), Math.sin(item.angle));
      const box = reservation(item.centre, u, item.width, item.height);
      expect(box.inside(block.polygon)).toBe(true);
      for (let i = 0; i < before.length; i += 8) expect(box.overlaps(before, i)).toBe(false);
      if (item !== fitted && site.access) {
        expect(box.touches({ a: site.centre, b: site.access }, 2)).toBe(false);
      }
    }
    expect(before).toEqual(block.lots);
  }
});

it('draws the henge families, temple and enclosed estates in ink at different bearings', async () => {
  const { medievalBuilding, themeFrom, PALETTES } = await import('../src/index.js');
  const { hengeKinds } = await import('../src/assets/infrastructure-art.js');
  for (const id of [...hengeKinds.map(family => 'sm-henge-' + family + '-a'), 'sm-city-temple-hall',
    'sm-city-palace-court', 'sm-city-palace-open', 'sm-city-bathhouse', 'sm-city-castle-bailey']) {
    const draw = (angle: number) => medievalBuilding(id, [0, 0, 96, 96], 0, themeFrom(PALETTES.medieval), angle)!;
    const art = draw(1.24);
    expect(art.body).not.toMatch(/NaN|undefined|Infinity/);
    expect(art.strokes.length).toBeGreaterThan(30);
    expect(art.silhouette).not.toBe(draw(0).silhouette);
    expect(draw(1.24).body).toBe(art.body);
  }
});

it('rejoins the near wall at the tower face across subdivisions without filling a gate', async () => {
  const { PALETTES, themeFrom } = await import('../src/index.js');
  const { medievalWalls } = await import('../src/output/medieval-walls.js');
  const theme = themeFrom(PALETTES.medieval);
  const origin = { x: 0, y: 0 };
  const draw = (ys: number[]) => {
    const runs = ys.slice(1).map((y, i) => ({ a: { x: 0, y: ys[i] }, b: { x: 0, y } }));
    return medievalWalls(runs, [], [origin], theme, true);
  };
  // The additional walk must cover the drum but leave the roof visible.
  const join = (ys: number[]) => {
    const layers = draw(ys);
    const cuts = layers.findIndex(([, , width]) => width === 0.54);
    const deck = layers.findIndex(([, colour]) => colour === '#77543b');
    expect(cuts).toBeGreaterThan(0);
    expect(deck).toBeGreaterThan(cuts);
    return layers.slice(cuts + 1, deck);
  };
  const near = join([0, 30]);
  expect(near.some(([, colour]) => colour === theme.smStone)).toBe(true);
  expect(join([30, 3, 0])).toEqual(near);
  expect(join([-30, 0, 30])).toEqual(near);
  expect(join([-30, 0])).toEqual([]);
  const gates = [{ ...origin, u: 0, v: 1 }];
  const layers = medievalWalls([{ a: { x: 0, y: -30 }, b: { x: 0, y: 30 } }], gates, [], theme, true);
  expect(JSON.stringify(layers)).not.toMatch(/NaN|Infinity|undefined/);
  // Only the near approach gets a five-sided walk meeting the curved drum.
  const walks = layers.filter(([d, colour, width]) =>
    colour === theme.smStone && !width && /^M[^MLQ]+(L[^MLQ]+){4}Z$/.test(d));
  expect(walks).toHaveLength(1);
});

it('combines the Medieval climate and local cover before applying explicit paints', async () => {
  const { PALETTES, KOPPEN_CLASSES, medievalMaterials, themeFrom } = await import('../src/index.js');
  const { resolveAppearance } = await import('../src/appearance/resolve.js');
  const base = themeFrom(PALETTES.medieval);
  expect(medievalMaterials('temperate')).toEqual({});
  const colours = KOPPEN_CLASSES.map(({ code }) => {
    const { city } = resolveAppearance(code, PALETTES.medieval);
    expect(city.smInk).toBe(base.smInk);
    expect(city.paper).toMatch(/^#[0-9a-f]{6}$/);
    return [city.paper, city.buildingFill, city.treeFill].join();
  });
  expect(new Set(colours).size).toBe(colours.length);
  const forest = medievalMaterials('Dfb', 'Taiga');
  const marsh = medievalMaterials('Dfb', 'Wetland');
  expect(marsh.treeFill).not.toBe(forest.treeFill);
  expect(marsh.paper).not.toBe(forest.paper);
  expect(marsh.buildingFill).toBe(forest.buildingFill);
  const { city, tokens } = resolveAppearance('BWh', PALETTES.medieval, { paper: '#ac1234', buildingFill: '#abc123' });
  expect(city.paper).toBe('#ac1234');
  expect(tokens['--sm-city-desert-roof']).toBe('#abc123');
});

it('uses distinct projected regional roofs with finite paths on the same lot', async () => {
  const { PALETTES, medievalBuilding, themeFrom } = await import('../src/index.js');
  const colours = themeFrom(PALETTES.medieval);
  const roofs = ['temperate', 'tropical', 'desert', 'tundra'].map(region => {
    const roof = medievalBuilding('sm-house', [0, 0, 40, 31], 1, colours, 1.09, 1, region)!;
    expect(roof.body).not.toMatch(/NaN|Infinity|undefined/);
    return roof.silhouette;
  });
  expect(new Set(roofs).size).toBe(roofs.length);
});

it.each(['coastal', 'tropical'])('keeps both ends of a %s roof filled when seen broadside', async region => {
  const { default: sharp } = await import('sharp');
  const { PALETTES, medievalBuilding, themeFrom } = await import('../src/index.js');
  const theme = themeFrom(PALETTES.medieval);
  // Probe inside both hips, between the ridge ends and the outer eaves.
  // The wall on the far side is hidden, but its sloping roof is visible.
  for (const vertical of [false, true]) {
    const [w, h] = vertical ? [80, 140] : [140, 80];
    for (const degrees of [-12, 0, 12, 180]) {
      const angle = (degrees + (vertical ? 90 : 0)) * Math.PI / 180;
      const art = medievalBuilding('sm-house', [0, 0, w, h], 2, theme, angle, 1, region)!;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${art.body}</svg>`;
      const alpha = await sharp(Buffer.from(svg)).extractChannel('alpha').raw().toBuffer();
      for (const end of [15, 125]) {
        for (let across = 25; across <= 55; across++) {
          const [x, y] = vertical ? [across, end] : [end, across];
          expect(alpha[y * w + x], `angle ${angle}, pixel ${x},${y}`).toBeGreaterThan(240);
        }
      }
    }
  }
});

it('keeps townhouse entrances on the street even when a different wall faces the viewer', async () => {
  const { PALETTES, BIOMES, medievalBuilding, themeFrom } = await import('../src/index.js');
  const theme = themeFrom(PALETTES.medieval);
  for (const region of BIOMES) {
    for (const id of ['sm-city-row-house-a', 'sm-city-row-house-b', 'sm-city-shop-house', 'sm-city-tenement']) {
      for (const angle of [0, 1.1, -1.1, Math.PI / 2, Math.PI, -2.3]) {
        const art = medievalBuilding(id, [0, 0, 48, 80], 1, theme, angle, 1, region)!;
        const doors = art.strokes.filter(p => p.fill === theme.smInk);
        expect(doors).toHaveLength(Math.cos(angle) > 0.2 ? 1 : 0);
        if (doors.length) {
          // Local +y is the entrance. The two jambs must still project vertically.
          const [x, y, , , u, v] = doors[0].d.match(/-?[\d.]+/g)!.map(Number);
          expect(y).toBeGreaterThan(65);
          expect(Math.abs((u - x) * Math.cos(angle) - (v - y) * Math.sin(angle))).toBeLessThan(0.03);
        }
      }
    }
  }
});

it('changes the actual Medieval architecture in every regional family with the paints held fixed', async () => {
  const { ARTWORK_INK, BIOMES, PALETTES, hasMedievalBuilding, medievalBuilding, themeFrom } = await import('../src/index.js');
  const theme = themeFrom(PALETTES.medieval);
  const buildings = Object.keys(ARTWORK_INK).filter(id =>
    !id.includes('--') && !id.includes('henge') && hasMedievalBuilding(id));
  for (const id of [...buildings, 'sm-monastery', 'sm-caravanserai', 'sm-trading-post', 'sm-city-palace-court',
    'sm-city-castle-bailey', 'sm-city-palace-open', 'sm-shack', 'sm-hide-tent', 'sm-lean-to', 'sm-service-wing']) {
    const shapes = BIOMES.map(region => {
      const art = medievalBuilding(id, [0, 0, 72, 64], 0, theme, 0.81, 0.9, region)!;
      expect(art.body, id).not.toMatch(/NaN|Infinity|undefined/);
      return art.silhouette;
    });
    expect(new Set(shapes).size, id).toBe(BIOMES.length);
  }
});

it('projects regional harbour fixtures, walls and trees with deterministic ink paths', async () => {
  const { BIOMES, PALETTES, themeFrom } = await import('../src/index.js');
  const { medievalWaterfront } = await import('../src/output/medieval-waterfront.js');
  const { medievalWalls } = await import('../src/output/medieval-walls.js');
  const { medievalTree } = await import('../src/output/medieval.js');
  const theme = themeFrom(PALETTES.medieval);
  const a = { x: -11, y: 2 }, b = { x: 12, y: -2 };
  const draw = (region: string) => {
    const art = medievalWaterfront(theme, region);
    const paths = () => art.layers.splice(0).map(([d]) => d).join('');
    art.boat(a, b, 5, 0);
    const boat = paths();
    art.pier(a, b, 3);
    const pier = paths();
    art.light(a);
    const light = paths();
    art.bridge(a, b, 4);
    const bridge = paths();
    art.bridge(b, a, 4);
    expect(paths()).toBe(bridge);
    const walls = medievalWalls([{ a, b }], [], [a, b], theme, true, 'curtain', region).map(([d]) => d).join('');
    return [boat, pier, light, walls, bridge];
  };
  const regions = BIOMES.map(draw);
  expect(regions).toEqual(BIOMES.map(draw));
  expect(regions.flat().join('')).not.toMatch(/NaN|Infinity|undefined/);
  for (const i of [0, 1, 2, 3]) expect(new Set(regions.map(paths => paths[i])).size).toBe(BIOMES.length);
  const trees = ['oak', 'fan-palm', 'acacia', 'treeline-spruce', 'windswept-pine'].map(kind =>
    medievalTree(17, '#647834', /pine|spruce/.test(kind), kind).map(p => p.d).join(''));
  expect(new Set(trees).size).toBe(trees.length);
});

it('anchors projected houses to their lots while the roof rises with the camera tilt', async () => {
  const { PALETTES, themeFrom, medievalBuilding } = await import('../src/index.js');
  const draw = (lift: number) => medievalBuilding('sm-house', [0, 0, 80, 60], 1,
    themeFrom(PALETTES.medieval), 0, 1, 'temperate', undefined, lift)!;
  const ys = (lift: number) => draw(lift).silhouette.match(/-?[\d.]+,-?[\d.]+/g)!
    .map(point => Number(point.split(',')[1]));
  expect(Math.max(...ys(3))).toBeCloseTo(Math.max(...ys(1.5)), 1);
  expect(Math.min(...ys(3))).toBeLessThan(Math.min(...ys(1.5)) - 10);
});

it('keeps the first masonry corner fixed on the survey as the camera drops', async () => {
  const { PALETTES, themeFrom, medievalBuilding } = await import('../src/index.js');
  const theme = themeFrom(PALETTES.medieval);
  // Street bearings from the estuary, seed 42 and population 5,000.
  for (const [slot, degrees] of [
    ['inn', 16], ['warehouse', 152], ['market-hall', 28], ['guildhall', -104],
    ['temple-hall', 154], ['bathhouse', 29], ['workshop', -70], ['chapel', 90],
  ] as const) {
    const angle = degrees * Math.PI / 180;
    const draw = (pitch: number) => medievalBuilding('sm-city-' + slot, [0, 0, 125, 100], 0,
      theme, angle, 1, 'temperate', undefined, 2.25 / Math.tan(pitch * Math.PI / 180))!;
    const high = draw(55), low = draw(32);
    const start = (d: string) => d.match(/^M[-\d.]+,[-\d.]+/)![0];
    expect(start(low.strokes[0].d), slot).toBe(start(high.strokes[0].d));
    expect(low.silhouette).not.toEqual(high.silhouette);
    expect(low.body).not.toMatch(/NaN|undefined|Infinity/);
  }
});

it('turns the striped market roof with its block while keeping posts vertical', async () => {
  const { PALETTES, themeFrom } = await import('../src/index.js');
  const { projectedLandmark } = await import('../src/output/projected-landmarks.js');
  for (const angle of [0.48, -1.17, 2.22]) {
    const { marks } = projectedLandmark('sm-city-market-hall', themeFrom(PALETTES.medieval), angle, 'temperate', 1.57)!;
    const [a, b] = marks.find(m => m.fill === '#ffe4aa')!.points;
    expect((b[1] - a[1]) / (b[0] - a[0])).toBeCloseTo(Math.tan(angle), 8);
    const posts = marks.filter(m => m.weight === 1.3);
    expect(posts).toHaveLength(3);
    for (const { points: [top, base] } of posts) {
      expect(top[0]).toBeCloseTo(base[0], 8);
      expect(top[1]).toBeLessThan(base[1]);
    }
  }
});

it('leaves the masonry face continuous when adjacent wall lengths are painted separately', async () => {
  const { PALETTES, themeFrom } = await import('../src/index.js');
  const { medievalWalls } = await import('../src/output/medieval-walls.js');
  const { default: sharp } = await import('sharp');
  const theme = themeFrom(PALETTES.medieval);
  const run = (x: number) => medievalWalls([{ a: { x, y: 7 }, b: { x: x + 10, y: 7 } }], [], [], theme, false)
    // Ground shadows are batched and painted below all raised geometry.
    .filter(([, , , , role]) => role !== 'shadow')
    .map(([d, paint, width, opacity]) =>
      `<path d="${d}" opacity="${opacity ?? 1}" ${width
        ? `fill="none" stroke="${paint}" stroke-width="${width}"` : `fill="${paint}"`}/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 20 10"
    stroke-linecap="round">${run(0)}${run(10)}</svg>`;
  const pixels = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
  // The colour should stay constant right through the join at x = 10.
  for (const y of [53, 61, 73]) {
    const pixel = (x: number) => pixels.subarray((y * 200 + x) * 4, (y * 200 + x + 1) * 4);
    expect(pixel(80)[3]).toBe(255);
    for (let x = 90; x <= 110; x++) expect(pixel(x)).toEqual(pixel(80));
  }
});

it('keeps bridge landings level as the camera lowers and the crown rises', async () => {
  const { PALETTES, themeFrom } = await import('../src/index.js');
  const { medievalWaterfront } = await import('../src/output/medieval-waterfront.js');
  const theme = themeFrom(PALETTES.medieval);
  const a = { x: -24, y: 0 }, b = { x: 24, y: 0 };
  const draw = (depth: number, region: string) => {
    const art = medievalWaterfront(theme, region, { depth, height: 1, lift: 1 });
    art.bridge(a, b, 4);
    const layers = art.layers.splice(0);
    art.bridge(b, a, 4);
    expect(art.layers).toEqual(layers);
    const deck = layers.find(([d, , width]) => !width && d.startsWith('M-24,-2'))![0];
    expect(deck).toContain('24,2');
    return Math.min(...[...deck.matchAll(/,(-?[\d.]+)/g)].map(match => Number(match[1])));
  };
  for (const region of ['temperate', 'tropical']) expect(draw(0.5, region)).toBeLessThan(draw(0.85, region));
});
