import type { BuiltPlan, BuiltRoom } from './underground.js';
import { place, repeat, use } from './interior-svg.js';

type Space = Pick<BuiltRoom, 'use' | 'x' | 'y' | 'halfWidth' | 'halfHeight'>;
const pair = (draw: (d: number) => string) => draw(-1) + draw(1);
const panel = (w: number, h: number, fill: string) =>
  `<rect x="-${w}" y="-${h}" width="${2 * w}" height="${2 * h}" fill="${fill}"/>`;

// A stone rosette surrounds the crossing or the temple's central offering.
function mosaic(r: number, temple = false) {
  return place(
    0,
    0,
    `<g stroke="#624434" stroke-width=".055">
    <circle r="3" fill="#c39047"/><circle r="2.84" fill="#faf0cf"/>
    <circle r="2.66" fill="${temple ? '#24605e' : '#414b68'}"/>
    ${repeat(12, (i) =>
      place(
        0,
        0,
        `<path d="M0-2.55L.45-1.68 0-.68-.45-1.68Z" fill="${i % 2 ? '#d69349' : '#e7c06d'}"/>
      <path d="M0-2.24L.25-1.68 0-1.18-.25-1.68Z" fill="${temple ? '#fcf0c3' : '#a64439'}"/>
      <circle cy="-2.75" r=".095" fill="#98422f"/>`,
        1,
        i * 30,
      ),
    )}
    <circle r=".86" fill="#f0cf7e"/><circle r=".62" fill="#a84832"/>
    <path d="M0-.54L.21-.2 .54 0 .2 .2 0 .54-.2 .2-.54 0-.2-.2Z" fill="#ffeab0"/>
  </g>`,
    r / 3,
  );
}

function pews(w: number, h: number, ruined: boolean) {
  const rows = Math.floor((h * 2 - 2.4) / 1.46);
  const length = w - 2.2;
  const bench = `<path d="M0-.22H${length}V.24H0Z" fill="#8f4d2e"/>
    <path d="M.08-.13H${length - 0.08}" stroke="#e0a861" stroke-width=".14"/>
    <path d="M.09-.27V.31M${length - 0.09}-.27V.31" stroke-width=".16" stroke="#65422d"/>`;
  return pair((d) =>
    repeat(rows, (i) =>
      ruined && (i + d) % 3 === 0
        ? ''
        : place(
            d === 1 ? 1.36 : 0.84 - w,
            (i - (rows - 1) / 2) * 1.46,
            bench,
            1,
            ruined ? ((i % 3) - 1) * 6 : 0,
          ),
    ),
  );
}

function aisle(h: number, teal = false) {
  return `${panel(1.03, h, teal ? '#356361' : '#913c35')}
    ${pair((d) => `<path d="M${d * 0.85} -${h}V${h}" stroke="#f0c573" stroke-width=".08"/>`)}
    ${repeat(Math.floor(h), (i) => place(0, i * 2 - Math.floor(h) + 1, '<path d="M0-.38L.33 0 0 .38-.33 0Z" fill="none" stroke="#deb565"/>'))}`;
}

