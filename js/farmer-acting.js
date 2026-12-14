import * as THREE from '../vendor/three-0.187.0/three.module.js';

const { sin, cos, abs, PI } = Math;
const ease = x => THREE.MathUtils.smoothstep(x, 0, 1);

// The skin is packed as a single draw, with each cut-paper appliqué assigned
// its own swatch in the Blender atlas. Warp the existing eyes on the cheek,
// including their reflected highlights, before the skeleton moves the head.
const contour = [
  [1.113,.037,.037,-.003,-.039], [1.129,.072,.054,-.004,-.058],
  [1.153,.103,.075,-.005,-.057], [1.180,.129,.089,-.004,-.056],
  [1.213,.152,.105,-.002,-.046], [1.250,.169,.117,.001,-.043],
  [1.284,.165,.117,.003,-.038], [1.325,.151,.106,.003,-.035],
  [1.365,.137,.095,.003,-.027], [1.403,.110,.078,0,-.015],
];
function surface(x,y) {
  const h=1.218+(y-1.218)/1.057;
  let i=1;
  while(i<contour.length-1 && contour[i][0]<h) ++i;
  const a=contour[i-1], b=contour[i];
  const u=(h-a[0])/(b[0]-a[0]);
  const width=a[1]+(b[1]-a[1])*u, depth=a[2]+(b[2]-a[2])*u;
  const lx=(x/1.13-a[3]-(b[3]-a[3])*u)/width;
  return (depth*Math.sqrt(Math.max(0,1-lx*lx))-a[4]-(b[4]-a[4])*u)*1.09-.00054;
}

// Positions of a child's-book paper cutout in the original bind pose can be
// used directly under this node. The bone handles all subsequent animation.
function bindFrame(mesh,bone) {
  const group=new THREE.Group();
  group.matrixAutoUpdate=false;
  group.matrix.multiplyMatrices(mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(bone)],mesh.bindMatrix);
  bone.add(group);
  return group;
}

function animatedFace(mesh,head) {
  const {position,uv,skinIndex}=mesh.geometry.attributes;
  if (!uv || !skinIndex) return null;
  const eyes=[], brows=[], smile=[], cloth=[];
  const spine=mesh.skeleton.bones.findIndex(b=>b.name==='Spine');
  for(let i=0;i<position.count;i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    const slot=Math.floor(uv.getX(i)*6)+6*Math.floor(uv.getY(i)*5);
    if (y<.795 && y>.59 && skinIndex.getX(i)===spine && (slot<5 || slot===7)) {
      cloth.push({i,x,y,z,w:((.795-y)/.145)**2,cord:slot===7});
      continue;
    }
    if(z<.118 || y<1.149 || y>1.36 || abs(x)>.121)continue;
    const side=x>0 ? 1 : -1;
    const browLine=side>0 ? 1.325 : 1.319;
    if(slot===14 && y>=browLine && abs(x)>.029 && y<1.361 && z>.121) {
      brows.push({i,x,y,z,side,dz:z-surface(x,y)});
    } else if((slot===14 || (slot>=22 && slot<=26)) && y>1.25 && y<browLine) {
      eyes.push({i,x,y,z,side,dz:z-surface(x,y),ink:slot===14,iris:slot!==14&&slot!==24});
    } else if(slot===15 && y<1.181 && abs(x)<.057) smile.push(i);
  }
  if(!eyes.length || !brows.length) return null;
  // Each page can be in a different pose while turning. Never write to a
  // geometry shared with an adjacent page or with the loaded GLB.
  mesh.geometry=mesh.geometry.clone();
  const p=mesh.geometry.attributes.position;
  p.setUsage(THREE.DynamicDrawUsage);
  for(const i of smile) p.setZ(i,p.getZ(i)-.035);
  const mouth=paperMouth(bindFrame(mesh,head));
  const active=[...eyes,...brows,...cloth].map(a=>a.i);
  const first=Math.min(...active), count=Math.max(...active)-first+1;
  return (t,lid,gaze,lookUp,lift,slope,grin,gasp,swing)=>{
    const closed=ease((.23-lid)/.20);
    for(const {i,x,y,side,ink,iris,dz} of eyes) {
      const center=side>0 ? 1.2882 : 1.2848;
      const u=(x-side*.076)/.043;
      const xx=x+(iris ? gaze*.0095 : 0);
      const yy=center+(y-center+ (iris ? lookUp*.004 : 0))*Math.max(ink ? .113 : .04,lid) -
        (.0065 + .006*u*u)*(1-lid);
      p.setXYZ(i,xx,yy,surface(xx,yy)+dz-(ink ? 0 : closed*.030));
    }
    for(const {i,x,y,side,dz} of brows) {
      const u=(abs(x)-.075)/.044;
      const yy=y+lift+.0032*side*sin(t*2.3)+u*slope-.005*(1-lid);
      p.setXYZ(i,x,yy,surface(x,yy)+dz);
    }
    for(const {i,x,y,z,w,cord} of cloth) {
      const flick = w * (cord ? 1.95 : 1);
      p.setXYZ(i,x+flick*.015*swing,y+flick*.004*sin(t*3.1+x*11),z+flick*(.009+.008*sin(x*22+t*3.4)));
    }
    p.clearUpdateRanges();
    p.addUpdateRange(first*3,count*3);
    p.needsUpdate=true;
    mouth(grin,gasp);
  };
}

