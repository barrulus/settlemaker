import { henge } from '../assets/infrastructure-art.js';
import type { Mark } from './medieval-landmarks.js';
import type { RenderTheme } from './render-theme.js';

type Point = [number, number];

/** Keep the gaps, fallen stones and lintel pairs in the generated ring.
 * Apply the site bearing to their feet, then raise the standing stones. */
export function stoneMarks(id: string, angle: number, theme: RenderTheme, region = 'temperate'): Mark[] {
  const family = id.slice('sm-henge-'.length, -2);
  const seed = [11, 42, 74]['abc'.indexOf(id.at(-1)!)];
  const recipe = henge(family, { seed });
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const position = ([x, y]: number[]): Point => [c * (x - 48) - s * (y - 48), s * (x - 48) + c * (y - 48)];
  const marks: Mark[] = [];
  const queue: { depth: number; draw: () => void }[] = [];
  function draw(fill: string, weight: number, ...points: Point[]) {
    marks.push({ points, weight, fill });
  }
  const stone = theme.smStone,
    sun = region === 'tundra' ? '#eae9dd' : region === 'tropical' ? theme.treeFill : '#efd497',
    shade = '#786048';
  for (const { at, size, rotation, state } of recipe.stones) {
    const [x, y] = position(at);
    const lying = state === 'fallen';
    const h = lying ? 1.8 : 11.5;
    const bearing = (rotation * Math.PI) / 180 + angle;
    const foot = (u: number, v: number, z = 0): Point => [
      x + Math.cos(bearing) * u * size[0] - Math.sin(bearing) * v * size[1],
      y + Math.sin(bearing) * u * size[0] + Math.cos(bearing) * v * size[1] - z,
    ];
    const rim = (z: number) => [
      foot(-0.46, -0.38, z),
      foot(0.28, -0.45, z),
      foot(0.51, -0.18, z),
      foot(0.42, 0.35, z),
      foot(-0.25, 0.49, z),
      foot(-0.52, 0.19, z),
    ];
    const low = rim(0),
      top = rim(h);
    draw(
      '#936f41',
      0.28,
      [x - 3, y + 1],
      [x + 2, y - 1],
      [x + h * 0.58 + 3, y + h * 0.54],
      [x + h * 0.46 - 2, y + h * 0.58],
    );
    queue.push({
      depth: y,
      draw: () => {
        for (let i = 0; i < 6; i++) {
          const j = (i + 1) % 6;
          if (low[i][0] <= low[j][0]) continue;
          draw(low[i][1] < low[j][1] ? shade : stone, 0.66, low[i], low[j], top[j], top[i]);
        }
        draw(sun, 0.72, ...top);
        if (region === 'tundra')
          draw(sun, 0.35, top[3], top[4], foot(-0.13, 0.49, h - 1.32), foot(0.4, 0.36, h - 0.45));
        if (region === 'tropical' && !lying) {
          for (const u of [-0.26, 0.16])
            draw(theme.treeFill, 0.33, foot(u, 0.32, h), foot(u + 0.1, 0.44, h - 4), foot(u + 0.22, 0.39, h));
        }
        if (!lying) {
          draw('none', 0.48, [x - 1, y - h + 4], [x - 0.5, y - h + 7], [x - 1.25, y - h + 9]);
          for (let j = 0; j < 3; j++) draw('none', 0.36, [x + 0.3, y + j], [x + 2, y + j - 2]);
        }
      },
    });
  }
  for (const { from, to } of recipe.lintels) {
    const [x, y] = position(from),
      [a, b] = position(to);
    const length = Math.hypot(a - x, b - y);
    const u = (a - x) / length,
      v = (b - y) / length;
    const p = (t: number, d: number, h: number): Point => [x + t * u - d * v, y + t * v + d * u - h];
    const cap = (z: number) => [p(-1.8, -2, z), p(length + 1.8, -2, z), p(length + 1.8, 2, z), p(-1.8, 2, z)];
    queue.push({
      depth: Math.max(y, b) + 0.01,
      draw: () => {
        const low = cap(11.5),
          top = cap(15);
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          if (low[i][0] > low[j][0]) draw(shade, 0.75, low[i], low[j], top[j], top[i]);
        }
        draw(sun, 0.82, ...top);
        draw('none', 0.4, p(0, -1, 15), p(length * 0.65, -0.8, 15));
      },
    });
  }
  for (const item of queue.sort((a, b) => a.depth - b.depth)) item.draw();
  return marks;
}
