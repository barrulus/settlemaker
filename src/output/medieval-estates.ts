import type { RenderTheme } from './render-theme.js';
import type { Mark } from './medieval-landmarks.js';

type Point = [number, number];

/** Survey axes rotate on the ground. Roofs, masonry courses and parapets
 * share the same elevation axis as the surrounding streets. */
export function estateMarks(id: string, angle: number, theme: RenderTheme): Mark[] {
  const marks: Mark[] = [];
  const { smStone: stone, smInk: ink, landmarkFill: slate, buildingFill: tile } = theme;
  const sun = '#f0d398',
    shade = '#98704c',
    lead = '#746e60';
  // Baths have no assigned street entrance. Present the nearer arcade
  // on the square lot, with enough of a return to show the depth.
  if (id.endsWith('bathhouse')) {
    angle -= Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(angle) < 0.27) angle = angle < 0 ? -0.27 : 0.27;
  }
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const point = (x: number, y: number, z = 0): Point => [x * c - y * s, x * s + y * c - z];
  function paint(fill: string, weight: number, ...points: Point[]) {
    marks.push({ fill, weight, points });
  }
  const face = (fill: string, ...points: Point[]) => paint(fill, 0.82, ...points);
  const pen = (...points: Point[]) => paint('none', 0.36, ...points);

  // Draw the visible sides first. The top edges double as the footprint
  // for the next storey. The front of every site is local +y.
  function block(x: number, y: number, w: number, d: number, h: number, top: string, style = 'plain', base = 0) {
    const corners: Point[] = [
      [x - w / 2, y - d / 2],
      [x + w / 2, y - d / 2],
      [x + w / 2, y + d / 2],
      [x - w / 2, y + d / 2],
    ];
    const rim = corners.map(([a, b]) => point(a, b, base + h));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const span = rim[i][0] - rim[j][0];
      if (span <= 0) continue;
      const [a, b] = corners[i],
        [u, v] = corners[j];
      const at = (t: number, z: number) => point(a + t * (u - a), b + t * (v - b), base + z);
      face(rim[i][1] > rim[j][1] ? shade : stone, at(0, 0), at(1, 0), rim[j], rim[i]);
      if (span < 3 || style === 'plain') continue;
      const wall = style === 'wall',
        temple = style === 'temple';
      const count = Math.max(2, Math.round(Math.hypot(u - a, v - b) / (wall ? 5 : 7)));
      if (!temple) {
        for (let row = 1; row < h / 2.8; row++) {
          const z = row * 2.8;
          pen(at(0, z), at(1, z));
          for (let k = 0; k < count; k++) {
            const t = (k + 0.25 + 0.5 * (row % 2)) / count;
            if (wall || (k + row) % 3 === 0) pen(at(t, z), at(t, z - 2.8));
          }
        }
      }
      if (wall) continue;
      const bay = 1 / count;
      for (let k = 0; k < count; k++) {
        const t = (k + 0.5) * bay;
        if (temple) {
          const r = bay * 0.32;
          face(ink, at(t - r, 1), at(t + r, 1), at(t + r, h - 2), at(t - r, h - 2));
          pen(at(t - r - 0.08 * bay, 0.5), at(t - r - 0.08 * bay, h - 1));
        } else {
          const door = i === 2 && k === Math.floor(count / 2);
          const r = bay * (door ? 0.35 : 0.15),
            z = door ? 0 : h * 0.32;
          paint(ink, 0.5, at(t - r, z), at(t + r, z), at(t + r, h * 0.68), at(t, h * 0.81), at(t - r, h * 0.68));
          pen(at(t - 0.25 * bay, z), at(t + 0.25 * bay, z));
        }
      }
    }
    face(top, ...rim);
    if (style === 'wall' || style === 'keep') {
      for (let i = 0; i < 4; i++) {
        const [a, b] = corners[i],
          [u, v] = corners[(i + 1) % 4];
        const count = Math.round(Math.hypot(u - a, v - b) / 4.7);
        for (let k = 0; k < count; k++) {
          const at = (t: number, z: number) =>
            point(a + ((u - a) * (k + t)) / count, b + ((v - b) * (k + t)) / count, base + h + z);
          paint(sun, 0.56, at(0, 0), at(0, 1.8), at(0.55, 1.8), at(0.55, 0));
        }
      }
    }
  }
  function roof(x: number, y: number, w: number, d: number, z: number, h: number, red = false) {
    const corners: Point[] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];
    const rim = corners.map(([a, b]) => point(x + (a * w) / 2, y + (b * d) / 2, z));
    const ridge = corners.map(([a, b]) =>
      point(x + (a * Math.max(0, w - d)) / 2, y + (b * Math.max(0, d - w)) / 2, z + h),
    );
    const order = [0, 1, 2, 3].sort((i, j) => rim[i][1] + rim[(i + 1) % 4][1] - rim[j][1] - rim[(j + 1) % 4][1]);
    for (const i of order) {
      const j = (i + 1) % 4;
      const light = rim[i][0] + rim[j][0] + rim[i][1] + rim[j][1] < 2 * (point(x, y, z)[0] + point(x, y, z)[1]);
      face(red ? (light ? '#ca8050' : tile) : light ? lead : slate, rim[i], rim[j], ridge[j], ridge[i]);
      const mix = (p: Point, q: Point, t: number): Point => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
      for (let k = 1; k <= 4; k++) pen(mix(rim[i], ridge[i], k / 5), mix(rim[j], ridge[j], k / 5));
    }
  }
  function turret(x: number, y: number, r: number, h: number, spire: boolean) {
    const [a, b] = point(x, y);
    const at = (u: number, z: number): Point => [a + r * u, b - z];
    const ring = (z: number) =>
      Array.from({ length: 10 }, (_, i) => at(Math.cos((i * Math.PI) / 5), z - r * 0.57 * Math.sin((i * Math.PI) / 5)));
    const low = ring(0),
      high = ring(h);
    face(stone, ...low.slice(0, 6), high[5], high[0]);
    face(shade, low[0], low[1], low[2], high[2], high[0]);
    for (const z of [2, h - 1]) pen(...ring(z).slice(0, 6));
    for (const u of [-0.52, 0.18, 0.69]) paint('none', 0.92, at(u, h - 4), at(u, h - 6.7));
    face(spire ? slate : shade, ...high);
    if (spire) {
      const tip = at(0, h + r * 1.96);
      face(slate, ...high.slice(0, 6), tip);
      face(lead, high[5], high[4], high[3], tip);
      pen(tip, high[1]);
      paint('none', 0.78, tip, at(0, h + r * 1.96 + 2));
    } else
      for (let i = 0; i < 10; i++) {
        const [u, v] = high[i];
        paint(sun, 0.48, [u - 0.9, v], [u - 0.9, v - 1.55], [u + 0.9, v - 1.55], [u + 0.9, v]);
      }
  }
  const queue: { depth: number; draw: () => void }[] = [];
  const add = (x: number, y: number, draw: () => void) => queue.push({ depth: point(x, y)[1], draw });
  const palace = id.includes('palace');
  const temple = id.includes('temple');
  const court = /bailey|court|open|sm-fort/.test(id);
  if (id.endsWith('bathhouse')) {
    block(0, 0, 76, 52, 22, stone, 'hall');
    block(0, 0, 78, 54, 2, sun, 'plain', 22);
    // Lead domes over the hot and cold rooms. The ribs run to a vent
    // at the crown and the lower rims follow the projected roof plane.
    for (const [x, r] of [
      [-26, 10],
      [26, 10],
      [0, 18],
    ]) {
      add(x, 0, () => {
        const [a, b] = point(x, 0, 25);
        const dome = (u: number, h: number): Point => [a + u * r, b - h * r];
        const rib = (u: number) => [
          dome(0, 1.2),
          dome(0.53 * u, 1.03),
          dome(0.86 * u, 0.7),
          dome(u, 0.2),
          dome(u, -0.49 * (1 - u * u)),
        ];
        const ribs = [-1, -0.69, -0.17, 0.42, 0.84, 1];
        for (let i = 1; i < ribs.length; i++)
          face(i < 3 ? '#938877' : i < 5 ? lead : slate, ...rib(ribs[i - 1]), ...rib(ribs[i]).reverse());
        block(x, 0, 5, 5, 4, ink, 'plain', 25 + 1.17 * r);
      });
    }
    for (const x of [-29, 29]) {
      add(x, -18, () => {
        block(x, -18, 6, 6, 17, ink, 'plain', 24);
        block(x, -18, 8, 8, 2, ink, 'plain', 41);
        const [a, b] = point(x, -18, 44);
        paint('none', 0.7, [a, b], [a - 1, b - 3], [a + 2, b - 7], [a + 2, b - 10], [a, b - 12]);
      });
    }
    add(0, 30, () => {
      block(0, 30, 22, 11, 17, stone);
      roof(0, 30, 25, 14, 17, 7, true);
      const door = (x: number, h: number) => point(x, 35.5, h);
      face(ink, door(-5, 0), door(-5, 10), door(-3, 13), door(0, 14), door(3, 13), door(5, 10), door(5, 0));
      pen(door(-7, 0), door(-7, 11), door(-4, 15), door(0, 16), door(4, 15), door(7, 11), door(7, 0));
    });
    for (const item of queue.sort((a, b) => a.depth - b.depth)) item.draw();
    return marks;
  }
  if (temple) {
    for (let i = 0; i < 3; i++) block(0, 0, 77 - i * 4, 88 - i * 4, 1.8, sun, 'plain', i * 1.8);
    block(0, -2, 58, 65, 21, stone, 'temple', 5.4);
    block(0, -2, 62, 69, 2, sun, 'plain', 26.4);
    roof(0, -2, 68, 74, 28.4, 19);
    block(0, -2, 19, 22, 9, sun, 'temple', 45);
    roof(0, -2, 24, 27, 54, 14, true);
    paint('none', 1.3, point(0, -2, 68), point(0, -2, 74));
    face('#dbac4d', point(0, -2, 74), point(3, -2, 77), point(0, -2, 81), point(-3, -2, 77));
    return marks;
  }
  if (court) {
    face('#b39258', point(-44, -44), point(44, -44), point(44, 44), point(-44, 44));
    paint('#e5c389', 0.4, point(-4, 10), point(4, 10), point(5, 46), point(-5, 46));
    if (!palace) {
      // The open ground around the keep separates it from all four walls.
      const curtain = (x: number, y: number, w: number, d: number) =>
        add(x, y, () => block(x, y, w, d, 7, sun, 'wall'));
      curtain(0, -43, 86, 4);
      for (const side of [-1, 1]) {
        curtain(side * 43, 0, 4, 86);
        curtain(side * 25, 43, 36, 4);
        add(side * 8, 43, () => turret(side * 8, 43, 4, 11, true));
      }
      add(0, 43, () => block(0, 43, 16, 4, 3, stone, 'wall', 6));
    } else {
      const wing = (x: number, y: number, w: number, d: number) =>
        add(x, y, () => {
          block(x, y, w, d, 10, stone, 'hall');
          roof(x, y, w + 2, d + 2, 10, 6, true);
        });
      wing(0, -36, 78, 14);
      for (const side of [-1, 1]) {
        wing(36 * side, 0, 14, 74);
        if (id.endsWith('court')) wing(25 * side, 37, 29, 12);
      }
    }
    for (const x of [-42, 42])
      for (const y of [-42, 42]) {
        add(x, y, () => turret(x, y, 5.7, palace ? 14 : 12, palace));
      }
  }
  const w = palace ? 43 : 39,
    d = palace ? 23 : 32;
  add(0, 0, () => {
    block(0, 0, w, d, palace ? 16 : 19, shade, palace ? 'hall' : 'keep');
    if (palace) {
      roof(0, 0, w + 2, d + 2, 16, 9);
      block(0, 0, 13, 12, 7, sun, 'hall', 22);
      roof(0, 0, 15, 14, 29, 7, true);
    } else {
      block(0, 0, 23, 17, 5, stone, 'hall', 19);
      roof(0, 0, 25, 19, 24, 7);
    }
    const [u, v] = point(0, 0, palace ? 36 : 31);
    paint('none', 0.92, [u, v], [u, v - 12]);
    face(tile, [u, v - 12], [u + 6, v - 10], [u + 10, v - 11], [u + 8, v - 7], [u + 10, v - 5], [u, v - 7]);
  });
  for (const x of [-w / 2, w / 2])
    for (const y of [-d / 2, d / 2]) {
      add(x, y, () => turret(x, y, 4.1, palace ? 19 : 23, palace));
    }
  for (const item of queue.sort((a, b) => a.depth - b.depth)) item.draw();
  return marks;
}
