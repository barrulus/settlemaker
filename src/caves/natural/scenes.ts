import { flagstones } from './fieldstone-building.js';
import type { Biome } from '../../appearance/biomes.js';
import { symbolScale, isBuilding } from '../underground.js';
import type { CaveRenderOptions } from '../render.js';
import { planTrees } from './foliage.js';
import { grain, flora } from './textures.js';
import type { Plan, Building } from './types.js';
import type { Position } from '../plan.js';
import type { Materials } from './materials.js';
import { wallRings, walls, curtain, doorway } from './walls.js';
import {
  group,
  path,
  line,
  stroke,
  box,
  dot,
  place,
  fade,
  use,
  times,
  random,
  light,
  dark,
  mix,
  paint,
  shade,
  pair,
  n,
  ink,
  cream,
} from './svg.js';
import { entryArt, openEntry, westEntry } from './entrances.js';
import { materials, lighting, pattern, surfaces } from './materials.js';
import { planDrawing } from '../plan-art.js';
import { drawings, groups } from './stamps.js';
import { cavernDefs, fieldstoneCavern } from './fieldstone-cavern.js';
import { furnish } from './rooms.js';

const trace = (points: Position[]) => 'M' + points.map((v) => pair(v.x, v.y)).join(' ');
const outline = (rings: Position[][]) => rings.map((r) => trace(r) + 'Z').join('');
const clipped = (id: string, body: string) => group(body, 'clip-path="url(#' + id + ')"');
const clip = (id: string, d: string) =>
  '<clipPath id="' + id + '">' + path(d, 'black', 'clip-rule="evenodd"') + '</clipPath>';
const fill = (d: string, c: string) => path(d, c, 'fill-rule="evenodd"');
const inside = (d: string, w: number) =>
  times(7, (i) => line(d, ink, w * (1 - i * 0.142), 0.057 + i * 0.022));
const both = (draw: (i: number) => string) => draw(-1) + draw(1);
const stamp = (name: string, x: number, y: number, size: number, angle = 0) =>
  use('s-' + name, x, y, size, angle);
const tree = (x: number, y: number, size: number, i: number, rot: number) =>
  shade(x + 0.13 * size, y + 0.12 * size, size * 0.61, size * 0.55) + use('plant' + i, x, y, size, rot);

function grounds(p: Building, m: Materials, floor: string) {
  const { width: w, height: h } = p;
  const r = random(p.seed);
  const wheel = p.mill?.wheel;
  const pathWidth = p.kind === 'castle' ? 4 : 1.7;
  const walk = 'M' + pair(p.entrance.x, p.entrance.y - 1) + 'V' + h;
  return (
    fade(box(0, 0, w, h, paint('noise')), 0.37) +
    times(Math.floor((w + h) * 1.4), (i) => {
      const edge = i % 4;
      const x = edge < 2 ? r() * w : edge === 2 ? r() * w * 0.24 : w - r() * w * 0.24;
      const y = edge >= 2 ? r() * h : edge === 0 ? r() * h * 0.2 : h - r() * h * 0.2;
      const size = (p.kind === 'castle' ? 6.5 : 3.8) * (0.24 + r() * 0.78);
      if (Math.abs(x - p.entrance.x) < pathWidth && y > h * 0.68) return '';
      return tree(x, y, size, i % 3 ? 1 : 0, 360 * r());
    }) +
    (wheel
      ? line('M' + wheel.x + ' 0v' + h, m.stone, 4.7) +
        line('M' + wheel.x + ' 0v' + h, m.water, 4) +
        times(33, () => line('M' + pair(wheel.x - 1.8 + r() * 3.6, h * r()) + 'v1.5', cream, 0.055, 0.54))
      : '') +
    (p.level === 1
      ? line(walk, m.floor, pathWidth + 0.34, 0.6) +
        line(walk, light(m.floor), pathWidth) +
        line(walk, paint('flag'), pathWidth * 0.87, 0.72)
      : '') +
    place(
      0.28,
      0.37,
      fill(floor, dark(m.ground, 0.38)) + line(floor, dark(m.ground, 0.44), p.kind === 'house' ? 1.1 : 2.4),
    )
  );
}

