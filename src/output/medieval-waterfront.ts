import { regionalCap } from './medieval-roofs.js';
import { inkLine, medievalBuilding } from './medieval.js';
import type { RenderTheme } from './render-theme.js';

type P = { x: number; y: number };
type Point = [number, number];
type Layer = [string, string, number?, number?];

const xy = ([x, y]: Point) => Math.round(x * 100) / 100 + ',' + Math.round(y * 100) / 100;
const pair = ({ x, y }: P): Point => [x, y];
const frame = (a: P, b: P, rise = 1) => {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const u = (b.x - a.x) / (length || 1),
    v = (b.y - a.y) / (length || 1);
  const at = (s: number, t = 0, z = 0): Point => [a.x + s * u - t * v, a.y + s * v + t * u - z * rise];
  return { length, at, u, v };
};

/** Harbour plans use metres along and across a berth. Height always projects
 * up the page, including for boats moored on the opposite bank. */
export function medievalWaterfront(
  theme: RenderTheme,
  region = 'temperate',
  camera?: { height: number; depth: number; lift: number },
) {
  // The canvas compresses the ground plane. Compensate only for height,
  // keeping the surveyed berths and the waterline in ground coordinates.
  const rise = camera ? camera.height / camera.depth : 1;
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
  function wash(c: string, opacity: number, ...points: Point[]) {
    layers.push(['M' + points.map(xy).join('L') + 'Z', c, undefined, opacity]);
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
    const p = (a: number, b: number): Point => [x + a * r, y - h * rise + b * r];
    const base = (a: number): Point => [x + a * r, y];
    face(wood, 0.085, base(-1), p(-1, 0), p(1, 0), base(1));
    wash(ink, 0.3, base(0.2), p(0.2, 0), p(1, 0), base(1));
    face(sun, 0.06, p(-1, 0), p(0, -0.5), p(1, 0), p(0.3, 0.43), p(-0.7, 0.32));
  }
  function box([x, y]: Point, r: number) {
    const p = (a: number, b: number, z = 0): Point => [x + r * a, y + r * (b - z * rise)];
    const base = [p(-1, 0), p(0.38, 0.16), p(1, -0.31)];
    const top = [p(-1, 0, 1.22), p(0.38, 0.16, 1.22), p(1, -0.31, 1.22), p(-0.38, -0.47, 1.22)];
    face(oak, 0.09, ...base, top[2], top[3], top[0]);
    wash(ink, 0.36, base[1], base[2], top[2], top[1]);
    wash(sun, 0.86, ...top);
    line(shade, 0.09, base[0], top[1], base[1], top[0]);
  }
  function pier(a: P, b: P, width: number, head = width, cap = 0) {
    const { at, length } = frame(a, b, rise);
    if (!length) return;
    const end = Math.max(0, length - cap),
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
    wash('#183641', 0.32, ...rim(-0.88));
    for (const p of posts) {
      ripple(p, 0.88);
      pile(p, 0.28, 1.12);
    }
    const foot = rim(-0.08), walk = rim(1.12);
    for (let i = 0; i < walk.length; i++) {
      const j = (i + 1) % walk.length;
      if (foot[i][0] <= foot[j][0]) continue;
      const side = [foot[i], foot[j], walk[j], walk[i]];
      face(desert ? '#aa8156' : wood, 0.11, ...side);
      wash(ink, foot[i][1] < foot[j][1] ? 0.36 : 0.14, ...side);
      // Damp timber at the foot of the wharf, with a broken sunlit lip.
      const damp = ([x, y]: Point): Point => [x, y - 0.31 * rise];
      wash('#364336', 0.54, foot[i], foot[j], damp(foot[j]), damp(foot[i]));
    }
    face(desert ? stone : oak, 0.12, ...walk);
    // Vary board tone and wear in the deck plane. Stop each course at
    // the change of width so the planks never extend past the pier head.
    const pitch = desert ? 1.55 : tropical ? 0.59 : 0.82;
    let pale = '', dark = '', seams = '', grain = '', chips = '';
    function deck(start: number, finish: number, w: number) {
      const plank = (s: number, t: number) => at(s, t * w, 1.12);
      for (let s = start; s < finish; s += pitch) {
        const next = Math.min(finish, s + pitch);
        const wear = Math.sin(s * 13.71 + a.x + b.y);
        const board = 'M' + [plank(s, -1), plank(s, 1), plank(next, 1), plank(next, -1)].map(xy).join('L') + 'Z';
        if (wear > 0.27) pale += board;
        if (Math.abs(wear) > 0.51) {
          const edge = Math.sign(wear);
          chips += path([plank(s, edge), plank((s + next) / 2, edge * 0.95), plank(next, edge)]);
        }
        if (wear < -0.47) dark += board;
        if (s > start) seams += path([plank(s, -0.86), plank(s, 0.86)]);
        if (desert) grain += path([plank(s, wear * 0.48), plank(next, wear * 0.48)]);
        else if (wear > 0 && next - s > 0.13) grain += path([plank(s + 0.13, -0.78), plank(s + 0.12, 0.73 * wear)]);
      }
    }
    deck(0, end, r);
    if (cap) deck(end, length, h);
    if (chips) layers.push([chips, cloth, 0.12, 0.58]);
    if (pale) layers.push([pale, sun, undefined, 0.21]);
    if (dark) layers.push([dark, ink, undefined, 0.09]);
    if (seams) layers.push([seams, ink, 0.072, 0.42]);
    if (grain) layers.push([grain, desert ? ink : sun, 0.08, 0.45]);
    for (const sign of [-1, 1]) {
      if (snow) line('#e4e4d9', 0.42, at(0, sign * r * 0.7, 1.15), at(end, sign * r * 0.7, 1.15));
      if (coastal || tropical) {
        for (let i = 1; i < n; i++) {
          const start = 0.24 + ((i - 1) * end) / n;
          const post = (f: number, h: number) => at(start + (f * end) / n, sign * r, h);
          line(ink, 0.085, post(0, 1.9), post(0.5, tropical ? 1.77 : 1.39), post(1, 1.9));
        }
      }
      line(sun, 0.09, at(0, sign * r * 0.91, 1.12), at(end, sign * r * 0.91, 1.12));
    }
    for (const p of posts) pile([p[0], p[1] - 1.12 * rise], Math.min(0.34, 0.26 * r), 0.88);
    if (length - end > 2.6 && head > 4) {
      box(at(end + 1, 1 - h, 1.15), 0.84);
      box(at(end + 2.34, 2.1 - h, 1.15), 0.72);
    }
  }
  function warehouse(a: P, b: P, depth: number) {
    const { at, length, u, v } = frame(a, b);
    if (!length || !depth) return;
    const art = medievalBuilding(
      'sm-service-wing',
      [0, 0, length, depth],
      Math.round(length),
      theme,
      Math.atan2(v, u),
      1,
      region,
      undefined,
      camera?.lift,
    )!;
    for (const mark of art.strokes) {
      const d = mark.d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, x, y) => xy(at(+x, +y)));
      if (mark.fill !== 'none') layers.push([d, mark.fill]);
      if (mark.width) layers.push([d, mark.stroke ?? ink, mark.width]);
    }
  }
  function boat(a: P, b: P, beam: number, index: number) {
    const { at, length } = frame(a, b, rise);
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

    // A single gunwale encloses the deck. Shade the visible planking
    // along the waterline without drawing vertical seams at each rib.
    const low = profile.map(([s, t]) => keel(0.035 + s * 0.91, t * 0.83, 0));
    const rail = profile.map(([s, t]) => keel(s, t, 0.42 + sheer(s)));
    const plank = (i: number, f: number): Point => [
      low[i][0] + f * (rail[i][0] - low[i][0]),
      low[i][1] + f * (rail[i][1] - low[i][1]),
    ];
    wash('#143441', 0.36, ...low.map(([x, y]): Point => [x + r * 0.16, y + r * 0.32]));
    ripple(keel(0.39, 1.05, -0.23), r * 1.4);
    ripple(keel(0.91, -0.53, -0.26), r);
    face(wood, 0.105, ...low);
    for (let i = 0; i < rail.length; i++) {
      const j = (i + 1) % rail.length;
      if (rail[i][0] <= rail[j][0]) continue;
      const side = [low[i], low[j], rail[j], rail[i]];
      wash(wood, 1, ...side);
      wash(ink, rail[i][1] > rail[j][1] ? 0.19 : 0.39, ...side);
      wash(sun, 0.32, plank(i, 0.63), plank(j, 0.63), plank(j, 0.75), plank(i, 0.75));
      line(ink, 0.105, low[i], low[j]);
    }
    ripple(low[low[2][1] > low[6][1] ? 2 : 6], r * 0.87);
    face(sun, 0.105, ...rail);
    const hold = profile.map(([s, t]) => keel(0.06 + 0.87 * s, t * 0.76, 0.42 + sheer(s)));
    wash(index % 3 === 1 ? tile : wood, 1, ...hold);
    wash(ink, 0.28, ...hold);
    for (const s of [0.16, 0.33, 0.52, 0.7]) {
      const w = s > 0.6 ? 0.62 : 0.78;
      const seat = (u: number, t: number) => keel(u, t * w, 0.42 + sheer(u));
      wash(oak, 1, seat(s - 0.025, -1), seat(s + 0.025, -1), seat(s + 0.025, 1), seat(s - 0.025, 1));
      line(sun, 0.075, seat(s, -1), seat(s, 1));
    }
    if (tropical && !merchant) {
      for (const s of [0.29, 0.67]) line(ink, 0.14, keel(s, -0.74, 0.66), keel(s, 1.43, 0.13));
      line(wood, 0.29, keel(0.13, 1.43, 0.13), keel(0.84, 1.43, 0.13));
    }
    if (!merchant && index % 5 !== 1) {
      line(shade, 0.14, keel(0.28, -0.64, 0.55), keel(0.68, 0.84, 0.55));
      return;
    }
    const [x, y] = keel(0.49, 0, 0.42);
    const h = Math.min(length * 0.71, r * 5.4) * rise,
      spread = Math.min(length * 0.26, beam * 1.1);
    const p = (s: number, z: number): Point => [x + s * spread, y - h * z];
    const weight = merchant ? 0.15 : 0.09;
    line(ink, weight * 2.4, p(0, 0), p(-0.015, 1.08));
    line(sun, weight * 0.63, p(-0.02, 0.07), p(-0.03, 1.08));
    line(ink, weight * 0.62, keel(0.02, 0, 0.42 + sheer(0.02)), p(0, 0.98), keel(0.99, 0, 0.42 + sheer(0.99)));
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
      wash(shade, 0.21, p(-0.06, 0.92), p(-0.49, 0.29), p(-0.08, 0.27));
      wash(ink, 0.15, p(0.055, 0.84), p(0.48, 0.39), p(0.07, 0.37));
    } else {
      line(ink, weight * 1.46, p(-1.05, 0.82), p(1.02, 0.92));
      // The sheets run behind one billowing canvas. Use the same curves
      // for the stripes and the hem so no dark lines split the fabric.
      const sail = (s: number, z: number) => p(s, 0.86 - 0.54 * z + 0.05 * s - 0.09 * (1 - s * s) * z);
      line(ink, weight * 0.6, sail(-0.9, 1), keel(0.15, 0.57, 0.65));
      line(ink, weight * 0.6, sail(0.9, 1), keel(0.85, -0.35, 0.65));
      const panel = (l: number, r: number) => {
        const edge = (s: number) => xy(p(s + 0.32, 0.59 + 0.05 * s - 0.045 * (1 - s * s)));
        const hem = xy(p((l + r) / 2, 0.23 + 0.025 * (l + r) + 0.09 * l * r));
        return 'M' + xy(sail(l, 0)) + 'L' + xy(sail(r, 0)) + 'Q' + edge(r) + ' ' + xy(sail(r, 1)) +
          'Q' + hem + ' ' + xy(sail(l, 1)) + 'Q' + edge(l) + ' ' + xy(sail(l, 0)) + 'Z';
      };
      const canvas = panel(-0.9, 0.9);
      layers.push([canvas, cloth]);
      for (let i = 0; i < 5; i++) {
        const l = -0.9 + 0.36 * i;
        if ((snow || index % 2 === 0) && i % 2) layers.push([panel(l, l + 0.36), snow ? '#a75035' : tile]);
        layers.push([panel(l + 0.2, l + 0.36), shade, undefined, 0.1 + 0.025 * i]);
      }
      layers.push([canvas, ink, weight * 0.82]);
    }
    face(tile, weight * 0.75, p(0, 1.08), p(0.39, 1.12), p(0.74, 1.07), p(0.34, 1.04), p(0, 0.975));
  }
  function crane({ x, y }: P, sign = 1) {
    const p = (s: number, h: number): Point => [x + s * sign, y - h * rise];
    box(p(-1.5, 1.3), 1);
    box(p(-3.4, 1.2), 0.79);
    const boom = (s: number) => p(s, 5.5 + ((s + 1.3) * 4.6) / 7.3);
    line(ink, 0.09, p(-1, 1.4), p(0, 9), boom(5.8), p(5.8, 5.4));
    line(ink, 0.08, p(5.08, 4.5), p(5.8, 5.4), p(6.52, 4.5));
    for (const [a, b] of [
      [p(-1.2, 1), p(1.2, 1)],
      [p(0, 1), p(0, 9.4)],
      [p(0, 3), boom(3.5)],
      [boom(-1.3), boom(6)],
    ]) {
      line(ink, 0.66, a, b);
      line(oak, 0.46, a, b);
    }
    box(p(5.8, 3.5), 0.95);
  }
  function light({ x, y }: P, k = 1) {
    const p = (u: number, h: number): Point => [x + u * k, y - h * k * rise];
    // Cross sections lie parallel to the water, even when the lantern rises.
    const arc = (h: number, r: number, u: number): Point => {
      const [x, y] = p(r * u, h);
      return [x, y + r * 0.4 * (1 - u * u) * k];
    };
    const ring = (h: number, r: number) => [-1, -0.7, 0, 0.7, 1].map(u => arc(h, r, u));
    face(stone, 0.16, ...ring(0, 4.4), ...ring(12.5, 2.72).reverse());
    for (const u of [0.06, 0.52]) {
      wash(ink, 0.22, arc(0, 4.4, u), arc(0, 4.4, 0.7), p(4.4, 0), p(2.72, 12.5), arc(12.5, 2.72, u));
    }
    let joints = '';
    for (let i = 1; i <= 9; i++) {
      const h = i * 1.2, u = Math.sin(i * 4.1) * 0.58;
      const block = (s: number, z: number) => arc(z, 4.4 - 0.134 * z, s);
      wash(sun, 0.46, block(u, h), block(u + 0.31, h), block(u + 0.31, h - 1.16), block(u, h - 1.16));
      joints += path([block(u - 0.24, h), block(u, h), block(u + 0.31, h)]) + path([block(u, h), block(u, h - 1.16)]);
    }
    layers.push([joints, ink, 0.09, 0.37]);
    for (const z of [2, 7]) line(ink, 0.58 * k, p(-0.85, z), p(-0.85, z + 1.72));
    face(wood, 0.15, ...ring(12, 3.7), ...ring(13.3, 3.8).reverse());
    face('#ffc851', 0.15, ...ring(13, 2.35), ...ring(16.2, 2.35).reverse());
    for (const u of [-1, 0.8]) line(ink, 0.18, p(u, 13 - 0.84 / rise), p(u, 16 - 1.2 / rise));
    const cap = regionalCap(region, theme, x, y - 16 * k * rise, 3.38 * k, 4.65 * k * rise);
    if (cap.length) {
      for (const { points, weight, fill } of cap) {
        if (fill === 'none') line(ink, weight * 0.65, ...points);
        else face(fill, weight * 0.58, ...points);
      }
      line(ink, 0.24, p(0, 20.65), p(0, 23.35));
    } else {
      face(tile, 0.16, ...ring(16, 3.38), p(0, 20.65));
      wash(ink, 0.32, arc(16, 3.38, 0.21), arc(16, 3.38, 0.7), p(3.38, 16), p(0, 20.65));
      line(ink, 0.16, p(0, 20.65), p(0, 23.35));
    }
    face(tile, 0.11, p(0, 23.2), p(2.45, 23.7), p(5.9, 23.05), p(2.23, 22.37), p(0, 21.68));
  }
  function quay(points: P[], width: number, ring?: P[]) {
    const walk = (z: number) => path(points.map(({ x, y }) => [x, y - z * rise]));
    // A surveyed platform already includes the width of the breakwater.
    // Its top carries the light and stores. Expose only the seaward fascia
    // below that surface, without outlining a second wall down the middle.
    const surveyed = ring && ring.length >= 3;
    const level = surveyed ? 0 : 1.35;
    if (surveyed) {
      const platform = ring.map(pair);
      const foot = platform.map(([x, y]): Point => [x, y + 1.08 * rise]);
      wash('#143441', 0.3, ...foot.map(([x, y]): Point => [x + 0.27, y + 0.58]));
      face('#99754d', 0.13, ...foot);
      const area = platform.reduce((sum, [x, y], i) => {
        const [u, v] = platform[(i + 1) % platform.length];
        return sum + x * v - y * u;
      }, 0);
      for (let i = 0; i < platform.length; i++) {
        const j = (i + 1) % platform.length;
        if ((platform[i][0] - platform[j][0]) * area <= 0) continue;
        wash('#99754d', 1, platform[i], platform[j], foot[j], foot[i]);
        const tide = ([x, y]: Point): Point => [x, y - 0.36 * rise];
        wash('#46513d', 0.65, tide(foot[i]), tide(foot[j]), foot[j], foot[i]);
        line(ink, 0.12, foot[i], foot[j]);
      }
      face(stone, 0.15, ...platform);
    }
    if (points.length < 2) return;
    const top = walk(level);
    if (!surveyed) {
      const base = walk(-0.3);
      layers.push(
        [walk(-0.85), '#143441', width + 0.65, 0.32],
        [base, ink, width + 0.26],
        [base, '#99754d', width],
        [top, ink, width + 0.21],
        [top, stone, width],
      );
    }
    layers.push([top, sun, width * 0.6, 0.56]);
    const jointWidth = desert ? 2.6 : coastal ? 1.5 : tropical ? 0.8 : 1.9;
    if (snow) layers.push([top, '#e4e4d9', width * 0.42]);
    let joints = '';
    for (let i = 1; i < points.length; i++) {
      const { length, at } = frame(points[i - 1], points[i], rise);
      for (let s = 0.45; s < length; s += jointWidth) {
        const side = Math.sin(s * 12) > 0 ? 1 : -1;
        const block = (u: number, t: number) => at(u, side * width * t, level);
        const end = Math.min(length, s + jointWidth);
        wash(ink, 0.08, block(s, 0.46), block(s, 0.23), block(end, 0.23), block(end, 0.46));
        joints += path([block(s, 0.46), block(s, 0.23), block(end, 0.23)]);
      }
    }
    if (joints) layers.push([joints, ink, 0.09, 0.35]);
  }
  function bridge(a: P, b: P, width: number) {
    const forward = a.x < b.x || (a.x === b.x && a.y < b.y);
    const { length, at, u } = forward ? frame(a, b, rise) : frame(b, a, rise);
    if (!length) return;
    const r = width / 2,
      spans = Math.max(1, Math.round(length / 10)),
      pitch = length / spans;
    const timber = tropical || snow;
    const crown = Math.min(3.3, length * (timber ? 0.05 : 0.11));
    const elevation = (s: number) => crown * Math.sin((Math.PI * s) / length);
    const road = (s: number, t: number, h = 0) => at(s, t, h + elevation(s));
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
        pile(at(s, r, -0.5), 0.54, elevation(s) + 0.5);
        ripple(at(s, r, -0.55), 1.5);
        for (const side of [-1, 1]) line(wood, 0.55, at(s, r, -0.18), road(s + side * pitch * 0.32, r));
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
      // Both ends of each arch meet the same water plane, even on
      // sloping approaches. Only the deck and the arch crown rise.
      const depth = (1.1 + elevation(s + pitch / 2)) * Math.min(1, u * 1.8);
      const arch = (j: number, out: number) => {
        const theta = (j * Math.PI) / 10;
        return at(
          s + pitch * (0.5 - ((coastal ? 0.405 : 0.366) + out * 0.073) * Math.cos(theta)),
          r,
          -1.1 + (depth * 0.68 + out * 0.48) * (desert ? 1 - Math.abs(Math.cos(theta)) : Math.sin(theta)),
        );
      };
      const curve = Array.from({ length: 11 }, (_, j) => arch(j, 0));
      face(
        '#a58058',
        0.23,
        road(s, r),
        road(s + pitch, r),
        at(s + pitch, r, -1.1),
        ...curve.slice().reverse(),
        at(s, r, -1.1),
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
      ripple(at(s, r, -1.28), 1.9);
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
