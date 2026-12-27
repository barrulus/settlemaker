import { SeededRandom } from '../utils/random.js';
import type { CavePlan, Position } from './plan.js';
import { caveSymbol, type CaveContents, type CaveSymbol } from './contents.js';
import { constructionDefs, drawConstruction, drawLevelLinks } from './architecture.js';
import { drawBuilding, interiorDefs } from './interiors.js';
import { isBuilding, supportsRuins, symbolScale, type UndergroundPlan } from './underground.js';
import { drawRuins, rubble } from './ruins.js';
import { boundaries } from './contours.js';

export interface CaveRenderOptions extends Partial<CaveContents> {
  /** Spacing in metres, or zero for a clean illustration. */
  grid?: number;
  numbers?: boolean;
  furnishings?: boolean;
  /** Visual damage on houses, castles, dungeons and crypts. The survey and all access points stay intact. */
  condition?: 'intact' | 'ruined';
}
const palettes = {
  house: {
    paper: '#d7d7b6',
    ink: '#412d24',
    stone: '#aa8556',
    light: '#fff0cd',
    shade: '#bb8343',
    water: '#47858b',
    shoal: '#afdfd8',
  },
  castle: {
    paper: '#c5ceae',
    ink: '#38302b',
    stone: '#82776a',
    light: '#fdf0cc',
    shade: '#a18d73',
    water: '#47858b',
    shoal: '#afdfd8',
  },
  dungeon: {
    paper: '#dfd3ba',
    ink: '#3d3027',
    stone: '#85705c',
    light: '#fff1ce',
    shade: '#c9ac84',
    water: '#47858b',
    shoal: '#afdfd8',
  },
  crypt: {
    paper: '#c5cdc0',
    ink: '#333a36',
    stone: '#69796e',
    light: '#f5edd5',
    shade: '#9aa797',
    water: '#47858b',
    shoal: '#afdfd8',
  },
  mine: {
    paper: '#d5bfa3',
    ink: '#382c27',
    stone: '#816045',
    light: '#f5d8a5',
    shade: '#b5885a',
    water: '#47858b',
    shoal: '#afdfd8',
  },
  limestone: {
    paper: '#e5dac1',
    ink: '#43382d',
    stone: '#ad9677',
    light: '#fff5dc',
    shade: '#d2ba90',
    water: '#388787',
    shoal: '#a7d5c1',
  },
  glacial: {
    paper: '#cddce0',
    ink: '#263f51',
    stone: '#88a9b6',
    light: '#f5faf7',
    shade: '#b1ced6',
    water: '#296890',
    shoal: '#7bd5de',
  },
  volcanic: {
    paper: '#d8c8b6',
    ink: '#3d302d',
    stone: '#947263',
    light: '#f7e6c7',
    shade: '#c7a38b',
    water: '#28696e',
    shoal: '#89b7a7',
  },
};
type Colours = typeof palettes.limestone;
const f = (n: number) => Number(n.toFixed(2));
const point = (x: number, y: number) => `${f(x)} ${f(y)}`;

function outline(rings: Position[][]) {
  return rings
    .map((ring) => ring.map(({ x, y }, i) => `${i ? 'L' : 'M'}${point(x, y)}`).join('') + 'Z')
    .join('');
}

// Each pen stroke follows the wall normal. Pairs of short and long strokes
// leave occasional gaps where the strata change direction.
function hatching(rings: Position[][], rng: SeededRandom) {
  let marks = '',
    chips = '';
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length < 0.01) continue;
      const nx = dy / length,
        ny = -dx / length;
      const depth = 0.42 + rng.float() * 0.95;
      for (let j = 0; j < 2; j++) {
        const t = j ? 0.67 : 0.15;
        const x = a.x + dx * t,
          y = a.y + dy * t;
        const d = depth * (j ? 0.6 : 1);
        marks += `M${point(x, y)}l${point(nx * d + dx * 0.55, ny * d + dy * 0.55)}`;
        if (!j && rng.bool(0.44)) {
          const s = d + 0.2 + rng.float() * 0.7;
          chips += `M${point(x + nx * s, y + ny * s)}l${point(dx * 0.65, dy * 0.65)}`;
        }
      }
    }
  }
  return `<path d="${marks}" stroke-width=".068" opacity=".78"/><path d="${chips}" stroke-width=".055" opacity=".6"/>`;
}

