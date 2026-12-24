// Keep a compact historic centre up to 2,000 residents. Let fields, bends
// and outer neighbourhoods grow together over the next 2,000. Upper floors
// start earlier, so that extra dwellings appear before the town spreads.
function transition(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}

export const streetScale = (population: number) => transition((population - 2000) / 2000);
export const urbanDensity = (population: number) => transition((population - 1000) / 3000);
