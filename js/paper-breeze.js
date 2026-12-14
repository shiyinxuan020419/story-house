import * as THREE from '../vendor/three-0.187.0/three.module.js';

const { sin, cos, PI } = Math;
const turn = 2 * PI;
const ease = u => {
  u = Math.min(1, Math.max(0, u));
  return u * u * (3 - 2 * u);
};
const origin = [0,0,0];

// One double-sided paper mesh per spread. Reuse its vertex storage and
// transform individual cuts around their stems / wing roots in page space.
function sheet(parent) {
  const base = [], colors = [], cuts = [];
  const dye = new THREE.Color();
  function triangle(a,b,c,tint,k=1) {
    base.push(...a,...b,...c);
    dye.set(tint).multiplyScalar(k);
    for (let j=0; j<3; j++) colors.push(dye.r,dye.g,dye.b);
  }
  function strip(a,b,width,tint) {
    const l = Math.hypot(b[0]-a[0], b[1]-a[1]) || 1;
    const dx = width * (b[1]-a[1])/l, dy = width*(a[0]-b[0])/l;
    const offset = (p,s) => [p[0]+s*dx, p[1]+s*dy, p[2]];
    triangle(offset(a,-1),offset(a,1),offset(b,1),tint);
    triangle(offset(a,-1),offset(b,1),offset(b,-1),tint);
  }
  function cut(draw,pose) {
    const start=base.length;
    draw(triangle,strip);
    cuts.push({start,end:base.length,node:new THREE.Object3D(),pose});
  }
  function mount() {
    const geometry = new THREE.BufferGeometry();
    const pos = new THREE.Float32BufferAttribute(base,3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position',pos);
    geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const mesh = new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({
      vertexColors:true,flatShading:true,roughness:.92,side:THREE.DoubleSide,
    }));
    mesh.name='Folded meadow and sky';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.raycast = () => {};
    mesh.frustumCulled=false;
    parent.add(mesh);
    const p = new THREE.Vector3();
    return t => {
      for (const part of cuts) {
        part.pose(part.node,t);
        part.node.updateMatrix();
        for (let k=part.start; k<part.end; k+=3) {
          p.fromArray(base,k).applyMatrix4(part.node.matrix);
          pos.setXYZ(k/3,p.x,p.y,p.z);
        }
      }
      pos.needsUpdate = true;
    };
  }
  return {cut,mount};
}

function foliage(cut,story,index,season) {
  const court=story==='jar', east=story==='crow';
  const bronze=east || season==='harvest', leaf=bronze || season==='weeds';
  const tints=bronze ? ['#b74c1e','#e98a25','#fcbe4f','#d67437']
    : leaf ? ['#9bac4f','#84a037','#cad366','#bace59']
    : court ? ['#db3830','#f47349','#ff9973','#e04d33']
    : ['#fb8e87','#ffccc1','#ffaba0','#fa7766'];
  // The branches begin at the same points as the actual trees, rather
  // than distributing the petals uniformly over the camera image.
  const branches = court ? [[-1.76,1.4],[-1.28,1.53],[-.95,1.73],[-2.14,1.26]]
    : [[-1.66,1.34],[-2.20,1.5],[-1.31,1.32],[-1.52,1.46]];
  const count = leaf ? 6 : 8;
  for (let i=0;i<count;i++) {
    const angle=i*2.4+.37*index;
    const [ox,oy]=branches[i%4];
    const span = 6.1+.53*sin(angle);
    const distance=east ? [-.46,2.62,1.17,2.09,-.39,.24][i] : .64+1.27*(.5+.5*cos(angle+.7));
    const drift=.57+.78*(.5+.5*sin(angle))+(east ? .26 : 0);
    const size=(leaf ? .164 : .099) * (1+.17*cos(2.2*angle));
    cut((face,strip)=>{
      const tint=tints[(i+index)%4];
      const top=[0,.53,.092], mid=[0,.07,.152], root=[0,-.48,0];
      for (const side of [-1,1]) {
        const rim=[side*(leaf ? .21 : .32),.026,-.014];
        const edge=[side*(leaf ? .13 : .28),leaf ? .29 : .392,.042];
        const tip=leaf ? top : [side*.132,.5,.126];
        const f = side>0 ? .79 : 1;
        face(root,rim,mid,tint,.86*f);
        face(mid,rim,edge,tint,f);
        face(mid,edge,tip,tint,1.14*f);
        if (!leaf) face(mid,tip,[0,.41,.164],tint,1.22*f);
      }
      if (leaf) {
        strip([0,-.60,.005],[0,.074,.164],.018,'#9b542b');
        strip([0,.074,.164],[0,.514,.102],.014,'#f4bc56');
      }
    },(n,t)=>{
      const u=(t/span+(i+.37)/count+index*.053)%1;
      const f=Math.min(1,u/.73), air=sin(PI*f), settle=ease((f-.77)/.23);
      const sway=turn*1.62*f+angle;
      const x = ox+distance*f+air*.17*sin(sway);
      const floor = court ? .049 : .017;
      const y = floor + (oy*(east ? .93 : 1)-floor)*(1-f*(.57+.43*f))+.064*air*sin(sway*1.72);
      // On the dry page, long arcs pass behind the glass bottle and
      // only turn toward the reader once they clear its left edge.
      const along = east && distance>1 ? .11*f+.89*ease((f-.71)/.29) : f;
      const z = (court ? -.52 : -.64) + drift*along+.121*air*cos(sway);
      n.position.set(east ? -x : x,y,z);
      n.rotation.set(-PI/2+(1-settle)*(.8+.89*sin(sway*1.36)),.62*(1-settle)*cos(sway),
        angle+turn*f+.38*air*sin(2*sway),'YXZ');
      n.scale.setScalar(size*ease(u/.065)*(1-ease((u-.86)/.14)));
    });
  }
}

