/**
 * Graph + A* pathfinding — port of Graph.hx
 */
export class Node {
  links: Map<Node, number> = new Map();

  link(node: Node, price: number = 1, symmetrical: boolean = true): void {
    this.links.set(node, price);
    if (symmetrical) {
      node.links.set(this, price);
    }
  }

  unlink(node: Node, symmetrical: boolean = true): void {
    this.links.delete(node);
    if (symmetrical) {
      node.links.delete(this);
    }
  }

  unlinkAll(): void {
    for (const node of this.links.keys()) {
      this.unlink(node);
    }
  }
}

export class Graph {
  nodes: Node[] = [];

  add(node?: Node): Node {
    if (!node) node = new Node();
    this.nodes.push(node);
    return node;
  }

  remove(node: Node): void {
    node.unlinkAll();
    const idx = this.nodes.indexOf(node);
    if (idx !== -1) this.nodes.splice(idx, 1);
  }

  aStar(start: Node, goal: Node, exclude?: Node[]): Node[] | null {
    return this.pathsFrom(start, [goal], exclude).get(goal) ?? null;
  }

  /** The original search visits nodes in FIFO order and improves the score
   * of queued nodes without reordering them. Once dequeued, a path is final.
   * This lets multiple destinations share a traversal with identical ties
   * and the same destination-to-start path order as individual searches. */
  pathsFrom(start: Node, goals: Node[], exclude?: Node[]): Map<Node, Node[]> {
    const remaining = new Set(goals);
    const paths = new Map<Node, Node[]>();
    const closed = new Set(exclude);
    const queue = [start];
    const cameFrom = new Map<Node, Node>();
    const gScore = new Map<Node, number>([[start, 0]]);

    for (let head = 0; head < queue.length && remaining.size; head++) {
      const current = queue[head];
      if (remaining.delete(current)) {
        paths.set(current, this.buildPath(cameFrom, current));
        if (!remaining.size) break;
      }
      closed.add(current);

      const curScore = gScore.get(current)!;
      for (const [neighbour, cost] of current.links) {
        if (closed.has(neighbour)) continue;

        const score = curScore + cost;
        const previous = gScore.get(neighbour);
        if (previous === undefined) queue.push(neighbour);
        else if (score >= previous) continue;

        cameFrom.set(neighbour, current);
        gScore.set(neighbour, score);
      }
    }

    return paths;
  }

  private buildPath(cameFrom: Map<Node, Node>, current: Node): Node[] {
    const path = [current];
    while (cameFrom.has(current)) {
      current = cameFrom.get(current)!;
      path.push(current);
    }
    return path;
  }
}
