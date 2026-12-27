import type { BuiltPlan, BuiltRoom, Roof } from './underground.js';
import { SeededRandom } from '../utils/random.js';

import { n, repeat, place, use } from './interior-svg.js';
import { isIndustrialPreset } from './industrial.js';
import { granaryBase, industrialArt, millDrive, millExterior } from './industrial-art.js';
import { isReligiousPreset } from './religious.js';
import { religiousArt, cloisterGarden, overlook } from './religious-art.js';

export function interiorDefs(ruined = false) {
  return `<pattern id="shingles" width="1.2" height=".8" patternUnits="userSpaceOnUse">
    <path d="M0 0H1.2M0 .4H1.2M0 .8H1.2M.27 0V.4M.87 .4V.8" stroke="#4d382c" stroke-width=".04" opacity=".48"/>
    <path d="M0 .06H1.2M0 .46H1.2" stroke="#ffe4b0" stroke-width=".05" opacity=".42"/>
  </pattern>
  <pattern id="boards" width="3.6" height="1.2" patternUnits="userSpaceOnUse">
    <rect width="3.6" height="1.2" fill="#e7b977"/>
    <path d="M0 0H3.6V.3H0Z M1 .6H3.6V.9H1Z" fill="#ffe2a3" opacity=".5"/>
    <path d="M0 .015H3.6M0 .3H3.6M0 .6H3.6M0 .9H3.6M.45 0V.3M2.8 .3V.6M1 .6V.9M2 .9V1.2" stroke="#915b32" opacity=".57" stroke-width=".026"/>
    <path d="M.2 .51Q.5 .45 .86 .5T2 .48M1.3 .74H2.6M3 .22H3.5M2.25 1.04Q2.4 .98 2.75 1.05" fill="none" stroke="#a36b40" stroke-width=".018" opacity=".46"/>
  </pattern>
  <pattern id="tiles" width=".86" height=".86" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width=".86" height=".86" fill="#f5e4bc"/><path d="M0 0H.43V.43H0ZM.43 .43H.86V.86H.43Z" fill="#c78a68"/>
  </pattern>
  <pattern id="court" width="1.5" height="1.5" patternUnits="userSpaceOnUse">
    <rect width="1.5" height="1.5" fill="#d5c8ac"/><path d="M0 0H1.5V1.5H0ZM.75 0V1.5M0 .75H1.5" fill="none" stroke="#a69c88" stroke-width=".04"/>
    <rect x=".04" y=".05" width=".67" height=".66" fill="#e5dbbd"/>
  </pattern>
  <g id="bush" stroke-width=".05" stroke="#45502e">
    <ellipse cx=".1" cy=".17" rx=".86" ry=".7" fill="#454022" stroke="none" opacity=".24"/>
    <path d="M-.82-.08Q-.92-.48-.48-.57Q-.38-.98 .13-.74Q.6-.88 .63-.43Q1-.21 .72 .17Q.88 .58 .34 .64Q-.06 .98-.3 .63Q-.78 .74-.69 .31Q-.98 .2-.82-.08Z" fill="#607849"/>
    <path d="M-.77-.13Q-.62-.61-.39-.43Q-.27-.84 .1-.58Q.45-.7 .57-.2Q.62 .13 .32 .19Q.06 .54-.3 .25Q-.68 .36-.77-.13Z" fill="#92a95b" stroke="none"/>
    <path d="M-.5-.18l.16-.16M.08-.29l.12 .19M.37 .35l.14-.16M-.2 .3l.09-.12" stroke="#d4da76" stroke-width=".12"/>
  </g>
  <g id="chair"><rect x="-.32" y="-.28" width=".64" height=".56" fill="#986239" rx=".06"/>
   <rect x="-.25" y="-.19" width=".5" height=".41" rx=".07" fill="#a04836"/>
   <path d="M-.32-.21H.32" stroke-width=".1"/></g>
  ${
    ruined
      ? `<g id="supper">
    <path d="M-1.54-.45H1.53V.02L.77-.14 1.05.12 .33.06 .31.39H-1.54Z" fill="#ae8457"/>
    <path d="M-1.52-.18H.81M-1.52.09H.15M-.35-.43L-.19-.21-.49-.07-.32.19"/>
    ${use('chair', -0.78, 0.64, 0.95, 145) + use('chair', 0.51, -0.66, 0.9, 15)}
    <path d="M.87.41L1.64.3 1.67.5 .56.59Z" fill="#a98a65"/>
  </g>`
      : `<g id="supper">
    ${repeat(3, (i) => use('chair', i - 0.99, -0.62, 0.82) + use('chair', i - 0.99, 0.62, 0.82, 180))}
    <rect x="-1.57" y="-.47" width="3.14" height=".94" fill="#ad683d" rx=".07"/>
    <rect x="-1.48" y="-.4" width="2.96" height=".8" fill="#e0a55c" stroke-width=".035"/>
    <path d="M-1.47 0H1.47" stroke="#b37b43" stroke-width=".04"/>
    ${repeat(3, (i) => `<circle cx="${i - 1}" cy="-.22" r=".15" fill="#fff7da"/><circle cx="${i - 1}" cy=".22" r=".15" fill="#fff7da"/>`)}
    <ellipse cx=".48" rx=".19" ry=".27" fill="#8d5434"/>
    <circle cx=".52" cy="-.08" r=".11" fill="#be452a"/><circle cx=".43" cy=".08" r=".1" fill="#9fa342"/>
  </g>
  `
  }<g id="hearth">
    <rect x="-1" y="-.44" width="2" height=".88" fill="#887869"/>
    <rect x="-.73" y="-.32" width="1.46" height=".67" fill="#46342e"/>
    <path d="M-.57 .18L.56-.13M-.52-.14L.49 .21" stroke="#c48756" stroke-width=".11"/>
    ${
      ruined
        ? `<path d="M-.6.2L-.43-.13-.05.09 .24-.08 .6.2Z" fill="#827668"/>`
        : `<path d="M-.36 .11L-.33-.27-.09-.06 .08-.34 .17-.01 .31-.2 .38 .18Z" fill="#fb8a32" stroke="#e45c26"/>
    <path d="M-.14 .16L0-.14 .17 .18Z" fill="#ffdf54" stroke="none"/>
    `
    }<path d="M-.99-.16H-.76M.76 .05H1M-.97 .14H-.74" />
  </g>
  <g id="desk">
    ${use('chair', 0, 0.49, 0.82, 180)}
    <rect x="-.98" y="-.38" width="1.96" height=".76" fill="#b57743"/>
    <path d="M-.73-.24L-.06-.16-.13 .27-.78 .16Z" fill="#fff0cc"/>
    <path d="M-.64-.12L-.19-.06M-.62 .01L-.31 .07" stroke-width=".026"/>
    <circle cx=".61" r=".14" fill="#343d47"/><path d="M.56 0Q.11-.09 .17-.43Q.59-.34 .56 0Z" fill="#f5e9c7"/>
  </g>
  <g id="settee">
    <rect x="-1" y="-.46" width="2" height=".92" rx=".18" fill="#35605b"/>
    <rect x="-.77" y="-.18" width="1.54" height=".58" rx=".1" fill="#669687"/>
    <path d="M0-.16V.38M-.75-.15H.75" stroke="#335451"/>
    <path d="M-.77-.03L-.41-.15-.28 .19-.62 .3Z" fill="#f4be68"/>
  </g>
  <g id="standard">
    <path d="M-.62-1H.62V.56L0 1.04-.62 .56Z" fill="#8f3229"/><path d="M-.47-.8H.47V.48L0 .85-.47 .48Z" stroke="#edc16c"/>
    <path d="M0-.55L.31-.06 0 .41-.31-.06Z" fill="#edc16c"/><path d="M-.92-1H.92" stroke="#a47639" stroke-width=".14"/>
  </g>
  <g id="rack">
    <rect x="-1.45" y="-.68" width="2.9" height="1.36" fill="#98603c"/>
    ${repeat(4, (i) => place(i * 0.66 - 0.99, 0, '<path d="M0 .64V.27M-.2 .29H.2" stroke-width=".12"/><path d="M-.09 .2V-.38L0-.62 .09-.38V.2Z" fill="#c9d5d7"/>'))}
  </g>
  <g id="well">
    <circle r="1.26" fill="#928573"/><circle r="1.12" fill="#e6d6b4"/>
    ${repeat(12, (i) => place(0, 0, '<path d="M0-1.26V-.82"/>', 1, i * 30))}
    <circle r=".81" fill="#467071"/><path d="M-.6-.25Q0-.83 .63-.19" stroke="#90babe"/>
    <path d="M-1 .16H1" stroke-width=".2" stroke="#9c6035"/>
    <path d="M-1-.25V.4M1-.25V.4" stroke-width=".24"/>
  </g>`;
}

