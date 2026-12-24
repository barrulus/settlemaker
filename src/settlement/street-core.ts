import type { Block } from './street-plan.js';
import type { Point } from '../types/point.js';

// Width is the common party-wall pitch. The assembly sheet uses 32 x 48
// houses and 48 x 48 tenements and corner wings.
const rows = [
  { homes: 1, depth: 1.5, min: 3.8, max: 7.6 },
  { homes: 1, depth: 1, min: 6.5, max: 11 },
  { homes: 2, depth: 3, min: 3.8, max: 7.6 },
  { homes: 2, depth: 2.5, min: 5.8, max: 7.6 },
  { homes: 2, depth: 2, min: 6.5, max: 10 },
];
const crossRows = [
  // On broad plots a short row can face the cross street at either end.
  { homes: 3, depth: 2, min: 7, max: 11, cross: true },
  { homes: 4, depth: 8 / 3, min: 7, max: 11, cross: true },
  { homes: 5, depth: 10 / 3, min: 7, max: 11, cross: true },
];
const cornerCourt = { homes: 4, depth: 1, min: 13.5, max: 23, court: true };
type Profile = (typeof rows)[number] & { cross?: boolean; court?: boolean };
const profiles: Profile[] = [...rows, ...crossRows, cornerCourt];

function frontage(poly: Point[]) {
  let area = Infinity,
    u = 1,
    v = 0;
  let a = poly.at(-1)!;
  for (const b of poly) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    a = b;
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) continue;
    const c = dx / length,
      s = dy / length;
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const p of poly) {
      const x = p.x * c + p.y * s,
        y = p.y * c - p.x * s;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const w = right - left,
      h = bottom - top;
    if (w * h >= area) continue;
    area = w * h;
    u = w >= h ? c : -s;
    v = w >= h ? s : c;
  }
  return { u, v };
}

// Intersect vertical slices with the finished street edges. Bound each slice
// by the most restrictive point on each edge, including intermediate bends.
function slices(poly: Point[], u: number, v: number) {
  const ring = poly.map((p) => ({ x: p.x * u + p.y * v, y: p.y * u - p.x * v }));
  const left = Math.min(...ring.map((p) => p.x)) + 0.05;
  const width = Math.max(...ring.map((p) => p.x)) - left - 0.05;
  const count = Math.min(64, Math.floor(width));
  if (count < 4) return;
  const step = width / count;
  const top = new Float64Array(count).fill(-Infinity);
  const bottom = new Float64Array(count).fill(Infinity);
  let a = ring.at(-1)!;
  for (const b of ring) {
    const dx = b.x - a.x;
    if (Math.abs(dx) > 1e-8) {
      const slope = (b.y - a.y) / dx;
      const lo = Math.min(a.x, b.x),
        hi = Math.max(a.x, b.x);
      const first = Math.max(0, Math.floor((lo - left) / step));
      const endSlice = Math.min(count, Math.ceil((hi - left) / step));
      for (let i = first; i < endSlice; i++) {
        const start = Math.max(lo, left + step * i),
          end = Math.min(hi, left + step * (i + 1));
        if (start >= end) continue;
        const y0 = a.y + slope * (start - a.x),
          y1 = a.y + slope * (end - a.x);
        if (dx > 0) top[i] = Math.max(top[i], y0, y1);
        else bottom[i] = Math.min(bottom[i], y0, y1);
      }
    }
    a = b;
  }
  return { left, step, top, bottom, count };
}

