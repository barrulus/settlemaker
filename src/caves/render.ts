import type { PlanArt } from './plan-art.js';
import type { Biome } from '../appearance/biomes.js';
import type { CavePlan } from './plan.js';
import type { CaveContents } from './contents.js';
import { supportsRuins, type UndergroundPlan } from './underground.js';
import { boundaries } from './contours.js';
import { scene } from './natural/scenes.js';

export interface CaveRenderOptions extends Partial<CaveContents> {
  /** Natural material palette. Changing this preserves the survey and contents. */
  biome?: Biome;
  art?: PlanArt;
  /** Spacing in metres, or zero for a clean illustration. */
  grid?: number;
  numbers?: boolean;
  furnishings?: boolean;
  /** Visual damage on houses, castles, dungeons and crypts. The survey and all access points stay intact. */
  condition?: 'intact' | 'ruined';
}

/** A self-contained SVG illustration. ViewBox units are metres. */
export function renderCave(plan: CavePlan, options: CaveRenderOptions = {}): string {
  return renderUnderground(plan, options);
}

export function renderUnderground(plan: UndergroundPlan, options: CaveRenderOptions = {}): string {
  const { grid = 0, biome = 'temperate', furnishings = true, condition } = options;
  if (!Number.isFinite(grid) || grid < 0 || (grid > 0 && grid < 0.25))
    throw new RangeError('Grid spacing must be zero or at least 0.25 metres');
  const built = supportsRuins(plan.kind);
  return scene(
    {
      ...plan,
      rings: boundaries(plan, 1, built),
      pools: boundaries(plan, 2),
      ruined: built && condition === 'ruined',
      furnished: furnishings,
    },
    biome,
    options,
  );
}
