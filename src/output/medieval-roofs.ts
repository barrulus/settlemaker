import type { Mark } from './medieval-landmarks.js';
import type { RenderTheme } from './render-theme.js';

type Point = [number, number];

/** The same roof profiles crown civic towers, harbour lights and gatehouses.
 * Coordinates are page-relative so a finial always points straight up.
 * Return no marks for the traditional temperate spire. */
export function regionalCap(
  region: string,
  theme: RenderTheme,
  x: number,
  y: number,
  radius: number,
  rise: number,
): Mark[] {
  const marks: Mark[] = [];
  const { landmarkFill: slate, buildingFill: tile, smStone: stone } = theme;
  const p = (u: number, z: number): Point => [x + u * radius, y - z * rise];
  const draw = (fill: string, weight: number, ...points: Point[]) =>
    marks.push({ fill, weight: weight * radius, points });
  const face = (fill: string, ...points: Point[]) => draw(fill, 0.095, ...points);
  const line = (...points: Point[]) => draw('none', 0.055, ...points);
  const rim = [p(-1, 0), p(-0.6, -0.11), p(0, -0.15), p(0.65, -0.1), p(1, 0)];
  if (region === 'desert') {
    // Ribbed, glazed dome with a narrow neck and a gilt pinnacle.
    const rib = (u: number) => [
      p(u, -0.15 * (1 - u * u)),
      p(0.96 * u, 0.24),
      p(0.73 * u, 0.43),
      p(0.34 * u, 0.55),
      p(0, 0.69),
    ];
    const ribs = [-1, -0.73, -0.24, 0.36, 0.8, 1];
    for (let i = 1; i < ribs.length; i++)
      draw(i < 3 ? '#83a99a' : slate, 0.06, ...rib(ribs[i - 1]), ...rib(ribs[i]).reverse().slice(1));
    face('#e5b45c', p(0, 0.64), p(-0.14, 0.74), p(0, 0.84), p(0.14, 0.74));
    line(p(0, 0.83), p(0, 1));
  } else if (region === 'tropical') {
    // Split the overhanging palm roof into two bell-shaped tiers.
    for (const z of [0, 0.39]) {
      const w = z ? 0.85 : 1.24;
      const eave = (u: number) => p(w * u, z - 0.15 * (1 - u * u));
      const tip = p(0, z ? 1 : 0.64);
      face(
        tile,
        eave(-1),
        eave(-0.52),
        eave(0),
        eave(0.53),
        eave(1),
        p(0.52 * w, z + 0.16),
        tip,
        p(-0.52 * w, z + 0.16),
      );
      draw('#ecc373', 0.04, eave(-1), eave(-0.48), tip, p(-0.52 * w, z + 0.16));
      for (const u of [-0.75, -0.3, 0.13, 0.47, 0.8]) line(eave(u), p(w * u * 0.46, z + 0.22));
    }
  } else if (region === 'tundra') {
    const tip = p(0, 1.15);
    face(slate, ...rim, tip);
    draw(
      '#e7e6d7',
      0.055,
      p(-0.85, 0.18),
      p(-0.49, 0.11),
      p(-0.35, 0.23),
      p(0.24, 0.12),
      p(0.53, 0.31),
      p(0.74, 0.3),
      tip,
    );
    line(p(-0.21, -0.14), tip, p(0.57, -0.1));
  } else if (region === 'coastal') {
    // A vented lantern on a low slate skirt, with a copper weather vane.
    face(slate, ...rim, p(0.46, 0.31), p(-0.46, 0.31));
    face(stone, p(-0.46, 0.31), p(0, 0.24), p(0.46, 0.31), p(0.46, 0.59), p(-0.46, 0.59));
    for (const u of [-0.26, 0, 0.26]) draw('none', 0.115, p(u, 0.34), p(u, 0.52));
    face(slate, p(-0.62, 0.59), p(0, 0.52), p(0.62, 0.59), p(0, 0.87));
    line(p(0, 0.87), p(0, 1.04));
    draw('#d6984a', 0.05, p(-0.3, 0.99), p(0.37, 1.05), p(0.31, 0.94));
  }
  return marks;
}
