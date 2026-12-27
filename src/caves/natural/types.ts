import type { BuiltPlan } from '../underground.js';
import type { CavePlan, Position } from '../plan.js';

interface Layers {
  rings: Position[][];
  pools: Position[][];
  ruined: boolean;
  furnished: boolean;
}
export type Building = BuiltPlan & Layers;
export type Plan = Building | (CavePlan & Layers);
