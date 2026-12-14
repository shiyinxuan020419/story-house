import * as T from '../vendor/three-0.187.0/three.module.js';

const TAU = Math.PI * 2;
const IMPACT = 3.85;
const unit = x => T.MathUtils.clamp(x,0,1);
const mix = T.MathUtils.lerp;
const { sin, cos } = Math;
const v = (...xyz) => new T.Vector3(...xyz);
const up = v(0, 1, 0);
const cream = '#fff0c7', ink = '#352637', gold = '#ffc04c', red = '#cf4332';
const skin = '#ffc697', hair = '#352535', foam = '#d4fff0';
const ease = x => T.MathUtils.smoothstep(x, 0, 1);
const ball = new T.SphereGeometry(1, 22, 14);
const small = new T.SphereGeometry(1, 13, 9);
const detail = new T.SphereGeometry(1, 9, 6);
const fleck = new T.SphereGeometry(1,7,4);
const cube = new T.BoxGeometry();

// Static children are flattened into the nearest animated pivot. In
// particular, irises and glints blink as one, while sleeves follow the arms.
function fixed(parent,...position){
  const frame=node(parent,...position);
  frame.userData.fixed=true;
  return frame;
}

const pebble = new T.DodecahedronGeometry(1,1);

function node(parent, x = 0, y = 0, z = 0, size = 1) {
  const group = new T.Group();
  parent.add(group);
  group.position.set(x, y, z);
  group.scale.setScalar(size);
  return group;
}

// Each moving part has its own pivot. Bake all of its paper, paint and trim
// into a single indexed mesh, including the small details on the faces.
// One atlas keeps pigment, weave and small painted motifs in the same draw
// call as the sculpted forms. All pages share the original brushwork.
let swatches;
function paperPaint() {
  if (!swatches) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1536;
    const g = canvas.getContext('2d');
    let seed = 7821;
    function rand() {
      seed = (Math.imul(seed,1664525)+1013904223)>>>0;
      return seed/4294967296;
    }
    const goldInk='#f8cb79';
    function petal(x,y,a,b,angle,tone) {
      g.fillStyle=tone;
      g.beginPath();g.ellipse(x,y,a,b,angle,0,TAU);g.fill();
    }
    function blossom(x,y,s,tone) {
      for(let j=0;j<5;j++) {
        const a=j*TAU/5;
        petal(x+cos(a)*s*.58,y+sin(a)*s*.58,s*.5,s*.37,a,tone);
      }
      petal(x,y,s*.3,s*.3,0,'#e1a139');
      for (let j=0;j<7;j++) petal(x+cos(j)*s*.27,y+sin(j)*s*.27,s*.075,s*.075,0,'#fff3ae');
    }
    function line(color,w,...coords) {
      g.strokeStyle=color;g.lineWidth=w;g.beginPath();
      g.moveTo(...coords[0]);
      for (const pt of coords.slice(1)) g.lineTo(...pt);
      g.stroke();
    }
    function tile(n,base,draw) {
      g.save();g.translate(n%4*384,Math.floor(n/4)*384);
      g.beginPath();g.rect(0,0,384,384);g.clip();
      g.fillStyle=base;g.fillRect(0,0,384,384);
      draw?.();
      if(n!==4 && n!==5) {
        g.globalAlpha=.083;
        for(let i=0;i<6400;i++){
          g.fillStyle=rand()>.45 ? '#ffecbb' : '#543018';
          g.fillRect(rand()*384,rand()*384,1+rand()*6,1+rand()*2);
        }
      }
      g.restore();
    }
    function satin(blue) {
      for(let i=0;i<384;i+=4) {
        g.fillStyle='#f8d9a016';g.fillRect(0,i,384,1);
        g.fillStyle='#220a1418';g.fillRect(i,0,1,384);
      }
      for(let j=0;j<5;j++) for(let k=0;k<3;k++) {
        const x=(j+.33)*78+(k%2)*36, y=(k+.45)*130;
        g.save();g.translate(x,y);g.rotate((j+k)%2 ? .58 : -.68);
        if(blue){
          line('#f8cd86aa',2,[-34,-44],[0,0],[19,46]);
          for(let b=0;b<5;b++) {
            const side=b%2===0 ? 1 : -1;
            petal(-20+b*9+side*14,-25+b*14,19,4,side*-.48,'#f8ce86b0');
          }
        } else {
          g.strokeStyle='#ffc96a90';g.lineWidth=2.2;
          for(let b=0;b<5;b++){
            g.rotate(TAU/5);g.beginPath();g.ellipse(12,0,10,6,0,0,TAU);g.stroke();
          }
          petal(0,0,4,4,0,goldInk);
          line('#fcc77b99',1.6,[0,24],[6,39],[19,46]);
          petal(14,34,10,3,-.5,'#ffe2a09f');
        }
        g.restore();
      }
    }
    tile(0,'#fffaf4',()=>{});
    tile(1,'#17636a',()=>satin(true));
    tile(2,'#bc3426',()=>satin(false));
    tile(3,'#3093aa',()=>satin(false));
    tile(4,'#ffcf9e',()=>{
      for (const x of [93,291]){
        const glow=g.createRadialGradient(x,244,1,x,244,57);
        glow.addColorStop(0,'#ff7769');glow.addColorStop(.48,'#ff8e72c9');glow.addColorStop(1,'#ffa77f00');
        g.fillStyle=glow;g.fillRect(0,0,384,384);
        for (let j=0;j<7;j++) petal(x+rand()*32-16,239+rand()*12,1.3,1.3,0,'#d9513991');
      }
    });
    tile(5,'#302127',()=>{
      for(let x=0;x<384;x+=2) {
        const h=rand();
        g.globalAlpha=h*.42;
        line('#845246',.5+rand()*2,[x,0],[x+4,146],[x-1,384]);
      }
    });
    tile(6,'#814631',()=>{
      for(let j=0;j<98;j++) {
        const y=rand()*384;
        line(j%2 ? '#3f211928' : '#fec77234',rand()*3+.5,[-6,y],[89,y+sin(j)*7],[213,y-sin(j)*3],[390,y+2]);
      }
      for(let j=0;j<4;j++){
        const x=rand()*384,y=rand()*384;
        for(let k=1;k<7;k++){
          g.beginPath();g.ellipse(x,y,8*k,2*k,.05,0,TAU);g.strokeStyle='#30120e47';g.lineWidth=1.2;g.stroke();
        }
      }
    });
    tile(7,'#c18c4a',()=>{
      for(let x=0;x<=384;x+=14){
        const light=rand()>.6;
        g.fillStyle=light ? '#ffe09937' : '#85492132';g.fillRect(x,0,12,384);
        for(let y=0;y<384;y+=64) {
          const start=y+(x%28===0 ? 0 : 32);
          g.fillStyle='#ffe5a053';g.fillRect(x,start,13,26);
          g.fillStyle='#4b260f44';g.fillRect(x,start+22,14,4);
        }
      }
    });
    tile(8,'#74402e',()=>{
      for(let j=0;j<250;j++) {
        g.fillStyle=j%2 ? '#4d211514' : '#e89f5021';
        g.fillRect(0,rand()*384,384,rand()*7);
      }
      for(const x of [38,157,253,335]) {
        line('#d6995f',3,[x-16,314],[x+7,240],[x+5,198],[x+31,147]);
        line('#ca8045',1.8,[x+5,210],[x-13,166],[x-16,119]);
        for(const [u,v] of [[-16,127],[22,157],[-9,189],[8,224],[-2,278]]) {
          blossom(x+u,v,rand()*5+6,'#ffdfab');
          petal(x+u+7,v+19,5,10,-.46,'#b9a16b');
        }
      }
      for(let x=0;x<384;x+=8){
        line('#e0a55e',1.7,[x,93],[x+4,84],[x+8,93]);
      }
    });
    tile(9,'#f5deb1',()=>{
      for(let j=0;j<700;j++){
        petal(rand()*384,rand()*384,rand()*22,rand()*9,.22,j%2 ? '#ad704914' : '#fff8cf38');
      }
    });
    tile(10,'#489790',()=>{
      for(let j=0;j<1800;j++) {
        const x=rand()*384,y=rand()*384;
        petal(x,y,rand()*13,.4+rand()*1.56,.04*sin(j),['#a4d7c944','#fff4bf76','#08465544','#4897a884'][j%4]);
      }
    });
    tile(11,'#f7dbab',()=>{
      for(let x=0;x<384;x+=12)for(let y=0;y<384;y+=12)line('#be83482f',1.6,[x,y],[x+6,y+8],[x+12,y]);
    });
    tile(12,'#ecb355',()=>{
      for(let x=0;x<=384;x+=15) line('#8b451596',2,[x,0],[x+11,96],[x,192],[x+11,288],[x,384]);
    });
    tile(13,'#d6964a',()=>satin(false));
    tile(14,'#785978',()=>satin(true));
    tile(15,'#c18648',()=>{
      for(let i=0;i<234;i++){
        const x=rand()*384;
        line(i%2 ? '#f9d2934a' : '#56351741',rand()*2,[x,0],[x+cos(i)*5,134],[x+sin(i)*11,265],[x,384]);
      }
    });
    swatches=canvas;
  }
  const texture = new T.CanvasTexture(swatches);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

// Organic profiles for cheeks, sleeves, fingers, lapels and flyaway locks.
function profileShape(rows, segments = 28, folds = 0, depth = 1) {
  const g = new T.LatheGeometry(rows.map(([y,r])=>new T.Vector2(r,y)),segments);
  const p=g.attributes.position;
  for(let k=0;k<p.count;k++){
    const j=k%rows.length, a=Math.floor(k/rows.length)/segments*TAU;
    const f=1+(rows[j][2]??1)*folds*(sin(8*a+.37*j)+.54*cos(13*a+.19*j));
    p.setXYZ(k,p.getX(k)*f,p.getY(k),p.getZ(k)*depth*f);
  }
  g.computeVertexNormals();
  return g;
}


function workshop(sharedTexture) {
  const parts = new Map();
  const paint = new T.MeshStandardMaterial({ vertexColors: true, map:sharedTexture('robe-atlas', paperPaint), roughness: .79, side: T.DoubleSide });
  const q = new T.Quaternion();
  const matrix = new T.Matrix4(), normal = new T.Matrix3();
  const point = v(), tint = new T.Color();
  function add(parent, shape, color, xyz, scale = [1,1,1], rotation = [0,0,0]) {

    if (rotation.isQuaternion) q.copy(rotation);
    else q.setFromEuler(new T.Euler(...rotation));
    matrix.compose(v(...xyz), q, v(...scale));
    while(parent.userData.fixed){
      parent.updateMatrix();
      matrix.premultiply(parent.matrix);
      parent=parent.parent;
    }
    if (!parts.has(parent)) parts.set(parent, { p: [], n: [], c: [], i: [], uv: [] });
    const { p,n,c,i,uv } = parts.get(parent);
    const base = p.length / 3;
    normal.getNormalMatrix(matrix);
    const pos = shape.attributes.position;
    const tile = typeof color === 'number' ? color : 0;
    tint.set(tile ? '#ffffff' : color);
    const u0=tile%4, v0=Math.floor(tile/4);
    for (let k = 0; k < pos.count; k++) {
      point.fromBufferAttribute(pos,k).applyMatrix4(matrix);
      p.push(point.x,point.y,point.z);
      point.fromBufferAttribute(shape.attributes.normal,k).applyNormalMatrix(normal);
      n.push(point.x,point.y,point.z);
      let u=shape.attributes.uv.getX(k),w=shape.attributes.uv.getY(k);
      if(tile===4){
        u=.5+pos.getX(k)*1.548;
        w=.5+pos.getY(k)*1.789;
      }
    if (shape.type==='ExtrudeGeometry') {
        u=pos.getX(k)/5.26+.5;
        w=tile===9 ? pos.getY(k)/1.1 : tile===6 ? pos.getY(k)*1.7 : pos.getY(k)/3.32+.5;
        if(tile===6 && Math.abs(shape.attributes.normal.getZ(k))<.6){
          u=pos.getZ(k)/.88+.024;
          w=pos.getX(k)/3.32+.5;
        }
      }
      if(tile===8)w=pos.getY(k)/1.13;
      uv.push((u0+.013+.974*T.MathUtils.clamp(u,0,1))/4,1-(v0+.987-.974*T.MathUtils.clamp(w,0,1))/4);
      const wash=tile===4 ? 1-.083*Math.max(0,-pos.getY(k)/.276):1;
      c.push(tint.r*wash,tint.g*wash,tint.b*wash);
    }
    const indices = shape.index;
    for (let k = 0; k < (indices?.count ?? pos.count); k++) i.push(base + (indices ? indices.getX(k) : k));
  }
  function oval(parent, color, x,y,z, a,b = a,c = a, rot) {
    const extent = Math.max(a,b,c);
    const shape = extent < .021 ? fleck : extent < .058 ? detail : (extent < .2 || Math.min(a,b,c) < .014) ? small : ball;
    add(parent, shape, color, [x,y,z],[a,b,c],rot);
  }
  function box(parent, color, x,y,z, a,b,c,rot) {
    add(parent,cube,color,[x,y,z],[a,b,c],rot);
  }
  function stem(parent, color, start, end, r, tip = r, sides = 9) {
    const p = v(...start), d = v(...end).sub(p);
    const shape = new T.CylinderGeometry(tip, r, d.length(), sides);
    add(parent,shape,color,p.addScaledVector(d,.5).toArray(),undefined,q.setFromUnitVectors(up,d.normalize()));
  }
  function line(parent, color, path, r = .012, sides = 5) {
    const curve = new T.CatmullRomCurve3(path.map(point => v(...point)));
    add(parent,new T.TubeGeometry(curve,path.length * (r < .012 ? 2 : 3),r,sides),color,[0,0,0]);
  }
  function taper(parent,color,path,radius){
    const curve=new T.CatmullRomCurve3(path.map(pt=>v(...pt)));
    const steps=path.length*2, radial=radius>.014 ? 8 : 5;
    const geo=new T.TubeGeometry(curve,steps,1,radial);
    const pos=geo.attributes.position;
    for(let j=0;j<=steps;j++){
      const u=j/steps, center=curve.getPointAt(u);
      const width=radius*(.024+.976*Math.pow(sin(Math.PI*u),.66));
      for(let k=0;k<=radial;k++){
        const idx=j*(radial+1)+k;
        point.fromBufferAttribute(geo.attributes.normal,idx).multiplyScalar(width).add(center);
        pos.setXYZ(idx,point.x,point.y,point.z);
      }
    }
    add(parent,geo,color,[0,0,0]);
  }
  function cut(parent, color, path, depth, xyz, rotation, bevel = .004) {
    const shape = path instanceof T.Shape ? path : new T.Shape(path.map(([x,y]) => new T.Vector2(x,y)));
    const geo = new T.ExtrudeGeometry(shape,{depth, bevelEnabled: bevel > 0, bevelThickness: bevel,
      bevelSize: bevel, bevelSegments: 1, curveSegments: 12});
    add(parent,geo,color,xyz,undefined,rotation);
  }
  function ring(parent, color, x,y,z,r,thickness, span = TAU, offset = 0) {
    add(parent,new T.TorusGeometry(r,thickness,thickness < .01 ? 4 : 6,r < .085 ? 14 : 32,span),color,[x,y,z],undefined,[Math.PI/2,0,offset]);
  }
  function finish() {
    for (const [parent, {p,n,c,i,uv}] of parts) {
      const geo = new T.BufferGeometry();
      for (const [key,data] of [['position',p],['normal',n],['color',c]]) geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geo.setIndex(i);
      const mesh = new T.Mesh(geo,paint);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
    }
    parts.clear();
  }
  return { add, oval, box, stem, line, cut, ring, taper, finish };
}

