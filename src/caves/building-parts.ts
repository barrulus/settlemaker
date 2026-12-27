import { excavate, fitting, room, point } from './construction.js';
import type { BuiltPlan, RoomUse, LevelLink } from './underground.js';

export function chamber(
  p: BuiltPlan,
  left: number,
  top: number,
  right: number,
  bottom: number,
  use: RoomUse,
) {
  const c = room(p, (left + right) / 2, (top + bottom) / 2, (right - left) / 2, (bottom - top) / 2, use);
  const offset = p.kind === 'house' ? 1.17 : 1.9;
  c.itemSite = point(c.x - offset, c.y);
  c.creatureSite = point(c.x + offset, c.y);
  return c;
}

// A zero-degree opening crosses a vertical wall. Extend into both rooms
// so doors in the curved tower walls actually meet the walkable floor.
export function opening(p: BuiltPlan, x: number, y: number, angle: number, gate = false) {
  const span = gate ? 1.5 : p.kind === 'house' ? 0.5 : 0.75;
  const depth = p.kind === 'house' ? 0.5 : 1;
  excavate(p, point(x, y), angle ? span : depth, angle ? depth : span);
  fitting(p, gate ? 'gate' : 'door', x, y, angle);
}

// All flights in a shaft share a single landing. The first shaft is the
// reference entrance for direct links to upper floors.
export function stair(p: BuiltPlan, x: number, y: number, top = p.levels, bottom = 1) {
  if (p.level !== 1 && !p.links.length) p.entrance = point(x, y);
  verticalLinks(p, x, y, 'stairs', top, bottom);
}

export function verticalLinks(
  p: BuiltPlan,
  x: number,
  y: number,
  kind: LevelLink['kind'],
  top = p.levels,
  bottom = 1,
) {
  for (const to of [p.level - 1, p.level + 1]) {
    if (to >= bottom && to <= top) p.links.push({ kind, x, y, to });
  }
}
