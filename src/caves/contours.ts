import type { Survey, Position } from './plan.js';

/** Follow the cell faces with floor (or water) on the right. At a diagonal
 * contact take the right turn so two pools never become a figure of eight. */
export function boundaries(plan: Survey, level: 1 | 2, masonry = false): Position[][] {
  const { cells, width, resolution } = plan;
  const stride = width * resolution;
  const edges = new Map<number, number[]>();
  const step = [1, stride, -1, -stride];
  function add(vertex: number, dir: number) {
    const dirs = edges.get(vertex);
    if (dirs) dirs.push(dir);
    else edges.set(vertex, [dir]);
  }
  // The survey has a solid rock margin on all four sides.
  for (let i = 0; i < cells.length; i++)
    if (cells[i] >= level) {
      if (cells[i - stride] < level) add(i, 0);
      if (cells[i + 1] < level) add(i + 1, 1);
      if (cells[i + stride] < level) add(i + 1 + stride, 2);
      if (cells[i - 1] < level) add(i + stride, 3);
    }
  const rings: Position[][] = [];
  for (const start of edges.keys()) {
    while (edges.get(start)!.length) {
      let at = start,
        direction = -1;
      const ring: Position[] = [];
      do {
        ring.push({ x: (at % stride) / resolution, y: Math.floor(at / stride) / resolution });
        const choices = edges.get(at)!;
        const turn = choices.indexOf((direction + 1) % 4);
        direction = choices.splice(Math.max(0, turn), 1)[0];
        at += step[direction];
      } while (at !== start);
      // A short moving average takes the stair steps off the raster without
      // rounding the entire wall into a single smooth spline.
      const n = ring.length;
      if (n < 10) continue;
      if (masonry) {
        // Keep right angles crisp. Only turns need a vertex on a straight wall.
        rings.push(
          ring.filter((p, i) => {
            const a = ring[(i + n - 1) % n],
              b = ring[(i + 1) % n];
            return a.x !== b.x && a.y !== b.y;
          }),
        );
        continue;
      }
      const smoothed: Position[] = [];
      for (let i = 0; i < n; i += 2) {
        const a = ring[(i + n - 1) % n],
          b = ring[i],
          c = ring[(i + 1) % n];
        smoothed.push({ x: (a.x + b.x + c.x) / 3, y: (a.y + b.y + c.y) / 3 });
      }
      rings.push(smoothed);
    }
  }
  return rings;
}
