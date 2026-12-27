// Local coordinates for a stamp run from -50 to 50. Map coordinates are metres.
export const n = (x: number) => Math.round(x * 1000) / 1000;
export const times = (count: number, fn: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => fn(i)).join('');
export const pair = (x: number, y: number) => n(x) + ',' + n(y);
export const path = (d: string, fill: string, attrs = '') =>
  '<path d="' + d + '" fill="' + fill + '" ' + attrs + '/>';
export const line = (d: string, c: string, w: number, a = 1) => path(d, 'none', stroke(c, w, a));
export const stroke = (c: string, w: number, a = 1) =>
  'stroke="' + c + '" stroke-width="' + n(w) + '" stroke-opacity="' + a + '"';
export const box = (x: number, y: number, w: number, h: number, c: string, r = 0, attrs = '') =>
  '<rect x="' +
  n(x) +
  '" y="' +
  n(y) +
  '" width="' +
  n(w) +
  '" height="' +
  n(h) +
  '" rx="' +
  n(r) +
  '" fill="' +
  c +
  '" ' +
  attrs +
  '/>';
export const oval = (x: number, y: number, w: number, h: number, c: string, attrs = '') =>
  '<ellipse cx="' +
  n(x) +
  '" cy="' +
  n(y) +
  '" rx="' +
  n(w) +
  '" ry="' +
  n(h) +
  '" fill="' +
  c +
  '" ' +
  attrs +
  '/>';
export const dot = (x: number, y: number, r: number, c: string, attrs = '') => oval(x, y, r, r, c, attrs);
export const group = (body: string, attrs: string) => '<g ' + attrs + '>' + body + '</g>';
export const place = (x: number, y: number, body: string, s = 1, angle = 0) =>
  group(body, 'transform="translate(' + pair(x, y) + ') rotate(' + n(angle) + ') scale(' + n(s) + ')"');
export const fade = (body: string, a: number) => group(body, 'opacity="' + n(a) + '"');
export const use = (id: string, x: number, y: number, width: number, angle = 0) =>
  place(x, y, '<use xlink:href="#' + id + '"/>', width / 100, angle);
export const paint = (id: string) => 'url(#' + id + ')';
export const round = (count: number, fn: (i: number) => string) =>
  times(count, (i) => place(0, 0, fn(i), 1, (i * 360) / count));
export const svg = (title: string, view: string, body: string, defs = '') =>
  '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="' +
  view +
  '" stroke-linejoin="round" stroke-linecap="round" role="img"><title>' +
  title +
  '</title><defs>' +
  defs +
  '</defs>' +
  body +
  '</svg>';
export function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export const mix = (a: string, b: string, t: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
export const dark = (c: string, t = 0.32) => mix(c, '#191421', t);
export const light = (c: string, t = 0.32) => mix(c, '#fff2cf', t);
export const ink = '#312829',
  cream = '#fff1cd',
  gold = '#d5a350',
  iron = '#556064';
export const shade = (x: number, y: number, w: number, h: number) => oval(x, y, w, h, paint('shade'));
export const gradient = (id: string, a: string, b: string) =>
  '<linearGradient id="' +
  id +
  '" x2="35%" y2="100%"><stop stop-color="' +
  a +
  '"/><stop offset="1" stop-color="' +
  b +
  '"/></linearGradient>';
export const glow = (id: string, c: string, a: number) =>
  '<radialGradient id="' +
  id +
  '"><stop stop-color="' +
  c +
  '" stop-opacity="' +
  a +
  '"/><stop offset="1" stop-color="' +
  c +
  '" stop-opacity="0"/></radialGradient>';
