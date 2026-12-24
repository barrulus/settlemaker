import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { preserveRiverJunctions } from '../input/river-junctions.js';
import { validateWaterContext } from '../input/water-context.js';
import { buildSite } from '../village/site.js';
import type { Site } from '../village/types.js';
import { prepareWaterBoundary, waterFillRings } from '../village/water-boundary.js';

/** The burg marker anchors the survey. The planner chooses a dry historical
 * centre after the banks have been prepared in those same coordinates. */
export function templateSite(burg: AzgaarBurgInput, seed: number): Site {
  const input: AzgaarBurgInput = { ...burg, engine: 'village' };
  if (input.rivers && input.rivers.length > 1) {
    // Junction detection reads station arrays before buildSite validates them.
    validateWaterContext(input);
    input.rivers = preserveRiverJunctions(input, input.rivers, (p) => p, seed);
  }
  const site = buildSite(input, seed, 'movable');
  // Legacy river-only inputs have no measured boundary yet.
  if (!waterFillRings(site.water)) prepareWaterBoundary(site.water, Infinity);
  return site;
}
