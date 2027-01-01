import type { Position } from '../plan.js';
import type { Plan } from './types.js';
import {
  box,
  glow,
  pair,
  n,
  group,
  path,
  line as pen,
  dot,
  fade,
  random,
  mix as tint,
  times as repeat,
  light,
  dark,
} from './svg.js';

type Point = [number, number];
interface Ledge {
  v: Point;
  tangent: Point;
  out: Point;
  foot: Point;
  lip: Point;
  mid: Point;
  back: Point;
  pinch?: boolean;
}

const add = ([x, y]: Point, [a, b]: Point, t = 1): Point => [x + a * t, y + b * t];
const sub = (a: Point, b: Point) => add(a, b, -1);
const mix = (a: Point, b: Point, t: number) => add(a, sub(b, a), t);
const len = ([x, y]: Point) => Math.hypot(x, y);
function unit(p: Point): Point {
  const l = len(p) || 1;
  return [p[0] / l, p[1] / l];
}
const trace = (arr: Point[]) => 'M' + arr.map(([x, y]) => pair(x, y)).join(' ');
const poly = (arr: Point[], c: string, o = 1) =>
  path(trace(arr) + 'Z', c, o === 1 ? '' : 'opacity="' + n(o) + '"');
const line = (pts: Point[], c: string, w: number, o = 1) => pen(trace(pts), c, w, o);
const at = (p: Point, b: string) => group(b, 'transform="translate(' + pair(...p) + ')"');
const clip = (id: string, b: string) => group(b, 'clip-path="url(#' + id + ')"');
const rim = (id: string, c: string, w: number, o: number) =>
  '<use xlink:href="#' +
  id +
  '" fill="none" stroke="' +
  c +
  '" stroke-width="' +
  n(w) +
  '" stroke-opacity="' +
  n(o) +
  '"/>';
const ink = '#382f30',
  chalk = '#ffedcf',
  dust = '#a28b70';
const point = ({ x, y }: Position): Point => [x, y];

export function cavernDefs(lake: string) {
  return (
    (lake ? path(lake, 'inherit', 'id="fs-lake" fill-rule="evenodd"') : '') +
    glow('fs-ochre', '#b89566', 0.26) +
    glow('fs-light', '#fff5d6', 0.38)
  );
}

