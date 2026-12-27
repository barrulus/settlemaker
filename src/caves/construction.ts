import { resolution, type Position } from './plan.js';
import type { BuiltPlan, BuiltRoom, RoomUse, Fitting } from './underground.js';

export const point = (x: number, y: number) => ({ x, y });
export function survey(
  kind: BuiltPlan['kind'],
  seed: number,
  size: BuiltPlan['size'],
  width: number,
  height: number,
  level = 1,
  levels = 1,
): BuiltPlan {
  return {
    kind,
    seed,
    size,
    width,
    height,
    resolution,
    entrance: point(4, height / 2),
    chambers: [],
    fittings: [],
    rails: [],
    level,
    levels,
    links: [],
    cells: new Uint8Array(width * height * resolution ** 2),
  };
}

export function excavate(p: BuiltPlan, centre: Position, w: number, h: number, cut = 0) {
  const r = p.resolution;
  for (let j = Math.floor((centre.y - h) * r); j < (centre.y + h) * r; j++) {
    const y = Math.abs((j + 0.5) / r - centre.y);
    for (let i = Math.floor((centre.x - w) * r); i < (centre.x + w) * r; i++) {
      const x = Math.abs((i + 0.5) / r - centre.x);
      if (x <= w && y <= h && x + y <= w + h - cut) p.cells[j * p.width * r + i] = 1;
    }
  }
}

export function room(
  p: BuiltPlan,
  x: number,
  y: number,
  w: number,
  h: number,
  use: RoomUse,
  shape: BuiltRoom['shape'] = 'square',
) {
  const c: BuiltRoom = {
    x,
    y,
    radius: Math.hypot(w, h),
    halfWidth: w,
    halfHeight: h,
    shape,
    use,
    itemSite: point(x - 2.75, y),
    creatureSite: point(x + 2.75, y),
  };
  p.chambers.push(c);
  if (shape === 'round') {
    const r = p.resolution;
    for (let j = (y - h) * r; j < (y + h) * r; j++)
      for (let i = (x - w) * r; i < (x + w) * r; i++)
        if (Math.hypot((i + 0.5) / r - x, (j + 0.5) / r - y) <= w) p.cells[j * p.width * r + i] = 1;
  } else excavate(p, c, w, h, shape === 'square' ? 0 : Math.min(w, h) * 0.53);
  return c;
}
export function fitting(p: BuiltPlan, kind: Fitting['kind'], x: number, y: number, angle = 0) {
  p.fittings.push({ kind, x, y, angle });
}
