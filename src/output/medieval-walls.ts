import { inkLine } from './medieval.js';
import type { RenderTheme } from './render-theme.js';

type P = { x: number; y: number };
type Wall = { a: P; b: P };
type Gate = P & { radius?: number; u: number; v: number };
type Layer = [string, string, number?, number?];

// Clip each edge against all openings, including cuts that span a corner.
export function wallRuns(
  walls: Wall[],
  gates: (P & { radius?: number })[],
  draw: (at: (s: number, t: number) => P, u: number, v: number, from: number, to: number, length: number) => void,
) {
  for (const { a, b } of walls) {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 0.01) continue;
    const u = (b.x - a.x) / length,
      v = (b.y - a.y) / length;
    const at = (s: number, t: number) => ({ x: a.x + s * u - t * v, y: a.y + s * v + t * u });
    const cuts = [];
    for (const p of gates) {
      const dx = p.x - a.x,
        dy = p.y - a.y;
      const along = u * dx + v * dy,
        across = u * dy - v * dx;
      const radius = p.radius ?? 5;
      if (Math.abs(across) >= radius || along < -radius || along > length + radius) continue;
      const half = Math.sqrt(radius * radius - across * across);
      cuts.push([along - half, along + half]);
    }
    let start = 0;
    for (const [l, r] of cuts.sort((a, b) => a[0] - b[0])) {
      if (l > start) draw(at, u, v, start, Math.min(l, length), length);
      start = Math.max(start, r);
    }
    if (length > start) draw(at, u, v, start, length, length);
  }
}

/** Project the coping up the page from the surveyed foot. The narrow top
 * remains visible on walls that run directly away from the viewer. */