function carpet(w: number, h: number, blue = false) {
  const width = w * 2,
    height = h * 2;
  return `<g stroke="#efc576" stroke-width=".04">
    <rect x="-${w}" y="-${h}" width="${width}" height="${height}" fill="${blue ? '#326560' : '#984136'}" stroke="#693828" stroke-width=".085"/>
    <rect x="${0.12 - w}" y="${0.12 - h}" width="${width - 0.24}" height="${height - 0.24}"/>
    <rect x="${0.23 - w}" y="${0.23 - h}" width="${width - 0.46}" height="${height - 0.46}" stroke-dasharray=".09 .07" stroke-width=".07"/>
    <path d="M0-.68L.62 0 0 .68-.62 0ZM0-.35L.32 0 0 .35-.32 0Z"/>
    ${repeat(4, (i) => place((i % 2 ? 1 : -1) * (w - 0.4), (i < 2 ? 1 : -1) * (h - 0.4), '<path d="M0-.11L.11 0 0 .11-.11 0Z" fill="#ffdb8a"/>'))}
  </g>`;
}

function furniture(c: BuiltRoom, p: BuiltPlan, ruined: boolean) {
  if (isIndustrialPreset(p.preset)) {
    const art = industrialArt(c, p, ruined);
    if (art !== undefined) return art;
  }
  if (isReligiousPreset(p.preset)) {
    const art = religiousArt(c, p, ruined);
    if (art !== undefined) return art;
  }
  const rug = ruined ? () => '' : carpet;

  const w = c.halfWidth,
    h = c.halfHeight;
  const castle = p.kind === 'castle';
  const both = (fn: (d: number) => string) => fn(-1) + fn(1);
  const side = c.x < p.width / 2 ? -1 : 1;
  const inner = (w - 0.9) * -side;
  const outer = (w - 0.9) * side;
  const north = 0.62 - h,
    south = h - 0.62;
  // Keep a clear path through the top and bottom doors, even when the
  // optional connecting door opens directly into a furnished room.
  const clearX = (dir: number, half: number) => {
    const door = p.fittings.find(
      (f) =>
        f.kind !== 'window' &&
        f.angle === 90 &&
        Math.abs(f.x - c.x) < w &&
        Math.abs(f.y - c.y - dir * h) < 0.6,
    );
    if (!door) return 0;
    const offset = door.x - c.x;
    return (
      Math.sign(-offset || 1) *
      Math.min(w - half - 0.14, Math.max(0, half + (castle ? 0.94 : 0.66) - Math.abs(offset)))
    );
  };
  const shelf = (y: number) => use('bookcase', clearX(-1, 1.1), y, 0.68);
  const pot = (x: number, y: number) =>
    ruined ? '' : `<circle cx="${x}" cy="${y}" r=".34" fill="#945437"/>` + use('bush', x, y, 0.38);
  const hasStair = c.shape === 'round' && p.links.some((l) => l.x === c.x && Math.abs(l.y - c.y) < h);
  switch (c.use) {
    case 'Taproom':
    case 'Drinking hall': {
      const tavern = c.use === 'Drinking hall';
      const barWidth = tavern ? Math.min(4.2, w - 1.8) : w * 0.38;
      const bar = place(
        tavern ? 0 : -w / 2,
        north + 1.16,
        `<g class="ale-counter">
        <rect x="-${barWidth}" y="-.46" width="${barWidth * 2}" height=".92" rx=".09" fill="#794128"/>
        <rect x="-${barWidth - 0.08}" y="-.38" width="${barWidth * 2 - 0.16}" height=".7" rx=".05" fill="#cb8746"/>
        <path d="M-${barWidth} .19H${barWidth}" stroke="#edbd7f"/>
        ${repeat(Math.floor(barWidth * 1.7), (i) =>
          place(
            i * 1.12 - barWidth + 0.74,
            0,
            `
          <circle cy=".85" r=".34" fill="#6b4330"/><circle cy=".81" r=".26" fill="#b45432"/>
          <circle cy="-.06" r=".14" fill="#fff1cc"/><circle cy="-.06" r=".095" fill="#915027"/><path d="M.13-.12q.21.08 0 .13"/>`,
          ),
        )}
        ${repeat(3, (i) => use('barrel', i * 1.08 - 1.08, -1.03, 0.5))}
      </g>`,
      );
      const aleTable = `${repeat(4, (i) => use('chair', Math.sin(i * 1.57) * 0.98, Math.cos(i * 1.57) * 0.98, 0.93, 180 - i * 90))}
        <circle r=".86" fill="#9d6139"/><circle r=".75" fill="#d39c59"/><path d="M-.7-.22H.7M-.7.22H.7" stroke="#a97042"/>
        ${repeat(3, (i) => place(0, 0, '<circle cx=".46" r=".16" fill="#f9dfaa"/><circle cx=".46" r=".1" fill="#8b482e"/>', 1, i * 120))}`;
      return (
        bar +
        use('hearth', tavern ? w - 0.69 : w * 0.54, tavern ? 0 : north + 0.1, 1.24, tavern ? 90 : 0) +
        both((d) => place(d * w * 0.53, h - 1.95, aleTable, 1.08)) +
        (!tavern && h > 5 ? both((d) => use('supper', d * w * 0.49, 0.52, 1.03)) : '') +
        (tavern
          ? both((d) => use('supper', d * w * 0.5, -0.74, 1.09, 90))
          : use('supper', w * 0.51, north + 2.17, 1.05) +
            both((d) => use('barrel', d * (w - 0.66), h - 0.79, 0.52)))
      );
    }
    case 'Reception':
      return (
        rug(1.35, h - 0.38, true) +
        use('desk', w - 2, -0.68, 1.13) +
        use('bookcase', w - 2, north, 1) +
        use('settee', 2 - w, north + 0.35, 1.24) +
        both((d) => pot(d * (w - 0.63), south))
      );
    case 'Cellar':
    case 'Cask store': {
      const rows = Math.max(1, Math.floor((w - (p.level === 0 ? 2.1 : 1.3)) / 1.22));
      return (
        both((d) =>
          repeat(rows, (i) =>
            place(
              d * (w - 0.86 - i * 1.22),
              north + 0.28,
              use('barrel', 0, 0, 0.62) + use('barrel', 0, 2 * h - 1.8, 0.58),
            ),
          ),
        ) + (h > 4 ? both((d) => repeat(3, (i) => use('barrel', d * (w - 2.5), i * 1.22 - 1.22, 0.59))) : '')
      );
    }
    case 'Guest room':
      return (
        rug(0.85, 1.46, true) +
        use('bed', 0.98 - w, south - 0.86, 0.79, 180) +
        use('desk', w - 0.94, south - 0.45, 0.74, 180) +
        use('bookcase', w - 0.44, north + 1.26, 0.62, 90) +
        pot(0.53 - w, north + 0.26)
      );
    case 'Back room':
      return (
        rug(w * 0.62, h * 0.56, true) +
        use('supper', 0, 0, 1.08) +
        use('hearth', clearX(-1, 1), north) +
        both((d) => use('barrel', d * (w - 0.74), south - 0.1, 0.57))
      );
    case 'Assembly hall':
    case 'Council room': {
      const assembly = c.use === 'Assembly hall';
      const benches = Math.floor((2 * h - 5) / 1.55);
      const length = w - 2.62;
      const bench = `<rect x="-${length / 2}" y="-.26" width="${length}" height=".52" rx=".08" fill="#84472a"/>
        <path d="M-${length / 2 - 0.08}-.14h${length - 0.16}" stroke-width=".15" stroke="#dd9e5b"/>
        ${both((d) => place(d * (length / 2 - 0.17), 0.06, '<circle r=".07" fill="#3e3428"/>'))}`;
      return (
        rug(1.28, h - 0.51, true) +
        `<g class="dais"><rect x="-${w - 1.24}" y="-${h - 0.4}" width="${2 * w - 2.48}" height="2.26" fill="#8d4e32"/>
          <path d="M-${w - 1.24} ${2.4 - h}H${w - 1.24}" stroke="#ebb865" stroke-width=".2"/></g>` +
        use('desk', 0, north + 0.97, 1.25, 180) +
        both(
          (d) =>
            use('standard', d * (w - 0.82), north + 0.92, 0.72) +
            use('column', d * (w - 0.77), south - 0.78, 0.75) +
            (assembly
              ? repeat(benches, (i) => place(d * (w / 2 + 0.54), 3.76 - h + i * 1.55, bench))
              : repeat(2, (i) => use('supper', d * w * 0.55, 4.74 - h + i * (h - 1.68), 1.1, 90))),
        )
      );
    }
    case 'Counting office':
      return (
        both((d) => use('desk', d * (w - 1.18), -d * (h - 1.12), 0.94, d < 0 ? 180 : 0)) +
        place(
          0,
          0,
          `<rect x="-.83" y="-.52" width="1.66" height="1.04" rx=".04" fill="#8d583a"/>
          <path d="M-.7-.39H.08V.39H-.7Z" fill="#feebbd"/><path d="M-.6-.21H-.02M-.6 0H-.02M-.6.21H-.02"/>
          ${repeat(4, (i) => `<circle cx="${0.29 + (i % 2) * 0.22}" cy="${0.18 - Math.floor(i / 2) * 0.33}" r=".12" fill="#ecbf50"/>`)}`,
        )
      );
    case 'Treasury':
      return (
        both((d) =>
          both((t) =>
            place(
              d * (w - 1.22),
              t * (h - 0.81),
              '<rect x="-.88" y="-.49" width="1.76" height=".98" rx=".1" fill="#65402a"/><path d="M-.61-.47V.47M.61-.47V.47" stroke="#bd9344" stroke-width=".17"/><rect x="-.16" y=".12" width=".32" height=".32" fill="#f1c65d"/>',
            ),
          ),
        ) + use('rack', outer, 0, 0.74, 90)
      );
    case 'Archives':
      return (
        both((d) => both((t) => use('bookcase', d * (w - 1.52), t * (h - 0.58), 0.76))) +
        use('desk', outer, 0, 0.74, 90 * side)
      );
    case 'Banquet hall':
      return (
        rug(w - 0.84, 1.79) +
        both((d) => use('supper', (d * (w - 0.96)) / 2, 0, Math.min(1.28, (w - 1.04) / 3.2))) +
        use('hearth', 0, north + 0.16, 1.34) +
        both((d) => use('standard', d * (w - 1.14), north + 0.84, 0.84))
      );
    case 'Reception hall':
      return (
        rug(1.42, h - 0.26) +
        both(
          (d) =>
            use('settee', d * (w - 1.03), 0.82, 1.28, d * 90) +
            use('column', d * 2.16, south - 0.66, 0.82) +
            pot(d * (w - 0.78), south),
        )
      );
    case 'Servants’ hall':
      return (
        use('supper', 0, 0, 1, 90) +
        use('hearth', 0, south) +
        both((d) => use('barrel', d * (w - 0.83), north + 0.19, 0.58))
      );
    case 'Private suite':
      return (
        rug(2.64, 1.8, true) +
        use('bed', -w + 2, north + 1.55, 1.16) +
        use('bed', -w + 3.87, north + 1.55, 1.16) +
        use('settee', w - 1.04, -0.75, 1.4, 90) +
        use('desk', w - 2, south - 0.44, 1.18, 180) +
        use('hearth', w - 2, north + 0.13, 1.16) +
        both((d) => pot(d * (w - 0.78), south))
      );
    case 'Entrance hall':
    case 'Landing':
      if (p.preset && w > 4)
        return (
          rug(1.24, h - 0.39, true) +
          both((d) =>
            use(
              'settee',
              d * (w - 1.68),
              p.preset === 'inn' ? south - 0.64 : north + 0.46,
              0.96,
              p.preset === 'inn' ? 180 : 0,
            ),
          )
        );
      return rug(0.88, h - 0.47, true) + both((d) => pot(2.24 * d, north)) + pot(-2.14, south);
    case 'Dining room':
      if (p.preset === 'inn')
        return (
          rug(1.64, h - 0.9) +
          both((d) => use('supper', 0, d * h * 0.42, 1.12, 90)) +
          both((d) => pot(d * (w - 0.55), south))
        );
      return rug(1.28, 1.76) + use('supper', 0, 0, 1.05, 90) + pot(2, north) + pot(-2, north);
    case 'Kitchen':
      if (castle && h > 4)
        return (
          use('hearth', -side * 1.62, north + 0.38, 1.25) +
          use('supper', -side * 2.25, 3.1, 0.92, 90) +
          both((d) => use('barrel', side * (w - 1.1), 3.4 + d * 0.9, 0.82)) +
          use('desk', -side * 2.3, -2.6, 0.88, side * 90)
        );
      return (
        use('hearth', 0, north) +
        use('supper', clearX(1, 1.06), south - 0.22, 0.67) +
        use('barrel', outer, north + 0.25, 0.52) +
        use('barrel', outer, north + 1.17, 0.43) +
        pot(inner, north)
      );
    case 'Parlour':
      return (
        rug(w * 0.63, h * 0.53, true) +
        use('settee', clearX(1, 1), south, 1, 180) +
        use('hearth', 0, north) +
        both((d) => use('chair', d * (w - 0.56), -0.91, 1.1, d * 90))
      );
    case 'Bedroom':
    case 'Nursery': {
      const size = c.use === 'Nursery' ? 0.48 : castle ? 0.94 : 0.66;
      return (
        rug(0.91, 1.08, true) +
        use('bed', outer, north + size * 0.8, size) +
        use(
          'bed',
          outer + (c.use === 'Nursery' ? -side * 1.25 : 0),
          c.use === 'Nursery' ? north + size * 0.8 : south - size * 0.8,
          size,
          c.use === 'Nursery' ? 0 : 180,
        ) +
        use('desk', inner, north, 0.66) +
        pot(inner, south)
      );
    }
    case 'Study':
    case 'Library':
      if (castle && w > 4 && h > 4)
        return (
          rug(2.35, 1.9, true) +
          both(
            (d) =>
              both((t) => use('bookcase', d * (w - 2.12), t * (h - 0.8), 0.95)) +
              use('desk', d * 2.82, d * 2.9, 1, d === 1 ? 180 : 0),
          )
        );
      return (
        rug(1.03, 1.1) +
        shelf(north) +
        use('desk', clearX(1, 0.82), south - 0.14, 0.82, 180) +
        both((d) => pot(d * (w - 0.61), north))
      );
    case 'Pantry':
      if (castle && w < 2)
        return both((d) => use('barrel', 0, d * 3, 0.81) + use('barrel', 0, d * 4.54, 0.74));
    case 'Storeroom':
    case 'Workshop':
      if (castle && h > 4 && w > 4)
        return both(
          (d) =>
            both(
              (t) =>
                use('barrel', d * (w - 1.2), t * (h - 1.14), 0.85) +
                use('barrel', d * (w - 2.9), t * (h - 1.18), 0.81),
            ) +
            use('bookcase', d * (w - 0.8), -2.18, 0.76, 90) +
            use('desk', d * (w - 1.25), 2, 1, d * 90),
        );
      return both(
        (d) =>
          use('barrel', outer, d * (h - 0.81), 0.7) +
          use('barrel', outer - side * 1.16, d * (h - 0.67), 0.53) +
          use('bookcase', inner, d * (h - 0.48), 0.57),
      );
    case 'Strongroom':
    case 'Wardrobe': {
      const art =
        c.use === 'Wardrobe'
          ? use('bookcase', 0, 0, 0.8)
          : `<rect x="-1.04" y="-.69" width="2.08" height="1.38" rx=".1" fill="#87522c"/>
        <path d="M-.72-.65V.65M.72-.65V.65M-1 0H1" stroke="#dba948" stroke-width=".19"/>
        <rect x="-.2" y="-.14" width=".4" height=".4" fill="#f2c654"/>`;
      return both((d) => place(w > h ? d * 4.13 : 0, w > h ? 0 : d * 4.13, art, 1, w > h ? 90 : 0));
    }
    case 'Stair tower':
      return both((d) => use('torch', 3.4 * d, 1.98, 0.87)) + use('column', 0, 3.31, 0.93);
    case 'Watchtower':
      if (hasStair) return both((d) => use('torch', 3.48 * d, 1.88, 0.85)) + use('rack', 0, 3.6, 0.95);
      return (
        both((d) => use('torch', 3.54 * d, c.y < p.height / 2 ? -1.92 : 1.92, 0.85)) +
        use('barrel', -2.8, c.y < p.height / 2 ? 2.6 : -2.6, 0.79) +
        use('barrel', -1.55, c.y < p.height / 2 ? 3.21 : -3.21, 0.63)
      );
    case 'Gallery':
      return (
        rug(w - 0.8, 0.89, true) +
        both(
          (d) =>
            both((t) => use('column', d * 2.4, t * (h - 0.77), 0.84)) +
            use('standard', d * (w - 2), 1.9, 0.74),
        )
      );
    case 'Stables': {
      const stalls = repeat(3, (i) =>
        place(
          0,
          (i - 1) * 2.96,
          `<path d="M-1.9-1.45H1.9V1.45H-1.9" stroke="#684425" stroke-width=".24" fill="#c19252"/>
        <path d="M.65-.72L1.4-.96 1.45.64 .86.9Z" fill="#f0cf76"/>
        <path d="M-.9-.62l.7.17m-.42.28.79.21m-.92.28.6.19" stroke="#f5d88a" stroke-width=".14"/>`,
        ),
      );
      return (
        place(side * (w - 2.02), 0, stalls, 1, side === 1 ? 0 : 180) +
        both((d) => use('barrel', -side * (w - 1.14), d * (h - 1.24), 0.87))
      );
    }
    case 'Inner ward':
    case 'Courtyard':
      return '';
    case 'Great hall':
    case 'Throne room': {
      const royal = c.use === 'Throne room';
      const dais = `<path d="M-4 ${-h}V${2.9 - h}H4V${-h}" fill="#bfaa82"/>
        ${repeat(3, (i) => `<path d="M-3 ${2.9 - h + i * 0.3}h6" stroke-width=".18" stroke="#89775c"/>`)}`;
      const head = royal ? use('chair', 0, north + 1, 2.45) : use('supper', 0, north + 1, 1.48);
      return (
        rug(2.26, h - 0.23) +
        dais +
        head +
        both(
          (d) =>
            use('standard', d * 3.12, north + 0.94, 1.19) +
            both(
              (t) =>
                use('column', d * (w - 2.35), t * (h - 1.84), 1.22) + use('column', d * 3.66, t * 3.28, 1.05),
            ) +
            (royal
              ? use('torch', d * 6.36, -2.52, 1.4) + use('torch', d * 6.36, 2.52, 1.4)
              : both((t) => use('supper', d * w * 0.55, t * 2.86, 1.22, 90))),
        )
      );
    }
    case 'Winch room': {
      // Iron-bound drum and twin chains above the portcullis slots.
      const drum = `<path d="M-1.28-.5H1.28V.5H-1.28Z" fill="#563f2c"/>
        <path d="M-.98-.62H.98V.62H-.98Z" fill="#b37a4d"/>
        <path d="M-.95-.58H.95M-.95-.25H.95" stroke="#edc997"/>
        ${both((d) => place(d * 0.7, 0, '<path d="M0-.68V.68" stroke-width=".45" stroke="#453932"/><path d="M0-.6V1.54" stroke="#ceb887" stroke-width=".16" stroke-dasharray=".12 .09"/>'))}
        <path d="M-1.45 1.43H1.45" stroke-width=".28"/>`;
      if (h === 2) return place(-w + 1.66, 0, drum, 1, 90) + use('rack', w - 1.47, 0, 0.81, 90);
      if (w > h) return both((d) => place(d * 4.12, h - 1.62, drum, 0.84));
      return place(0, h - 1.72, drum);
    }
    case 'Gatehouse':
      if (w > h) return both((d) => both((t) => use('torch', d * (w - 1.1), t * (h - 0.67), 0.67)));
      return both((d) => both((t) => use('torch', d * 1.42, t * 3.75, 0.77)));
    case 'Guard post':
      if (hasStair) return use('rack', 0, 3.72, 1.28) + both((d) => use('torch', d * 3.42, 1.84, 0.86));
      if (w > h) return use('standard', 3.92, 0, 0.88, 90) + use('rack', -3.9, 0, 0.8, 90);
      if (w < 2) return use('standard', 0, 3.9, 0.84) + use('rack', 0, -4.1, 0.65);
      return (
        use('standard', 0, -3.9, 1.16) +
        use('rack', 0, 3.72, 1.28) +
        use('desk', side * 3.38, 0, 0.93, 90 * side)
      );
    case 'Chapel':
      return (
        rug(1.4, h - 0.25, true) +
        use('altar', clearX(-1, 1.36), north + 0.48, 0.68) +
        both((d) => use('chair', d * 1.7, 2.46, 1.2))
      );
    case 'Armoury':
      if (w < 2) return both((d) => use('rack', 0, d * 3.41, 1.1, 90));
      return both(
        (d) =>
          use('rack', clearX(d, 1.4), d * (h - 1), 0.92) +
          use('standard', clearX(d, 1.4) > 0 ? 1 - w : d * (w - 1), d * (h - 1.3), 0.8),
      );
    case 'Barracks':
      return both((d) => both((t) => use('bed', d * (w - 1.25), t * (h - 1.6), 0.88, t < 0 ? 0 : 180)));
    case 'Guardroom':
      if (w < 4)
        return (
          use('rack', -1.5 * side, north + 0.46) +
          use('desk', side * 2.12, south - 0.6, 1, 180) +
          use('standard', -side * 2.4, south - 0.8)
        );
      return (
        both((d) => use('rack', clearX(d, 1.4), d * (h - 1), 0.95)) +
        use('desk', clearX(-1, 1.4) > 0 ? 1.24 - w : w - 1.24, north + 0.38, 0.88)
      );
    default:
      return '';
  }
}

