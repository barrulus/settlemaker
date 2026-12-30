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

const residences = /^sm-(house(-large)?(-tiled)?|longhouse|hut(-mud|-straw)?|city-(corner|row-house-[ab]|tenement|shop-house))$/;
const halls = /^sm-city-(inn|guildhall|market-hall|workshop|bathhouse|warehouse|chapel|church|cathedral|temple-hall|palace-hall|castle-keep)$/;
export function hasMedievalBuilding(slot: string) {
  const id = slot.split('--')[0];
  return residences.test(id) || halls.test(id);
}

/** Parallel projection. Buildings rotate on the ground, but all
 * uprights point to page north. Convert that vector back to the local ink
 * rectangle, compensating for the renderer's subsequent rotation and stretch. */
export function medievalBuilding(
  slot: string, bounds: readonly number[], variant: number, theme: RenderTheme, angle = 0, stretch = 1,
) {
  if (!hasMedievalBuilding(slot)) return;
  const id = slot.split('--')[0];
  const civic = halls.test(id);
  const ink = theme.smInk, plaster = theme.smStone;
  const n = (variant + id.length) % 5;
  const roof = civic ? theme.landmarkFill : tone(theme.buildingFill, [0x572716, 0xffb057, 0x632015, 0x913d25, 0x713e23][n], 0.36);
  const sun = tone(roof, 0xffc875, 0.24), shade = tone(roof, 0x28140d, 0.31);
  const [left, top, right, bottom] = bounds;
  const width = right - left, height = (bottom - top) * stretch;
  const s = Math.sin(angle), c = Math.cos(angle);
  const strokes: { d: string; fill: string; width: number }[] = [];
  let silhouette = '';
  let seed = 5.7 * n + angle * 17;
  const pen = (d: string, weight: number, fill = 'none') =>
    strokes.push({ d, fill, width: round(weight * (1 + 0.17 * Math.sin(seed += 2.17))) });

  function wing(x: number, y: number, w: number, h: number) {
    const unit = Math.min(w, h);
    const rise = unit * (0.34 + n * 0.016);
    const eave = rise * 0.66;
    const horizontal = w >= h;
    const a = (w * 0.93 - Math.abs(s) * rise) / 2;
    const b = (h * 0.93 - Math.abs(c) * rise) / 2;
    const point = (u: number, v: number, z: number): Point => [
      x + (horizontal ? u : -v) * a + (rise / 2 - z) * s,
      (y + (horizontal ? v : u) * b + (rise / 2 - z) * c) / stretch,
    ];
    const line = (p: Point, q: Point, move = true) => inkLine(p, q, unit * 0.017, unit * 0.3, seed += 3.8, move);
    function polygon(points: Point[], fill: string, weight = civic ? 0.024 : 0.035) {
      const d = points.map((p, i) => line(p, points[(i + 1) % points.length], i === 0)).join('') + 'Z';
      pen(d, unit * weight, fill);
      silhouette += d;
    }
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const base = corners.map(([u, v]) => point(u * 0.94, v * 0.94, 0));
    const edges = corners.map(([u, v]) => point(u, v, eave));
    const ridge = [-1, 1].map(u => point(u, 0, rise));
    // Clockwise edges running to the left face the viewer. Door and window
    // heights are independent of the bearing of the street.
    const visible = (p: Point, q: Point) => (p[0] - q[0]) * c - (p[1] - q[1]) * stretch * s;
    const spans = base.map((p, i) => visible(p, base[(i + 1) % 4]));
    const front = spans.indexOf(Math.max(...spans));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, p = base[i], q = base[j];
      const span = spans[i];
      if (span <= 0) continue;
      const wall = (u: number, z: number): Point => {
        const [px, py] = between(p, q, u);
        return [px - s * z * eave, py - c * z * eave / stretch];
      };
      const gable = i % 2 === 1;
      polygon([p, q, edges[j], ...(gable ? [ridge[i === 1 ? 1 : 0]] : []), edges[i]],
        gable ? tone(plaster, 0x71361a, 0.28) : plaster);
      if (span < unit * 0.2) continue;
      const door = i === front;
      pen(line(wall(0.04, 0.88), wall(0.96, 0.88)), unit * 0.02);
      const post = (u: number) => line(wall(u, 0.08), wall(u, 0.92));
      if (door) {
        const entry = 0.38 + n * 0.058;
        pen(line(wall(entry, 0.11), wall(entry, 0.61)), unit * 0.08);
        if (civic || n % 2) pen(post(0.08) + post(0.92) + post(entry - 0.11) + post(entry + 0.11), unit * 0.017);
      }
      for (const u of !door ? [0.48] : civic ? [0.13, 0.26, 0.74, 0.87] : [0.18, 0.82]) {
        pen(line(wall(u, 0.4), wall(u, 0.63)), unit * 0.046);
        pen(line(wall(u - 0.048, 0.34), wall(u + 0.046, 0.34)), unit * 0.014);
      }
      if (gable) {
        pen(line(wall(0.5, 1.07), wall(0.5, 1.33)), unit * 0.03);
        pen(line(wall(0.24, 0.91), wall(0.47, 1.31)) + line(wall(0.51, 1.31), wall(0.76, 0.91)), unit * 0.014);
      }
      if (!door) {
        let hatch = '';
        for (let k = 0; k < 6; k++) hatch += line(wall(0.13 * k, 0.15), wall(0.13 * k + 0.17, 0.74));
        pen(hatch, unit * 0.012);
      }
    }
    for (const i of [0, 2]) {
      const p = edges[i], q = edges[i + 1], r = ridge[i / 2], t = ridge[1 - i / 2];
      const near = visible(p, q) > 0;
      const outside = (p[0] - r[0]) * (q[1] - p[1]) - (p[1] - r[1]) * (q[0] - p[0]);
      // Cull a back-facing plane when the gable is nearly end-on.
      if (outside <= 0) continue;
      const lit = (p[0] - r[0]) * (s + c) + (p[1] - r[1]) * stretch * (c - s) < 0;
      polygon([p, q, t, r], lit ? sun : near ? roof : shade);
      let hatch = '';
      for (let k = 1; k <= 3; k++) {
        const start = between(p, r, k / 4), end = between(q, t, k / 4);
        hatch += line(between(start, end, 0.04), between(start, end, 0.95));
        for (let j = 0; j < 3; j++) {
          const f = (j + 0.3 + 0.4 * (k % 2)) / 3;
          hatch += line(between(start, end, f), between(between(p, q, f), between(r, t, f), (k + 0.7) / 4));
        }
      }
      pen(hatch, unit * (civic ? 0.006 : 0.009), 'none');
    }
    pen(line(ridge[0], ridge[1]), unit * 0.026);
    if ((n !== 3 || civic) && id !== 'sm-city-corner') {
      const [x, y] = between(ridge[0], ridge[1], civic ? 0.5 : n % 2 ? 0.31 : 0.7);
      const tower = /guildhall|chapel|church|cathedral/.test(id);
      const size = unit * (tower ? 0.097 : 0.05);
      const at = (u: number, v: number): Point =>
        [x + size * (c * u + s * v), y + size * (c * v - s * u) / stretch];
      polygon([at(-1, 0.6), at(-1, -1.1), at(1, -1.1), at(1, 0.6)], plaster, 0.026);
      if (tower) {
        polygon([at(-1.3, -1), at(0, -2.85), at(1.3, -1)], shade, 0.032);
        pen(line(at(0, -0.45), at(0, 0.1)), size * 0.42);
      } else pen(line(at(-1.2, -1.1), at(1.2, -1.1)), unit * 0.045);
    }
  }
  if (id === 'sm-city-corner') {
    const arms = [[0.5, 0.17, 1, 0.34], [0.17, 0.65, 0.34, 0.7]];
    const depth = ([x, y]: number[]) => x * width * s + y * height * c;
    for (const [x, y, w, h] of arms.sort((a, b) => depth(a) - depth(b))) wing(x * width, y * height, w * width, h * height);
  } else wing(width / 2, height / 2, width, height);
  const kind = id === 'sm-city-corner' ? 'wing' : civic ? 'hall' : 'home';
  const transform = `translate(${left} ${top})`;
  return {
    strokes, silhouette,
    body: `<g data-medieval="${kind}" transform="${transform}" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round">`
      + strokes.map(p => `<path d="${p.d}" fill="${p.fill}" stroke-width="${p.width}"/>`).join('') + '</g>',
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