export function medievalWalls(
  walls: Wall[],
  gates: Gate[],
  towers: P[],
  theme: RenderTheme,
  detail: boolean,
  type = 'curtain',
): Layer[] {
  const { smInk: ink, smStone: stone, shadowColor, shadowOpacity, landmarkFill: roof } = theme;
  const wood = type === 'palisade',
    high = type === 'curtain';
  const face = wood ? '#926139' : '#b08a60',
    light = wood ? '#ddab67' : '#f1d49b';
  const layers: Layer[] = [];
  const xy = (x: number, y: number) => Math.round(x * 100) / 100 + ',' + Math.round(y * 100) / 100;
  const lift = high ? 3.8 : wood ? 2.05 : 1;
  const width = high ? 2.15 : 1;
  let base = '',
    wall = '',
    top = '',
    courses = '',
    blocks = '',
    coping = '',
    lightEdge = '',
    shadow = '',
    parapet = '';
  wallRuns(walls, gates, (at, u, v, from, to) => {
    const p = at(from, 0),
      q = at(to, 0);
    const run = (y: number) => inkLine([p.x, p.y + y], [q.x, q.y + y], 0.16, 3.3, p.x + q.y);
    const point = (x: number, y: number) => {
      const p = at(x, 0);
      return xy(p.x, p.y + y);
    };
    shadow += run(1.6);
    base += run(0.65);
    top += run(-lift);
    wall += run(0.65) + 'L' + point(to, -lift) + 'L' + point(from, -lift) + 'Z';
    const front = (Math.abs(u) * width) / 2;
    if (detail && high) for (const y of [1, 2, 3]) courses += run(front - lift + y);
    const count = Math.max(1, Math.round((to - from) / (wood ? 0.64 : high ? 2.35 : 1.3)));
    const pitch = (to - from) / count;
    for (let i = 0; i < count; i++) {
      const x = from + (i + 0.5) * pitch;
      const wear = Math.sin(x * 14.7 + p.y * 215);
      const y = front - lift,
        r = pitch * (0.27 + wear * 0.04);
      if (wood) {
        const h = y - 0.28 * wear;
        parapet +=
          'M' +
          point(x - r * 1.8, front + 0.7) +
          'L' +
          point(x - r * 1.8, h) +
          'L' +
          point(x, h - 0.74) +
          'L' +
          point(x + r * 1.8, h) +
          'L' +
          point(x + r * 1.8, front + 0.7) +
          'Z';
        lightEdge += 'M' + point(x - r, h) + 'L' + point(x - r * 0.9, front + 0.22);
      } else if (high) {
        const atEdge = (s: number, z: number) => {
          const t = at(s, Math.sign(u) * 0.8);
          return xy(t.x, t.y - lift + z);
        };
        const h = -0.94 + 0.12 * wear;
        blocks +=
          'M' + atEdge(x - r, 0.2) + 'L' + atEdge(x - r, h) + 'L' + atEdge(x + r, h) + 'L' + atEdge(x + r, 0.2) + 'Z';
        coping += 'M' + atEdge(x - r, h) + 'L' + atEdge(x + r, h);
        if (detail)
          for (let k = 0; k < 4; k++) {
            const s = x + ((k % 2) - 0.5) * pitch * 0.45;
            courses += 'M' + point(s, y + k) + 'L' + point(s + 0.08 * wear, y + k + 1);
          }
      } else courses += 'M' + point(x, y - 0.32) + 'L' + point(x + wear * 0.23, front + 0.55);
    }
  });
  layers.push(
    [shadow, shadowColor, width + 1.3, shadowOpacity],
    [base, ink, width + 0.68],
    [base, face, width],
    [wall, face],
    [courses, ink, 0.11, 0.74],
    [top, ink, width + 0.65],
    [top, high ? stone : light, width],
    [top, light, width * 0.44],
    [blocks, stone],
    [blocks, ink, 0.22],
    [coping, light, 0.28],
    [parapet, face],
    [parapet, ink, 0.12],
    [lightEdge, light, 0.1],
  );
  if (high) {
    const sites = towers.map((p) => ({ ...p, gate: false }));
    for (const gate of gates)
      for (const sign of [-1, 1]) {
        const offset = sign * ((gate.radius ?? 5) + 1);
        sites.push({ x: gate.x + gate.u * offset, y: gate.y + gate.v * offset, gate: true });
      }
    for (const { x, y, gate } of sites.sort((a, b) => a.y - b.y)) {
      const r = gate ? 3.16 : 3.84;
      const t = gate ? -6.4 : -6.85;
      const p = (u: number, v: number) => xy(x + u * r, y + v);
      const ring = (h: number) => 'M' + p(-1, h) + 'Q' + p(0, h + 2.54) + ' ' + p(1, h);
      const drum = ring(1.49) + 'L' + p(1, t) + 'L' + p(-1, t) + 'Z';
      const shade = 'M' + p(0.38, t) + 'L' + p(0.38, 2.52) + 'Q' + p(0.76, 2.2) + ' ' + p(1, 1.5) + 'L' + p(1, t) + 'Z';
      layers.push([drum, stone], [shade, '#866248'], [drum, ink, 0.42], [ring(0.53) + ring(t + 0.84), ink, 0.23]);
      let cuts = '',
        seams = '';
      for (const u of [-0.6, 0, 0.6]) {
        const h = t + 3.62 - u * u;
        cuts += 'M' + p(u, h) + 'L' + p(u, h + 1.85);
        if (detail) seams += 'M' + p(u - 0.14, h + 0.6) + 'L' + p(u + 0.14, h + 0.6);
      }
      if (detail)
        for (let i = 0; i < 6; i++) {
          const h = t + 1.72 + i;
          seams += ring(h);
          for (let j = 0; j < 4; j++) {
            const u = -0.89 + j * 0.49 + 0.24 * (i % 2),
              a = h + 1.27 * (1 - u * u);
            seams += 'M' + p(u, a) + 'L' + p(u, a + 0.92);
          }
        }
      layers.push([seams, ink, 0.093, 0.7], [cuts, ink, 0.54]);
      if (gate) {
        const tip = p(-0.03, t - 5.85);
        const cap = 'M' + p(-1.15, t) + 'Q' + p(0, t + 2.83) + ' ' + p(1.15, t) + 'L' + tip + 'Z';
        layers.push(
          [cap, roof],
          ['M' + p(-1.15, t) + 'L' + tip + 'L' + p(-0.24, t + 1.3) + 'Z', '#837561'],
          [cap, ink, 0.38],
          ['M' + p(0.48, t + 1.19) + 'L' + tip + 'L' + p(-0.03, t - 6.82), ink, 0.21],
        );
      } else {
        const deck = ring(t) + 'Q' + p(0, t - 2.55) + ' ' + p(-1, t) + 'Z';
        layers.push([deck, '#77543b'], [deck, ink, 0.38]);
        let teeth = '';
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          const at = (d: number, z: number) => p(Math.cos(a + d), t + Math.sin(a + d) * 1.27 + z);
          teeth += 'M' + at(-0.17, 0.29) + 'L' + at(-0.17, -0.82) + 'L' + at(0.17, -0.82) + 'L' + at(0.17, 0.29) + 'Z';
        }
        layers.push([teeth, light], [teeth, ink, 0.23]);
      }
    }
  }
  return layers.filter(([d]) => d);
}

/** Physical scene walls are narrower than those on the illustrated street
 * plan. Convert the survey and the gate widths together before drawing. */
export function medievalWallSvg(wall: import('../scene/scene.js').WallFeature, theme: RenderTheme) {
  const k = wall.large ? 0.56 : 0.44;
  const point = (p: P) => ({ x: p.x / k, y: p.y / k });
  const runs = wall.polylines.flatMap((path) => path.slice(1).map((b, i) => ({ a: point(path[i]), b: point(b) })));
  const gates = wall.gates.map(({ p1, p2 }) => {
    const dx = p2.x - p1.x,
      dy = p2.y - p1.y,
      length = Math.hypot(dx, dy);
    return {
      ...point({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }),
      radius: Math.max(4, length) / (2 * k),
      u: length ? dx / length : 1,
      v: length ? dy / length : 0,
    };
  });
  const towers = wall.towers
    .map(point)
    .filter((t) => gates.every((g) => Math.hypot(t.x - g.x, t.y - g.y) > g.radius + 7));
  const layers = medievalWalls(runs, gates, towers, theme, true, wall.material);
  return (
    `<g data-medieval="walls" transform="scale(${k})" stroke-linecap="round" stroke-linejoin="round">` +
    layers
      .map(([d, colour, width, opacity]) => {
        const paint = width ? `fill="none" stroke="${colour}" stroke-width="${width}"` : `fill="${colour}"`;
        return `<path d="${d}" ${paint}${opacity === undefined ? '' : ` opacity="${opacity}"`}/>`;
      })
      .join('') +
    '</g>'
  );
}