function swallows(cut,index) {
  const direction = index>=4 ? -1 : 1;
  for (let i=0;i<3;i++) {
    const phase=i*2.05+index*.61;
    for (const side of [-1,0,1]) {
      cut(face=>{
        if (side) {
          const elbow=[.066*side,.047,-.014], tip=[.165*side,.081,-.063];
          const wrist=[.082*side,.014,-.017];
          face(origin,elbow,wrist,'#2c485c');
          face(elbow,wrist,tip,'#344559');
          face(wrist,[.141*side,.054,-.038],tip,'#637476');
        } else {
          const tail=[0,-.024,-.054];
          face([-.016,-.009,.003],[.016,-.009,.003],[0,.021,.07],'#314550');
          for (const s of [-1,1]) {
            face([0,.013,.056],[.019*s,-.012,.026],tail,'#314550');
            face([0,-.017,-.02],[.012*s,-.006,-.022],[s*.037,-.044,-.098],'#394a54');
          }
        }
      },(n,t)=>{
        const f=(t/12.5+.343-.081*i+.047*index)%1;
        const a=turn*f;
        const wing=.46*sin(t*8.65+phase)*(.61+.39*cos(2*a+phase));
        n.position.set(direction*(-1.99+3.97*f),1.136+.075*sin(a*1.5)+.089*cos(i*2)+.019*sin(t*4.5+phase),-1.30+.045*i);
        n.rotation.set(.25,.61*direction,.13*cos(a*1.5)+side*wing,'YXZ');
        n.scale.setScalar((.89-i*.135)*ease(f/.15)*(1-ease((f-.82)/.18)));
      });
    }
  }
}

function dragonfly(cut,index) {
  const side = index===2 || index===3 || index===4 ? 1 : -1;
  for (const wing of [-1,0,1]) {
    cut((face,strip)=>{
      if (!wing) {
        const tail=[-.047,.004,-.21];
        face([-.012,-.025,.012],[.02,-.025,.012],tail,'#075366');
        face([.02,-.025,.012],[.003,.015,.012],tail,'#23b8ac');
        for(let k=1;k<=3;k++) strip([-.012*k-.01,-.014+.005*k,-.049*k],[.009-.012*k,-.009+.005*k,-.049*k],.004,'#f5dd75');
        strip([0,-.016,0],[0,.012,.04],.024,'#185564');
        for (const s of [-1,1]) face([0,.025,.024],[s*.036,.009,.062],[0,-.013,.063],'#2ca39f');
        return;
      }
      for (const f of [-1,1]) {
        const tip=[wing*(f>0 ? .179 : .155),.022,.098*f];
        const mid=[wing*.132,.006,f*.077-.029];
        const joint=[0,.001,.009*f];
        face(joint,[wing*.119,.021,.062*f+.017],tip,'#e7fce9',1.57);
        strip(joint,tip,.0035,'#2d7978');
        face(joint,tip,mid,'#82cabe');
        face(tip,mid,[wing*.145,.021,.066*f],'#d79836');
      }
    },(n,t)=>{
      const phase=t*.86+index;
      const hover=ease((sin(phase)+.54)/1.43);
      n.position.set(side*(2.03-.42*hover+.063*cos(phase*2)),.373+.258*hover+.023*sin(4.2*t),1.13+.148*cos(phase));
      n.rotation.set(.19,-side*.77+.26*sin(phase),wing*(.34+.48*sin(21*t)),'YXZ');
      n.scale.setScalar(1.13);
    });
  }
}

