// Small, reusable clusters of pigment. Relative moves keep the compressed SVG
// compact even on civic roofs which have room for hundreds of grains.
function flecks(length, points) {
  let d = '', x = 0, y = 0;
  for (const [u,v] of points) {
    d += `m${fmt(u-x)},${fmt(v-y)}h${length}`;
    x = u+length;
    y = v;
  }
  return d;
}
const fmt = value => Number(value.toFixed(2));
const washes = [
  'm-3-1 1-2 2 1 2-1 1 3-2 1-1 2-3-1Z',
  'm-2-2 2 1 1-1 2 3-2 2-2-1-2-2Z',
  'm-3-1 3-2 1 2 2 1-2 2-3-1Z',
];
const dustMarks = [
  flecks(.45, [[0,0],[-1,-1],[1,1]]),
  flecks(.45, [[0,0],[1,-1],[-1,1]]),
];
const gritMarks = [
  flecks(.25, [[0,0],[1,1],[-2,0],[-1,-2],[2,-2],[-1,2]]),
  flecks(.25, [[0,0],[-2,-1],[1,-2],[2,1],[-2,2],[0,2]]),
];
const fineMarks = [
  flecks(.1, [[0,0],[.9,1.4],[-1,1],[-.7,-1],[-3,-.3],[-2.6,2],[-1.8,3],[0,2],[2.5,2.6],[2,.2],[1,-2],[-2.2,-3]]),
  flecks(.1, [[0,0],[.8,-1],[-1,-.2],[.4,1],[1,2.1],[2.7,1],[-2,2.2],[-2.9,0],[-2,-1.7],[-.4,-3],[3,-2.1],[1.9,-.7]]),
];

/** Limewashed terrace roofs for the surveyed city panels.
 * Plaster stays matte; only the narrow parapet faces receive directional light.
 * The shared commerce/landmark authors can insert this flat group as a section.
 */
