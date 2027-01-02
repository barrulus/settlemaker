import { projectedLandmark } from './projected-landmarks.js';
import { landmarkMarks, landmarkSlots } from './medieval-landmarks.js';
import { blend, cssHex, type RenderTheme } from './render-theme.js';

type Point = [number, number];
const tone = (paint: string, to: number, amount: number) =>
  /^#[\da-f]{6}$/i.test(paint) ? cssHex(blend(parseInt(paint.slice(1), 16), to, amount)) : paint;
const round = (v: number) => Math.round(v * 100) / 100;
const xy = ([x, y]: Point) => `${round(x)},${round(y)}`;
const between = (a: Point, b: Point, t: number): Point => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];

/** Bow each pen pass slightly, keeping the surveyed endpoints fixed. */
export function inkLine(a: Point, b: Point, wobble: number, pitch: number, seed: number, move = true) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  const count = Math.max(1, Math.min(512, Math.ceil(length / pitch)));
  const amplitude = Math.min(wobble, length * 0.09) / (length || 1);
  const point = (t: number, jitter: number) => {
    const [x, y] = between(a, b, t);
    const sample = Math.sin(seed + t * count * 13.57) * 973.42;
    const offset = (2 * (sample - Math.floor(sample)) - 1) * amplitude * jitter;
    return xy([x - dy * offset, y + dx * offset]);
  };
  let d = move ? 'M' + xy(a) : '';
  for (let i = 1; i <= count; i++) {
    d += 'Q' + point((i - 0.5) / count, 1.5) + ' ' + point(i / count, i === count ? 0 : 0.65);
  }
  return d;
}

/** A two-unit tree shared by orchard stamps, garden glyphs and SVG exports.
 * Keep the bottom third open so the forks and spreading roots stay legible. */
