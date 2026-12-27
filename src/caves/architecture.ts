import { isBuilding, symbolScale } from './underground.js';
import type { BuiltPlan, BuiltRoom, Fitting } from './underground.js';
import { masonryRuinDefs } from './ruins.js';
import { SeededRandom } from '../utils/random.js';

const repeat = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('');
const f = (n: number) => Number(n.toFixed(2));
const group = (x: number, y: number, body: string, angle = 0) =>
  `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(angle)})">${body}</g>`;
const icon = (id: string, x: number, y: number, angle = 0) => group(x, y, `<use href="#${id}"/>`, angle);

export function constructionDefs(kind: BuiltPlan['kind'], ruined = false) {
  const crypt = kind === 'crypt';
  const mine = kind === 'mine';
  return `<pattern id="courses" width="4" height="2" patternUnits="userSpaceOnUse">
    <path d="M0 0H4M0 1H4M0 2H4M1 0V1M3 1V2" fill="none" stroke="#544938" stroke-width=".053" opacity=".29"/>
    <path d="M1 .06H3.94V.97H1ZM0 1H1V2H0Z" fill="#76654f" opacity=".075"/>
    <path d="M.25 .79L.55 .48 .68 .56M2.24 1.34h.13" fill="none" stroke="#735739" stroke-width=".05" opacity=".3"/>
  </pattern>
  <pattern id="masonry" width="1.1" height="1.1" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
    <path d="M.04 0V1.1M.38 0V1.1" stroke="#362e2c" stroke-width=".072" opacity=".52"/>
  </pattern>
  ${ruined && !isBuilding(kind) ? masonryRuinDefs(crypt) : ''}
  <g id="column" stroke-width=".115">
    <rect x="-.62" y="-.62" width="1.24" height="1.24" fill="#918271"/>
    <circle r=".56" fill="#d9cba9"/><circle cx="-.035" cy="-.04" r=".39" fill="#f5ebd4"/>
    <path d="M-.26 .23Q.23 .43 .35 -.14" stroke-width=".13"/>
  </g>
  <g id="torch" stroke-width=".11">
    ${
      ruined
        ? `<circle r=".39" fill="#574e3d"/><path d="M-.21.19L.14-.25" stroke="#af9e84"/>`
        : `<circle r="1.2" fill="#ffbc3c" stroke="none" opacity=".19"/><circle r=".48" fill="#7d5431"/>
    <path d="M0 .27Q-.54 .18-.28-.49L-.12-.24 .09-.86Q.72 .1 0 .27Z" fill="#f5922d"/><circle r=".14" fill="#fff6a5" stroke="none"/>
`
    }  </g>
  ${
    mine
      ? mineDefs()
      : `
  <g id="bookcase" stroke-width=".11">
    <rect x="-1.58" y="-.56" width="3.16" height="1.12" fill="#8c512f"/>
    <rect x="-1.42" y="-.41" width="2.84" height=".82" fill="#3e3129"/>
    ${repeat(10, (i) => `<rect x="${f(-1.34 + i * 0.27)}" y="-.32" width=".25" height="${i % 2 ? 0.69 : 0.58}" fill="${['#a44932', '#c68f48', '#4b7671', '#88916a'][i % 4]}" stroke-width=".044"/>`)}
  </g>
  <g id="bed" stroke-width=".11">
    <rect x="-.94" y="-1.53" width="1.88" height="3.06" fill="#865539"/>
    <rect x="-.78" y="-1.36" width="1.56" height="2.73" fill="#fff1ce"/>
    <rect x="-.6" y="-1.22" width="1.2" height=".57" rx=".16" fill="#ddcaaa"/>
    <path d="M-.8-.45H.8V1.38H-.8Z" fill="#527f81"/><path d="M-.74-.2H.74M-.59-.05V1" stroke="#acc6b4"/>
  </g>
  <g id="sarcophagus" stroke-width=".1">
    <path d="M-1-1.07L-.62-1.67H.62L1-1.07 .72 1.6H-.72Z" fill="#776f65"/>
    <path d="M-.82-1.15L-.51-1.53H.51L.82-1.15 .55 1.36H-.55Z" fill="#c4b599"/>
    <path d="M-.67-1.04L-.39-1.38H.39L.65-1.04 .42 1.2H-.42Z" fill="#ebe0c1"/>
    <path d="M0-.83V.73M-.38-.24H.38" stroke="#836337" stroke-width=".21"/><circle cy="-.24" r=".16" fill="#d8a44b"/>
  </g>
  <g id="altar" stroke-width=".1">
    <rect x="-2" y="-.86" width="4" height="1.72" fill="#7f7362"/><rect x="-1.82" y="-.75" width="3.64" height="1.25" fill="#efe1b3"/>
    <path d="M-.69-.8H.69V.94L0 .65-.69 .94Z" fill="${crypt ? '#466d6c' : '#983f35'}"/>
    <path d="M-.43-.12L0-.59 .43-.12 0 .31Z" fill="#e4b258"/>
    ${icon('torch', -1.36, -0.12)}${icon('torch', 1.36, -0.12)}
  </g>`
  }${
    isBuilding(kind) || mine
      ? ` <g id="barrel" stroke-width=".11">
  <circle cx=".1" cy=".16" r=".91" fill="#5c4231"/><circle r=".9" fill="#ae7042"/><circle r=".68" fill="#dcaa6e"/>
  <path d="M-.61-.25H.61M-.62 .22H.62" stroke-width=".07"/>
 </g>
`
      : ''
  }`;
}

