import { estateMarks } from './medieval-estates.js';
import type { Mark } from './medieval-landmarks.js';
import type { RenderTheme } from './render-theme.js';

type Point = [number, number];
type Corner = [number, number];

// All dimensions here describe the ground reservation, never the bounding
// box of the finished drawing. The caller rotates back into the lot frame.
export function projectedLandmark(
  id: string, theme: RenderTheme, angle: number, region: string, lift: number,
) {
  const estate = /castle-(bailey|keep)|palace-(court|open|hall)|temple-hall|bathhouse|^sm-(fort|monastery|caravanserai|trading-post)$/;
  if (estate.test(id)) {
    const footprint = id.endsWith('temple-hall') ? [77, 88] : id.endsWith('bathhouse') ? [78, 74] : [98, 98];
    return { marks: estateMarks(id, angle, theme, region, lift * 0.72), footprint };
  }
  if (!/^sm-city-(market-hall|guildhall|inn|workshop|warehouse|chapel|church|cathedral)$/.test(id)) return;

  const market = id.endsWith('market-hall');
  const workshop = id.endsWith('workshop');
  const inn = id.endsWith('inn');
  const warehouse = id.endsWith('warehouse');
  const clock = id.endsWith('guildhall');
  const church = /chapel|church|cathedral/.test(id);
  const striped = market || workshop;
  const marks: Mark[] = [];
  const { smStone: stone, smInk: ink, landmarkFill: slate, buildingFill: tile } = theme;
  const roof = inn || workshop ? tile : slate;
  const light = inn || workshop ? '#d77c4c' : '#767477';
  const c = Math.cos(angle), s = Math.sin(angle);
  // Halls have a broader span than houses at a similar storey height.
  const vertical = lift * 0.76;
  const point = (x: number, y: number, z: number): Point => [x * c - y * s, x * s + y * c - vertical * z];
  function face(fill: string, ...points: Point[]) {
    marks.push({ fill, weight: 1.35, points });
  }
  function line(weight: number, ...points: Point[]) {
    marks.push({ fill: 'none', weight, points });
  }
  const w = church ? 23 : market ? 48 : 43;
  const d = church ? 45 : market ? 23 : striped ? 28 : 34;
  const eave = market ? 18 : warehouse ? 23 : 26;
  const rise = eave + (church ? 22 : market ? 15 : 18);
  const corners: Corner[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const next = (i: number) => (i + 1) % 4;
  const base = corners.map(([x, y]) => point(x * w, y * d, 0));
  const rim = corners.map(([x, y]) => point(x * w, y * d, eave));
  const peak = corners.map(([x, y]) => point(church ? 0 : x * w, church ? y * d : 0, rise));

  // Walk the two visible walls. Each detail lies in its wall's plane.
  for (let i = 0; i < 4; i++) {
    const j = next(i);
    const span = base[i][0] - base[j][0];
    if (span <= 0) continue;
    const [x, y] = corners[i], [u, v] = corners[j];
    const gable = church ? y === v : x === u;
    const at = (t: number, z: number, outset = 0) =>
      point((x + t * (u - x)) * w + (x === u ? x * outset : 0),
        (y + t * (v - y)) * d + (y === v ? y * outset : 0), z);
    face(base[i][1] > base[j][1] ? '#b88b62' : stone, base[i], base[j], rim[j],
      ...(gable ? [peak[i]] : []), rim[i]);
    if (span < 7) continue;
    line(0.75, at(0, 2), at(1, 2));
    line(1.25, at(0, eave - 2), at(1, eave - 2));
    if (!inn && !striped) {
      for (let row = 1; row < eave / 4; row++) {
        const z = row * 4;
        for (let k = 0; k < 7; k++) {
          if ((row * 13 + k * 7) % 5 > 1) continue;
          const t = (k + (row % 2) * 0.47) / 7;
          line(0.38, at(t, z - 3), at(t, z), at(Math.min(1, t + 0.13), z));
        }
      }
    }
    const arch = (t: number, r: number, bottom: number, top: number) =>
      face(ink, at(t - r, bottom), at(t - r, top - 3), at(t, top), at(t + r, top - 3), at(t + r, bottom));
    if (gable) {
      arch(0.5, 0.05, eave + 1, eave + 9);
      if (inn) {
        line(1.7, at(0, eave), at(0.5, rise), at(1, eave));
        line(1.4, at(0, 2), at(1, eave), at(0, eave), at(1, 2));
      }
    }
    if (warehouse && (gable || i === 2)) {
      face('#875939', at(0.27, 0), at(0.73, 0), at(0.73, 17), at(0.27, 17));
      line(1.4, at(0.27, 0), at(0.73, 17), at(0.27, 17), at(0.73, 0));
      line(1, at(0.5, 0), at(0.5, 17));
    } else {
      const bays = gable ? 3 : 5;
      for (let k = 0; k < bays; k++) {
        const t = (k + 0.5) / bays;
        const door = k === (bays - 1) / 2 && (i === 2 || gable || market);
        const sill = door ? 0 : church ? 5 : 7;
        const lintel = door || church ? eave - 5 : eave - 8;
        arch(t, (door ? 0.29 : 0.13) / bays, sill, lintel);
        if (!door) line(0.85, at(t - 0.22 / bays, sill - 1), at(t + 0.22 / bays, sill - 1));
        if (inn && !gable) {
          const side = k < 2 ? 1 : -1;
          line(1.1, at(t + side * 0.47 / bays, eave - 2), at(t, lintel + 1),
            at(t - side * 0.47 / bays, eave - 2));
        }
        if (inn || church) line(1.35, at(k / bays, 0), at(k / bays, eave - 1));
      }
    }
    if (striped && !gable) {
      for (let k = 0; k < 7; k++) {
        const l = 0.06 + 0.88 * k / 7, r = 0.06 + 0.88 * (k + 1) / 7;
        face(k % 2 ? '#ffe4aa' : tile, at(l, 15), at(r, 15), at(r, 11, 10), at(l, 11, 10));
        if (k % 3 === 0) line(1.3, at(l, 11, 10), at(l, 0, 10));
      }
    }
    if (inn && !gable) {
      line(1.6, at(0.8, 23), at(0.8, 23, 11), at(0.8, 19, 11));
      face('#e5ac47', at(0.74, 20, 10), at(0.86, 20, 10), at(0.86, 13, 10), at(0.74, 13, 10));
    }
  }

  // Cull the far slope when the pitch of the roof hides it.
  for (const i of church ? [1, 3] : [0, 2]) {
    const j = next(i);
    const a = rim[i], b = rim[j], p = peak[i], q = peak[j];
    if ((b[0] - a[0]) * (p[1] - a[1]) <= (b[1] - a[1]) * (p[0] - a[0])) continue;
    face(a[0] + b[0] + a[1] + b[1] < -2 * vertical * eave ? light : roof, a, b, q, p);
    const tileAt = (t: number, h: number): Point => [
      a[0] + (b[0] - a[0]) * t + (p[0] - a[0]) * h,
      a[1] + (b[1] - a[1]) * t + (p[1] - a[1]) * h,
    ];
    for (let k = 1; k <= 4; k++) {
      line(0.53, tileAt(0, k / 5), tileAt(1, k / 5));
      for (let n = 0; n < 7; n++) {
        const t = (n + (k % 2 ? 0.25 : 0.75)) / 7;
        line(0.36, tileAt(t, k / 5), tileAt(t, (k + 1) / 5));
      }
    }
  }

  // A square lantern straddles the ridge. Project the dials and spire
  // from its four corners so they turn with the surveyed frontage.
  if (clock || church) {
    const r = clock ? 11 : 9, top = rise + (clock ? 21 : 17);
    const centre = church ? 24 : 0;
    const tower = corners.map(([x, y]) => point(x * r, centre + y * r, top));
    for (let i = 0; i < 4; i++) {
      const j = next(i);
      if (tower[i][0] <= tower[j][0]) continue;
      const [x, y] = corners[i], [u, v] = corners[j];
      const at = (t: number, z: number) => point(r * (x + t * (u - x)), centre + r * (y + t * (v - y)), z);
      const foot = (t: number) => at(t, rise - (rise - eave) * r *
        Math.abs(church ? x + t * (u - x) : y + t * (v - y)) / (church ? w : d));
      face(i < 2 ? '#b88b62' : stone, foot(0), foot(0.5), foot(1), tower[j], tower[i]);
      line(1.3, at(0, top - 2), at(1, top - 2));
      if (tower[i][0] - tower[j][0] < 5) continue;
      if (clock) {
        line(0.9, at(0, top - 18), at(1, top - 18));
        for (const t of [0.26, 0.5, 0.74]) line(1.7, at(t, top - 3), at(t, top - 5));
        face('#e5ad40', ...Array.from({ length: 16 }, (_, k) => {
          const a = k * Math.PI / 8;
          return at(0.5 + 0.32 * Math.cos(a), top - 11 + 5.3 * Math.sin(a));
        }));
        line(1.2, at(0.5, top - 7), at(0.5, top - 11), at(0.31, top - 13));
      } else {
        for (const t of [0.34, 0.66]) line(2.4, at(t, top - 5), at(t, top - 13));
      }
    }
    const tip = point(0, centre, top + (church ? 24 : 15));
    for (let i = 0; i < 4; i++) {
      const a = tower[i], b = tower[next(i)];
      if ((b[0] - a[0]) * (tip[1] - a[1]) > (b[1] - a[1]) * (tip[0] - a[0]))
        face(i < 2 ? light : slate, a, b, tip);
    }
    line(1.2, tip, point(0, centre, top + (church ? 29 : 20)));
  }
  if (inn || workshop) {
    for (const x of workshop ? [-24, 24] : [-24]) {
      const [cx, cy] = point(x, 0, rise);
      const flue = (dx: number, z: number): Point => [cx + dx, cy - z * vertical];
      face(stone, flue(-3, 0), flue(3, 0), flue(3, 11), flue(-3, 11));
      line(2, flue(-4, 11), flue(4, 11));
    }
  }
  return { marks, footprint: [2 * w + 4, 2 * d + (striped ? 22 : 4)] };
}