export function medievalTree(seed: number, leaf: string, pine: boolean, species = '') {
  const layers: { d: string; fill: string; width: number; tone: number }[] = [];
  const dark = tone(leaf, 0x1c1b09, 0.68);
  const paint = (d: string, fill: string, width = 0, tone = 0) => layers.push({ d, fill, width, tone });
  paint('M-.51,.91Q-.34,.78 .12,.8T.55,.94Q.04,1 -.51,.91Z', dark);
  if (/palm|tree-fern/.test(species)) {
    paint('M-.19,.92Q.07,.34 -.07,-.44L.08,-.44Q.2,.25 .05,.92Z', '#a17849', 0.055);
    paint('M-.09,.72L.07,.67M-.04,.47L.09,.43M-.02,.25L.09,.22', dark, 0.03);
    for (let i = 0; i < 9; i++) {
      const a = (i + seed * 0.071) * 2 * Math.PI / 9;
      const at = (r: number, t: number): Point => [
        r * Math.cos(a) - t * Math.sin(a), -0.49 + 0.51 * (r * Math.sin(a) + t * Math.cos(a)) + r * r * 0.24,
      ];
      const blade = [[0, 0], [0.47, -0.22], [0.71, -0.17], [0.59, -0.07], [0.96, 0],
        [0.64, 0.19], [0.42, 0.09], [0.48, 0.22]].map(([r, t]) => xy(at(r, t)));
      paint('M' + blade.join('L') + 'Z', tone(leaf, 0xc2b352, 0.1 + 0.13 * (i % 4)), 0.042);
    }
    return layers;
  }
  paint('M-.3,.94L-.1,.78L-.07,.51L-.49,.05L-.4,.01L-.08,.3L-.12,-.13L.06,-.14L.08,.31L.41,.04L.45,.13L.11,.53L.12,.8L.29,.92L.04,.88L-.12,.96L-.1,.87Z', '#976437', 0.037);
  paint('M-.06,.81L-.03,.44L.01,.51L-.03,.8Z', '#e6b369');
  const level = (Math.abs(seed) % 7) * 0.026;
  const crown = (d: string, value: number, width: number) =>
    paint(d, tone(dark, 0xd6c15d, value + level), width, value + level);
  if (/acacia|windswept|windthorn/.test(species)) {
    const lean = species.includes('acacia') ? 0 : 0.1;
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.41 + lean, y = -0.25 - (i === 1 ? 0.29 : i * 0.08);
      const p = (u: number, v: number) => xy([x + u, y + v]);
      crown('M' + p(-0.47, 0) + 'Q' + p(-0.43, -0.37) + ' ' + p(-0.16, -0.23)
        + 'Q' + p(0.1, -0.53) + ' ' + p(0.47, -0.04) + 'Q' + p(0.23, 0.24) + ' ' + p(-0.47, 0) + 'Z',
        0.14 + 0.15 * i, 0.03);
    }
  } else if (pine) {
    for (let i = 0; i < 3; i++) {
      const w = 0.69 - i * 0.135, y = 0.41 - 0.32 * i;
      const p = (u: number, v: number) => xy([w * u, y + v]);
      crown('M' + p(0, -0.7) + 'Q' + p(-0.38,-0.26) + ' ' + p(-1,0)
        + 'L' + p(-0.51,-0.06) + ' ' + p(-0.58,0.04) + ' ' + p(0,-0.08)
        + ' ' + p(0.58,0.06) + ' ' + p(0.51,-0.07) + ' ' + p(1,0)
        + 'Q' + p(0.44,-0.22) + ' ' + p(0,-0.7) + 'Z', 0.14+i*0.1, 0.031);
      if (species.includes('treeline')) paint('M'+p(0,-0.7)+'L'+p(0.68,-0.18)+' '+p(0,-0.33)+' '+p(-0.61,-0.16)+'Z', '#ece7d8');
      else crown('M'+p(0,-0.59)+'L'+p(-0.62,-0.11)+' '+p(-0.08,-0.27)+'Z', 0.62, 0);
    }
  } else {
    let state = seed;
    const random = () => ((state = Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
    function tuft(x: number, y: number, w: number, h: number, count: number, value: number, weight: number) {
      const at = (i: number, r: number) => xy([x + Math.cos(i*2*Math.PI/count)*w*r, y + Math.sin(i*2*Math.PI/count)*h*r]);
      let d = 'M'+at(0,0.82);
      for (let i=0; i<count; i++) d += 'Q'+at(i+0.5,1.02+random()*0.26)+' '+at(i+1,i===count-1 ? 0.82 : 0.74+random()*0.14);
      crown(d+'Z',value,weight);
    }
    tuft(0,-0.25,0.82,0.67,15,0.03,0.038);
    for (const [x,y,r] of [[0.43,-0.08,0.33],[-0.45,-0.07,0.32],[0,-0.04,0.29],[0.27,-0.44,0.36],[-0.35,-0.42,0.37],[-0.06,-0.64,0.3]]) {
      const t = 0.21 - x*0.19 - y*0.28 + random()*0.09;
      tuft(x,y,r,r,8,t,0);
      tuft(x-0.06,y-0.07,r*0.56,r*0.48,5,t+0.22,0);
    }
  }
  return layers;
}

const residences = /^sm-(service-wing|market-booth|house(-large)?(-tiled)?|longhouse|hut(-mud|-straw)?|city-(corner|row-house-[ab]|tenement|shop-house))$/;
export function isTownhouse(slot: string) {
  return /^sm-city-(row-house-[ab]|shop-house|tenement)(?:--|$)/.test(slot);
}

export function hasMedievalBuilding(slot: string) {
  const id = slot.split('--')[0];
  return residences.test(id) || landmarkSlots.test(id);
}

/** Parallel projection. Buildings rotate on the ground, but all
 * uprights point to page north. Convert that vector back to the local ink
 * rectangle, compensating for the renderer's subsequent rotation and stretch. */
export function medievalBuilding(
  slot: string, bounds: readonly number[], variant: number, theme: RenderTheme, angle = 0, stretch = 1,
  region = slot.split('--')[1], party?: { left: boolean; right: boolean },
  // Projected height in ground units. Omit to retain the fitted atlas drawing.
  lift?: number,
) {
  if (!hasMedievalBuilding(slot)) return;
  const id = slot.split('--')[0];
  const civic = landmarkSlots.test(id);
  const townhouse = isTownhouse(id);
  const ink = theme.smInk, plaster = theme.smStone;
  const n = (variant + id.length) % 5;
  const slate = lift !== undefined && region === 'temperate' && (n === 0 || n === 4);
  const roof = slate ? tone(theme.landmarkFill, n === 0 ? 0x6f7578 : 0x524744, 0.7)
    : region && region !== 'temperate'
    ? tone(theme.buildingFill, [0x563218, 0xffdc78, 0x461f0c, 0xb5692b, 0x4e3020][n], 0.24)
    : tone(theme.buildingFill, [0x572716, 0xffb057, 0x632015, 0x913d25, 0x713e23][n], 0.36);
  const sun = tone(roof, 0xffc875, 0.24), shade = tone(roof, 0x28140d, 0.31);
  const [left, top, right, bottom] = bounds;
  const width = right - left, height = (bottom - top) * stretch;
  const s = Math.sin(angle), c = Math.cos(angle);
  const strokes: { d: string; fill: string; width: number; stroke?: string }[] = [];
  let silhouette = '';
  let seed = 5.7 * n + angle * 17;
  const pen = (d: string, weight: number, fill = 'none', stroke?: string) =>
    strokes.push({ d, fill, stroke, width: round(weight * (1 + 0.08 * Math.sin(seed += 2.17))) });

  function wing(x: number, y: number, w: number, h: number) {
    const unit = Math.min(w, h);
    const booth = id === 'sm-market-booth';
    const terrace = !booth && region === 'desert';
    const coastal = !booth && region === 'coastal';
    const thatch = !booth && region === 'tropical';
    const snow = !booth && region === 'tundra';
    const fittedRise = townhouse ? Math.min(w * 0.59, h * 0.43) * (snow ? 1.12 : terrace ? 0.73 : 1)
      : unit * (booth ? 0.5 : (snow ? 0.44 : coastal ? 0.4 : 0.34) + n * 0.016);
    // In an oblique view the footprint stays on the lot. Let the peak
    // overlap the street behind it instead of shrinking the ground floor.
    const rise = fittedRise * (lift ?? 1);
    const inset = lift === undefined ? rise : 0;
    const eave = rise * (terrace ? 1 : snow ? 0.54 : 0.66);
    // Local +y is the surveyed street. A terrace shares a ridge along
    // the road even on plots much deeper than they are wide. Reserve room
    // for the projection at the ends of a run, never at a party wall.
    const horizontal = townhouse || w >= h;
    const margin = (w * 0.07 + Math.abs(s) * inset) / 2;
    const leftInset = party?.left ? 0 : margin;
    const rightInset = party?.right ? 0 : margin;
    x += (leftInset - rightInset) / 2;
    const a = (w - leftInset - rightInset) / 2;
    const b = (h * 0.93 - Math.abs(c) * inset) / 2;
    const point = (u: number, v: number, z: number): Point => [
      x + (horizontal ? u : -v) * a + (inset / 2 - z) * s,
      (y + (horizontal ? v : u) * b + (inset / 2 - z) * c) / stretch,
    ];
    const line = (p: Point, q: Point, move = true) => inkLine(p, q, unit * 0.006, unit * 0.39, seed += 3.8, move);
    function polygon(points: Point[], fill: string, weight = 0.016) {
      const d = points.map((p, i) => line(p, points[(i + 1) % points.length], i === 0)).join('') + 'Z';
      pen(d, unit * weight, fill);
      silhouette += d;
    }
    // A wash sits inside a face. It adds neither an outline nor a cast shadow.
    const wash = (points: Point[], fill: string) => pen('M' + points.map(xy).join('L') + 'Z', 0, fill);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const attached = (u: number) => u < 0 ? party?.left : party?.right;
    const base = corners.map(([u, v]) => point(attached(u) ? u : u * 0.94, v * 0.94, 0));
    const edges = corners.map(([u, v]) => point(u, v, eave));
    const ridge = [-1, 1].map(u => point(u * (attached(u) ? 1 : thatch ? 0.63 : coastal ? 0.74 : 1), 0, rise));
    // Clockwise edges running to the left face the viewer. Door and window
    // heights are independent of the bearing of the street.
    const visible = (p: Point, q: Point) => (p[0] - q[0]) * c - (p[1] - q[1]) * stretch * s;
    const spans = base.map((p, i) => visible(p, base[(i + 1) % 4]));
    const front = townhouse ? 2 : spans.indexOf(Math.max(...spans));
    const entry = 0.38 + n * 0.058;
    if (townhouse) {
      // Small stone threshold visible from the lane on oblique streets.
      const step = (u: number, v: number) => point(1 - 2 * (entry + u), v, 0);
      polygon([step(0.16, 0.89), step(-0.16, 0.89), step(-0.16, 1.09), step(0.16, 1.09)],
        tone(plaster, 0xffe4b5, 0.6), 0.015);
    }
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, p = base[i], q = base[j];
      const span = spans[i];
      if (span <= 0) continue;
      const wall = (u: number, z: number): Point => {
        const [px, py] = between(p, q, u);
        return [px - s * z * eave, py - c * z * eave / stretch];
      };
      const shared = i === 1 ? party?.right : i === 3 && party?.left;
      const gable = !terrace && (shared || (!thatch && !coastal)) && i % 2 === 1;
      // Light from the upper left. Shade the plaster by the bearing of the
      // visible wall, so the corner reads even without any cross-hatching.
      const depth = (p[0] - q[0]) * s + (p[1] - q[1]) * stretch * c;
      const exposure = depth / Math.hypot(depth, span);
      const render = tone(plaster, 0x673716, 0.17 - 0.16 * exposure + (gable ? 0.05 : 0));
      polygon([p, q, edges[j], ...(gable ? [ridge[i === 1 ? 1 : 0]] : []), edges[i]], render);
      if (shared) continue;
      if (booth) {
        pen(line(wall(0.07, 0), wall(0.07, 1)) + line(wall(0.93, 0), wall(0.93, 1)), unit * 0.055);
        pen(line(wall(0.05, 0.4), wall(0.96, 0.4)), unit * 0.075);
        continue;
      }
      // Narrow townhouses can have a clear front door even when the
      // projected frontage is shorter than the exposed gable.
      if (townhouse && i === front ? c < 0.2 : span < unit * 0.2) continue;
      if (coastal) {
        polygon([wall(0, 0), wall(1, 0), wall(1, 0.21), wall(0, 0.21)], theme.landmarkFill, 0.012);
        pen(line(wall(0.03, 0.73), wall(0.97, 0.73)), unit * 0.035);
      }
      const street = i === front;
      const timber = tone(render, 0x381d10, 0.72);
      // A broken band of worn plaster near the ground, lit along one jamb.
      if (!coastal && span > unit * 0.42) {
        const foot = [0, 0.24, 0.57, 0.82, 1].map(u => wall(u, 0.12 + 0.04 * Math.sin(n + u * 16)));
        wash([p, q, ...foot.reverse()], tone(render, 0x724426, 0.22));
        const edge = exposure > 0 ? 0.94 : 0.06;
        wash([wall(edge, 0.15), wall(0.5 + (edge - 0.5) * 0.9, 0.15), wall(edge, 0.82)],
          tone(render, 0xffedb8, 0.45));
      }
      if (!gable) {
        wash([edges[i], edges[j], wall(1, 0.79), wall(0, 0.84)], tone(render, 0x452312, 0.38));
      } else {
        const peak = ridge[i === 1 ? 1 : 0];
        wash([edges[i], peak, edges[j], wall(0.5, 1.33)], tone(render, 0x452312, 0.32));
      }
      const post = (u: number) => line(wall(u, 0.08), wall(u, 0.92));
      if (street) {
        if (townhouse) {
          const door = (u: number, z: number) => wall(entry + u, z);
          polygon([door(-0.094, 0), door(-0.094, 0.58), door(0, 0.73), door(0.094, 0.58), door(0.094, 0)], ink, 0.015);
          pen(line(wall(0, 0.74), wall(1, 0.74)) + post(0.04) + post(0.96), unit * 0.016, 'none', timber);
          if (id === 'sm-city-shop-house') {
            const awning = (u: number, v: number) => point(u, v, eave * (0.82 - (v - 1) * 0.7));
            for (let k = 0; k < 5; k++) {
              const l = -0.81 + k * 0.324, r = l + 0.324;
              polygon([awning(l, 0.98), awning(r, 0.98), awning(r, 1.12), awning(l, 1.12)],
                k % 2 ? '#ffe4aa' : roof, 0.012);
            }
          }
        } else pen(line(wall(entry, 0.11), wall(entry, 0.61)), unit * 0.08);
        if (n % 2 && !townhouse) pen(post(0.08) + post(0.92) + post(entry - 0.11) + post(entry + 0.11), unit * 0.012, 'none', timber);
      }
      const rear = townhouse && i === 0;
      if (rear) {
        pen(post(0.05) + post(0.95) + line(wall(0.05, 0.18), wall(0.95, 0.18)), unit * 0.012, 'none', timber);
        if (n % 2) pen(line(wall(0.05, 0.18), wall(0.31, 0.84))
          + line(wall(0.95, 0.18), wall(0.69, 0.84)), unit * 0.012, 'none', timber);
      }
      const windows = street ? [0.18, 0.82] : rear && !(n % 2) ? [0.27, 0.73] : [0.48];
      for (const u of windows) {
        pen(line(wall(u, 0.4), wall(u, 0.63)), unit * 0.038);
        pen(line(wall(u - 0.048, 0.34), wall(u + 0.046, 0.34)), unit * 0.015, 'none', tone(render, 0xffefc1, 0.86));
      }
      if (gable) {
        pen(line(wall(0.5, 1.06), wall(0.5, 1.26)), unit * 0.032);
        if (n % 2) pen(line(wall(0.06, 0.94), wall(0.94, 0.94)), unit * 0.014, 'none', timber);
      }
    }
    if (terrace) {
      // A sunken roof behind a pale parapet, with a shaded stair opening.
      polygon(edges, plaster);
      polygon(corners.map(([u, v]) => point(u * 0.78, v * 0.72, rise)), roof, 0.021);
      for (const side of [-1, 1])
        pen(line(point(-0.77, side * 0.67, rise), point(0.77, side * 0.67, rise)), unit * 0.016);
      if (n % 2) polygon([point(-0.64, -0.5, rise), point(-0.2, -0.5, rise),
        point(-0.2, 0.06, rise), point(-0.64, 0.06, rise)], shade, 0.021);
      return;
    }
    // Each eave corner meets the ridge at the corresponding end. A hip
    // can face the viewer even when the vertical wall below it is hidden.
    const peaks = [ridge[0], ridge[1], ridge[1], ridge[0]];
    for (const i of thatch || coastal ? [1, 3, 0, 2] : [0, 2]) {
      const j = (i + 1) % 4;
      const p = edges[i], q = edges[j], r = peaks[i], t = peaks[j];
      const dx = q[0] - p[0], dy = (q[1] - p[1]) * stretch;
      const area = dx * (r[1] - p[1]) * stretch - dy * (r[0] - p[0]);
      if (area <= 0) continue;
      const hip = r === t;
      if (hip && attached(i === 1 ? 1 : -1)) continue;
      const lit = hip ? dx * (c - s) > dy * (s + c)
        : (p[0] - r[0]) * (s + c) + (p[1] - r[1]) * stretch * (c - s) < 0;
      const pigment = hip ? (lit ? roof : shade) : lit ? sun : visible(p, q) > 0 ? roof : shade;
      const seam = tone(pigment, 0x27130b, 0.32);
      if (hip) {
        polygon([p, q, r], pigment);
        // Leave edge-on slivers in plain wash, clear of the outline.
        if (area < unit * 0.09 * Math.hypot(dx, dy)) continue;
      } else {
        polygon([p, q, t, r], pigment);
      }
      if (booth) {
        for (const f of [0.2, 0.6]) {
          const stripe = [between(p, q, f), between(p, q, f + 0.2), between(r, t, f + 0.2), between(r, t, f)];
          polygon(stripe, '#efd69a', 0.014);
        }
        continue;
      }
      if (thatch) {
        let straw = '';
        const bundles = hip ? 7 : 12;
        for (let j = 1; j < bundles; j++) {
          const a = between(p, q, j / bundles), b = between(r, t, j / bundles);
          straw += line(a, between(a, b, 0.4 + 0.16 * (j % 4)));
        }
        pen(straw, unit * 0.011, 'none', seam);
        pen(line(between(p, r, 0.36), between(q, t, 0.36)), unit * 0.014);
        continue;
      }
      if (coastal) {
        // Hipped pantiles with a shuttered loft dormer.
        const at = (u: number, v: number) => between(between(p, q, u), between(r, t, u), v);
        let ribs = '';
        const tiles = hip ? 5 : 9;
        for (let j = 1; j < tiles; j++) ribs += line(at(j / tiles, 0.06), at(j / tiles, hip ? 0.63 : 0.94));
        pen(ribs, unit * 0.012, 'none', seam);
        if (!townhouse && !hip && visible(p, q) > unit * 0.65) {
          polygon([at(0.36, 0.14), at(0.64, 0.14), at(0.64, 0.52), at(0.5, 0.84), at(0.36, 0.52)], plaster, 0.019);
          pen(line(at(0.33, 0.47), at(0.5, 0.84)) + line(at(0.5, 0.84), at(0.67, 0.47)), unit * 0.037);
          pen(line(at(0.5, 0.24), at(0.5, 0.55)), unit * 0.064);
        }
        continue;
      }
      if (snow) {
        const drift = [0, 0.18, 0.44, 0.61, 0.8, 1].map(f =>
          between(between(p, q, f), between(r, t, f), 0.36 + 0.17 * Math.sin(f * 13 + n)));
        polygon([...drift, t, r], lit ? '#f7edcf' : '#d5d6ca', 0.014);
        continue;
      }
      // Suggest a few overlapping courses in the roof pigment. Leave
      // narrow, foreshortened planes unmarked.
      if (area < unit * 0.15 * Math.hypot(dx, dy)) continue;
      const tile = (u: number, v: number) => between(between(p, q, u), between(r, t, u), v);
      let courses = '';
      for (let k = 1; k <= 3; k++) {
        const v = k / 4;
        const u = 0.08 + ((n * 3 + k * 5 + i) % 9) * 0.08;
        const tint = k === 2 ? 0x311b12 : 0xffdfad;
        wash([tile(u, v), tile(u + 0.19, v), tile(u + 0.19, v + 0.24), tile(u, v + 0.24)],
          tone(pigment, tint, 0.1));
        courses += line(tile(0.03 + u * 0.22, v), tile(0.78 + u * 0.23, v))
          + line(tile(u, v), tile(u, v + 0.23));
      }
      pen(courses, unit * 0.009, 'none', seam);
    }
    // A projecting loft on the street slope gives an edge-on house a
    // readable front. Its return and cap are visible from behind, but
    // the window faces the same direction as the front door.
    if (townhouse && !thatch && (coastal || n % 3 !== 0)) {
      const half = 0.29, depth = 0.82;
      const pitch = rise - eave;
      const face = (u: number, z: number) => point(u, depth, rise - z * pitch);
      const peak = face(0, 0.21), rear = point(0, 0.21, rise - 0.21 * pitch);
      if (c > 0) {
        polygon([face(-half, depth), face(half, depth), face(half, 0.51), peak, face(-half, 0.51)], plaster, 0.018);
        if (c > 0.25) pen(line(face(0, 0.71), face(0, 0.46)), unit * 0.055);
      }
      for (const side of [-1, 1]) {
        const u = side * half, shoulder = face(u, 0.51);
        const valley = point(u, 0.51, rise - 0.51 * pitch);
        if (side * s > 0) polygon([face(u, depth), shoulder, valley], shade, 0.015);
        if (half * a + side * s * 0.3 * pitch > 0)
          polygon([shoulder, peak, rear, valley], snow ? '#e2dbbf' : side < 0 ? sun : shade, 0.017);
      }
    }
    pen(line(ridge[0], ridge[1]), unit * 0.013, 'none', tone(roof, 0x31190e, 0.58));
    if (!thatch && n !== 3 && id !== 'sm-city-corner' && id !== 'sm-service-wing' && !booth) {
      const [x, y] = between(ridge[0], ridge[1], townhouse ? (n % 2 ? 0.18 : 0.82) : n % 2 ? 0.31 : 0.7);
      const size = unit * 0.05;
      const at = (u: number, v: number): Point =>
        [x + size * (c * u + s * v), y + size * (c * v - s * u) / stretch];
      polygon([at(-1, 0.6), at(-1, -1.1), at(1, -1.1), at(1, 0.6)], plaster, 0.014);
      pen(line(at(-1.2, -1.1), at(1.2, -1.1)), unit * 0.027);
    }
  }
  if (civic) {
    // Undo the lot rotation before fitting. Every steeple and mast stands
    // upright, including when the street runs diagonally across the sheet.
    const projection = lift === undefined ? undefined : projectedLandmark(id, theme, angle, region, lift);
    const marks = projection?.marks ?? landmarkMarks(id, theme, variant, angle, region);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const mark of marks) {
      mark.points = mark.points.map(([x, y]) => {
        const u = x * c + y * s, v = y * c - x * s;
        minX = Math.min(minX, u);
        maxX = Math.max(maxX, u);
        minY = Math.min(minY, v);
        maxY = Math.max(maxY, v);
        return [u, v];
      });
    }
    // Projected landmarks are centred on their foundations. A taller spire
    // must never shrink or move its own footprint as the camera descends.
    const [w, h] = projection?.footprint ?? [maxX - minX + 5, maxY - minY + 5];
    const scale = Math.min(width / w, height / h);
    const centreX = projection ? 0 : (minX + maxX) / 2;
    const centreY = projection ? 0 : (minY + maxY) / 2;
    let surface = plaster;
    for (const mark of marks) {
      const points = mark.points.map(([x, y]): Point => [
        width / 2 + (x - centreX) * scale,
        (height / 2 + (y - centreY) * scale) / stretch,
      ]);
      const closed = mark.fill !== 'none';
      if (closed) points.push(points[0]);
      let d = '';
      for (let i = 1; i < points.length; i++) {
        d += inkLine(points[i - 1], points[i], scale * 0.25, scale * 14, seed += 4.1, i === 1);
      }
      if (closed) {
        d += 'Z';
        silhouette += d;
      }
      if (closed) surface = mark.fill;
      const detail = !closed && mark.weight < 0.8;
      pen(d, scale * mark.weight * (closed ? 0.66 : 0.8), mark.fill,
        detail ? tone(surface, 0x2b1409, 0.37) : undefined);
    }
  } else if (id === 'sm-city-corner') {
    // Corner houses share a small inner yard with the other three wings.
    const arms = [[0.5, 0.27, 1, 0.54], [0.27, 0.765, 0.54, 0.47]];
    const depth = ([x, y]: number[]) => x * width * s + y * height * c;
    for (const [x, y, w, h] of arms.sort((a, b) => depth(a) - depth(b))) wing(x * width, y * height, w * width, h * height);
  } else wing(width / 2, height / 2, width, height);
  const kind = id === 'sm-city-corner' ? 'wing' : civic ? 'hall' : 'home';
  const transform = `translate(${left} ${top})`;
  return {
    strokes, silhouette,
    body: `<g data-medieval="${kind}" transform="${transform}" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">`
      + strokes.map(p => `<path d="${p.d}" fill="${p.fill}"${p.stroke ? ` stroke="${p.stroke}"` : ''} stroke-width="${p.width}"/>`).join('') + '</g>',
    sil: `<path transform="${transform}" d="${silhouette}" fill="currentColor"/>`,
  };
}