function mineDefs() {
  return `<g id="ore" stroke-width=".105">
  <path d="M-1 .25L-.83-.44-.44-.3 0-.84 .47-.47 .85-.59 1 .34 .39 .79-.54 .73Z" fill="#674537"/>
  <path d="M-.69 .43L-.9-.84-.34-.58-.04 .24ZM.16 .29L.57-.8 1-.49 .69 .51Z" fill="#df8739"/>
  <path d="M-.3 .23L-.49-.9 .02-1.34 .41-.72 .31 .45Z" fill="#f7bf4f"/>
  <path d="M.02-1.34L.12-.58-.3 .23-.49-.9Z" fill="#fff2a4"/>
 </g>
 <g id="shaft" stroke-width=".12">
   <rect x="-1.9" y="-1.5" width="3.8" height="3" fill="#a2653e"/>
   <rect x="-1.6" y="-1.2" width="3.2" height="2.4" fill="#302824"/>
   <path d="M-.9-1.33V1.1M.24-1.33V1.1M-.9-.6H.24M-.9 .05H.24M-.9 .7H.24" stroke-width=".21" stroke="#d8ae6e"/>
   <circle cx="1.4" cy="-.08" r=".74" fill="#9e7045"/><circle cx="1.4" cy="-.08" r=".46" fill="#544237"/>
   <path d="M1.4-.08L2 .48" stroke="#f1b65e" stroke-width=".18"/>
 </g>`;
}

function carpet(w: number, h: number, colour: string) {
  return `<g stroke-width=".1">
   <rect x="-${w}" y="-${h}" width="${2 * w}" height="${2 * h}" fill="${colour}"/>
   <rect x="-${w - 0.32}" y="-${h - 0.32}" width="${2 * w - 0.64}" height="${2 * h - 0.64}" stroke="#efc475" stroke-dasharray=".33 .17"/>
   <path d="M0-1.9L1.34 0 0 1.9-1.34 0ZM0-1L.63 0 0 1-.63 0Z" stroke="#e4ba6b"/>
 </g>`;
}

