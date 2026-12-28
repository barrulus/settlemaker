import { drawCompound } from './burg-groups.mjs';
import { medievalHousing } from './medieval-housing.mjs';
import { desertRoof } from './medieval-desert.mjs';
import { tundraRoof } from './medieval-tundra.mjs';
import { coastalRoof } from './medieval-coastal.mjs';
import { tropicalRoof } from './medieval-tropical.mjs';
import { flattenRoofSections } from './roof-sections.mjs';

/** Rural building drawings: detached roofs, porches, local materials. */
export const villageBiomes = {
  temperate:{roof:'#b49b72',light:'#dac59d',wall:'#ded4be',accent:'#a5786e',wood:'#95816b',ground:'#a3c98d',description:'Thatch, warm plaster, timber porches and occasional tile or slate'},
  desert:{roof:'#c4ac89',light:'#e5d1ad',wall:'#ecddc1',accent:'#739b99',wood:'#ac916f',ground:'#d9c48f',description:'Earthen roof terraces, adobe cottages, shade porches and pale plaster'},
  tundra:{roof:'#85878c',light:'#adb3b8',wall:'#c6c6bd',accent:'#8c7775',wood:'#968879',ground:'#e6ecef',description:'Compact timber buildings, covered entries, steep roofs and settled roof snow'},
  tropical:{roof:'#ad9971',light:'#d1c193',wall:'#c9b58e',accent:'#769788',wood:'#8e7a5f',ground:'#6d9e5c',description:'Palm-thatch hips, raised timber floors, broad eaves and open verandas'},
  coastal:{roof:'#899b98',light:'#b2bdb5',wall:'#dedbca',accent:'#8b90a4',wood:'#9a9181',ground:'#cfd6b0',description:'Weathered shingles, pale walls, thatched huts and sheltered seaward roofs'},
};

export const ruralHousingForms = new Set(['sm-house','sm-house-tiled','sm-house-large-tiled','sm-longhouse','sm-boathouse']);
export const ruralVariantCount = 8;