export function religiousArt(c: Space, p: BuiltPlan, ruined: boolean): string | undefined {
  const w = c.halfWidth,
    h = c.halfHeight,
    side = c.x < p.width / 2 ? -1 : 1;
  const runner = ruined ? '' : aisle(h, p.preset === 'temple');
  const candle = (x: number, y: number) => use('torch', x, y, 0.53);
  const font = `<circle r="1.16" fill="#927e68"/><circle r=".99" fill="#ffe9b9"/><circle r=".74" fill="#57939a"/>
    <path d="M-.51-.25Q-.14-.6 .35-.37" stroke="#c8e8d8" stroke-width=".12"/>`;
  switch (c.use) {
    case 'Temple hall':
      return (
        runner +
        mosaic(w * 0.55, true) +
        pair((d) =>
          pair((t) =>
            place(
              d * (w - 1.58),
              t * h * 0.58,
              `${panel(0.84, 0.65, '#9b6a3b')}${panel(0.68, 0.52, '#e5b979')}
        <circle r=".39" fill="#a65a32"/><circle r=".24" fill="#ecbb50"/>
        ${pair((k) => candle(k * 0.59, 0))}`,
            ),
          ),
        )
      );
    case 'Sanctuary':
    case 'Chancel':
    case 'Apse': {
      const temple = c.use === 'Sanctuary';
      return (
        runner +
        place(
          0,
          -0.43,
          `${panel(w - 0.95, 1.96, '#b49b78')}${panel(w - 1.12, 1.74, '#f7e4be')}
        <path d="M-2 1.83H2M-2 2.05H2M-2 2.27H2" stroke="#816c57" stroke-width=".12"/>
        ${use('altar', 0, 0, temple ? 1.16 : 0.96)}
        ${pair((d) => use('standard', d * (w - 1.81), 0, 0.79))}`,
        )
      );
    }
    case 'Portico':
      return runner + pair((d) => use('standard', d * (w - 2.4), -0.62, 0.84));
    case 'Colonnade':
      return pair((d) => candle(0, d * (h - 1.3)));
    case 'Nave':
      return runner + pews(w, h, ruined);
    case 'Narthex':
      return runner + pair((d) => place(d * (w - 1.67), 0.72, font, 0.48));
    case 'Crossing':
      return mosaic(Math.min(w, h) * 0.84);
    case 'Choir':
      return (
        runner +
        pair((d) =>
          repeat(
            5,
            (i) =>
              use('chair', d * (w - 1.6), (i - 2) * 1.37, 1.43, d * 90) +
              place(d * (w - 2.58), (i - 2) * 1.37, panel(0.22, 0.68, '#8f5738')),
          ),
        )
      );
    case 'Transept':
      return (
        place(side * (w - 1.48), 0, use('altar', 0, 0, 0.94), 1, side * 90) +
        place(-side * 1.4, 0, mosaic(2.17))
      );
    case 'Chapel':
      return runner + use('altar', 0, 1.26 - h, 0.72) + pair((d) => use('chair', d * (w - 0.94), 1.15, 0.96));
    case 'Baptistry':
      return mosaic(Math.min(w, h) * 0.82) + font;
    case 'Bell tower':
      return pair((d) => candle(d * (w - 0.69), h - 1));
    case 'Belfry':
      return place(
        0,
        0.96,
        `${pair((d) => place(0, d * 1.29, panel(w - 0.26, 0.16, '#77472c')))}
        <circle r="1.33" fill="#735332"/><circle r="1.18" fill="#c3974b"/>
        <circle r=".81" fill="#a07939"/><circle r=".65" fill="#deb463"/>
        ${panel(0.15, 1.59, '#5e4131')}<circle r=".23" fill="#41352b"/>`,
      );
    case 'Ringing chamber':
      if (w < 4.5)
        return place(
          0,
          1.18,
          panel(1.61, 0.19, '#78462d') +
            pair((d) =>
              place(d * 0.78, 0, '<circle r=".43" fill="#945827"/><circle r=".28" fill="#e2b95a"/>'),
            ),
        );
      return pair((d) =>
        place(
          d * w * 0.53,
          0,
          `${panel(1.24, 0.26, '#865130')}
        ${repeat(3, (i) => place(i - 0.96, 0, '<circle r=".31" fill="#e6bb75"/><circle r=".17" fill="#955435"/>'))}`,
        ),
      );
    case 'Organ loft':
      return place(
        0,
        1.27,
        `${panel(w - 1, 1.38, '#71402c')}
        ${repeat(2, (j) => repeat(11, (i) => place(((i - 5) * (w - 1.5)) / 5, j * 0.61 + 0.03, `<circle r=".28" fill="#d4ba80"/><circle r=".18" fill="#584b40"/>`)))}
        ${repeat(18, (i) => place((i - 8.5) * 0.21, -0.78, panel(0.1, 0.34, '#fcf2d3') + (i % 7 === 2 || i % 7 === 6 ? '' : place(0.1, 0.14, panel(0.066, 0.19, '#403635')))))}
        ${place(0, -1.82, panel(1.42, 0.23, '#a1683c'))}`,
      );
    case 'Side aisle':
    case 'Upper gallery':
      return w < h ? pair((d) => use('standard', side * (w - 0.74), d * (h - 1.53), 0.65)) : runner;
    case 'Vestry':
      return (
        use('bookcase', 0, p.preset === 'temple' ? h - 1.76 : 0.73 - h, 0.81) +
        use('desk', side * (w - 0.86), 0.22, 0.78, side * 90)
      );
    case 'Abbey church':
      return place(0, 0, aisle(w) + pews(h, w - 3.6, ruined) + use('altar', 0, 1.68 - w, 1), 1, 90);
    case 'Chapter house':
      return (
        mosaic(w * 0.57, true) + repeat(10, (i) => place(0, 0, use('chair', 0, 1 - w, 1.18), 1, 18 + i * 36))
      );
    case 'Scriptorium':
      return pair((d) => repeat(3, (i) => use('desk', d * (w - 1.7), (i - 1) * h * 0.57, 1.1, d * 90)));
    case 'Refectory':
      return pair((d) => repeat(2, (i) => use('supper', d * w * 0.49, (i - 0.5) * h * 0.88, 1.25, 90)));
    case 'Infirmary':
      return pair((d) => use('bed', d * (w - 1.12), 0, 0.92)) + use('desk', 0, h - 0.94, 0.86, 180);
    case 'Dormitory': {
      // A central gap in both rows keeps the doors clear.
      const length = Math.max(w, h),
        depth = Math.min(w, h);
      const count = Math.max(2, Math.floor((length - 1) / 2.38));
      return place(
        0,
        0,
        pair((d) =>
          pair((t) =>
            repeat(count, (i) =>
              use(
                'bed',
                t * (1 + ((length - 1) * (i + 0.5)) / count),
                d * (depth - 1.7),
                0.86,
                d === 1 ? 180 : 0,
              ),
            ),
          ),
        ),
        1,
        w > h ? 0 : 90,
      );
    }
    case 'Abbot’s quarters':
      return (
        use('bed', side * (w - 1.42), 1.86 - h, 0.92) +
        use('desk', -side * (w - 1.52), h - 1, 0.94, 180) +
        use('bookcase', 0, 1 - h, 0.79)
      );
    case 'Cloister':
      return '';
  }
}

