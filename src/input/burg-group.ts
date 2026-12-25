/** FMG group names are editable. Only these four names request a compound. */
export const SPECIAL_BURG_GROUPS = ['fort', 'monastery', 'caravanserai', 'trading_post'] as const;
export type SpecialBurgGroup = typeof SPECIAL_BURG_GROUPS[number];

export function specialBurgGroup(group?: string): SpecialBurgGroup | undefined {
  if (typeof group !== 'string') return;
  const key = group.trim().toLowerCase().replace(/[ -]+/g, '_');
  return SPECIAL_BURG_GROUPS.find(name => name === key);
}

export function compoundGlyph(group: SpecialBurgGroup): string {
  return 'sm-' + group.replace('_', '-');
}
