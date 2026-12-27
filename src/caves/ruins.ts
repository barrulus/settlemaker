import { caveSymbol } from './contents.js';
import { SeededRandom } from '../utils/random.js';
import type { Position } from './plan.js';
import { isBuilding, symbolScale, type BuiltPlan } from './underground.js';

const f = (n: number) => Number(n.toFixed(2));

export function rubble(rng: SeededRandom, c: { stone: string; light: string }) {
  const slope = 0.16 + rng.float() * 0.38;
  return `<path d="M-.58 .1L-.32 -.35 .11 -.48 .5 -.14 .48 .28 .04 .52 -.44 .38Z" fill="${c.stone}"/>
    <path d="M-.58 .1L-.32 -.35 .11 -.48 .5 -.14 .05 ${f(slope)} -.4 .23Z" fill="${c.light}"/>
    <path d="M-.32 -.35L.05 ${f(slope)}" fill="none" opacity=".65"/>`;
}

// Place damage on the existing wall faces, outside the furniture and navigation
// layers. No room, door, item slot or stair is regenerated when the style changes.
export function drawRuins(p: BuiltPlan, rings: Position[][], ground: string) {
  const castle = p.kind === 'castle';
  const underground = !isBuilding(p.kind);
  const unit = underground ? 1.22 : castle ? 1 : 0.5;
  const rng = new SeededRandom(p.seed ^ 0x614e98 ^ (p.level * 3571));
  const stone =
    p.kind === 'crypt' ? { stone: '#626456', light: '#acafa0' } : { stone: '#776957', light: '#c8b99b' };
  const timber =
    '<path d="M-1.7-.13L1.43-.17 1.19-.03 1.65.04 1.1.18-1.7.14Z" fill="#956340"/><path d="M-1.58-.05L.92-.08" stroke="#e2ac74"/>';
  const fragments = (count: number, random = rng) => {
    let art = '';
    for (let i = 0; i < count; i++) {
      const x = f(random.float() * 4 - 2),
        y = f((random.float() - 0.48) * 2.6);
      const scale = f(0.17 + random.float() * (i < 8 ? 0.8 : 0.37));
      art += `<use href="#chip" transform="translate(${x} ${y}) rotate(${random.int(0, 360)}) scale(${scale})"/>`;
    }
    return art;
  };
  const protect = [
    ...p.fittings
      .filter((a) => a.kind !== 'window')
      .map((a) => ({ ...a, radius: a.kind === 'gate' ? 1.8 : unit })),
    ...p.links.map((a) => ({ ...a, radius: symbolScale(p.kind) * 4.2 })),
    { ...p.entrance, radius: unit },
  ];
  // The contour runs clockwise around the floor. Its left normal points
  // into the thickness of the wall, also for interior partitions.
  const sites = [];
  // The surveyed curves have no long straight runs. Follow the parapet itself.
  for (const c of p.chambers) {
    if (c.shape !== 'round') continue;
    const a = rng.float() * 2 * Math.PI;
    const radius = c.halfWidth + (castle ? 0.63 : 0.28);
    const x = c.x + Math.cos(a) * radius,
      y = c.y + Math.sin(a) * radius;
    if (protect.every((q) => Math.hypot(q.x - x, q.y - y) > q.radius + 2.6))
      sites.push({ x, y, angle: (a * 180) / Math.PI + 90, rank: 0 });
  }
  for (const ring of rings) {
    for (const [i, a] of ring.entries()) {
      const b = ring[(i + 1) % ring.length];
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      if (length < unit * 4) continue;
      const t = 0.5 + (rng.float() - 0.5) * (1 - (4 * unit) / length);
      const x = a.x + t * dx + (dy * 0.5 * unit) / length;
      const y = a.y + t * dy - (dx * 0.5 * unit) / length;
      if (protect.some((a) => Math.hypot(a.x - x, a.y - y) < a.radius + 2.55 * unit)) continue;
      sites.push({ x, y, angle: (Math.atan2(dy, dx) * 180) / Math.PI, rank: rng.float() });
    }
  }
  const damage: Position[] = [];
  let breaks = '';
  for (const { x, y, angle } of sites.sort((a, b) => a.rank - b.rank)) {
    if (damage.some((a) => Math.hypot(a.x - x, a.y - y) < 5.5 * unit)) continue;
    damage.push({ x, y });
    const splinters =
      underground || (castle && rng.bool(0.7))
        ? ''
        : `<use href="#beam" transform="rotate(${rng.int(-40, 41)})"/>
      <use href="#beam" transform="translate(.2 .12) rotate(${rng.int(128, 211)}) scale(.63)"/>`;
    const stretch = f(unit * (0.88 + rng.float() * 0.29));
    breaks += `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(angle)}) scale(${stretch} ${unit})">
      <path fill="#767446" stroke="none" opacity=".47" d="M-2.58-.95L-1.76-1.36-.64-1.22 .26-1.84 1.26-1.27 2.26-1.5 2.02-.16 1.64 1.56 .44 1.32-.07 2.35-.83 1.77-1.45 1.83-2.27 1.18Z"/>
      <path d="M-2.1-1.15L-1.34-.99-.96-1.34-.53-1.16 .77-1.48 1.95-.87 1.42-.36 1.76.09 1.35.43 1.82.96 .42 1.44-.54 1.07-1.58 1.32-1.36.5-1.91.34-1.45-.14Z" fill="${ground}" stroke="none"/>
      <path d="M-1.48-1.04L-1.45-.14-1.91.34-1.36.5-1.58 1.32M1.95-.87L1.42-.36 1.76.09 1.35.43 1.82.96"/>
      <path d="M-1.87.18L-1.2-1.16 .73-1.27 1.71-.29 1.48.79 .25 1.55-1.69 1.19Z" fill="#6f6343" stroke="none" opacity=".28"/>
      <path d="M.71.98l.31.52-.25.21.42.35-.06.54m-.36-.89-.49.22-.27-.07" opacity=".7"/>
      ${fragments(underground ? 27 : castle ? 22 : 13)}${splinters}
    </g>`;
    if (damage.length >= p.chambers.length + 2) break;
  }
  // Cracks in the floor and exposed rafters on the roofs of shorter wings.
  let cracks = '',
    roofs = '';
  for (const room of p.chambers) {
    if (room.shape === 'round') continue;
    const x = room.x + (rng.bool() ? 1 : -1) * room.halfWidth * 0.57;
    const y = room.y + (rng.bool() ? 1 : -1) * room.halfHeight * 0.6;
    // Keep ceiling falls away from the stairs. The stairwell itself can
    // still have damaged pillars and broken masonry along its perimeter.
    if (underground && p.links.some((a) => Math.hypot(a.x - x, a.y - y) < 5.8)) continue;
    cracks += `<g transform="translate(${f(x)} ${f(y)}) rotate(${rng.int(0, 360)}) scale(${unit * 0.92})">
      <path d="M-2-.2L-.8-.57 .13-.49 1.38-1.03 1.78-.37 1.41.17 .28.73-1.36.42Z" stroke="none" fill="#796439" opacity=".37"/>
      ${fragments(underground ? rng.int(6, 16) : rng.int(2, 7))}
      ${!underground && rng.bool(0.45) ? '<use href="#beam" transform="scale(.82)"/>' : ''}
    </g>`;
    cracks += `<use href="#fracture" transform="translate(${f(x)} ${f(y)}) rotate(${rng.int(0, 360)}) scale(${unit})"/>`;
  }
  for (const r of p.roofs ?? []) {
    // A lower roof remains visible from multiple floors.
    const roof = new SeededRandom(p.seed ^ (r.x * 64) ^ (r.y * 16384));
    if (roof.bool(0.28)) continue;
    const x = r.x + (roof.float() - 0.5) * r.halfWidth * 0.8,
      y = r.y + (roof.float() - 0.5) * r.halfHeight * 0.8;
    const scale = f(unit * (0.72 + roof.float() * 0.57));
    roofs += `<g transform="translate(${f(x)} ${f(y)}) rotate(${roof.int(0, 360)}) scale(${scale})">
      <path d="M-2.45-.3L-1.43-.85-1.57-1.66 .44-1.17 .97-1.75 1.24-.82 2.26-.37 1.84 1.29 .6 1.21-.19 1.64-1.81 1.08Z" fill="#44372b"/>
      <use href="#beam" transform="rotate(68)"/><use href="#beam" transform="translate(-1 .1) rotate(-112) scale(.88)"/>
      ${fragments(6, roof)}
    </g>`;
  }
  return `<g id="ruins" stroke-width=".09" pointer-events="none">
    <defs><g id="chip" stroke-width=".12">${rubble(rng, stone)}</g><g id="beam">${timber}</g>
      <path id="fracture" d="M-2.8-.7L-1.16-.48-.81-.1-.23-.36 .24.54 1.1.26 1.68 1.21 2.9 1.41M-.23-.36L.61-1.17 .46-1.58 1.28-2M1.1.26L1.56.02 2.02.13"/>
    </defs>
    <g clip-path="url(#excavation)"><use href="#rim" fill="#6d674d" stroke="none" opacity=".21"/>
    <g opacity=".61">${cracks}</g></g>${roofs}${breaks}
  </g>`;
}