function dandelion(cut,index,dry) {
  const side=index===2 ? 1 : -1;
  const x=side*2.225, z=dry ? .71 : 1.095;
  const stem=dry ? '#b18c40' : '#75954a';
  // A bent stalk and radial tuft. Only a few seeds lift off in each gust.
  cut((face,strip)=>{
    for(const side of [-1,1]) {
      const tip=[.16*side,.206,.082], mid=[.059*side,.105,.044];
      face(origin,tip,mid,'#426e35');
      face(origin,[.093*side,.081,.063],tip,'#8bb64b');
    }
    strip(origin,[.027,.235,0],.011,stem);
    strip([.027,.235,0],[.071,.39,0],.008,stem);
    for(let i=0;i<43;i++) {
      const a=i*2.4, r=.133*Math.sqrt((i+.5)/43);
      const ray=[.071+cos(a)*r,.39+sin(a)*r,.03*cos(4*a)];
      strip([.071,.39,0],ray,.0048,'#fff9e6');
      face([ray[0]-.019,ray[1]-.005,ray[2]],[ray[0]+.014,ray[1]-.011,ray[2]], [ray[0],ray[1]+.021,ray[2]+.006],i%3 ? '#fff9df':'#f9eac7',1.81);
    }
  },(n,t)=>{
    n.position.set(x,.006,z);
    n.rotation.z=.046*sin(2.32*t+index);
  });
  for (let i=0;i<4;i++) {
    cut((face,strip)=>{
      strip([0,-.079,0],origin,.004,'#e9d3a0');
      face([0,-.105,0],[-.012,-.069,.008],[.008,-.068,.008],'#966135');
      for (let j=-3;j<=3;j++) {
        const tip=[.059*sin(j*.42),.064*cos(j*.42),.024*cos(j*2.39)];
        strip(origin,tip,.005,'#fffbef');
        face(tip,[tip[0]-.012,tip[1]+.008,tip[2]],[tip[0]+.009,tip[1]+.016,tip[2]],'#fffdeb',1.93);
      }
    },(n,t)=>{
      const u=(t/(7.4+i*.38)+i*.243+.03*index)%1;
      const f=Math.min(1,u/.83), air=sin(f*PI), phase=turn*f*1.4+i;
      n.position.set(x+.071-side*(1.61+.95*cos(i*2.5))*f, .45+f*(1.04-.19*i)+.21*air*sin(phase),
        z-1.77*f +.21*air*cos(phase));
      n.rotation.set(.19*sin(phase),.38*cos(phase*2),-.58*side+.56*cos(phase));
      n.scale.setScalar((1-.34*f)*ease(u/.032)*(1-ease((u-.69)/.14)));
    });
  }
}

export function addBreeze({page,index,fold,live}) {
  const id = page.storyId ?? 'stump';
  if (!index || index>7 || (id==='stump' && !['field','rabbit','luck','waiting','weeds','harvest','ending'].includes(page.id))) return;
  // Attach behind the play area so the sheet folds below the deck before
  // the characters do. All coordinates above are local to the open page.
  fold(0,-1.38,null,body=>{
    body.position.z=1.38;
    const {cut,mount}=sheet(body);
    if(id==='boat') {
      swallows(cut,index);
      dragonfly(cut,index);
    } else if (id==='race' || (id==='crow' && index===1)) {
      dandelion(cut,index,id==='crow');
    } else foliage(cut,id,index,page.id);
    const pose=mount();
    let time=0;
    pose(0);
    live.push({
      group:body,
      resetMotion(reduced) { time=0; pose(reduced ? 1.73 : 0); },
      updateMotion(delta) { time+=delta; pose(time); },
    });
  },0,.32);
}