export function drawVillage(id, variant = 0) {
  const [base,suffix]=id.split('--'),biome=suffix??'temperate',p=villageBiomes[biome];
  const ink='var(--sm-village-ink, #68574b)',snow='var(--sm-snow, #f2f6f8)',voidFill='var(--sm-void, #6b5460)';
  const t=role=>`var(--sm-village-${biome}-${role}, ${p[role]})`;
  const material=(name,value)=>`var(--sm-village-${name}, ${value})`;
  const tile=material('tile','#b78977'),tileLight=material('tile-light','#d3aa91');
  const slate=material('slate','#87939e'),slateLight=material('slate-light','#adb7bd');
  let body='',sil='';
  const n=v=>Number(v.toFixed(2));
  const poly=pts=>pts.map(([x,y],i)=>`${i?'L':'M'}${n(x)},${n(y)}`).join(' ')+'Z';
  const path=(d,fill='none',sw=.6,extra='')=>`<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${n(sw*.42)}" ${extra}/>`;
  const shape=(d,fill,sw=1.9)=>{
    body+=path(d,fill,sw);
    sil+=`<path d="${d}" fill="currentColor" stroke="currentColor" stroke-width="${n(sw*.42)}"/>`;
  };
  const rectPath=(x,y,w,h)=>`M${n(x)},${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;
  const softRect=(x,y,w,h)=>{
    const r=Math.min(.8,w*.15,h*.15);
    return `M${n(x+r)},${n(y)}H${n(x+w-r)}Q${n(x+w)},${n(y)} ${n(x+w)},${n(y+r)}V${n(y+h-r)}Q${n(x+w)},${n(y+h)} ${n(x+w-r)},${n(y+h)}H${n(x+r)}Q${n(x)},${n(y+h)} ${n(x)},${n(y+h-r)}V${n(y+r)}Q${n(x)},${n(y)} ${n(x+r)},${n(y)}Z`;
  };
  const rect=(x,y,w,h,fill,sw=.8,casts=false)=>casts?shape(softRect(x,y,w,h),fill,sw):body+=path(softRect(x,y,w,h),fill,sw);
  const line=(d,sw=.6,opacity=1)=>body+=path(d,'none',sw,`opacity="${opacity}"`);
  const circle=(x,y,r,fill,sw=.8,casts=false)=>{
    body+=`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" stroke="${ink}" stroke-width="${n(sw*.42)}"/>`;
    if(casts)sil+=`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="currentColor" stroke="currentColor" stroke-width="${n(sw*.42)}"/>`;
  };
  function roof(x,y,w,h,{kind='local',porch=false,form=variant,handmade=false}={}) {
    const thatched=kind==='thatch'||biome==='tropical'||(biome==='temperate'&&kind==='local');
    const main=kind==='tile'?tile:kind==='slate'?slate:kind==='thatch'&&biome==='coastal'?material('coastal-thatch','#b8ab8b'):t('roof');
    const light=kind==='tile'?tileLight:kind==='slate'?slateLight:kind==='thatch'&&biome==='coastal'?material('coastal-thatch-light','#d4c7a6'):t('light');
    const draw=biome==='desert'?desertRoof:biome==='tundra'?tundraRoof:thatched?(handmade&&biome!=='tropical'?medievalHousing:tropicalRoof):biome==='coastal'?coastalRoof:medievalHousing;
    // The ridge follows the long dimension. Native panel coordinates avoid a
    // transpose that would also transpose the lighting normal at render time.
    const panels=[[x,y,x+w,y+h,...(w>=h?['x']:[])]];
    const art=draw({key:'rural-roof',panels},(form+Math.round(x+y+w))%8,
      {material:thatched?'thatch':kind==='slate'?'slate':'tile',detailScale:porch?.4:.85,features:biome==='desert'&&!porch});
    body+=art.body.replace(/var\(--sm-city-roof-ink,[^)]+\)/g,ink)
      .replace(/var\(--sm-city-[a-z]+-(roof|light|wall|accent),[^)]+\)/g,(_,role)=>role==='roof'?main:role==='light'?light:t(role))
      .replace(/--sm-city-tundra-snow-shade/g,'--sm-village-tundra-snow-shade');
    sil+=art.sil;
  }
  function house(x,y,w,h,{kind='local',entry=true}={}) {
    // Visible wall band and a small entry belong to a detached rural house.
    rect(x+2,y+2,w-4,h+2,t('wall'),1.4,true);
    if(biome==='tropical')for(const X of [x+3,x+w-5])for(const Y of [y+3,y+h])rect(X,Y,2,5,t('wood'),.75,true);
    roof(x,y,w,h,{kind});
    for(const X of [x+5,x+w-9])rect(X,y+h+.8,4,1.4,t('wood'),.45);
    if(entry) {
      const px=x+w*.5-4;
      rect(px+.8,y+h-1,6.4,7,t('wood'),.9,true);
      roof(px,y+h-2,8,6,{kind,porch:true});
      rect(px+2.7,y+h+4,2.6,1.5,voidFill,.5);
    }
    if(w>30&&h>21&&biome!=='tropical'&&biome!=='desert') {
      const X=x+w-10,Y=y+5;
      if(biome==='tundra')body+=path(poly([[X-1,Y-.8],[X+5,Y-1],[X+5.8,Y+5],[X-1.5,Y+6]]),snow,0);
      rect(X,Y,4.5,5.5,t('wall'),.8);rect(X+.7,Y+.8,3.1,1.4,voidFill,.45);
    }
  }
  function hut() {
    // A single room with a street-facing stoop. Keep the long ridge running
    // from the door to the back wall, even on a near-square plot.
    if(base==='sm-hut-mud') {
      const clay=material('mud','#c3a080'),lime=material('mud-light','#ddbc98');
      rect(14,12,36,37,clay,1.8,true);
      // Reuse the weathered terrace while retaining the local mud pigments.
      const terrace=desertRoof({key:'mud',panels:[[14,12,50,46]]},2,{features:false});
      body+=terrace.body.replaceAll('var(--sm-city-roof-ink, #68574b)',ink)
        .replace(/var\(--sm-city-desert-(roof|light),[^)]+\)/g,(_,role)=>role==='roof'?clay:lime);
      for(const x of [20,25,39,44])rect(x,44,1.7,4,t('wood'),.65);
      rect(28,45,8,8,t('wood'),1,true);
      rect(30,47,4,4,voidFill,.7);
      rect(25,40,14,7,t('accent'),1,true);
      line('M28,40v7M32,40v7M36,40v7',.55,.7);
      rect(37,20,6,7,lime,.9);
      rect(38,21,4,4,voidFill,.55);
      line('M21,25h4m3,4h6m-12,8h5m12,-3h4',.55,.55);
      return;
    }
    house(14,11,36,37,{kind:biome==='coastal'?'thatch':'local'});
    if(biome==='desert') {
      rect(28,47,8,4,t('accent'),.7);
      line('M30,47v4m4,-4v4',.55);
      if(variant%3!==2) {
        body+=path('M23,42H42L41,47H24Z',ink,0,'opacity=".45"');
        body+=path('M23,40Q32,41 41,40L40,45Q32,44 24,45Z',variant%2?t('wood'):t('accent'),.64);
        for(const x of [25,29,33,37])body+=path(`M${x},40.7h1.7l.1,3.7h-1.6Z`,t('wall'),0,'opacity=".7"');
      }
    } else if(biome!=='tundra') {
      // Bound thatch and a staggered fringe where the roof overhangs the stoop.
      for(let i=0;i<19;i++){
        const x=16+i*1.74, y=44-(i*7%5)*.42;
        line(`M${n(x)},${n(y)}l-.4,2.5`,.82,.55);
        body+=path(`M${n(x+.4)},${n(y)}l-.24,2.1 .8,-.1Z`,t('wall'),0,'opacity=".52"');
      }
      line('M17,43Q32,42.5 47,43M17,44Q32,43.5 47,44',.85,.76);
      rect(27,46,10,2.4,t('wood'),.78);
      for(const x of [28,32,36])line(`M${x},46v2.4`,.55,.83);
    }
  }

  function tent() {
    // Six staked corners, canvas stretched over a ridge pole and an open fly.
    const cloth=material('reed-light','#c9bea4'),shade=material('reed','#a99c83');
    const hem=tile, stripe=t('wall');
    const rim=[[22,15],[42,15],[51,31],[42,47],[22,47],[13,31]];
    const pegs=[[19,10],[45,10],[55,31],[45,52],[19,52],[9,31]];
    for(const [i,[x,y]] of pegs.entries()) {
      line('M'+rim[i].join(',')+'L'+x+','+y,1.3);
      rect(x-.8,y-.8,1.6,1.6,t('wood'),.55,true);
    }
    shape(poly(rim),shade,2.2);
    const left=[27,30],right=[37,30];
    const faces=[
      [rim[0],rim[1],right,left], [rim[1],rim[2],right], [rim[2],rim[3],right],
      [rim[3],rim[4],left,right], [rim[4],rim[5],left], [rim[5],rim[0],left],
    ];
    for(const [i,axis] of [90,150,30].entries()) {
      const lit=i===2?i+3:i, dark=i===2?i:i+3;
      body+='<g data-roof-axis="'+axis+'">'+path(poly(faces[lit]),stripe,.9,'data-roof-face="negative"')
        +path(poly(faces[dark]),cloth,.9,'data-roof-face="positive"')+'</g>';
    }
    body+=path('M22,15H42L51,31L42,47H22L13,31ZM23,17L15.4,31L23,45H41L48.6,31L41,17Z',hem,.4,'fill-rule="evenodd"');
    line('M29,30L26,15M35,30L38,15M27,30L18,23M37,30L46,23M27,30L18,39M37,30L46,39',.8,.68);
    // Recess the seams and leave alternating folds in the canvas.
    for(const [a,b] of [[16,29],[20,22],[25,17],[31,17],[39,17],[45,23],[48,31],[44,39],[39,45],[25,45],[19,39]]) {
      const tip=a<32?27:37;
      body+=path(`M${a},${b}L${tip},30L${a+1},${b+.35}Z`,ink,0,'opacity=".23"');
      body+=path(`M${a},${b}L${tip},30L${a-.8},${b-.35}Z`,stripe,0,'opacity=".5"');
    }
    line('M24,18H40M17,32L23.5,43M47,32L40.5,43',.8,.56);
    body+=path('M26,30H39V32.5H26Z',ink,0,'opacity=".45"');
    rect(26,29,12,2,t('wood'),.75);
    shape('M26,47L32,33L38,47V51H26Z',voidFill,.9);
    body+=path('M32,32L23,47L27,49ZM32,32L41,47L37,49Z',hem,1);
    line('M28,50H36M28,48H36',.6,.85);
  }
  function belfry(x,y,s=10) {
    rect(x,y,s,s,t('wall'),1.2,true);
    roof(x,y,s,s,{kind:'slate',porch:true});
  }
  function wallPart(x=0,y=26,w=64,h=12) {
    const start=body.length;
    // Exactly periodic masonry and posts; the full-bleed ends have no end cap.
    if(biome==='tundra'||biome==='tropical') {
      shape(rectPath(x,y,w,h),t('wood'),0);
      sil+=`<path d="${rectPath(x,y-.35,w,h+.7)}" fill="currentColor" stroke="none"/>`;
      for(let X=x+2;X<x+w;X+=4) {
        body+=path(poly([[X-1.5,y+h],[X-1.5,y+1.5],[X,y],[X+1.5,y+1.5],[X+1.5,y+h]]),t('light'),.65);
      }
      if(biome==='tundra')body+=path(`M${x},${y+2}h${w}v1.5h-${w}Z`,snow,0);
      line(`M${x},${y+h-2}h${w}`,.8);
    } else {
      shape(rectPath(x,y,w,h),t('wall'),0);
      body+=`<g stroke-linecap="butt">${path(`M${x},${y+.7}h${w}M${x},${y+h-.7}h${w}`,'none',1.4)}</g>`;
      for(let yy=y+3;yy<y+h-1;yy+=3) {
        line(`M${x},${yy}h${w}`,.45,.65);
        for(let xx=x+(((yy-y)/3)%2?4:8);xx<x+w;xx+=8)line(`M${xx},${yy}v2.8`,.4,.65);
      }
      body+=path(rectPath(x,y+h-3,w,2.25),ink,0,'opacity=".37"');
      for(let xx=x;xx<x+w;xx+=8) {
        const span=Math.min(8,x+w-xx);
        body+=path(rectPath(xx,y+.95,span,2.1),t('light'),0,'opacity=".76"');
        body+=path(rectPath(xx,y+3,span,1.05),ink,0,'opacity=".42"');
        if(span>3) {
          rect(xx+.4,y+.75,span-1,2.3,t('wall'),.42);
          body+=path(rectPath(xx+.5,y+9.4,span-1,1.6),t('wall'),.46);
          line(`M${xx+1},${y+7.4}h2m1,-1.2h1.5`,.55,.52);
        }
      }
    }
    body=body.slice(0,start)+`<g stroke-linecap="butt">${body.slice(start)}</g>`;
  }
  function cottage(x,y,w,h,kind='local',boat=false) {
    const q=variant%8;
    // Each plan fits the same surveyed slot. Wings have their own roof axes;
    // shortening a main range makes room for an addition instead of stacking
    // identical rectangular porches on every house.
    const plans=[
      [[0,.02,1,.86],[.04,.59,.34,.42]],
      [[.07,.02,.83,.96]],
      [[0,.03,.77,.94],[.65,.4,.35,.55]],
      [[0,.01,1,.7],[.57,.48,.4,.53]],
      [[.16,0,.68,1],[.01,.14,.32,.65]],
      [[.02,.04,.96,.8],[.1,.62,.44,.38]],
      [[.04,0,.73,1],[.65,.06,.35,.55]],
      [[.02,.04,.96,.71],[.36,.48,.48,.52]],
    ];
    const panels=plans[q].map(([u,v,a,b])=>[x+u*w,y+v*h,w*a,h*b]);
    // Low, uneven plaster glimpses, not a white rectangular foundation slab.
    for(const [X,Y,W,H] of panels)shape(poly([[X+1.5,Y+1],[X+W-2,Y+1.7],
      [X+W-1.8,Y+H+1.1],[X+W*.58,Y+H+1.7],[X+2,Y+H+.7]]),t('wall'),.65);
    if(biome==='tropical')for(const[X,Y,W,H]of panels)for(const u of [.14,.81])rect(X+u*W,Y+H-.5,1.3,3,t('wood'),.45,true);
    const px=x+w*.5-4+(q%3-1)*1.5;
    if(!boat) {
      // The doorway remains near the nominal south entrance for access paths.
      shape(poly([[px+.4,y+h-5],[px+7,y+h-5.5],[px+7.2,y+h+4.5],[px+1,y+h+4.8]]),t('wall'),.65);
      roof(px-1,y+h-6,10+(q%2),9,{kind,porch:true,handmade:true,form:q+2});
    }
    for(const [i,[X,Y,W,H]]of panels.entries())roof(X,Y,W,H,{kind,handmade:true,form:q+i*3});
    // Some houses have an off-centre cross-gable, others a low lean-to.
    if(q===1||q===4)roof(px-1,y+h-9,10,12,{kind,porch:true,handmade:true,form:q+1});
    if(!boat)rect(px+3,y+h+3,2.4,1.5,voidFill,.35);
    if(q%3!==1) {
      const [X,Y,W,H]=panels[0];
      rect(X+W*.19,Y+H+.2,2.4,1,t('wood'),.3);
    }
    if(biome!=='tropical'&&biome!=='desert') {
      const [X,Y,W,H]=panels[0],cx=X+W*[.22,.72,.38,.68,.52,.78,.27,.63][q],cy=Y+H*(.25+(q%3)*.12);
      shapeChimney(cx,cy,2.4+(q%2)*.5);
    }
    if(boat){rect(18,43,28,3,voidFill,.8);line('M16,45V47M25,45V47M39,45V47M48,45V47',.6);}
  }
  function shapeChimney(x,y,w) {
    // Slightly skewed masonry, sized to the dwelling rather than the old slab.
    body+=path(poly([[x,y],[x+w,y+.25],[x+w-.2,y+3.6],[x-.3,y+3.3]]),t('wall'),.7);
    body+=path(poly([[x+.4,y+.6],[x+w-.5,y+.75],[x+w-.6,y+1.6],[x+.3,y+1.4]]),voidFill,0);
  }
  const compound=['sm-fort','sm-monastery','sm-caravanserai','sm-trading-post'].includes(base);
  if(compound)drawCompound(base,{biome,t,rect,circle,line,roof,belfry,shape,voidFill,snow});
  else if(base==='sm-house')cottage(12,15,40,31);
  else if(base==='sm-house-tiled')cottage(11,15,42,31,'tile');
  else if(base==='sm-house-large-tiled')cottage(8,13,48,33,'slate');
  else if(base==='sm-longhouse')cottage(6,20,52,23);
  else if(base==='sm-boathouse')cottage(7,20,50,22,'local',true);
  else if(base==='sm-tent')tent();
  else if(base.startsWith('sm-hut'))hut();
  else if(base==='sm-inn') {
    // A rural lodging house with an open stable yard, not an urban perimeter block.
    house(7,11,50,24,{kind:biome==='temperate'?'tile':'local',entry:false});
    house(7,34,14,17,{entry:false});
    house(43,34,14,17,{entry:false});
    roof(26,31,12,7,{kind:'local',porch:true});
    rect(29,37,6,2,voidFill,.55);
    rect(47,45,6,3,t('accent'),.65);
  }
  else if(base==='sm-chapel'&&biome==='desert') {
    rect(12,12,40,38,t('wall'),1.8,true);
    for(const[x,y]of [[16,16],[48,16],[16,46],[48,46]])circle(x,y,3,t('roof'),.9,true);
    // Dome ribs, a recessed drum and corner caps on a coursed stone dais.
    for(let y=14;y<=46;y+=4){
      line(`M13,${y}H51`,.5,.48);
      for(let x=y%8===2?16:20;x<50;x+=8)line(`M${x},${y}v3.6`,.5,.48);
    }
    for(const [x,y] of [[16,16],[48,16],[16,46],[48,46]]) {
      circle(x,y,2.7,t('roof'),.5);circle(x-.4,y-.45,1.85,t('light'),.45);circle(x,y,.58,t('accent'),.5);
    }
    circle(33,31,13.3,ink,.4);circle(32,30,13,t('wall'),.65);
    circle(32,30,12,t('roof'),.85);
    for(let i=0;i<16;i++){
      const at=(j,r)=>[32+r*Math.cos(j*Math.PI/8),30+r*Math.sin(j*Math.PI/8)];
      const opacity=n(.46-.34*Math.cos((i-1.5)*Math.PI/8));
      body+=path(poly([[32,30],at(i,11.9),at(i+.5,11.9),at(i+1,11.9)]),t('light'),.38,`opacity="${opacity}"`);
    }
    for(const r of [4,8,11.5])circle(32,30,r,'none',.48);
    circle(32,30,1.65,t('accent'),.85);circle(31.7,29.6,.72,t('wall'),.22);
    rect(27,49,10,5,t('wall'),.7,true);line('M27,51H37M27,52.5H37',.5);
  }
  else if(base==='sm-chapel'&&biome==='tropical') {
    rect(12,15,40,35,t('wood'),1.1,true);
    roof(8,21,48,27);roof(15,14,34,24);roof(23,10,18,15,{porch:true});
    rect(27,48,10,6,t('wood'),.8,true);line('M27.5,50H36.5M27.5,52H36.5',.65);
  }
  else if(base==='sm-chapel') {
    shape('M22,15V12Q22,3 32,3Q42,3 42,12V15Z',biome==='tundra'?snow:biome==='temperate'?slate:t('roof'),1.8);
    house(22,8,20,40,{kind:biome==='temperate'?'slate':'local'});belfry(26,40,12);
  }
  else if(base==='sm-cathedral') {
    shape('M22,14V11Q22,3 32,3Q42,3 42,11V14Z',slate,1.8);
    house(7,20,50,15,{kind:'slate',entry:false});house(22,7,20,43,{kind:'slate'});
    belfry(27,24,10);belfry(18,42,10);belfry(36,42,10);
  }
  else if(base==='sm-temple') {
    rect(9,12,46,40,t('wall'),1.8,true);
    for(let y=14;y<49;y+=4){
      line(`M10,${y}H54`,.55,.51);
      for(let x=y%8===2?14:18;x<53;x+=8)line(`M${x},${y}v3.8`,.54,.53);
    }
    for(const x of [13,51])for(let y=18;y<47;y+=7){
      circle(x+.7,y+1,1.8,ink,.3);
      circle(x,y,1.8,t('wall'),.7);circle(x,y,1,t('light'),.42);
    }
    roof(18,14,28,33,{kind:'tile'});rect(22,50,20,4,t('wall'),.7,true);line('M22,51.4H42M22,52.8H42',.5);
  }
  else if(base==='sm-kit-wall')wallPart();
  else if(base==='sm-kit-corner') {
    wallPart(0,26,38,12);
    // Use a rotated copy of the same 64-period construction for the south arm.
    const beforeBody=body,beforeSil=sil;body='';sil='';wallPart(32,26,32,12);
    body=beforeBody+`<g transform="rotate(90,32,32)">${body}</g>`;
    sil=beforeSil+`<g transform="rotate(90,32,32)">${sil}</g>`;
  }
  else if(base==='sm-kit-gate') {
    wallPart();rect(23,23,18,18,t('wood'),1.1,true);
    if(biome==='tundra'||biome==='tropical'){
      roof(17,23,30,18,{porch:true});line('M22,29V38M42,29V38',1.6);
    } else {
      house(10,18,14,26,{entry:false});house(40,18,14,26,{entry:false});
      rect(25,26,14,12,voidFill,.65);for(let x=27;x<39;x+=3)line(`M${x},27V37`,.7);
      line('M25,30H39M25,34H39',.65);
    }
  }
  else if(base==='sm-kit-keep') {
    house(11,16,42,30,{kind:'slate'});
    for(const[x,y]of [[9,14],[43,14]])belfry(x,y,12);
  }
  else if(base==='sm-kit-tower-drum'||(base==='sm-kit-tower'&&biome==='coastal')) {
    circle(32,32,17,t('wall'),1.9,true);circle(32,32,12.3,t('roof'),1);
    for(let i=-5;i<=5;i++) {
      const r=n(Math.sqrt(144-4*i*i));
      line(`M${32-r},${32+2*i}h${2*r}`,.9,.76);
      body+=path(`M${32-r},${32+2*i+.25}h${2*r}v.48H${32-r}Z`,t('wall'),0,'opacity=".33"');
    }
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,at=r=>[32+r*Math.cos(a),32+r*Math.sin(a)].map(n).join(',');
      line(`M${at(12.4)}L${at(16.9)}`,.82,.9);
      const x=32+14.6*Math.cos(a+.19),y=32+14.6*Math.sin(a+.19);
      body+=path(rectPath(x-.95,y-.75,2.4,2.25),ink,0,'opacity=".5"');
      rect(x-1.15,y-1.18,2.32,2.25,t('wall'),.62);
    }
    rect(26,28,6,5,t('wood'),.9);line('M27,29v3m2,-3v3m2,-3v3',.8,.84);
    if(biome==='coastal'){circle(32,32,6.5,t('light'),.9);line('M28,28L36,36M36,28L28,36',.65);}
  }
  else if(base==='sm-kit-tower-square'||base==='sm-kit-tower') {
    if(biome==='tropical'||biome==='tundra') {
      for(const[x,y]of [[18,18],[43,18],[18,43],[43,43]])rect(x,y,3,5,t('wood'),.85,true);
      rect(20,45,24,3,t('wood'),.8,true);roof(16,17,32,29,{});line('M21,47H43',.7);
    } else {
      rect(16,16,32,32,t('wall'),1.9,true);roof(21,21,22,22,{kind:'slate'});
      for(const[x,y]of [[18,18],[42,18],[18,42],[42,42]])rect(x,y,4,4,t('light'),.7);
    }
  }
  else throw new Error(`No village drawing for ${id}`);
  // Match the original apse vectors: cathedral east; these chapels south.
  const angle=base==='sm-cathedral'?90:base==='sm-chapel'&&!['desert','tropical'].includes(biome)?180:0;
  if(angle){body=`<g transform="rotate(${angle},32,32)">${body}</g>`;sil=`<g transform="rotate(${angle},32,32)">${sil}</g>`;}
  return {body:flattenRoofSections(`<g stroke-linejoin="round" stroke-linecap="round">${body}</g>`),sil:`<g stroke-linejoin="round" stroke-linecap="round">${sil}</g>`,biome,
    family:base,category:compound?'compound':base.includes('kit-')?'fortification':/chapel|cathedral|temple/.test(base)?'faith':'dwelling'};
}
