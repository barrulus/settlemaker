import type { LocalBounds } from '../generator/bounds.js';

/** Shared broadphase bounds for both mutable placement and immutable rendering.
 * Empty input keeps an empty (infinite/inverted) box and matches no finite query. */
export function boundsOfPoints(points: ReadonlyArray<{ x: number; y: number }>, padding = 0): LocalBounds {
  let min_x = Infinity, min_y = Infinity, max_x = -Infinity, max_y = -Infinity;
  for (const p of points) {
    min_x = Math.min(min_x, p.x); min_y = Math.min(min_y, p.y);
    max_x = Math.max(max_x, p.x); max_y = Math.max(max_y, p.y);
  }
  return { min_x: min_x-padding, min_y: min_y-padding, max_x: max_x+padding, max_y: max_y+padding };
}

export function overlapsBounds(a: LocalBounds, b: LocalBounds): boolean {
  return a.min_x <= b.max_x && a.max_x >= b.min_x && a.min_y <= b.max_y && a.max_y >= b.min_y;
}

export function unionBounds(boxes: LocalBounds[]): LocalBounds {
  const b = { min_x: Infinity, min_y: Infinity, max_x: -Infinity, max_y: -Infinity };
  for (const x of boxes) {
    b.min_x = Math.min(b.min_x, x.min_x); b.min_y = Math.min(b.min_y, x.min_y);
    b.max_x = Math.max(b.max_x, x.max_x); b.max_y = Math.max(b.max_y, x.max_y);
  }
  return b;
}

/** Immutable broadphase. Results retain input order, including equal coordinates. */
export function createBoundsIndex<T>(entries: Array<{ bounds: LocalBounds; value: T }>): { query(bounds: LocalBounds): T[] } {
  // Partition a private list of indices instead of sorting and copying every
  // subtree. A box belongs to exactly one child, selected by its centre on
  // the longer axis. Store the actual extents, including any overhang.
  type Node = { bounds: LocalBounds } & ({ start: number; end: number } | { left: Node; right: Node });
  const order = entries.map((_, i) => i);
  const build = (start: number, end: number): Node => {
    let min_x = Infinity, min_y = Infinity, max_x = -Infinity, max_y = -Infinity;
    for (let i = start; i < end; i++) {
      const b = entries[order[i]].bounds;
      min_x = Math.min(min_x, b.min_x); min_y = Math.min(min_y, b.min_y);
      max_x = Math.max(max_x, b.max_x); max_y = Math.max(max_y, b.max_y);
    }
    const bounds = { min_x, min_y, max_x, max_y };
    if (end - start <= 12) return { bounds, start, end };
    const x = max_x - min_x >= max_y - min_y;
    const middle = x ? min_x + max_x : min_y + max_y;
    let mid = start;
    for (let i = start; i < end; i++) {
      const index = order[i], b = entries[index].bounds;
      if ((x ? b.min_x + b.max_x : b.min_y + b.max_y) < middle) {
        order[i] = order[mid];
        order[mid++] = index;
      }
    }
    // Bound recursion even on coincident boxes or one extreme outlier.
    if (Math.min(mid - start, end - mid) < (end - start) / 8) mid = (start + end) >>> 1;
    return { bounds, left: build(start, mid), right: build(mid, end) };
  };
  const root = build(0, order.length);
  return { query(bounds) {
    if (bounds.min_x <= root.bounds.min_x && bounds.min_y <= root.bounds.min_y
      && bounds.max_x >= root.bounds.max_x && bounds.max_y >= root.bounds.max_y) return entries.map(entry => entry.value);
    const hits: number[] = [];
    const visit = (node: Node): void => {
      if (!overlapsBounds(node.bounds, bounds)) return;
      if ('start' in node) {
        for (let i = node.start; i < node.end; i++) {
          const index = order[i];
          if (overlapsBounds(entries[index].bounds, bounds)) hits.push(index);
        }
      } else {
        visit(node.left);
        visit(node.right);
      }
    };
    visit(root);
    if (hits.length > 1) hits.sort((a, b) => a - b);
    return hits.map(i => entries[i].value);
  }};
}