// Roofs are a separate layer. No covered room participates in picking,
// content placement or the walkable grid on this floor.
function roof(r: Roof, castle: boolean): string {
  if (!r.round && r.halfWidth > r.halfHeight)
    return place(
      r.x,
      r.y,
      roof({ ...r, x: 0, y: 0, halfWidth: r.halfHeight, halfHeight: r.halfWidth }, castle),
      1,
      90,
    );
  const w = r.halfWidth + (castle ? 0.45 : 0.25),
    h = r.halfHeight + (castle ? 0.45 : 0.25);
  if (r.round) {
    const spire = repeat(16, (i) =>
      place(
        0,
        0,
        `<path d="M0 0L0-6.2A6.2 6.2 0 0 1 2.38-5.73Z" fill="${i < 6 ? '#647887' : i < 10 ? '#586573' : '#8996a0'}" stroke-width=".08"/>`,
        1,
        i * 22.5,
      ),
    );
    return place(
      r.x,
      r.y,
      `<circle r="6.45" fill="#585650"/>${spire}
      ${repeat(8, (i) => `<circle r="${0.74 * (1 + i)}" stroke="#455568" stroke-width=".07" opacity=".64"/>`)}
      <circle r=".57" fill="#c09758"/>`,
    );
  }
  const end = w - h;
  const outline = `M-${w} -${h}H${w}V${h}H-${w}Z`;
  const ridge = `M0 ${end}V${-end}`;
  return place(
    r.x,
    r.y,
    `<path d="${outline}" fill="#a8634b" stroke-width=".19"/>
    <path d="M-${w} -${h}H${w}L0 ${end}Z" fill="#d6966f"/>
    <path d="M${w} -${h}V${h}L0 ${-end}V${end}Z" fill="#92523f"/>
    <path d="M-${w} -${h}V${h}L0 ${-end}V${end}Z" fill="#c47d5f"/>
    <path d="${outline}" fill="url(#shingles)"/>
    <path d="M-${w} -${h}L0 ${end} ${w} -${h}M-${w} ${h}L0 ${-end} ${w} ${h}${ridge}" stroke="#734832" stroke-width=".26"/>
    <path d="${ridge}" stroke="#f2b178" stroke-width=".12"/>`,
  );
}

