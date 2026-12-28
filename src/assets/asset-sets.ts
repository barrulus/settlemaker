/**
 * Asset sets map semantic kinds to SVG symbol markup — the seam where a
 * community artist works without touching generator code. Symbols are
 * authored in a unit box (viewBox -1 -1 2 2), unstyled: color comes from
 * the theme via CSS on the consuming group.
 */
import { ARTWORK_GLYPHS, ARTWORK_MANIFEST, floraKinds } from './artwork.js';

export interface AssetSet {
  name: string;
  /** semantic kind → inner markup of a <symbol viewBox="-1 -1 2 2"> */
  symbols: Record<string, string>;
  /** semantic kind → tileable <pattern> content, unrotated (assembler applies patternTransform). */
  patterns?: Record<string, { width: number; height: number; content: string }>;
  /** Glyph id → viewBox + body/silhouette markup. */
  glyphs?: Record<string, GlyphAsset>;
  /** Placement metadata belongs to the selected artwork, not a global legacy manifest. */
  manifest?: Record<string, { footprint: [number, number] | null; minScale: number }>;
  refined?: boolean;
}

export interface GlyphAsset {
  viewBox: [number, number, number, number];
  body: string;
  sil: string;
  /** Glyph-grid anchor point (SYMBOL_MANIFEST[id].anchor); [c,c] for center-anchored glyphs. */
  anchor: [number, number];
}


export function canopyKindsFor(biome?: string): readonly string[] {
  return floraKinds(biome);
}

/** Placers resolve biome variants within the shared settlement library. */
export function assetSetFor(_biome?: string): AssetSet {
  return SETTLEMENT_SET;
}

/** Complete reviewed art; emit only definitions actually used by a scene. */
export const NATURAL_SET: AssetSet = {
  name: 'natural', symbols: {},
  patterns: { field: { width: 2, height: 1.3, content: '<line x1="0" y1="0.65" x2="2" y2="0.65" class="furrow"/>' } },
  manifest: ARTWORK_MANIFEST, refined: true,
  glyphs: Object.fromEntries(Object.keys(ARTWORK_GLYPHS).map(id=>[id,{
    viewBox: ARTWORK_MANIFEST[id].viewBox, anchor: ARTWORK_MANIFEST[id].anchor,
    get body(){return ARTWORK_GLYPHS[id].body;}, get sil(){return ARTWORK_GLYPHS[id].sil??'';},
  }])),
};

/** Compatibility name for the single built-in set. */
export const SETTLEMENT_SET = NATURAL_SET;