function rockFace(p: Plan, m: Materials) {
  if (p.kind === 'cave' && p.type === 'glacial') return mix(m.water, '#c1e2f7', 0.71);
  if (p.kind === 'cave' && p.type === 'volcanic') return mix(m.stone, '#483740', 0.74);
  return m.stone;
}

function cavern(p: Plan, m: Materials, d: string, lake: string, rings: Position[][], ground: string) {
  const rng = random(p.seed + 11);
  const glacial = p.kind === 'cave' && p.type === 'glacial',
    volcanic = p.kind === 'cave' && p.type === 'volcanic';
  const face = rockFace(p, m);
  const bed = glacial ? light(face, 0.58) : volcanic ? mix(m.floor, '#63504a', 0.51) : light(m.stone, 0.44);

  // Sweep a fractured ledge round the survey, with the light on its north-west face.
  const rockwork = m.fieldstone ? '' : rings
    .map((ring) => {
      const length = ring.length;
      const ledge = ring
        .filter((_, i) => i % 3 === 0)
        .map(({ x, y }, i) => {
          const a = ring[(3 * i + length - 4) % length],
            b = ring[(3 * i + 4) % length];
          const angle = Math.atan2(b.y - a.y, b.x - a.x) - Math.PI / 2;
          const at = (r: number, turn: number) =>
            pair(x + Math.cos(angle + turn) * r, y + Math.sin(angle + turn) * r);
          return {
            foot: at(-0.48, 0),
            lip: at(0.42 + rng() * 0.72, rng() * 0.6 - 0.3),
            back: at(1.65 + rng() * 1.38, rng() * 0.48 - 0.24),
            angle,
          };
        });
      return ledge
        .map(({ foot, lip, back, angle }, i) => {
          const b = ledge[(i + 1) % ledge.length];
          const t = 0.29 + 0.31 * rng() + 0.21 * Math.cos(angle - 0.7);
          const c = mix(dark(face, 0.57), light(face, 0.28), t);
          const poly = (points: string[], col: string) =>
            path('M' + points.join(' ') + 'Z', col, stroke(dark(col, 0.24), 0.052, 0.8));
          return (
            poly([back, b.back, b.lip, lip], dark(c, 0.18)) +
            poly([back, b.lip, lip], c) +
            poly([lip, b.lip, b.foot, foot], dark(c, 0.37)) +
            poly([lip, b.foot, foot], dark(c, 0.5)) +
            line('M' + lip + ' ' + b.lip, light(c, 0.58), 0.082, 0.72) +
            (rng() < 0.54 ? line('M' + lip + ' ' + back, dark(c, 0.56), rng() * 0.085 + 0.035, 0.74) : '')
          );
        })
        .join('');
    })
    .join('');
  // Keep the floor clear. Only the two largest cave chambers have a
  // distinct shelf, and worked seams belong to surveyed ore faces.
  const mine = p.kind === 'mine';
  const faces = mine
    ? p.chambers.filter((c) => c.use === 'Ore face')
    : [...p.chambers].sort((a, b) => b.radius - a.radius).slice(0, 2);
  const rock = mine ? 'ore' : glacial ? 'ice' : volcanic ? 'basalt' : 'limestone';
  const rim = rings.flatMap((ring) =>
    ring.flatMap(({ x, y }, i) => {
      if (ring.length < 10 || (westEntry(p) && x < p.entrance.x + 4 && Math.abs(y - p.entrance.y) < 4))
        return [];
      const a = ring[(i + ring.length - 3) % ring.length];
      const b = ring[(i + 3) % ring.length];
      return [{ x, y, angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI }];
    }),
  );
  const shelves = rim.length
    ? faces.map((c) => {
        const distance = (v: Position) => Math.hypot(c.x - v.x, c.y - v.y);
        return rim.reduce((a, b) => (distance(a) < distance(b) ? a : b));
      })
    : [];
  const edge =
    shelves.map(({ x, y, angle }) => stamp(rock, x, y, 3.8, angle)).join('') +
    rim
      .map(({ x, y }, i) => {
        if (i % 14 || rng() > 0.22) return '';
        return stamp('scree', x, y, 0.71 + rng() * 0.83, 360 * rng());
      })
      .join('');
  const blue = mix(m.water, '#086580', glacial ? 0.75 : 0.42);
  if (m.fieldstone) {
    return fieldstoneCavern(p, rings, face, bed, glacial ? blue : m.water) + group(edge, 'id="formations"');
  }
  const pools = lake
    ? fill(lake, dark(blue, 0.35)) +
      clipped(
        'pool',
        times(7, (i) => line(lake, mix(blue, light(m.water, 0.47), i / 6), 3.85 / (1 + i * 0.86), 0.56)) +
          line(lake, '#fafef4', 0.13) +
          times(470, () =>
            line('M' + pair(rng() * p.width, rng() * p.height) + 'h' + n(0.28 + rng()), cream, 0.075, 0.64),
          ),
      )
    : '';
  return (
    fade(box(0, 0, p.width, p.height, paint('noise')), 0.22) +
    times(5, (i) => line(d, dark(ground), 8 - i * 0.88, 0.18)) +
    rockwork +
    fill(d, bed) +
    clipped('floor', fade(box(0, 0, p.width, p.height, paint('noise')), 0.35) + inside(d, 3.9) + pools) +
    line(d, dark(ground), 0.23) +
    group(edge, 'id="formations"')
  );
}

