// Natural summer ground, independent of the FMG legend. Rate uses the same
// 256 m square as the street renderer. Cultivation is the fraction of the
// planned farm parcels to paint, so roads and housing never move.
function land(cover: 'forest' | 'open' | 'scrub' | 'moor' | 'ice', rate: number, cultivation: number,
  paper: string, treeFill: string, fieldFill: string, water: string, roof: string) {
  const scrub = cover === 'scrub' || cover === 'moor';
  return Object.freeze({
    cover, rate, cultivation, scrub, dense: cover === 'forest' ? 0.8 : 0.14,
    plantScale: cover === 'moor' ? 0.59 : scrub ? 0.74 : 1,
    paints: Object.freeze({ paper, treeFill, fieldFill, greenFill: fieldFill, water, buildingFill: roof }),
  });
}

export const CLIMATE_TERRAIN = {
  Af: land('forest', 54, .62, '#83a664', '#386f4b', '#a8b45d', '#5c9b92', '#70442c'),
  Am: land('forest', 40, .83, '#96b577', '#497e51', '#bdba70', '#669b99', '#844b30'),
  Aw: land('open', 8, .52, '#ceb876', '#777c3f', '#c6a15f', '#66948d', '#925733'),
  BWh: land('scrub', 3, .18, '#dfbf86', '#96814d', '#b9a460', '#6fa5a1', '#a3673e'),
  BWk: land('scrub', 4, .13, '#c8b99d', '#837d65', '#b7a077', '#809da2', '#876855'),
  BSh: land('scrub', 9, .49, '#ceb174', '#8a8849', '#bd955a', '#73a398', '#975e39'),
  BSk: land('scrub', 12, .41, '#bab08a', '#858461', '#ac9768', '#7c9c9f', '#775c47'),
  Csa: land('open', 14, .83, '#c8b87e', '#667745', '#c3a261', '#659ea4', '#94472e'),
  Csb: land('open', 20, .86, '#b6b37c', '#597452', '#bfa66b', '#6d9eaa', '#864e38'),
  Csc: land('scrub', 15, .56, '#acab85', '#687558', '#a9a775', '#7393a1', '#63534a'),
  Cwa: land('forest', 31, .93, '#a9bd75', '#507a4a', '#b6b75d', '#729e8b', '#6d4937'),
  Cwb: land('open', 22, .81, '#afba83', '#537450', '#b6ae70', '#719b98', '#785143'),
  Cwc: land('open', 12, .48, '#acb191', '#60725c', '#a6a780', '#73949d', '#564945'),
  Cfa: land('forest', 35, .92, '#9aba75', '#477641', '#b6b36e', '#729e90', '#835036'),
  Cfb: land('forest', 29, .94, '#a2b780', '#587849', '#b6b779', '#739ba4', '#614d42'),
  Cfc: land('moor', 9, .37, '#92956d', '#56674c', '#858f5c', '#67899c', '#384552'),
  Dsa: land('open', 14, .77, '#cabc88', '#797e44', '#c5a663', '#739c9b', '#84503b'),
  Dsb: land('open', 19, .72, '#b9b37e', '#6b774b', '#b7a369', '#76979a', '#714938'),
  Dsc: land('scrub', 14, .28, '#ada88a', '#647159', '#a29a6c', '#7493a1', '#4b4844'),
  Dsd: land('scrub', 7, .09, '#b9b6a7', '#758071', '#ada787', '#809bac', '#494847'),
  Dwa: land('open', 19, .89, '#b3b478', '#637841', '#bfad62', '#769b97', '#6d4537'),
  Dwb: land('forest', 25, .76, '#abb486', '#57734c', '#b7ab73', '#74969d', '#5d4940'),
  Dwc: land('scrub', 18, .32, '#acb298', '#5f7961', '#a6a37d', '#7898a5', '#484946'),
  Dwd: land('scrub', 8, .11, '#b9c0b6', '#707e6d', '#a4a991', '#829ead', '#464a4c'),
  Dfa: land('open', 24, .96, '#acb97b', '#567941', '#c4b575', '#719b98', '#784433'),
  Dfb: land('forest', 31, .81, '#a3b583', '#4c724d', '#b2ae73', '#7297a1', '#61483d'),
  Dfc: land('forest', 39, .29, '#96a380', '#37594b', '#a6a67d', '#64879a', '#50443f'),
  Dfd: land('scrub', 13, .14, '#b2b9ab', '#5c7165', '#a6ab88', '#7695a8', '#3e474c'),
  ET: land('scrub', 10, .18, '#b2b09a', '#757b61', '#aaa67b', '#738f9f', '#41494f'),
  EF: land('ice', 0, 0, '#e1e9ed', '#b7cbd5', '#c5d6dc', '#799db2', '#34445a'),
};

export type ClimateTerrain = ReturnType<typeof land>;
