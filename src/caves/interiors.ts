import type { BuiltPlan, BuiltRoom, Roof } from './underground.js';
import { SeededRandom } from '../utils/random.js';

const n = (x: number) => Number(x.toFixed(3));
const repeat = (count: number, draw: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join('');
const place = (x: number, y: number, art: string, scale = 1, angle = 0) =>
  `<g transform="translate(${n(x)} ${n(y)}) rotate(${angle}) scale(${scale})">${art}</g>`;
const use = (name: string, x: number, y: number, scale = 1, angle = 0) =>
  place(x, y, `<use href="#${name}"/>`, scale, angle);

export function interiorDefs() {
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
  <g id="supper">
    ${repeat(3, (i) => use('chair', i - 0.99, -0.62, 0.82) + use('chair', i - 0.99, 0.62, 0.82, 180))}
    <rect x="-1.57" y="-.47" width="3.14" height=".94" fill="#ad683d" rx=".07"/>
    <rect x="-1.48" y="-.4" width="2.96" height=".8" fill="#e0a55c" stroke-width=".035"/>
    <path d="M-1.47 0H1.47" stroke="#b37b43" stroke-width=".04"/>
    ${repeat(3, (i) => `<circle cx="${i - 1}" cy="-.22" r=".15" fill="#fff7da"/><circle cx="${i - 1}" cy=".22" r=".15" fill="#fff7da"/>`)}
    <ellipse cx=".48" rx=".19" ry=".27" fill="#8d5434"/>
    <circle cx=".52" cy="-.08" r=".11" fill="#be452a"/><circle cx=".43" cy=".08" r=".1" fill="#9fa342"/>
  </g>
  <g id="hearth">
    <rect x="-1" y="-.44" width="2" height=".88" fill="#887869"/>
    <rect x="-.73" y="-.32" width="1.46" height=".67" fill="#46342e"/>
    <path d="M-.57 .18L.56-.13M-.52-.14L.49 .21" stroke="#c48756" stroke-width=".11"/>
    <path d="M-.36 .11L-.33-.27-.09-.06 .08-.34 .17-.01 .31-.2 .38 .18Z" fill="#fb8a32" stroke="#e45c26"/>
    <path d="M-.14 .16L0-.14 .17 .18Z" fill="#ffdf54" stroke="none"/>
    <path d="M-.99-.16H-.76M.76 .05H1M-.97 .14H-.74" />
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

function rug(w: number, h: number, blue = false) {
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

function furniture(c: BuiltRoom, p: BuiltPlan) {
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
        f.kind !== 'window' && f.angle === 90 && Math.abs(f.x - c.x) < w && Math.abs(f.y - c.y - dir * h) < 0.6,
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
    `<circle cx="${x}" cy="${y}" r=".34" fill="#945437"/>` + use('bush', x, y, 0.38);
  switch (c.use) {
    case 'Entrance hall':
    case 'Landing':
      return rug(0.88, h - 0.47, true) + both((d) => pot(2.24 * d, north)) + pot(-2.14, south);
    case 'Dining room':
      return rug(1.28, 1.76) + use('supper', 0, 0, 1.05, 90) + pot(2, north) + pot(-2, north);
    case 'Kitchen':
      if (castle && h > 4)
        return (
          use('hearth', -2, north + 0.38, 1.25) +
          use('supper', 2, 2.7, 1.1) +
          both((d) => use('barrel', w - 1.1, north + 1.54 + d * 0.86, 0.82)) +
          use('desk', -2, south - 0.48, 1.2, 180)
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
      return (
        both((d) => use('torch', 3.54 * d, c.y < p.height / 2 ? -1.92 : 1.92, 0.85)) +
        use('barrel', -2.8, c.y < p.height / 2 ? 2.6 : -2.6, 0.79) +
        use('barrel', -1.55, c.y < p.height / 2 ? 3.21 : -3.21, 0.63)
      );
    case 'Courtyard':
      return '';
    case 'Great hall':
    case 'Throne room':
      return (
        rug(2.3, h - 0.24) +
        both(
          (d) => both((t) => use('column', d * 3.5, t * 3.72, 1.08)) + use('supper', d * 6.25, 1.5, 1.35, 90),
        ) +
        both(
          (d) => use('supper', d * (w - 1.42), -1.59, 0.86, 90) + use('standard', d * (w - 1.35), 1.99, 0.78),
        ) +
        (c.use === 'Throne room' ? use('chair', 0, north + 0.66, 2.1) : use('hearth', 0, north, 1.15))
      );
    case 'Gatehouse':
      return both((d) => both((t) => use('torch', d * 1.42, t * 3.75, 0.77)));
    case 'Guard post':
      return use('standard', 0, 3.9, 0.84) + use('rack', 0, -4.1, 0.65);
    case 'Chapel':
      return (
        rug(1.4, h - 0.25, true) +
        use('altar', clearX(-1, 1.36), north + 0.48, 0.68) +
        both((d) => use('chair', d * 1.7, 2.46, 1.2))
      );
    case 'Armoury':
      return both(
        (d) =>
          use('rack', clearX(d, 1.4), d * (h - 1), 0.92) +
          use('standard', clearX(d, 1.4) > 0 ? 1 - w : d * (w - 1), d * (h - 1.3), 0.8),
      );
    case 'Barracks':
      return both((d) => both((t) => use('bed', d * (w - 1.25), t * (h - 1.6), 0.88, t < 0 ? 0 : 180)));
    case 'Guardroom':
      return (
        both((d) => use('rack', clearX(d, 1.4), d * (h - 1), 0.95)) +
        use('desk', clearX(-1, 1.4) > 0 ? 1.24 - w : w - 1.24, north + 0.38, 0.88)
      );
    default:
      return '';
  }
}

function garden(w: number, h: number) {
  let garden = use('well', -w * 0.46, 0, 1.18);
  for (const d of [-1, 1]) {
    const x = d * (w - 4.4),
      y = 3.92 - h;
    garden += place(
      x,
      y,
      `<rect x="-3" y="-1.16" width="6" height="2.32" rx=".29" fill="#9a916a"/>
      <rect x="-2.75" y="-.92" width="5.5" height="1.84" rx=".22" fill="#697542"/>
      ${repeat(6, (i) => use('bush', i * 0.85 - 2.18, i % 2 ? 0.29 : -0.29, 0.72, i * 40))}
      ${repeat(8, (i) => `<circle cx="${i * 0.6 - 2.13}" cy="${(i % 3) * 0.41 - 0.36}" r=".12" fill="${i % 2 ? '#fcda77' : '#ef8867'}" stroke="none"/>`)}`,
    );
  }
  return garden;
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
  const { outline, centre, depth, gate } = p.court;
  const edge = 'M' + outline.map((q) => q.x + ' ' + q.y).join('L') + 'Z';
  const path = `M${centre.x} ${outline[0].y}V${centre.y - 2}L${gate.x} ${centre.y + 2}V${centre.y + depth / 2}`;
  return `<path d="${edge}" fill="url(#court)" stroke="none"/>
    <path d="${path}" stroke="#a79475" stroke-width="3.2"/>
    <path d="${path}" stroke="#ece1c5" stroke-width="2.93"/>
    ${furnished ? place(centre.x, centre.y, garden(11.6, depth / 2)) : ''}`;
}

function curtain(p: BuiltPlan) {
  if (!p.court) return '';
  const corners = p.court.outline;
  // Draw the sloping parapets through the exact survey vertices.
  const runs = [1, 3, 5, 7]
    .map((i) => {
      const a = corners[i],
        b = corners[(i + 1) % corners.length];
      return `M${a.x} ${a.y}L${b.x} ${b.y}`;
    })
    .join('');
  return `<g opacity="${p.level === 1 ? 1 : 0.56}">
    <path d="${runs}" stroke-width="1.25"/>
    <path d="${runs}" stroke="#988e7d" stroke-width="1"/>
    <path d="${runs}" stroke="#ded1b2" stroke-width=".84" stroke-dasharray=".91 .42"/>
  </g>`;
}

function yard(p: BuiltPlan, furnished: boolean) {
  const rng = new SeededRandom(p.seed ^ 0x8b270);
  const castle = p.kind === 'castle',
    w = p.width,
    h = p.height;
  const size = castle ? 1.15 : 0.64;
  let leaves = '';
  for (const d of [-1, 1]) {
    const x = d === -1 ? 1.1 : w - 1.1;
    for (let i = 0; i < 4; i++) {
      const y = 2 + (h - 4) * rng.float();
      leaves += use('bush', x, y, size, 0.1 + i * 70) + use('bush', x + d * 0.42, y + size * 0.78, size * 0.62);
    }
    leaves += use(
      'bush',
      (p.court?.gate.x ?? w / 2) + d * (castle ? 5 : 2.77),
      h - (castle ? 1.9 : 1.28),
      size * 1.19,
    );
  }
  const approach =
    p.level === 1
      ? place(
          p.court?.gate.x ?? w / 2,
          h,
          `<path d="M-1.32 0V-4H1.32V0" fill="url(#court)" stroke="#907960"/>
    ${repeat(3, (i) => `<rect x="-1.18" y="${-1.38 - 0.33 * i}" width="2.36" height=".32" fill="#f4e2be"/>`)}`,
          castle ? 1.55 : 1,
        )
      : '';
  const below = p.level > 1 ? bailey(p, furnished) : '';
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
  return `<g stroke-width="${castle ? 0.13 : 0.066}">${approach}${leaves}
    <g opacity=".62">${below}</g><g opacity=".83">${roofs}</g>
  </g>`;
}

export function drawBuilding(p: BuiltPlan, furnished: boolean) {
  const castle = p.kind === 'castle';
  const weight = castle ? 2.2 : 1;
  let finish = '',
    equipment = '',
    turrets = '';
  for (const c of p.chambers) {
    const w = c.halfWidth,
      h = c.halfHeight;
    if (c.shape === 'round') {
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
    if (c.use === 'Courtyard') finish += bailey(p, furnished);
    if (furnished) equipment += place(c.x, c.y, `<title>${c.use}</title>${furniture(c, p)}`);
  }
  const fixtures = p.fittings
    .map(({ x, y, angle, kind }) => {
      const win = kind === 'window',
        gate = kind === 'gate';
      const half = gate ? 1.52 : castle ? 0.76 : win ? 0.77 : 0.51;
      const depth = castle ? 0.56 : 0.28;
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
    ${yard(p, furnished)}
    <use href="#rim" x=".22" y=".31" stroke="#534428" stroke-width="${weight + 0.2}" opacity=".23"/>
    <use href="#rim" stroke-width="${weight}"/>
    <use href="#rim" stroke="${castle ? '#938b7a' : '#97623f'}" stroke-width="${weight * 0.74}"/>
    ${castle ? '<use href="#rim" stroke="#d0c4a6" stroke-width="1.2" stroke-dasharray=".96 .1"/>' : ''}
    ${turrets}
    <use href="#rim" fill="${castle ? '#f3dfb9' : 'url(#boards)'}" stroke-width="${castle ? 0.15 : 0.074}"/>
    <g clip-path="url(#excavation)">
      ${castle ? '<use href="#rim" fill="url(#courses)" stroke="none"/>' : ''}
      ${finish}
      <use href="#rim" stroke-width="${castle ? 1.28 : 0.58}" stroke="#442e22" opacity=".17"/>
      <use href="#rim" stroke-width="${castle ? 0.45 : 0.22}" stroke="#442e22" opacity=".25"/>
      ${equipment}
    </g>
    ${curtain(p)}
    ${fixtures}
  </g>`;
}
