import type { BuiltPlan, BuiltRoom } from './underground.js';
import { n, place, repeat, use } from './interior-svg.js';

const pair = (fn: (d: number) => string) => fn(-1) + fn(1);
const panel = (w: number, h: number, fill: string) =>
  `<rect x="-${w}" y="-${h}" width="${2 * w}" height="${2 * h}" rx=".045" fill="${fill}"/>`;
const board = (w: number, h: number) =>
  panel(w, h, '#764328') +
  panel(w - 0.09, h - 0.09, '#bd8145') +
  `<path d="M-${w - 0.12} 0H${w - 0.12}" stroke="#905733" stroke-width=".04"/>`;

const sack = `<path d="M-.18-.46L-.32-.7Q.02-.83.3-.7L.16-.46C.63-.14.57.61.19.68Q-.43.8-.49.22Q-.55-.25-.18-.46Z" fill="#c99454"/>
 <ellipse rx=".38" ry=".46" cy=".11" fill="#e5bd79" stroke="none"/>
 <path d="M-.2-.44H.18M-.28.38Q-.44.02-.18-.21" stroke="#805431"/>
 <path d="M.19-.24Q.38.07.22.32" stroke="#fbdf9e" stroke-width=".1"/>`;
const crate = `${board(0.86, 0.77)}
 <path d="M-.67-.55L.67.55M-.67.55L.67-.55" stroke="#724427" stroke-width=".24"/>
 <path d="M-.67-.55L.67.55M-.67.55L.67-.55" stroke="#e1ae69" stroke-width=".13"/>
 ${pair((d) => pair((t) => `<circle cx="${d * 0.7}" cy="${t * 0.59}" r=".06" fill="#4e3f33"/>`))}`;
const iron = `<path d="M-.56-.14H-.11V-1.14H.11V-.14H.56V.24H-.56Z" fill="#75452d"/>
 <path d="M-.61-.18H.37L.68.08.37.28H-.61Z" fill="#68747b"/><path d="M-.53-.09H.33" stroke="#d5dcd9" stroke-width=".1"/>`;
const bench = `${board(2.15, 0.81)}
 ${place(-1.36, 0.26, iron, 0.76, 14)}
 <path d="M-.41-.51H1.42L1.17.12 1.04 0 .9.14 .77.01 .65.13 .51 0 .36.12 .22 0 .1.12 -.02 0-.41.08Z" fill="#b8c4c1"/>
 <path d="M1.32-.52L1.84-.56 1.72.18 1.12.18Z" fill="#88502a"/>
 <path d="M-.67.54H.91" stroke="#f0cf89" stroke-width=".18"/>
 ${repeat(8, (i) => `<path d="M${n(-0.6 + 0.2 * i)} .46v.1"/>`)}`;

function gear(radius: number, teeth: number, ruined: boolean) {
  return `<g class="gear">
   ${repeat(teeth, (i) => (ruined && (i % 7 === 2 || i === 3) ? '' : place(0, 0, place(0, -radius, panel(0.14, 0.22, '#a66d38')), 1, (i * 360) / teeth)))}
   <circle r="${radius}" fill="#754426"/><circle r="${radius - 0.13}" fill="#db9a50"/>
   <circle r="${radius - 0.32}" fill="#674528"/>
   ${repeat(6, (i) => place(0, 0, place(0, radius * 0.4, panel(0.12, radius * 0.4, '#c98e4e')), 1, i * 60))}
   <circle r=".4" fill="#d0ab5d"/><circle r=".24" fill="#515659"/>
   ${panel(0.13, 0.13, '#ddd1ad')}</g>`;
}

function stone(ruined: boolean) {
  return `<g class="millstone"><circle cy=".12" r="1.62" fill="#70543b"/>
   <circle r="1.57" fill="#c7beaa"/><circle r="1.44" fill="#e4d9bd"/>
   ${repeat(12, (i) => place(0, 0, '<path d="M-.04-.44L.47-1.32M.23-.53L.66-1.17" stroke="#827665" stroke-width=".06"/>', 1, i * 30))}
   <circle r=".56" fill="#88643c"/><circle r=".38" fill="#4f4336"/>
   ${ruined ? '<path d="M.34.3L.96.61 .78.83 1.12 1.06" stroke-width=".1"/>' : panel(0.28, 0.18, '#c58d4b')}</g>`;
}