function bailey(p: BuiltPlan, furnished: boolean) {
  if (!p.court) return '';
  if (p.court.yards) {
    const path = (points: { x: number; y: number }[]) => 'M' + points.map((q) => q.x + ' ' + q.y).join('L');
    return p.court.yards
      .map(({ outline, holes, route, centre, use }) => {
        const road = path(route);
        const floor = [outline, ...holes].map((points) => path(points) + 'Z').join('');
        const well = use === 'Inner ward' || p.court!.yards!.length === 1;
        return `<path d="${floor}" fill="url(#court)" fill-rule="evenodd" stroke="none"/>
      <path d="${road}" stroke="#a79475" stroke-width="3.6"/>
      <path d="${road}" stroke="#ece1c5" stroke-width="3.3"/>
      ${furnished && well ? place(centre.x + 7, centre.y - 2, '<use href="#well"/>', 1.28) : ''}`;
      })
      .join('');
  }
  const { outline, centre, gate } = p.court;
  const edge = 'M' + outline.map((q) => q.x + ' ' + q.y).join('L') + 'Z';
  const { x, y } = centre;
  // The approach leads from the portcullis to the hall doors. The well
  // and training yard stay on opposite sides of the road.
  const path = `M${x} ${outline[0].y}V${y - 4}L${gate.x} ${y + 4}V${gate.y - 6}`;
  const radius = outline[0].x - x;
  const top = outline[0].y - y;
  const side = gate.x > x ? 1 : -1;
  const well = use('well', -side * (radius - 4), top + 6, 1.55);
  const training = place(
    -side * (radius - 3),
    4,
    `<circle r="4.1" fill="#c7b184" stroke="#a1916e"/>
    <circle r="3.5" stroke="#f9eac4" stroke-width=".18" stroke-dasharray=".54 .23"/>
    <path d="M-2 0H2M0-2V2" stroke="#76502d" stroke-width=".37"/>
    <circle r=".78" fill="#8c5630"/><circle r=".51" fill="#d09a55"/>`,
  );
  const targets = repeat(3, (i) =>
    place(
      side * (radius - 4),
      top + 4 + i * 3.2,
      `<path d="M-.87-.8L.87.8M-.87.8L.87-.8" stroke-width=".29"/>
    <circle r=".95" fill="#bc8a49"/><circle r=".74" fill="#f2ddac"/>
    <circle r=".48" fill="#aa422c"/><circle r=".22" fill="#ffe4b0"/>`,
    ),
  );
  return `<path d="${edge}" fill="url(#court)" stroke="none"/>
    <path d="${path}" stroke="#9b8966" stroke-width="4.27"/>
    <path d="${path}" stroke="#efe1c1" stroke-width="3.94"/>
    <path d="${path}" stroke="#b7a689" stroke-width="3.1" stroke-dasharray=".08 1.08"/>
    ${furnished ? place(x, y, well + targets + training) : ''}`;
}