function paperMouth(parent) {
  const geometry=new THREE.BufferGeometry(), colors=[], indices=[];
  const n=16, levels=[-1,-.64,-.31,.31,.64,1];
  const tones=['#632827','#973d31','#4a241e','#4a241e','#5c2920','#653225'].map(c=>new THREE.Color(c));
  const p=new THREE.BufferAttribute(new Float32Array((n+1)*levels.length*3),3);
  for(let i=0; i<=n; i++) {
    for(let j=0;j<levels.length;j++) {
      const k=i*levels.length+j;
      colors.push(...tones[j].toArray());
      if (i<n && j+1<levels.length) {
        const b=k+levels.length;
        indices.push(k,b,b+1,k,b+1,k+1);
      }
    }
  }
  geometry.setAttribute('position',p);
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  const mouth=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide}));
  mouth.frustumCulled=false;
  parent.add(mouth);
  return (smile,gasp)=>{
    const width=.051-.027*gasp;
    for(let i=0; i<=n; i++) {
      const u=2*i/n-1, r=Math.sqrt(Math.max(0,1-u*u));
      const x=u*width+.003;
      const middle=1.162+smile*(.024*u*u-.006);
      const thickness=.0048+.015*gasp+.005*Math.max(smile,0);
      for(let j=0; j<levels.length; j++) {
        const y=middle+levels[j]*thickness*r;
        p.setXYZ(i*levels.length+j,x,y,surface(x,y)+.007);
      }
    }
    p.needsUpdate=true;
  };
}

// A folded, double-edged waist tie. Its root follows the existing hemp knot;
// the two loose ends lag the stroke and flutter at slightly different rates.
function waistTie(parent,sitting) {
  const sections=11, colors=[], triangles=[];
  const bands=[-.5,-.39,-.32,.03,.36,.43,.5];
  const palette=['#92351e','#ffbf5f','#bd422e','#f57346','#a42e1e','#ffcc70','#a53725'].map(c=>new THREE.Color(c));
  const geo=new THREE.BufferGeometry();
  const pos=new THREE.BufferAttribute(new Float32Array(2*(sections+1)*bands.length*3),3);
  for(let tip=0;tip<2;tip++) for(let j=0;j<=sections;j++) for(let k=0;k<bands.length;k++) {
    const v=((sections+1)*tip+j)*bands.length+k;
    const tone=(j===sections-1 ? palette[1] : palette[k]);
    colors.push(...tone.toArray());
    if(k && j) {
      const a=v-bands.length;
      triangles.push(a-1,v-1,v,a-1,v,a);
    }
  }
  geo.setIndex(triangles);
  geo.setAttribute('position',pos);
  geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  const cloth=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.92,vertexColors:true}));
  cloth.name='Wind-caught waist ties';
  cloth.castShadow=true;
  cloth.frustumCulled=false;
  parent.add(cloth);
  return (t,stroke,lean)=>{
    let v=0;
    for(let side=0;side<2;side++) for(let j=0;j<=sections;j++) {
      const u=j/sections, drag=stroke*u*u;
      const gust=sin(3.64*t-u*4+side*.4)+.37*sin(7*t+u*5);
      // Send the ties to the outer thigh when the farmer sits. When he
      // leans over the hoe, their free ends hang clear of the trousers.
      const seat=sitting ? ease(u/.72) : 0;
      const x=.108+(side ? .086 : -.042)*u+.018*gust*u+.041*drag+.063*seat;
      const y=.796-(side ? .15 : .189)*u+.018*drag+.010*u*sin(t*4.1-u*4)+.125*seat;
      const z=.167+.039*u+.032*drag+.015*gust*u+.151*seat+.112*lean*u;
      const angle=(side ? .6 : -.22)+.22*gust*u+.14*seat;
      for(const f of bands) {
        const w=f*(side ? .044 : .060)*(.5+.5*ease(u/.23));
        pos.setXYZ(v++, x+w*cos(angle), y+w*sin(angle)+(j===sections ? .012*(.5-abs(f)) : 0),
          z+.005*(1-abs(f)*2)+w*.45*sin(3.1*t-u*4));
      }
    }
    pos.needsUpdate=true;
    geo.computeVertexNormals();
  };
}

