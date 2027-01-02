import { regionalCap } from './medieval-roofs.js';
import { inkLine } from './medieval.js';
import type { RenderTheme } from './render-theme.js';

type P = { x: number; y: number };
type Wall = { a: P; b: P };
type Gate = P & { radius?: number; u: number; v: number };
type Layer = [string, string, number?, number?, 'shadow'?];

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
  region = 'temperate',
): Layer[] {
  const { smInk: ink, smStone: stone, shadowColor, shadowOpacity, landmarkFill: roof } = theme;
  const wood = type === 'palisade',
    high = type === 'curtain';
  const desert = region === 'desert',
    snow = region === 'tundra';
  const coastal = region === 'coastal',
    tropical = region === 'tropical';
  const face = wood
    ? '#926139'
    : desert
      ? '#c38b51'
      : snow
        ? '#827a71'
        : coastal
          ? '#a6927e'
          : tropical
            ? '#937450'
            : '#b08a60';
  const light = snow ? '#ede9d8' : wood ? '#ddab67' : desert ? '#f8dc9b' : '#f1d49b';
  const layers: Layer[] = [];
  const xy = (x: number, y: number) => Math.round(x * 100) / 100 + ',' + Math.round(y * 100) / 100;
  const lift = high ? 3.8 : wood ? 2.05 : 1;
  const width = high ? 2.15 : 1;
  const spacing = desert ? 3 : tropical ? 2.8 : coastal ? 3.2 : 2.35;
  const runs: Wall[] = [];
  let base = '',
    wall = '',
    top = '',
    rim = '',
    shadeBand = '',
    stones = '',
    courses = '',
    blocks = '',
    caps = '',
    coping = '',
    lightEdge = '',
    shadow = '',
    parapet = '';
  wallRuns(walls, gates, (at, u, v, from, to) => {
    const p = at(from, 0),
      q = at(to, 0);
    if (high && Math.abs(v) > 0.25) runs.push(p.y < q.y ? { a: p, b: q } : { a: q, b: p });
    // Draw the surveyed strips as open-ended surfaces. In a tilted view
    // adjacent strips may be painted at different depths, so even a single
    // transverse stroke would leave a seam in the middle of a long wall.
    const near = (u < 0 ? -1 : 1) * width / 2;
    const point = (x: number, y: number, side = 0) => {
      const p = at(x, side * near);
      return xy(p.x, p.y + y);
    };
    const strip = (a: number, b: number, za: number, zb: number, left = 1, right = 1) =>
      'M' + point(a, za, left) + 'L' + point(b, za, left) +
      'L' + point(b, zb, right) + 'L' + point(a, zb, right) + 'Z';
    const edge = (z: number, side = 1) => 'M' + point(from, z, side) + 'L' + point(to, z, side);
    // A small overlap covers antialiasing at consecutive survey points.
    const a = from - 0.09, b = to + 0.09;
    shadow += edge(high ? 1.48 : 0.92, 0);
    wall += strip(a, b, -lift - 0.08, 0);
    base += edge(0);
    top += strip(a, b, -lift, -lift, -1, 1);
    rim += edge(-lift, -1) + edge(-lift);
    shadeBand += strip(a, b, -lift, -lift + (high ? 0.46 : 0.2));
    lightEdge += edge(-lift, -0.72);
    const front = Math.abs(u) * width / 2;
    const count = Math.max(1, Math.round((to - from) / (wood ? 0.64 : high ? spacing : 1.3)));
    const pitch = (to - from) / count;
    for (let i = 0; i < count; i++) {
      const x = from + (i + 0.5) * pitch;
      const wear = Math.sin(x * 14.7 + p.y * 215);
      const y = front - lift,
        r = pitch * (0.27 + wear * 0.04);
      if (wood) {
        const h = y - 0.28 * wear;
        if (tropical || coastal) courses += 'M' + point(x - r * 1.7, h + 0.57) + 'L' + point(x + r * 1.7, h + 0.57);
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
        const atEdge = (s: number, z: number) => point(s, z - lift, 1);
        const h = -0.94 + 0.12 * wear;
        const crest = desert ? 'L' + atEdge(x, h - 0.82) : '';
        blocks +=
          'M' +
          atEdge(x - r, 0.2) +
          'L' +
          atEdge(x - r, h) +
          crest +
          'L' +
          atEdge(x + r, h) +
          'L' +
          atEdge(x + r, 0.2) +
          'Z';
        if (coastal) blocks += 'M' + atEdge(x, 0.02) + 'L' + atEdge(x, h * 0.7);
        if (tropical)
          courses +=
            'M' +
            point(x - r, y + 1) +
            'L' +
            point(x + r, y + 3.7) +
            'M' +
            point(x + r, y + 1) +
            'L' +
            point(x - r, y + 3.7);
        coping += 'M' + atEdge(x - r, h) + 'L' + atEdge(x + r, h);
        // On receding walls we see the top of each merlon as well as its face.
        if (!desert && Math.abs(v) > 0.18) {
          caps += strip(x - r, x + r, h - lift, h - lift, 1, 0.24);
        }
        if (detail && Math.abs(u) > 0.16) {
          // Stagger a few lighter blocks and broken mortar joints. Most
          // stones share the colour of the unmarked surrounding face.
          const k = 1 + Math.floor((wear + 1) * 1.45);
          const z = (k / 4 - 1) * lift;
          const seam = x + pitch * 0.21 * wear;
          const end = x + pitch * 0.46;
          stones += strip(seam, end, z, z + 0.84);
          courses += 'M' + point(x - pitch * 0.44, z, 1) + 'L' + point(end, z, 1)
            + 'M' + point(seam, z, 1) + 'L' + point(seam, z + 0.84, 1);
        }
      } else courses += 'M' + point(x, y - 0.32) + 'L' + point(x + wear * 0.23, front + 0.55);
    }
  });
  layers.push(
    [shadow, shadowColor, width + 1.22, shadowOpacity, 'shadow'],
    [wall, face],
    [stones, light, undefined, 0.22],
    [courses, ink, 0.08, 0.32],
    [shadeBand, ink, undefined, 0.28],
    [base, ink, 0.17],
    [top, high && !snow ? stone : light],
    [top, ink, undefined, high ? 0.22 : 0.08],
    [rim, ink, 0.14],
    [blocks, stone],
    [blocks, ink, 0.11, 0.78],
    [caps, light],
    [caps, ink, 0.085, 0.65],
    [coping, light, 0.12],
    [parapet, face],
    [parapet, ink, 0.095],
    [lightEdge, light, 0.13],
  );
  if (high) {
    // A surveyed wall can be split every few metres. Carry the join
    // across a subdivision, stopping at an actual bend or gate.
    const next = new Map(runs.map((run) => [xy(run.a.x, run.a.y), run]));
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
      const mid = 'M' + p(0.06, t) + 'L' + p(0.06, 2.74) + 'Q' + p(0.6, 2.64) + ' ' + p(1, 1.5) + 'L' + p(1, t) + 'Z';
      layers.push(
        [drum, stone], [mid, face, undefined, 0.68], [shade, '#866248', undefined, 0.82],
        [drum, ink, 0.19], [ring(0.53) + ring(t + 0.84), ink, 0.14, 0.72],
      );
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
      layers.push([seams, ink, 0.075, 0.28], [cuts, ink, 0.54]);
      // Only a wall coming towards us hides the foot of the drum. Rejoin
      // its walk at the curved masonry, never across a clipped gate opening.
      for (const { a, b } of runs) {
        if (y < a.y - r || y > b.y || x < Math.min(a.x, b.x) - r || x > Math.max(a.x, b.x) + r) continue;
        let length = Math.hypot(b.x - a.x, b.y - a.y);
        const u = (b.x - a.x) / length,
          v = (b.y - a.y) / length;
        const along = (x - a.x) * u + (y - a.y) * v;
        const offset = (x - a.x) * v - (y - a.y) * u;
        // Only the run containing the tower owns the join. At a shared
        // vertex the outgoing run owns it, including after a gate cut.
        if (Math.abs(offset) > 1.9 || along < -0.01 || along >= length - 0.01) continue;
        let tip = b;
        while (length - along < 9) {
          const following = next.get(xy(tip.x, tip.y));
          if (!following || following.b.y <= tip.y) break;
          const dx = following.b.x - tip.x,
            dy = following.b.y - tip.y;
          if (Math.abs(dx * v - dy * u) > 0.3) break;
          length += dx * u + dy * v;
          tip = following.b;
        }
        const join = (side: number) => {
          // The front of the drum is y = 2.76 - 1.27 (x / r)^2.
          const dx = v * (offset - side),
            dy = -u * (offset - side);
          const k = 1.27 / (r * r);
          const beta = v + 2 * k * u * dx;
          const gamma = 2.76 - dy - k * dx * dx;
          const root = Math.sqrt(Math.max(0, beta * beta + 4 * k * u * u * gamma));
          const contact = (2 * gamma) / (beta + root || 1);
          const limit = u ? (Math.sign(u) * r - dx) / u : Infinity;
          return Math.min(length - along, Math.max(-along, Math.min(limit, contact)));
        };
        const edge = (s: number, d: number, h = 0) =>
          xy(x + u * s + v * (offset - d), y + v * s - u * (offset - d) - lift + h);
        const w = ((u < 0 ? -1 : 1) * width) / 2;
        const end = Math.min(length - along, join(0) + 5.6);
        const front = join(w),
          rear = join(-w);
        if (end <= Math.max(front, rear)) continue;
        const side =
          'M' + edge(front, w) + 'L' + edge(front, w, lift) + 'L' + edge(end, w, lift) + 'L' + edge(end, w) + 'Z';
        const walk =
          'M' +
          edge(end, -w) +
          'L' +
          edge(rear, -w) +
          'L' +
          edge(join(0), 0) +
          'L' +
          edge(front, w) +
          'L' +
          edge(end, w);
        layers.push(
          [side, face],
          ['M' + edge(front, w) + 'L' + edge(front, w, lift) + 'L' + edge(end, w, lift), ink, 0.17],
          [walk + 'Z', stone],
          [walk + 'Z', ink, undefined, 0.22],
          [walk, ink, 0.14],
          ['M' + edge(rear, -w) + 'L' + edge(end, -w), light, 0.13],
        );
        for (let s = front + 0.24; s + 1.15 < end; s += spacing) {
          const tooth =
            'M' +
            edge(s, w) +
            'L' +
            edge(s, w, -0.9) +
            'L' +
            edge(s, w * 0.24, -0.9) +
            'L' +
            edge(s + 1.15, w * 0.24, -0.9) +
            'L' +
            edge(s + 1.15, w, -0.9) +
            'L' +
            edge(s + 1.15, w) +
            'Z';
          layers.push([tooth, light], [tooth, ink, 0.11]);
        }
      }
      // Roofed watches in wet and snowy regions, open battlements in dry ones.
      const cap =
        gate || tropical || snow || coastal ? regionalCap(region, theme, x, y + t, r * 1.1, gate ? 6.5 : 5.8) : [];
      if (cap.length) {
        for (const { points, weight, fill } of cap) {
          const d =
            points
              .slice(1)
              .map((b, i) => inkLine(points[i], b, 0.07, 2, x + i, i === 0))
              .join('') + (fill === 'none' ? '' : 'Z');
          if (fill !== 'none') layers.push([d, fill]);
          layers.push([d, ink, weight]);
        }
      } else if (gate) {
        const tip = p(-0.03, t - 5.85);
        const cap = 'M' + p(-1.15, t) + 'Q' + p(0, t + 2.83) + ' ' + p(1.15, t) + 'L' + tip + 'Z';
        layers.push(
          [cap, roof],
          ['M' + p(-1.15, t) + 'L' + tip + 'L' + p(-0.24, t + 1.3) + 'Z', '#837561'],
          [cap, ink, 0.19],
          ['M' + p(0.48, t + 1.19) + 'L' + tip + 'L' + p(-0.03, t - 6.82), ink, 0.21],
        );
      } else {
        const deck = ring(t) + 'Q' + p(0, t - 2.55) + ' ' + p(-1, t) + 'Z';
        layers.push([deck, '#77543b'], [deck, ink, 0.18]);
        let teeth = '';
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          const at = (d: number, z: number) => p(Math.cos(a + d), t + Math.sin(a + d) * 1.27 + z);
          teeth += 'M' + at(-0.17, 0.29) + 'L' + at(-0.17, -0.82) + 'L' + at(0.17, -0.82) + 'L' + at(0.17, 0.29) + 'Z';
        }
        layers.push([teeth, light], [teeth, ink, 0.12]);
      }
    }
  }
  return layers.filter(([d]) => d);
}

/** Physical scene walls are narrower than those on the illustrated street
 * plan. Convert the survey and the gate widths together before drawing. */
export function medievalWallSvg(wall: import('../scene/scene.js').WallFeature, theme: RenderTheme, region?: string) {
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
  const layers = medievalWalls(runs, gates, towers, theme, true, wall.material, region);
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
