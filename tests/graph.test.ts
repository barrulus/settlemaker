import { describe, it, expect } from 'vitest';
import { Graph } from '../src/geom/graph.js';

describe('Graph A*', () => {
  it('finds shortest path in a simple graph', () => {
    const g = new Graph();
    const a = g.add();
    const b = g.add();
    const c = g.add();
    const d = g.add();

    a.link(b, 1);
    a.link(c, 10);
    b.link(d, 1);
    c.link(d, 1);

    const path = g.aStar(a, d);
    expect(path).not.toBeNull();
    expect(path!.length).toBe(3); // d -> b -> a
    expect(path![0]).toBe(d);
    expect(path![2]).toBe(a);
  });

  it('returns null when no path exists', () => {
    const g = new Graph();
    const a = g.add();
    const b = g.add();
    // No link
    const path = g.aStar(a, b);
    expect(path).toBeNull();
  });

  it('respects exclude list', () => {
    const g = new Graph();
    const a = g.add();
    const b = g.add();
    const c = g.add();

    a.link(b, 1);
    b.link(c, 1);

    // Excluding b should prevent finding path
    const path = g.aStar(a, c, [b]);
    expect(path).toBeNull();
  });

  it('handles start === goal', () => {
    const g = new Graph();
    const a = g.add();
    const path = g.aStar(a, a);
    expect(path).not.toBeNull();
    expect(path!.length).toBe(1);
    expect(path![0]).toBe(a);
  });

  it('keeps queued score improvements and stable ties when sharing a gate search', () => {
    const g = new Graph();
    const start = g.add(), first = g.add(), second = g.add(), tied = g.add(), last = g.add();
    start.link(first, 3);
    start.link(second, 9);
    start.link(tied, 4);
    first.link(second, 1); // improves second while queued
    first.link(tied, 1); // equal cost preserves the direct route
    second.link(last, 1);
    tied.link(last, 1); // equal cost preserves the earlier branch

    const paths = g.pathsFrom(start, [last, tied, second, first]);
    expect(paths.get(first)).toEqual([first, start]);
    expect(paths.get(second)).toEqual([second, first, start]);
    expect(paths.get(tied)).toEqual([tied, start]);
    expect(paths.get(last)).toEqual([last, second, first, start]);
  });

  it('excludes blocked and unreachable gates and permits an excluded start', () => {
    const g = new Graph();
    const start = g.add(), blocked = g.add(), hidden = g.add(), gate = g.add();
    start.link(blocked);
    blocked.link(hidden);
    start.link(gate);

    const paths = g.pathsFrom(start, [start, blocked, hidden, gate, gate], [start, blocked]);
    expect(paths.size).toBe(2);
    expect(paths.get(start)).toEqual([start]);
    expect(paths.get(gate)).toEqual([gate, start]);
    gate.unlink(start);
    expect(g.pathsFrom(start, [gate]).size).toBe(0);
  });
});
