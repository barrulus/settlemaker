import { regionalCap } from './medieval-roofs.js';
import type { RenderTheme } from './render-theme.js';
import type { Mark } from './medieval-landmarks.js';

type Point = [number, number];

/** Survey axes rotate on the ground. Roofs, masonry courses and parapets
 * share the same elevation axis as the surrounding streets. */
export function estateMarks(id: string, angle: number, theme: RenderTheme, region = 'temperate', lift?: number): Mark[] {
  const marks: Mark[] = [];
  const { smStone: stone, smInk: ink, landmarkFill: slate, buildingFill: tile } = theme;
  const desert = region === 'desert',
    snow = region === 'tundra';
  const coastal = region === 'coastal',
    tropical = region === 'tropical';
  const sun = '#f0d398',
    shade = '#98704c',
    lead = '#746e60';
  // Baths have no assigned street entrance. Present the nearer arcade
  // on the square lot, with enough of a return to show the depth.
  if (lift === undefined && id.endsWith('bathhouse')) {
    angle -= Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
    if (Math.abs(angle) < 0.27) angle = angle < 0 ? -0.27 : 0.27;
  }
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const vertical = lift ?? 1;
  const point = (x: number, y: number, z = 0): Point => [x * c - y * s, x * s + y * c - z * vertical];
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
    if (desert) {
      block(x, y, w, d, 2, sun, 'plain', z);
      block(x, y, w - 2, d - 2, 1, shade, 'plain', z + 2);
      return;
    }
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
      if (lift !== undefined) {
        const [a, b] = rim[i];
        if ((rim[j][0] - a) * (ridge[i][1] - b) <= (rim[j][1] - b) * (ridge[i][0] - a)) continue;
      }
      const light = rim[i][0] + rim[j][0] + rim[i][1] + rim[j][1] < 2 * (point(x, y, z)[0] + point(x, y, z)[1]);
      face(
        tropical ? (light ? '#dba952' : tile) : red ? (light ? '#ca8050' : tile) : light ? lead : slate,
        rim[i],
        rim[j],
        ridge[j],
        ridge[i],
      );
      const mix = (p: Point, q: Point, t: number): Point => [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])];
      const at = (u: number, v: number) => mix(mix(rim[i], rim[j], u), mix(ridge[i], ridge[j], u), v);
      if (snow) {
        paint(
          light ? '#f4ecd5' : '#cfdbda',
          0.38,
          at(0, 0.33),
          at(0.26, 0.15),
          at(0.54, 0.29),
          at(0.82, 0.19),
          at(1, 0.33),
          ridge[j],
          ridge[i],
        );
        continue;
      }
      if (tropical || coastal) {
        const n = Math.max(4, Math.round(Math.hypot(rim[i][0] - rim[j][0], rim[i][1] - rim[j][1]) / 2));
        for (let k = 1; k < n; k++) pen(at(k / n, 0), at(k / n, tropical ? 0.35 + (k % 3) * 0.1 : 1));
        if (tropical) {
          paint(tile, 0.65, at(0, 0.48), at(0.5, 0.36), at(1, 0.48), ridge[j], ridge[i]);
          pen(at(0, 0.62), at(1, 0.62));
        } else pen(at(0, 0.48), at(1, 0.48));
        continue;
      }
      for (let k = 1; k <= 4; k++) pen(mix(rim[i], ridge[i], k / 5), mix(rim[j], ridge[j], k / 5));
    }
  }
  function turret(x: number, y: number, r: number, h: number, spire: boolean) {
    const [a, b] = point(x, y);
    const at = (u: number, z: number): Point => [a + r * u, b - z * vertical];
    const ring = (z: number) =>
      Array.from({ length: 10 }, (_, i) => at(Math.cos((i * Math.PI) / 5), z - r * 0.57 * Math.sin((i * Math.PI) / 5) / vertical));
    const low = ring(0),
      high = ring(h);
    face(stone, ...low.slice(0, 6), high[5], high[0]);
    face(shade, low[0], low[1], low[2], high[2], high[0]);
    for (const z of [2, h - 1]) pen(...ring(z).slice(0, 6));
    for (const u of [-0.52, 0.18, 0.69]) paint('none', 0.92, at(u, h - 4), at(u, h - 6.7));
    face(spire ? slate : shade, ...high);
    if (spire) {
      if (crown(x, y, h, r * 1.08, r * 1.96)) return;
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
  // Place a lantern or dome directly on its drum. Broad terraces and
  // steeply pitched roofs use different heights for the same building.
  function crown(x: number, y: number, z: number, radius: number, rise: number) {
    const [a, b] = point(x, y, z);
    const cap = regionalCap(region, theme, a, b, radius, rise * vertical);
    marks.push(...cap);
    return cap.length > 0;
  }
  const queue: { depth: number; draw: () => void }[] = [];
  const add = (x: number, y: number, draw: () => void) => queue.push({ depth: point(x, y)[1], draw });
  const temple = id.includes('temple');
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
        if (crown(x, 0, 25, r, r * 1.36)) return;
        const dome = (u: number, h: number): Point => [a + u * r, b - h * r * (h > 0 ? vertical : 1)];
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
    if (lift === undefined || c > 0) add(0, 30, () => {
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
    if (desert) {
      block(0, -2, 41, 42, 7, sun, 'temple', 31);
      crown(0, -2, 38, 23, 30);
    } else {
      block(0, -2, 19, 22, 9, sun, 'temple', 45);
      if (!crown(0, -2, 54, 14, 14)) roof(0, -2, 24, 27, 54, 14, true);
    }
    paint('none', 1.3, point(0, -2, 68), point(0, -2, 74));
    face('#dbac4d', point(0, -2, 74), point(3, -2, 77), point(0, -2, 81), point(-3, -2, 77));
    return marks;
  }
  // The range of rooms faces the central court. The open end always
  // faces the positive y axis, where the planner brings in the road.
  function wing(x: number, y: number, w: number, d: number, h = 9) {
    add(x, y, () => {
      block(x, y, w, d, h, stone, 'hall');
      roof(x, y, w + 2, d + 2, h, 6, true);
    });
  }
  if (id === 'sm-monastery' || id === 'sm-caravanserai' || id === 'sm-trading-post') {
    const abbey = id === 'sm-monastery',
      market = id === 'sm-trading-post';
    face('#b39258', point(-42, -42), point(42, -42), point(42, 42), point(-42, 42));
    paint('#e5c389', 0.4, point(-5, -24), point(5, -24), point(6, 43), point(-6, 43));
    wing(0, -32, 81, 17, abbey ? 18 : 12);
    for (const side of [-1, 1]) {
      wing(33 * side, 0, 15, 45);
      if (!market) wing(25 * side, 32, 31, 16);
      if (market) {
        for (const y of [-13, 3, 19, 35]) {
          const x = 15 * side;
          add(x, y, () => {
            block(x, y, 9, 8, 4, stone);
            roof(x, y, 12, 10, 4, 5, y > 0);
          });
        }
      }
    }
    if (abbey) {
      add(0, -19, () => {
        block(0, -19, 17, 15, 28, sun, 'temple');
        if (!crown(0, -19, 28, 12, 20)) roof(0, -19, 20, 20, 28, 20);
        paint('none', 1.5, point(0, -19, 48), point(0, -19, 56));
        const [a, b] = point(0, -19, 53);
        paint('none', 1.5, [a - 3, b], [a + 3, b]);
      });
    } else if (!market) {
      add(0, 0, () => {
        block(0, 0, 13, 13, 3, sun);
        block(0, 0, 9, 9, 1, theme.water ?? slate, 'plain', 3);
      });
      for (const x of [-9, 9]) add(x, 36, () => turret(x, 36, 5, 14, true));
    }
    for (const item of queue.sort((a, b) => a.depth - b.depth)) item.draw();
    return marks;
  }
  // Both a single reserved lot and a full compound need their own enclosure.
  // Keep the gate on local +y even when the access road is behind the hall.
  const palace = id.includes('palace');
  const compact = id.endsWith('keep') || id.endsWith('hall');
  const halfW = compact ? (palace ? 42 : 36) : 43;
  const halfD = compact ? (palace ? 30 : 34) : 43;
  const height = palace ? 7 : 9;
  const gate = 9;
  face('#b39258', point(-halfW, -halfD), point(halfW, -halfD), point(halfW, halfD), point(-halfW, halfD));
  paint('#e5c389', 0.4, point(-4, 10), point(4, 10), point(5, halfD + 3), point(-5, halfD + 3));

  // Sort entire runs by their outward normal. Sorting by midpoint alone
  // can put opposite halves of the gate on different sides of the keep.
  function curtain(near: boolean) {
    if (c < 0 === near) block(0, -halfD, halfW * 2, 4, height, sun, 'wall');
    for (const side of [-1, 1]) {
      if (s * side > 0 === near) block(side * halfW, 0, 4, halfD * 2, height, sun, 'wall');
    }
    if (c >= 0 !== near) return;
    for (const side of [-1, 1]) {
      block((side * (halfW + gate)) / 2, halfD, halfW - gate, 4, height, sun, 'wall');
    }
    block(0, halfD, gate * 2, 5, 4, sun, 'wall', 7);
    // At a side-on entrance the nearer tower can hide the far spire.
    for (const side of s < 0 ? [1, -1] : [-1, 1]) turret(side * gate, halfD, 4.5, 13, true);
  }
  curtain(false);
  if (palace && !compact) {
    // The two galleries flank an open forecourt. The larger court also
    // has a rear range. All three roofs sit inside the stone wall walk.
    const court = id.endsWith('court');
    if (court) wing(0, -30, 68, 9);
    for (const side of [-1, 1]) wing(side * 31, 0, 9, court ? 49 : 32);
  }
  const w = palace ? 43 : 39,
    d = palace ? 23 : 32;
  add(0, 0, () => {
    block(0, 0, w, d, palace ? 16 : 19, shade, palace ? 'hall' : 'keep');
    if (desert) {
      const r = palace ? 12 : 10;
      block(0, 0, 2 * r, 2 * r, 5, sun, 'temple', palace ? 16 : 19);
      crown(0, 0, palace ? 21 : 24, r, palace ? 17 : 14);
    } else if (palace) {
      roof(0, 0, w + 2, d + 2, 16, 9);
      block(0, 0, 13, 12, 7, sun, 'hall', 22);
      if (!crown(0, 0, 29, 8, 10)) roof(0, 0, 15, 14, 29, 7, true);
    } else {
      block(0, 0, 23, 17, 5, stone, 'hall', 19);
      roof(0, 0, 25, 19, 24, 7);
    }
    const [u, v] = point(0, 0, desert ? 38 : palace ? (region === 'temperate' ? 36 : 39) : 31);
    paint('none', 0.92, [u, v], [u, v - 12]);
    face(tile, [u, v - 12], [u + 6, v - 10], [u + 10, v - 11], [u + 8, v - 7], [u + 10, v - 5], [u, v - 7]);
  });
  for (const x of [-w / 2, w / 2])
    for (const y of [-d / 2, d / 2]) {
      add(x, y, () => turret(x, y, 4.1, palace ? 19 : 23, palace || snow || tropical));
    }
  for (const item of queue.sort((a, b) => a.depth - b.depth)) item.draw();
  curtain(true);
  // Cap both wall ends with the same drum so the parapet never crosses
  // the roof or battlements of a corner tower.
  for (const x of [-halfW, halfW])
    for (const y of [-halfD, halfD]) turret(x, y, 5.7, 14, palace || (y < 0 && (coastal || tropical || snow)));
  return marks;
}