function furnishings(r: BuiltRoom, plan: BuiltPlan, ruined: boolean) {
  const rug = ruined ? () => '' : carpet;
  const altar = ruined ? 'split-altar' : 'altar';
  // Vary damage by original room position, independently of doors or contents.
  const decay = new SeededRandom(plan.seed ^ (r.x * 256) ^ (r.y * 65536) ^ plan.level);
  const column = (x: number, y: number) =>
    ruined && decay.bool(0.66) ? icon('broken-column', x, y, x < 0 ? 180 : 0) : icon('column', x, y);
  const tomb = (x: number, y: number, angle: number) => {
    if (!ruined || !decay.bool(0.7)) return icon('sarcophagus', x, y, angle);
    const bones = decay.bool(0.6) ? icon('spilled-bones', -1.26, 0.61, decay.int(0, 360)) : '';
    const remains = icon('broken-tomb', 0, 0) + bones;
    return group(x, y, decay.bool() ? `<g transform="scale(-1 1)">${remains}</g>` : remains, angle);
  };
  const w = r.halfWidth,
    h = r.halfHeight;
  const top = 1.5 - h;
  const bottom = h - 1.5;
  const both = (cb: (sign: number) => string) => cb(-1) + cb(1);
  // Keep the thresholds clear. Use the side opposite an entrance for large furniture.
  const doorway = (dir: number) => plan.fittings.some((f) => f.x === r.x && f.y === r.y + dir * h);
  const wall = doorway(-1) && !doorway(1) ? 1 : -1;
  const shift = doorway(wall) ? w * 0.51 : 0;
  const onWall = (asset: string) => group(shift, wall * (h - 1.65), asset, wall > 0 ? 180 : 0);
  const pillars = () => both((s) => both((t) => column(s * (w - 2.8), t * (h - 2.65))));
  const tombs = () => both((s) => both((t) => tomb(s * (w - 2.85), t * (h - 2.7), t > 0 ? 180 : 0)));
  const table = ruined
    ? '<path d="M-2-.95H2V-.44L.76-.16 1.24.16-.36.32-.85.95H-2Z M.52.67L2.04.32 1.94.83 .27.98Z" fill="#906848"/>'
    : `<g stroke-width=".11"><rect x="-2" y="-.95" width="4" height="1.9" fill="#a96c40"/>
   <path d="M-2-.46H2M-2 .4H2" stroke="#693c23"/><path d="M-1.2-.7L.55-.48 .3 .64-1.4 .33Z" fill="#ffebb7"/>
   <path d="M-1 .06L-.6-.26-.48 .16 .04-.21" stroke="#a15037"/><circle cx="1.24" r=".36" fill="#e9bd77"/></g>`;
  switch (r.use) {
    case 'Great hall':
      return rug(2.3, h - 1.3, '#9f4231') + pillars() + both((s) => icon('torch', s * 3, top));
    case 'Vault':
      return both((side) =>
        both((s) =>
          group(
            side * (w - 2.65),
            s * (h - 2.12),
            repeat(
              ruined ? decay.int(0, 5) : 14,
              (i) =>
                `<circle cx="${f(((i % 5) - 2) * 0.53 + (i % 2) * 0.18)}" cy="${f(Math.floor(i / 5) * 0.46 - 0.39)}" r=".36" stroke-width=".085" fill="${i % 3 ? '#e4a638' : '#ffe696'}"/>`,
            ),
          ),
        ),
      );
    case 'Library':
      return (
        both((s) => both((t) => icon('bookcase', s * (w - 2.65), t * (h - 1.1)))) + group(0, -2.65, table)
      );
    case 'Barracks':
      return both((s) =>
        both((t) =>
          ruined && s === t
            ? ''
            : icon('bed', s * (w - 2.25), t * (h - 2.15), (t === 1 ? 180 : 0) + (ruined ? s * 17 : 0)),
        ),
      );
    case 'Cell block':
      return both((s) =>
        both((t) =>
          group(
            t * w * 0.57,
            s * (h - 1.38),
            '<g transform="scale(.5 1)">' +
              `<rect x="-3.2" y="-1.38" width="6.4" height="2.76" fill="#65533f" opacity=".24"/>
    ${repeat(12, (i) => (ruined && i > 3 && i < 8 ? '' : `<path d="M${i * 0.56 - 3.08} -1.38v2.76" stroke="#463e39" stroke-width=".16"/>`))}
    <path d="M-3.22-1.29H3.22M-3.22 1.29H3.22" stroke-width=".24"/>` +
              '</g>',
          ),
        ),
      );
    case 'Guardroom':
      return onWall(table) + both((s) => icon('torch', s * 3.2, -wall * (h - 1.65)));
    case 'Stairwell':
      return both((s) => column(s * (w - 2.85), (r.y < plan.height / 2 ? 1 : -1) * (h - 2.55)));
    case 'Sanctum':
    case 'Chapel':
      return (
        rug(1.65, h - 1.4, r.use === 'Chapel' ? '#476e69' : '#813947') +
        onWall(icon(altar, 0, 0)) +
        both((s) => column(s * (w - 2.85), -wall * (h - 2.55)))
      );
    case 'Storeroom':
    case 'Workshop':
      return both((s) =>
        both((t) =>
          group(
            s * (w - 2.4),
            t * (h - 2),
            `<rect x="-1" y="-1" width="2" height="2" fill="#ca8b4d" stroke-width=".15"/><path d="M-.85-.85L.85 .85M-.85 .85L.85-.85" stroke="#795133" stroke-width=".2"/>`,
            s * 9,
          ),
        ),
      );
    case 'Mausoleum':
      return (
        rug(3, h - 1.4, '#396562') +
        pillars() +
        icon(altar, w - 2, 0, 90) +
        both((s) => both((t) => tomb(t * 3.6, s * 4.5, s > 0 ? 180 : 0)))
      );
    case 'Burial vault':
      return tombs();
    case 'Ossuary':
      return both((s) => both((t) => tomb(s * (w - 3.2), t * (h - 2.3), 90))) + onWall(icon('torch', 0, 0));
    case 'Hoist':
      return both((s) => icon('barrel', s * 2.6, r.y < plan.height / 2 ? h - 2 : 2 - h));
    case 'Loading bay':
      return both((s) => icon('barrel', 3.35, s * 1.85)) + icon('ore', 3.1, 0);
    case 'Ore face':
      return (
        both((s) => icon('ore', s * 1.32, r.y < plan.height / 2 ? top : bottom, s * 18)) +
        icon('ore', w - 2.6, r.y < plan.height / 2 ? h - 2 : 2 - h, 143)
      );
  }
}
function stairs() {
  return `<rect x="-1.4" y="-1.21" width="2.8" height="2.42" fill="#584d43" stroke-width=".17"/>
 ${repeat(6, (i) => `<rect x="${f(i * 0.445 - 1.32)}" y="-1.12" width=".44" height="2.24" stroke-width=".07" fill="#ffefdb" fill-opacity="${f(0.16 + i * 0.14)}"/>`)}`;
}

