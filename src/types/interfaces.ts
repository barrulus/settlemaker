import { Polygon } from '../geom/polygon.js';

export enum WardType {
  Craftsmen = 'craftsmen',
  Merchant = 'merchant',
  Cathedral = 'cathedral',
  Slum = 'slum',
  Patriciate = 'patriciate',
  Administration = 'administration',
  Military = 'military',
  GateWard = 'gate',
  Market = 'market',
  Castle = 'castle',
  Park = 'park',
  Farm = 'farm',
  Harbour = 'harbour',
  Empty = 'empty',
  Water = 'water',
}

export type Street = Polygon;

export interface Palette {
  /** Optional illustrated treatment, independent of settlement geometry. */
  artwork?: 'medieval';
  paper: number;
  light: number;
  medium: number;
  dark: number;
  water?: number;
  green?: number;
  tree?: number;
}