// Fit rigid, street-facing rows after the roads have bent. The state at
// (column, residents' lots used) stores the best covered area so far.
// A skipped column can absorb a taper or leave a passage. Never change
// household count or consume another street block to make an assembly fit.
export function assembleCore(block: Block) {
  const n = block.lots.length / 8;
  if (n < 2 || n > 40) return;
  if (!block.fortified || block.kind !== 'homes') return;
  const { u, v } = frontage(block.polygon);
  const grid = slices(block.polygon, u, v);
  if (!grid) return;
  const { left, step, top, bottom, count } = grid;
  // A minority of suitable blocks give a courtyard priority over infill.
  const courts = block.seed % 3 === 0;
  const fit = fitRows(n, courts, grid);
  if (!fit) return;
  const { size, stride, form, start } = fit;

  // The leading groups of four are the L-shaped wings, in clockwise order.
  let first = 0,
    last = block.lots.length;
  function house(x: number, y: number, w: number, d: number, turn: number, wing = false) {
    const at = wing ? first : last - 8;
    if (wing) first += 8;
    else last -= 8;
    for (let i = 0; i < 4; i++) {
      const corner = (i + turn) % 4;
      const px = x + (corner === 0 || corner === 3 ? w : 0);
      const py = y + (corner < 2 ? d : 0);
      block.lots[at + i * 2] = px * u - py * v;
      block.lots[at + i * 2 + 1] = px * v + py * u;
    }
  }
  for (let k = size - 1; k > 0;) {
    if (!form[k]) {
      k -= stride;
      continue;
    }
    const i = start[k],
      j = Math.floor(k / stride);
    const { homes, depth, max, court, cross } = profiles[form[k] - 1];
    const low = Math.max(...top.subarray(i, j)),
      high = Math.min(...bottom.subarray(i, j));
    const w = Math.min((j - i) * step, (high - low - 0.1) / depth, max);
    const x = left + ((i + j) * step - w) / 2,
      y = (low + high - w * depth) / 2;
    if (cross) {
      const pitch = (w * depth) / homes;
      for (let m = 0; m < homes; m++) house(x, y + m * pitch, w, pitch, i < count - j ? 1 : 3);
    } else if (court) {
      const half = w / 2,
        wing = half - 0.8; // leave a 1.6 m entrance
      house(x, y, half, half, 0, true);
      house(x + half, y, half, half, 1, true);
      house(x + w - wing, y + half, wing, wing, 2, true);
      house(x, y + half, wing, wing, 3, true);
    } else if (homes === 2) {
      const back = depth === 2.5 ? (block.seed & 1 ? 1 : 1.5) : depth / 2;
      // Deep blocks leave yards behind the houses. Keep both doors
      // close to the street, with shared backs on shallower plots.
      const yard = Math.max(0, (high - low - w * depth) / 2 - 0.65);
      house(x, y - yard, w, w * back, 2);
      house(x, y + w * back + yard, w, w * (depth - back), 0);
    } else {
      const turn = (block.seed + i) & 2;
      house(x, turn ? low + 0.05 : high - w * depth - 0.05, w, w * depth, turn);
    }
    k = i * stride + (k % stride) - homes;
  }
  if (first) block.courtWings = first / 8;
  else delete block.courtWings;
}

function fitRows(
  n: number,
  courts: boolean,
  { count, step, top, bottom }: NonNullable<ReturnType<typeof slices>>,
) {
  const maxSpan = (courts ? cornerCourt.max : 11) + step;
  const stride = n + 1,
    size = stride * (count + 1);
  const score = new Float64Array(size).fill(-Infinity);
  const start = new Uint8Array(size),
    form = new Uint8Array(size);
  score[0] = 0;
  for (let i = 0; i < count; i++) {
    const base = i * stride;
    for (let k = base; k < base + stride; k++) {
      if (score[k] > score[k + stride]) {
        score[k + stride] = score[k];
        form[k + stride] = 0;
      }
    }
    let low = -Infinity,
      high = Infinity;
    for (let j = i + 1; j <= count; j++) {
      low = Math.max(low, top[j - 1]);
      high = Math.min(high, bottom[j - 1]);
      const span = (j - i) * step,
        h = high - low - 0.1;
      if (span > maxSpan || h < 5.7) break;
      if (span < 3.8 || !Number.isFinite(h)) continue;
      const end = i * step <= 3.5 || (count - j) * step <= 3.5;
      const court = span >= cornerCourt.min;
      if (court && !courts) continue;
      const from = court ? profiles.length - 1 : 0;
      const to = court ? profiles.length : end ? profiles.length - 1 : rows.length;
      // A suffix can hold at most two homes per 3.8 m plus the bonus
      // of at most two extra houses facing the far cross street.
      const needed = n - Math.floor(((count - j) * step) / 1.9) - 2;
      for (let p = from; p < to; p++) {
        const { homes, depth, min, max } = profiles[p];
        if (span < min || span >= max + step) continue;
        const w = Math.min(span, h / depth, max);
        if (w < min || span - w >= step) continue;
        // Prefer continuous runs of similar width over a few huge roofs
        // squeezed between very small dwellings.
        const gain = w * w * depth * (court ? 1.16 : 1) - (w < 4.5 ? 12 * homes : 0);
        const offset = (j - i) * stride + homes;
        // No prefix can hold more than two houses per 3.8 m
        // except the row facing the first cross street.
        const limit = base + Math.min(stride - homes, 3 + Math.floor((i * step) / 1.9));
        for (let k = base + Math.max(0, needed - homes); k < limit; k++) {
          const next = score[k] + gain;
          if (next <= score[k + offset]) continue;
          score[k + offset] = next;
          start[k + offset] = i;
          form[k + offset] = p + 1;
        }
      }
    }
  }
  if (Number.isFinite(score[size - 1])) return { size, stride, form, start };
}