// On the walk level the survey clips the stone paving at room thresholds.
// Higher floors retain a faded view of the parapets and the deck below.
function battlements(p: BuiltPlan) {
  if (!p.court || p.level < 2) return '';
  const { outline, yards, innerGate, walkWidth } = p.court;
  const path = (ring: typeof outline) => 'M' + ring.map((a) => a.x + ' ' + a.y).join('L') + 'Z';
  const wards = yards ?? [{ outline, holes: [] }];
  const runs = wards.map((yard) => path(yard.outline)).join('');
  const clip = wards
    .map((yard) => `<path d="${[yard.outline, ...yard.holes].map(path).join('')}" clip-rule="evenodd"/>`)
    .join('');
  const cross = innerGate ? `M${outline[0].x} ${innerGate.y}H${2 * innerGate.x - outline[0].x}` : '';
  return `<g id="wall-walk" opacity="${p.level === 2 ? 1 : 0.56}">
    <title>Wall walk</title>
    <clipPath id="wards">${clip}</clipPath>
    <g clip-path="url(#wards)" stroke-linejoin="round">
      <path d="${runs + cross}" stroke="#6f6656" stroke-width="${walkWidth * 2 + 0.28}"/>
      <path d="${runs + cross}" stroke="#c9b99a" stroke-width="${walkWidth * 2}"/>
      <path d="${runs + cross}" stroke="url(#courses)" stroke-width="${walkWidth * 2}"/>
    </g></g>`;
}