const robes = {
  guest: ['#13717b','#174253','#e6972b'],
  elder: ['#715177','#4a3d61','#e9a14e'],
  guang: ['#d7452e','#932c2c','#244e56'],
  kid: ['#32a9be','#23587e','#ffbe47'],
  playmate: ['#ffb037','#a2472b','#8b3829'],
  friend: ['#649453','#345c4c','#ffd270'],
};

// Soft lips, tongue and the top row of teeth share one small curved surface.
// Keep the contour on the cheek profile even when a laugh narrows to a sigh.
function expressiveMouth(face) {
  const count = 20, stride = count+1;
  const position = new T.BufferAttribute(new Float32Array(stride*11*3),3);
  position.setUsage(T.DynamicDrawUsage);
  const colors=[],tri=[];
  for(let row=0;row<11;row++){
    const tone=new T.Color(['#9b3e33','#882e28','#772828','#682229','#602025','#571d22','#57212a','#ed7663','#ff9278','#ffeed5','#fff7e2'][row]);
    for(let j=0;j<=count;j++){
      colors.push(tone.r,tone.g,tone.b);
      if(row===6 || row===8 || row===10 || j===0)continue;
      const a=stride*row+j-1,b=a+stride;
      tri.push(a,a+1,b,b,a+1,b+1);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',position);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(tri);
  geometry.boundingSphere = new T.Sphere(v(0,-.12,.235),.135);
  const mesh = new T.Mesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.73,
  }));
  mesh.receiveShadow=true;
  face.add(mesh);
  function place(i,x,y,offset) {
    const h=y/.276;
    const f=.305-.028*h*h+.013*Math.exp(-((h+.32)**2)/.065);
    const depth=(.261-.014*h)*Math.sqrt(Math.max(0,1-h*h-(x/f)**2));
    position.setXYZ(i,x,y,depth+offset);
  }
  return (smile,gasp,breath) => {
    const joy=unit(smile),worry=unit(-smile);
    const halfWidth=.049+.027*joy-.011*gasp;
    const height=.013+.042*joy+.068*gasp+breath*(.013*gasp+.006*joy);
    for(let j=0;j<=count;j++){
      const u=2*j/count-1,x=halfWidth*u,r=1-u*u;
      const y=-.118+.012*joy+(.027*joy-.017*worry)*u*u;
      const open=height*(gasp*Math.sqrt(r)+(1-gasp)*Math.pow(r,.68));
      const top=y+open*(.21+.24*gasp);
      const bottom=top-open;
      const tongue=unit((height-.018)/.027)*unit(1.05-u*u*1.71);
      const teeth=joy*unit(1.15-u*u*1.94);
      for(let k=0;k<=6;k++)place(j+k*stride,x,bottom+open*k/6,.003);
      place(j+7*stride,x,bottom+.045*open,.0055);
      place(j+8*stride,x,bottom+(.045+.319*tongue)*open,.0055);
      place(j+9*stride,x,top-(.047+.213*teeth)*open,.0054);
      place(j+10*stride,x,top-.047*open,.0054);
    }
    position.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}

// Two tails sewn to one knot. Flex increases toward the free end and the
// wave travels down the silk a beat after the head turns.
function hairSilk(knot,color,adult) {
  const n=17,rows=5;
  const pos=new T.BufferAttribute(new Float32Array(2*(n+1)*rows*3),3);
  pos.setUsage(T.DynamicDrawUsage);
  const pigments=[],index=[];
  const cloth=new T.Color(color), hem=new T.Color('#ffbf59');
  for(let j=0;j<2;j++)for(let i=0;i<=n;i++)for(let k=0;k<rows;k++){
    const c=i===n-2 ? hem : cloth;
    const light=[.68,1.05,1.16,.97,.76][k]*(j ? 1 : .91);
    pigments.push(c.r*light,c.g*light,c.b*light);
    if(i>0&&k>0) {
      const q=((n+1)*j+i)*rows+k, a=q-rows-1;
      index.push(a,q-1,a+1,a+1,q-1,q);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',pos);geometry.setAttribute('color',new T.Float32BufferAttribute(pigments,3));
  geometry.setIndex(index);
  geometry.boundingSphere=new T.Sphere(v(-.31,-.174,-.17),.49);
  const silk=new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.59}));
  silk.castShadow=silk.receiveShadow=true;
  knot.add(silk);
  return (t,wind,toss) => {
    for(let j=0;j<2;j++)for(let i=0;i<=n;i++){
      const u=i/n,side=j*2-1;
      const wave=sin(5.4*t-7.75*u+side*.69);
      const len=(adult ? .485 : .448)-side*.046;
      const rise=wind*(wave*.051+.043*sin(2.72*t-3.41*u+side*.54))+toss*.168;
      const x=-.075-len*u+.024*sin(6*u)*u;
      const y=-.033-.247*ease(u*1.02)+.099*side*u*u+.056*sin(6.5*u)*u+rise*u*u;
      const z=-.023-.223*u+.054*side*u+(.037*wind*wave-.056*toss)*u*u;
      const twist=side*.45+.61*sin(6*u+t*3.45)*u;
      for(let k=0;k<rows;k++){
        const d=(k-2)*.5;
        const w=d*(.023+.009*sin(u*2.9));
        const tip=i===n?.032*(1-Math.abs(d)):0;
        pos.setXYZ(((n+1)*j+i)*rows+k,x+tip-.012*d*sin(u*5.96),
          y+w*cos(twist),z+w*sin(twist)-.006*d*d);
      }
    }
    pos.needsUpdate=true;
    geometry.computeVertexNormals();
  };
}


// The sash is the fixed line of the garment. Deform the portion below it
// in the actor's local coordinates, carrying the gold piping with the cloth.
function skirtMotion(body,bottom) {
  let position, indices, base, weights, wave;
  let frameTime;
  function bind() {
    const mesh=body.children.find(child=>child.isMesh);
    if (!mesh) return;
    position=mesh.geometry.attributes.position;
    position.setUsage(T.DynamicDrawUsage);
    base=position.array.slice();
    indices=[];weights=[];wave=[];
    for(let j=0;j<position.count;j++) {
      const y=base[j*3+1];
      if(y>=.057) continue;
      const u=ease((.057-y)/(.057-bottom));
      indices.push(j*3);
      weights.push(u);
      wave.push(Math.atan2(base[j*3],base[j*3+2])*2.0);
    }
  }
  return (time,wind,lurch) => {
    if(time===frameTime)return;
    if(!position)bind();
    if(!indices?.length)return;
    frameTime=time;
    const breath=.007*wind*sin(time*3.56);
    const shift=.012*wind*sin(time*2.63)+.029*lurch;
    const fabric=position.array;
    for(let k=0;k<indices.length;k++) {
      const j=indices[k], u=weights[k];
      const fold=(.006*wind+.011*Math.abs(lurch))*sin(wave[k]-time*4.29-u);
      fabric[j]=base[j]+u*(shift+1.79*fold*base[j]);
      fabric[j+1]=base[j+1]+u*(fold+.014*Math.abs(lurch));
      fabric[j+2]=base[j+2]+u*(breath+2.5*fold*base[j+2]-.013*lurch);
    }
    position.clearUpdateRanges();
    position.addUpdateRange(indices[0],indices[indices.length-1]+3-indices[0]);
    position.needsUpdate=true;
  };
}

// Pose the eyes before turning the chin. All offsets are evaluated against
// the page's clock, so a paused or replayed reading restores the same face.
function expressionTrack(ctx,who,expression,phase) {
  const i=ctx.index;
  const pose={};
  return (t,still,beat)=>{
    const age=still ? 8 : t-IMPACT;
    const time=still ? 0 : t;
    const ramp=(start,length)=>still ? 1 : ease((t-start)/length);
    const hit=(start,length)=>ease((age-start)/length);
    const pulse=(a,b,c,d)=>hit(a,b)-hit(c,d);
    const flutter=still ? 0 : sin(2.27*t+phase);
    const cycle=(time+Math.abs(phase)*1.84)%3.91;
    let shut=still ? 0 : ease((cycle-.18)/.073)-ease((cycle-.27)/.106);
    let smile=expression==='happy' ? .84 : expression==='alert' ? -.38 : -.78;
    let gasp=expression==='alert' ? .77 : 0;
    let pitch=0,yaw=0,tilt=0,focusX=0,focusY=0,lift=0,toss=0;
    if(who==='guest') {
      if(i===2) {
        const slip=hit(-1.24,.368), drop=hit(-.77,.488), lost=hit(.22,.67);
        const recoil=pulse(-.05,.193,.19,.415);
        const wonder=hit(1.18,.537);
        const glance=still ? 0 : sin((age-1.54)*3.8)*wonder;
        smile=.71-1.22*slip-.37*lost;
        gasp=.67*slip+.28*drop-.73*lost+.04*glance;
        focusX=.81-.83*drop+.63*glance;
        focusY=-.27-.53*slip-.12*lost;
        pitch=.105-.265*recoil+.045*lost;
        yaw=.148-.332*drop-.148*lost+.274*glance;
        tilt=-.088+.182*slip-.194*lost;
        lift=.49*slip-.43*lost+.126*glance;
        shut=Math.max(shut,pulse(.025,.065,.144,.135));
        toss=.84*pulse(-.88,.36,-.13,.35)-.36*recoil;
      } else if(i===3) {
        const point=ramp(1.76,.61);
        focusY=-.91+.86*point;focusX=-.194+.426*point;
        smile=-.53+1.26*point;gasp=.066*point*(1+beat);
        pitch=.22-.431*point;yaw=.19*point;tilt=-.097*point;
      } else if(i===4) {
        const look=ramp(.27,.63)-ramp(2.52,.77);
        focusY=-.79*look;focusX=.62-.75*look;
        pitch=.424*look;yaw=.415-.18*look;
        smile=.84-.57*look;
      } else if(i===5) {
        const search=still ? -.33 : sin(1.69*t+.27);
        focusX=search;focusY=-.78;smile=-.93;
        pitch=.193;yaw=.21*search;tilt=.132*search;lift=.34*flutter;
        gasp=.39*(1-search*search);
      } else if(i===6) {
        const turn=ramp(1.75,.93);
        focusX=.91-1.75*turn;focusY=.2-.75*turn;
        yaw=.793-1.08*turn;tilt=.19*turn;pitch=.195*turn;
        gasp=.195+.619*turn;lift=.266*turn;
      } else {
        focusX=.78;focusY=-.45;
        pitch=.133+.046*flutter;
        yaw=.109+.079*flutter;tilt=.069;
      }
    } else if(who==='guang') {
      if(i===5) {
        const liftStone=hit(-3.39,1.34);
        const drive=hit(-.59,.53),brace=pulse(-1.075,.52,-.23,.23);
        const recoil=pulse(-.066,.174,.23,.502);
        const safe=hit(1.011,.84);
        focusX=.26+.54*liftStone-.97*drive+1.03*safe;
        focusY=-.888+1.35*liftStone-1.014*drive+.27*safe;
        yaw=-.12-.028*drive+.212*safe;
        pitch=.349-.433*liftStone+.074*drive+.124*safe;
        tilt=-.071*brace+.117*recoil+.107*safe;
        smile=-.57-.43*brace+.51*drive+.875*safe;
        gasp=.294*recoil+.172*pulse(.11,.17,.69,.42);
        lift=-.29*brace+.39*recoil+.11*safe;
        shut=Math.max(shut,pulse(-.04,.053,.072,.124));
        toss=-.34*brace+1.03*pulse(-.31,.36,.04,.405)-.45*pulse(.302,.245,.546,.34);
      } else if(i===3) {
        const alarm=ramp(.37,.46);
        focusX=.91;focusY=.26;tilt=.082*alarm;
        smile=.68-1.47*alarm;gasp=.79*alarm;yaw=.359*alarm;
        pitch=-.211*alarm;lift=.27*alarm;toss=.52*(alarm-ramp(.86,.52));
      } else if(i===4) {
        const find=ramp(.19,.459);
        yaw=.38-.094*find;focusX=.65-.48*find;focusY=.23-1.13*find;
        pitch=.192*find;tilt=-.128+.178*find;lift=.363*(1-find);
        smile=-.89+.95*ramp(1.61,.62);gasp=.59*(1-find);
      } else if(i===6) {
        yaw=.197;pitch=.079+.167*(ramp(.84,.35)-ramp(1.19,.47));
        focusX=.71;smile=.967;tilt=.114;
      } else {
        focusX=.39+.406*beat;focusY=.36*flutter;
        pitch=-.084*flutter;tilt=.114*beat;smile=.852+.11*beat;
      }
    } else if(who==='kid'){
      if(i===5) {
        const brace=pulse(-.33,.26,.204,.327);
        const safe=hit(1.126,.686);
        shut=Math.max(shut,pulse(-.112,.092,.198,.29));
        smile=-.806+.21*brace+1.382*safe;
        gasp=.691+.133*flutter-.59*safe;
        yaw=-.27+.341*safe;pitch=.306-.218*brace-.343*safe;
        tilt=-.088+.206*safe;focusX=-.848;focusY=-.39+.86*safe;
        lift=.315-.41*safe;toss=.61*brace-.193*safe;
      } else if (i===3||i===4) {
        const slip=i===3 ? ramp(.306,.314) : 1;
        gasp=.872*slip;smile=.72-1.58*slip;
        focusX=-.87;focusY=.275*flutter;tilt=-.116*flutter;
        pitch=.217-.138*slip;yaw=-.278;lift=.25*slip;
        if (i===3) shut=Math.max(shut,ramp(.61,.116)-ramp(.851,.189));
      } else if(i===2) {
        const peek=ramp(1.058,.83);
        pitch=.281*peek;yaw=.411-.24*peek;focusX=-.616;focusY=-.99*peek;
        smile=.74-.62*peek;gasp=.41*peek;
      } else if(i===6) {
        const sigh=ramp(.62,.795);
        shut=Math.max(shut,ramp(.515,.122)-ramp(.807,.271));
        focusX=-.75;focusY=.412;yaw=-.155;tilt=-.118;
        smile=-.068+.931*sigh;gasp=.524*(1-sigh);
        pitch=.188*(1-sigh)-.095*sigh;
      } else{focusX=.89;focusY=.55*flutter;tilt=-.134*beat;}
    } else if(who==='elder') {
      yaw=-.138;focusX=-.711;focusY=-.49;pitch=.106;
      smile=.763;tilt=.086;
    } else {
      focusX=i===1 ? -.865 : .84;focusY=i===1 ? .411*flutter : .21;
      yaw=i===1 ? -.29 : .844;tilt=.133*beat;
    }
    return Object.assign(pose,{smile,gasp:unit(gasp),shut,lift,focusX,focusY,toss,pitch,yaw,tilt});
  };
}