// Both mill types use one fixed vertical shaft. Wheel power enters at
// ground level, wind power through the cap above the stone floor.
export function millDrive(p: BuiltPlan, ruined: boolean) {
  if (!p.mill) return '';
  const {
    shaft: { x, y },
    wheel,
  } = p.mill;
  const wind = !wheel,
    cap = wind && p.level === p.levels;
  let art = '';
  if (cap) {
    const radius = p.chambers[0].halfHeight;
    art +=
      place(0, -radius / 2, panel(0.25, radius / 2, '#714324')) +
      place(
        0,
        -2.46,
        board(1.86, 0.36) + repeat(9, (i) => place((i - 4) * 0.36, 0, panel(0.1, 0.45, '#9b7445'))),
      );
  }
  if (wheel && p.level === 1) {
    const dx = wheel.x - x;
    art +=
      place(dx / 2, 0, panel(Math.abs(dx / 2), 0.24, '#6a442c')) +
      place(
        Math.sign(dx) * 2.42,
        0,
        board(0.38, 1.67) + repeat(8, (i) => place(0, (i - 3.5) * 0.39, panel(0.46, 0.09, '#9c7342'))),
      );
  }
  const floor = p.chambers[0].use;
  art += place(
    0,
    0,
    pair((d) => {
      const at = d * 3.1;
      if (floor === 'Stone floor') return place(at, 0, stone(ruined));
      if (floor === 'Meal floor') return place(at, 0, gear(1.02, 13, ruined));
      if (floor === 'Hopper floor')
        return place(
          at,
          0,
          `${board(1.27, 1.27)}
      <path d="M-1.12-1.12L1.12 1.12M1.12-1.12L-1.12 1.12"/>
      ${panel(0.6, 0.6, '#70492a')}${panel(0.32, 0.32, '#392c21')}`,
        );
      return '';
    }),
    1,
    wind ? 0 : 90,
  );
  art += gear(floor === 'Meal floor' ? 1.94 : 1.26, floor === 'Meal floor' ? 24 : 16, ruined);
  return `<g id="mill-drive">${place(x, y, art)}</g>`;
}

// Exposed staddle stones support the elevated floor around the loading steps.
export function granaryBase(p: BuiltPlan) {
  if (p.preset !== 'granary' || p.level !== 1) return '';
  const stone =
    '<circle r=".82" fill="#74695a"/><circle cy="-.15" r=".78" fill="#c5b697"/><circle cy="-.15" r=".48" fill="#927b60"/>';
  const w = p.width / 2 - 3,
    h = p.height / 2 - 3;
  const supports = pair(
    (d) =>
      repeat(5, (i) => place(d * (w + 0.48), ((i - 2) * h) / 2, stone)) +
      pair((t) => place(d * w * 0.63, t * (h + 0.48), stone)),
  );
  const steps = repeat(4, (i) => place(0, h + 0.64 + i * 0.56, board(1.84 + 0.09 * i, 0.28)));
  return `<g id="granary-base">${place(p.width / 2, p.height / 2, supports + steps)}</g>`;
}

export function millExterior(p: BuiltPlan, ruined: boolean) {
  if (!p.mill) return '';
  const { shaft, wheel } = p.mill;
  if (wheel) {
    const d = Math.sign(wheel.x - shaft.x);
    const boards = repeat(15, (i) =>
      ruined && i % 4 === 1
        ? ''
        : place(0, 4 * Math.sin((i - 7) * 0.21), panel(1.46, 0.11, '#cc9358'), 1, ruined && i === 6 ? 16 : 0),
    );
    return `<g id="waterwheel" opacity="${p.level === 1 ? 1 : 0.68}">${place(
      wheel.x,
      wheel.y,
      panel(1.21, 4.1, '#725338') +
        pair((t) => place(t * 0.81, 0, panel(0.11, 4.35, '#453730'))) +
        boards +
        place(d * 0.04, 0, panel(2.36, 0.28, '#80512d')) +
        pair((t) => place(t * 1.06, 0, panel(0.24, 0.43, '#505452'))) +
        place(d * 1.92, 0, board(0.38, 1.21)),
    )}</g>`;
  }
  const radius = p.chambers[0].halfWidth;
  const cap = p.level === p.levels;
  // Keep the projected sail stock aligned as the tower narrows.
  const reach = radius + (p.level - 1) * 0.5;
  const axle = reach + 2.33 - radius;
  const sails = pair((d) =>
    place(
      0,
      0,
      `
    <path d="M0 0H${reach - 0.2}" stroke="#644328" stroke-width=".32"/>
    <path d="M1.58-.12L${reach - 0.35}-1.36V0H1.58Z" fill="#f3dfac"/>
    ${repeat(7, (i) => {
      const t = i / 6;
      return `<path d="M${1.58 + (reach - 1.93) * t} 0v-${0.12 + 1.24 * t}" stroke="#946638" stroke-width=".095"/>`;
    })}`,
      1,
      d === 1 ? 0 : 180,
    ),
  );
  return place(
    shaft.x,
    shaft.y,
    `<circle r="${radius + 0.43}" fill="none" stroke="#8c7050" stroke-width=".53"/>
    <circle r="${radius + 0.4}" stroke="#e9cc92" stroke-width=".41" stroke-dasharray=".77 .1"/>` +
      place(
        0,
        -reach - 2.33,
        `<g id="wind-sails" opacity="${cap ? 1 : 0.48}">${place(0, axle / 2, panel(0.26, axle / 2, '#70452c'))}${ruined ? panel(2.3, 0.14, '#906239') : sails}<circle r=".49" fill="#b48549"/><circle r=".22" fill="#525553"/></g>`,
      ),
  );
}