function fitting(f: Fitting, damaged: boolean) {
  const post = `<path d="M-.26-1.72H.26V1.72H-.26Z" fill="#ab6a34" stroke-width=".12"/>
  <path d="M-.08-1.65V1.65" stroke="#e5ae6c" stroke-width=".08"/>`;
  switch (f.kind) {
    case 'window':
      return '';
    case 'pillar':
      return damaged ? icon('broken-column', 0, 0, f.y % 2 ? 90 : -90) : icon('column', 0, 0);
    case 'support':
      return (
        post +
        [-1, 1]
          .map(
            (s) =>
              `<rect x="-.36" y="${s * 1.3 - 0.32}" width=".72" height=".64" fill="#d99d5b" stroke-width=".12"/>`,
          )
          .join('')
      );
    case 'cart':
      return `<g stroke-width=".13"><rect x="-1.34" y="-.94" width="2.68" height="1.88" rx=".19" fill="#726454"/>
    <rect x="-1.1" y="-.7" width="2.2" height="1.4" fill="#352e29"/>
    <path d="M-1-1H-.35M.35-1H1M-1 1H-.35M.35 1H1" stroke-width=".31"/>
    <path d="M-1 .39L-.8-.45-.3-.21 .09-.59 .6-.23 .8-.34 .94 .33 .38 .61-.28 .31Z" fill="#eeb14c"/></g>`;
    case 'door':
    case 'gate':
      if (damaged) {
        const debris = icon('fallen-door', 0, 0, f.x % 2 ? 180 : 0);
        return f.y % 2 ? `<g transform="scale(-1 1)">${debris}</g>` : debris;
      }
      return `<g stroke-width=".13"><rect x="-.38" y="-1.39" width=".76" height="2.78" fill="#6e452b"/>
    ${post}<path d="M-.33-.91H.33M-.33 .91H.33" stroke-width=".23"/><circle cx=".07" cy=".28" r=".16" fill="#f1be51"/>
    ${f.kind === 'gate' ? '<path d="M-.59-1.25V1.25M.59-1.25V1.25" stroke-width=".18"/>' : ''}</g>`;
  }
}