function portrait(ctx,face,who) {
  const { add, oval, stem, taper, line } = ctx;
  const adult=who==='guest'||who==='elder';
  const blink=node(face);
  const pupils=node(blink);
  const brows=[];
  let waveSilk;
  // Full cheeks, a narrow chin and a broad forehead. Blush is painted in
  // the same plane as the skin so no separate cheek pieces show in profile.
  const head=new T.SphereGeometry(1,42,28);
  const pos=head.attributes.position;
  for(let j=0;j<pos.count;j++){
    const h=pos.getY(j);
    pos.setXYZ(j,pos.getX(j)*(.305-.028*h*h+.013*Math.exp(-((h+.32)**2)/.065)),.276*h,
      pos.getZ(j)*(.261-.014*h));
  }
  head.computeVertexNormals();
  add(face,head,4,[0,0,0]);
  for (const side of [-1,1]) {
    const ear = fixed(face,side*.289,-.026,.005);
    ear.rotation.y=side*.43;
    oval(ear,'#ffc292',0,0,0,.061,.077,.047);
    oval(ear,'#eb875c',side*.005,-.002,.042,.036,.049,.012);
    taper(ear,'#ffb17d',[[0,-.016,.057],[side*.02,.006,.055],[side*.01,.021,.056],[0,.015,.058]],.008);
    const eye=fixed(blink,side*.113,.001,.239,adult ? .887 : 1);
    eye.rotation.y=side*.286;
    const orbit=fixed(pupils,side*.113,.001,.239,adult ? .887 : 1);
    orbit.rotation.y=side*.286;
    oval(eye,'#fff2ce',0,-.003,0,.054,.054,.018);
    const iris=fixed(orbit,0,0,.012,.952);
    oval(iris,'#301b20',0,-.002,.002,.039,.049,.017);
    oval(iris,'#94502a',0,-.016,.009,.034,.034,.014);
    oval(iris,'#201824',0,.005,.012,.029,.038,.015);
    oval(iris,'#fffdf1',-.011,.021,.028,.0115,.0125,.0055);
    oval(iris,'#ffd994',.014,-.024,.024,.0058,.006,.004);
    taper(eye,ink,[[-side*.049,.003,.005],[-side*.022,.043,.011],[side*.018,.051,.013],[side*.049,.026,.005],[side*.061,.029,.002]],.008);
    const brow=node(face,side*.112,.093,.227);
    taper(brow,'#483033',[[-side*.055,-.012,.017],[-side*.02,.009,.009],[side*.022,.012,-.008],[side*.054,-.008,-.028]],adult ? .015 : .0125);
    brows.push(brow);
    taper(eye,'#ca6645',[[side*.032,-.046,.002],[side*.046,-.04,-.001],[side*.056,-.032,-.005]],.003);
  }
  oval(face,'#f4a071',0,-.051,.258,.025,.016,.018);
  oval(face,'#ffd3a2',0,-.045,.264,.021,.014,.016);
  oval(face,'#ffe9c9',-.006,-.041,.279,.009,.004,.002);
  const mouth=expressiveMouth(face);

  // The edge of the swept cap follows the temples, then curls behind
  // both ears. Curved strands break up the outline and catch the key light.
  const cap=new T.SphereGeometry(1,44,17);
  const p=cap.attributes.position;
  for(let j=0;j<p.count;j++){
    const a=cap.attributes.uv.getX(j)*TAU;
    const cut=1.56-.663*cos(a)+.077*sin(a*3+.5);
    const t=cut*(1-cap.attributes.uv.getY(j));
    p.setXYZ(j,.326*sin(t)*sin(a),.295*cos(t)+.034,.305*sin(t)*cos(a)-.023);
  }
  cap.computeVertexNormals();
  add(face,cap,5,[0,0,0]);
  for (const s of [-1,1]){
    for(let j=0;j<4;j++){
      const root=.057*s+j*.023*s;
      const path=[
        [root,.281-j*.004,.11],[s*(.131+.011*j),.246-.018*j,.156],
        [s*(.244-.013*j),.154-.012*j,.129+.015*j],
        [s*(.282-.021*j),.033+.029*j,.065+.038*j],
        [s*(.273-.024*j),-.036+.037*j,.055+.041*j],
      ];
      taper(face,j%2 ? '#352226' : '#402729',path,.044-j*.004);
      taper(face,'#704332',path.map(([x,y,z])=>[x,y+.011,z+.038-j*.004]),.0029);
    }
  }
  if(who==='kid'||who==='playmate'){
    for(let j=-2;j<=2;j++){
      const x=.068*j;
      const z=.201-.014*Math.abs(j);
      const path=[[x-.041,.252,z-.092],[x-.021,.216,z-.023],[x+.021,.178,z+.009],[x+.047,.141+.018*cos(j),z+.009]];
      taper(face,j%2 ? '#3e2522' : '#342022',path,.046);
      taper(face,'#734633',path.map(([x,y,z])=>[x,y,z+.044]),.003);
    }
  } else for(let j=0;j<4;j++){
    const h=j*.021;
    const path=[[.136,.18+h,.139],[.044,.222+h,.172],[-.052,.178+h,.221-h*.78],
      [-.127,.149+h,.213-h*.67],[-.191-j*.017,.084+h,.185-h]];
    taper(face,j%2 ? '#432928' : '#35232a',path,.034);
    taper(face,j===0 ? '#ab6e40' : '#784636',path.map(([x,y,z])=>[x,y+.007,z+.032]),.003);
  }
  if (who==='guest'){
    for (const s of [-1,1]) {
      const lock=[[s*.19,.17,.177],[s*.24,.12,.151],[s*.26,.045,.112],[s*.255,-.011,.13],[s*.268,-.101,.134]];
      taper(face,'#442621',lock,.016);
      taper(face,'#6f4131',lock.map(([x,y,z])=>[x-.012*s,y+.011,z+.012]),.005);
    }
    taper(face,'#573023',[[.104,.246,.155],[.163,.199,.212],[.189,.126,.216],[.17,.062,.219]],.011);
  }
  for(let j=0;j<17;j++){
    const a=TAU*j/17;
    const path=Array.from({length:7},(_,k)=>{
      const t=.26+.097*k;
      return [.328*sin(t)*sin(a+.024*k),.298*cos(t)+.037,.307*sin(t)*cos(a+.024*k)-.023];
    });
    taper(face,j%3 ? '#54322b' : '#6e4836',path,.003);
  }
  if(who==='playmate'){
    for(const s of [-1,1]) oval(face,5,.228*s,.234,-.069,.108,.116,.105);
  } else {
    const ribbon=who==='kid'?gold:who==='guest'?'#127579' : red;
    const knot=fixed(face,who==="kid" ? .06 : -.028,.34,-.077,who==="kid" ? .78 : 1);
    knot.rotation.z=.13;
    oval(knot,5,0,.044,0,.137,.117,.122);
    for(let j=0;j<6;j++){
      const a=j*TAU/6;
      oval(knot,j%2 ? '#4a302b' : hair,.048*cos(a),.057,.044*sin(a),.092,.109,.081,[.2,0,.21]);
    }
    for(let j=0;j<3;j++) ctx.ring(knot,j===1 ? gold:ribbon,0,-.037+.014*j,0,.113,.012);
    waveSilk=hairSilk(knot,ribbon,adult);
    const clasp=fixed(knot,-.11,-.031,-.004);
    oval(clasp,ribbon,0,0,0,.044,.031,.036);
    oval(clasp,gold,-.018,-.004,.025,.018);
    if(adult){
      stem(knot,gold,[-.219,-.041,-.004],[.183,.021,-.004],.012,.016);
      oval(knot,gold,-.215,-.038,-.004,.026);
      oval(knot,'#2c8a7e',-.237,-.04,-.004,.023);
    }
  }
  return (pose,t,still,beat) => {
    const {smile,gasp,shut,lift,focusX,focusY,toss}=pose;
    const widen=1+.086*gasp-.094*unit(smile)-.058*unit(-smile);
    blink.scale.y=widen*(1-.962*shut);
    pupils.rotation.set(-focusY*.022,focusX*.041,0);
    for(let j=0;j<2;j++){
      const side=j*2-1;
      const effort=unit(-smile-gasp)*(who==='guang' ? 1 : -.84);
      const raise=.013*gasp+.012*lift+.004*side*beat-.014*shut-.008*effort;
      const brow=brows[j];
      brow.position.y=.093+raise;
      brow.position.z=.227-raise*.442;
      brow.rotation.z=side*(.43*effort-.327*gasp-.111*smile-.093*lift);
    }
    mouth(smile,gasp,beat);
    waveSilk?.(t,still ? 0 : adult ? 1.15 : .71, toss);
  };
}