// The local origin and orientation match the intact fittings so a collapsed
// column or displaced lid stays in the room that originally held it.
export function masonryRuinDefs(crypt: boolean) {
  return `<g id="broken-column" stroke-width=".11">
    <path d="M-.62-.62H.62V.16L.18.61H-.62Z" fill="#988b72"/>
    <path d="M-.53-.2L-.18-.54 .32-.41 .48-.16 .15-.08 .28.35-.19.51-.55.12Z" fill="#e0d8bc"/>
    <path d="M-.2-.52L-.08-.17-.25.15 .14.38"/>
    <path d="M.7-.44L1.56-.48 1.83-.13 1.4.04 1.55.43 .7.42Z" fill="#cabd9e"/>
    <path d="M.78-.22H1.49M.8.16H1.3M-.66.84L-.31.69-.15.92-.55 1.14Z" fill="#988b72"/>
  </g>
  <g id="split-altar" stroke-width=".12">
    <path d="M-2-.85H-.15L.13-.28-.38.05 .04.86H-2Z" fill="#827968"/>
    <path d="M-1.82-.74H-.32L-.09-.28-.61.03-.26.67H-1.82Z" fill="#e3d3af"/>
    <g transform="translate(.25 .13) rotate(8)">
      <path d="M0-.85H1.88V.86H.22L-.18.06 .34-.25Z" fill="#827968"/>
      <path d="M.21-.7H1.7V.63H.32L.05.06 .54-.19Z" fill="#e3d3af"/>
    </g>
    <path d="M-1.62-.56l.56.35-.23.35.52.42M-.79.93l.37-.21.26.26-.31.18Z" fill="#a99a7e"/>
  </g>
  <g id="fallen-door" stroke-width=".12">
    <path d="M-.36-1.47H.36V-.88L.01-1.07-.36-.59ZM-.36 1.47H.36V.59L.08.96-.36.8Z" fill="#825038"/>
    <path d="M-.53-1.4H.53M-.53 1.4H.53" stroke-width=".22"/>
    <path d="M-.11.92L.77-.96 .8-.39 1.24-1.1 1.4-.88 .52 1.13Z" fill="#ae7446"/>
    <path d="M.24.93L.8-.25M.25.18L.85.46M-.55-.91L-.78-.27-.54-.34Z"/>
  </g>
  ${
    crypt
      ? `<g id="spilled-bones">
    <g transform="scale(.042)">${caveSymbol('bones')}</g>
    <path d="M-.71-.34l.2.91M.15.72l.82-.4M.78-.66l.33.38" stroke-width=".22"/>
    <path d="M-.71-.34l.2.91M.15.72l.82-.4M.78-.66l.33.38" stroke="#fff0c9" stroke-width=".08"/>
  </g>
  <g id="broken-tomb" stroke-width=".11">
    <path d="M-1-1.07L-.62-1.67H.62L1-1.07 .82-.11 .54.06 .85.34 .72 1.6H-.72Z" fill="#a2967c"/>
    <path d="M-.71-1.02L-.45-1.4H.45L.71-1.02 .49 1.32H-.49Z" fill="#4a433b"/>
    <use href="#spilled-bones" transform="translate(-.23 -.4) rotate(-38) scale(.8)"/>
    <path d="M-.68.26L-.17.01 .11.25 .55-.07 .44 1.21H-.43Z" fill="#d7caab"/>
    <path d="M-.12.2L.07.52-.19.83" fill="none"/>
    <g transform="translate(1.22 -.87) rotate(23)">
      <path d="M-.73-.36L-.42-.83H.42L.73-.36 .58.54 .13.83-.19.54-.58.81Z" fill="#ded4b9"/>
      <path d="M0-.48V.54M-.32-.04H.32" stroke="#89714d" stroke-width=".18"/>
    </g>
  </g>`
      : ''
  }
  `;
}
