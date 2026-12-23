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
  type Item = { bounds: LocalBounds; value: T; order: number };
  type Node = { bounds: LocalBounds } & ({ items: Item[] } | { left: Node; right: Node });
  const byX = (a: Item, b: Item) => (a.bounds.min_x + a.bounds.max_x) - (b.bounds.min_x + b.bounds.max_x) || a.order - b.order;
  const byY = (a: Item, b: Item) => (a.bounds.min_y + a.bounds.max_y) - (b.bounds.min_y + b.bounds.max_y) || a.order - b.order;
  const build = (items: Item[]): Node => {
    const bounds = unionBounds(items.map(i => i.bounds));
    if (items.length <= 12) return { bounds, items };
    items.sort(bounds.max_x - bounds.min_x >= bounds.max_y - bounds.min_y ? byX : byY);
    const mid = Math.floor(items.length / 2);
    return { bounds, left: build(items.slice(0, mid)), right: build(items.slice(mid)) };
  };
  const root = build(entries.map((entry, order) => ({ ...entry, order })));
  return { query(bounds) {
    if (bounds.min_x <= root.bounds.min_x && bounds.min_y <= root.bounds.min_y
      && bounds.max_x >= root.bounds.max_x && bounds.max_y >= root.bounds.max_y) return entries.map(entry => entry.value);
    const hits: Item[] = [];
    const visit = (node: Node): void => {
      if (!overlapsBounds(node.bounds, bounds)) return;
      if ('items' in node) {
        for (const item of node.items) if (overlapsBounds(item.bounds, bounds)) hits.push(item);
      } else {
        visit(node.left);
        visit(node.right);
      }
    };
    visit(root);
    if (hits.length > 1) hits.sort((a, b) => a.order - b.order);
    return hits.map(i => i.value);
  }};
}