function figure(ctx, parent, who, x,y,z, size, yaw, expression, hands, lean = 0) {
  const { oval, add, stem, line, box, onFrame, taper } = ctx;
  const adult = who === 'guest' || who === 'elder';
  const [coat, hem, belt] = robes[who];
  const fabric={guest:1,guang:2,kid:3,playmate:13,elder:14}[who]??coat;
  const base = node(parent,x,y,z,size);
  base.rotation.y = yaw;
  const body = node(base,0,.24);
  body.rotation.x = lean;
  const face = node(body,0,.633,0,adult ? .926 : 1.036);
  const expressionPose=portrait(ctx,face,who);
  if(adult) face.scale.y*=1.085;
  const arms = [];
  const phase = x * 4 + size;
  const acting=expressionTrack(ctx,who,expression,phase);
  for (const side of [-1,1]) {
    const sx=side*.106;
    const boot=fixed(base,sx,0,.009);
    boot.rotation.y=side*.147;
    add(boot,profileShape([[.061,.057],[.083,.069],[.107,.068],[.124,.094],[.157,.107],[.207,.106],[.26,.094],[.335,.08]],22,.043),adult ? hem:11,[0,0,0]);
    oval(boot,'#ba7838',0,.024,.05,.096,.024,.151);
    oval(boot,cream,0,.032,.05,.096,.018,.151);
    oval(boot,ink,0,.059,.05,.094,.055,.153);
    line(boot,'#9a6141',[[-.082,.064,.128],[0,.069,.202],[.082,.064,.128]],.005);
    const shoulder = [side*.152,.247,0];
    const arm = node(body,...shoulder);
    arms.push(arm);
    const hand = v(...(hands?.[side > 0 ? 1 : 0] ?? [side*.284,.018,.134])).sub(v(...shoulder));
    const length=hand.length();
    const sleeve=fixed(arm);
    sleeve.quaternion.setFromUnitVectors(up,hand.normalize());
    const cuff=length-.073;
    const shape=profileShape([[-.088,.006,0],[-.076,.052,.1],[-.044,.083,.35],[0,.099,.52],
      [cuff*.28,.104,.54],[cuff*.61,.101,1],[cuff*.77,.108,.7],[cuff,.118,.23]],24,.041);
    const dots=shape.attributes.position;
    for(let k=0;k<dots.count;k++){
      const e=Math.max(0,dots.getY(k)/cuff);
      dots.setX(k,dots.getX(k)+.023*side*sin(e*Math.PI));
    }
    shape.computeVertexNormals();
    add(sleeve,shape,fabric,[0,0,0]);
    add(sleeve,profileShape([[0,.116],[.008,.123],[.031,.122],[.039,.113],[.04,.082]],26),hem,[0,cuff-.027,0]);
    ctx.ring(sleeve,gold,0,cuff-.009,0,.122,.0046);
    add(sleeve,profileShape([[0,.104],[.011,.108],[.031,.099],[.033,.045]],24),11,[0,cuff+.009,0]);
    const palm=fixed(sleeve,0,length+.006,.002,1.055);
    palm.rotation.y=side*.438;
    oval(palm,'#ffc69b',0,0,0,.065,.068,.056);
    for(let j=0;j<4;j++){
      const dx=(j-1.5)*.026;
      oval(palm,'#ffc496',dx,.033,.019,.018,.042-.004*Math.abs(j-1.5),.023,[.36,0,dx]);
    }
    oval(palm,skin,-side*.046,.008,.039,.029,.043,.025,[0,0,.23*side]);
  }
  const bottom=adult ? -.149 : -.053;
  const skirt=skirtMotion(body,bottom);
  const robe=profileShape([[bottom,.232],[bottom+.021,.241],[bottom+.063,.231],[.058,.208],[.104,.194],[.153,.199],[.214,.197],
    [.265,.19],[.308,.161],[.341,.116],[.352,.064]],40,.036,.898);
  add(body,robe,fabric,[0,0,0]);
  add(body,profileShape([[0,.217],[.002,.244],[.026,.246],[.035,.236]],36,.012,.9),hem,[0,bottom,0]);
  const trim=fixed(body,0,bottom+.027,0);
  trim.scale.z=.905;
  ctx.ring(trim,gold,0,0,0,.245,.0045);
  stem(body,skin,[0,.29,0],[0,.448,0],.084);
  if(who==='guang'){
    line(body,'#ffbf5a',[[.03,.345,.094],[.052,.251,.174],[.054,.149,.174]],.007);
    for (let j=0;j<2;j++){
      const y=.258-j*.072;
      for(const s of [-1,1]){
        line(body,'#f0b54b',[[.047,y,.181],[.043+s*.047,y+.011,.18],[.038+s*.064,y,.177],[.043+s*.046,y-.011,.18],[.047,y,.181]],.005);
      }
      oval(body,'#ffcf71',.047,y,.186,.016);
    }
  } else {
    for (const s of [-1,1]) {
      const path=[[s*.107,.348,.074],[s*.078,.29,.147],[s*.031,.238,.178],[-s*.074,.134,.176]];
      taper(body,cream,path,.029);
      line(body,gold,path.map(([x,y,z])=>[x+s*.022,y,z+.018]),.005);
    }
  }
  const sash=fixed(body,0,.062,0);
  sash.scale.z=.926;
  add(sash,profileShape([[0,.209],[.012,.216],[.04,.212],[.052,.215],[.071,.21],[.08,.202]],32,.006),who==='guest'?12 : belt,[0,0,0]);
  for (const h of [.012,.071]) ctx.ring(sash,'#f7bc58',0,h,0,.213,.0045);
  const knot=fixed(sash,.084,.042,.204);
  oval(knot,gold,0,0,0,.037,.034,.026);
  oval(knot,'#309b8e',0,0,.023,.019,.019,.012);
  const pendant=node(knot);
  for (const s of [-1,1]) {
    const path=[[0,0,.005],[s*.036,.022,.01],[s*.068,.013,.018],[s*.058,-.011,.027],[0,0,.017]];
    line(knot,gold,path,.006);
    taper(pendant,gold,[[0,0,.01],[s*.018,-.044,.023],[s*.026,-.089,.033],[s*.014,-.128,.041]],.007);
    oval(pendant,s>0 ? red:gold,s*.015,-.124,.042,.012,.027,.012);
    oval(pendant,'#ffc354',s*.015,-.104,.043,.013,.007,.013);
    for (let strand=-1;strand<=1;strand++){
      const x=s*.015+strand*.005;
      taper(pendant,s>0 ? '#db392b':'#ffb645',[[x,-.13,.045],[x,-.148,.047],[x*1.45,-.177,.057]],.005);
    }
  }

  onFrame((t,still) => {
    const beat = still ? 0 : sin(2.65*t+phase);
    const pose=acting(t,still,beat);
    expressionPose(pose,t,still,beat);
    skirt(still ? -1 : t,still ? 0 : (adult ? 1 : .67),pose.toss);
    pendant.rotation.z=.117*beat-.415*pose.toss;
    pendant.rotation.x=-.12-Math.abs(.225*beat+.338*pose.toss);
    face.rotation.set(-.271+pose.pitch+.035*beat,pose.yaw+.071*beat,pose.tilt+.027*beat);
    body.rotation.x = lean + beat*.018;
    arms[0].rotation.z = -.042*beat;
    arms[1].rotation.z = .042*beat;
  });
  return { base, body, face, arms };
}

// A central fold, tapered tips and curved margins make each leaf read as
// its own cut piece even at the scale of the complete spread.
function leafBlank(round) {
  const shape=new T.BufferGeometry();
  const point=[],uv=[],index=[];
  for(let j=0;j<=5;j++){
    const t=j/5;
    const r=Math.pow(Math.max(0,sin(t*Math.PI)),round ? .46 : .91);
    for(let k=-1;k<=1;k++){
      point.push(k*r,2*t-1,.2*sin(t*3.9)-Math.abs(k)*.29*r);
      uv.push((k+1)/2,t);
    }
    if(j>0)for(let k=0;k<2;k++){
      const a=(j-1)*3+k;
      index.push(a,a+1,a+4,a,a+4,a+3);
    }
  }
  shape.setAttribute('position',new T.Float32BufferAttribute(point,3));
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  shape.setIndex(index);
  shape.computeVertexNormals();
  return shape;
}
const pointed=leafBlank(false), petal=leafBlank(true);
const pollen=new T.OctahedronGeometry(.99);
function leaf(ctx,parent,color,x,y,z,width,length,tilt,turn=0,pitch=0) {
  ctx.add(parent,pointed,color,[x,y,z],[width,length,width],[pitch,turn,tilt]);
}
function floret(ctx,parent,x,y,z,size,color,tilt=0) {
  const blossom=fixed(parent,x,y,z,size);
  blossom.rotation.set(-.24+.39*sin(10*tilt),.53*cos(3*tilt),tilt);
  for(let k=0;k<5;k++){
    const a=k*TAU/5;
    ctx.add(blossom,petal,color,[-sin(a)*.523,cos(a)*.523,0],[.437,.594,.416],[0,0,a]);
  }
  ctx.add(blossom,fleck,'#ffc04e',[0,0,.083],[.303,.303,.18]);
  for(let j=0;j<5;j++) ctx.add(blossom,pollen,'#ffeb98',[.22*cos(j*TAU/5),.22*sin(j*TAU/5),.203],[.061,.061,.081]);
}

function leafSpray(ctx,p,x,z,size,flowers = false) {
  const { oval, line } = ctx;
  const patch = node(p,x,0,z,size);
  for (let j=0;j<9;j++) {
    const a = 2.4*j, h = .13+.058*(j%4);
    leaf(ctx,patch,['#4e885a','#94b852','#267468'][j%3],.126*cos(a),h*.48,.118*sin(a),.074,h*.83,-.86*cos(a),0,.83*sin(a));
    line(patch,'#b5c579',[[.049*cos(a),.013,.039*sin(a)],[.132*cos(a),h*.47,.13*sin(a)+.01],[.177*cos(a),h*.68,.175*sin(a)]],.003);
  }
  if (flowers) for (let j=0;j<3;j++) {
    const xx = (j-1)*.13, yy = .34+.08*(j%2);
    line(patch,'#557d40',[[0,0,0],[xx*.4,yy*.6,.02],[xx,yy,0]],.009);
    floret(ctx,patch,xx,yy,0,.078,j===1 ? '#ff6c4e' : cream,j*.41);
    leaf(ctx,patch,'#608441',xx-.021,yy-.106,.026,.028,.067,.826);
  }
}

function splash(ctx,p,x,y,z,scale,start) {
  const { oval, onFrame } = ctx;
  const drops = node(p,x,y,z,scale);
  for (let i=0;i<12;i++) {
    const r = .24+.089*(i%3), a = i*2.399;
    const bead=node(drops);
    const h=.139+.076*(i%5), span=Math.sqrt(8*h/6.3);
    oval(bead,i%2 ? '#69d8d8' : '#a7ece9',0,0,0,.027,.057,.028);
    oval(bead,'#fffee4',-.008,.012,.024,.007,.013,.007);
    onFrame((t,still)=>{
      const flight=still ? .32+.07*(i%6) : (t-start-.029*(i%4))/span;
      bead.visible=flight>=0 && flight<1;
      if (!bead.visible) return;
      const radius=r*(.394+1.07*flight);
      bead.position.set(1.12*radius*cos(a),4*h*flight*(1-flight),radius*sin(a));
      bead.rotation.set(.83*sin(a)*(1-2*flight),0,-.96*cos(a)*(1-2*flight));
      bead.scale.setScalar(1-.64*flight*flight);
    });
  }
}


function waterway(ctx) {
  const { index:i, random, fold, flat, cut, line, oval, stem, box, helpers } = ctx;
  const river = flat();
  // A wavy fore-edge leaves a narrow printed margin visible on both pages.
  const edge = new T.Shape();
  edge.moveTo(-2.52,-1.46);
  edge.bezierCurveTo(-2.66,-.27,-2.26,.22,-2.55,1.39);
  edge.bezierCurveTo(-1.8,1.57,1.16,1.34,2.51,1.5);
  edge.bezierCurveTo(2.55,.46,2.63,-.48,2.48,-1.47);
  edge.bezierCurveTo(1.60,-1.21,.8,-1.77,-.083,-1.44);
  edge.bezierCurveTo(-1.14,-1.12,-1.9,-1.58,-2.52,-1.46);
  cut(river,10,edge,.026,[0,.006,0],[-Math.PI/2,0,0]);
  for (let n=0;n<72;n++) {
    const x = random()*4.57-2.29, z = random()*2.55-1.28;
    const w=.045+.158*random();
    line(river,['#a5e2d6','#287f80','#8ac2af','#f7dfa5'][n%4],[[x-w,.04,z],[x,.041,z+.021*random()],[x+w,.04,z+.009]],.006,4);
  }
  for(let i=0;i<8;i++){
    const x=-2.15+i*.561,z=1.255+.103*sin(i*8);
    for(let j=0;j<3;j++){
      const r=.123+j*.026;
      const path=Array.from({length:8},(_,k)=>[x+r*cos(k*Math.PI/7),.043,z-r*.441*sin(k*Math.PI/7)]);
      line(river,j%2 ? '#8ec6ab' : '#d3e9bf',path,.005,4);
    }
  }
  for (const side of [-1,1]) {
    fold(1.18*side,-1.29,null,p=>helpers.mountainContour(p,side===1 ? '#6bafa1' : '#5b9697',2.30,side===1 ? .71 : .83,side),side*.09,.09);
  }
  const side = i>=4 ? -1 : 1;
  fold(1.79*side,-.96,null,p=>{
    oval(p,'#558b67',0,.037,0,.71,.093,.28);
    for (let j=0;j<3;j++) {
      const h = .27+j*.216, r = .384-j*.061;
      box(p,'#b55238',0,h,0,r*1.21,.25,.281);
      for (const s of [-1,0,1]) box(p,'#ffe098',s*r*.35,h,.145,.054,.138,.015);
      const roof = [[-r,.026],[-r*1.2,.104],[-r*.65,.091],[0,.21],[r*.65,.091],[r*1.2,.104],[r,.026],[0,0]];
      cut(p,'#274f5c',roof,.37,[0,h+.077,-.185]);
      line(p,'#80a48a',roof.slice(1,6).map(([x,y])=>[x,y+h+.077,.19]),.015);
    }
    stem(p,'#8b4e2e',[0,.945,0],[0,1.142,0],.025,.008);
    oval(p,'#f8bf53',0,1.025,0,.045);
    for (const s of [-1,1]) leafSpray(ctx,p,s*.41,.088,.93);
  },-.11,.15);

  fold(-2.11*side,-.75,null,p=>{
    oval(p,'#699460',0,.033,0,.46,.092,.37);
    line(p,'#70472e',[[0,0,0],[-.085*side,.47,0],[.147*side,1.02,0],[.46*side,1.27,0]],.072);
    line(p,'#70472e',[[-.024*side,.62,0],[-.18*side,1,0],[-.23*side,1.23,0]],.042);
    for (let j=0;j<13;j++) {
      const x = side*(j*.094-.35), y = 1.17+sin(j*.42)*.24;
      const z = cos(2.4*j)*.121, bottom = y-.31-random()*.56;
      const green = ['#508d58','#95b74f','#749e40'][j%3];
      const joint=[x,y,z];
      ctx.taper(p,'#705030',[[.12*side,1.023,0],[x*.55,y+.058,z*.6],joint,[x+.075*side,y-.14,z+.09]],.026);
      for(let strand=0;strand<2;strand++){
        const xx=x+(strand-.5)*.075,zz=z+.079*strand;
        const end=bottom+.123*sin(j+strand*3.14);
        const point=t=>[xx+side*(.093*sin(t*3.71+j*.32)+.047*t),y+(end-y)*t,zz+.105*t];
        line(p,'#738345',[joint,point(.25),point(.53),point(.86),point(1)],.005);
        for(let k=0;k<10;k++){
          const s=k%2 ? -1 : 1;
          const [u,v,w]=point(k/9);
          const shade=['#6a953b','#a1b94f','#477b47','#c1cb58','#739748'][(j+strand+k)%5];
          leaf(ctx,p,shade,u+s*.034,v-.03,w+.021,.026,.093+.043*sin(j+k),s*(.27+.242*cos(k)),.23*sin(j*k),.34);
        }
      }
      for(let k=0;k<8;k++){
        const a=k*2.4;
        leaf(ctx,p,k%2 ? '#71973d' : '#a1b548',x+.093*cos(a),y+.063*sin(a),z+.058*cos(3*a),.041,.141,a,.38*sin(k),.142);
      }
    }
    leafSpray(ctx,p,-.21,.08,.95,true);
  },.08,.17);
  for (const [x,z,s] of [[-2.25,1.15,.9],[2.21,.57,.86],[-1.59,1.17,.57],[2.02,1.17,.64]]) {
    if (x>2.1 && (i===5 || i===6)) continue;
    if (x < -2 && (i===2 || i===3)) continue;
    fold(x,z,null,p=>{
      const lotus = node(p,0,.047,0,s);
      oval(lotus,'#3d8759',0,0,0,.331,.026,.235);
      for (let j=-3;j<4;j++) line(lotus,'#8ab761',[[0,.029,0],[.15*cos(j),.026,.103*sin(j)],[.272*cos(j),.013,.18*sin(j)]],.005);
      stem(lotus,'#448754',[0,0,0],[0,.173,0],.017);
      for (let j=0;j<9;j++) {
        const a = j*TAU/9;
        oval(lotus,j%2 ? '#ffa7b5' : '#ef6982',.092*cos(a),.223,.092*sin(a),.058,.134,.052,[.96*sin(a),0,-.96*cos(a)]);
      }
      oval(lotus,gold,0,.281,0,.084,.055,.084);
      ctx.onFrame((t,still)=>{
        lotus.rotation.z=still ? 0 : .068*sin(t*2.43-x*2.3);
        lotus.position.y=.047+(still ? 0 : .009*sin(t*2.43-x*2.3+1.57));
      });
    },0,.22);
  }
}

