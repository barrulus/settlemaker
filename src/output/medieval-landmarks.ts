import type { RenderTheme } from './render-theme.js';

type Point = [number, number];
type Mark = { points: Point[]; fill: string; weight: number };

export const landmarkSlots =
  /^sm-(tent|hide-tent|lean-to|shack|city-(inn|guildhall|market-hall|workshop|bathhouse|warehouse|chapel|church|cathedral|temple-hall|palace-(court|open|hall|wing|pavilion|gallery|gatehouse|chapel)|castle-(bailey|keep|hall|barracks|tower-round|tower-square|gatehouse|chapel)))$/;

/** Small elevations in page coordinates. The caller fits the complete drawing,
 * including finials and guy ropes, into the surveyed ink rectangle. */
export function landmarkMarks(id: string, theme: RenderTheme, variant: number) {
  const marks: Mark[] = [];
  const { smInk: ink, smStone: stone, landmarkFill: slate, buildingFill: red } = theme;
  const light = '#f2d69b',
    shade = '#99704c',
    lead = '#777367',
    gold = '#e6ac46';
  function mark(fill: string, weight: number, ...points: Point[]) {
    marks.push({ points, fill, weight });
  }
  const shape = (fill: string, ...points: Point[]) => mark(fill, 1.45, ...points);
  const line = (...points: Point[]) => mark('none', 0.92, ...points);
  const rect = (x: number, y: number, w: number, h: number, fill: string) =>
    shape(fill, [x, y], [x + w, y], [x + w, y + h], [x, y + h]);
  const fine = (...points: Point[]) => mark('none', 0.34, ...points);
  function stonework(x: number, y: number, w: number, h: number) {
    for (let row = 0; row * 4 + 4 < h; row++) {
      const v = y + row * 4;
      const offset = (row % 2) * 3.5;
      for (let u = x + offset; u < x + w - 3; u += 7) {
        if (Math.sin(u * 31 + v * 7) > 0.22) continue;
        fine([u, v], [u, v + 3.9], [Math.min(x + w, u + 6.7), v + 4]);
      }
    }
  }
  function arch(x: number, y: number, w: number, h: number, fill = ink) {
    const r = w / 2;
    mark(fill, 0.94, [x - r, y], [x - r, y - h + r], [x, y - h], [x + r, y - h + r], [x + r, y]);
  }
  function dial(x: number, y: number, radius: number, clock = false) {
    const at = (i: number, r: number): Point => [
      x + r * Math.cos((i * Math.PI) / 6),
      y + r * Math.sin((i * Math.PI) / 6),
    ];
    shape(clock ? gold : light, ...Array.from({ length: 12 }, (_, i) => at(i, radius)));
    if (clock) mark('none', 1.55, at(9, radius * 0.75), [x, y], at(1, radius * 0.68));
    else for (let i = 0; i < 6; i++) line(at(i, radius), at(i + 6, radius));
  }
  function spire(x: number, base: number, w: number, height: number, roof = slate) {
    shape(roof, [x - w, base], [x, base - height], [x + w, base], [x, base + 3]);
    shape(lead, [x - w, base], [x, base - height], [x - 2, base + 2]);
    line([x + w * 0.47, base], [x, base - height]);
    mark('none', 1.6, [x, base - height], [x, base - height - 6]);
    if (/cathedral|chapel|church/.test(id)) line([x - 2.5, base - height - 4], [x + 2.5, base - height - 4]);
    else rect(x - 1, base - height - 6, 2, 2, gold);
    for (let i = 1; i < 6; i++) {
      const u = i / 6,
        y = base - u * height,
        r = w * (1 - u);
      fine([x - r, y], [x - 1, y + 1.6], [x + r, y]);
    }
  }
  function tower(x: number, base: number, r: number, top: number, rise: number, clock = false) {
    rect(x - r, top, r * 2, base - top, stone);
    rect(x + r * 0.45, top, r * 0.55, base - top, shade);
    stonework(x - r + 1, top + 4, r * 2 - 2, base - top - 5);
    rect(x - r - 1, top, r * 2 + 2, 4, light);
    for (const y of [top + 9, base - 5]) line([x - r, y], [x + r, y]);
    for (const u of [-0.55, 0]) arch(x + u * r, top + 17, r * 0.28, 7);
    if (clock) dial(x - r * 0.25, top + 26, r * 0.59, true);
    else arch(x - r * 0.25, base - 9, r * 0.3, 8);
    spire(x, top, r + 2, rise);
  }
  // Gable end on the left, receding tiled nave and buttresses on the right.
  function hall(x: number, y: number, w: number, h: number, roof = slate) {
    const g = w * 0.38,
      e = y - h * 0.53,
      a = y - h,
      d = w * 0.13;
    shape(stone, [x, y], [x, e], [x + g / 2, a], [x + g, e], [x + g, y]);
    shape(shade, [x + g, y], [x + g, e], [x + w, e - d], [x + w, y - d]);
    stonework(x + 1, e + 1, g - 2, y - e);
    arch(x + g / 2, y, g * 0.38, h * 0.41);
    arch(x + g / 2, e - 1, g * 0.18, h * 0.2);
    for (let i = 0; i < 4; i++) {
      const u = x + g + ((w - g) * (i + 0.5)) / 4,
        v = y - (d * (i + 0.5)) / 4;
      arch(u, v - 5, w * 0.048, h * 0.27);
      line([u - 4, v], [u - 4, v - 0.49 * h]);
      if (id.endsWith('cathedral')) {
        const b = u + 5;
        shape(stone, [b - 1, v], [b - 1, v - 22], [b + 1, v - 25], [b + 2, v - 5], [b + 3, v]);
        fine([b - 1, v - 6], [b + 2, v - 7]);
      }
    }
    shape(roof, [x + g / 2, a], [x + w - g / 2, a - d], [x + w + 2, e - d], [x + g + 2, e + 2]);
    mark('none', 2.5, [x - 2, e + 2], [x + g / 2, a], [x + g + 2, e + 2]);
    for (let i = 1; i <= 4; i++) {
      const u = i / 5;
      const start = x + (g * (1 + u)) / 2,
        v = a + (e - a) * u;
      line([start, v], [start + w - g, v - d]);
      for (let j = 0; j < 7; j++) {
        const t = (j + 0.32 + 0.39 * (i % 2)) / 7;
        const q = start + t * (w - g);
        fine([q, v - d * t], [q + g / 10, v - d * t + (e - a) / 5]);
      }
    }
  }
  function battlements(x: number, y: number, w: number, count: number) {
    rect(x, y, w, 4, light);
    const step = w / count;
    for (let i = 0; i < count; i++) rect(x + i * step, y - 3, step * 0.55, 4, stone);
  }
  function drum(x: number, y: number, r: number, h: number, cap: boolean) {
    const top = y - h;
    shape(stone, [x - r, top], [x + r, top], [x + r, y - 3], [x + 3, y], [x - 3, y], [x - r, y - 3]);
    shape(shade, [x + 2, top], [x + r, top], [x + r, y - 3], [x + 2, y]);
    stonework(x - r + 1, top + 3, r * 2 - 2, h - 8);
    for (const u of [-0.51, 0.44]) arch(x + u * r, top + 13, 1.8, 6);
    line([x - r, y - 7], [x, y - 5], [x + r, y - 7]);
    if (cap) spire(x, top, r + 2, r * 1.9);
    else battlements(x - r - 1, top, 2 * r + 2, 4);
  }

  if (id === 'sm-city-cathedral') {
    tower(68, 67, 10, 24, 34);
    hall(16, 96, 79, 54);
    for (const x of [16, 52]) tower(x, 98, 9, 39, 34);
    shape(light, [24, 98], [24, 65], [34, 48], [44, 65], [44, 98]);
    mark('none', 2.8, [22, 65], [34, 47], [46, 65]);
    dial(34, 68, 7);
    arch(34, 98, 15, 20, shade);
    arch(34, 98, 10, 16);
    for (const x of [16, 52]) {
      line([x - 9, 59], [x + 9, 59]);
      for (const u of [-5, 0]) arch(x + u, 75, 2.4, 12);
    }
  } else if (/church|chapel|temple-hall/.test(id)) {
    hall(9, 94, 84, 46);
    tower(id.endsWith('church') ? 23 : 67, 93, 10, 37, id.endsWith('chapel') ? 16 : 31);
  } else if (/castle-bailey|castle-keep|palace-(court|open)/.test(id)) {
    const palace = id.includes('palace');
    const court = !id.endsWith('keep');
    if (court) {
      rect(10, 46, 80, 38, shade);
      battlements(10, 45, 80, 12);
      for (const x of [11, 89]) drum(x, 63, 8, 31, true);
    }
    rect(24, 29, 51, 55, stone);
    rect(61, 29, 14, 55, shade);
    stonework(25, 33, 48, 35);
    for (const y of [49, 65]) {
      line([24, y + 3], [75, y + 3]);
      for (const x of [37, 46, 55, 64]) arch(x, y, 3.5, 10);
    }
    if (palace) shape(red, [21, 31], [34, 11], [65, 11], [78, 31]);
    else battlements(23, 29, 54, 8);
    mark('none', 1.7, [48, 29], [48, 0]);
    shape(red, [48, 0], [60, 3], [69, 1], [62, 7], [65, 11], [48, 8]);
    for (const x of [25, 74]) drum(x, 58, 7, 34, palace || court);
    if (court) {
      rect(10, 72, 80, 22, stone);
      battlements(10, 69, 80, 12);
      for (let i = 0; i < 3; i++) {
        line([11, 78 + i * 6], [89, 78 + i * 6]);
        for (let x = 16 + (i % 2) * 4; x < 88; x += 9) line([x, 78 + i * 6], [x, 83 + i * 6]);
      }
      for (const x of [12, 88]) drum(x, 97, 10, 35, palace);
    }
    const y = court ? 97 : 86;
    rect(36, y - 30, 27, 30, stone);
    battlements(35, y - 31, 29, 5);
    stonework(37, y - 26, 25, 25);
    arch(49, y, 18, 23, light);
    arch(49, y, 13, 19);
    for (const x of [45, 49, 53]) mark(shade, 0.25, [x - 0.7, y - 14], [x + 0.7, y - 14], [x, y - 7]);
    rect(43, y - 13, 12, 1, shade);
  } else if (/tower-|gatehouse/.test(id)) {
    drum(45, 87, 22, 55, id.endsWith('round'));
    if (id.endsWith('gatehouse')) arch(45, 87, 19, 31);
  } else if (id.endsWith('bathhouse') || id.endsWith('pavilion')) {
    rect(9, 54, 82, 33, stone);
    rect(9, 56, 82, 6, shade);
    for (let x = 17; x < 90; x += 13) arch(x, 86, 8, 20);
    for (const [x, r] of [
      [24, 17],
      [76, 17],
      [50, 27],
    ]) {
      const y = 49 - r;
      shape(
        lead,
        [x - r, 54],
        [x - r * 0.86, y + 12],
        [x - r * 0.56, y + 5],
        [x, y],
        [x + r * 0.56, y + 5],
        [x + r * 0.86, y + 12],
        [x + r, 54],
      );
      for (const side of [-1, 1]) line([x, y], [x + side * r * 0.38, y + 10], [x + side * r * 0.54, 54]);
      rect(x - 2, y - 7, 4, 7, gold);
    }
  } else if (/tent$/.test(id)) {
    const hide = id.includes('hide');
    const cloth = hide ? ['#ad8054', '#c49664', '#9e7049'][variant % 3] : light;
    mark('none', 3, [42, 0], [53, 19]);
    mark('none', 3, [55, 0], [43, 20]);
    for (const x of [1, 98]) line([49, 13], [x, 89]);
    shape(cloth, [7, 79], [49, 11], [92, 80], [68, 91], [32, 91]);
    shape(shade, [49, 11], [92, 80], [68, 91]);
    shape(ink, [31, 90], [47, 44], [59, 91]);
    shape(stone, [47, 44], [65, 83], [58, 91]);
    line([49, 11], [26, 68], [16, 83]);
    if (hide) shape(stone, [24, 55], [33, 42], [42, 49], [34, 63]);
    else rect(43, 6, 12, 5, red);
  } else if (/shack|lean-to/.test(id)) {
    const tall = id.endsWith('shack');
    const top = tall ? 15 : 41;
    rect(10, 53, 78, 33, shade);
    for (let x = 14; x < 88; x += 8) line([x, 54], [x + 2, 86]);
    shape(ink, [26, 86], [28, 60], [47, 58], [49, 86]);
    if (tall) rect(62, 3, 10, 35, stone);
    shape(
      ['#9b764f', '#846a52', '#bd9052'][variant % 3],
      [2, 59],
      [21, top],
      [80, top + 4],
      [97, 54],
      [81, 58],
      [64, 55],
      [37, 60],
    );
    for (let i = 0; i < 8; i++) line([22 + 8 * i, top + 4], [8 + 12 * i, 56]);
    shape(variant === 1 ? red : stone, [16, 34 + (tall ? 0 : 10)], [39, top + 7], [42, 51], [13, 55]);
    mark('none', 3, [52, 84], [86, 61]);
    mark('none', 3, [3, 56], [96, 50]);
  } else {
    const market = id.endsWith('market-hall');
    const inn = id.endsWith('inn');
    const workshop = id.endsWith('workshop');
    if (workshop || inn)
      for (const x of workshop ? [58, 72] : [67]) {
        rect(x, 10, 9, 39, shade);
        rect(x - 2, 8, 13, 6, stone);
      }
    hall(6, 89, 86, market ? 39 : 51, inn || workshop ? red : slate);
    if (id.endsWith('guildhall')) tower(60, 84, 13, 31, 23, true);
    if (market || workshop) {
      for (let i = 0; i < 6; i++) {
        const x = 35 + i * 10,
          y = 66 - i * 2;
        shape(i % 2 ? light : red, [x, y], [x + 10, y - 2], [x + 12, y + 10], [x + 2, y + 12]);
        line([x + 2, y + 12], [x + 2, y + 24]);
      }
    }
    if (inn) {
      mark('none', 2, [6, 64], [22, 40], [39, 64], [6, 64], [38, 88], [38, 64], [6, 88]);
      mark('none', 2, [73, 48], [99, 48]);
      rect(88, 51, 11, 14, gold);
    }
    if (id.endsWith('warehouse')) {
      rect(10, 63, 25, 26, shade);
      line([10, 63], [35, 89], [35, 63], [10, 89]);
      mark('none', 2, [21, 45], [0, 52], [0, 74]);
      rect(-5, 73, 10, 10, stone);
    }
  }
  return marks;
}