export function cloisterGarden(p: BuiltPlan) {
  if (!p.garden) return '';
  const { x, y, halfWidth: w, halfHeight: h } = p.garden;
  return place(
    x,
    y,
    `<g id="cloister-garden">
    ${panel(w, h, '#ccbe92')}
    ${pair((a) =>
      pair((b) =>
        place(
          (a * w) / 2,
          (b * h) / 2,
          panel(w / 2 - 0.86, h / 2 - 0.86, '#698352') +
            panel(w / 2 - 1.22, h / 2 - 1.22, '#a2b572') +
            repeat(3, (i) => use('bush', 0, (i - 1) * (h / 2 - 2), 0.8, i * 31)) +
            pair((d) =>
              repeat(7, (i) =>
                place(
                  d * (w / 2 - 1.62),
                  ((i - 3) * (h / 2 - 1.65)) / 3,
                  `<circle r=".26" fill="#5f7945"/><circle r=".16" fill="${a === b ? '#efc571' : '#f5eac6'}" stroke="none"/>`,
                ),
              ),
            ),
        ),
      ),
    )}
    <circle r="1.94" fill="#e8d6b2"/>${use('well', 0, 0)}
  </g>`,
  );
}

// Only the active survey is selectable. A muted view of the nave gives
// the balconies a visible edge and preserves the full height of the hall.
export function overlook(p: BuiltPlan, furnished: boolean, ruined: boolean) {
  if (!p.openBelow) return '';
  return `<g id="open-below">${p.openBelow
    .map((c) =>
      place(
        c.x,
        c.y,
        `
    ${panel(c.halfWidth + 0.25, c.halfHeight + 0.25, '#bba886')}
    <g opacity=".53">${panel(c.halfWidth, c.halfHeight, '#f7e6c3')}
      ${panel(c.halfWidth, c.halfHeight, 'url(#courses)')}
      ${furnished ? religiousArt(c, p, ruined) : ''}
    </g>`,
      ),
    )
    .join('')}</g>`;
}
