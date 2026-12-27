export const n = (x: number) => Number(x.toFixed(3));
export const repeat = (count: number, draw: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join('');
export const place = (x: number, y: number, art: string, scale = 1, angle = 0) =>
  `<g transform="translate(${n(x)} ${n(y)}) rotate(${angle}) scale(${scale})">${art}</g>`;
export const use = (name: string, x: number, y: number, scale = 1, angle = 0) =>
  place(x, y, `<use href="#${name}"/>`, scale, angle);