function curtain(p: BuiltPlan) {
  if (!p.court) return '';
  // Draw the wall walk and crenellations on the survey segments. Using
  // the same lines on upper floors keeps the lower defences in register.
  const runs = p.court.curtains.map(([a, b]) => `M${a.x} ${a.y}L${b.x} ${b.y}`).join('');
  return `<g opacity="${p.level === 1 ? 1 : 0.74}" stroke-linecap="butt">
    <path d="${runs}" transform="translate(.45 .66)" stroke="#564435" stroke-width="2.46" opacity=".32"/>
    <path d="${runs}" stroke-width="2.6"/>
    <path d="${runs}" stroke="#928774" stroke-width="2.22"/>
    <path d="${runs}" stroke="#c5ba9e" stroke-width="1.66"/>
    <path d="${runs}" stroke="#665b50" stroke-width="2.96" stroke-dasharray="1.38 1.14"/>
    <path d="${runs}" stroke="#ecdfbf" stroke-width="2.62" stroke-dasharray="1.1 1.42" stroke-dashoffset="-.14"/>
  </g>`;
}
function yard(p: BuiltPlan, furnished: boolean) {
  if (p.level === 0) return '';
  const rng = new SeededRandom(p.seed ^ 0x8b270);
  const castle = p.kind === 'castle',
    w = p.width,
    h = p.height;
  const size = castle ? 1.15 : 0.64;
  const approachX = p.court?.gate.x ?? (p.level === 1 ? p.entrance.x : w / 2);
  let leaves = '';
  for (const d of [-1, 1]) {
    const x = d === -1 ? 1.1 : w - 1.1;
    for (let i = 0; i < 4; i++) {
      const y = 2 + (h - 4) * rng.float();
      leaves +=
        use('bush', x, y, size, 0.1 + i * 70) + use('bush', x + d * 0.42, y + size * 0.78, size * 0.62);
    }
    if (!p.court?.yards)
      leaves += use('bush', approachX + d * (castle ? 5 : 2.77), h - (castle ? 1.9 : 1.28), size * 1.19);
  }
  const approach =
    p.level === 1
      ? place(
          approachX,
          h,
          `<path d="M-1.32 0V-${p.preset === 'manor' ? 6 : 4}H1.32V0" fill="url(#court)" stroke="#907960"/>
    ${repeat(3, (i) => `<rect x="-1.18" y="${-1.38 - 0.33 * i}" width="2.36" height=".32" fill="#f4e2be"/>`)}`,
          castle ? 1.55 : 1,
        )
      : '';
  const below = p.level > 1 ? bailey(p, furnished) : '';
  // Twin hoists carry the timber bridge all the way to the outer portcullis.
  const bridge = p.court?.yards
    ? place(
        0,
        p.court.gate.y,
        `<path d="M0-1.9H4V1.9H0Z" fill="#a57344"/>
      ${repeat(7, (i) => `<path d="M${0.52 * i}-1.9v3.8" stroke-width=".13"/>`)}`,
      )
    : p.court
      ? place(
          p.court.gate.x,
          h,
          `
    <path d="M-2.05 0V-5H2.05V0Z" fill="#af794b" stroke-width=".18"/>
    ${repeat(9, (i) => `<path d="M-2 -${0.54 * i}h4" stroke="#6d4228"/>`)}
    ${[-1, 1].map((d) => place(d * 1.78, 0, '<path d="M0 0V-5" stroke="#563b2d" stroke-width=".33"/><path d="M0 0V-5" stroke="#d69f63" stroke-width=".12"/><circle cy="-4.4" r=".31" fill="#827561"/>')).join('')}`,
        )
      : approach;
  // Adjacent ranges share a ridge on the same roof plane.
  const runs: Roof[] = [];
  for (const section of [...(p.roofs ?? [])].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const prev = runs.at(-1);
    if (
      prev &&
      !prev.round &&
      !section.round &&
      prev.y === section.y &&
      prev.x + prev.halfWidth + 1 === section.x - section.halfWidth
    ) {
      prev.x += section.halfWidth + 0.5;
      prev.halfWidth += section.halfWidth + 0.5;
    } else runs.push({ ...section });
  }
  const roofs = runs.map((r) => roof(r, castle)).join('');
  return `<g stroke-width="${castle ? 0.13 : 0.066}">${bridge}${leaves}
    <g opacity=".62">${below}</g><g opacity=".83">${roofs}</g>
  </g>`;
}

