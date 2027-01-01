import type { Materials } from './materials.js';
import { pattern } from './materials.js';
import { box, cream, dark, dot, fade, light, line, mix, n, pair, path, place, random, times } from './svg.js';

// Straight joints on the pattern boundary line up across repeats. Stagger
// the first block to keep a continuous vertical seam out of the floor.
export function flagstones(m: Materials) {
  const rng = random(42);
  const base = light(m.stone, 0.43);
  const width = 14;
  const height = 9;
  let y = 0;
  const blocks = times(10, (j) => {
    const h = j === 9 ? height - y : 0.84 + rng() * 0.12;
    const widths = Array.from({ length: 9 }, () => 1 + rng() * 0.8);
    const unit = width / widths.reduce((sum, v) => sum + v, 0);
    let x = -rng() * widths[0] * unit;
    let first = '';
    const row = times(widths.length, (i) => {
      const w = widths[i] * unit;
      const c = mix(dark(base, 0.06), light(base, 0.17), rng());
      const stone =
        box(0.01, 0.01, w - 0.02, h - 0.02, c, 0.05) +
        line('M.03 ' + n(h - 0.09) + 'V.035H' + n(w - 0.1), cream, 0.023, 0.74) +
        path(
          'M.04 ' +
            n(h - 0.02) +
            'L' +
            pair(w - 0.08, h - 0.07) +
            ' ' +
            pair(w - 0.02, 0.1) +
            'V' +
            n(h - 0.03) +
            'Z',
          dark(c, 0.13),
        ) +
        times(3, () =>
          line(
            'M' + pair(0.08 + rng() * (w - 0.45), 0.1 + rng() * (h - 0.2)) + 'l.16-.01',
            rng() < 0.5 ? cream : dark(c),
            0.016,
            0.42,
          ),
        ) +
        (rng() < 0.16
          ? line('M.33.01l.07.1-.03.06.14.08.08.12m-.13-.15.12-.02.08.03', dark(c), 0.016, 0.72)
          : '');
      if (i === 0) first = stone;
      const block = place(x, y, stone);
      x += w;
      return block;
    });
    y += h;
    return row + place(x, y - h, first);
  });
  return pattern('flag', width, height, box(0, 0, width, height, dark(base, 0.21)) + blocks);
}

// Draw in the same local coordinates as portal(). Scale to the measured
// opening so jambs and the free end of the leaf stay on the survey.
export function oakDoor(m: Materials, width: number, gate: boolean) {
  const stone = light(m.stone, 0.23);
  const iron = '#4c5967',
    steel = '#667987',
    tin = '#a6b6bc',
    brass = '#cfa866';
  const oak = m.wood,
    heart = dark(oak, 0.34);
  const rivet = (x: number, y: number) =>
    dot(x + 0.4, y + 0.7, 2.6, iron) + dot(x, y, 2.2, brass) + dot(x - 0.8, y - 0.7, 0.8, cream);
  const sill =
    box(-75, -29, 150, 58, dark(stone, 0.22), 2) +
    box(-72, -28, 144, 53, stone, 2) +
    line('M-64-21H64M-64 21H64M-22-25V26M22-25V25', dark(stone), 1.25) +
    line('M-57-19H57M-57 23H57', cream, 2) +
    line('M-43 9l5-5m-1 7 5-6M29-11h13M-7-3h13M4 12h11', dark(stone), 1, 0.7);
  const jamb =
    fade(box(-12, -31, 34, 72, heart, 3), 0.23) +
    box(-16, -35, 32, 70, dark(stone, 0.31), 3) +
    times(2, (j) =>
      place(
        0,
        j ? 19 : -19,
        box(-15.6, -14.8, 30.4, 28.5, j ? m.stone : stone, 3) +
          line('M-13 10V-11H12', cream, 1.8) +
          line('M14-10V11H-11', dark(stone, 0.26), 2),
      ),
    ) +
    box(-16, -6, 32, 12, iron, 1) +
    box(-15, -5, 30, 2, tin) +
    rivet(-11, 0) +
    rivet(11, 0);
  const leaf =
    box(0, -11, 130, 24, heart, 2) +
    times(7, (i) =>
      place(
        i * 18 + 2,
        -10,
        box(0, 0, 17.35, 18, i % 3 === 1 ? dark(oak, 0.15) : oak, 1.8) +
          line('M1 12V1H14', light(oak, 0.38), 1.6) +
          line('M5 7h6M8 11h3', heart, 0.92, 0.65),
      ),
    ) +
    box(0, 7, 130, 5, heart) +
    line('M3-9H126', light(oak, 0.46), 1.8) +
    [10, 98, 122]
      .map((x) =>
        place(
          x,
          0,
          box(-5, -13, 10, 26, iron, 1) + line('M-3-10H3V8', tin, 1.4) + rivet(0, -5) + rivet(0, 5),
        ),
      )
      .join('') +
    path('M-3-10H19L42 0 19 9H-3Z', steel) +
    line('M0-7L17-7 32-1', tin, 1.4) +
    rivet(18, 0) +
    rivet(30, 0) +
    dot(110, 1, 5.2, heart) +
    dot(110, 1, 3.3, brass) +
    dot(110, 1, 2, iron) +
    dot(0, 1, 11, iron) +
    dot(-0.5, -0.5, 6, brass) +
    line('M-5-1Q-4-5-1-5', cream, 1.9);
  const swing = (hinge: number, angle: number, scale: number) =>
    place(hinge + 6 * scale, 9 * scale, fade(box(0, -11, 132, 26, heart), 0.32), scale, angle) +
    place(hinge, 0, leaf, scale, angle);
  const doors = gate ? swing(-64.5, 55, 0.5) + swing(64.5, 125, 0.5) : swing(-64.5, 39, 1);
  return place(0, 0, sill + place(-72, 0, jamb) + place(72, 0, jamb) + doors, width / 150);
}
