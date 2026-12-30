import { regionalCap } from './medieval-roofs.js';
import { inkLine, medievalBuilding } from './medieval.js';
import type { RenderTheme } from './render-theme.js';

type P = { x: number; y: number };
type Point = [number, number];
type Layer = [string, string, number?, number?];

const xy = ([x, y]: Point) => Math.round(x * 100) / 100 + ',' + Math.round(y * 100) / 100;
const pair = ({ x, y }: P): Point => [x, y];
const frame = (a: P, b: P) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const u = (b.x - a.x) / (length || 1),
    v = (b.y - a.y) / (length || 1);
  const at = (s: number, t = 0, z = 0): Point => [a.x + s * u - t * v, a.y + s * v + t * u - z];
  return { length, at, u, v };
};

/** Harbour plans use metres along and across a berth. Height always projects
 * up the page, including for boats moored on the opposite bank. */
export function medievalWaterfront(theme: RenderTheme, region = 'temperate') {
  const desert = region === 'desert',
    snow = region === 'tundra';
  const coastal = region === 'coastal',
    tropical = region === 'tropical';
  const layers: Layer[] = [];
  const { smInk: ink, smStone: stone, smTimber: wood, buildingFill: tile } = theme;
  const sun = '#efd39a',
    shade = '#946041',
    oak = tropical ? '#cd9b52' : coastal ? '#ae7655' : snow ? '#9e8770' : '#bf844f',
    cloth = '#f6e2b2';
  const path = (points: Point[]) =>
    points
      .slice(1)
      .map((b, i) => inkLine(points[i], b, 0.087, 2.8, b[0] + points[i][1], i === 0))
      .join('');
  function line(c: string, w: number, ...points: Point[]) {
    layers.push([path(points), c, w]);
  }
  function face(c: string, w: number, ...points: Point[]) {
    const d = path([...points, points[0]]) + 'Z';
    layers.push([d, c], [d, ink, w]);
  }
  function ripple([x, y]: Point, r: number) {
    for (const [s, t, l] of [
      [-1, 0.1, 0.72],
      [0.16, 0.28, 0.77],
      [-0.62, 0.51, 0.49],
    ]) {
      layers.push([
        path([
          [x + s * r, y + t],
          [x + (s + l) * r, y + t + 0.04],
        ]),
        cloth,
        0.14,
        0.65,
      ]);
    }
  }
  function pile([x, y]: Point, r: number, h: number) {
    const p = (a: number, b: number): Point => [x + a * r, y + b];
    face(wood, 0.16, p(-1, 0.1), p(-0.85, -h), p(0.96, -h), p(0.94, 0.1), p(0, 0.35 * r));
    line(oak, 0.14, p(-0.43, 0), p(-0.43, -h));
    face(sun, 0.13, p(-1, -h), p(0, -h - 0.5 * r), p(1, -h), p(0.3, -h + 0.43 * r), p(-0.7, -h + 0.32 * r));
  }
  function box([x, y]: Point, r: number) {
    const p = (a: number, b: number): Point => [x + r * a, y + r * b];
    face(oak, 0.15, p(-1, 0), p(0.38, 0.16), p(1, -0.31), p(1, -1.55), p(-0.38, -1.75), p(-1, -1.21));
    face(sun, 0.12, p(-1, -1.21), p(-0.38, -1.75), p(1, -1.55), p(0.4, -1.06));
    line(ink, 0.12, p(-1, 0), p(0.4, -1.06), p(0.38, 0.16), p(-1, -1.21));
  }
  function pier(a: P, b: P, width: number, head = width, cap = 0) {
    const { at, length } = frame(a, b);
    if (!length) return;
    const end = length - cap,
      r = width / 2,
      h = head / 2;
    const posts: Point[] = [];
    const n = Math.max(1, Math.round(end / (tropical ? 3.2 : coastal ? 3.8 : 4.6)));
    for (const sign of [-1, 1]) {
      for (let i = 0; i < n; i++) posts.push(at(0.24 + (i * end) / n, sign * r));
      posts.push(at(length - 0.28, sign * h));
    }
    const rim = (z: number) => [
      at(0, -r, z),
      at(end, -r, z),
      ...(cap ? [at(end, -h, z), at(length, -h, z), at(length, h, z), at(end, h, z)] : []),
      at(end, r, z),
      at(0, r, z),
    ];
    for (const p of posts) {
      ripple(p, 0.88);
      pile(p, 0.28, 1.8);
    }
    face(wood, 0.23, ...rim(-0.4));
    const foot = rim(-0.4),
      walk = rim(1.12);
    for (let i = 0; i < walk.length; i++) {
      const j = (i + 1) % walk.length;
      if (foot[i][0] > foot[j][0]) face(wood, 0.18, foot[i], foot[j], walk[j], walk[i]);
    }
    face(desert ? stone : oak, 0.24, ...walk);
    let seams = '',
      grain = '';
    for (let s = 0.25; s < length; s += desert ? 1.55 : tropical ? 0.49 : 0.74) {
      const w = s < end ? r : h;
      seams += path([at(s, -w, 1.12), at(s, w, 1.12)]);
      if (desert) {
        const t = Math.sin(s * 2) * w * 0.46;
        grain += path([at(s, t, 1.12), at(Math.min(length, s + 1.55), t, 1.12)]);
      } else grain += path([at(s + 0.15, -w + 0.08, 1.12), at(s + 0.13, w * (0.55 + 0.4 * Math.sin(s * 12)), 1.12)]);
    }
    layers.push([seams, ink, 0.13], [grain, desert ? ink : sun, 0.11]);
    for (const sign of [-1, 1]) {
      if (snow) line('#e4e4d9', 0.42, at(0, sign * r * 0.7, 1.15), at(end, sign * r * 0.7, 1.15));
      if (coastal || tropical) {
        for (let i = 1; i < n; i++) {
          const start = 0.24 + ((i - 1) * end) / n;
          const post = (f: number, h: number) => at(start + (f * end) / n, sign * r, h);
          line(ink, 0.15, post(0, 1.9), post(0.5, tropical ? 1.77 : 1.39), post(1, 1.9));
        }
      }
      line(sun, 0.19, at(0, sign * r * 0.88, 1.12), at(end, sign * r * 0.88, 1.12));
    }
    for (const p of posts) pile([p[0], p[1] - 1.1], Math.min(0.34, 0.26 * r), 0.88);
    if (cap > 2.6 && head > 4) {
      box(at(end + 1, 1 - h, 1.15), 0.84);
      box(at(end + 2.34, 2.1 - h, 1.15), 0.72);
    }
  }
  function warehouse(a: P, b: P, depth: number) {
    const { at, length, u, v } = frame(a, b);
    const art = medievalBuilding(
      'sm-service-wing',
      [0, 0, length, depth],
      Math.round(length),
      theme,
      Math.atan2(v, u),
      1,
      region,
    )!;
    for (const mark of art.strokes) {
      const d = mark.d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => xy(at(+x, +y)));
      if (mark.fill !== 'none') layers.push([d, mark.fill]);
      layers.push([d, ink, mark.width]);
    }
  }
  function boat(a: P, b: P, beam: number, index: number) {
    const { at, length } = frame(a, b);
    if (!length) return;
    const r = beam / 2,
      merchant = length > 9 && beam > 2.4;
    const keel = (s: number, t: number, z: number) => at(s * length, t * r, z * r);
    const stern = snow || tropical ? 0.12 : coastal ? 0.78 : 0.53;
    const profile = [
      [0, -stern],
      [0.19, -0.93],
      [0.52, -1],
      [0.8, -0.66],
      [1, 0],
      [0.8, 0.66],
      [0.52, 1],
      [0.19, 0.93],
      [0, stern],
    ];
    // High stems in the north, a narrow canoe in the tropics and
    // broader transoms for the coastal fishing fleet.
    const sheer = (s: number) => (0.5 - s) ** 2 * (snow ? 4.8 : desert ? 3.3 : 1.7);

    const hull = (z: number, w: number) => profile.map(([s, t]) => keel(s, t * w, z + sheer(s)));
    ripple(keel(0.39, 1.05, -0.4), r * 1.4);
    ripple(keel(0.91, -0.53, -0.26), r);
    const low = hull(-0.24, 0.85),
      rail = hull(0.48, 1);
    face(wood, 0.19, ...low);
    for (let i = 0; i < rail.length; i++) {
      const j = (i + 1) % rail.length;
      if (rail[i][0] <= rail[j][0]) continue;
      face(shade, 0.14, low[i], low[j], rail[j], rail[i]);
      line(oak, 0.12, [low[i][0], low[i][1] - 0.34 * r], [low[j][0], low[j][1] - 0.34 * r]);
    }
    face(sun, 0.22, ...rail);
    const hold = profile.map(([s, t]) => keel(0.06 + 0.87 * s, t * 0.76, 0.48 + sheer(s)));
    face(index % 3 === 1 ? tile : wood, 0.13, ...hold);
    for (const s of [0.15, 0.33, 0.52, 0.7]) {
      const w = s > 0.6 ? 0.62 : 0.78;
      line(oak, 0.35 * r, keel(s, -w, 0.57), keel(s, w, 0.57));
      line(ink, 0.1, keel(s, -w, 0.68), keel(s, w, 0.68));
    }
    if (tropical && !merchant) {
      for (const s of [0.29, 0.67]) line(ink, 0.14, keel(s, -0.74, 0.66), keel(s, 1.43, 0.13));
      line(wood, 0.29, keel(0.13, 1.43, 0.13), keel(0.84, 1.43, 0.13));
    }
    if (!merchant && index % 5 !== 1) {
      line(ink, 0.17, keel(0.28, -0.64, 0.77), keel(0.68, 0.84, 0.81));
      return;
    }
    const [x, y] = keel(0.49, 0, 0.55);
    const h = Math.min(length * 0.83, r * 6.35),
      spread = Math.min(length * 0.29, beam * 1.26);
    const p = (s: number, z: number): Point => [x + s * spread, y - h * z];
    const weight = merchant ? 0.24 : 0.13;
    line(ink, weight * 2.4, p(0, 0), p(-0.015, 1.08));
    line(sun, weight * 0.63, p(-0.02, 0.07), p(-0.03, 1.08));
    line(ink, weight * 0.8, keel(0.02, 0, 0.9), p(0, 0.98), keel(0.99, 0, 0.91));
    if (desert) {
      // A long sloping yard on a lateen-rigged dhow.
      line(ink, weight * 1.6, p(-1.12, 1.21), p(1.18, 0.34));
      face(cloth, weight, p(-1.02, 1.14), p(1.03, 0.35), p(-0.61, 0.16), p(-0.96, 0.74));
      line(shade, weight * 0.58, p(-0.87, 0.83), p(0.64, 0.31));
    } else if (tropical) {
      // Fan of bamboo battens, with a narrower sail at the foot.
      const batten = (f: number, side: number) =>
        p(-0.32 + side * (1.5 - f * 0.48), 0.92 - 0.65 * f + side * (0.19 - f * 0.28));
      for (let i = 0; i < 5; i++) {
        const f = i / 5,
          g = (i + 1) / 5;
        face(i === 1 ? tile : sun, weight * 0.75, batten(f, 0), batten(f, 1), batten(g, 1), batten(g, 0));
      }
    } else if (coastal) {
      line(ink, weight * 1.34, p(-0.51, 1.02), p(1.06, 0.79));
      face(tile, weight, p(-0.39, 0.97), p(0.96, 0.76), p(0.72, 0.23), p(-0.18, 0.21));
      face(cloth, weight, p(-0.41, 0.79), p(-1.12, 0.26), p(-0.29, 0.34));
      line(sun, weight * 0.72, p(0.16, 0.84), p(0.18, 0.25));
    } else if (!snow && (index % 3 === 0 || !merchant)) {
      face(cloth, weight, p(-0.06, 0.92), p(-0.86, 0.34), p(-0.98, 0.24), p(-0.49, 0.29), p(-0.08, 0.27));
      face(index % 2 ? tile : sun, weight, p(0.055, 0.84), p(0.94, 0.33), p(0.48, 0.39), p(0.07, 0.37));
      line(shade, weight * 0.55, p(-0.14, 0.77), p(-0.42, 0.3));
    } else {
      line(ink, weight * 1.46, p(-1.05, 0.82), p(1.02, 0.92));
      const sail = (s: number, z: number) =>
        p(s + 0.14 * Math.sin(z * Math.PI), 0.86 - 0.54 * z + 0.05 * s - 0.09 * (1 - s * s) * z);
      for (let i = 0; i < 5; i++) {
        const f = -0.91 + 0.36 * i,
          g = f + 0.36;
        face(
          (snow || index % 2 === 0) && i % 2 ? (snow ? '#a75035' : tile) : cloth,
          weight * 0.64,
          sail(f, 0),
          sail(g, 0),
          sail(g, 0.48),
          sail(g, 1),
          sail(f, 1),
          sail(f, 0.48),
        );
      }
      line(ink, weight * 0.73, sail(-0.91, 1), keel(0.15, 0.57, 0.65));
      line(ink, weight * 0.73, sail(0.89, 1), keel(0.85, -0.35, 0.65));
    }
    face(tile, weight * 0.75, p(0, 1.08), p(0.39, 1.12), p(0.74, 1.07), p(0.34, 1.04), p(0, 0.975));
  }
  function crane({ x, y }: P, sign = 1) {
    const p = (s: number, h: number): Point => [x + s * sign, y - h];
    box(p(-1.5, 1.3), 1);
    box(p(-3.4, 1.2), 0.79);
    line(ink, 0.17, p(-1, 1.4), p(0, 9), p(5.8, 10.25), p(5.8, 5));
    for (const [a, b] of [
      [p(-1.2, 1), p(1.2, 1)],
      [p(0, 1), p(0, 9.4)],
      [p(0, 3), p(3.5, 8)],
      [p(-1.3, 5.5), p(6, 10.1)],
    ]) {
      line(ink, 0.82, a, b);
      line(oak, 0.42, a, b);
    }
    box(p(5.8, 3.5), 0.95);
  }
  function light({ x, y }: P, k = 1) {
    const p = (u: number, h: number): Point => [x + u * k, y - h * k];
    const ring = (h: number, r: number) => [-1, -0.7, 0, 0.7, 1].map((u) => p(r * u, h - r * 0.4 * (1 - u * u)));
    face(stone, 0.33, ...ring(0, 4.4), ...ring(12.5, 2.72).reverse());
    face('#97714e', 0.15, p(0.98, -1.56), p(3.15, -0.86), p(4.4, 0), p(2.72, 12.5), p(0.57, 11.46));
    for (let h = 1; h < 12; h += 1.1) {
      const r = 4.4 - 0.134 * h;
      line(ink, 0.092, ...ring(h, r));
      for (let j = -0.8 + (Math.floor(h) % 2) * 0.21; j < 1; j += 0.45) {
        const z = h - 0.4 * r * (1 - j * j);
        line(ink, 0.095, p(r * j, z), p((r + 0.15) * j, z - 1));
      }
    }
    for (const z of [2, 7]) line(ink, 0.72 * k, p(-0.85, z), p(-0.85, z + 1.72));
    face(wood, 0.28, ...ring(12, 3.7), ...ring(13.3, 3.8).reverse());
    face('#ffc851', 0.29, ...ring(13, 2.35), ...ring(16.2, 2.35).reverse());
    for (const u of [-1, 0.8]) line(ink, 0.29, p(u, 12.14), p(u, 15.2));
    const cap = regionalCap(region, theme, x, y - 16 * k, 3.38 * k, 4.65 * k);
    if (cap.length) {
      for (const { points, weight, fill } of cap) {
        if (fill === 'none') line(ink, weight, ...points);
        else face(fill, weight, ...points);
      }
      line(ink, 0.24, p(0, 20.65), p(0, 23.35));
    } else {
      face(tile, 0.32, ...ring(16, 3.38), p(0, 20.65));
      line(ink, 0.24, p(0.79, 14.72), p(0, 20.65), p(0, 23.35));
    }
    face(tile, 0.19, p(0, 23.2), p(2.45, 23.7), p(5.9, 23.05), p(2.23, 22.37), p(0, 21.68));
  }
  function quay(points: P[], width: number, ring?: P[]) {
    if (ring?.length) face(stone, 0.35, ...ring.map(pair));
    if (points.length < 2) return;
    const walk = (z: number) => path(points.map(({ x, y }) => [x, y - z]));
    const base = walk(-0.45),
      top = walk(1.6);
    layers.push(
      [base, ink, width + 0.6],
      [base, '#99754d', width],
      [top, ink, width + 0.49],
      [top, stone, width],
      [top, sun, width * 0.6],
    );
    const jointWidth = desert ? 2.6 : coastal ? 1.5 : tropical ? 0.8 : 1.9;
    if (snow) layers.push([top, '#e4e4d9', width * 0.42]);
    let joints = '';
    for (let i = 1; i < points.length; i++) {
      const { length, at } = frame(points[i - 1], points[i]);
      for (let s = 0.45; s < length; s += jointWidth) {
        for (const side of [-1, 1]) {
          joints += path([at(s, side * width * 0.48, 1.6), at(s, side * width * 0.23, 1.6)]);
          joints += path([
            at(s, side * width * 0.23, 1.6),
            at(Math.min(length, s + jointWidth), side * width * 0.23, 1.6),
          ]);
        }
      }
    }
    if (joints) layers.push([joints, ink, 0.12]);
  }
  function bridge(a: P, b: P, width: number) {
    const { length, at, u } = a.x <= b.x ? frame(a, b) : frame(b, a);
    if (!length) return;
    const r = width / 2,
      spans = Math.max(1, Math.round(length / 10)),
      pitch = length / spans;
    const timber = tropical || snow;
    const rise = Math.min(3.3, length * (timber ? 0.05 : 0.11));
    const road = (s: number, t: number, h = 0) => at(s, t, h + rise * Math.sin((Math.PI * s) / length));
    const samples = Array.from({ length: spans * 4 + 1 }, (_, i) => (i * pitch) / 4);
    const edge = (t: number, h = 0) => samples.map((s) => road(s, t, h));
    // The far parapet is behind the roadway. Only the near springing
    // line is exposed, and it foreshortens to nothing on vertical spans.
    const rail = (t: number) => {
      if (timber) {
        for (const s of samples) {
          line(ink, 0.64, road(s, t, -0.15), road(s, t, 1.44));
          line(oak, 0.32, road(s, t, -0.13), road(s, t, 1.38));
        }
        for (const h of [0.52, 1.27]) {
          line(ink, 0.47, ...edge(t, h));
          line(snow && h > 1 ? '#e4e4d9' : oak, 0.22, ...edge(t, h));
        }
        return;
      }
      const d = path(edge(t, 0.68));
      layers.push([d, ink, 1.17], [d, stone, 0.76], [d, sun, 0.37]);
      for (let s = 0; s <= length + 0.001; s += pitch / 4)
        line(ink, 0.15, road(s, t - 0.42, 0.68), road(s, t + 0.42, 0.68));
      for (let i = 0; i <= spans; i++) {
        const s = i * pitch;
        line(ink, 1.32, road(s, t, 0.34), road(s, t, 1.49));
        line(stone, 0.88, road(s, t, 0.35), road(s, t, 1.48));
        line(ink, 0.24, road(s - 0.69, t, 1.65), road(s + 0.69, t, 1.65));
      }
    };
    rail(-r);
    face(timber ? oak : theme.roadCore, 0.24, ...edge(-r), ...edge(r).reverse());
    if (timber) {
      for (let s = 0.38; s < length; s += 0.68) line(ink, 0.13, road(s, -r), road(s, r));
      for (let i = 1; i < spans; i++) {
        const s = i * pitch;
        pile(road(s, r, -2.2), 0.54, 2.2);
        for (const side of [-1, 1]) line(wood, 0.55, road(s, r, -1.88), road(s + side * pitch * 0.32, r));
      }
      rail(r);
      return;
    }
    for (let s = 0.5; s < length; s += 1.21) {
      line('#a1774a', 0.13, road(s, -r), road(s, r));
      const t = ((Math.floor(s / 1.21) % 3) - 1) * r * 0.54;
      line('#a1774a', 0.13, road(s, t), road(Math.min(length, s + 1.21), t));
    }
    for (let i = 0; u > 0.12 && i < spans; i++) {
      const s = i * pitch;
      const depth = (1.45 + rise * Math.sin((Math.PI * (i + 0.5)) / spans)) * Math.min(1, u * 1.8);
      const arch = (j: number, out: number) => {
        const theta = (j * Math.PI) / 10;
        return road(
          s + pitch * (0.5 - ((coastal ? 0.405 : 0.366) + out * 0.073) * Math.cos(theta)),
          r,
          -depth + (depth * 0.68 + out * 0.55) * (desert ? 1 - Math.abs(Math.cos(theta)) : Math.sin(theta)),
        );
      };
      const curve = Array.from({ length: 11 }, (_, j) => arch(j, 0));
      face(
        '#a58058',
        0.23,
        road(s, r),
        road(s + pitch, r),
        road(s + pitch, r, -depth),
        ...curve.slice().reverse(),
        road(s, r, -depth),
      );
      face(
        '#513923',
        0.16,
        ...curve,
        ...curve
          .slice()
          .reverse()
          .map(([x, y]): Point => [x - 0.28, y + 0.61]),
      );
      for (let j = 0; j < 10; j++) face(j % 2 ? stone : sun, 0.13, curve[j], curve[j + 1], arch(j + 1, 1), arch(j, 1));
      ripple(road(s + pitch * 0.11, r, -depth - 0.46), 1.6);
    }
    rail(r);
  }
  return { layers, bridge, boat, pier, warehouse, light, quay, crane, pile };
}

export function waterfrontSvg({ layers }: ReturnType<typeof medievalWaterfront>) {
  return (
    '<g data-medieval="waterfront" stroke-linecap="round" stroke-linejoin="round">' +
    layers
      .map(([d, c, w, o]) => {
        const paint = w ? 'fill="none" stroke="' + c + '" stroke-width="' + w + '"' : 'fill="' + c + '"';
        return '<path d="' + d + '" ' + paint + (o ? ' opacity="' + o + '"' : '') + '/>';
      })
      .join('') +
    '</g>'
  );
}