function fishingBoat(ctx,p) {
  const { cut, box, line, stem, oval, onFrame } = ctx;
  const husk = [[-1.55,.535],[-1.18,.432],[-.61,.37],[0,.363],[.61,.37],[1.18,.432],[1.55,.535],[1.34,.214],[1.03,.044],[-1.03,.044],[-1.34,.214]];
  cut(p,6,husk,.82,[0,0,-.41],undefined,.013);
  for (let j=0;j<13;j++) box(p,15,(j-6)*.18,.384+.0013*(j-6)**2,0,.177,.032,.793,[0,0,(j-6)*.013]);
  for (const s of [-1,1]) {
    const rim = husk.slice(0,7).map(([x,y])=>[x,y,s*.425]);
    line(p,'#5f3526',rim,.041);
    for(const j of [-1.17,-.931,-.416,-.174]) {
      for(let k=0;k<3;k++) ctx.ring(p,'#f3cb78',j,.453+k*.014,s*.446,.034,.007);
    }
    for(let j=0;j<13;j++){
      const x=(j-6)*.18;
      oval(p,'#805333',x,.403+.0013*(j-6)**2,s*.326,.012,.007,.012);
    }
    line(p,'#ffc460',rim.map(([x,y,z])=>[x,y+.036,z]),.022);
    for (let j=0;j<3;j++) {
      const path = rim.map(([x,y,z])=>[x*(.955-.063*j),y-.096*(j+1),z]);
      line(p,j===0 ? '#f2a04c' : '#aa6037',path,.023);
    }
    for(let j=-2;j<=2;j++){
      const x=j*.56,y=.216+.013*j*j;
      oval(p,'#673624',x,y,s*.44,.032,.032,.014);
      oval(p,'#ffbf58',x,y,s*.453,.021,.021,.012);
    }
    for(const x of [-1.173,-.183]){
      const z=s*.483;
      stem(p,6,[x,.386,z],[x,.792,z],.022,.018);
      line(p,'#deaa64',[[x-.049,.392,z],[x-.024,.486,z+.024*s],[x+.024,.402,z+.037*s],[x+.052,.482,z]],.011);
    }
  }
  // Split bamboo slats curve over a sequence of bent hoops.
  for (let j=0;j<21;j++) {
    const a = (j+.5)*Math.PI/21;
    box(p,7,-.677,.466+.507*sin(a),.44*cos(a),1.01,.079,.048,[-a,0,0]);
  }
  for (let j=0;j<5;j++) {
    const x = -.188-j*.245;
    line(p,j%2 ? '#84522a' : '#5a3929',Array.from({length:10},(_,k)=>[x,.438+sin(k*Math.PI/9)*.573,cos(k*Math.PI/9)*.467]),.027);
  }
  // Braided linen ties and a hanging vermilion tassel.
  for(let j=0;j<4;j++) {
    const x=-.31-j*.245;
    const path=Array.from({length:14},(_,k)=>[x,.462+sin(k*Math.PI/13)*.539,cos(k*Math.PI/13)*.467]);
    line(p,'#ffd994',path,.008);
  }
  const tassel=node(p,-.204,.934,.319);
  stem(tassel,'#8b3b24',[0,0,0],[0,-.217,0],.007);
  oval(tassel,gold,0,-.16,0,.025);
  oval(tassel,'#e64323',0,-.213,0,.039);
  stem(tassel,'#dc4022',[0,-.366,0],[0,-.23,0],.049,.018);
  for(let j=0;j<6;j++) line(tassel,j%2 ? '#ffaf50' : '#ff6e32',[[.014*cos(j),-.239,.014*sin(j)],[.037*cos(j),-.311,.037*sin(j)],[.052*cos(j),-.383,.052*sin(j)]],.005);
  onFrame((t,still)=>{tassel.rotation.z=still ? .137 : sin(t*2.14)*.19;});
  stem(p,'#74391f',[-1.29,.482,0],[-1.29,1.19,0],.026);
  cut(p,red,[[0,0],[-.365,-.081],[0,-.209]],.018,[-1.29,1.163,0]);
  line(p,'#ffcc75',[[-1.306,1.145,.029],[-1.569,1.08,.029],[-1.306,.992,.029]],.005);
  oval(p,gold,-1.29,1.21,0,.049);
  const oar = node(p,-1.148,.428,.44);
  stem(oar,'#613b2b',[-.557,-.293,.382],[.34,.179,-.236],.029);
  oval(oar,'#e0974a',-.557,-.293,.382,.263,.065,.044,[0,.58,.45]);
  return oar;
}

function treasure(ctx,p) {
  const { cut, box, oval, line } = ctx;
  cut(p,'#d2f2f7',[[-.049,.206],[-.047,-.351],[0,-.512],[.047,-.351],[.049,.206]],.029,[0,0,0]);
  cut(p,'#7dabc7',[[0,.201],[0,-.497],[.047,-.35],[.048,.201]],.007,[0,0,.031],undefined,0);
  box(p,gold,0,.209,.013,.297,.054,.074);
  box(p,'#953728',0,.342,.013,.064,.219,.058);
  for (let j=0;j<4;j++) box(p,gold,0,.272+j*.05,.013,.077,.013,.068,[0,0,.27]);
  oval(p,gold,0,.468,.013,.062);
  oval(p,'#118785',0,.468,.068,.032,.032,.012);
  oval(p,'#176c68',0,.208,.058,.035,.035,.017);
  line(p,red,[[0,.48,0],[.114,.57,0],[.226,.50,0],[.267,.409,.02]],.014);
  oval(p,red,.28,.385,.021,.039,.075,.026,[0,0,.26]);
}

function carp(ctx,p) {
  const { oval, line, cut, onFrame, ring } = ctx;
  const fish = node(p,0,.235);
  oval(fish,'#fb6639',0,0,0,.185,.117,.083);
  oval(fish,cream,.032,-.041,0,.152,.071,.082);
  oval(fish,'#ed7428',-.048,.074,0,.089,.086,.023,[0,0,.42]);
  oval(fish,red,-.039,-.04,.08,.073,.042,.019,[0,0,.51]);
  for(let j=0;j<4;j++) for(let k=0;k<2;k++) {
    const x=-.097+.043*j,y=.024+k*.036,z=.087-.017*k-.014*Math.abs(j-2);
    line(fish,'#ffbd60',[[x,y,z],[x-.017,y+.015,z],[x,y+.029,z-.007]],.004);
  }
  oval(fish,'#fff2be',.104,.033,.067,.034);
  oval(fish,ink,.11,.034,.086,.024);
  oval(fish,cream,.116,.044,.107,.008);
  line(fish,red,[[.137,-.018,.057],[.164,-.026,.031],[.172,-.016,0]],.009);
  const tail = node(fish,-.138,0);
  cut(tail,'#f88b31',[[0,.02],[-.139,.139],[-.109,.013],[-.151,-.094],[.031,-.027]],.027,[0,0,-.014]);
  for (const r of [.213,.315]) {
    const wake = node(p,0,.051);
    wake.scale.z = .57;
    ring(wake,foam,0,0,0,r,.009,4.65,-.32);
    onFrame((t,still)=>{
      const phase=(2.1*t/TAU+.5+r*.84)%1;
      const w=still ? 1 : .58+.69*phase;
      wake.scale.set(w,1,.57*w);
      wake.position.y=still ? .051 : .022+.042*sin(Math.PI*phase);
    });
  }
  onFrame((t,still)=>{
    const jump = still ? .61 : Math.max(0,sin(t*2.1));
    fish.position.set(still ? 0 : -.087*cos(t*2.1),.164+.24*jump,0);
    fish.rotation.z = still ? .38 : .24+.31*cos(t*2.1);
    tail.rotation.y = still ? 0 : sin(t*7.5)*.52;
  });
}