export function directFarmer(actor, page, rabbit) {
  const mesh=actor.group.getObjectByProperty('isSkinnedMesh',true);
  const head=actor.group.getObjectByName('Head'), spine=actor.group.getObjectByName('Spine');
  if(!mesh || !head || !spine || !actor.action) return;
  const face=animatedFace(mesh,head);
  if (!face) return;
  const tie=waistTie(bindFrame(mesh,spine),page==='waiting'||page==='weeds');
  // Keep additive glances separate from the animated head transform so
  // neither a mixer reset nor a frame on a held key accumulates rotation.
  const swivel=new THREE.Group(), socket=new THREE.Group();
  swivel.position.copy(head.position);
  socket.position.copy(head.position).negate();
  head.parent.add(swivel);
  swivel.add(socket);
  socket.add(head);
  let elapsed=0, cue=null;
  function act(still) {
    const t=still ? .45 : cue ? cue.time() : elapsed;
    if (cue && !still) actor.mixer.setTime(t);
    const work=page==='field', beat=work ? actor.action.time : 0;
    const hit=beat-1.27;
    const strain=work ? ease((beat-.65)/.52)*(1-ease(hit/.38)) : 0;
    const recoil=work && hit>0 ? sin(PI*hit/.38)*Math.exp(-5*hit) : 0;
    let yaw=0,pitch=-.092,roll=0,gaze=.2,up=0,lift=0,slope=0,grin=.6,gasp=0,lid=1;
    const glance=sin(t*1.52), slow=sin(t*.92);
    if(work) {
      yaw=.117+.083*cos(beat*3.49);
      pitch=.033-.088*strain;
      gaze=.48+.39*cos(beat*3.49);
      up=-.89;
      slope=.009;
      lid=.94-.27*strain;
      grin=.47-.63*strain;
      gasp=.37*strain;
    } else if(page==='rabbit') {
      const age=still ? .30 : t-(cue?.impact ?? (32/30+.28));
      const noticing=ease((age+1.27)/.52);
      const caught=ease((age+.035)/.15);
      const surprise=caught*(1-ease((age-.84)/1.33));
      gaze=.08+.91*ease((age+1.43)/.22);
      up=.08-.79*noticing;
      yaw=.35*noticing-.205*surprise;
      roll=-.099*surprise;
      pitch=.044*noticing-.187*surprise;
      lid=1+.20*surprise;
      lift=.011*surprise+.006*caught;
      slope=-.008*caught;
      grin=.35*(1-caught)-.19*caught;
      gasp=.98*surprise;
    } else if(page==='luck') {
      const dreaming=still ? .85 : ease((t-1.04)/1.18);
      pitch=-.025-.38*dreaming;
      yaw=-.20+.27*dreaming;
      roll=.05-.185*dreaming;
      gaze=-.47+.94*dreaming;
      up=-.90+1.73*dreaming;
      lift=.012*dreaming;
      grin=.86;
      lid=.91-.17*dreaming;
      gasp=.37*dreaming;
      if(rabbit) {
        rabbit.position.set(.127,.822+.004*slow,.237);
        rabbit.rotation.set(.24,-.53,-.27+.022*slow);
      }
    } else if(page==='waiting' || page==='weeds') {
      const weary=page==='weeds';
      const search=Math.tanh(2.1*sin(t*.96+.72));
      yaw=.31*search;
      gaze=Math.tanh(2.6*sin(t*.96+1.07))*.98;
      pitch=-.174+.12*Number(weary)+.057*slow;
      roll=weary ? .142 : .039*glance;
      up=weary ? -.52 : .31;
      lift=weary ? .008 : .004;
      slope=weary ? -.014 : -.005;
      grin=weary ? -.76 : .11;
      lid=weary ? .71-.13*slow : .98;
      gasp=weary ? .19 : .06;
    } else if(page==='harvest') {
      const resolve=ease((t-3.5)/1.88);
      yaw=.22*glance+.08;
      pitch=-.246-.096*resolve;
      gaze=.59*sin(t*1.59+.267);
      up=-.87+1.27*resolve;
      slope=-.014+.019*resolve;
      lift=.004;
      grin=-.72+.99*resolve;
      lid=.78+.20*resolve;
    } else {
      pitch=-.142;
      yaw=.06*slow;
      gaze=.28*glance;
      grin=.94;
    }
    if(!still) {
      const blink=(t+.052)%3.69;
      lid*=1-ease((.108-abs(blink-2.59))/.085);
    }
    swivel.rotation.set(pitch,yaw,roll,'YXZ');
    face(t,lid,gaze,up,lift,slope,grin,gasp,sin(t*2.98)+recoil);
    const lean=work || page==='harvest' ? ease(spine.quaternion.x/.22) : 0;
    tie(t,work ? (.64*strain+recoil) : .16*glance,lean);
  }
  actor.resetMotion=still=>{elapsed=0;act(still);};
  actor.updateMotion=delta=>{elapsed+=delta;act(false);};
  if(page==='rabbit') actor.setNarrationCue=(next,still)=>{
    cue=next;
    actor.motionDrivesMixer=Boolean(cue);
    actor.resetMotion(still);
  };
  actor.resetMotion(false);
}
