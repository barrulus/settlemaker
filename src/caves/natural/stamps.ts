import type { Biome } from '../../appearance/biomes.js';
import type { Materials } from './materials.js';
import { portal, curtain as wallWalk } from './walls.js';
import {
  box,
  dot,
  oval,
  path,
  line,
  stroke,
  times,
  place,
  round,
  shade,
  paint,
  group,
  ink,
  cream,
  gold,
  iron,
  dark,
  light,
  mix,
  random,
  pair,
  n,
  svg,
} from './svg.js';
import { materials, lighting } from './materials.js';
export const groups = {
  Caverns: ['limestone', 'basalt', 'ice', 'scree', 'moss', 'mushrooms', 'ore', 'spring'],
  'Mine works': [
    'rail',
    'cart',
    'support',
    'hoist',
    'crates',
    'barrel',
    'sacks',
    'anvil',
    'millstone',
    'waterwheel',
  ],
  'Specialist fittings': [
    'mill-drive',
    'forge',
    'workbench',
    'grain-bin',
    'produce',
    'lectern',
    'pew',
    'winch',
    'training-post',
  ],
  Fortifications: [
    'tower',
    'keep',
    'curtain',
    'gate',
    'door',
    'window',
    'stairs',
    'column',
    'well',
    'standard',
    'rack',
    'brazier',
  ],
  'Living quarters': [
    'bed',
    'chair',
    'settee',
    'hearth',
    'rug',
    'table',
    'desk',
    'bookcase',
    'firewood',
    'stove',
    'bench',
    'counter',
  ],
  'Sanctuaries & ruins': [
    'altar',
    'font',
    'sarcophagus',
    'ossuary',
    'bars',
    'broken-column',
    'broken-tomb',
    'debris',
  ],
  Items: [
    'book',
    'lantern',
    'key',
    'supplies',
    'shield',
    'chest',
    'relic',
    'campfire',
    'bones',
    'pickaxe',
    'urn',
  ],
  Creatures: [
    'bat',
    'spider',
    'snake',
    'salamander',
    'rat',
    'slime',
    'beetle',
    'ghost',
    'guard',
    'cat',
    'dog',
  ],
};
export const ids = Object.values(groups).flat();
export const label = (id: string) => id.replaceAll('-', ' ').replace(/^./, (s) => s.toUpperCase());
export function drawings(m: Materials) {
  const { wood, cloth, leaf, stone, water, roof, biome } = m;
  const oak = paint('oak'),
    rock = paint('rock'),
    velvet = paint('velvet'),
    linen = paint('linen'),
    brass = paint('brass'),
    metal = paint('metal');
  const edge = stroke(ink, 1.6, 0.82),
    fine = stroke(ink, 0.85, 0.62);
  const outline = (d: string, c: string) => path(d, c, edge);
  const ring = (r: number, c: string, w: number) => dot(0, 0, r, 'none', stroke(c, w));
  const rim = (r: number, c: string) => dot(0, 0, r, c, edge);
  const stud = (x: number, y: number) => dot(x, y, 2, brass, fine) + dot(x - 0.48, y - 0.7, 0.68, cream);
  const band = (y: number, w = 64) =>
    box(-w / 2, y - 3, w, 6, metal, 1, fine) + stud(5 - w / 2, y) + stud(w / 2 - 5, y);
  const plank = (w: number, h: number, rows = 4, c = oak) => {
    const rng = random(w * 45 + h);
    return (
      box(-w / 2 + 1, -h / 2 + 3, w, h, dark(wood, 0.68), 2) +
      box(-w / 2, -h / 2, w, h, c, 2, edge) +
      times(rows, (i) => {
        const y = (i * h) / rows - h / 2;
        return (
          line('M' + pair(-w / 2 + 2, y + 1) + 'h' + (w - 4), cream, 1, 0.45) +
          (i ? line('M' + pair(-w / 2 + 1, y) + 'h' + (w - 2), ink, 1, 0.64) : '') +
          times(4, () =>
            line(
              'M' +
                pair(1 - w / 2 + w * rng() * 0.54, y + 2 + rng() * (h / rows - 3)) +
                'q' +
                pair(w * 0.18, rng() * 2 - 1) +
                ' ' +
                pair(w * 0.35, 0),
              ink,
              0.68,
              0.24,
            ),
          )
        );
      })
    );
  };
  const ropes = (y: number, w: number) =>
    line('M' + pair(-w / 2, y) + 'h' + w, ink, 5) +
    line('M' + pair(-w / 2, y) + 'h' + w, gold, 3.2) +
    times(w / 4, (i) => line('M' + pair(-w / 2 + 2 + i * 4, y + 1.45) + 'l1-3', cream, 1));
  const star = (r: number, c: string, count = m.motif) =>
    round(count, () =>
      path('M0 -' + r + 'L' + pair(r * 0.14, -r * 0.39) + ' 0,0 ' + pair(-r * 0.14, -r * 0.39) + 'Z', c),
    ) + dot(0, 0, r * 0.16, c);
  const flower = star(10, cream);
  const medallion = ring(13, gold, 1) + star(12, gold) + dot(0, 0, 3, cream);
  const rug =
    round(2, () =>
      times(22, (j) => line('M' + pair(-31.5 + 3 * j, -39) + 'v-5', j % 2 ? gold : cream, 1.7)),
    ) +
    box(-35, -40, 70, 80, velvet, 1, edge) +
    box(-32, -37, 64, 74, 'none', 0, stroke(gold, 1.4)) +
    box(-26, -31, 52, 62, 'none', 0, stroke(cream, 1)) +
    round(
      2,
      () =>
        times(13, (j) => path('M' + pair(-30, -30 + 5 * j) + 'l2 2-2 2-2-2Z', gold)) +
        times(11, (j) => path('M' + pair(-26 + 5 * j, -34) + 'l2-2 2 2-2 2Z', cream)),
    ) +
    path('M-22 0L0-28 22 0 0 28Z', dark(cloth), stroke(gold, 1.3)) +
    medallion +
    round(2, () => place(-20, -22, flower, 0.46) + place(20, -22, flower, 0.46));
  const roofCap = (count: number, r: number) =>
    round(count, (i) => {
      const a = Math.PI / count,
        t = Math.tan(a) * r;
      const face = mix(roof[0], roof[1], 0.5 + 0.5 * Math.cos(i * 2 * a + 0.65));
      return (
        path('M0 0L' + pair(-t, -r) + 'H' + n(t) + 'Z', face, stroke(dark(face), 0.65)) +
        times(9, (k) => {
          const y = ((k + 1) * r) / 10,
            x = (y * t) / r;
          return (
            line('M' + pair(-x, -y) + 'H' + n(x), ink, 0.62, 0.47) +
            line('M' + pair(-x, -y - 0.7) + 'H' + n(x), cream, 0.45, 0.31) +
            times(count === 4 ? k : 0, (j) =>
              line('M' + pair(-x + (2 * x * (j + 0.5)) / k, -y) + 'v-3.35', ink, 0.44, 0.42),
            )
          );
        }) +
        line('M0 0L' + pair(t, -r), light(face), 1.45, 0.93) +
        (biome === 'tundra' && i % 3 !== 1
          ? path(
              'M' +
                pair(-t, -r) +
                'L' +
                pair(t, -r) +
                ' ' +
                pair(t * 0.86, -r * 0.86) +
                'Q0 -24 ' +
                pair(-t * 0.75, -r * 0.75) +
                'Z',
              '#eff4f5',
            )
          : '')
      );
    }) +
    rim(4, brass) +
    dot(-1, -1, 1.3, cream);
  const column =
    rim(38, rock) +
    ring(33, dark(stone), 2) +
    rim(27, rock) +
    ring(20, light(stone, 0.69), 2) +
    round(12, () => line('M0 -26v5', ink, 1.4, 0.53));
  const stonework = round(
    14,
    (i) =>
      box(-8, -42, 16, 9, i % 3 === 0 ? light(stone, 0.46) : rock, 1.2, fine) +
      line('M-7 -41h13', cream, 1, 0.74),
  );
  const tower = rim(43, dark(stone, 0.62)) + stonework + rim(33, rock) + roofCap(16, 30);
  const keep =
    box(-41, -41, 82, 82, dark(stone), 2, edge) +
    round(4, () => times(7, (i) => box(-40 + 10 * i, -40, 9.6, 10, rock, 0.8, fine))) +
    roofCap(4, 31) +
    place(19, 12, box(-4, -5, 9, 11, rock, 0.8, edge) + box(-2, -3, 5, 7, ink));
  const beam = (x: number, y: number, w: number, h: number) =>
    box(x, y, w, h, oak, 1, edge) +
    line('M' + pair(x + 1, y + h - 1) + 'v-' + (h - 2) + 'h' + (w - 2), cream, 1, 0.62);

  const curtain = place(-45, -4, wallWalk(m, 5), 18);
  const door = place(0, -14, portal(m, 1.5, false), 44);
  const gate = place(0, -10, portal(m, 3, true), 24);
  const window =
    box(-42, -15, 84, 30, wood, 1, edge) +
    box(-39, -11, 78, 22, water, 0, edge) +
    times(4, (i) => path('M' + pair(-38 + 20 * i, -10) + 'h12l-10 20h-4Z', light(water, 0.62))) +
    times(3, (i) => beam(-22 + i * 20, -12, 4, 24)) +
    line('M-40 1h80', ink, 2);
  const stairs =
    box(-31, -42, 62, 84, ink, 1) +
    times(
      10,
      (i) =>
        box(-29, -40 + 8 * i, 58, 7.3, mix(dark(wood, 0.68), light(wood, 0.44), i / 9), 0.5) +
        line('M-28 ' + (-39 + 8 * i) + 'h56', cream, 0.9, 0.54),
    ) +
    beam(-34, -43, 6, 86) +
    beam(28, -43, 6, 86);
  const shield =
    outline('M-32-31Q0-42 32-31L29 4Q25 28 0 42Q-26 30-30 4Z', brass) +
    outline('M-27-27Q0-36 27-27L24 4Q19 26 0 36Q-22 22-25 4Z', velvet) +
    path('M0-31L0 35Q-23 20-25 2L-26-27Z', light(cloth, 0.17)) +
    star(23, cream) +
    stud(0, 0);
  const blade =
    outline('M-4 16L-4-27 0-39 4-27 4 16Z', metal) +
    line('M-1 13V-28', cream, 1.3) +
    box(-3, 18, 6, 17, wood, 1, edge) +
    box(-12, 14, 24, 5, brass, 1, edge) +
    stud(0, 36);
  const rack = plank(74, 53, 6) + times(3, (i) => place(i * 23 - 23, 0, blade)) + place(2, 3, shield, 0.66);
  const standard =
    box(-26, -36, 52, 68, velvet, 0.7, edge) +
    path('M-25 30L0 41 25 30Z', cloth) +
    line('M-21 -30V27L0 36 21 27V-30', gold, 2) +
    star(20, gold) +
    beam(-38, -40, 76, 7) +
    stud(-35, -36) +
    stud(35, -36);
  const crate =
    plank(72, 72, 6) +
    round(4, () => beam(-36, -36, 63, 9) + stud(-31, -31)) +
    place(0, 0, beam(-4, -38, 8, 76), 1, 45);
  const crates =
    place(-16, -17, crate, 0.67, 6) + place(18, 17, crate, 0.62, -8) + place(-19, 22, crate, 0.44, 4);
  const barrel =
    rim(39, dark(wood)) +
    ring(36, metal, 4) +
    rim(31, oak) +
    times(5, (i) => {
      const y = -20 + i * 10,
        x = Math.sqrt(31 ** 2 - y * y);
      return (
        line('M' + pair(-x, y) + 'H' + n(x), ink, 1, 0.8) +
        line('M' + pair(-x, y + 1) + 'H' + n(x), cream, 0.8, 0.55)
      );
    }) +
    dot(13, 5, 3, dark(wood), fine) +
    round(8, () => dot(0, -36, 1, cream));
  const chest =
    plank(78, 52, 5) +
    times(2, (i) =>
      place(i * 48 - 24, 0, box(-5, -27, 10, 54, metal, 1, edge) + stud(0, -21) + stud(0, 20)),
    ) +
    line('M-39 10H39', ink, 2) +
    box(-9, 2, 18, 17, brass, 2, edge) +
    dot(0, 9, 3, ink) +
    line('M0 9v6', ink, 2);
  const book = place(
    0,
    0,
    box(-27, -35, 55, 73, dark(cloth), 3, edge) +
      box(-24, -33, 51, 68, linen, 2, fine) +
      box(-27, -37, 55, 67, velvet, 2, edge) +
      line('M-19 -36V29M-14 -32H23V24H-14Z', gold, 1.4) +
      place(4, -4, medallion) +
      box(21, -8, 10, 9, brass, 1, edge) +
      path('M7 32V43L11 40 15 43V32Z', cloth),
    1,
    -12,
  );
  const candle = m.unlit
    ? ''
    : rim(7, brass) +
      dot(0, 0, 4, cream) +
      dot(0, 0, 2, '#ef8327') +
      dot(0, 0, 16, paint('flame')) +
      dot(-1, 0, 1.7, cream);
  const paper =
    box(-19, -14, 38, 28, linen, 1, fine) +
    times(5, (i) => line('M-14 ' + (-8 + i * 4) + 'q6 -2 10 0t' + (i === 4 ? 7 : 16) + ' 0', ink, 1, 0.6)) +
    dot(12, 7, 3, '#9d3d27');
  const desk =
    plank(81, 43) +
    place(1, 2, paper, 0.94, -7) +
    place(-28, 2, book, 0.32, 15) +
    place(30, -10, candle, 0.76) +
    dot(27, 7, 4, ink) +
    path('M27 7Q32-12 44-17Q43-5 27 7', cream, fine);
  const bookcase =
    plank(83, 52) +
    times(2, (j) =>
      times(
        13,
        (i) =>
          box(
            -37 + 5.7 * i,
            -22 + 24 * j,
            5.5,
            19 - (i % 3),
            [cloth, wood, iron, leaf, gold][(i * 3 + j + (i % 3)) % 5],
            0.4,
            fine,
          ) + line('M' + pair(-36 + 5.7 * i, -19 + 24 * j) + 'h3', cream, 1, 0.72),
      ),
    ) +
    beam(-41, -2, 82, 4);
  const plate = rim(8, linen) + ring(6, wood, 0.8) + dot(1, -1, 3.6, gold) + dot(-2, 2, 2, leaf);
  const table =
    plank(83, 48, 5) +
    box(-10, -24, 20, 48, velvet) +
    line('M-8 -24v48M8 -24v48', gold, 1) +
    round(2, () => place(-24, -13, plate) + place(23, -13, plate) + dot(35, -14, 4, brass, fine)) +
    candle;
  const pillow =
    outline('M-15-8Q0-11 15-8L14 8Q0 11-15 7Z', linen) + line('M-11 -5l4 1m18 8-4-1', wood, 1, 0.48);
  const bed =
    plank(56, 79, 8) +
    box(-25, -35, 50, 72, linen, 5, fine) +
    place(0, -24, pillow, 1.23, -2) +
    box(-25, -10, 50, 46, velvet, 3, fine) +
    line('M-21-9v43M21-9v43M-24 29H24', gold, 1.8) +
    place(0, 11, medallion) +
    box(-26, -12, 52, 8, linen, 2, fine) +
    beam(-30, -43, 60, 6) +
    beam(-30, 37, 60, 6) +
    round(2, () => stud(-27, -40) + stud(27, -40));
  const chair =
    plank(62, 60) +
    box(-26, -24, 52, 49, velvet, 8, edge) +
    star(14, gold) +
    beam(-36, -36, 72, 12) +
    stud(-28, -30) +
    stud(28, -30);
  const settee =
    plank(83, 43) +
    box(-39, -26, 78, 42, velvet, 4, edge) +
    times(3, (i) => box(-34 + i * 23, -17, 22, 30, velvet, 4, fine) + dot(-23 + 23 * i, -2, 1.6, gold)) +
    place(-26, -9, pillow, 0.58, -12) +
    place(26, -9, pillow, 0.58, 12) +
    beam(-43, -23, 8, 47) +
    beam(35, -23, 8, 47);
  const bench = plank(85, 23, 2) + stud(-37, 0) + stud(37, 0);
  const counter =
    plank(83, 36, 4) + place(-26, 1, barrel, 0.33) + place(4, 1, plate, 1.4) + place(28, 2, book, 0.36);

  const fire = m.unlit
    ? ''
    : dot(0, 0, 44, paint('flame')) +
      rim(24, '#49291d') +
      times(5, (i) => place(0, 0, beam(-3, -25, 6, 50), 1, i * 38)) +
      times(21, (i) =>
        dot(
          Math.sin(i * 3) * 15,
          Math.cos(i * 5) * 13,
          2 + (i % 3),
          ['#ffd98a', '#a9441e', '#de7022'][i % 3],
        ),
      ) +
      times(6, (i) =>
        place(
          Math.sin(i * 3) * 8,
          Math.cos(i * 5) * 9,
          path('M-6 5Q-11-3 1-17Q-3-9 5-3Q9 5 2 10Z', i % 2 ? '#ffba49' : '#f17826') +
            path('M-3 6Q-6 0 1-8Q-1-3 4 1L1 8Z', cream),
          0.64 + (i % 2) * 0.38,
          73 * i,
        ),
      ) +
      dot(0, 0, 42, paint('flame'));
  const campfire = round(11, (i) => oval(0, -33, 9, 6 + (i % 3), rock, fine)) + fire;
  const brazier = rim(34, metal) + ring(30, brass, 3) + rim(26, ink) + fire + round(4, () => stud(0, 31));
  const hearth =
    box(-39, -26, 78, 55, dark(stone), 1, edge) +
    box(-28, -18, 56, 39, ink) +
    times(5, (i) => box(-40 + 16 * i, -29, 16, 14, rock, 1, edge)) +
    times(2, (i) => times(3, (j) => box(-40 + 66 * i, -15 + j * 14, 14, 14, rock, 1, edge))) +
    place(0, 3, fire, 0.8) +
    beam(-30, 20, 60, 5);
  const stove =
    plank(80, 53, 4, metal) +
    place(-18, 0, brazier, 0.55) +
    place(19, 0, rim(18, ink) + rim(15, metal) + ring(11, iron, 2) + stud(0, 0));

  const logs = random(527);
  const firewood =
    times(8, (i) => {
      const len = 54 + logs() * 17;
      const tint = mix(wood, dark(wood, 0.65), logs());
      return place(
        logs() * 9 - 5,
        (i - 3.5) * 8,
        path('M' + pair(-len / 2, -4) + 'l' + pair(len, -1) + ' 1,8 ' + pair(-len, 1) + 'Z', tint, fine) +
          line('M' + pair(-len / 2 + 1, -2) + 'l' + pair(len * 0.73, -1), light(tint, 0.46), 1.5) +
          line('M' + pair(-len / 3, 2) + 'l' + pair(len * 0.57, -0.8), ink, 0.88, 0.73) +
          oval(len / 2, 0, 2.6, 4.5, light(wood, 0.52), fine),
        1,
        logs() * 7 - 3,
      );
    }) + times(2, (i) => place(-19 + 38 * i, 0, ropes(0, 64), 1, 88));
  const well =
    rim(42, dark(stone)) +
    stonework +
    rim(30, ink) +
    rim(24, dark(water)) +
    line('M-11 9q9 3 20-1M0 13h9', water, 1.2) +
    beam(-44, -5, 88, 10) +
    ropes(4, 20) +
    stud(-37, 0) +
    stud(37, 0);
  const font =
    rim(41, rock) +
    ring(34, dark(stone), 2) +
    rim(29, brass) +
    rim(24, water) +
    star(19, light(water, 0.65)) +
    round(8, () => dot(0, -37, 2, gold, fine));
  const altar =
    box(-41, -27, 82, 55, rock, 2, edge) +
    box(-37, -23, 74, 46, rock, 1, fine) +
    box(-17, -23, 34, 53, velvet, 0.4, fine) +
    line('M-14-22v49H14V-22', gold, 1) +
    medallion +
    place(-28, -9, candle) +
    place(28, -9, candle);
  const tombBase = outline('M-22-35L-15-43H15L22-35 18 36 12 42H-12L-18 36Z', rock);
  const sarcophagus =
    tombBase +
    place(0, 0, tombBase, 0.84) +
    path('M-11-13L0-19 11-13 7 23H-7Z', dark(stone), fine) +
    dot(0, -21, 7, rock, fine) +
    line('M-9-10L7 3M9-10L-7 3', light(stone, 0.5), 4) +
    line('M0-6V24M-5 5H5', gold, 2);
  const bars =
    box(-40, -33, 80, 65, dark(iron, 0.6), 1, edge) +
    times(9, (i) => box(-38 + i * 9, -33, 4, 66, metal, 0.5, edge)) +
    band(-30, 84) +
    band(30, 84);

  const bone = path(
    'M-2-24Q-9-26-6-30Q-4-32 0-29Q6-34 7-29Q8-26 3-24Q1-2 3 25Q11 28 6 32Q3 34 0 30Q-6 34-7 30Q-8 27-3 24Q-1 3-2-24Z',
    linen,
    fine,
  );
  const skull =
    path('M-15-6Q-15-20 0-20Q18-18 15-3L13 4 15 8 10 11 7 18 0 20-8 18-10 11-15 7-12 3Z', linen, fine) +
    path('M-14-7Q-6-23 8-16L3-13-4-10-7-4Z', cream) +
    path(
      'M-11 0Q-4-3-2 6L-5 10Q-13 10-11 0ZM11 0Q4-3 2 6L5 10Q13 10 11 0ZM0 8L3 14-3 14Z',
      dark(wood, 0.75),
    ) +
    line('M-6 16v2M-3 16v3M0 16v3M3 16v3M6 16v2M-1-19l4 6-3 2 3 4', dark(wood), 0.86);
  const bones =
    place(-5, 7, bone, 1.15, 57) +
    place(13, -10, bone, 0.83, -35) +
    place(6, 22, bone, 0.93, 78) +
    place(-16, -13, skull, 1.15, -29) +
    place(25, 9, skull, 0.77, 74);
  const ossuary =
    box(-43, -35, 86, 70, rock, 3, edge) +
    box(-37, -29, 74, 58, dark(stone, 0.74), 2, fine) +
    times(10, (i) => place(Math.sin(i * 34) * 17, Math.cos(i * 45) * 13, bone, 0.61, 63 * i)) +
    times(5, (i) => place((i % 3) * 23 - 24, Math.floor(i / 3) * 25 - 11, skull, 0.63, 89 * i));
  const brokenTomb =
    tombBase +
    outline('M-20-31L-12-37H12L18-30V31L13 36H-12L-18 30Z', ink) +
    place(0, 1, bones, 0.61) +
    place(19, 3, path('M-11-32H9L13 25 0 38-7 11 0 5-14-5Z', rock, edge), 1, -11);
  const brokenColumn =
    column +
    path('M-32-14L-4-9 4-17 24-25 16-4 23 10 17 29 8 4 -3 6 -14-3Z', dark(stone, 0.67)) +
    path('M-27-15L-5-10 6-18 14-14 1-7-8-4Z', light(stone));
  // Low, broken shelves seen from above. The long axis follows the rock face.
  const shelf = (c: string) =>
    path('M-44-3L-35-15 -9-18 2-24 31-17 44-4 36 14 10 17 0 23-28 20-42 12Z', dark(c, 0.58), fine) +
    path('M-44-3L-27 6 -8 5 4 10 31 3 44-4 36 11 9 14 1 20-27 16-42 10Z', dark(c, 0.29)) +
    path('M-44-3L-35-15 -9-18 2-24 31-17 44-4 28 5 5 11-7 6-25 9Z', c, fine) +
    path('M-44-3L-35-15 -9-18 2-24 31-17 4-18-8-14-33-10Z', light(c, 0.29)) +
    line('M-26 9l3 7M4 11l-3 8M31 4l-3 7', dark(c, 0.57), 1.3, 0.76);
  const chalk = light(stone, 0.22);
  const limestone =
    shelf(chalk) +
    line('M-41 3l16 10 17-3 11 5M13 12l19-5', light(chalk), 1.2, 0.72) +
    line('M-10-17l4 9 -10 6 4 8M-6-8l9 2 9-4M28 4l-3-7 8-5', dark(chalk, 0.45), 1.2, 0.79);
  const basalt =
    shelf(mix(stone, iron, 0.7)) +
    path(
      'M-32-14L-13-17-7-3-17 6-33 1-38-6ZM-10-17L3-22 16-14 12-1-5-3ZM14 0L18-13 31-15 40-5 28 3Z',
      dark(iron, 0.17),
      fine,
    ) +
    line('M-37-6l5-7 16-3M-8-16l11-5 10 6M19-12l11-2', light(iron), 1.3, 0.69);
  const ice =
    shelf(mix(water, '#c5e1e8', 0.72)) +
    path('M-43-3L-34-14-9-17 2-23 29-17 4-12-12-3-27-6Z', '#e2eff1') +
    line('M-13 7l11-12 9 1 6-12M7-4l9 5 14-1', '#456b85', 1.3, 0.72) +
    line('M-11 7l10-11 7 1M17 2l14-1', '#f1ffff', 1.6);
  const ore =
    shelf(dark(stone, 0.29)) +
    line('M-38-9l12 6 13-4 8 8 8-2 12-9 9 2 8-7M-13-7l-4-9M3-1l11 8', dark(stone, 0.69), 5) +
    line('M-37-9l11 6 13-4 8 8 8-2 12-9 9 2 7-6M-13-7l-4-9M3-1l10 7', '#ac7749', 3) +
    line('M-32-7l6 3 7-2M-10-5l5 5M8-6l7-5 4 1', gold, 1.6);
  function rubble(c: string, count: number) {
    const r = random(934);
    return times(count, (i) => {
      const a = i * 2.4,
        b = 31 * Math.sqrt(r());
      const chip = mix(dark(c, 0.23), light(c, 0.18), r());
      return place(
        b * Math.sin(a),
        b * Math.cos(a),
        path('M-13-3L-5-9 8-7 13 2 7 9-9 7Z', dark(chip, 0.45), fine) +
          path('M-13-3L-5-9 8-7 10-1 2 5-9 3Z', chip) +
          line('M-12-3l7-5 8 1', light(chip, 0.24), 1.4),
        0.26 + 0.63 * r(),
        r() * 360,
      );
    });
  }
  const scree = rubble(stone, 8);
  const debris =
    place(0, -1, beam(-4, -38, 8, 76), 1, 72) +
    place(4, -2, beam(-3, -31, 6, 62), 1, -38) +
    rubble(stone, 13);
  const moss = times(33, (i) =>
    place(
      Math.cos(i * 2.4) * Math.sqrt(i) * 5.5,
      Math.sin(i * 2.4) * Math.sqrt(i) * 4.7,
      dot(0, 0, 6 + (i % 5), mix(leaf, dark(leaf), (i % 4) * 0.28)) + dot(-2, -2, 4, light(leaf, 0.2)),
    ),
  );
  const mushrooms = times(8, (i) =>
    place(
      Math.cos(i * 2.4) * Math.sqrt(i) * 11,
      Math.sin(i * 2.4) * Math.sqrt(i) * 10,
      rim(13, velvet) +
        dot(-3, -3, 6, light(cloth, 0.26)) +
        dot(-6, -3, 2, cream) +
        dot(5, -2, 2, cream) +
        dot(1, 6, 1.5, cream),
      1 - (i % 3) * 0.17,
    ),
  );
  const spring =
    oval(0, 0, 43, 30, light(water), edge) +
    oval(-1, 0, 35, 25, water) +
    oval(-5, 0, 26, 18, dark(water)) +
    line('M-24 -7q9-5 26-5M6 13h12M-14 4h13', cream, 1.6) +
    place(22, 16, scree, 0.47);
  const rail =
    times(5, (i) => beam(-36, -45 + i * 20, 72, 10)) +
    times(
      2,
      (i) => box(-22 + i * 39, -47, 6, 94, metal, 1, edge) + times(5, (j) => stud(i * 39 - 19, j * 20 - 40)),
    );
  const cart =
    times(2, (i) => place(0, i * 52 - 26, box(-27, -6, 54, 12, metal, 2, edge))) +
    plank(70, 54, 4, metal) +
    box(-29, -22, 58, 44, ink, 0.6) +
    place(0, 0, rubble(dark(stone), 17), 0.59);
  const support =
    beam(-5, -43, 10, 86) +
    times(2, (i) =>
      place(
        0,
        i * 68 - 34,
        box(-10, -9, 20, 18, metal, 1, edge) + box(-7, -6, 14, 12, oak, 1, fine) + stud(0, 0),
      ),
    );
  const hoist =
    plank(80, 69, 7) +
    box(-32, -28, 64, 55, ink, 1) +
    times(5, (i) => beam(-24, -24 + i * 11, 23, 4)) +
    beam(-25, -30, 4, 59) +
    beam(-4, -30, 4, 59) +
    place(20, 0, barrel, 0.5) +
    line('M20 0l17 14', gold, 4) +
    stud(37, 14);

  // Flattened burlap grain stores, seen from the rafters. Turn the folds and
  // seams with the bundle so the two sacks don't share a stamped silhouette.
  const sack =
    path(
      'M-17-27L-9-25 Q1-29 12-24L17-26 15-19Q21-2 16 18L18 26 11 24Q0 28-12 24L-17 26 -15 18Q-21-1-14-19Z',
      paint('hessian'),
      stroke('#533f2e', 1.15),
    ) +
    path(
      'M-14-21Q-7-26 11-23L5-20 13-19Q17-13 16 8Q11 24-6 23L-14 19Q-18 13-16-6Z',
      light(wood, 0.52),
      'opacity=".43"',
    ) +
    path(
      'M-17-27L-7-14 -14-20 -15-9ZM18 26L7 15 12 23 0 25ZM-17 26L-10 14 -11 21Z',
      dark(wood, 0.33),
      'opacity=".63"',
    ) +
    line('M-14-22Q-2-18 14-21M-14 21Q-1 17 14 21', dark(wood), 1.12, 0.76) +
    times(10, (i) =>
      line('M' + pair(-13 + 2.73 * i, -22 + Math.sin(i * 0.33) * 1.7) + 'l1 3', cream, 0.97, 0.78),
    ) +
    times(6, (i) => line('M' + pair(-10 + i * 4, -16) + 'q-2 16 0 32', i % 2 ? ink : cream, 0.64, 0.21)) +
    line('M-8-19Q-12-3-8 19M-5-19Q-9-3-5 19', dark(cloth, 0.3), 1.5, 0.6);
  const sacks = place(-16, -6, sack, 1.22, -10) + place(17, 7, sack, 1.16, 9);
  const anvil =
    place(-5, 0, barrel, 0.85) +
    outline('M-40-14H-7L2-10 13-10Q30-9 45 0Q31 10 13 10H2L-7 14H-40Z', dark(iron)) +
    path('M-39-13H-7L-1-10V9L-7 11H-39Z', metal) +
    path('M2-8L15-9Q32-7 45 0L16 4 3 5Z', metal) +
    line('M-37-11H-7M7-6Q24-9 39-1', cream, 1.35, 0.75) +
    box(-34, -7, 6, 6, ink) +
    dot(-31, 6, 2, ink);
  const millstone =
    rim(39, rock) +
    ring(34, dark(stone), 1.5) +
    round(14, () => line('M-4-33L4-13M0-33L6-20', ink, 1.7, 0.5)) +
    rim(14, metal) +
    rim(7, oak);
  const waterwheel =
    times(2, (i) => beam(-30 + i * 52, -40, 8, 80)) +
    times(11, (i) => beam(-34, -42 + 8 * i, 68, 6)) +
    band(0, 76);

  const key = place(
    0,
    0,
    line('M0-13V39M2 34H12V28H8V23H13', ink, 6.9) +
      line('M0-13V39M2 34H12V28H8V23H13', '#ad824d', 4.3) +
      place(0, -23, ring(12, ink, 6.2) + ring(12, brass, 3.7)) +
      box(-5, -10, 10, 5, brass, 1, fine) +
      line('M-1-4V36', cream, 0.94),
    1,
    42,
  );
  // A tapered iron pick with a flattened cutting end and a hide-bound ash haft.
  const pickaxe = place(
    2,
    4,
    path('M-3-32L3-32Q2 4 4 38Q0 42-4 38Q-2 2-3-32Z', wood, stroke(ink, 1.22)) +
      line('M-1.4-30Q-1 0-2 36', light(wood, 0.69), 1.12) +
      line('M1-28L2 36', dark(wood), 0.84) +
      times(6, (i) => line('M-3 ' + (21 + 2.6 * i) + 'l6.4 1.4', dark(wood, 0.47), 2.12)) +
      path(
        'M-36-10Q-25-25-6-27L-5-29H5L6-27Q20-26 34-20L31-13Q20-19 5-19L4-16H-4L-6-20Q-18-21-36-10Z',
        dark(iron, 0.35),
        stroke(ink, 1.2),
      ) +
      path('M-36-10Q-23-26 0-26Q18-26 34-20L32-17Q17-23 2-22Q-21-23-36-10Z', metal) +
      line('M-30-15Q-21-23-6-25M7-25Q24-24 33-19', cream, 1, 0.8) +
      box(-5, -29, 10, 12, iron, 1.5, fine) +
      box(-2.7, -29, 5.4, 5, light(wood, 0.36), 0.8, fine) +
      line('M-4-26v8M31-14l3-6', cream, 1.2, 0.81),
    1,
    32,
  );
  const lantern =
    (m.unlit ? '' : dot(0, 0, 45, paint('flame'))) +
    rim(28, dark(iron, 0.58)) +
    rim(24, m.unlit ? iron : '#d98c3c') +
    rim(20, m.unlit ? dark(iron) : '#ffdc89') +
    round(6, () => box(-2, -30, 4, 20, metal, 0.5, fine)) +
    rim(13, brass) +
    rim(9, iron) +
    round(6, () => dot(0, -6, 1.5, ink)) +
    line('M-6-2C-16-41 19-39 6-2', ink, 3) +
    line('M-6-2C-16-41 19-39 6-2', gold, 1.1);
  const urn =
    times(2, (i) => place(i * 64 - 32, 0, oval(0, 0, 9, 14, 'none', stroke(dark(wood), 6)))) +
    rim(32, dark(wood)) +
    dot(-2, -2, 30, paint('earthenware')) +
    ring(24, dark(wood, 0.24), 1.7) +
    ring(20, cream, 1.2) +
    rim(17, wood) +
    rim(13, ink) +
    line('M-13 -10Q0-21 13-10', light(wood, 0.65), 2);

  const relic = place(
    0,
    4,
    box(-26, -32, 52, 64, dark(wood), 5, edge) +
      box(-24, -31, 48, 59, brass, 4, fine) +
      box(-20, -27, 40, 51, velvet, 2, fine) +
      round(2, () => stud(-18, -24) + stud(18, -24)) +
      box(-25, -4, 50, 8, brass, 1, fine) +
      box(-4, -30, 8, 57, brass, 1, fine) +
      rim(12, brass) +
      rim(8, dark(water, 0.42)) +
      dot(-2, -3, 3, cream),
    1,
    -13,
  );
  const supplies =
    place(-12, -8, crate, 0.78, -6) + place(22, 4, barrel, 0.51) + place(-7, 24, sack, 0.79, 85);
  const eyes = (c = gold) => times(2, (i) => dot(i * 12 - 6, -20, 3, c) + dot(i * 12 - 6, -21, 1.6, ink));
  const spider =
    times(2, (i) =>
      group(
        times(4, (j) =>
          line('M3 0L' + pair(21, j * 14 - 23) + ' ' + pair(34 - Math.abs(j - 1.5) * 6, j * 24 - 36), ink, 4),
        ),
        'transform="scale(' + (i ? -1 : 1) + ' 1)"',
      ),
    ) +
    oval(0, 10, 16, 21, ink) +
    dot(-4, 6, 8, cloth) +
    dot(0, -12, 11, ink) +
    eyes();
  const bat =
    outline(
      'M-2-11Q-17-35-45-23L-37-13-42 12Q-27 4-24 19Q-11 11 0 29Q10 10 24 19Q26 6 42 12L37-13 45-23Q20-35 2-11Z',
      dark(iron, 0.53),
    ) +
    line('M-41 9L-25-17-23 16M41 9L25-17 23 16', iron, 2) +
    oval(0, 0, 10, 22, ink) +
    path('M-9-12L-14-29 0-18 14-29 9-12Z', ink) +
    eyes();
  const trail = (d: string, c: string, w: number) =>
    line(d, ink, w + 3) + line(d, c, w) + line(d, light(c), w * 0.28, 0.65);
  const snake =
    trail('M-38 21C36 54 53-6-2 6S-31-38 12-23', leaf, 14) +
    oval(16, -23, 14, 10, leaf, edge) +
    dot(20, -28, 2, ink) +
    line('M29-24h9l4-4M38-24l5 3', cloth, 2);
  const salamander =
    times(2, (i) => place(0, i * 23 - 13, line('M-22-9L-16 3H14L19 12', ink, 7))) +
    trail('M-32 28Q-9 46 1 16L0-25', ink, 18) +
    oval(0, -24, 14, 12, ink) +
    eyes() +
    times(6, (i) => dot((i % 2) * 8 - 4, -16 + i * 7, 3, gold));

  const slime =
    path('M-34 5Q-37-26-9-29Q7-42 24-23Q48-3 32 13Q39 35 6 32Q-40 43-34 5Z', dark(leaf), fine) +
    times(26, (i) =>
      place(
        Math.cos(27 * i) * 26,
        Math.sin(17 * i) * 22,
        dot(0, 0, 5 + (i % 6), mix(leaf, dark(leaf), (i % 5) * 0.18)) + dot(-3, -3, 2.1, light(leaf, 0.4)),
      ),
    ) +
    dot(-5, -4, 18, leaf) +
    line('M-18-8q7-12 17-9M-23 9l5 6M12 20l8-5', light(leaf, 0.55), 2);
  const beetle =
    place(0, 0, spider, 0.9) +
    oval(0, 4, 21, 30, dark(water, 0.51), edge) +
    line('M0-24V34M-18-10H18', ink, 2) +
    oval(-10, 2, 4, 10, water);

  const ghost =
    path(
      'M-35 16Q-32-14-17-22Q-9-40 5-35Q19-32 22-16Q36-6 35 17L22 12 26 35 9 26 1 43-7 27-24 36-16 11Z',
      light(water, 0.55),
      'opacity=".8"',
    ) +
    path('M-29 9Q-26-32 6-32Q27-28 29 7L15-4 10 21 0-5-13 23-14 0Z', cream) +
    path('M-11-25Q0-35 12-24L5-10-7-10Z', dark(water, 0.6)) +
    line('M-24-4L-33 20M19-5L23 13M5 19L1 37', cream, 2.2);
  const guard =
    oval(0, 2, 28, 19, velvet, edge) +
    place(-22, 0, shield, 0.69, 14) +
    place(26, 1, blade, 1, 8) +
    rim(18, metal) +
    line('M-13-7H13M0-8V12', ink, 4) +
    line('M-12 5Q0 26 13 5', cream, 1);
  function animal(type: string, c: string) {
    const rat = type === 'rat',
      dog = type === 'dog';
    return (
      trail('M0 16Q13 44 32 25Q39 14 29 5', c, rat ? 2.7 : 8) +
      oval(0, 4, 16, 25, c, edge) +
      (dog ? box(-16, -8, 32, 5, cloth, 1) : '') +
      (type === 'cat'
        ? outline('M-16-14L-17-37 0-25 17-37 16-14Z', c)
        : times(2, (i) => oval(i * 25 - 12.5, dog ? -13 : -23, 8, dog ? 15 : 9, dark(c), edge))) +
      oval(0, -19, 14, 13, c, edge) +
      oval(0, -28, rat ? 5 : 7, 8, light(c)) +
      dot(0, -34, 3, ink) +
      eyes(cream) +
      line('M-6 2l-8 5M6 2l8 5M-5 12l-7 5M5 12l7 5', dark(c), 3)
    );
  }

  const cog =
    round(16, () => beam(-3.6, -43, 7.2, 15)) +
    rim(36, oak) +
    rim(29, dark(wood, 0.58)) +
    round(8, () => beam(-3, -30, 6, 29) + stud(0, -32)) +
    rim(13, metal) +
    rim(8, oak) +
    stud(0, 0);
  const forge =
    box(-42, -37, 84, 74, ink, 2, edge) +
    times(4, (i) => box(i * 20 - 40, -35, 20, 12, rock, 1, fine)) +
    round(2, () => times(4, (i) => box(-41, i * 14 - 24, 13, 14, rock, 1, fine))) +
    place(0, 3, fire) +
    times(5, (i) => box(i * 12 - 25, -23, 2.7, 49, metal, 0.5, fine)) +
    band(27, 64);
  const workbench =
    plank(85, 50, 6) +
    place(-23, 0, pickaxe, 0.48) +
    place(19, 0, blade, 0.62, 65) +
    place(25, -9, cog, 0.31) +
    place(7, 8, cog, 0.21);
  const bin =
    plank(75, 74, 6) +
    box(-31, -31, 62, 62, dark(gold), 2, edge) +
    times(210, (i) =>
      place(
        Math.sin(i * 2309) * 27,
        Math.cos(i * 492) * 27,
        oval(0, 0, 2.6, 4.4, [cream, gold, light(gold, 0.6)][i % 3], fine),
        1,
        i * 29,
      ),
    ) +
    round(4, () => stud(-34, -34));
  const produce =
    plank(85, 47, 5) +
    times(3, (j) =>
      place(
        -26 + 26 * j,
        0,
        box(-12, -18, 24, 36, dark(wood, 0.75), 1, fine) +
          times(12, (i) =>
            place(
              (i % 3) * 7 - 7,
              Math.floor(i / 3) * 8 - 12,
              rim(3.9, [cloth, gold, leaf][j]) + dot(-1, -1, 1, cream),
              1,
              14 * i,
            ),
          ),
      ),
    );
  const lectern =
    plank(60, 47) +
    place(-12, -1, paper, 0.67, -8) +
    place(12, -1, paper, 0.67, 8) +
    place(-23, -17, candle, 0.87) +
    place(23, -17, candle, 0.87) +
    place(0, 26, chair, 0.43, 180);
  const pew =
    plank(86, 25, 3) +
    beam(-43, -12, 86, 4) +
    round(2, () => beam(-44, -12, 6, 27) + stud(-41, 11)) +
    place(24, 2, book, 0.19);
  const winch =
    plank(72, 62) +
    place(0, 0, cog, 0.67) +
    place(0, -1, beam(-42, -4, 84, 8), 1, 23) +
    rim(6, metal) +
    stud(0, 0);
  const training =
    place(0, 0, barrel, 0.67) +
    beam(-40, -6, 80, 12) +
    place(0, 0, shield, 0.64) +
    place(-31, 0, blade, 0.82, 12);
  const art: Record<string, string> = {
    'mill-drive': cog,
    forge,
    workbench,
    'grain-bin': bin,
    produce,
    lectern,
    pew,
    winch,
    'training-post': training,
    limestone,
    basalt,
    ice,
    scree,
    moss,
    mushrooms,
    ore,
    spring,
    rail,
    cart,
    support,
    hoist,
    crates,
    barrel,
    sacks,
    anvil,
    millstone,
    waterwheel,
    tower,
    keep,
    curtain,
    gate,
    door,
    window,
    stairs,
    column,
    well,
    standard,
    rack,
    brazier,
    bed,
    chair,
    settee,
    hearth,
    rug,
    table,
    desk,
    bookcase,
    firewood,
    stove,
    bench,
    counter,
    altar,
    'fallen-door':
      place(-8, 0, plank(58, 32, 4), 1, -9) +
      place(28, 8, beam(-6, -20, 12, 40), 1, 24) +
      line('M-25-12l4 28M9-17l4 26', iron, 4) +
      place(25, -14, scree, 0.38),
    'split-altar': altar + path('M-16-27L-9-6-14 2 9 14 4 27 10 27 14 10-9 1-4-9Z', ink),
    font,
    sarcophagus,
    ossuary,
    bars,
    'broken-column': brokenColumn,
    'broken-tomb': brokenTomb,
    debris,
    book,
    lantern,
    key,
    supplies,
    shield,
    chest,
    relic,
    campfire,
    bones,
    pickaxe,
    urn,
    bat,
    spider,
    snake,
    salamander,
    rat: animal('rat', iron),
    slime,
    beetle,
    ghost,
    guard,
    cat: animal('cat', wood),
    dog: animal('dog', light(wood)),
  };
  return Object.fromEntries(
    Object.keys(art).map((id) => [
      id,
      (['rug', 'door', 'gate', 'curtain'].includes(id)
        ? ''
        : shade(3, 6, 44, ['door', 'gate', 'window', 'bench', 'curtain', 'counter'].includes(id) ? 24 : 40)) +
        art[id],
    ]),
  );
}

export function stamp(id: string, biome: Biome = 'temperate') {
  if (!ids.includes(id) && id !== 'split-altar' && id !== 'fallen-door') throw new Error('Unknown stamp: ' + id);
  const m = materials(biome);
  return svg(label(id) + ' · ' + label(biome), '-50 -50 100 100', drawings(m)[id], lighting(m));
}