function boatStory(ctx) {
  const { index:i, fold, hit, line, box, oval, onFrame, pin } = ctx;
  waterway(ctx);
  const seeking = i===5;
  const moving = i===4;
  const detail = i===3;
  const expose = i>=4 && !seeking;
  const scale = [1.05,1.03,1.08,1.16,.85,.86,.83,.89][i];
  const startX = [0,-.28,-.39,-.24,-.55,.04,.74,.66][i];
  const boat = fold(startX,[-.02,.03,-.06,.08,-.06,-.32,-.23,-.16][i],null,()=>{},[.065,-.13,.064,-.075,.044,.16,-.137,-.057][i],.19);
  const hull = node(boat,0,0,0,scale);
  const planks = hit(hull,'boat');
  const oar=fishingBoat(ctx,planks);
  // Rock around the waterline. The wake follows the keel horizontally
  // while the oar describes an ellipse and leaves a ring on the backstroke.
  const wake=node(boat,0,.049,0,scale);
  const lurch = t => i===2 ? Math.exp(-((t-3.034)**2)/.39)*sin((t-2.72)*5.8) : 0;
  for (const side of [-1,1]) for (let j=0;j<3;j++) {
    const x=side*(1.097+j*.095), z=.421+j*.072;
    const crest=node(wake,x,0,z);
    line(crest,j===1 ? '#8ad8d7' : foam,
      [[0,0,0],[-.114,.008,.039],[-.322,.005,.073],[-.569,0,.088]],.011);
    onFrame((t,still)=>{
      const phase=(t*.53+.34*j+.16*side)%1;
      crest.position.x=x-(still ? 0 : .23*phase);
      crest.position.z=z+(still ? 0 : .093*phase);
      crest.scale.x=still ? 1 : (.086+.981*sin(Math.PI*phase))*(moving ? 1.26 : 1);
      crest.scale.y=still ? 1 : .157+.91*sin(Math.PI*phase);
    });
  }
  const swirl=node(wake,-1.52,0,.785);
  ctx.ring(swirl,foam,0,0,0,.274,.01,4.845,.36);
  ctx.ring(swirl,'#b1ebdf',0,0,0,.186,.009,3.55,3.46);
  onFrame((t,still)=>{
    const phase=t*3.33, stroke=still ? 0 : sin(phase);
    const jolt=still ? 0 : lurch(t);
    const flow=moving ? 1.36*(still ? 1 : ease(t/3.95)) : 0;
    wake.position.x=hull.position.x=flow+(still ? 0 : .064*sin(t*1.12)-.025*cos(phase)+.053*jolt);
    hull.position.y=still ? -.009 : -.013+.012*sin(t*2.43)-.018*Math.abs(jolt);
    hull.rotation.z=still ? 0 : .015*cos(t*2.43)-.047*jolt;
    hull.rotation.x=still ? 0 : .019*stroke+.057*jolt;
    oar.rotation.z=.104+.196*stroke;
    oar.rotation.y=still ? 0 : .246*cos(phase);
    const ripple=still ? .52 : (phase/TAU+.882)%1;
    swirl.position.x=-1.486-.102*ripple;
    swirl.position.y=still ? 0 : -.041+.054*sin(Math.PI*ripple);
    swirl.scale.set(.32+.63*ripple,1,.22+.58*ripple);
  });
  const guest = hit(seeking ? fold(.425,.851,null,()=>{},0,.24) : hull,'guest');
  if (seeking) {
    const stone = node(guest,-.308,.081,.318);
    ctx.add(stone,pebble,'#668689',[0,0,0],[.146,.116,.139],[.06,.36,.23]);
  }
  const pose = i===2 ? [[-.263,.213,.275],[.349,.32,.295]] :
    detail ? [[-.155,.062,.325],[.145,.023,.337]] :
    seeking ? [[-.247,-.062,.273],[.143,.022,.323]] :
    i===6 ? [[-.391,.209,.156],[.287,.506,.154]] : [[-.26,.093,.158],i<2 ? [.481,.134,.35] : [.29,.143,.193]];
  const person = figure(ctx,guest,'guest',seeking ? 0 : .447,seeking ? -.173 : .412,seeking ? 0 : .017,seeking ? 1.18 : .98,
    seeking ? -.58 : detail ? -.16 : expose ? -.47 : .27,
    i===2||i===6 ? 'alert' : i===1||i===0||i===4 ? 'happy' : 'stern',pose,seeking ? .321 : detail ? .315 : i===2 ? .224 : 0);
  if (seeking) {
    const circle = node(guest,0,.065,0);
    circle.scale.z = .63;
    for (const r of [.364,.46]) ctx.ring(circle,foam,0,0,0,r,.015,5.4,.24);
    onFrame((t,still)=>{person.body.rotation.y = still ? 0 : sin(t*1.72)*.34;});
  }
  if (i===1) {
    const little = fold(1.378,.939,null,()=>{},0,.218);
    carp(ctx,node(little,0,0,0,.81));
  }
  if (i<2) {
    const jewel = node(hull,.834,.607,.254,.888);
    jewel.rotation.z = -.983;
    treasure(ctx,jewel);
  }
  if (i>=3) {
    const mark = hit(hull,'mark',.493,.279,.469);
    for (const s of [-1,1]) {
      box(mark,'#651e21',0,0,0,.072,.335,.014,[0,0,s*.566]);
      box(mark,'#fff0a1',0,0,.011,.037,.298,.017,[0,0,s*.566]);
    }
    if (detail) onFrame((t,still)=>{
      const write = still ? 1 : ease((t-.31)/1.15);
      mark.scale.y = .25+write*.75;
      person.arms[1].rotation.x = -.28+.39*write;
      person.arms[1].rotation.y = -.33*write;
    });
  }
  if (i===2 || expose) {
    const landing = fold(i===2 ? .446 : -1.034,i===2 ? 1.03 : .905,null,()=>{},-.05,.21);
    const relic = hit(landing,'sword');
    const lost = node(relic,0,.117,0,1.03);
    treasure(ctx,lost);
    onFrame((t,still)=>{
      const age = still || i!==2 ? 10 : t-IMPACT;
      const fall=unit((age+.752)/.752);
      const settle=ease(age/.317);
      const release=1-ease(fall/.55);
      lost.position.set(.051*fall+hull.position.x*release,
        .917+.022*release+.198*fall-.743*fall*fall-.255*settle+hull.position.y*release,
        -.602*(1-fall)+.104*sin(Math.PI*fall));
      lost.rotation.set(-.29*fall-1.03*settle,0,-.755+1.52*fall+.476*settle);
    });
    if (i===2) {
      splash(ctx,landing,0,.057,0,.85,IMPACT);
      const ring=node(landing,0,.052,.025);
      ctx.ring(ring,foam,0,0,0,.373,.009,2.719,.217);
      ctx.ring(ring,foam,0,0,0,.431,.008,1.81,3.18);
      onFrame((t,still)=>{
        const age=still ? 10 : t-IMPACT;
        const pitch=still ? 0 : lurch(t);
        const reach=ease((age+.83)/.368), recover=ease((age-.19)/.744);
        person.body.rotation.x+=.12*pitch+.193*(reach-recover);
        person.arms[1].rotation.z+=.49*pitch-.417*(reach-recover);
        person.arms[0].rotation.y=-.465*pitch+.252*(reach-recover);
        person.face.rotation.x+=.216*reach-.183*recover;
        const flinch=ease((age+.071)/.264)-ease((age-.211)/.495);
        const lost=ease((age-.44)/.797);
        person.body.rotation.z=-.094*flinch;
        person.arms[0].rotation.z+=.235*flinch+.124*lost;
        person.arms[1].rotation.x=.218*flinch+.601*lost;
        person.arms[0].rotation.x=.467*lost;
        ring.visible=age>=0;
        const radius=still ? 1 : .141+.892*(1-Math.exp(-Math.max(0,age)*3))+.071*sin(4*age);
        ring.scale.set(radius,1,radius*.641);
      });
    }
    else for (const x of [-.77,.73]) oval(landing,'#4a858b',x,.036,.03,.118,.033,.081);
  }
  if ([0,2,5].includes(i)) carp(ctx,hit(fold(i===0 ? 1.18 : i===5 ? -.658 : -1.061,1.066,null,()=>{},0,.21),'fish'));
  if (seeking || i===6) fold(2.132,i===6 ? .346 : -.15,null,p=>{
    if (i===6) figure(ctx,p,'elder',.056,.19,.047,.811,-.862,'happy',[[-.389,.343,.124],[.217,.123,.201]]);
    for (let k=0;k<6;k++) box(p,k%2 ? '#a2643a' : '#be8151',0,.149,k*.161-.496,.786,.085,.147);
    for (const x of [-.298,.298]) for (const z of [-.46,.287]) {
      ctx.stem(p,'#814e34',[x,0,z],[x,.403,z],.063);
      for (let k=0;k<3;k++) ctx.ring(p,'#e9b566',x,.29+k*.028,z,.064,.012);
    }
  },0,.15);
  pin.x = [0,-1.167,1.462,1.41,1.355,1.354][i] ?? 1.6;
  pin.z = 1.327;
}


function garden(ctx) {
  const { random, flat, fold, oval, cut, stem, line, add, box } = ctx;
  const soil = flat();
  oval(soil,'#a0bb6a',0,.006,0,2.57,.022,1.529);
  for (let j=0;j<6;j++) {
    const x = -.96 + .396*j+.19*sin(j), z = 1.35-.442*j;
    add(soil,pebble,j%2 ? '#e2c994' : '#e6d8b9',[x,.038,z],[.472,.023,.214],[0,.21*sin(j),0]);
  }
  for (let j=0;j<35;j++) {
    const a = random()*TAU, r=.24+.72*random();
    oval(soil,j%3 ? '#718e44' : '#e0d270',2.48*r*cos(a),.027,1.46*r*sin(a),.05,.005,.024,[0,a,0]);
  }
  for(let j=0;j<49;j++){
    const a=random()*TAU,r=.35+.62*random();
    add(soil,petal,['#f08a58','#bb3729','#e6664f','#ffd0a7'][j%4],[2.406*r*cos(a),.042,1.341*r*sin(a)],[.021,.039,.017],[-1.46,.055,a]);
  }
  // Moon gate with through-cut opening, ridge caps, eaves and lattice windows.
  fold(0,-1.219,null,p=>{
    const wall = new T.Shape();
    wall.moveTo(-2.304,.009); wall.lineTo(-2.304,1.063); wall.lineTo(2.304,1.063); wall.lineTo(2.304,.009);
    const hole = new T.Path();
    hole.absarc(-.599,.542,.489,0,TAU);
    wall.holes.push(hole);
    cut(p,9,wall,.09,[0,0,-.09]);
    add(p,new T.TorusGeometry(.486,.037,7,44),'#39636a',[-.599,.542,.008]);
    for(const side of [-1,1]) {
      const x=side<0 ? -1.705 : 1.094,span=side<0 ? 1.195 : 2.407;
      for(let row=0;row<3;row++)for(let j=0;j<(side<0 ? 5 : 10);j++) {
        const r=(j+row)%3;
        box(p,['#897867','#667275','#887c72'][r],x-span/2+.119+j*.24,.056+.082*row,.018,.236,.077,.052);
      }
      box(p,'#5a6063',x,.272,.028,span,.025,.087);
    }
    add(p,new T.TorusGeometry(.526,.011,7,60),'#b7a185',[-.599,.542,.017]);
    box(p,'#577a77',0,1.065,0,4.71,.087,.2);
    box(p,'#29485a',0,1.134,0,4.732,.063,.19);
    for (let j=-25;j<=25;j++) {
      const h = .088*(j/25)**8;
      const x=j*.096;
      stem(p,j%2 ? '#4e6770' : '#455564',[x,1.173+h,-.107],[x,1.065+h,.156],.049,.056,14);
      add(p,new T.TorusGeometry(.041,.007,4,10),'#758b88',[x,1.061+h,.157],undefined,[.39,0,0]);
      add(p,fleck,'#b0a679',[x,1.063+h,.163],[.013,.013,.009]);
      if(Math.abs(j)%3===0) box(p,'#974f36',x,.989,.061,.124,.061,.116);
    }
    for (const x of [-1.607,.669,1.641]) {
      box(p,'#733f2e',x,.618,.017,.571,.566,.041);
      box(p,'#597d6c',x,.618,.044,.508,.501,.019);
      for(let j=-3;j<=3;j++){
        box(p,'#975634',x+j*.067,.618,.059,.011,.514,.013);
        box(p,'#975634',x,.618+j*.067,.058,.501,.011,.014);
      }
      box(p,6,x,.324,.038,.68,.052,.127);
      box(p,'#743b26',x,.618,.077,.31,.31,.031,[0,0,.785]);
      box(p,'#ecc274',x,.618,.097,.248,.248,.016,[0,0,.785]);
      floret(ctx,p,x,.618,.113,.112,'#bf512f',.12);
      for(let j=0;j<4;j++) oval(p,'#bf512f',x+.121*cos(j*TAU/4),.618+.121*sin(j*TAU/4),.112,.012);
      for (const j of [-1,1]) {
        box(p,'#743b26',x+j*.15,.618,.063,.023,.52,.023);
        box(p,'#743b26',x,.618+j*.15,.065,.515,.022,.023);
      }
    }
  },0,.095);
  fold(-2.12,-.691,null,p=>{
    line(p,'#804428',[[0,0,0],[.079,.47,0],[-.026,.98,0],[.171,1.41,0]],.089);
    line(p,'#69372e',[[.039,.61,0],[.29,1.104,0],[.649,1.33,.075]],.044);
    for (let j=0;j<17;j++) {
      const x = .202+.476*sin(j*2.4), y=1.41+.218*cos(j*1.7), z=.143*cos(j*2.4);
      const trunk=[.024,.679,0],end=[x+.093*sin(j),y+.096,z+.018];
      ctx.taper(p,'#663622',[trunk,[x*.42,1.05,z*.5],[x*.88,y-.104,z],[x,y,z],end],.029);
      for(let k=0;k<10;k++){
        const a=k*2.398+j*.019;
        const u=x+.122*cos(a),v=y+.103*sin(a),w=z+.073*cos(1.7*k);
        const color=['#668236','#79893b','#b58a34','#9d6b35','#c09144'][(j+k)%5];
        leaf(ctx,p,color,u,v,w,.052,.124,a-1.57,.37*sin(k+j),.43*cos(j*3+k));
      }
      for(let k=0;k<4;k++){
        const a=k*2.4+j*.719;
        const color=['#df4233','#ff8d62','#bf2928','#f87645','#e85846'][(3*j+k)%5];
        floret(ctx,p,x+.121*cos(a),y+.09*sin(a),z+.089+.037*cos(1.47*k),.065+.021*sin(j+k),color,a);
      }
    }
    for(let j=0;j<3;j++){
      const x=.621+j*.151, y=1.467+.124*j;
      line(p,'#733923',[[.36,1.182,0],[x-.161,y-.004,.032],[x,y,.036],[x+.214,y+.053,.038]],.013);
      for(let k=0;k<5;k++){
        floret(ctx,p,x+.061*k,y+.028*k+.033*sin(k*3+j),.088,.061+.011*cos(k+j),k%2 ? '#e54b32' : '#f98454',k*.39);
      }
    }
    leafSpray(ctx,p,-.105,.19,1.27,true);
  },0,.13);
  fold(2.086,-.641,null,p=>{
    for (let j=0;j<4;j++){
      const x=j*.121-.184, h=.86+sin(j)*.61;
      stem(p,'#678445',[x,0,0],[x*1.29,h,0],.022,.016);
      for(let q=1;q<5;q++) ctx.ring(p,'#a8b865',x*(1+.061*q),h*q/5,0,.022,.005);
      for (let k=0;k<5;k++) {
        const r = k%2 ? 1 : -1;
        const y=h*(.5+.112*k),u=x*1.25+r*.164;
        line(p,'#6b8a40',[[x*1.13,y-.04,0],[u,y+.057,.062],[u+.121*r,y+.106,.073]],.006);
        for(let q=0;q<5;q++){
          const shade=['#458051','#84a543','#477444','#b0b956','#729438'][(k+j+q)%5];
          leaf(ctx,p,shade,u+r*.041*q,y+.038*q+.029*sin(j+q),.082+.02*cos(q),.032,.158,r*(-1.017-.41*sin(q)),.44*cos(k),.163);
        }
      }
    }
    for (let j=0;j<4;j++) add(p,pebble,j%2 ? '#82918b' : '#617c7c',[j*.175-.32,.128,.122],[.161,.261+j*.061,.191],[.2,j,.17]);
  },-.2,.14);
  for (const [x,z,s] of [[-2.184,.545,1.24],[2.202,.252,1.01],[-1.668,1.027,.772],[1.844,.943,.87]]) {
    fold(x,z,null,p=>{
      oval(p,'#87a649',0,.017,0,.388,.052,.294);
      leafSpray(ctx,p,0,0,s,true);
    },0,.22);
  }
}

