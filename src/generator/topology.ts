import { Point } from '../types/point.js';
import { Graph, Node } from '../geom/graph.js';
import type { Model } from './model.js';

/**
 * Street topology graph — port of Topology.hx.
 * Builds a graph from patch vertices for A* pathfinding.
 */
export class Topology {
  private graph = new Graph();

  pt2node: Map<Point, Node> = new Map();
  node2pt: Map<Node, Point> = new Map();

  private blocked: Set<Point>;
  inner: Node[];
  outer: Node[];

  constructor(model: Model) {
    // Build blocked list: citadel vertices + wall vertices, minus gates
    this.blocked = new Set(model.citadel?.shape.vertices);
    for (const v of model.wall?.shape.vertices ?? []) this.blocked.add(v);
    for (const gate of model.gates) this.blocked.delete(gate);

    // Each vertex occurs on several patch edges. Preserve the first visit
    // order without scanning a growing list for each duplicate.
    const border = new Set(model.border!.shape.vertices);
    const inner = new Set<Node>(), outer = new Set<Node>();

    for (const p of model.patches) {
      const region = p.withinCity ? inner : outer;
      const shape = p.shape;

      let v1 = shape.last();
      let n1 = this.processPoint(v1);

      for (let i = 0; i < shape.length; i++) {
        const v0 = v1;
        v1 = shape.vertices[i];
        const n0 = n1;
        n1 = this.processPoint(v1);

        if (n0 !== null && !border.has(v0)) region.add(n0);
        if (n1 !== null && !border.has(v1)) region.add(n1);

        if (n0 !== null && n1 !== null) {
          n0.link(n1, Point.distance(v0, v1));
        }
      }
    }
    this.inner = [...inner];
    this.outer = [...outer];
  }

  private processPoint(v: Point): Node | null {
    let n = this.pt2node.get(v);
    if (!n) {
      n = this.graph.add();
      this.pt2node.set(v, n);
      this.node2pt.set(n, v);
    }
    return this.blocked.has(v) ? null : n;
  }

  buildPath(from: Point, to: Point, exclude?: Node[]): Point[] | null {
    const fromNode = this.pt2node.get(from);
    const toNode = this.pt2node.get(to);
    if (!fromNode || !toNode) return null;

    const path = this.graph.aStar(fromNode, toNode, exclude);
    return path ? path.map(n => this.node2pt.get(n)!) : null;
  }

  /** Find routes from one vertex to all reachable gates in a single search. */
  buildPaths(from: Point, gates: Point[], exclude?: Node[]): Map<Point, Point[]> {
    const paths = new Map<Point, Point[]>();
    const start = this.pt2node.get(from);
    if (!start) return paths;
    const goals = gates.map(g => this.pt2node.get(g)).filter((n): n is Node => !!n);
    for (const [goal, path] of this.graph.pathsFrom(start, goals, exclude)) {
      paths.set(this.node2pt.get(goal)!, path.map(n => this.node2pt.get(n)!));
    }
    return paths;
  }
}