function battlements(p: Building, m: Materials) {
  if (!p.court) return '';
  const { curtains, centre, outline: yard, walkWidth, innerGate } = p.court;
  const wards = p.court.yards ?? [
    {
      centre,
      outline: yard,
      holes: [],
      route: [p.court.gate, ...(innerGate ? [innerGate] : []), centre, { x: centre.x, y: yard[0].y }],
    },
  ];
  const paving = wards
    .map(({ outline: border, holes, centre: { x, y }, route }, i) => {
      const shape = outline([border, ...holes]);
      const props =
        !p.furnished || p.ruined
          ? ''
          : (i === wards.length - 1
              ? stamp('well', x - 6, y + 3, 4.5)
              : stamp('cart', x - 5, y + 4, 3.52, 17)) +
            times(3, (j) => stamp('crates', x + 6 + j * 2.4, y - 4, 2.45, j * 5)) +
            both((sign) => stamp('standard', x + sign * 3.7, y - 7, 2.87)) +
            times(3, (j) => stamp('training-post', x - 9 + j * 2.8, y - 5, 2.5)) +
            times(2, (j) => tree(x + 7 + j * 3, y + 4, 4.6, j, 43 * j));
      return (
        clip('ward' + i, shape) +
        clipped(
          'ward' + i,
          fill(shape, paint('flag')) + line(trace(route), light(m.floor, 0.48), 3.45, 0.57) + props,
        )
      );
    })
    .join('');
  const walk =
    p.level < 2
      ? ''
      : group(
          wards
            .map(({ outline: border }, i) =>
              clipped(
                'ward' + i,
                line(outline([border]), dark(m.stone), walkWidth * 2 + 0.3) +
                  line(outline([border]), paint('ashlar'), walkWidth * 2),
              ),
            )
            .join(''),
          'id="wall-walk" opacity="' + (p.level === 2 ? 1 : 0.55) + '"',
        );
  return (
    paving +
    walk +
    curtains
      .map(([a, b]) => {
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        return place(
          a.x,
          a.y,
          curtain(m, length, p.seed + Math.floor(a.x * 16 + a.y * 129)),
          1,
          (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI,
        );
      })
      .join('')
  );
}

function machinery(p: Building, m: Materials) {
  if (!p.mill) return '';
  const {
    shaft: { x, y },
    wheel,
  } = p.mill;
  const stones = p.levels === 1 || p.chambers[0].use === 'Stone floor';
  const axle = wheel && p.level === 1 ? line('M' + pair(x, y) + 'H' + wheel.x, dark(m.wood), 0.52) : '';
  const pairOfStones = stones
    ? both((i) => group(stamp('millstone', i * 3.1, 0, 4.16), 'class="millstone"'))
    : '';
  return (
    group(
      axle + place(x, y, pairOfStones + stamp('mill-drive', 0, 0, 3.6), 1, wheel ? 90 : 0),
      'id="mill-drive"',
    ) + (wheel ? group(stamp('waterwheel', wheel.x, wheel.y, 5.35), 'id="waterwheel"') : '')
  );
}
function buildings(p: Building, m: Materials, d: string, rings: Position[][]) {
  const house = p.kind === 'house',
    castle = p.kind === 'castle';
  const sacred = ['cathedral', 'church', 'temple', 'monastery', 'smithy'].includes(p.preset ?? '');
  const timber = house && !sacred && m.biome !== 'desert';
  const w = house ? 0.55 : castle ? 1 : 1.52;
  const base = timber ? 'plank' : house && !sacred ? 'clay' : 'flag';
  const backdrop =
    (house && p.level !== 0) || castle
      ? grounds(p, m, d)
      : fade(box(0, 0, p.width, p.height, paint('noise')), 0.24);
  const wall = walls(p, m, rings, d, w, timber);
  // The cap throws a short shadow from the north-west onto the walkable surface.
  const cast = place(0.21 * w, 0.32 * w, line(d, ink, 0.54 * w, 0.32)) + inside(d, w * 0.95);
  const garden = p.garden
    ? place(
        p.garden.x,
        p.garden.y,
        stamp('well', 0, 0, 3.25) + both((i) => both((j) => tree(i * 3, j * 3, 5, 0, 45 * i))),
      )
    : '';
  const roofs = (p.roofs ?? [])
    .map((r) => stamp(r.round ? 'tower' : 'keep', r.x, r.y, Math.min(r.halfWidth, r.halfHeight) * 2.45))
    .join('');

  const outlook = p.openBelow
    ? group(
        p.openBelow
          .map((c) =>
            place(
              c.x,
              c.y,
              box(-c.halfWidth, -c.halfHeight, 2 * c.halfWidth, 2 * c.halfHeight, paint('flag')) +
                (p.furnished ? stamp('rug', 0, 0, Math.min(c.halfWidth, c.halfHeight) * 1.8) : '') +
                box(-c.halfWidth, -c.halfHeight, 2 * c.halfWidth, 2 * c.halfHeight, ink, 0, 'opacity=".28"'),
            ),
          )
          .join(''),
        'id="open-below"',
      )
    : '';
  const interior = p.furnished ? p.chambers.map((c) => furnish(p, c, m.fieldstone)).join('') : '';
  return (
    backdrop +
    outlook +
    (garden ? group(garden, 'id="cloister-garden"') : '') +
    roofs +
    wall +
    fill(d, paint(base)) +
    clipped('floor', interior + cast) +
    battlements(p, m) +
    machinery(p, m)
  );
}

function damage(p: Building) {
  const ruins = p.rings
    .map((r) =>
      r
        .filter(
          (v) =>
            !(westEntry(p) && v.x < p.entrance.x + 2 && Math.abs(v.y - p.entrance.y) < 3) &&
            ![...p.links, ...p.fittings, p.entrance].some((f) => Math.hypot(f.x - v.x, f.y - v.y) < 1.6),
        )
        .filter((_, i) => i % 9 === 0)
        .map(
          ({ x, y }, i) =>
            use('chip', x, y, p.kind === 'house' ? 1.65 : 2.8, i * 57) +
            (i % 3 === 0 ? stamp('moss', x + 0.5, y - 0.53, 1.2) : ''),
        )
        .join(''),
    )
    .join('');
  return group(ruins, 'id="ruins"');
}

function fittings(p: Building, m: Materials) {
  const rails = (p.rails ?? [])
    .map((r) =>
      r
        .slice(1)
        .map(({ x, y }, i) => {
          const a = r[i],
            l = Math.hypot(x - a.x, y - a.y);
          return place(
            a.x,
            a.y,
            times(Math.ceil(l), (j) =>
              box(
                (j * l) / Math.ceil(l), -1.18, 0.37, 2.36, paint('oak'), 0.05,
                m.fieldstone ? '' : stroke(ink, 0.07),
              ),
            ) +
              both(
                (s) =>
                  line('M0 ' + s * 0.65 + 'h' + n(l), m.fieldstone ? '#4c5967' : ink, 0.23) +
                  line('M0 ' + s * 0.65 + 'h' + n(l), cream, 0.079),
              ),
            1,
            (Math.atan2(y - a.y, x - a.x) * 180) / Math.PI,
          );
        })
        .join(''),
    )
    .join('');
  const size = p.kind === 'house' ? 1.4 : p.kind === 'castle' ? 2 : 3;
  return (
    rails +
    (p.kind === 'mine' && p.furnished ? p.chambers.map((c) => furnish(p, c, m.fieldstone)).join('') : '') +
    (p.fittings ?? [])
      .map(({ x, y, kind, angle }) => {
        if (kind === 'cart' && !p.furnished) return '';
        if (kind === 'door' || kind === 'gate') return doorway(p, { x, y, kind, angle }, m);
        const id = kind === 'pillar' ? (p.ruined ? 'broken-column' : 'column') : kind;
        const d = { support: 3.9, cart: 3.6, pillar: 1.8, window: size * 1.34 }[kind] ?? size;
        return stamp(id, x, y, d, angle + (kind === 'window' ? 90 : 0));
      })
      .join('')
  );
}

// One drawing per shaft, with a separate clickable destination on each half
// of an intermediate landing. Keep the editor's hit areas in survey metres.
function access(p: Building) {
  return p.links
    .filter((l, i, a) => a.findIndex((b) => b.x === l.x && b.y === l.y) === i)
    .map(({ x, y, kind }) => {
      const links = p.links.filter((l) => l.x === x && l.y === y);
      const buttons = links
        .map(({ to }) => {
          const up = isBuilding(p.kind) ? to > p.level : to < p.level;
          const mid = links.length === 1 ? 0 : up ? -0.89 : 0.89;
          const half = links.length === 1 ? 1.78 : 0.87;
          const action = to === 0 ? 'Down to cellar' : (up ? 'Up' : 'Down') + ' to level ' + to;
          return `<g data-level="${to}" aria-label="${kind === 'hoist' ? 'Goods hoist · ' : ''}${action}" transform="translate(0 ${mid})">
      <rect x=".54" y="-${half}" width="3.24" height="${half * 2}" rx=".18" fill="${up ? '#365852' : '#784630'}" stroke="#eddbb8" stroke-width=".12"/>
      <path transform="translate(1.38 0) scale(1 ${up ? 1 : -1})" d="M0 .53V-.53M-.42-.06L0-.56 .42-.06" fill="none" stroke="#fff6d0" stroke-width=".21"/>
      <text transform="translate(2.83 .52) scale(.1)" font-size="15" font-family="sans-serif" text-anchor="middle" font-weight="bold" fill="#fff5db">${to === 0 ? 'C' : to}</text>
      <path d="M-4 -${half}H3.9V${half}H-4Z" fill="transparent"/>
    </g>`;
        })
        .join('');
      return group(
        stamp(kind, -1.65, 0, 4.35) + buttons,
        `data-shaft="${x},${y}" data-access="${kind}" transform="translate(${x} ${y}) scale(${symbolScale(p.kind)})"`,
      );
    })
    .join('');
}

function contents(p: Plan, options: CaveRenderOptions) {
  const size = p.kind === 'house' ? 1.18 : p.kind === 'castle' ? 2.2 : 3.25;
  return p.chambers
    .map((r, i) =>
      (['items', 'creatures'] as const)
        .map((type, k) => {
          const id = options[type]?.[i];
          if (!id) return '';
          if (!(k ? groups.Creatures : groups.Items).includes(id))
            throw new RangeError('Unknown cave symbol');
          const v = k ? r.creatureSite : r.itemSite;
          return group(stamp(id, v.x, v.y, size * (k ? 0.83 : 0.75)), 'data-symbol="' + id + '"');
        })
        .join(''),
    )
    .join('');
}

export function scene(p: Plan, biome: Biome, options: CaveRenderOptions) {
  const m = materials(biome);
  m.ruined = p.ruined;
  m.fieldstone = options.art?.scene === 'fieldstone';
  m.unlit = p.kind === 'crypt' || p.ruined;
  if (m.unlit) m.stone = mix(m.stone, '#495363', 0.45);
  const { width: w, height: h } = p;
  const natural = p.kind === 'cave' || p.kind === 'mine';
  const rings = openEntry(p, natural ? p.rings : wallRings(p));
  const d = outline(rings),
    lake = outline(p.pools);
  const geology = p.kind === 'cave' ? p.type : undefined;
  const paper = natural
    ? dark(rockFace(p, m), geology === 'glacial' ? 0.43 : 0.59)
    : isBuilding(p.kind) && p.level !== 0
      ? m.ground
      : dark(m.stone, 0.66);
  const grid = options.grid ?? 0;
  const labels = options.numbers
    ? p.chambers
        .map(({ x, y }, i) => {
          const offset = p.kind === 'house' && p.mill && i === 0 ? 2.3 : 0;
          return place(
            x - offset,
            y + offset,
            dot(0, 0, 1.04, ink, stroke(cream, 0.12)) +
              `<text transform="scale(.1)" y="4" font-family="Georgia,serif" text-anchor="middle" font-weight="bold" font-size="12.4" fill="${cream}">${i + 1}</text>`,
            symbolScale(p.kind),
          );
        })
        .join('')
    : '';
  const body =
    (natural ? cavern(p, m, d, lake, rings, paper) : buildings(p, m, d, rings)) +
    (p.kind === 'cave' ? '' : fittings(p, m) + (p.ruined ? damage(p) : '')) +
    fade(box(0, 0, w, h, paint('flecks')), m.fieldstone ? 0.22 : 0.54) +
    fade(box(0, 0, w, h, paint('noise')), 0.094) +
    (grid ? fill(d, paint('squares')) : '') +
    entryArt(p, m) +
    contents(p, options) +
    labels +
    (p.kind === 'cave' ? '' : access(p));
  const art = drawings(
    geology === 'glacial' || geology === 'volcanic'
      ? { ...m, stone: mix(m.stone, geology === 'glacial' ? '#93c4d6' : '#534952', 0.78) }
      : m,
  );
  const drawing = (id: string) => planDrawing(options.art, p.kind, id, biome) ?? art[id];
  const used = new Set([...body.matchAll(/xlink:href="#s-([a-z-]+)"/g)].map((match) => match[1]));
  const trees = () => !options.art ? flora[biome] : planTrees(biome).map((original, i) => {
    const replacement = planDrawing(options.art, p.kind, i ? 'tree-b' : 'tree-a', biome);
    return replacement ? group(replacement, 'id="plant' + i + '"') : original;
  }).join('');
  // Ruins can use the same drawing at both room and wall scale. Define
  // local gradients only once when both symbols are present.
  const chips = used.has('debris') && planDrawing(options.art, p.kind, 'debris', biome)
    ? '<use xlink:href="#s-debris"/>' : drawing('debris');
  const defs =
    lighting(m) +
    (natural && m.fieldstone ? cavernDefs(lake) : '') +
    surfaces(m, m.fieldstone && !natural ? flagstones(m) : undefined) +
    '<clipPath id="floor"><use xlink:href="#rim"/></clipPath>' +
    (lake ? clip('pool', lake) : '') +
    `<path id="rim" d="${d}" fill-rule="evenodd" clip-rule="evenodd"/>` +
    (grid
      ? pattern(
          'squares',
          grid,
          grid,
          line('M0 ' + grid + 'V0H' + grid, ink, Math.min(0.09, grid * 0.09), 0.54),
        )
      : '') +
    (body.includes('#plant') ? trees() : '') +
    pattern('noise', 18, 18, '<image width="18" height="18" xlink:href="' + grain + '"/>') +
    (p.ruined ? group(chips, 'id="chip"') + group(drawing('fallen-door'), 'id="fallen-door"') : '') +
    [...used].map((id) => group(drawing(id), 'id="s-' + id + '"')).join('');
  const name =
    p.kind === 'cave'
      ? p.type + ' cave'
      : (p.preset ?? p.kind) + (p.level === 0 ? ', cellar' : ', level ' + p.level + ' of ' + p.levels);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${w} ${h}" width="${w * 20}" height="${h * 20}" role="img" data-biome="${biome}" aria-label="${p.ruined ? 'Ruined ' : ''}${name}, seed ${p.seed}" stroke-linecap="round" stroke-linejoin="round"><defs>${defs}</defs>${box(0, 0, w, h, paper)}${body}</svg>`;
}