interface PenStroke {
  d: string;
  width: number;
  fill: string;
  matrix: [number, number, number, number, number, number];
}

/** Ornament in page coordinates. The short side is 720 units at any aspect ratio.
 * Lettering is outlined so a saved map needs no external fonts. */
export function medievalFrame(width: number, height: number, ink: string) {
  const unit = Math.min(width, height) / 720;
  const w = width / unit, h = height / unit;
  const strokes: PenStroke[] = [];
  let matrix: PenStroke['matrix'] = [1, 0, 0, 1, 0, 0];
  const line = (d: string, width = 1, fill = 'none') => strokes.push({ d, width, fill, matrix });
  for (const inset of [5, 8, 11]) {
    const corners: Point[] = [[inset, inset], [w - inset, inset], [w - inset, h - inset], [inset, h - inset]];
    corners.forEach((p, i) => {
      const q = corners[(i + 1) % 4];
      line(inkLine(p, q, 0.64, 8, inset + i), inset === 8 ? 0.5 : 1.14);
      // Broken secondary marks where the nib has caught the paper.
      for (let k = 0; k < 17; k++) {
        const t = (k + 0.35 * Math.cos(i + k * 7 + inset) + 0.36) / 17;
        line(inkLine(between(p, q, t), between(p, q, t + 0.014), 1.2, 3, k), 0.56);
      }
    });
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    matrix = [a, 0, 0, b, a < 0 ? w : 0, b < 0 ? h : 0];
    line('M5 5H32L22 11L18 18L11 22L5 32Z', 1, '#e7c183');
    line('M6 6L18 18M10 10H21Q15 11 16 16Q11 15 10 21ZM11 27Q14 20 22 22Q20 14 27 11', 0.85);
    line('M5 37L8 32L11 37L8 42ZM37 5L32 8L37 11L42 8Z', 0.7, ink);
  }
  matrix = [1, 0, 0, 1, 76, 76];
  for (const r of [32, 29, 23]) line(`M-${r} 0a${r} ${r} 0 1 0 ${2*r} 0a${r} ${r} 0 1 0 -${2*r} 0Z`, r === 32 ? 1.5 : 0.75);
  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI / 16;
    const c = Math.cos(angle), s = Math.sin(angle);
    matrix = [c, s, -s, c, 76, 76];
    line('M0 -29V-32', 0.65);
    if (i % 2 === 1) continue;
    if (i % 4 === 2) line('M-3 -6L0 -25L3 -6', 0.9, '#b28147');
    else {
      const r = i % 8 ? 34 : 41;
      line(`M0 0L-5 -5L0 -${r}L5 -5Z`, 1, '#f6db99');
      line(`M0 0L0 -${r}L5 -5Z`, 0.7, ink);
    }
  }
  matrix = [1, 0, 0, 1, 76, 76];
  line('M-3 0a3 3 0 1 0 6 0a3 3 0 1 0 -6 0Z', 1.2, '#ca873d');
  line('M-5 -43H-1M-3 -43V-54L4 -43V-54M2 -54H6M-5 -54H-3M45 -5H53V-3M47 -5V5M45 5H53V3M47 0H51M3 45Q-4 41 -4 46C-4 49 5 48 4 52Q3 56 -4 53M-57 -5L-53 5L-50 -3L-47 5L-44 -5M-58 -5H-55M-46 -5H-43', 1.8);
  return { unit, strokes };
}

export function medievalFrameSvg(x: number, y: number, width: number, height: number, ink: string) {
  const { unit, strokes } = medievalFrame(width, height, ink);
  return `<g data-medieval="frame" transform="translate(${x} ${y}) scale(${unit})" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">`
    + strokes.map(s => `<path transform="matrix(${s.matrix.join(' ')})" d="${s.d}" fill="${s.fill}" stroke-width="${s.width}"/>`).join('') + '</g>';
}
