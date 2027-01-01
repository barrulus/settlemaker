import type { Biome } from '../../appearance/biomes.js';
import {
  box,
  dot,
  path,
  stroke,
  line,
  n,
  pair,
  times,
  place,
  fade,
  glow,
  gradient,
  ink,
  light,
  dark,
  random,
  mix,
  cream,
} from './svg.js';

// The first two swatches are Natural's shaded and lit landmark roof faces.
// Flora keys refer to the existing Natural catalogue, including its snow forms.
export const regions = {
  temperate: {
    roof: ['#2e3c51', '#586d85'],
    wood: '#ae7752',
    stone: '#baa78f',
    floor: '#c79e73',
    ground: '#a6b778',
    water: '#85bcb2',
    cloth: '#9b4031',
    leaf: '#718447',
    plant: ['oak', 'wood-fern'],
    motif: 4,
    notes: 'Oak boards, limestone and madder wool',
  },
  desert: {
    roof: ['#784328', '#bc7442'],
    wood: '#996040',
    stone: '#dca76d',
    floor: '#e2bf8a',
    ground: '#d9bb81',
    water: '#7fb3ad',
    cloth: '#22787b',
    leaf: '#818045',
    plant: ['date-palm', 'succulent-rosette'],
    motif: 8,
    notes: 'Cut sandstone, terracotta and turquoise inlay',
  },
  coastal: {
    roof: ['#24454b', '#467479'],
    wood: '#9b785d',
    stone: '#a4aaa1',
    floor: '#c7ad89',
    ground: '#abb481',
    water: '#8bc0bb',
    cloth: '#265967',
    leaf: '#66804c',
    plant: ['windswept-pine', 'sea-thrift'],
    motif: 6,
    notes: 'Driftwood, sea slate and sailcloth',
  },
  tropical: {
    roof: ['#613421', '#a4582f'],
    wood: '#99512e',
    stone: '#ad9976',
    floor: '#c18d51',
    ground: '#88a754',
    water: '#6fb5a8',
    cloth: '#a83624',
    leaf: '#487733',
    plant: ['fan-palm', 'broadleaf-fern'],
    motif: 5,
    notes: 'Split cane, laterite and lacquered teak',
  },
  tundra: {
    roof: ['#2e3c51', '#586d85'],
    wood: '#866353',
    stone: '#98a2ab',
    floor: '#ada192',
    ground: '#d6dfe3',
    water: '#9fc0cc',
    cloth: '#405673',
    leaf: '#617968',
    plant: ['dwarf-birch', 'bearberry'],
    motif: 6,
    notes: 'Frosted granite, smoked pine and heavy wool',
  },
};
export function materials(biome: Biome) {
  if (!Object.hasOwn(regions, biome)) throw new Error('Unknown biome: ' + biome);
  return { ...regions[biome], biome, unlit: false, ruined: false, fieldstone: false };
}

export type Materials = ReturnType<typeof materials>;

export function lighting({ wood, cloth, stone, roof, unlit }: Materials) {
  return (
    glow('shade', '#1c1213', 0.53) +
    (unlit ? '' : glow('flame', '#ffae3c', 0.87)) +
    [
      ['oak', light(wood, 0.35), dark(wood, 0.22)],
      ['velvet', light(cloth, 0.17), dark(cloth, 0.36)],
      ['rock', light(stone, 0.43), dark(stone, 0.12)],
      ['brass', '#fff0a6', '#a56529'],
      ['metal', '#bbc6c4', '#42515a'],
      ['linen', '#fff5da', '#bdab8b'],
      ['hessian', '#dbc18f', '#91704b'],
      ['earthenware', light(wood, 0.45), dark(wood, 0.28)],
      ['tiles', roof[1], roof[0]],
    ]
      .map((row) => gradient(row[0], row[1], row[2]))
      .join('')
  );
}
export const pattern = (id: string, w: number, h: number, body: string) =>
  '<pattern id="' +
  id +
  '" width="' +
  w +
  '" height="' +
  h +
  '" patternUnits="userSpaceOnUse">' +
  body +
  '</pattern>';

// Extend staggered boards beyond the repeat so a joint never runs across the floor.
export function surfaces(m: Materials, paving?: string) {
  const rng = random(1460);
  function course(id: string, base: string, w: number, h: number, cols: number, rows: number, plank = false) {
    const seam = dark(base, plank ? 0.37 : 0.42);
    return pattern(
      id,
      n(w * cols),
      n(h * rows),
      box(0, 0, w * cols, h * rows, seam) +
        times(rows, (j) => {
          const shift = (plank ? rng() : (j % 2) / 2) * w;
          const widths = Array.from({ length: cols }, () => 1 + (rng() - 0.5) * 0.45);
          const unit = (w * cols) / widths.reduce((a, b) => a + b);
          let x = -shift;
          return times(cols + 2, (i) => {
            const len = widths[i % cols] * unit;
            const c = mix(dark(base, 0.13), light(base, 0.2), rng());
            const body =
              box(0.01, 0.01, len - 0.02, h - 0.02, c, plank ? 0.01 : 0.065) +
              line('M.04 ' + (h - 0.06) + 'V.04H' + n(len - 0.06), cream, 0.027, 0.5) +
              (plank
                ? times(5, () =>
                    line(
                      'M' +
                        pair(0.04 + rng() * len * 0.45, 0.06 + rng() * (h - 0.1)) +
                        'q' +
                        pair(len * 0.15, rng() * 0.08 - 0.04) +
                        ' ' +
                        pair(len * 0.34, 0),
                      rng() < 0.6 ? ink : cream,
                      0.012,
                      0.22,
                    ),
                  ) +
                  dot(0.09, 0.085, 0.022, seam) +
                  dot(len - 0.09, h - 0.085, 0.022, seam)
                : line('M.09 .11h.2l.08 -.02', cream, 0.018, 0.38));
            const art = place(x, h * j, body);
            x += len;
            return art;
          });
        }),
    );
  }
  const [w, h] = {
    temperate: [3.2, 0.39],
    desert: [3.2, 0.39],
    tropical: [2.6, 0.21],
    coastal: [3.4, 0.34],
    tundra: [3.9, 0.5],
  }[m.biome];
  return (
    course('plank', m.floor, w, h, 3, 9, true) +
    (paving ?? course('flag', light(m.stone, 0.32), 1.08, 0.81, 5, 5)) +
    course('ashlar', m.stone, 0.82, 0.43, 6, 6) +
    course('shingle', m.roof[1], 0.37, 0.28, 6, 6) +
    pattern(
      'clay',
      1.16,
      1.16,
      box(0, 0, 1.16, 1.16, light(m.stone, 0.32)) +
        times(4, (i) =>
          place(
            0.29 + (i % 2) * 0.58,
            0.29 + Math.floor(i / 2) * 0.58,
            box(
              -0.272,
              -0.272,
              0.544,
              0.544,
              i === 0 || i === 3 ? light(m.stone, 0.5) : mix(m.wood, m.stone, 0.4),
              0.026,
            ) + path('M-.12 0L0-.12 .12 0 0 .12Z', light(m.floor, 0.55)),
          ),
        ),
    ) +
    pattern(
      'flecks',
      6,
      6,
      times(160, () =>
        fade(
          path('M' + pair(rng() * 6, rng() * 6) + 'l.09-.05 .07.08Z', rng() > 0.45 ? ink : cream),
          0.1 + rng() * 0.2,
        ),
      ),
    )
  );
}
