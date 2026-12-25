/** Small settlement compounds. Entrances face the bottom edge of the 64-unit sheet. */
export function drawCompound(base, {biome, t, rect, circle, line, roof, belfry, shape, voidFill, snow}) {
  const wall=t('wall'), wood=t('wood'), light=t('light');
  const paving='var(--sm-yard, #dfd3b3)', water='var(--sm-paddy, #a9c6c2)';
  const red='var(--sm-village-tile, #b78977)', linen='var(--sm-snow, #f2f6f8)';
  const wing=(x,y,w,h,kind='local')=>roof(x,y,w,h,{kind,porch:true});
  const well=(x,y,r)=>{
    circle(x,y,r,wall,1.2,true);
    circle(x,y,r-.9,water,.65);
    line(`M${x-r+1.5},${y}q.6,-1 1.5,-1`,.45,.55);
  };
  const crate=(x,y)=>{
    rect(x,y,3.5,3.5,light,.75,true);
    line(`M${x},${y}l3.5,3.5m0,-3.5l-3.5,3.5`,.55);
  };
  const court=(x,y,w,h)=>{
    rect(x,y,w,h,paving,.9);
    for(let j=y+2;j<y+h-1;j+=3)for(let i=x+2+(j%2)*3;i<x+w-3;i+=6)
      line(`M${i},${j}l2.5,-.1v1`,.45,.3);
  };
  if(base==='sm-fort') {
    court(8,8,48,48);
    // Walkable curtain, battlements, four projecting drum towers and a double gate.
    rect(6,6,52,52,wall,1.5,true);
    court(11,11,42,42);
    for(let i=13;i<52;i+=4) {
      rect(i,6,2.3,1.8,light,.65);
      if(i<25||i>38)rect(i,56,2.3,1.8,light,.65);
      for(const x of [6,56])rect(x,i,1.8,2.3,light,.65);
    }
    for(const x of [8,56])for(const y of [8,56]) {
      circle(x,y,6,wall,1.35,true);
      circle(x,y,4,biome==='tundra'?snow:wood,.8);
      for(let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        circle(x+5*Math.cos(a),y+5*Math.sin(a),.84,light,.5);
      }
      line(`M${x-2},${y-3}v6m2,-6.8v7.6m2,-6.8v6`,.65,.6);
    }
    rect(19,14,26,25,wall,1.25,true);
    wing(20,15,24,21,'slate');
    for(const x of [16,39])for(const y of [12,30])belfry(x,y,9);
    rect(28,36,8,5,wall,.65,true);
    line('M28,38H36M28,39.5H36',.65);
    wing(12,40,12,12);
    well(46,45,3);
    rect(26,52,12,8,wood,1,true);
    line('M27,54H37M27,56H37M27,58H37',.75);
    for(const x of [19,36])belfry(x,50,9);
    rect(28,52,8,1.6,voidFill,.5);
  } else if(base==='sm-monastery') {
    // A cross church beside three covered walks and a quartered herb garden.
    court(16,12,41,42);
    rect(25,19,25,26,wall,1.1,true);
    for(const x of [27,39])for(const y of [21,33]) {
      rect(x,y,9,10,'var(--sm-olive, #7f9463)',.65);
      for(let i=1;i<9;i+=2)line(`M${x+i},${y+1}v8`,.65,.55);
      for(const j of [2,5,8])circle(x+4.5,y+j,1.1,'var(--sm-leaf, #2f6b34)',.45);
    }
    well(37.5,32,2.5);
    for(let i=21;i<46;i+=4) {
      for(const y of [18,46])circle(i+3,y,.75,wood,.6);
      circle(51,i,.75,wood,.6);
    }
    wing(50,9,10,46,'tile');
    for(const y of [8,46])wing(19,y,41,11,'tile');
    shape('M11,12V9C11,1 23,1 23,9V12Z',t('roof'),1.1);
    wing(10,9,14,46,'slate');
    wing(3,17,28,11,'slate');
    belfry(12,17,10);
    belfry(11,45,12);
    rect(13,57,8,4,wall,.8,true);
    line('M13,58.4H21M13,59.7H21',.7);
    // Gatehouse opening to the walk.
    rect(28,54,8,5,wall,.9,true);
    rect(29.5,56,5,2.5,voidFill,.55);
  } else if(base==='sm-caravanserai') {
    // A continuous lodging range around the well, shaded animal pens and broad portal.
    court(5,5,54,54);
    for(const x of [13,43])for(let y=16;y<49;y+=5.5) {
      rect(x,y,8,5.5,wood,.7,true);
      rect(x+.45,y+.5,7,4.5,light,.55);
      circle(x===13?20.5:43.5,y,.7,wall,.6);
    }
    for(let x=21;x<=43;x+=3.6)circle(x,18,.7,wood,.7);
    for(const x of [4,48])wing(x,4,12,56);
    wing(5,4,54,12);
    for(const x of [4,37])wing(x,48,23,12);
    for(const x of [7,57])for(const y of [7,57]){
      circle(x,y,4.5,wall,1.15,true);
      circle(x,y,3.2,t('roof'),.75);
      circle(x-.8,y-.8,1.9,light,0);
    }
    well(32,32,4.5);
    for(const x of [23,38]) {
      rect(x,21,3,21,wall,.7);
      rect(x+.65,22,1.7,19,water,.45);
    }
    crate(28,19);crate(32,20);
    rect(24,47,16,14,wall,1.15,true);
    rect(27,48,10,13,wood,.6);
    rect(28,49,8,12,paving,.45);
    wing(25,48,14,7,'tile');
    for(const x of [24,38])rect(x,56,2,5,t('accent'),.8);
  } else if(base==='sm-trading-post') {
    // Open-sided exchange, a loading dock, casks, freight and striped market awnings.
    court(6,10,51,44);
    rect(6,9,52,25,wood,1.1,true);
    for(let x=8;x<57;x+=2)line(`M${x},27v6.5`,.6,.65);
    wing(5,7,53,20,'tile');
    wing(43,23,15,18);
    wing(24,20,16,11,'slate');
    rect(28,31,8,5,light,.9,true);
    line('M28,32.5H36M28,34H36',.7);
    for(const [x,y] of [[39,37],[39,41],[43,42],[10,31],[14,32]])crate(x,y);
    for(const [x,y] of [[49,45],[54,45],[52,49],[22,33]]) {
      circle(x,y,2,wood,.9,true);circle(x,y,1.4,light,.65);
      line(`M${x-1.2},${y}h2.4`,.6);
    }
    for(const [x,y,colour] of [[4,40,red],[12,51,t('accent')],[37,51,red]]) {
      rect(x,y,15,8,linen,1,true);
      for(let i=0;i<15;i+=4)rect(x+i,y,2.1,8,colour,.3);
      line(`M${x},${y+3}h15`,1);
      for(const i of [1,5,9,13])circle(x+i,y+8,.95,colour,.45);
    }
  } else throw new Error(`Unknown compound ${base}`);
}