export function desertRoof(family, variant = 0, options = {}) {
  const scale = options.detailScale ?? 1;
  const ink = 'var(--sm-city-roof-ink, #68574b)';
  const roof = 'var(--sm-city-desert-roof, #d8cbb6)';
  const light = 'var(--sm-city-desert-light, #f0e6d4)';
  const wall = 'var(--sm-city-desert-wall, #b5aaa0)';
  const accent = 'var(--sm-city-desert-accent, #6c9c9e)';
  const rounded = (points, radius) => points.map((p, i) => {
    const toward = q => {
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const t = length ? Math.min(.25, radius / length) : 0;
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t].map(fmt).join(',');
    };
    return `${i ? 'L' : 'M'}${toward(points[(i + points.length - 1) % points.length])} Q${p.map(fmt).join(',')} ${toward(points[(i + 1) % points.length])}`;
  }).join(' ') + 'Z';
  let body = '', sil = '';
  for (const [panelIndex, panel] of family.panels.entries()) {
    const [x0, y0, x1, y1] = panel;
    const q = ((variant + panelIndex * 3 + (panel[4] === 'x' ? 2 : 0)) % 8 + 8) % 8;
    // Detail scale controls the plaster and masonry marks, never panel extent.
    const s = Math.min(scale, (x1 - x0) / 8, (y1 - y0) / 8);
    const x = x0 + .65 * s, y = y0 + .65 * s;
    const w = (x1 - x0) / s - 1.3, h = (y1 - y0) / s - 1.3;
    let flipX = false, flipY = false;
    const local = p => [x + (flipX ? w - p[0] : p[0]) * s, y + (flipY ? h - p[1] : p[1]) * s];
    const shape = (points, fill, width = 0, extra = '', radius = .6) =>
      `<path d="${rounded(points.map(local), radius * s)}" fill="${fill}" stroke="${ink}" stroke-width="${fmt(width * s)}" ${extra}/>`;
    const line = (points, width = .25, opacity = .25) =>
      `<path d="${points.map((p, i) => `${i ? 'L' : 'M'}${local(p).map(fmt).join(',')}`).join(' ')}" fill="none" stroke="${ink}" stroke-width="${fmt(width * s)}" opacity="${opacity}"/>`;
    const circle = (u, v, radius, fill, width = 0, extra = '') => {
      const [cx, cy] = local([u, v]);
      return `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(radius * s)}" fill="${fill}" stroke="${ink}" stroke-width="${fmt(width * s)}" ${extra}/>`;
    };
    const drift = [.25, .8, .45, 1.1, .55, .95, .35, .7][q];
    const outer = [[drift, .35], [w - .45, 0], [w, h * .49], [w - drift, h - .45], [.25, h], [0, h * .57]];
    const edge = rounded(outer.map(local), 1.65 * s);
    body += `<path d="${edge}" fill="${light}" stroke="${ink}" stroke-width="${fmt(.45 * s)}" stroke-opacity=".48"/>`;
    sil += `<path d="${edge}" fill="currentColor" stroke="currentColor" stroke-width="${fmt(.45 * s)}"/>`;

    const p = 1.65 + q % 3 * .18;
    const inner = [[p + drift * .3, p], [w - p, p + .2], [w - p - .12, h - p], [p + .18, h - p - .2]];
    body += shape(inner, roof, .22, 'stroke-opacity=".3"', 1.1);
    // Recess the walking surface inside the coping. Keep all relief inside
    // the surveyed panel, including on the tiny vents above larger terraces.
    const point = (u, v) => local([u, v]).map(fmt).join(',');
    const wash = (d, fill, opacity) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
    const box = (u, v, a, b) =>
      `M${point(u,v)}L${point(u+a,v)} ${point(u+a,v+b)} ${point(u,v+b)}Z`;
    const right = w - p, bottom = h - p;
    if (w > 10 && h > 10) {
      body += wash(box(p+.5,p+.5,right-p-1,bottom-p-1), light, .16 + .045 * (q % 3));
      body += shape([[p+.24,p+.12],[right-.2,p+.35],[right-.25,p+1.5],[p+1.2,p+2],
        [p+1.5,bottom-.4],[p+.3,bottom-.4]], ink, 0, 'opacity=".44"', .32);
      body += wash(`M${point(p+.7,p+.8)}L${point(right-.7,p+.8)} ${point(right-.7,p+2.6)} ${point(p+2.6,p+3.2)} ${point(p+2,bottom-.6)} ${point(p+.7,bottom-.6)}Z`,ink,.22);
      body += line([[.85,h-1],[w-1,h-.85],[w-.7,1.2]],.75,.48);
      body += wash(box(p+1,bottom-.72,right-p-2,.55), light, .68);
    }

    // Dirt catches against the parapet. Overlap broken washes, scuffs and
    // fine grit, using the same ink and lime as the surrounding plaster.
    // Bake these into each drawing once, including the SVG and review sheets.
    if (w > 14 && h > 14 && x1-x0 > 6 && y1-y0 > 6) {
      let seed = (q+1)*97 + Math.round(x0*431+y0*17+w*47+h*29);
      const random = () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296;
      const width = (right-p)*s, height = (bottom-p)*s;
      const area = width*height;
      const left = x+p*s, top = y+p*s;
      const snap = n => Math.round(n*2)/2;
      // Repeat compact clumps of grit rather than storing coordinates for
      // every grain. Use separate paths for each pigment and grain size.
      const count = Math.ceil(Math.min(1800,area)/29);
      for (const paint of [ink,light]) {
        const dark = paint === ink;
        const scatter = (margin, patterns) => {
          if (width<2*margin || height<2*margin) return '';
          let d = '';
          for (let i=0; i<count; i++) {
            let a = random(), b = random();
            if (dark && i%3 === 0) {
              // Vary which two walls collect the most dust.
              a *= a;
              b *= b;
              if (q%2) a = 1-a;
              if (q%4 < 2) b = 1-b;
            }
            const u = left+margin+a*(width-2*margin);
            const v = top+margin+b*(height-2*margin);
            d += `M${snap(u)},${snap(v)}`+patterns[Math.floor(random()*patterns.length)];
          }
          return d;
        };
        const stroke = (d,size,alpha) => d && `<path d="${d}" fill="none" stroke="${paint}" stroke-width="${size}" opacity="${alpha}"/>`;
        const stains = scatter(3.5,washes);
        if (stains) body += wash(stains,paint,dark ? .13 : .09);
        body += stroke(scatter(2.6,dustMarks),1.55,dark ? .13 : .1);
        body += stroke(scatter(3.1,gritMarks),.85,dark ? .18 : .13);
        body += stroke(scatter(3.6,fineMarks),.44,dark ? .32 : .23);
      }
      for (let i=0; i<Math.min(4, area/260); i++) {
        const u=p+2+random()*(right-p-6),v=p+2+random()*(bottom-p-6);
        body += line([[u,v],[u+1.1,v+.6],[u+2.2,v+.4],[u+3,v+1.7]],.24,.37);
      }
    }
    // Staggered capstones on the sunlit edges.
    let joints = '';
    for (let v=3+q%3; v<h-2; v+=5.8)
      joints += `M${point(.6,v)}L${point(p,v+.15)}M${point(right,v-.5)}L${point(w-.65,v-.29)}`;
    for (let u=3+q%2; u<w-2; u+=6.3)
      joints += `M${point(u,.5)}L${point(u+.15,p)}M${point(u-.3,bottom)}L${point(u-.5,h-.75)}`;
    if (joints) body += `<path d="${joints}" fill="none" stroke="${ink}" stroke-width="${fmt(.34*s)}" opacity=".52"/>`;

    // These are opposing upright parapet faces, not two invented roof slopes.
    // Keep the walking terrace out of the renderer's paired roof-face recolour.
    body += shape([[p + drift * .3, p], [p + .7, p + .65], [p + .75, h - p - .65], [p + .18, h - p - .2]], light, 0, 'data-roof-face="negative"', .3);
    body += shape([[w - p, p + .2], [w - p - .65, p + .8], [w - p - .72, h - p - .65], [w - p - .12, h - p]], roof, 0, 'data-roof-face="positive"', .3);

    // Stretched fabric, with a sagging seam between the two poles. The cloth
    // uses the regional accent so it follows both skins and the Styles viewer.
    function awning(u,v,a,b,cloth) {
      body += wash(box(u+1,v+1.8,a,b),ink,.51);
      const stripe = (i,k) => {
        const t = u+a*i, end=u+a*k;
        return `M${point(t,v)}Q${point((t+end)/2,v+.7)} ${point(end,v)}L${point(end-.3,v+b)}Q${point((t+end)/2,v+b-.6)} ${point(t+.15,v+b)}Z`;
      };
      body += wash(stripe(0,1),cloth,1);
      for(let i=0;i<5;i++)body+=wash(stripe(i/5,(i+1)/5),i%2?light:ink,i%2?.67:.16);
      body += line([[u,v+b],[u+a-.3,v+b],[u+a,v]],.38,.85);
      for(const X of [u,u+a])for(const Y of [v,v+b])body+=circle(X,Y,.48,wall,.22);
    }

    // Leave the central lanterns and the street arcade clear on civic roofs.
    if (family.key==='market-hall' && x1-x0>35) {
      for (const u of [6,w-28]) awning(u,h-20,21,9,accent);
      for (const u of [7,w-19]) {
        body += wash(box(u+1,7,12,9),ink,.48)+wash(box(u,5,12,9),light,.97);
        body += wash(box(u+1,6,10,7),ink,.8);
        for(let i=0;i<5;i++)body+=wash(box(u+1.3+i*1.95,6.3,1.48,6.4),roof,.96);
      }
    } else if (['guildhall','workshop','bathhouse'].includes(family.key) && x1-x0>35 && y1-y0>22) {
      awning(5,h-16,Math.min(15,w*.22),7,family.key==='bathhouse'?wall:accent);
    }

    if (options.features === false || w < 17 || h < 18) continue;
    // Access and domestic details occupy different corners between neighbours.
    flipX = q % 2 === 1;
    flipY = q % 4 >= 2;
    // Small roof-access hatch; timber rather than a glass industrial rooflight.
    const hx = p + 2.3 + (q % 2) * Math.min(5, w * .15);
    const hy = p + (flipY && family.key==='rural-roof' && h>32 ? 9.5 : 3.2);
    body += wash(box(hx+.4,hy+.7,5.2,5.9),ink,.53);
    body += shape([[hx - .5, hy - .5], [hx + 4.5, hy - .35], [hx + 4.35, hy + 5.4], [hx - .6, hy + 5.2]], wall, .3);
    body += shape([[hx, hy], [hx + 3.8, hy + .12], [hx + 3.7, hy + 4.7], [hx - .1, hy + 4.5]], ink, .25);
    body += wash(box(hx+.18,hy+.3,3.4,3.35),roof,.87);
    body += line([[hx + 1.2, hy + .4], [hx + 1.1, hy + 4.2]], .25, .45);
    body += line([[hx + 2.6, hy + .4], [hx + 2.5, hy + 4.2]], .25, .4);
    body += circle(hx + 3.1, hy + 2.6, .2, ink);

    // Jars, a folded mat, or a little cloth canopy give terraces human use.
    const jx = w - p - 3.2, jy = h - p - 3.4;
    body += circle(jx+.63,jy+.89,1.35,ink,0,'opacity=".5"');
    body += circle(jx, jy, 1.25, wall, .22);
    body += circle(jx, jy, .68, light, .18);
    body += circle(jx, jy, .34, roof);
    if (q % 3 === 0) {
      body += circle(jx - 2.7, jy + .3, .92, wall, .2);
      body += circle(jx - 2.7, jy + .3, .4, light, .15);
    }
    const shade = q === 1 || q === 4 || q === 7 || family.key === 'shop-house';
    if (shade && w > 23 && h > (flipY ? 36 : 28)) {
      awning(p+2.3,h-p-10,Math.min(14,w-2*p-10),6.6,options.material==='shingle'?wall:accent);
    }
  }
  return {body: `<g data-roof-material="plaster" data-roof-axis="x" stroke-linejoin="round" stroke-linecap="round">${body}</g>`, sil};
}