function rail(plan: BuiltPlan) {
  return plan.rails
    .map((points) => {
      const d = 'M' + points.map((p) => `${p.x} ${p.y}`).join('L');
      return `<path d="${d}" stroke="#795133" stroke-width="2" stroke-dasharray=".32 .99" stroke-linecap="butt"/>
     <path d="${d}" stroke="#392f27" stroke-width="1.56"/><path d="${d}" stroke="#bfb9a2" stroke-width="1.38"/>
     <path d="${d}" stroke="#483d32" stroke-width="1.13"/><path d="${d}" stroke="#b48754" stroke-width=".94"/>
     <path d="${d}" stroke="#795133" stroke-width="1" stroke-dasharray=".32 .99" stroke-linecap="butt"/>`;
    })
    .join('');
}

export function drawConstruction(plan: BuiltPlan, furnished: boolean, ruined: boolean) {
  const rng = new SeededRandom(plan.seed ^ 0xbcab);
  let scree = '';
  if (plan.kind === 'mine') {
    for (let i = 0; i < plan.width * plan.height; i++) {
      const x = rng.float() * plan.width,
        y = rng.float() * plan.height;
      if (
        !plan.cells[
          Math.floor(y * plan.resolution) * plan.width * plan.resolution + Math.floor(x * plan.resolution)
        ]
      )
        continue;
      if (rng.bool(0.2)) scree += `M${f(x)} ${f(y)}l.15-.16 .24 .08-.08 .23Z`;
    }
  }
  return `<g stroke-width=".12">
   ${plan.kind === 'mine' ? `<path d="${scree}" fill="#a28364" opacity=".45" stroke-width=".07"/>` : '<use href="#rim" fill="url(#courses)" stroke="none"/>'}
   ${plan.kind === 'crypt' && plan.fittings.some((f) => f.kind === 'gate' && f.y === plan.height / 2) ? `<path d="M17 27.3H${plan.width - 22}M17 30.7H${plan.width - 22}" stroke="#887950" stroke-dasharray=".62 .34" stroke-width=".17"/>` : ''}
   ${rail(plan)}
   ${plan.fittings.map((f) => group(f.x, f.y, fitting(f, ruined && rng.bool(0.46)), f.angle)).join('')}
   ${furnished ? plan.chambers.map((r) => group(r.x, r.y, `<title>${r.use}</title>${furnishings(r, plan, ruined)}`)).join('') : ''}
 </g>`;
}