// The vessel is hollow. Split the front from the rest along matching
// irregular edges so the water can be seen through a real opening.
function pottery(ctx,p,broken,plug,edges) {
  const { add, ring, oval, line } = ctx;
  const profile = [[.295,.025],[.364,.042],[.397,.137],[.466,.247],[.534,.462],[.565,.665],[.55,.821],[.504,.969],[.433,1.054],[.429,1.119]];
  const shape = [...profile,...profile.slice().reverse().map(([r,h])=>[r-.042,h])].map(([r,h])=>new T.Vector2(r,h));
  const gap = broken ? .625 : 0;
  // Sample the actual polygonal break, so the lip and the painted bands
  // terminate at the same jagged edge as the clay beneath them.
  const fracture = y => .193*sin(y*20)+.044*cos(y*11);
  function offsetAt(y) {
    if (!broken) return 0;
    const row = profile.findIndex(([,h]) => h >= y);
    if (row <= 0) return fracture(profile[row === 0 ? 0 : profile.length - 1][1]);
    const lo = profile[row - 1][1], hi = profile[row][1];
    return T.MathUtils.lerp(fracture(lo), fracture(hi), (y-lo)/(hi-lo));
  }
  for (const [part,begin,length] of [[p,gap,TAU-2*gap],[plug,-gap,2*gap]]) {
    if (!length || !part) continue;
    const clay = new T.LatheGeometry(shape,part===p ? 44 : 11,begin,length);
    const points = clay.attributes.position;
    if (broken) {
      for (let k=0;k<points.count;k++) {
        const x=points.getX(k), z=points.getZ(k), r=Math.hypot(x,z), y=points.getY(k);
        const a=Math.atan2(x,z);
        const jut=fracture(y);
        const edge=a+jut*Math.exp(-Math.abs(Math.abs(a)-gap)*2);
        points.setXYZ(k,sin(edge)*r,y,cos(edge)*r);
      }
      clay.computeVertexNormals();
    }
    add(part,clay,8,[0,0,0]);
    for (const [y,r,w,color] of [
      [.061,.363,.029,'#613326'],[.227,.46,.018,'#e8ad62'],[.75,.565,.023,'#f6bd73'],
      [.927,.519,.017,'#eeb361'],[1.109,.437,.052,'#693326'],[.252,.474,.006,'#daa661'],
      [.737,.566,.007,'#492919'],[.962,.509,.006,'#edb578'],[1.133,.475,.008,'#e9b67b'],
    ]) {
      const angle = begin + offsetAt(y);
      ring(part,color,0,y,0,r,w,length,Math.PI/2-angle-length);
      if (broken && part===p) for(const a of [angle,angle+length]){
        add(edges,new T.CircleGeometry(w,w < .01 ? 4 : 6),'#e8a167',
          [r*sin(a),y,r*cos(a)],undefined,[0,a+Math.PI/2,0]);
      }
    }
    for(let j=0;j<24;j++){
      const a = TAU*j/24;
      if ((Math.abs(Math.atan2(sin(a),cos(a))) < gap)!==(part===plug)) continue;
      const boss=fixed(part,.547*sin(a),.839,.547*cos(a));
      boss.rotation.y=a;
      oval(boss,'#cb803d',0,0,0,.047,.047,.023);
      oval(boss,'#f2ce80',0,0,.019,.033,.033,.012);
      oval(boss,'#854929',0,0,.031,.016,.016,.004);
    }
  }
  if (broken) {
    for (const s of [-1,1]) {
      const section = new T.PlaneGeometry(1,1,1,profile.length-1);
      const path = profile.map(([r,y],j)=>{
        const a = gap*s + fracture(y);
        const edge = [r*sin(a),y,r*cos(a)];
        section.attributes.position.setXYZ(j*2,...edge);
        section.attributes.position.setXYZ(j*2+1,(r-.042)*sin(a),y,(r-.042)*cos(a));
        return edge;
      });
      section.computeVertexNormals();
      add(edges,section,'#cf8048',[0,0,0]);
      line(edges,'#ec9d5a',path,.013);
    }
  }
  for (const s of [-1,1]) {
    for(let j=0;j<6;j++) line(p,'#ac693b',[[s*.599,.961-j*.004,-.019],[s*(.63+j*.003),.972-j*.005,.019],[s*.658,.908-j*.007,.023]],.007);
    line(p,'#673527',[[s*.505,.945,0],[s*.649,.961,.02],[s*.683,.811,0],[s*.544,.682,0]],.044);
  }
}

function butterfly(ctx,p) {
  const { oval, line, onFrame } = ctx;
  const insect = node(p,0,.893);
  oval(insect,ink,0,0,0,.019,.089,.02);
  for (const s of [-1,1]) {
    const wing = node(insect);
    line(insect,ink,[[0,.034,0],[.014*s,.103,0],[.051*s,.139,.025]],.005);
    for (const j of [-1,1]) {
      const r = j>0 ? .109 : .071;
      oval(wing,'#6a3828',s*r,r*j*.72,0,r,r*.78,.023,[0,0,.62*s*j]);
      oval(wing,j>0 ? gold:'#ff803d',s*r*.903,r*j*.72,.009,r*.81,r*.632,.021,[0,0,.62*s*j]);
      oval(wing,cream,s*r*1.264,r*j*.934,.029,r*.22);
      for(let k=0;k<4;k++){
        const a=.247+k*.294;
        line(wing,'#ad5c29',[[.016*s,0,.019],[.74*s*r,.61*r*j,.033],[s*r*(1.086+cos(a)*.76),r*j*(.537+sin(a)*.88),.021]],.0026);
        oval(wing,cream,s*r*(1.086+cos(a)*.76),r*j*(.537+sin(a)*.88),.023,.007);
      }
    }
    onFrame((t,still)=>{wing.rotation.y = s*(still ? .15 : .37+.48*sin(t*9.56));});
  }
  onFrame((t,still)=>{
    insect.position.set(still ? 0 : .312*sin(t*1.24),1.021+(still ? 0 : .167*sin(t*2.08)),.121);
    insect.rotation.set(-.38,0,still ? .34 : -.29*cos(t*1.48));
  });
}