// The survey supplies both clips. All ledges are painted behind the floor,
// leaving the same playable space, tunnels, entry and water boundaries.
export function fieldstoneCavern(plan: Plan, rings: Position[][], face: string, bed: string, water: string) {
  const { width, height, entrance } = plan;
  const density = (width * height) / 5160;
  const pools = plan.pools.map((row) => row.map(point));
  const u = random(plan.seed);
  const r = (a: number, b: number) => a + (b - a) * u();
  const pick = <T>(list: T[]) => list[Math.floor(u() * list.length)];
  const rect = (c: string, o: number) => fade(box(0, 0, width, height, c), o);
  const circle = (p: Point, z: number, c: string) => dot(p[0], p[1], z, c);
  const low = dark(face, 0.51),
    high = light(face, 0.38);
  function strata() {
    let b = rect('url(#noise)', 0.24);
    b += repeat(125 * density, () => {
      let a: Point = [r(-8, width), r(0, height)],
        arr = [a];
      for (let j = 0; j < 7; j++) {
        a = add(a, [r(0.3, 1.35), r(-0.73, 0.4)]);
        arr.push(a);
      }
      const v = arr[2],
        w = add(v, [r(-0.7, 0.4), r(0.3, 1)]);
      return (
        poly(arr, pick(['#383238', '#443d41', '#968873']), 0.13) +
        line(arr, '#322e30', 0.045, 0.32) +
        at([0, 0.05], line(arr, '#ab9c87', 0.026, 0.31)) +
        line([v, w, add(w, [0.2, 0.28]), add(w, [0.1, 0.52])], '#302c30', 0.028, 0.48)
      );
    });
    return (
      b +
      repeat(260 * density, () => {
        const v: Point = [r(0, width), r(0, height)];
        return poly(
          [v, add(v, [r(0.07, 0.21), -0.06]), add(v, [0.08, 0.04])],
          pick(['#baaa98', '#241e22']),
          0.29,
        );
      })
    );
  }
  function stone(p: Point, size: number, col: string, wet = false) {
    const a = r(0, 6.28),
      count = size > 0.19 ? 7 : 5;
    const pts = Array.from({ length: count }, (_, i) => {
      const t = a + (6.283 * (i + r(-0.18, 0.18))) / count;
      return add(p, [Math.cos(t) * r(0.74, 1.15), Math.sin(t) * r(0.52, 0.85)], size);
    });
    const top = pts.map((pt) => add(mix(p, pt, r(0.54, 0.84)), [-0.12, -0.23], size));
    let b =
      poly(
        pts.map((v) => add(v, [0.25, 0.25], size)),
        wet ? '#214d56' : ink,
        0.28,
      ) + poly(pts, tint(col, ink, 0.45));
    for (let j = 0; j < count; j++) {
      const k = (j + 1) % count;
      const t = (pts[j][0] + pts[k][0] + pts[j][1] + pts[k][1] - 2 * p[0] - 2 * p[1]) / size;
      b += poly(
        [pts[j], pts[k], top[k], top[j]],
        t < 0 ? tint(col, chalk, -t * 0.13) : tint(col, ink, 0.24 + t * 0.13),
      );
    }
    b += poly(top, col);
    if (size > 0.21) b += line([mix(top[1], top[3], 0.21), mix(top[0], top[3], 0.59)], chalk, 0.023, 0.5);
    return b;
  }
  function around(row: Point[]): Ledge[] {
    const count = row.length,
      pt = (i: number) => row[((i % count) + count) % count];
    const amp = r(0, 20);
    return row.map((v, i) => {
      const tangent = unit(sub(pt(i + 3), pt(i - 3))),
        out: Point = [tangent[1], -tangent[0]];
      const w = 0.58 + 0.14 * Math.sin(i * 0.61) + 0.23 * Math.sin(i * 0.29 + amp) + r(0.08, 0.36);
      const h = w + 0.93 + 0.31 * Math.sin(i / 6 + amp) + r(0.08, 0.68);
      const lip = add(add(v, out, w), tangent, r(-0.08, 0.08));
      const back = add(add(mix(v, mix(pt(i - 2), pt(i + 2), 0.5), 0.32), out, h), tangent, r(-0.22, 0.22));
      return { v, tangent, out, foot: add(v, out, -0.14), lip, back, mid: mix(lip, back, r(0.28, 0.59)) };
    });
  }

  // Pull back offsets where normals converge around an acute bend.
  function settle(list: Ledge[]) {
    const at = (i: number) => list[(i + list.length) % list.length];
    for (const [k, passes] of [
      ['lip', 2],
      ['back', 5],
      ['mid', 3],
    ] as const) {
      for (let j = 0; j < passes; j++) {
        const pp = list.map((a, i) => {
          const before = at(i - 1),
            after = at(i + 1),
            avg = mix(before[k], after[k], 0.5);
          const backward = sub(after[k], before[k]);
          const trouble = backward[0] * a.tangent[0] + backward[1] * a.tangent[1] < 0.31;
          if (trouble) a.pinch = true;
          return mix(a[k], avg, trouble ? 0.67 : k === 'back' ? 0.24 : 0.15);
        });
        list.forEach((a, i) => (a[k] = pp[i]));
      }
    }
    return list;
  }
  const ledges = rings
    .filter((row) => row.length >= 4)
    .map((row) => around(row.map(point)))
    .map(settle);
  function wall(row: Ledge[]) {
    let knots = '',
      pale = '',
      faces = '',
      joins = '',
      outcrop = '';
    for (let i = 0; i < row.length;) {
      const m = Math.min(row.length - i, pick([2, 3, 3, 4, 4, 5, 6, 7, 9])),
        span = Array.from({ length: m + 1 }, (_, j) => row[(j + i) % row.length]);
      const pts = (k: 'foot' | 'lip' | 'mid' | 'back') => span.map((a) => a[k]);
      const A = span[0],
        C = span[m >> 1],
        front = pts('foot'),
        edge = pts('lip'),
        cap = pts('back'),
        mid = pts('mid');
      const light = (C.out[0] * 0.55 + C.out[1] * 0.83) * 0.5 + 0.5;
      const tone = r(0.21, 0.56) + light * 0.33;
      const color = tint(low, high, tone),
        side = tint(dark(low, 0.28), face, light * 0.58 + r(0.02, 0.21));
      const layer = (a: Point[], b: Point[], c: string) => poly([...a, ...b.slice().reverse()], c);
      const slice = (a: Point[], b: Point[], t: number, j = 0.08) =>
        a.map((v, k) => mix(v, b[k], t + r(-j, j)));
      // Exposed shelves and local breaks in the stone.
      pale += layer(edge, cap, tint(color, ink, 0.26)) + layer(edge, mid, color);
      if (u() < 0.65) pale += layer(slice(mid, cap, 0.08), slice(mid, cap, 0.71), tint(color, ink, 0.1));
      pale += layer(edge, slice(edge, mid, 0.2, 0.13), tint(color, chalk, 0.22 + light * 0.27));
      const fld = slice(edge, front, 0.36, 0.12),
        bottom = slice(edge, front, 0.81);
      faces +=
        layer(front, edge, tint(side, ink, 0.24)) +
        layer(edge, fld, side) +
        layer(fld, bottom, tint(side, ink, 0.08));
      if (u() < 0.64) faces += layer(fld, slice(fld, bottom, 0.22), tint(side, chalk, 0.12));
      faces += layer(edge, slice(edge, front, 0.09, 0.05), tint(color, chalk, 0.17));
      if (m > 2 && u() < 0.68) faces += line(fld.slice(0, -1), ink, 0.033, 0.44);
      if (u() < 0.7 && !A.pinch)
        joins += poly(
          [
            A.foot,
            A.lip,
            A.mid,
            A.back,
            mix(A.mid, span[1].mid, 0.22),
            mix(A.lip, span[1].lip, r(0.1, 0.38)),
          ],
          ink,
          0.32,
        );
      if (m > 2 && u() < 0.76) joins += line(edge.slice(0, m), chalk, r(0.033, 0.069), r(0.37, 0.7));
      const point = (along: number, depth: number) => {
        const f = Math.min(along, 1) * (m - 0.001),
          i = Math.floor(f);
        return mix(mix(edge[i], edge[i + 1], f - i), mix(cap[i], cap[i + 1], f - i), depth);
      };
      if (m > 2 && !C.pinch) {
        for (let j = 0, count = r(1, 4); j < count; j++) {
          const s = r(0.06, 0.75),
            t = r(0.14, 0.84),
            w = r(0.08, 0.26);
          joins += line(
            [point(s, t), point(s + w * 0.45, t - 0.04), point(s + w, t)],
            pick([ink, chalk, chalk]),
            r(0.018, 0.042),
            r(0.32, 0.75),
          );
        }
        if (u() < 0.45)
          joins += line(
            [point(0.43, 0), point(0.52, 0.18), point(0.48, 0.24), point(0.62, 0.48)],
            ink,
            0.035,
            0.58,
          );
      }
      if (m > 3 && u() < 0.34)
        outcrop += stone(mix(C.mid, C.back, 0.76), r(0.42, 0.89), tint(color, ink, 0.19));
      i += m;
    }

    for (let j = 0; j < row.length; j++) {
      const a = row[j];
      if (!a.pinch || u() < 0.58) continue;
      const q = mix(a.lip, a.mid, 0.54);
      knots += stone(q, r(0.42, 0.81), dark(face, r(0.06, 0.28)));
    }
    return pale + faces + joins + outcrop + knots;
  }
  const rock =
    strata() + rim('rim', '#392f32', 4.8, 0.1) + rim('rim', low, 3.25, 0.88) + ledges.map(wall).join('');
  const base = '<use xlink:href="#rim" fill="' + bed + '"/>';
  function sediment() {
    let b = repeat(195 * density, () =>
      circle([r(0, width), r(0, height)], r(0.8, 3.8), pick(['url(#fs-light)', 'url(#fs-ochre)'])),
    );
    b += rect('url(#noise)', 0.16);
    for (let i = 0; i < 150 * density; i++) {
      const v: Point = [r(0, width), r(0, height)];
      b += repeat(r(2, 9), () => {
        const a = add(v, [r(-0.57, 0.56), r(-0.23, 0.26)]);
        return line(
          [a, add(a, [r(0.01, 0.16), r(-0.04, 0.012)])],
          pick([dust, chalk, '#7d705f']),
          r(0.018, 0.058),
          r(0.24, 0.67),
        );
      });
    }
    for (let i = 0; i < 54 * density; i++) {
      const a: Point = [r(0, width), r(0, height)],
        b1 = add(a, [0.45, -0.11]),
        c = add(b1, [0.15, 0.17]),
        d = add(c, [0.44, -0.13]),
        e = add(d, [r(0.2, 0.57), -0.06]);
      const ang = Math.sin(i * 15.6) * 1.15,
        scale = 0.84 + 0.33 * Math.cos(i * 52);
      const turn = (v: Point) => {
        const [x, y] = sub(v, a);
        return add(a, [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)], scale);
      };
      const arr = [a, b1, c, d, e].map(turn);
      b +=
        poly([...arr, turn(add(d, [0, 0.13])), turn(add(b1, [-0.3, 0.16]))], '#9b835c', 0.12) +
        line(arr, '#8a7357', 0.027, 0.45) +
        line([c, add(c, [-0.11, 0.24]), add(c, [-0.05, 0.34])].map(turn), '#8a7357', 0.022, 0.55);
    }
    return b;
  }
  const ground = clip('floor', sediment());
  function poolwork() {
    let b =
      repeat(10, (i) => rim('fs-lake', '#8f805a', 0.72 - i * 0.064, 0.028 + i * 0.01)) +
      '<use xlink:href="#fs-lake" fill="' +
      dark(water, 0.45) +
      '"/>';
    let inside = rect('url(#noise)', 0.1);
    for (let j = 0; j < 38; j++)
      inside += rim(
        'fs-lake',
        tint(dark(water, 0.26), light(water, 0.44), j / 37),
        4.25 * Math.pow((41 - j) / 41, 1.6),
        0.125,
      );
    inside += at([0.05, 0.12], rim('fs-lake', '#396163', 0.17, 0.3));
    for (const row of pools) {
      const aa = row.map((p) => p[0]),
        bb = row.map((p) => p[1]),
        x = Math.min(...aa),
        y = Math.min(...bb),
        w = Math.max(...aa) - x,
        h = Math.max(...bb) - y;
      inside += repeat(w * h * 1.55, () => {
        const a: Point = [r(x, x + w), r(y, y + h)],
          s = r(0.09, 0.53);
        return poly(
          [a, add(a, [s * 0.45, -0.037]), add(a, [s, -0.012]), add(a, [s * 0.42, 0.026])],
          pick(['#ebf6df', '#244f57', '#bfded1']),
          r(0.16, 0.61),
        );
      });
      for (let j = 0; j < row.length; j++) {
        const a = row[j],
          b = row[(j + 1) % row.length],
          c = row[(j + 2) % row.length];
        if (u() < 0.32) inside += line([a, b, mix(b, c, 0.42)], '#f9f6dc', r(0.038, 0.085), r(0.56, 0.88));
        if (u() < 0.12) inside += stone(mix(a, b, 0.8), r(0.07, 0.2), '#84a196', true);
      }
      if (w * h > 10 && u() > 0.4) {
        const v: Point = [x + w * r(0.36, 0.57), y + h * r(0.39, 0.61)];
        inside += at(
          v,
          '<g transform="scale(' +
            n(r(0.56, 1.12)) +
            ' ' +
            n(r(0.56, 1.22)) +
            ')">' +
            pen(
              'M-.62 0 Q-.52-.23 .08-.2 M-.31 .17 Q.58 .26 .66 .02 M-.31 .02 Q-.05 .14 .31 0 M.06-.33 Q.78-.33 .95-.08',
              '#ecf1d5',
              0.038,
              0.77,
            ) +
            '</g>',
        );
      }
    }
    b += clip('pool', inside);
    for (const row of pools)
      for (let j = 0; j < row.length; j++) {
        if (u() > 0.12) continue;
        b += repeat(r(1, 4), (k) =>
          stone(
            add(row[j], [r(-0.22, 0.2), r(-0.14, 0.16)]),
            k === 0 ? r(0.09, 0.24) : r(0.04, 0.105),
            pick(['#aba184', '#cfbb96', '#a59c80']),
            true,
          ),
        );
      }
    return b;
  }
  const waterArt = pools.length ? clip('floor', poolwork()) : '';
  const shade = clip(
    'floor',
    at([0.25, 0.35], rim('rim', ink, 0.78, 0.15)) +
      repeat(38, (i) => rim('rim', ink, 3.48 * ((38 - i) / 38) ** 1.28, 0.006 + i * 0.00105)),
  );
  function scree() {
    let layers = '',
      loose = '';
    for (const row of ledges) {
      for (let j = 0; j < row.length; j++) {
        const { v, out, tangent } = row[j];
        if (v[0] < entrance.x + 0.1 && Math.abs(v[1] - entrance.y) < 3.3) continue;
        if (u() < 0.064) {
          const size = r(0.1, 0.39);
          for (let i = 0, count = r(4, 10); i < count; i++) {
            const q = add(add(v, out, -r(0.07, 1.36)), tangent, r(-0.67, 0.67));
            const chip =
              i < 2
                ? stone(q, size * r(0.38, 1), light(face, r(0.03, 0.4)))
                : dot(q[0], q[1], r(0.026, 0.072), dark(face, r(0.05, 0.22)));
            if (
              plan.chambers.every(
                (c) => len(sub(q, point(c.creatureSite))) > 1.65 && len(sub(q, point(c.itemSite))) > 1.5,
              )
            )
              loose += chip;
          }
        }
        if (u() < 0.064) layers += stone(v, r(0.29, 0.62), dark(face, r(0.01, 0.21)));
      }
    }
    return layers + clip('floor', loose);
  }

  return rock + base + ground + waterArt + shade + scree();
}