function formation(plan: CavePlan, c: Colours, rng: SeededRandom) {
  if (plan.type === 'volcanic') {
    return [
      [-0.4, 0.21],
      [0.24, 0.38],
      [0.07, -0.32],
    ]
      .map(
        ([x, y]) => `<g transform="translate(${x} ${y})">
      <path d="M-.38 0V.28L0 .49 .38 .27V0" fill="${c.ink}"/>
      <path d="M-.38 0L-.32 -.28 .04 -.4 .36 -.2 .38 .1 0 .31Z" fill="${c.stone}"/>
      <path d="M-.29 0L-.24 -.21 .04 -.31" fill="none" stroke="${c.light}"/></g>`,
      )
      .join('');
  }
  if (plan.type === 'glacial') {
    return [-39, 34, 0]
      .map(
        (a) => `<g transform="rotate(${a})">
      <path d="M0 -1.24L.23 -.83 .2 .11 0 .28 -.23 .1 -.24 -.76Z" fill="${c.shoal}"/>
      <path d="M0 -1.24L-.05 -.72 .04 .2 -.23 .1 -.24 -.76Z" fill="white"/>
      <path d="M-.24 -.76L-.05 -.72 .23 -.83" fill="none"/></g>`,
      )
      .join('');
  }
  if (rng.bool(0.32)) {
    // Fluted calcite column, with a little flowstone apron at its base.
    return `<path fill="${c.shade}" d="M-.72 .16L-.39 -.08 -.28 -.56 .08 -.77 .43 -.36 .54 .02 .82 .24 .48 .47 -.12 .59 -.63 .41Z"/>
      <path fill="${c.light}" d="M-.65 .16L-.28 -.21 -.25 -.63 .08 -.77 .25 -.48 .21 -.09 .46 .22 .03 .42 -.28 .23Z"/>
      <path fill="none" stroke-width=".045" d="M-.46 .18L-.15 -.15 .03 -.64M-.04 .21L.07 -.1 .06 -.41M.4 -.26L.38 .03 .59 .26"/>`;
  }
  return [
    [-0.44, 0.22, 0.71],
    [0.36, 0.36, 0.52],
    [0.03, 0, 1],
  ]
    .map(
      ([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M-.43 .22L-.28 -.12 -.05 -${f(0.78 + rng.float() * 0.39)} .22 -.23 .39 .23 .18 .4 -.16 .42Z" fill="${c.light}"/>
    <path d="M-.04 -.66L.24 .28 .05 .36Z" fill="${c.stone}" stroke="none"/></g>`,
    )
    .join('');
}

function details(plan: CavePlan, c: Colours, rng: SeededRandom) {
  const { resolution: r, cells, width, height, entrance } = plan;
  const at = (x: number, y: number) => cells[Math.floor(y * r) * width * r + Math.floor(x * r)];
  const waves = new SeededRandom(plan.seed ^ 0x6acf);
  let ripples = '',
    gravel = '',
    stones = '';
  // Place stone against the permanent walls. Only the dry clip changes when
  // flooding the cave, so exposed landmarks stay in the same place.
  for (let i = 0; i < width * height * 2; i++) {
    const x = rng.float() * width,
      y = rng.float() * height;
    if (at(x, y) === 2) {
      if (waves.bool(0.36)) ripples += `M${point(x, y)}h${f(0.17 + waves.float() * 0.78)}`;
    }
    if (!at(x, y) || Math.hypot(x - entrance.x, y - entrance.y) < 2) continue;
    const wall = !at(x + 1, y) || !at(x - 1, y) || !at(x, y + 1) || !at(x, y - 1);
    if (wall || rng.bool(0.18)) gravel += `M${point(x, y)}l.06 -.03m.12 .15l.03 0`;
    if (wall && rng.bool(0.17)) {
      const s = f(0.16 + rng.float() * 0.56);
      stones += `<g transform="translate(${point(x, y)}) rotate(${rng.int(0, 360)}) scale(${s})" stroke-width=".11">${rubble(rng, c)}</g>`;
    }
  }
  for (const room of plan.chambers) {
    const placed: Position[] = [];
    const count = rng.int(1, 5);
    for (let j = 0; j < 42 && placed.length < count; j++) {
      const a = rng.float() * Math.PI * 2,
        d = room.radius * (0.43 + rng.float() * 0.46);
      const x = room.x + Math.cos(a) * d,
        y = room.y + Math.sin(a) * d;
      if (!at(x, y) || !at(x - 1, y) || !at(x + 1, y) || !at(x, y + 1) || !at(x, y - 1)) continue;
      if ([room.itemSite, room.creatureSite].some((p) => Math.hypot(p.x - x, p.y - y) < 2.55)) continue;
      if (placed.some((other) => Math.hypot(other.x - x, other.y - y) < 2.1)) continue;
      const s = 0.63 + rng.float() * 0.75;
      const tilt = plan.type === 'volcanic' ? rng.int(0, 60) : rng.int(-13, 14);
      stones += `<g transform="translate(${point(x, y)}) scale(${f(s)})">
        <ellipse cx=".17" cy=".27" rx=".92" ry=".38" fill="${c.stone}" opacity=".48" stroke="none"/>
        <g transform="rotate(${tilt})" stroke-width=".072">${formation(plan, c, rng)}</g></g>`;
      placed.push({ x, y });
    }
  }
  return `<g id="formations" clip-path="url(#dry)"><path d="${gravel}" opacity=".44" stroke-width=".088"/>${stones}</g>
    <path clip-path="url(#lake)" d="${ripples}" stroke="#fff" opacity=".65" stroke-width=".07"/>`;
}

function contents(plan: UndergroundPlan, { items, creatures }: Partial<CaveContents>) {
  function mark(kind: CaveSymbol | null | undefined, site: Position) {
    if (!kind) return '';
    const art = caveSymbol(kind);
    return `<g data-symbol="${kind}" transform="translate(${point(site.x, site.y)}) scale(${0.092 * symbolScale(plan.kind)})">
      <title>${kind}</title><ellipse cx="1" cy="4" rx="13" ry="10" fill="#472f21" opacity=".2" stroke="none"/>${art}</g>`;
  }
  return plan.chambers
    .map((room, i) => mark(items?.[i], room.itemSite) + mark(creatures?.[i], room.creatureSite))
    .join('');
}

/** A self-contained vector illustration. ViewBox units are metres. */
export function renderCave(plan: CavePlan, options: CaveRenderOptions = {}): string {
  return renderUnderground(plan, options);
}

export function renderUnderground(
  plan: UndergroundPlan,
  { grid = 0, numbers = false, items, creatures, furnishings = true, condition }: CaveRenderOptions = {},
): string {
  if (!Number.isFinite(grid) || grid < 0 || (grid > 0 && grid < 0.25))
    throw new RangeError('Grid spacing must be zero or at least 0.25 metres');
  const { width: w, height: h, entrance: e } = plan;
  const c = palettes[plan.kind === 'cave' ? plan.type : plan.kind];
  const building = isBuilding(plan.kind);
  const built = supportsRuins(plan.kind);
  const ruined = built && condition === 'ruined';
  // Draw the round tower directly so its walls stay smooth at any zoom.
  const tower = plan.kind === 'house' && plan.preset === 'windmill' ? plan.chambers[0] : undefined;
  const rings = tower ? [] : boundaries(plan, 1, built);
  const r = tower?.halfWidth ?? 0;
  const floor = tower
      ? `M${tower.x - r} ${tower.y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
      : outline(rings),
    water = outline(boundaries(plan, 2));
  const frame = `M0 0H${w}V${h}H0Z`;
  const rng = new SeededRandom(plan.seed ^ 0xfe24);
  const shaft = plan.kind === 'house' ? plan.mill?.shaft : undefined;
  const labels = numbers
    ? plan.chambers
        .map(
          (room, i) =>
            `<g transform="translate(${shaft?.x === room.x && shaft.y === room.y ? point(room.x - 2.3, room.y + 2.3) : point(room.x, room.y)}) scale(${symbolScale(plan.kind)})"><circle r="1.04" fill="${c.ink}" stroke="${c.light}" stroke-width=".12"/><text transform="scale(.1)" y="4" font-family="Georgia,serif" text-anchor="middle" font-weight="bold" font-size="12.4" fill="${c.light}" stroke="none">${i + 1}</text></g>`,
        )
        .join('')
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * 20}" height="${h * 20}" role="img" aria-label="${ruined ? 'Ruined ' : ''}${plan.kind === 'cave' ? plan.type + ' cave' : (plan.preset ?? plan.kind) + (plan.level === 0 ? ', cellar' : ', level ' + plan.level + ' of ' + plan.levels)}, seed ${plan.seed}">
  <defs>
    ${plan.kind === 'cave' ? '' : constructionDefs(plan.kind, ruined)}
    ${building ? interiorDefs(ruined) : ''}
    <path id="rim" d="${floor}" fill-rule="evenodd" clip-rule="evenodd"/>
    <path id="pool" d="${water}" fill-rule="evenodd" clip-rule="evenodd"/>
    <clipPath id="excavation"><use href="#rim"/></clipPath>
    <clipPath id="rock"><path d="${frame + floor}" clip-rule="evenodd"/></clipPath>
    <clipPath id="dry"><path d="${floor + water}" clip-rule="evenodd"/></clipPath>
    <clipPath id="lake"><use href="#pool"/></clipPath>
    <pattern id="grain" width="5" height="5" patternUnits="userSpaceOnUse">
      <path d="M.6 1l.13 -.06m1 .8h.07M3.8 .4l.06 .08M1 3.3h.09m.5 .24l.17 -.1M4.4 4.18h.09M3.33 2.65h.04" stroke="${c.ink}" stroke-width=".065" stroke-linecap="round" opacity=".27"/>
    </pattern>
    ${grid ? `<pattern id="squares" width="${grid}" height="${grid}" patternUnits="userSpaceOnUse"><path d="M0 ${grid}V0H${grid}" stroke="${c.ink}" stroke-width=".09" fill="none"/></pattern>` : ''}
  </defs>
  <rect width="100%" height="100%" fill="${plan.kind === 'house' && plan.level === 0 ? '#c2b397' : c.paper}"/>
  <g stroke-linecap="round" stroke-linejoin="round" fill="none" stroke="${c.ink}">
    ${
      plan.kind !== 'cave' && building
        ? drawBuilding(plan, furnishings, ruined)
        : `<g clip-path="url(#rock)">
      <use href="#rim" stroke="${c.stone}" stroke-width="4.5" opacity=".22"/>
      <use href="#rim" stroke="${c.stone}" stroke-width="2.1" opacity=".53"/>
      ${
        built
          ? `<use href="#rim" stroke="url(#masonry)" stroke-width="4.4"/>
         <use href="#rim" stroke="${c.ink}" stroke-width="1.8"/>
         <use href="#rim" stroke="${c.stone}" stroke-width="1.49"/>
         <use href="#rim" stroke="${c.ink}" stroke-dasharray=".085 1.22" stroke-width="1.55"/>`
          : hatching(rings, rng)
      }
    </g>
    <use href="#rim" fill="${c.light}" stroke-width=".25"/>
    <g clip-path="url(#excavation)">
      <use href="#rim" stroke="${c.shade}" stroke-width="3.5" opacity=".35"/>
      <use href="#rim" stroke="${c.stone}" stroke-width="1.8" opacity=".33"/>
      <use href="#rim" stroke-width=".77" opacity=".21" x=".12" y=".2"/>
      <use href="#pool" fill="${c.water}" stroke="${c.ink}" stroke-width=".16"/>
      <g clip-path="url(#lake)">
        <use href="#pool" stroke="${c.shoal}" stroke-width="2.7" opacity=".47"/>
        <use href="#pool" stroke="${c.shoal}" stroke-width="1.32"/>
        <use href="#pool" stroke="white" stroke-width=".4" opacity=".77"/>
      </g>
      ${plan.kind === 'cave' ? details(plan, c, rng) : drawConstruction(plan, furnishings, ruined)}
    </g>
    <use href="#rim" stroke-width=".17"/>`
    }
    ${ruined && plan.kind !== 'cave' ? drawRuins(plan, rings, c.paper) : ''}
    <rect width="100%" height="100%" stroke="none" fill="url(#grain)"/>
    ${grid ? '<use href="#rim" fill="url(#squares)" stroke="none" opacity=".58"/>' : ''}
    ${
      building || (plan.kind !== 'cave' && plan.level > 1)
        ? ''
        : `<g transform="translate(${point(e.x, e.y)})">
      <path d="M-3.45 0H.6M-.4 -.55L.62 0 -.4 .55" stroke="${c.light}" stroke-width=".51"/>
      <path d="M-3.45 0H.6M-.4 -.55L.62 0 -.4 .55" stroke-width=".25"/>
    </g>`
    }
    ${contents(plan, { items, creatures })}
    ${labels}
    ${plan.kind === 'cave' ? '' : drawLevelLinks(plan)}
  </g></svg>`;
}
