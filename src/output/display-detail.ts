import { roofColour } from '../assets/architecture-palette.js';
import { ARTWORK_INK, ARTWORK_MANIFEST } from '../assets/artwork.js';
import type { ScenePoint, SymbolInstance } from '../scene/scene.js';
import type { RenderTheme } from './render-theme.js';

// Thresholds are CSS pixels across the painted feature. Never choose a
// tier based on the number of neighbours in a tile or the backing-store DPR.
const ROOF_FACES = 4;
const ROOF_DETAIL = 15;
const CROWN_DETAIL = 10;

/** Batch small houses by material. Use the same fitted ink rectangle as the
 * city planner, not the entire lot (which may include a garden or setbacks).
 * The original housing glyph remains in the retained scene and every export. */
export class DisplayRoofs {
  private materials = new Map<string, string[]>();
  private highlights: string[] = [];

  constructor(private pixels: number, private theme: RenderTheme, private biome: string | undefined,
    private fixedPaint: boolean, private path: (ring: ScenePoint[]) => string) {}

  add(s: SymbolInstance): boolean {
    const ink = ARTWORK_INK[s.id], meta = ARTWORK_MANIFEST[s.id];
    if (!ink || !meta || s.artworkVariant === undefined || !s.buildingId || s.buildingIds?.length) return false;
    const [x0, y0, x1, y1] = ink.bounds;
    const sx = s.scale / meta.viewBox[2], sy = (s.scaleY ?? s.scale) / meta.viewBox[3];
    const width = (x1 - x0) * sx, height = (y1 - y0) * sy;
    const size = Math.max(width, height) * this.pixels;
    if (size >= ROOF_DETAIL) return false;

    const angle = s.rotationDeg * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
    const point = (x: number, y: number) => {
      const dx = (x - meta.anchor[0]) * sx, dy = (y - meta.anchor[1]) * sy;
      return { x: s.at.x + dx * cos - dy * sin, y: s.at.y + dx * sin + dy * cos };
    };
    const rectangle = (l: number, t: number, r: number, b: number) =>
      this.path([point(l, t), point(r, t), point(r, b), point(l, b)]);
    const fill = !this.fixedPaint && s.materialVariant ? roofColour(this.biome, s.materialVariant) : this.theme.buildingFill;
    const group = this.materials.get(fill) ?? [];
    group.push(rectangle(x0, y0, x1, y1));
    this.materials.set(fill, group);

    // At district scale, light the slope opposite the ground shadow.
    const { dx, dy } = this.theme.shadowOffset;
    if (size >= ROOF_FACES && (dx || dy)) {
      const midX = (x0 + x1) / 2, midY = (y0 + y1) / 2;
      if (width < height) {
        const left = dx * cos + dy * sin > 0;
        this.highlights.push(rectangle(left ? x0 : midX, y0, left ? midX : x1, y1));
      } else {
        const top = dy * cos - dx * sin > 0;
        this.highlights.push(rectangle(x0, top ? y0 : midY, x1, top ? midY : y1));
      }
    }
    return true;
  }

  get size(): number { return this.materials.size; }

  shadows(): string {
    return `<path d="${[...this.materials.values()].map(paths => paths.join('')).join('')}"/>`;
  }

  paint(): string {
    const paths = [...this.materials].map(([fill, rings]) => `<path fill="${fill}" d="${rings.join('')}"/>`).join('');
    const slopes = this.highlights.length ? `<path stroke="none" fill="#fff" opacity=".16" d="${this.highlights.join('')}"/>` : '';
    return `<g id="roof-footprints" stroke="${this.theme.buildingStroke}" stroke-linejoin="round" stroke-width=".14">${paths}${slopes}</g>`;
  }
}

/** Retain each plant's painted extent and the normal placement transform. */
export function distantCrown(kind: string, scale: number, pixels: number): string | undefined {
  const ink = ARTWORK_INK[kind], meta = ARTWORK_MANIFEST[kind];
  if (!ink || !meta) return;
  const [x, y, r, b] = ink.bounds;
  const size = Math.max((r - x) / meta.viewBox[2], (b - y) / meta.viewBox[3]) * scale * pixels;
  if (size >= CROWN_DETAIL) return;
  const cx = (x + r) / 2, cy = (y + b) / 2, rx = (r - x) / 2, ry = (b - y) / 2;
  const highlight = size < 3 ? '' : `<ellipse cx="${cx - rx * .22}" cy="${cy - ry * .22}" rx="${rx * .63}" ry="${ry * .63}" fill="currentColor" stroke="none"/>`;
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>${highlight}`;
}

/** Each SVG use instantiates every individual tile stroke. At overview
 * scale, keep the subpaths and their paint but share one element per pen.
 * Stop at every filled shape, section boundary or change of ink colour. */
export function compactRoofStrokes(body: string): string {
  if (!body.includes('data-roof-material=')) return body;
  return body.replace(/<g data-roof-section="\d+" data-roof-material="[^"]+"[^>]*>[\s\S]*?<\/g>/g, section =>
    section.replace(/(?:<path d="M[^"]+" fill="none" stroke="[^"]+" stroke-width="[^"]+" opacity="[^"]+"\/>){2,}/g, run => {
      const pens = new Map<string, string[]>();
      let ink: string | undefined;
      for (const [, d, paint, colour] of run.matchAll(/<path d="([^"]+)" (fill="none" stroke="([^"]+)" [^>]+)\/>/g)) {
        if (ink && ink !== colour) return run;
        ink = colour;
        const paths = pens.get(paint) ?? [];
        paths.push(d);
        pens.set(paint, paths);
      }
      return [...pens].map(([paint, paths]) => `<path d="${paths.join('')}" ${paint}/>`).join('');
    }));
}