// A single stair is drawn once per shaft. Intermediate landings have two
// destinations, with a separate hit area on each half of the flight.
function buildingStairs(plan: BuiltPlan) {
  const spiral = `<circle r="1.78" fill="#463b32" stroke="#40332a"/>
    ${repeat(14, (i) => `<path transform="rotate(${i * 24})" d="M0 0L0-1.62A1.62 1.62 0 0 1 .66-1.48Z" stroke="#544a3b" stroke-width=".077" fill="#fff4d8" fill-opacity="${f(0.33 + i * 0.05)}"/>`)}
    <circle r=".36" fill="#baab91"/><circle r=".18" fill="#f6edcc"/>`;
  const wood = `<rect x="-1.96" y="-1.48" width="3.92" height="2.96" rx=".08" fill="#805030"/>
    ${repeat(9, (i) => `<path d="M${f(i * 0.42 - 1.89)}-1.39h.4v2.78h-.4Z" stroke-width=".065" fill="#ffe5b7" fill-opacity="${f(0.36 + i * 0.072)}"/>`)}
    <path d="M-1.95 0H1.95" stroke-width=".16"/>`;
  const hoist = `<rect x="-1.89" y="-1.62" width="3.78" height="3.24" fill="#423127"/>
    <rect x="-1.33" y="-1.18" width="2.66" height="2.36" fill="#bb803e"/>
    <path d="M-1.21-1.05L1.21 1.05M1.21-1.05L-1.21 1.05" stroke="#f8cd85" stroke-width=".25"/>
    <path d="M-1.6-1.53V1.53M1.6-1.53V1.53" stroke="#d4b47d" stroke-width=".19"/>`;
  const shafts = plan.links.filter((a, i, links) => links.findIndex((b) => a.x === b.x && a.y === b.y) === i);
  return shafts
    .map(({ x, y, kind }) => {
      const links = plan.links.filter((l) => l.x === x && l.y === y);
      const buttons = links
        .map(({ to }) => {
          const up = to > plan.level;
          const mid = links.length === 1 ? 0 : up ? -0.88 : 0.88;
          const half = links.length === 1 ? 1.72 : 0.84;
          return `<g data-level="${to}" aria-label="${kind === 'hoist' ? 'Goods hoist · ' : ''}${to === 0 ? 'Down to cellar' : (up ? 'Up' : 'Down') + ' to level ' + to}" transform="translate(0 ${mid})">
        <rect x=".48" y="-${half}" width="3.42" height="${2 * half}" rx=".22" fill="${up ? '#245c56' : '#883d23'}" stroke="#ffe8b0"/>
        <path transform="translate(1.36 0) scale(1 ${up ? 1 : -1})" d="M0 .53V-.53M-.42-.06L0-.56 .42-.06" stroke="#fff6d0" stroke-width=".23"/>
        <text transform="translate(2.8 .52) scale(.1)" font-size="15" font-family="sans-serif" text-anchor="middle" font-weight="bold" fill="#fff5db" stroke="none">${to === 0 ? 'C' : to}</text>
        <path d="M-4 -${half}H3.9V${half}H-4Z" fill="transparent" stroke="none"/>
      </g>`;
        })
        .join('');
      return `<g data-shaft="${x},${y}" data-access="${kind}" transform="translate(${x} ${y}) scale(${symbolScale(plan.kind)})" stroke-width=".13">
      ${group(-1.65, 0, kind === 'hoist' ? hoist : plan.kind === 'castle' || plan.preset === 'church' || plan.preset === 'cathedral' ? spiral : wood)}${buttons}</g>`;
    })
    .join('');
}

// These are structural features. Keep them visible on unfurnished maps,
// and in the exported SVG, with the destination printed beside the flight.
export function drawLevelLinks(plan: BuiltPlan) {
  if (isBuilding(plan.kind)) return buildingStairs(plan);
  return plan.links
    .map(({ x, y, to, kind }) => {
      const up = to < plan.level;
      const artwork =
        kind === 'stairs'
          ? group(-1.45, 0, stairs(), up ? 180 : 0)
          : group(-1.45, 0, '<g transform="scale(.76)"><use href="#shaft"/></g>');
      return `<g transform="translate(${x} ${y}) scale(${symbolScale(plan.kind)})" data-level="${to}" aria-label="${up ? 'Up' : 'Down'} to level ${to}" stroke-width=".13">
      <rect x="-3.15" y="-1.45" width="6.3" height="2.9" rx=".45" fill="${up ? '#2f5b59' : '#833e26'}" stroke="#ffe7b1"/>
      ${artwork}
      <path transform="translate(.82 0) scale(1 ${up ? 1 : -1})" d="M0 .73V-.73M-.46-.21L0-.78 .46-.21" stroke="#fff1cc" stroke-width=".25"/>
      <text x="2.1" y=".65" fill="#fff4d8" stroke="none" font-family="sans-serif" font-weight="bold" font-size="1.8" text-anchor="middle">${to}</text>
    </g>`;
    })
    .join('');
}