function jarStory(ctx) {
  const { index:i, fold, hit, add, oval, onFrame, line, pin } = ctx;
  garden(ctx);
  const anxious = i>=3 && i<6;
  const after = i>=6;
  const spill = i===5;
  const broken = spill || after;
  const raised = [[-.363,.53,.071],[.331,.54,.108]];
  const place = (x,z,key,delay=.22) => hit(fold(x,z,null,()=>{},0,delay),key);
  const jarX = [.751,.955,.493,.295,.689,.472,1.132,.735][i];
  const jarZ = after ? -.384 : i===1 ? -.306 : -.051;
  const jar = place(jarX,jarZ,'jar',.14);
  const whole = node(jar,0,.034,0,i===1||after ? .93 : 1.102);
  const plug = spill ? node(whole) : null;
  const edges = spill ? node(whole) : whole;
  pottery(ctx,whole,broken,plug,edges);
  const reservoir = spill ? node(whole,0,.043) : null;
  if (reservoir) {
    const volume = profileShape([[0,.28],[.165,.34],[.41,.392],[.88,.409],[.996,.394]],32);
    add(reservoir,volume,'#4baaba',[0,0,0]);
  }
  const fill = node(whole,0,1.038);
  oval(fill,10,0,0,0,.404,.028,.404);
  ctx.ring(fill,foam,0,.021,0,.262,.008,3.7,.373);
  const burstTime = IMPACT;
  function leak(t,still) { return still || after ? 1 : ease((t-burstTime)/1.88); }
  onFrame((t,still)=>{
    const drain = broken ? leak(t,still) : 0;
    fill.position.y = 1.038-.969*drain;
    fill.scale.setScalar(1+.227*sin(drain*Math.PI)-.186*drain);
    if (plug) {
      const age = still ? 10 : Math.max(0,t-burstTime);
      const knock = sin(age*31)*Math.exp(-age*9);
      whole.rotation.z = -.043*knock;
      whole.rotation.x = -.023*knock;
      fill.rotation.z = .07*knock;
      plug.visible = !still && t<burstTime;
      edges.visible = !plug.visible;
      reservoir.visible = !plug.visible && drain<.99;
      reservoir.scale.set(fill.scale.x,1-.97*drain,fill.scale.z);
    }
  });

  if (broken) {
    const water = place(jarX,jarZ+.49,'water',.176);
    if (spill) {
      // Place hint glints on the visible ceramic and splash, away from the
      // child in the middle of the opening, even as the pool widens.
      jar.userData.reactionAnchor = node(jar,.361,.847,.146);
      water.userData.reactionAnchor = node(water,.455,.043,.647);
      // Before the wall breaks only the surface inside the jar is exposed.
      // Move the label and hit region together, including on a rewind.
      const surface = node(fill,.29,.035,.08);
      fill.userData.reactionAnchor = surface;
      onFrame((t,still) => {
        const inside = !still && t < burstTime;
        const target = inside ? fill : water;
        if (ctx.objects.get('water') === target) return;
        fill.userData.hotspot = inside ? 'water' : null;
        ctx.objects.set('water',target);
      });
    }
    const puddle = node(water,0,.072,0);
    oval(puddle,'#58b8ce',0,0,.464,1.071,.031,.564);
    oval(puddle,'#5ebfd4',-.671,0,.66,.69,.022,.321);
    for (const [x,z,r,a,b] of [
      [-.41,.44,.342,.57,1.36],[-.42,.44,.427,1.29,2.09],
      [.489,.665,.206,.16,2.54],[.49,.657,.282,1.53,2.83],
      [.52,.608,.344,2.61,3.84],[.13,.324,.153,.77,2.84],
    ]) {
      const path = Array.from({length:9},(_,j)=>{
        const theta = a+(b-a)*j/8;
        return [x+r*cos(theta),.031,z+r*sin(theta)*.55];
      });
      ctx.taper(puddle,foam,path,.009);
    }
    // Each shard starts on the wall of the pot, tumbles independently,
    // and skips once on the path. All motion is a function of scene time.
    const fragments = [
      [-.638,.114,.58,.44], [.483,.301,.676,.52], [-.721,.549,.38,.385],
      [.772,.538,.956,.601],[-.832,.764,.736,.57],[.86,.853,.421,.46],
    ];
    for(const [j,[x,z,h,duration]] of fragments.entries()) {
      const part = spill ? node(water) : fixed(water,x,.099,z);
      const w = .072+.036*(j%3);
      ctx.cut(part,'#ad6543',[[-w,-.061],[-.016,.113],[w,.036],[w*.72,-.079]],.027,
        [0,0,0],[-1.398,j*.048,j*.92]);
      if (spill) onFrame((t,still)=>{
        const age = still ? 10 : t-burstTime;
        part.visible = age>=0;
        const flight = unit(age/duration);
        const hop = unit((age-duration)/(.127+j*.012));
        const skip = 4*hop*(1-hop);
        const distance = flight*.85+.15*hop;
        part.position.set(mix(Math.sign(x)*.14,x,distance),
          .099 + (1-flight)*(h-.099+1.32*flight) + .067*skip,
          mix(.034,z,distance));
        const turn = (1-flight)*Math.sign(x);
        part.rotation.set(turn*(1.42+j*.8)-.33*skip,turn*1.1,.6*turn);
      });
    }
    onFrame((t,still)=>{
      const elapsed = t-burstTime;
      const reach = still || after ? 1 : ease(elapsed/.29);
      const growth = still || after ? 1 : ease((elapsed-.245)/.945);
      puddle.visible = still || after || elapsed>.245;
      puddle.scale.set(.31+.69*growth,1,.43+.57*growth);
      puddle.position.x = (.117+.427*reach)*(1-growth);
      puddle.position.z = (-.425+.922*reach)*(1-growth);
    });
    if (spill) {
      // A single arcing sheet exits beside the child and fans out over the
      // stone path. The impact ripples stay level as the water head drops.
      const cascade = node(water,.113,.105,-.215);
      const flow = (u,v) => {
        const w = .112+.032*(1-u)+.12*u**5;
        const x = .427*u + v*w + .012*sin(8*u+3*v);
        const z = .922*u - v*w*.54;
        const y = .81*(1-u*u)+.034*(1-v*v)*(1-u)+.017*cos(7*v+u*3)-.051*u**9;
        return [x,y,z];
      };
      const sheet = new T.PlaneGeometry(1,1,10,18);
      for(let j=0;j<=18;j++) for(let k=0;k<=10;k++) {
        sheet.attributes.position.setXYZ(j*11+k,...flow(j/18,k/5-1));
      }
      sheet.computeVertexNormals();
      add(cascade,sheet,'#58c7d5',[0,0,0]);
      for (const [v,a,b,w,color] of [
        [-.96,0,1,.04,'#3697b4'],[.91,.02,1,.034,'#75dbe0'],[-.43,.28,.94,.022,'#bcf6eb'],
        [.12,.03,.63,.018,foam],[.54,.38,.96,.017,'#e4ffff'],
      ]) {
        const path = Array.from({length:10},(_,k)=>flow(a+(b-a)*k/9,v+.036*sin(k)));
        ctx.taper(cascade,color,path,w);
      }
      const impact = node(water,.54,.106,.707);
      for(let j=0;j<9;j++) {
        const a=j*2.4, x=cos(a), z=sin(a);
        const r=.072+.038*(j%4);
        oval(impact,j%2 ? '#9fe8e8' : foam,x*r,.015,z*r,.054,.026+.012*(j%3),.047);
        if (j%2) ctx.taper(impact,'#89e7e9',[[x*r,0,z*r],[x*r*1.29,.086,z*r*1.29],[x*r*1.73,.121,z*r*1.73]],.029);
      }
      // Two staggered crowns of spray, starting at the landing point.
      for(let j=0;j<10;j++) {
        const drop = node(water);
        const a=j*2.4, height=.152+.061*(j%4), r=.129+.038*(j%5);
        const span = Math.sqrt(8*height/7.6);
        oval(drop,j%2 ? '#78d8da' : '#a6eced',0,0,0,.019,.04,.019);
        oval(drop,foam,-.005,.011,.015,.006,.011,.005);
        onFrame((t,still)=>{
          const age = t-burstTime-.285-(j%3)*.062;
          const arc = still ? .22+.066*j : (age%(.32+span))/span;
          drop.visible = still || (age>=0 && arc<1 && age<1.5);
          if (!drop.visible) return;
          const strength = still ? .74 : 1-.58*ease(age/1.25);
          drop.position.set(.54+cos(a)*r*(.42+arc),.116+4*height*arc*(1-arc)*strength,
            .707+sin(a)*r*(.42+arc));
          drop.rotation.set(sin(a)*(1-2*arc),0,-cos(a)*(1-2*arc));
          drop.scale.setScalar(strength);
        });
      }
      for (let j=0;j<2;j++) {
        const wave = node(water,.54,.105,.69);
        ctx.ring(wave,foam,0,0,0,.34,.008,2.84,.17);
        ctx.ring(wave,'#c1f1ea',0,0,0,.319,.007,1.78,4.31);
        onFrame((t,still)=>{
          const age=t-burstTime-.289-j*.37;
          const phase=still ? .41+j*.45 : age%.89/.89;
          wave.visible=still || (age>=0 && age<1.73);
          const r=.32+phase*.94;
          wave.scale.set(r,1,r*.57);
          wave.position.y=.094+.023*sin(phase*Math.PI);
        });
      }
      onFrame((t,still)=>{
        const amount = leak(t,still);
        const reach = still ? 1 : ease((t-burstTime)/.29);
        const pressure = still ? .42 : (1-.99*amount)*(1+.037*sin(t*16));
        cascade.visible = still || (t>burstTime && amount<1);
        // Water leaves horizontally and accelerates down to the paving.
        cascade.scale.set(reach,pressure*reach*reach,reach);
        cascade.position.y=.105+.81*pressure*(1-reach*reach);
        const hit=still ? 1 : ease((t-burstTime-.24)/.119);
        impact.visible = still || (hit>0 && amount<1);
        impact.scale.setScalar(still ? 1 : hit*(1-.92*amount)*(1+.097*sin(t*18)));
        impact.position.x = .113+.427*reach;
        impact.position.z = -.215+.922*reach;
      });
    }
  }

  if (i===0 || i===1 || i===7) butterfly(ctx,place(i===1 ? .03 : -1.5,.818,'butterfly'));
  if (i===2) {
    const visitor = place(-.019,.366,'butterfly');
    visitor.position.y = .577;
    butterfly(ctx,visitor);
    const child = place(jarX+.842,.186,'kid');
    add(child,pebble,'#8f9182',[0,.229,0],[.376,.302,.339],[.09,.207,.192]);
    const kid = figure(ctx,child,'kid',0,.476,0,.861,-1.17,'happy',[[.049,.35,.357],[.241,.465,.29]],.373);
    onFrame((t,still)=>{
      const climb = still ? 1 : ease(t/1.93);
      kid.base.position.set(.261*(1-climb),.055+.421*climb,.239*(1-climb));
      kid.body.rotation.z = -.065*sin(climb*Math.PI);
    });
  } else if (anxious) {
    const caught = place(jarX,jarZ,'kid');
    const kid = figure(ctx,caught,'kid',0,.669,0,.818,-.246,'alert',raised,-.128);
    if (i===3) splash(ctx,caught,0,1.141,0,1.13,.76);
    onFrame((t,still)=>{
      const sink = i===3 && !still ? 1-ease((t-.27)/.835) : 0;
      const descent = spill ? leak(t,still) : 0;
      const exit = ease(descent*1.57);
      kid.base.position.set(sink*.336-.148*descent**2,.677+.526*sink-.572*descent+
        (still ? 0 : .045*(1-descent)*sin(t*3.55)),.04+.604*exit);
      kid.base.rotation.z = -.473*sink;
      const startle = still || !spill ? 0 : Math.max(0,1-Math.abs(t-burstTime-.164)/.164);
      const settle = still ? 0 : ease((descent-.68)/.32);
      kid.arms[0].rotation.z = still ? 0 : .182*sin(t*5)*(1-descent)+.133*startle;
      kid.arms[1].rotation.z -= .183*startle;
      kid.arms[0].rotation.x = kid.arms[1].rotation.x = .917*settle;
      kid.face.rotation.y -= .461*settle;
      kid.face.rotation.x += .236*startle;
      kid.body.rotation.x += .169*settle;
    });
  } else if (i===6) {
    const friend = figure(ctx,place(.129,.484,'kid'),'kid',0,.047,0,.969,-.698,'happy',[[-.282,.243,.283],[.142,.253,.328]],.069);
    onFrame((t,still)=>{
      friend.base.position.x=still ? 0 : .312*(1-ease(t/1.31));
      const bow=still ? 0 : ease((t-.39)/.543)-ease((t-1.04)/.593);
      friend.body.rotation.x+=.261*bow;
      friend.face.rotation.x+=.099*bow;
      friend.arms[0].rotation.y=.435*bow;
      friend.arms[1].rotation.y=-.435*bow;
    });
  } else if (i<=1) {
    const friend = figure(ctx,place(-1.284,.057,'kid'),'kid',0,.034,0,.857,.465,'happy',raised);
    onFrame((t,still)=>{friend.base.position.y=.034+(still ? 0 : .133*Math.max(0,sin(t*3.7)));});
  }
  if (i===6) {
    const parent = place(-1.31,-.126,'elder');
    figure(ctx,parent,'elder',0,.044,0,1.154,.81,'happy',[[.067,.181,.326],[.299,.223,.289]],.297);
  }
  const heroX = [-.48,-.389,-.636,-.978,-.484,-.684,-.508,-.651][i];
  const heroZ = i===4 ? .502 : i===6 ? .469 : i===5 ? .257 : .235;
  const hands = i===1 ? [[-.296,.183,.213],[.368,.473,.15]] : i===3 ? raised :
    i===4 ? [[-.163,.393,.258],[.317,.058,.256]] : spill ? [[-.149,.454,.294],[.123,.452,.363]] :
    i===6 ? [[-.164,.248,.326],[.291,.265,.294]] : undefined;
  const hero = figure(ctx,place(heroX,heroZ,'guang'),'guang',0,.043,0,i===4 ? 1.158 : 1.072,spill ? .956 : i===6 ? .715 : .456,
    anxious ? i===3 ? 'alert' : 'stern' : 'happy',hands,spill ? .136 : 0);
  if (i===1) onFrame((t,still)=>{
    hero.arms[1].rotation.z = still ? 0 : .256*sin(t*2.4);
    hero.face.rotation.y += still ? .116 : .223*sin(t*1.24);
  });
  if (i===4) onFrame((t,still)=>{
    hero.face.rotation.x += .42 * (still ? 1 : ease(t/.9));
  });
  if (i===3 || i===4 || i===1) {
    const friend = figure(ctx,place(i===1 ? 1.687 : -1.673,i===1 ? .343 : -.078,'friend'),'playmate',0,.036,0,.762,-.586,anxious ? 'alert' : 'happy',anxious ? raised:undefined);
    if (i===4) onFrame((t,still)=>{
      friend.base.rotation.y = still ? -.88 : -.647-.389*ease(t);
      friend.base.position.y = .036+(still ? 0 : .062*Math.max(0,sin(t*5.42)));
    });
  }
  if (i===4 || spill) {
    const rock = place(spill ? heroX:.061,spill ? heroZ:1.029,'stone');
    const stone = node(rock,0,.203,0);
    add(stone,pebble,'#64787f',[0,0,0],[.234,.188,.203],[.221,.14,.182]);
    add(stone,pebble,'#96a39d',[.02,.084,.013],[.183,.127,.172],[.176,.516,.297]);
    if (spill) {
      // Follow the midpoint between the two transformed palms until release.
      // Keep the joint calculations local to the stage so that folding or
      // moving the page cannot change the point of contact.
      const grips = hands.map(([x,y,z],j)=>v(x-(j ? .152 : -.152),y-.247,z));
      const middle = v(), local = v(), contact = v();
      function held(target,waist,arm,yaw) {
        target.set(0,0,0);
        for (let j=0;j<2;j++) {
          const p=grips[j];
          local.set(p.x,p.y*cos(arm)-p.z*sin(arm),p.z*cos(arm)+p.y*sin(arm));
          target.add(local.add(hero.arms[j].position));
        }
        target.multiplyScalar(.5);
        const x=target.x, y=target.y*cos(waist)-target.z*sin(waist)+.24;
        const z=target.y*sin(waist)+target.z*cos(waist)+.055;
        return target.set(x*cos(yaw)+z*sin(yaw),y,z*cos(yaw)-x*sin(yaw))
          .multiplyScalar(hero.base.scale.x).add(hero.base.position);
      }
      held(contact,.333,.096,1.18);
      onFrame((t,still)=>{
        const age = still ? 10 : t-burstTime;
        const lift=ease((age+3.42)/1.43);
        const brace=ease((age+1.65)/1.09);
        const drive=unit((age+.48)/.48)**2;
        const recoil=ease(age/.184);
        const recover=ease((age-.197)/.584);
        const waist=.705-.627*lift-.169*brace+.424*drive+.16*recoil-.307*recover;
        const arm=.571-.61*lift-.095*brace+.23*drive+.458*recoil+.323*recover;
        const yaw=.864-.091*lift+.117*brace+.29*drive-.214*recover;
        hero.base.rotation.y=yaw;
        hero.body.rotation.x=waist;
        hero.arms[0].rotation.set(arm,0,0);
        hero.arms[1].rotation.set(arm,0,0);
        hero.face.rotation.x += -.68*waist+.31*recoil-.173*recover;
        hero.face.rotation.y += .21*(1-drive)-.144*recover;
        const welcome=ease((age-1.08)/.69);
        hero.arms[0].rotation.x-=.14*welcome;
        hero.arms[1].rotation.x-=.46*welcome;
        hero.arms[1].rotation.z=.19*welcome;
        if (age<0) {
          stone.position.copy(held(middle,waist,arm,yaw));
          stone.rotation.z = .16*brace-.36*drive;
        } else {
          const fall=unit(age/.449), bounce=unit((age-.449)/.187);
          const roll=unit((age-.636)/.225);
          const coast=.74*fall+.18*bounce+.08*ease(roll);
          stone.position.set(mix(contact.x,.502,coast)-.105*sin(Math.PI*coast),
            mix(contact.y,.246,fall*fall)+.25*fall*(1-fall)+.236*bounce*(1-bounce),
            mix(contact.z,.631,coast));
          stone.rotation.z=-.2-.765*coast+.224*sin(Math.PI*roll);
        }
      });
    }
  }
  pin.x = i===2 ? -1.04 : i===5 ? -1.221 : 1.272;
  pin.z = 1.26;
}


const keys = {
  boat: ['boat fish','boat guest','sword fish','mark guest','boat mark','guest fish','mark sword','boat sword'],
  jar: ['jar guang','guang butterfly','kid jar','kid guang','guang stone','jar water','guang kid','jar butterfly'],
};

export function makeOtherStory(params) {
  const { page, index, image, landscape, objects, live, group, fold, helpers } = params;
  const active = keys[page.storyId]?.[index]?.split(' ');
  if (!active) return;
  // The fifth river illustration is a close-up with the traveller's head
  // at its top edge. Use the matching willow skyline from the cover here.
  const art = page.id === 'boat5' ? landscape || image : image || landscape;
  if (art) fold(0,-1.61,null,p=>helpers.illustrationPanel(p,art,4.99,1.54,page.id),0,.045);
  const frames = [];
  const ctx = {
    ...params, ...workshop(helpers.sharedTexture), random: helpers.randomSequence(761),
    flat: () => node(group,0,helpers.DECK+.032),
    hit(parent,key,...position) {
      const pivot = node(parent,...position);
      if (active.includes(key)) {
        pivot.userData.hotspot = key;
        objects.set(key,pivot);
      }
      return pivot;
    },
    onFrame(callback) { frames.push(callback); },
  };
  if (page.storyId==='boat') boatStory(ctx);
  else jarStory(ctx);
  ctx.finish();
  let elapsed = 0, previous, cue, struck;
  const actor = {
    group,
    updateMotion(delta) {
      elapsed += Math.min(.09,delta);
      const t=cue?.time();
      let progress=elapsed;
      if (Number.isFinite(t)) {
        // Stretch the anticipation to match the narration, reserving the
        // last beat for the gesture. Skipping past it must not replay audio.
        const lead=Math.min(.86,cue.impact*.55);
        progress=t<cue.impact-lead ?
          Math.max(0,t)*(IMPACT-lead)/(cue.impact-lead) : IMPACT+(t-cue.impact);
        if (t<.18 && previous>t+.18) struck=false;
        if (!struck && t>=cue.impact) {
          struck=true;
          if (previous<cue.impact && t-previous<.32) cue.onImpact?.();
        }
        previous=t;
      }
      for (const frame of frames) frame(progress,false);
    },
    resetMotion(reduced) {
      elapsed = 0;
      previous = undefined;
      struck = reduced;
      for (const frame of frames) frame(0,reduced);
    },
  };
  if ((page.storyId==='jar' && index===5) || (page.storyId==='boat' && index===2)) {
    actor.setNarrationCue = (next,reduced)=>{
      cue = Number.isFinite(next?.impact) && next.impact>0 ? next : null;
      actor.resetMotion(reduced);
    };
  }
  actor.resetMotion(false);
  live.push(actor);
}

