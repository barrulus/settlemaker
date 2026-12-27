import type { AzgaarBurgInput } from '../input/azgaar-input.js';
import { SeededRandom } from '../utils/random.js';
import { bearingVector } from '../village/geometry.js';

/** Make a local channel before siting roads, bridges and lots. Never supplement
 * a supplied survey. The seed and geography alone determine the banks. */
export function withBuilderRiver(input: AzgaarBurgInput, seed: number): AzgaarBurgInput {
  if (input.river !== true || input.rivers?.length || input.waterContext || input.coastlineGeometry?.length) return input;
  const rng = new SeededRandom(seed * 3571 + 1013);
  const scale = Math.sqrt(Math.min(500_000, Math.max(1, input.population)));
  const widthM = Math.min(64, 25 + scale * .42);
  let heading = input.oceanBearing;
  if (heading == null) {
    // Consume the same draw even with an override so rotating the river
    // preserves its bends, widths and side of the settlement.
    const automatic = rng.float() * 360;
    heading = input.riverBearing ?? automatic;
  }
  const along = bearingVector(heading);
  const across = along.rotate90();
  const side = rng.float() < .5 ? -1 : 1;
  const phase = rng.float() * 2 * Math.PI;
  const wavelength = Math.max(410, Math.min(1500, scale * 17));
  const bend = (t: number) => Math.sin(t + phase) + .24 * Math.sin(1.8 * t - phase);
  const offset = side * (widthM / 2 + Math.min(85, 20 + scale * .6));
  // Leave a short straight reach for the quays. Blend back into the
  // meander on both sides and sample the bends more closely than the berth.
  const shift = (d: number) => .052 * wavelength * (bend(d * 2 * Math.PI / wavelength) - bend(0));
  const slope = (shift(20) - shift(-20)) / 40;
  const extent = Math.max(1800, scale * 14);
  const end = input.oceanBearing == null ? extent : 300 + 16 * scale;
  const centreline = [], widthsM = [];
  for (let d = -Math.ceil(extent / 8) * 8 - 4; d <= end; d += 8) {
    if (Math.abs(d) < 20) continue;
    const t = Math.min(1, (Math.abs(d) - 20) / 75);
    const blend = t * t * (3 - 2 * t);
    const lateral = slope * d * (1 - blend) + shift(d) * blend;
    centreline.push(along.scale(d).add(across.scale(offset + lateral)));
    widthsM.push(widthM * (1 + .07 * blend * Math.sin(d * .026 + phase)));
  }
  const id = 'local-river';
  return {
    ...input,
    rivers: [{ id, widthM, widthsM, centreline, meander: false }],
    waterfront: { ...input.waterfront, riverId: id },
    ...(input.port && input.oceanBearing == null ? { harbourWaterKind: 'river', harbourRiverId: id } : {}),
  };
}
