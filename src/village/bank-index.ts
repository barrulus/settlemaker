import { boundsOfPoints, createBoundsIndex } from '../geom/bounds.js';
import type { Point } from '../types/point.js';
import { waterBoundarySegments } from './water-boundary.js';

type Bank = [Point, Point];
type BankQuery = (p: Point, radius: number) => Bank[];
const indexes = new WeakMap<Bank[], BankQuery>();

/** Only exposed banks count for clearance. The raw ring index also contains
 * survey cuts and submerged edges at confluences. Prepared sites share one
 * stable segment array, while mutable inputs receive a fresh set of banks. */
export function nearbyBanks(water: Point[][]): BankQuery {
  const banks = waterBoundarySegments(water);
  if (banks.length < 64) return () => banks;
  const cached = indexes.get(banks);
  if (cached) return cached;
  const index = createBoundsIndex(banks.map(value => ({ value, bounds: boundsOfPoints(value) })));
  const query: BankQuery = (p, radius) => index.query(boundsOfPoints([p], radius + 1e-8));
  indexes.set(banks, query);
  return query;
}