export function drawBuilding(p: BuiltPlan, furnished: boolean, ruined = false) {
  const castle = p.kind === 'castle';
  const religious = isReligiousPreset(p.preset);
  const stone = castle || religious || p.level === 0 || (p.preset === 'smithy' && p.level === 1);
  const weight = castle ? 2.2 : 1;
  const decay = new SeededRandom(p.seed ^ p.level ^ 0x37a94);
  let finish = '',
    equipment = '',
    turrets = '';
  for (const c of p.chambers) {
    const w = c.halfWidth,
      h = c.halfHeight;
    if (castle && c.shape === 'round') {
      turrets += place(
        c.x,
        c.y,
        `<circle r="6.8" stroke-width=".19" fill="#635b51"/>
      <circle r="6.22" stroke-width="1" stroke="#afa893" stroke-dasharray=".89 .13"/>
      <circle r="5.59" stroke-width=".15" fill="#ecd9b3"/>
      ${repeat(16, (i) => place(0, 0, '<path d="M-.45-6.44V-7.12H.45V-6.44Z" fill="#e0d5b5" stroke-width=".12"/>', 1, i * 22.5))}`,
      );
    }
    const tiles = c.use === 'Kitchen' || c.use === 'Pantry' || c.use === 'Chapel';
    if (tiles)
      finish += `<rect x="${c.x - w}" y="${c.y - h}" width="${w * 2}" height="${h * 2}" fill="url(#tiles)" stroke="none"/>`;
    if (c.use === 'Courtyard') finish += bailey(p, furnished && !ruined);
    if (furnished) {
      const stripped = ruined && decay.bool(0.36);
      // In a south range the dais faces north, towards the yard entrance.
      const reverse =
        (c.use === 'Great hall' || c.use === 'Throne room') && p.court && c.y > p.court.centre.y;
      equipment += place(
        c.x,
        c.y,
        `<title>${c.use}</title>${stripped ? '' : furniture(c, p, ruined)}`,
        1,
        reverse ? 180 : 0,
      );
    }
  }
  const fixtures = p.fittings
    .map(({ x, y, angle, kind }) => {
      if (kind === 'pillar') return use('column', x, y, religious ? 0.94 : 0.61);
      if (kind === 'window' && religious)
        return place(
          x,
          y,
          `<rect x="-.29" y="-.84" width=".58" height="1.68" fill="#528596"/>
          <path d="M-.26-.32H.26V.32H-.26Z" fill="#ac4e42"/><path d="M0-.29L.2 0 0 .29-.2 0Z" fill="#ebc969"/>
          <path d="M0-.84V-.32M0 .32V.84M-.36-.84H.36M-.36.84H.36" stroke-width=".11"/>`,
          1,
          angle,
        );
      const win = kind === 'window',
        gate = kind === 'gate';
      const half = gate ? 1.52 : castle ? 0.76 : win ? 0.77 : 0.51;
      const depth = castle ? 0.56 : 0.28;
      if (win && castle && p.level === 1)
        return place(
          x,
          y,
          '<path d="M-.74-.52L-.04-.14H.72V.14H-.04L-.74.52Z" fill="#423c35"/><path d="M-.07-.37V.37" stroke="#1e211e" stroke-width=".16"/>',
          1,
          angle + (angle === 0 && x < p.width / 2 ? 180 : 0),
        );
      if (gate && !castle)
        return place(
          x,
          y,
          `<rect x="-1.51" y="-.31" width="3.02" height=".62" fill="#925730"/>
          <path d="M0-.31V.31M-1.45 0H1.45" stroke="#462d24" stroke-width=".08"/>
          <path d="M-1.43-.24L-.16.22M.16.22L1.43-.24" stroke="#efbe7b" stroke-width=".08"/>`,
        );
      if (gate && castle)
        return place(
          x,
          y,
          `<rect x="-.48" y="-1.59" width=".96" height="3.18" fill="#795137"/>
        <path d="M-.43 0H.43 M-.27-1.55V1.55M.27-1.55V1.55" stroke="#443934" stroke-width=".17"/>
        ${repeat(8, (i) => `<path d="M-.52 ${i * 0.4 - 1.4}h1.04" stroke-width=".12"/>`)}
        <path d="M-.74-1.62H.74M-.74 1.62H.74" stroke-width=".27"/>`,
          1,
          angle,
        );
      return place(
        x,
        y,
        `<rect x="-${depth}" y="-${half}" width="${2 * depth}" height="${2 * half}" fill="${win ? '#a7d6d6' : '#a3683d'}"/>
      ${
        win
          ? `<path d="M0-${half}V${half}M-${depth} 0H${depth}"/>`
          : `<path d="M0-${half}V${half}" stroke="#e7ba72" stroke-width=".1"/>
       <circle cy="${half * 0.55}" r=".09" fill="#ffeb9e"/>`
      }
       ${repeat(2, (i) => `<path d="M-${depth + 0.08} ${i ? half : -half}h${2 * depth + 0.16}" stroke-width=".16"/>`)}`,
        1,
        angle,
      );
    })
    .join('');
  return `<g stroke-width="${castle ? 0.1 : 0.052}">
    ${yard(p, furnished && !ruined)}
    ${granaryBase(p)}${millExterior(p, ruined)}
    ${cloisterGarden(p)}${overlook(p, furnished, ruined)}
    ${p.level > 2 ? battlements(p) : ''}
    <use href="#rim" x=".22" y=".31" stroke="#534428" stroke-width="${weight + 0.2}" opacity=".23"/>
    <use href="#rim" stroke-width="${weight}"/>
    <use href="#rim" stroke="${stone ? '#938b7a' : '#97623f'}" stroke-width="${weight * 0.74}"/>
    ${castle ? '<use href="#rim" stroke="#d0c4a6" stroke-width="1.2" stroke-dasharray=".96 .1"/>' : ''}
    ${turrets}
    <use href="#rim" fill="${stone ? '#f3dfb9' : 'url(#boards)'}" stroke-width="${castle ? 0.15 : 0.074}"/>
    <g clip-path="url(#excavation)">
      ${stone ? '<use href="#rim" fill="url(#courses)" stroke="none"/>' : ''}
      ${finish}
      ${p.level === 2 ? battlements(p) : ''}
      <use href="#rim" stroke-width="${castle ? 1.28 : 0.58}" stroke="#442e22" opacity=".17"/>
      <use href="#rim" stroke-width="${castle ? 0.45 : 0.22}" stroke="#442e22" opacity=".25"/>
      ${millDrive(p, ruined)}
      ${equipment}
    </g>
    ${curtain(p)}
    ${fixtures}
  </g>`;
}
