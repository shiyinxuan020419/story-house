// A continuous painted screen, seen between the shelf ledges. All coordinates
// belong to the woodwork, so the motif travels with the camera in portrait.
const palettes = {
  home: ['#315c5b','#85a69a','#e3d3a0','#497c71','#244b46','#e3ae60'],
  stump:['#436757','#acb57a','#ffe297','#7b904b','#4f642f','#ecb84a'],
  boat: ['#204f70','#70afc6','#d8e4d4','#357c8b','#174a62','#93ca9a'],
  jar:  ['#843c40','#cc8271','#ffdfae','#a76460','#622e3a','#fcad94'],
  race: ['#355f60','#81b29a','#ffdc95','#4b906a','#315d51','#f59754'],
  crow: ['#50496a','#a58bb1','#f5cea2','#745877','#40345c','#f6b96a'],
};

export function paintValley(ctx, w, h, key) {
  const [night,sky,paper,hill,ink,gold]=palettes[key];
  ctx.scale(w/1600,h/720);
  let seed=222+Object.keys(palettes).indexOf(key)*77;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function shape(path,color) {
    ctx.fillStyle=color;
    ctx.fill(new Path2D(path));
  }
  function ellipse(x,y,rx,ry,angle,color) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,angle,0,Math.PI*2);
    ctx.fillStyle=color;ctx.fill();
  }
  function place(x,y,angle,scale,draw) {
    ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);draw();ctx.restore();
  }
  const wash=ctx.createLinearGradient(0,38,0,573);
  for(const [at,color] of [[0,night],[.32,sky],[.51,paper],[.79,sky],[1,ink]])wash.addColorStop(at,color);
  ctx.fillStyle=wash;ctx.fillRect(0,0,1600,720);
  const halo=ctx.createRadialGradient(796,156,0,796,156,290);
  halo.addColorStop(0,night+'bd');halo.addColorStop(1,night+'00');
  ctx.fillStyle=halo;ctx.fillRect(460,0,680,467);
  for (const y of [235,387,435]) {
    for(let i=0;i<7;i++) {
      const x=i*249+rand()*143;
      place(x,y-rand()*89,0,.38+rand()*.84,()=>{
        shape('M-87 6Q-83 -4 -59 -8Q-46 -27 -22 -15C-6 -59 29 -44 37 -18Q68 -22 79 3L137 9Q35 14 -87 6','#fff6dc40');
        shape('M-93 20 Q-22 16 52 19Q-34 25 -93 20','#fff4d935');
      });
    }
  }
  const sunX=key==='jar'?535:1093;
  ellipse(sunX,343,46,46,0,'#fff3cbd9');
  for(let depth=0;depth<5;depth++){
    let level=335+depth*43;
    const base=rand()*10;
    ctx.fillStyle=depth===4?ink+'d5':depth===3?ink+'82':hill+['55','88','a8'][depth];
    ctx.beginPath();ctx.moveTo(0,720);
    for(let x=0;x<=1600;x+=2){
      const p=x*.0072+base+depth*3.11;
      let ridge=23*Math.sin(3.6*p)+19*Math.sin(1.97*p)+26*Math.sin(p)+6*Math.sin(9.1*p)+rand()*2;
      if(key==='boat'&&depth>1)ridge*=.18;
      ctx.lineTo(x,level+ridge);
    }
    ctx.lineTo(1600,720);ctx.closePath();ctx.fill();
    for(let i=0;i<22;i++){
      const x=rand()*1600;
      ellipse(x,level+rand()*37,12+rand()*94,.55+rand()*2.6,0,'#ffebbb24');
    }
  }
  const bird=()=>shape('M-30 -8 Q-19 -9 -9 -1 L-5 -2 Q-1 -13 14 -23 Q6 -11 6 -2 L18 2 L5 4 Q-2 8 -11 6 L-27 12 L-21 5 L-33 4 L-15 1Z',ink+'a3');
  for(const [x,y,s] of [[516,166,.63],[567,144,.95],[1062,182,.48],[1111,152,.74],[967,354,.38],[904,365,.50],[1001,321,.31]]){
    place(x,y+rand()*18,-.19+rand()*.34,s*(key==='crow'?1.4:1),bird);
  }
  function sprig(x,y,angle,len,depth) {
    const x1=x+len*Math.cos(angle), y1=y+len*Math.sin(angle);
    ctx.lineWidth=depth*depth*.44+1;
    ctx.strokeStyle=ink+'b7';ctx.lineCap='round';ctx.beginPath();
    ctx.moveTo(x,y);ctx.quadraticCurveTo((x1+x)/2,(y1+y)/2+9,x1,y1);ctx.stroke();
    if(depth) {
      sprig(x1,y1,angle-.12-rand()*.48,len*.71,depth-1);
      sprig(x1,y1,angle+.15+rand()*.55,len*.77,depth-1);
      return;
    }
    for(let i=0;i<5;i++){
      const x2=x1+rand()*39-18,y2=y1+rand()*40-15;
      const hue=rand()>.51?gold:ink;
      if(key==='jar'){
        for(let j=0;j<5;j++)place(x2,y2,j*1.256,1,()=>ellipse(5,0,6,4,0,rand()>.38?'#ffd5bdcc':'#df7a61ce'));
        ellipse(x2,y2,2,2,0,'#f9dc7b');
      }else if(key==='boat'){
        const bend=rand()*30-15;
        ctx.lineWidth=1;ctx.strokeStyle=ink+'7f';ctx.beginPath();ctx.moveTo(x2,y2);
        ctx.quadraticCurveTo(x2+bend,y2+48,x2+bend*2.6,y2+116);ctx.stroke();
        for(let n=0;n<7;n++)ellipse(x2+bend*n*.35+(n%2?4:-4),y2+n*15,3,12,n%2?-.48:.48,hue+'ad');
      }else place(x2,y2,angle+(rand()-.5)*3,.55+rand()*.86,()=>{
        shape('M0 0Q4 -13 27 -4Q13 8 0 0',hue+'a0');
        shape('M0 0L24 -4L3 1','#ffedbc77');
      });
    }
  }
  sprig(146,207,-.45,115,4);sprig(1420,167,3.1,100,4);
  if(key==='stump'||key==='home'||key==='race') {
    for(const x of [324,1266]) for(let i=0;i<10;i++){
      place(x+rand()*70,369+rand()*51,rand()*.96-.47,.45+rand()*.74,()=>{
        ctx.lineWidth=1.8;ctx.strokeStyle=ink+'a2';
        ctx.beginPath();ctx.moveTo(0,0);ctx.quadraticCurveTo(-24,-64,-3,-89);ctx.stroke();
        for(let k=0;k<9;k++)ellipse(-5+k*2.9,-89+k*k*.21,3,7,k*.09,gold+'e0');
      });
    }
  }
  // Fine flecks and the lower lip's shadow break up the flat paint.
  const shade=ctx.createLinearGradient(0,281,0,361);
  shade.addColorStop(0,'#35221675');shade.addColorStop(1,'#35221600');
  ctx.fillStyle=shade;ctx.fillRect(0,281,1600,80);
  for(let i=0;i<17500;i++){
    ctx.fillStyle=i%2?'#20140d14':'#fff3d325';
    ctx.fillRect(rand()*1600,rand()*720,.7+rand()*2.6,1);
  }
}