const anvil = `${panel(0.86, 0.76, '#8e5930')}
  <path d="M-.78-.45H.82V-.32Q1.38-.23 1.7 0Q1.21.3.82.32V.45H-.78L-.92.27H-1.28V-.27H-.92Z" fill="#535861"/>
  <path d="M-.68-.32H.69V.31H-.68Z" fill="#99a3a4"/><circle cx="-.46" r=".11" fill="#363740"/>`;
const stock = `${board(2.08, 0.65)}${repeat(6, (i) =>
  place(
    (i - 2.5) * 0.61,
    0,
    panel(0.25, 0.5, ['#b94736', '#7c9a65', '#d9a54c', '#427473', '#a25a41', '#ebd28b'][i]) +
      panel(0.244, 0.072, '#f1dbad'),
  ),
)}`;

export function industrialArt(c: BuiltRoom, p: BuiltPlan, ruined: boolean): string | undefined {
  const w = c.halfWidth,
    h = c.halfHeight;
  const stacks = (count: number) =>
    repeat(count, (i) => place((i - (count - 1) / 2) * 1.12, 0, sack, 1, i % 2 ? 9 : -12));
  switch (c.use) {
    case 'Cap floor':
    case 'Stone floor':
    case 'Meal floor':
    case 'Hopper floor':
      return (
        pair((d) => place(d * (w - 0.95) * 0.53, -h * 0.66, stacks(2), 0.9, d * 34)) +
        (p.preset === 'watermill'
          ? pair((d) => place(d * (w - 1.4), 3.9, crate))
          : pair((d) => use('barrel', d * (w - 1.75), 1.93, 0.71)))
      );
    case 'Flour store':
      return pair((d) => place(0, d * (h - 1.29), stacks(4)));
    case 'Forge': {
      const bellows = `<path d="M-1.78-.14L-.82-.36C.55-1.72 1.58-1.01 1.57 0S.55 1.72-.82.36L-1.78.14Z" fill="#733e27"/>
        <path d="M-.96 0Q.95-1.49 1.29 0Q.95 1.49-.96 0Z" fill="#ad6942"/><circle cx=".55" r=".26" fill="#423326"/>
        <path d="M1.34 0H2.11" stroke-width=".21"/>`;
      const trough = `${board(1.62, 0.8)}${panel(1.42, 0.61, '#4d8b94')}
        <path d="M-1.16-.39H.38M.56.31H1.16M-.87-.11H-.31" stroke="#a7d8cd" stroke-width=".1"/>`;
      return (
        use('hearth', 0, 1.12 - h, 2.06) +
        place(3.63, 1.31 - h, bellows, 0.88) +
        place(-w + 1.68, 1.53 - h, trough, 0.92) +
        place(-1.62, -0.62, anvil) +
        place(1.36, -0.55, iron, 1.25, 32) +
        use('rack', w - 1.32, 0.55, 1.28, 90) +
        place(0, h - 3.99, bench, 1.06)
      );
    }
    case 'Fuel store':
      return pair((d) =>
        repeat(5, (i) =>
          place(
            d * (w - 1.17),
            (i - 2) * 0.94,
            `<circle r=".45" fill="#734527"/><circle r=".35" fill="#dcaa65"/><circle r=".21" fill="none"/>`,
          ),
        ),
      );
    case 'Tool room':
      return use('rack', 0, h - 0.9, 0.82) + place(0, 0, bench, 0.74);
    case 'Workshop': {
      const timber = repeat(4, (i) => place(0, (i - 1.5) * 0.32, board(1.87 - i * 0.09, 0.15)));
      const materials =
        h > 5 ? place(0, 1 - h, timber) + pair((d) => place(d * (w - 1.12), 0, crate, 0.95)) : '';
      return (
        materials +
        pair((d) =>
          pair(
            (t) =>
              place(d * w * 0.51, t * h * 0.51, bench, 1.05, t === 1 ? 180 : 0) +
              use('chair', d * w * 0.51, t * (h * 0.51 - 1.21), 1, t === 1 ? 0 : 180),
          ),
        ) +
        place(0, 0, iron, 1.2, 28)
      );
    }
    case 'Finishing room':
      if (p.level === 1) {
        const outer = c.x < p.width / 2 ? -1 : 1;
        return (
          place(outer * (w - 1), 1.98 - h, bench, 0.78, 90) +
          use('barrel', -outer * (w - 0.94), h - 1.1, 0.62)
        );
      }
      return place(0, 1.52 - h, bench, 0.84) + pair((d) => use('barrel', d * (w - 0.77), 0.16, 0.62));
    case 'Warehouse': {
      const across = Math.max(1, Math.floor((w - 2) / 2.15)),
        rows = Math.floor((2 * h - 4.1) / 2.21);
      return pair((d) =>
        repeat(rows, (j) =>
          repeat(across, (i) => {
            if (ruined && (i + j) % 3 === 1) return '';
            const x = d * (2.7 + i * 2.12),
              y = (j - (rows - 1) / 2) * 2.21;
            return (i * 3 + j + p.seed) % 7 === 1
              ? use('barrel', x, y, 0.89)
              : place(x, y, crate, 0.99, ruined ? 15 : 0);
          }),
        ),
      );
    }
    case 'Packing room':
      return place(0, 0, board(1.92, 0.88) + stacks(2)) + pair((d) => place(d * (w - 1.19), 1.55 - h, crate));
    case 'Grain bin': {
      const a = w - 1.24,
        b = h - 0.61;
      return `${panel(a, b, '#885331')}${panel(a - 0.16, b - 0.16, '#dbad52')}
        ${repeat(42, (i) =>
          place(
            (a - 0.35) * Math.sin(i * 22.46) * Math.sqrt(i / 42),
            (b - 0.36) * Math.cos(i * 22.46) * Math.sqrt(i / 42),
            '<ellipse rx=".067" ry=".15" fill="#ffe18b" stroke="#a27841" stroke-width=".03"/>',
            1,
            i * 21,
          ),
        )}
        ${pair((d) => place(d * (a - 0.08), 0, panel(0.1, b, '#84502c')))}`;
    }
    case 'Grain store':
      return pair((d) => repeat(3, (i) => place(d * (w - 1.12), (i - 1) * h * 0.59, stacks(2), 0.86, 90)));
    case 'Weighing room':
      return (
        board(1.81, 0.84) +
        panel(1.42, 0.085, '#563732') +
        pair((d) => place(d * 1.1, 0, '<circle r=".56" fill="#d99b42"/><circle r=".42" fill="#ead189"/>')) +
        place(0, h - 1, stacks(3))
      );
    case 'Loading bay':
    case 'Hoist':
      return pair((d) => place(d * (w - 0.91), h - 1.1, p.preset === 'granary' ? sack : crate, 0.87));
    case 'Stockroom':
      return (
        pair((d) => place(d * (w - 1.1), h - 1.23, crate, 0.86)) + use('bookcase', w - 0.6, -1, 0.65, 90)
      );
    case 'Sales floor':
      return (
        place(
          0,
          2.31 - h,
          board(w * 0.61, 0.73) +
            panel(0.61, 0.43, '#fff1c7') +
            panel(0.035, 0.44, '#925437') +
            pair((d) =>
              place(
                d * 1.52,
                0,
                '<circle r=".24" fill="#d7a240"/><circle cx=".22" cy=".17" r=".14" fill="#ffe5a4"/>',
              ),
            ),
        ) +
        pair((d) => place(d * (w - 0.76), 0.69, stock, 0.92, 90) + place(d * w * 0.48, h - 1.32, stock, 0.85))
      );
  }
}
