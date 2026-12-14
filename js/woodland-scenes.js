import * as THREE from '../vendor/three-0.187.0/three.module.js';
import { mergeGeometries } from '../vendor/three-0.187.0/addons/utils/BufferGeometryUtils.js';

// A single page shares the same tooth, grain and shaders. Local coordinates
// keep the fibres stuck to the actor even when a wing is moving.
const paperByPage = new WeakMap();
function stockFor(object) {
  let page = object;
  while (page.parent) page = page.parent;
  if (paperByPage.has(page)) return paperByPage.get(page);
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const ctx = tile.getContext('2d');
  let seed = 2738;
  function rand() {
    seed = Math.imul(seed,1664525) + 1013904223 >>> 0;
    return seed / 4294967296;
  }
  ctx.fillStyle = '#edeae7';
  ctx.fillRect(0,0,256,256);
  for(let i=0; i<6800; i++) {
    const x = rand()*256, y = rand()*256;
    ctx.lineWidth = i%8 ? .92 : 2.6;
    ctx.strokeStyle = i%2 ? '#fffef995' : '#8a776128';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand()*6-3,y+rand()*6-3);ctx.stroke();
  }
  const tooth = new THREE.CanvasTexture(tile);
  tooth.wrapS = tooth.wrapT = THREE.RepeatWrapping;
  const material = new THREE.MeshStandardMaterial({
    map: tooth, bumpMap: tooth, bumpScale: .005, roughness: .97, vertexColors: true,
  });
  paperByPage.set(page, material);
  return material;
}

function flecks(geometry) {
  const { position, color, normal } = geometry.attributes;
  const uv = new Float32Array(position.count * 2);
  for (let i=0; i<position.count; i++) {
    const x=position.getX(i), y=position.getY(i), z=position.getZ(i);
    uv[2*i]=(x-.74*z)*1.28;
    uv[2*i+1]=(y+.39*z+.21*x)*1.28;
    // Uneven pigment on the folds, warmer at the peaks, cooler on the undersides.
    const pigment = .975 + .102*normal.getY(i) + .069*Math.sin(47*x+13*y)*Math.cos(51*z-26*y);
    color.setXYZ(i, color.getX(i)*pigment, color.getY(i)*pigment, color.getZ(i)*(.52+.48*pigment));
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv,2));
}

// Each moving part owns a single batch of dyed, bevelled card pieces.
function pieces(parent) {
  const parts = [];
  function add(shape, tint, x, y, z, rx = 0, ry = 0, rz = 0) {
    shape.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const color = new THREE.Color(tint);
    const array = new Float32Array(shape.attributes.position.count * 3);
    for (let i = 0; i < array.length; i += 3) color.toArray(array, i);
    shape.setAttribute('color', new THREE.BufferAttribute(array, 3));
    shape.deleteAttribute('uv');
    if(!shape.index) shape.setIndex(Array.from({length:shape.attributes.position.count},(_,k)=>k));
    parts.push(shape);
  }
  function oval(tint, x, y, z, w, h, d, rx, ry, rz, segments = 12) {
    add(new THREE.SphereGeometry(1, segments, Math.max(5, segments / 2)).scale(w, h, d), tint, x, y, z, rx, ry, rz);
  }
  function cylinder(tint, x, y, z, rt, rb, h, rx, ry, rz, sides = 16) {
    add(new THREE.CylinderGeometry(rt, rb, h, sides), tint, x, y, z, rx, ry, rz);
  }
  function line(tint, points, size) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(path, 12, size, 6), tint, 0, 0, 0);
  }
  function band(tint, radius, tube, x, y, z) {
    add(new THREE.TorusGeometry(radius, tube, 6, 32), tint, x, y, z, Math.PI / 2);
  }
  function build() {
    const geometry = mergeGeometries(parts);
    for (const part of parts) part.dispose();
    flecks(geometry);
    const material = stockFor(parent);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  return { add, oval, cylinder, line, band, build };
}

function joint(parent, x = 0, y = 0, z = 0, key, objects) {
  const child = new THREE.Group();
  child.position.set(x, y, z);
  if (key) {
    child.userData.hotspot = key;
    objects.set(key, child);
  }
  parent.add(child);
  return child;
}

// Iris and reflections share a pivot inside the sclera. The drawn eyelid
// replaces the open eye at the bottom of each blink.
function beadEyes(head, bird) {
  const size = bird ? .106 : .074;
  const gaze = [];
  for (const side of [-1,1]) {
    const x = bird ? .242 : .157, y = bird ? .061 : .057, z = bird ? .231 : .213;
    const socket = joint(head, x*side, y, z);
    socket.rotation.y = side*(bird ? .903 : .62);
    socket.rotation.x = -.16;
    const lid = pieces(socket);
    lid.line(bird ? '#121c31' : '#3b3d25', [[-.88, .14, .16], [0, -.08, .28], [.88,.17,.16]],.081);
    const lashes = lid.build();
    const iris = pieces(socket);
    iris.oval(bird ? '#14192c' : '#637833',0,.017,-.018,1.04,1.12,.43,0,0,0,22);
    iris.oval('#fff2c9',0,0,.064,.94,.981,.45,0,0,0,22);
    const eye = iris.build();
    const pupilPart = pieces(socket);
    const shift = -side*.167;
    pupilPart.oval('#76432e',shift,-.041,.32,.745,.803,.381,0,0,0,20);
    pupilPart.oval('#241725',shift,.015,.413,.675,.717,.37,0,0,0,20);
    pupilPart.oval('#fffceb',shift-.226,.334,.729,.217,.23,.124);
    pupilPart.oval('#ffdc9b',shift+.292,-.221,.722,.101,.103,.09);
    const pupil=pupilPart.build();
    const browPart=pieces(socket);
    browPart.line(bird ? '#96a7bf' : '#597d37',
      [[-side*.67,0,.043],[0,.124,.054],[side*.58,-.027,.015]],.097);
    const brow=browPart.build();
    socket.scale.setScalar(size);
    gaze.push({lashes,eye,pupil,brow,side});
  }
  return (t, attention=0, tilt=0, lift=0, shut=0, wink=false) => {
    const cycle = (t+(bird ? .11 : .57))%4.73;
    const close = Math.max(shut,0,1-Math.abs(cycle-3.71)/.13,1-Math.abs(cycle-4.08)/.08);
    for (const {lashes,eye,pupil,brow,side} of gaze) {
      const lid = wink && side<0 ? 1 : close;
      const aperture = Math.max(.05,1-lid);
      eye.scale.y = pupil.scale.y = aperture;
      pupil.position.set(.18*attention, (.196*tilt-.12*lid)*aperture,
        -.047*(attention*attention+tilt*tilt));
      brow.position.set(0,1.22+.212*lift-.19*lid,0);
      brow.rotation.z = -side*(.14+.35*lift)+.22*attention;
      lashes.visible = lid>.83;
      lashes.rotation.z=-.08*side;
      pupil.visible = eye.visible = !lashes.visible;
    }
  };
}

function surface(vertices, faces) {
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  return shape;
}

// Project each rounded shield and its inset paint bands onto the same dome.
// The ridges hug their neighbours all the way down to the rolled rim.
function carapace(body) {
  const polar = (r,t)=>[r*Math.cos(t),r*Math.sin(t)];
  const project = (x,z,raise) => {
    const r = Math.hypot(x,z);
    const a = Math.min(1,r)*1.515;
    const scale = r ? Math.sin(a)/r : 1;
    return [x*scale*(.429+raise), .308+Math.cos(a)*(.376+raise), z*scale*(.499+raise)];
  };
  const paint = ['#bb562f','#cc6433','#aa452e','#db7642','#b95637'];
  const shields = (polygon,variation,outer) => {
    const middle = polygon.reduce(([x,z],[u,v])=>[x+u/polygon.length,z+v/polygon.length],[0,0]);
    const curve=[];
    for(let i=0;i<polygon.length;++i) {
      const point=polygon[i], prev=polygon[(i+polygon.length-1)%polygon.length], next=polygon[(i+1)%polygon.length];
      for(const t of [0,.5,1]) {
        const a=.15*(1-t)**2,b=.15*t**2;
        curve.push(point.map((p,k)=>prev[k]*a+p*(1-a-b)+next[k]*b));
      }
    }
    // Ordered clockwise in the XZ plane so the crown faces up.
    const stages = [[.979,.003], [.924,.015], [.84,.02], [.804,.021], [.548,.026], [.487,.027], [0,.03]];
    const red = paint[variation%paint.length];
    const colors = ['#85402a','#f4af56','#ffd577',red,outer?red:'#e98e4a',red];
    const rows = stages.map(([f,h])=>curve.map(([x,z])=>project(
      middle[0]+(x-middle[0])*f,middle[1]+(z-middle[1])*f,h)));
    for(let k=1;k<rows.length;k++) {
      const vertices=rows[k-1].concat(rows[k]).flat();
      const faces=[], n=curve.length;
      for(let i=0;i<n;i++) {
        const j=(i+1)%n;
        faces.push(i,i+n,j, j,i+n,j+n);
      }
      body.add(surface(vertices,faces),colors[k-1],0,0,0);
    }
  };
  // Only the dome is terracotta. Carrying the uncut sphere below the rim
  // hid the feet, intersected the road and covered the golden plastron.
  const dome = new THREE.SphereGeometry(1,32,10,0,Math.PI*2,0,Math.PI*.534);
  body.add(dome.scale(.427,.378,.499),'#7d3825',0,.307,0);
  const turn = Math.PI/4;
  shields(Array.from({length:8},(_,k)=>polar(.291,k*turn)),3,false);
  for(let i=0;i<8;++i) {
    const a=i*turn,b=a+turn;
    shields([polar(.291,a),polar(.678,a),polar(.735,a+turn/2),polar(.678,b),polar(.291,b)],i,false);
    for(let j=0;j<2;++j) {
      const u=a+turn*j/2,v=u+turn/2;
      shields([polar(j ? .735 : .678,u),polar(1,u),polar(1,v),polar(j ? .678 : .735,v)],i+j+3,true);
    }
  }
  for(const [radius,height,tube,hue] of [[.434,.309,.031,'#ffca60'],[.421,.278,.015,'#a9582c'],[.411,.261,.013,'#efad4d']]) {
    body.add(new THREE.TorusGeometry(radius,tube,8,52).scale(1,1.17,1),hue,0,height,0,Math.PI/2);
  }
}

// Printed grounding under moving components, independent of realtime shadow quality.
function shadow(parent, width, depth, y) {
  const vertices = [], colors = [], indices = [];
  for (let k = 0; k <= 3; ++k) {
    const r = [0, .36, .76, 1][k], opacity = [.43, .29, .084, 0][k];
    for (let j = 0; j < 28; ++j) {
      const a = j * Math.PI / 14;
      vertices.push(Math.cos(a) * width * r, y, Math.sin(a) * depth * r);
      colors.push(.066, .029, .007, opacity);
      if (k === 3) continue;
      const u = k * 28 + j, v = k * 28 + (j + 1) % 28;
      indices.push(u, v, u + 28, v, v + 28, u + 28);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geometry.setIndex(indices);
  const shade = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  shade.raycast = () => {};
  parent.add(shade);
  return shade;
}

function winnerRibbon(shell) {
  const ribbon = joint(shell);
  const silk = pieces(ribbon);
  const stripe = [[-.41, .349, -.16], [-.29, .594, -.18], [0, .723, -.18],
    [.29, .594, -.18], [.41, .349, -.16]];
  silk.line('#e74a39', stripe, .052);
  silk.line('#ffbb6b', stripe.map(([x, y, z]) => [x, y + .025, z - .034]), .012);
  for (const side of [-1, 1]) {
    silk.oval('#ea4639', side * .108, .806, -.173, .118, .066, .047, 0, 0, side * .41);
    silk.line('#d9362f', [[side * .047, .75, -.18], [side * .116, .737, -.41],
      [side * .15, .633, -.74], [side * .168, .727, -.98]], .042);
  }
  silk.oval('#ffbb63', 0, .78, -.18, .065, .071, .061);
  silk.build();
  return ribbon;
}

function ribbonOnTrack(body) {
  const points = [], indices = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20, y = .558 - .171 * Math.sin(t * Math.PI);
    for (const offset of [-.052, .052]) points.push(Math.sin(t * 15) * .056, y + offset, t * 1.77);
    const a = i * 2;
    if (i < 20) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const ribbon = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    color: '#ee4f38', side: THREE.DoubleSide, roughness: .69,
  }));
  ribbon.castShadow = true;
  body.add(ribbon);
  const positions = geometry.attributes.position;
  // Load the free end of the tape as the runner reaches it. Keep the other
  // end fixed on the pole, then let the strip curl back under its own tension.
  ribbon.userData.pull = (time, distance, release) => {
    const strain = ease((distance - .84)/.69) * (1 - release);
    for (let i=0; i<=20; i++) {
      const u=i/20, bend=Math.sin(u*Math.PI*.61);
      const wave = .028*u*Math.sin(10*u-4.6*time);
      for (const k of [0,1]) {
        const j = i*2+k;
        positions.setXYZ(j, points[3*j]+.57*bend*strain+wave+.28*release*Math.sin(6*u),
          points[3*j+1]+.19*strain*bend+wave+.26*release*u,
          points[3*j+2]*(1-release*.90)-.084*strain*bend);
      }
    }
    positions.needsUpdate=true;
    geometry.computeVertexNormals();
  };
  return ribbon;
}

function turtle(parent, index) {
  const body = pieces(parent);
  body.oval('#d88f42',0,.249,0,.419,.145,.488,0,0,0,28);
  body.oval('#ffcc78',0,.219,0,.401,.117,.47,0,0,0,28);
  carapace(body);
  body.oval('#7d9e52',0,.23,-.496,.058,.055,.151,.26);
  body.oval('#a0bc58',0,.394,.424,.138,.193,.16,.84);
  body.build();
  const head = joint(parent,0,.571,.591);
  parent.userData.reactionAnchor=head;
  const face=pieces(head);
  face.oval('#a4c85e',0,0,0,.291,.274,.283,0,0,0,32);
  face.oval('#dfdf86',0,-.079,.119,.248,.154,.211,0,0,0,28);
  const blink = beadEyes(head,false);
  for(const side of [-1,1]) {
    face.oval('#f2946e',side*.213,-.036,.187,.064,.032,.042,0,side*.64);
    face.oval('#805637',side*.042,-.023,.319,.009,.013,.009);
    for(let j=0;j<3;++j) {
      const x=side*(.204+j*.023);
      face.oval('#fee897',x,-.035+(j%2)*.012,.232-j*.018,.008,.008,.008);
    }
  }
  for(const [x,z,r] of [[-.055,.055,.032],[.012,.08,.023],[.066,.027,.028],[-.089,-.016,.021],[.007,-.028,.039]]) {
    face.oval('#8bb244',x,.274*Math.sqrt(1-(x/.29)**2-(z/.28)**2),z,r,.006,r*.96,.1,0,-x*3);
  }
  face.line('#713a24',[[-.12,-.079,.301],[-.078,-.109,.317],[0,-.13,.321],[.078,-.109,.317],[.12,-.079,.301]],.008);
  face.build();
  // The curved smile sits on a rounded chin. Open a small paper mouth under
  // that curve rather than stretching the whole head during a reply.
  const mouth=joint(head,0,-.106,.317);
  const lips=pieces(mouth);
  lips.oval('#6e2e2a',0,-.023,0,.091,.047,.014,.21,0,0,20);
  lips.oval('#f49071',0,-.044,.009,.056,.022,.008,.24,0,0,16);
  lips.build();
  const feet=[];
  for(const side of [-1,1])for(const end of [-1,1]) {
    const foot=joint(parent,side*.226,.2,end*.258);
    const shoe=pieces(foot);
    shoe.oval('#749042',side*.006,-.013,-.016,.143,.132,.135,0,0,0,14);
    shoe.oval('#80a849',side*.058,-.061,0,.143,.148,.176,0,side*end*.43,0,18);
    for(const k of [-1,0,1]) {
      shoe.oval('#ffdc8c',side*.091+k*.044,-.144,.137,.023,.027,.046,-.21);
      shoe.oval('#abcc5e',side*.183,-.04-Math.abs(k)*.02,k*.058,.013,.02,.019);
    }
    shoe.build();
    foot.userData.sole=side;
    feet.push({foot,phase:side*end,end,side});
  }
  // Yaw first so banking only lifts the appropriate pair of feet.
  if (index!==undefined) parent.rotation.order='YXZ';
  return (t,moving,distance=t*.32)=>{
    const winning=index===5?ease((t-3.77)/.93):0;
    const greet=index===6?ease((t-1.6)/.76)*(1-ease((t-4.81)/.68)):0;
    const walk=moving ? ease(t/.38)*(1-ease((t-4.77)/.53)) : 0;
    // Advance the foot cycle by distance, not seconds. When the body slows
    // down at the line the planted diagonal pair stays in place on the road.
    const pace = .367;
    const cycle = distance / pace;
    const phaseAngle = cycle * 2*Math.PI;
    const rock = Math.sin(phaseAngle)*walk;
    const bob = .011 * walk * (1-Math.cos(2*phaseAngle));
    const roll = rock*.046;
    const pitch = .023 * Math.cos(phaseAngle*2) * walk;
    parent.rotation.z = roll;
    parent.rotation.x = pitch;
    if (index !== undefined) parent.position.y=.022 + bob;
    const reply=index===1 ? ease((t-2.45)/.63)*(1-ease((t-6.31)/.61)) : 0;
    const peek=index===4 ? ease((t-1.4)/.86)*(1-ease((t-3.52)/.66)) : 0;
    const strain=walk*(1-peek)*(1-winning);
    const talk = reply+greet;
    const nod=talk*(.5-.5*Math.cos(t*7.06));
    const delight=winning+greet;
    blink(t, -.75*peek-.49*talk+.27*strain, .49*reply-.44*strain,
      .45*talk+.78*winning-.53*strain, .94*peek*ease((t-2.92)/.08)*(1-ease((t-3.05)/.11)), index===6&&t>2.18&&t<2.62);
    mouth.scale.y=.01+.48*delight+talk*(.27+.35*nod);
    mouth.visible=mouth.scale.y>.11;
    mouth.rotation.x=.18;
    head.rotation.set(-.26-.16*winning+.043*Math.sin(3.7*t)-pitch-.17*reply+.11*nod+.084*strain,
      .105*Math.sin(1.61*t)-.10*walk+.87*peek-.18*talk,-.085+.06*Math.sin(t*2.16)-roll+.23*peek-.14*reply);
    head.position.y=.565+walk*.018*Math.cos(phaseAngle)+.034*winning+.054*reply-.037*peek;
    head.position.z=.591+.021*rock+.04*talk;
    for(const {foot,phase,end,side} of feet) {
      const wave=end>0&&side<0?greet:0;
      const q=(cycle+(phase>0 ? .5 : 0))%1;
      const swing=Math.min(q/.42,1);
      const lift=Math.sin(Math.PI*swing)**2*walk;
      const advance=(ease(swing)-q-.29)*pace*walk/parent.scale.x;
      foot.rotation.x=lift*.47*Math.cos(swing*Math.PI)-.75*wave-pitch;
      foot.rotation.z=-.55*wave-roll;
      const x=side*(.226+.048*wave)+advance*Math.cos(parent.rotation.y);
      const z=end*.258+advance*Math.sin(parent.rotation.y)+.129*wave;
      foot.position.set(x,.199+.077*lift+wave*(.107+.034*Math.sin(t*11)) -
        (index===undefined ? 0 : bob/parent.scale.y) - roll*x + pitch*z, z);
    }
  };
}

// Each primary is a curved, tapered paper vane. The lighter keel is an
// integral part of the mesh so it never floats above the folded wing.
function feather(batch, side, tint, base, length, breadth, sweep, bow) {
  const row = 10, edge = 8, vertices=[], indices=[];
  for(let i=0;i<=row;i++) {
    const t=i/row;
    const swell=Math.max(.017,Math.sin(t*Math.PI)**.68);
    for(let j=0;j<=edge;j++) {
      const a=j/edge*Math.PI*2;
      const u=Math.cos(a);
      const rib=Math.sin(a)*swell;
      const x=side*(.032*bow*Math.sin(t*Math.PI)+.024*rib);
      const y=length*t*sweep+u*breadth*swell*(1-.15*t);
      vertices.push(x,y,-length*t);
      if(i<row&&j<edge) {
        const p=i*(edge+1)+j, q=p+edge+1;
        if(side<0) indices.push(p,q,p+1,p+1,q,q+1);
        else indices.push(p,p+1,q,p+1,q+1,q);
      }
    }
  }
  const shape=surface(vertices,indices);
  batch.add(shape,tint,...base);
  const [x,y,z]=base;
  const spines=[.14,.35,.61,.84].map(t=>[
    x+side*(.032*bow*Math.sin(t*Math.PI)+.024*Math.sin(t*Math.PI)**.68),
    y+t*sweep*length,z-length*t]);
  batch.line(new THREE.Color(tint).multiplyScalar(1.57),spines,.0034);
}

function sculptBeak(beak) {
  const maxilla=pieces(beak);
  const jaw=joint(beak,0,-.025,.008);
  const mandible=pieces(jaw);
  for(const upper of [true,false]) {
    const points=[],indices=[];
    const size=upper ? .321 : .285;
    const n=16;
    for(let j=0;j<=10;j++) {
      const t=j/10;
      const radius=(1-t**1.49)**.71*.144+.003;
      const edge=-.016-.053*t**2.8;
      for(let k=0;k<=n;k++) {
        const a=k/n*Math.PI*2;
        const arc=Math.sin(a);
        const x=radius*Math.cos(a)*(upper?1:.85);
        const y=edge+(upper ? .013 : -.007)+arc*radius*(upper?(arc>0 ? .68 : .09):(arc>0 ? .07 : .32));
        points.push(x,y,t*size-.012);
        if(j<10&&k<n) {
          const i=j*(n+1)+k, q=i+n+1;
          indices.push(i,i+1,q,i+1,q+1,q);
        }
      }
    }
    (upper?maxilla:mandible).add(surface(points,indices),upper?'#c3813e':'#9f582c',0,0,0);
  }
  maxilla.line('#f1ad59',[[0,.096,.011],[0,.08,.099],[0,.044,.175],[0,-.014,.267]],.006);
  maxilla.oval('#401d23',0,-.022,.094,.108,.012,.164,.094);
  for(const side of [-1,1]) maxilla.oval('#764224',side*.072,.074,.051,.012,.008,.024,.12,0,side*-.55);
  mandible.oval('#e37b60',0,-.016,.098,.072,.012,.097,.22);
  maxilla.build(); mandible.build();
  return jaw;
}

function crow(parent, objects) {
  const torso=pieces(parent);
  torso.oval('#232f4c',0,.495,0,.309,.36,.397,-.41,0,0,26);
  torso.oval('#414f6c',0,.47,.176,.251,.279,.238,-.41,0,0,22);
  for(let i=-3;i<=3;++i) {
    torso.oval(i%2?'#303e67':'#242e48',i*.049,.488,-.423,
      .069,.034,.39-Math.abs(i)*.029,.19,-i*.113);
  }
  // Tiny overlapping cobalt chest feathers follow the curvature of the crop.
  for(let i=0;i<4;i++) for(let j=-2;j<=2;j++) {
    const y=.347+i*.072;
    const x=.077*(j+(i%2 ? .26 : -.26));
    const z=.176+.242*Math.sqrt(Math.max(0,1-(x/.255)**2-((y-.47)/.28)**2));
    torso.oval(['#677993','#586b89','#435574','#4e6484'][i],x,y,z,
      .034,.064,.012,(y-.47)*-2.6,x*3.3,-x*1.2,8);
  }
  const wings=[], legs=[];
  for(const side of [-1,1]) {
    const foot=joint(parent,side*.123,.257,0);
    const toes=pieces(foot);
    toes.line('#6d4637',[[0,0,0],[0,-.079,-.002],[0,-.155,-.043],[0,-.223,.003]],.025);
    for(let k=-1;k<=1;k++) {
      toes.line('#9d623c',[[0,-.223,0],[k*.045,-.219,.085],[k*.074,-.233,.142]],.019);
      toes.line('#664334',[[k*.074,-.233,.142],[k*.08,-.235,.156],[k*.084,-.248,.169]],.011);
    }
    toes.oval('#6b4639',0,-.23,-.053,.026,.023,.077);
    toes.build();
    legs.push(foot);
    const wing=joint(parent,side*.234,.676,.115);
    const feathers=pieces(wing);
    feathers.oval('#273453',side*.047,-.161,-.129,.093,.2,.335,-.36,0,0,20);
    const primaries=['#637790','#4c6990','#435d84','#384c75','#323e64','#273458','#202b49'];
    for(let i=0;i<7;i++) {
      feather(feathers,side,primaries[i],[side*(.109-.003*i),-.064-.034*i,-.066+.017*i],
        .585-i*.047,.072,-.03-i*.108,1);
    }
    for(let i=0;i<6;i++) {
      feather(feathers,side,['#526f94','#48577d','#3c5074'][i%3],
        [side*(.128-.003*i),-.043-.035*i,.049+.016*i],.394-i*.034,.065,-.157-i*.127,1.25);
    }
    for(let i=0;i<5;i++) {
      feather(feathers,side,['#465c85','#536d8e','#52688d'][i%3],
        [side*(.13-.004*i),-.044-.031*i,.105+.007*i],.23-i*.022,.057,-.245-i*.135,1.26);
    }
    feathers.build();
    wings.push([side,wing]);
  }
  torso.build();
  const head=joint(parent,0,.832,.159);
  parent.userData.reactionAnchor=head;
  const face=pieces(head);
  face.oval('#344668',0,0,0,.349,.343,.358,0,0,0,32);
  for(let j=-2;j<=2;j++) {
    face.oval(j%2?'#445471':'#343e60',j*.053,.307-.009*Math.abs(j),-.092,
      .057,.043,.178-Math.abs(j)*.019,.51-Math.abs(j)*.067,-j*.28);
  }
  // Rounded, layered crown feathers catch the light as the bird leans in.
  for(const side of [-1,1]) for(let i=0;i<5;i++) {
    const a=.57+.143*i;
    const y=.27-.027*i;
    const r=.354*Math.sqrt(1-(y/.348)**2);
    face.oval(i%2?'#425879':'#4c6480',side*r*Math.sin(a),y,r*Math.cos(a),
      .029,.052,.009,-Math.asin(y/.348),side*a,0,12);
  }
  const blink=beadEyes(head,true);
  for(const side of [-1,1]) {
    face.oval('#d98a78',side*.265,-.059,.219,.062,.027,.03,0,side*.782);
    for(let i=0;i<4;i++) {
      const angle=.119*i+.974;
      face.oval('#3c4a6c',side*.34*Math.sin(angle),-.107-.011*(i%2),.34*Math.cos(angle),
        .052,.025,.022,.19,side*angle,side*.18);
    }
  }
  face.build();
  const beak=joint(head,0,-.042,.285,'beak',objects);
  const jaw=sculptBeak(beak);
  const touch=new THREE.Mesh(new THREE.SphereGeometry(1,10,8),new THREE.MeshBasicMaterial({visible:false}));
  touch.position.set(0,-.021,.175);
  touch.scale.set(.185,.159,.235);
  beak.add(touch);
  return {head,beak,animate(t,flight,dip,gape,phase,gesture) {
    const { curious, swallow, relief, look, shut } = gesture;
    const lean = ease(dip/.8);
    blink(t,look,.67*relief-.63*lean-.53*curious,.82*curious+.63*relief-.28*lean,shut);
    head.rotation.y = .225*look;
    head.rotation.x=dip-.26*swallow+.039*Math.sin(t*4.06);
    head.rotation.z=.51*curious-.09*Math.sin(t*2.17)-.49*lean-.14*flight+.24*relief;
    head.position.z=.159+.152*lean-.043*swallow;
    head.position.y=.832-.092*lean+.049*swallow;
    jaw.rotation.x=.02+gape;
    const beat=t*12.23+.13*Math.sin(3*t)+phase;
    for(const [side,wing] of wings) {
      wing.rotation.order='ZXY';
      wing.position.z=.102-.153*flight;
      wing.rotation.x=-.063-flight*(.835+.118*Math.cos(beat));
      wing.rotation.y=side*(.063+.125*flight*Math.cos(beat));
      wing.rotation.z=side*(.113+.038*Math.sin(3.43*t)+flight*(1.64+.734*Math.sin(beat)));
    }
    for(const foot of legs) foot.rotation.x=.947*flight;
  }};
}
function flag(parent, finish) {
  const post = pieces(parent);
  post.cylinder('#936340', 0,.67,0,.027,.039,1.34);
  post.oval('#ffcf60',0,1.375,0,.068,.083,.068,0,0,0,18);
  post.cylinder('#a56e37',0,.057,0,.107,.156,.112);
  for(const [radius,y] of [[.129,.037],[.098,.09],[.04,.94],[.04,1.255],[.043,1.316]])
    post.band('#f7c361',radius,.012,0,y,0);
  for(let j=0;j<8;j++) {
    post.add(new THREE.BoxGeometry(.109,.014,.192),j%2 ? finish?'#414054':'#b63623' : '#ffefcd',0,.009,.21+j*.192);
  }
  post.build();
  // Waving cloth sections share a continuous edge. A narrow bias binding
  // frames the checks and the rippling edge follows the breeze.
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=240;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=finish?'#364359':'#c6402e';ctx.fillRect(0,0,384,240);
  ctx.fillStyle=finish?'#fff9e4':'#ffb34e';
  for(let i=0;i<6;i++)for(let j=0;j<4;j++)if((i+j)%2===0)ctx.fillRect(i*64,j*60,64,60);
  ctx.strokeStyle='#dc9039';ctx.lineWidth=12;ctx.strokeRect(0,0,384,240);
  ctx.strokeStyle='#ffe8b3';ctx.lineWidth=3;ctx.setLineDash([5,4]);ctx.strokeRect(4,4,376,232);
  for(let x=0;x<384;x+=3){ctx.fillStyle='#fff2ca18';ctx.fillRect(x,0,1,240);}
  const print=new THREE.CanvasTexture(canvas);print.colorSpace=THREE.SRGBColorSpace;
  const cloth=new THREE.PlaneGeometry(.704,.427,24,5);
  const flag=new THREE.Mesh(cloth,new THREE.MeshStandardMaterial({map:print,side:THREE.DoubleSide,roughness:1}));
  flag.castShadow=true;parent.add(flag);
  const {position,uv}=cloth.attributes;
  parent.userData.flutter=time=>{
    for(let i=0;i<position.count;i++) {
      const u=uv.getX(i), v=uv.getY(i), phase=8.32*u-3.55*time+v*.54;
      position.setXYZ(i,.029+u*.657+.015*u*Math.sin(phase),
        .891+.394*v+.056*u*Math.sin(phase*.71), (.032+.061*u)*Math.sin(phase));
    }
    position.needsUpdate=true;
    cloth.computeVertexNormals();
  };
  parent.userData.flutter(0);
}

// The little spectators' pennants are strung along the back, away from
// the runners' faces. Each pennant is a shallow double fold.
function bunting(parent) {
  const decoration=pieces(parent);
  const at=t=>[-.85+1.7*t,.61-.21*Math.sin(Math.PI*t),-.04+.067*Math.sin(3.14*t)];
  decoration.line('#a48a4e', Array.from({length:9},(_,i)=>at(i/8)),.009);
  for(const side of [-1,1]) {
    decoration.cylinder('#8c6537',side*.85,.332,-.044,.016,.021,.65,0,0,0,8);
    decoration.oval('#f7cb6e',side*.85,.67,-.044,.036,.047,.036);
  }
  for(let i=0;i<8;i++) {
    const t=(i+.5)/8;
    const [x,y,z]=at(t);
    const flap=surface([...at(t-.052),...at(t+.052),x,y+.008,z+.012,x+.029,y-.147,z+.042],[0,3,2,2,3,1]);
    decoration.add(flap,['#bb3429','#ffdc72','#589995','#fff6ce'][i%4],0,0,0);
  }
  decoration.build();
}

function canopy(sheet,x,y,z,r,hue,rand) {
  const shape = new THREE.SphereGeometry(1,23,16);
  const pos = shape.attributes.position;
  for(let i=0;i<pos.count;i++) {
    const u=pos.getX(i),v=pos.getY(i),w=pos.getZ(i);
    const f=r*(.95+.062*Math.sin(6*u)*Math.cos(7*w)+.05*Math.cos(5*v));
    pos.setXYZ(i,u*f,v*f*.74,w*f*.68);
  }
  shape.computeVertexNormals();
  sheet.add(shape,hue,x,y,z);
  const colors=['#527e38','#699548','#8bb443','#c4cc55','#b2c957','#81a643'];
  for(let i=0;i<50;i++) {
    const a=i*2.399963;
    const spread=Math.sqrt((i+.5)/50);
    const u=spread*Math.cos(a),v=spread*Math.sin(a);
    const w=Math.sqrt(1-spread*spread);
    const size=r*(.133+rand()*.11);
    const color=colors[Math.floor(rand()*4+(v>.15?2:0))];
    sheet.oval(color,x+r*u*.94,y+r*v*.72,z+r*w*.694,size*.56,size,size*.38,
      -v*.63,u*.41,u*1.23+.77*rand(),7);
  }
  for(let i=0;i<3;i++) {
    const u=(rand()-.5)*1.23,v=(rand()-.6)*.88;
    const cx=x+r*u,cy=y+r*v*.68,cz=z+r*(.11+.68*Math.sqrt(1-u*u-v*v));
    sheet.oval('#eb6c3d',cx,cy,cz,.058,.055,.057);
    sheet.oval('#ffbd71',cx-.017,cy+.024,cz+.043,.014,.014,.009);
    sheet.oval('#406638',cx+.015,cy+.057,cz,.024,.05,.015,.23,0,-1.13);
  }
}

function racingLane(road, side) {
  const paper=document.createElement('canvas');
  paper.width=640;paper.height=400;
  const c=paper.getContext('2d');
  const wash=c.createLinearGradient(0,0,0,400);
  for(const [stop,hue] of [[0,'#b68b50'],[.16,'#dab36e'],[.43,'#eac283'],[.5,'#cca466'],[.57,'#dab36e'],[.77,'#ebc88b'],[1,'#b6844f']])wash.addColorStop(stop,hue);
  c.fillStyle=wash;c.fillRect(0,0,640,400);
  let seed=side*694934;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<4500;i++){
    const x=rand()*640,y=rand()*400;
    c.fillStyle=['#ffefb058','#c4884a6d','#9a684033','#ffe4b66b'][i%4];
    c.fillRect(x,y,rand()**3*13+1,rand()*2+.4);
  }
  for(const edge of [26,374]){
    c.strokeStyle='#ffedbe';c.lineWidth=5;
    c.beginPath();c.moveTo(0,edge);c.bezierCurveTo(211,edge-8,416,edge+6,640,edge);c.stroke();
    c.setLineDash([7,6]); c.lineWidth=2;
    c.beginPath();c.moveTo(0,edge+9);c.bezierCurveTo(211,edge+1,416,edge+15,640,edge+9);c.stroke();c.setLineDash([]);
  }
  c.fillStyle='#fff3ce';
  for(let k=0;k<7;k++) {
    c.beginPath(); c.moveTo(k*91+21,196);c.lineTo(k*91+60,196);
    c.lineTo(k*91+69,200);c.lineTo(k*91+60,204);c.lineTo(k*91+21,204);c.fill();
  }
  const map=new THREE.CanvasTexture(paper);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
  const face=new THREE.ShapeGeometry(road,12);
  const {position,uv}=face.attributes;
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/2.36+.5,position.getY(i)/1.58+.5);
  const sheet=new THREE.Mesh(face.rotateX(-Math.PI/2),new THREE.MeshStandardMaterial({map,roughness:.97}));
  sheet.receiveShadow=true;
  return sheet;
}

function sunburst(parent) {
  const sheet = pieces(parent);
  sheet.cylinder('#f89a42', 0, 0, 0, .31, .312, .081, Math.PI / 2, 0, 0, 36);
  sheet.cylinder('#ffd052', 0, 0, .04, .258, .258, .016, Math.PI / 2, 0, 0, 36);
  for (let i = 0; i < 16; ++i) {
    const a = i * Math.PI / 8;
    sheet.cylinder(i % 2 ? '#ffc759' : '#fb9843', Math.cos(a) * .395, Math.sin(a) * .395, 0, .008, .046, i % 2 ? .121 : .192, 0, 0, a - Math.PI / 2, 5);
  }
  sheet.build();
}

// A narrow painted band on the foot and blown-glass highlights live in
// lathe UV space. The middle is translucent so the stones are always visible.
function pottery() {
  const layer=document.createElement('canvas');
  layer.width=768;layer.height=384;
  const c=layer.getContext('2d');
  const wash=c.createLinearGradient(0,0,0,384);
  for(const [t,hue] of [[0,'#418778f0'],[.25,'#9adaba62'],[.46,'#cdfce440'],[.76,'#338f8e38'],[.94,'#408584cc'],[1,'#265972f4']])
    wash.addColorStop(t,hue);
  c.fillStyle=wash;c.fillRect(0,0,768,384);
  for(let i=0;i<12;i++) {
    c.save();c.translate(32+i*64,316+(i%2)*10);
    c.fillStyle='#f5c463';c.beginPath();c.arc(0,0,4.6,0,Math.PI*2);c.fill();
    for(let j=0;j<5;j++){
      c.rotate(Math.PI*.4);
      c.fillStyle=i%2?'#fff9dc':'#ffdc79';
      c.beginPath();c.ellipse(0,10,3.7,6.4,0,0,2*Math.PI);c.fill();
    }
    c.fillStyle='#efcb7d';c.beginPath();c.ellipse(32,1,7,2.9,-.29,0,Math.PI*2);c.fill();
    c.restore();
  }
  c.fillStyle='#e7b653';c.fillRect(0,351,768,3);
  c.fillStyle='#fee0a0';c.fillRect(0,356,768,2);
  for(const [x,y,w,h] of [[670,202,8,60],[688,181,3,33],[81,166,5,43],[105,192,3,30],[653,273,4,13]]) {
    c.fillStyle='#fff7d99b';c.beginPath();c.ellipse(x,y,w,h,.041,0,Math.PI*2);c.fill();
  }
  const skin=new THREE.CanvasTexture(layer);
  skin.colorSpace=THREE.SRGBColorSpace;skin.anisotropy=4;
  return skin;
}

function movingWater(water) {
  const rings=10, slices=34;
  const geometry=new THREE.PlaneGeometry(1,1,slices,rings);
  const v=geometry.attributes.position;
  const colours=new Float32Array(v.count*3);
  const tone=new THREE.Color('#319fad'), light=new THREE.Color('#9bf0dd'), tint=new THREE.Color();
  for(let ring=0;ring<=rings;ring++) {
    const r=ring/rings;
    for(let j=0;j<=slices;j++) {
      const a=j/slices*2*Math.PI;
      const i=ring*(slices+1)+j;
      v.setXYZ(i, Math.cos(a)*r,0,Math.sin(a)*r);
      tint.copy(tone).lerp(light,.54+.32*r+.13*Math.sin(3*a));
      tint.toArray(colours,i*3);
    }
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colours,3));
  geometry.computeVertexNormals();
  const cap=new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors:true,transparent:true,opacity:.79,roughness:.16,depthWrite:false,side:THREE.DoubleSide,
  }));
  cap.renderOrder=2;water.add(cap);
  const ringsOfLight=[];
  for(let j=0;j<4;j++) {
    const arc=new THREE.Mesh(new THREE.TorusGeometry(1,j===0 ? .012 : .018,4,38,j===0?6.283:1.78+j*.57).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({color:'#e4fff5',depthWrite:false,transparent:true}));
    arc.renderOrder=3;arc.raycast=()=>{};cap.add(arc);ringsOfLight.push(arc);
  }
  const drops=new THREE.InstancedMesh(new THREE.SphereGeometry(1,8,6),
    new THREE.MeshStandardMaterial({color:'#a7edeb',roughness:.13}),7);
  drops.frustumCulled=false;drops.raycast=()=>{};water.add(drops);
  const object=new THREE.Object3D();
  function disturb(time,wave,splash) {
    const burst=splash>0&&splash<1 ? Math.sin(Math.PI*splash) : 0;
    for(let ring=0;ring<=rings;ring++) {
      const r=ring/rings;
      const phase = burst>0 ? splash*14 : time*8.2;
      const height=(1-r)*(.004+.025*burst)*Math.cos(r*13-phase);
      for(let j=0;j<=slices;j++)v.setY(ring*(slices+1)+j,height);
    }
    v.needsUpdate=true;geometry.computeVertexNormals();
    ringsOfLight.forEach((a,i)=>{
      a.position.y=.011;
      const radius=i===0 ? .978 : .14+i*.174+.14*wave;
      a.scale.set(radius,.72,radius);
      a.rotation.y=i*2.91+.22*time;
      a.material.opacity=i===0 ? .74 : .43+burst*.43;
    });
    drops.visible=burst>0;
    if(drops.visible) {
      for(let i=0;i<drops.count;i++) {
        const a=i*2.39, spread=cap.scale.x*(.16+.51*splash);
        const jump=cap.position.y>.99 ? .159 : .105;
        object.position.set(Math.cos(a)*spread,cap.position.y+4*splash*(1-splash)*(jump+i*.014),Math.sin(a)*spread);
        object.scale.set(.022*burst,.041*burst,.022*burst);
        object.rotation.z=.5*Math.sin(a);
        object.updateMatrix();drops.setMatrixAt(i,object.matrix);
      }
      drops.instanceMatrix.needsUpdate=true;
    }
  }
  return {cap,disturb};
}

const glassProfile = [[.29,.055],[.347,.074],[.378,.126],[.394,.22],[.403,.38],[.399,.54],[.384,.635],
  [.363,.694],[.335,.743],[.27,.804],[.223,.855],[.207,.90],[.20,1.018],[.209,1.07],[.222,1.095]];
function bottle(parent, objects) {
  const outline = glassProfile.map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.Mesh(new THREE.LatheGeometry(outline, 40),
    new THREE.MeshStandardMaterial({ map:pottery(), color: '#effffa', transparent: true, opacity: .94, roughness: .18,
      metalness: .16, depthWrite: false, side: THREE.DoubleSide }));
  // A ray through the submerged portion belongs to the water. The empty
  // shoulder, neck, rim and twine stay selectable as the bottle itself.
  const pickGlass = glass.raycast;
  const contact = new THREE.Vector3();
  const hits = [];
  glass.raycast = function (raycaster, out) {
    hits.length = 0;
    pickGlass.call(this, raycaster, hits);
    for (const hit of hits) {
      if (this.worldToLocal(contact.copy(hit.point)).y > cap.position.y) out.push(hit);
    }
  };
  const coords=glass.geometry.attributes;
  for(let i=0;i<coords.position.count;i++)coords.uv.setY(i,coords.position.getY(i)/1.10);
  glass.renderOrder = 4;
  parent.add(glass);
  const frame = pieces(parent);
  frame.band('#548f8e', .307, .036, 0, .064, 0);
  frame.band('#98c7bd', .347, .02, 0, .104, 0);
  frame.band('#78afab', .213, .037, 0, 1.093, 0);
  frame.band('#fff1c9', .216, .013, 0, 1.123, 0);
  frame.line('#438582', [[.20, .96, 0], [.43, 1.015, 0], [.57, .92, 0],
    [.548, .69, 0], [.379, .46, 0]], .045);
  frame.line('#8bbeba', [[.22, .982, .032], [.43, 1.03, .032], [.567, .90, .032],
    [.536, .69, .032], [.379, .46, .032]], .011);
  frame.band('#43817c', .207, .012, 0, .98, 0);
  for (let i = 0; i < 3; ++i) frame.band(i % 2 ? '#ab703e' : '#efc37e', .215, .014, 0, .937 + i * .021, 0);
  for (const angle of [-1.49, 1.49]) {
    frame.line('#7fbab7', glassProfile
      .map(([r, y]) => [Math.sin(angle) * r, y, Math.cos(angle) * r]), .006);
  }
  frame.build();
  const water = joint(parent, 0, 0, 0, 'water', objects);
  // Independent fluid meniscus and body, always constrained by the neck of the vessel.
  const column = new THREE.Mesh(new THREE.LatheGeometry(outline, 40),
    new THREE.MeshStandardMaterial({ color: '#289ebb', roughness: .31, transparent: true,
      opacity: .56, side: THREE.DoubleSide, depthWrite: false }));
  column.renderOrder = 1;
  const {cap,disturb}=movingWater(water);
  water.userData.reactionAnchor=cap;
  water.add(column);
  const positions = column.geometry.attributes.position;
  const original = positions.array.slice();
  let previous;
  return (level, wave, time, splash) => {
    if (level !== previous) {
      const j = glassProfile.findIndex(([, y]) => y >= level);
      const [r, y] = glassProfile[j], [r0, y0] = glassProfile[j - 1];
      const radius = r0 + (r - r0) * (level - y0) / (y - y0);
      cap.position.y = level;
      cap.scale.set(radius, 1, radius);
      for (let i = 0; i < positions.count; ++i) {
        const k = i * 3;
        const ratio = original[k + 1] > level ? radius / Math.hypot(original[k], original[k + 2]) : 1;
        positions.setXYZ(i, original[k] * ratio * .977, Math.min(level, original[k + 1]), original[k + 2] * ratio * .977);
      }
      positions.needsUpdate = true;
      column.geometry.computeBoundingSphere();
      previous = level;
    }
    disturb(time,wave,splash);
  };
}

function track(fold, index) {
  const location = index === 2 ? -1.88 : 1.21;
  let banner;
  if ([2, 5, 6].includes(index)) {
    const key = index === 2 ? 'start' : 'finish';
    banner = fold(location, -.77, key, body => flag(body, key === 'finish'), 0, .15);
  }
  // Parallel kerbs are folded from single strips, with a break over the spine.
  for (const side of [-1, 1]) {
    fold(side * 1.29, .19, null, body => {
      const sheet = pieces(body);
      const x0 = side < 0 ? -.043 : .043;
      const road = new THREE.Shape();
      road.moveTo(-1.156, -.68);
      road.quadraticCurveTo(-1.13, -.73, -.90, -.717);
      road.bezierCurveTo(-.62, -.79, .29, -.684, 1.129, -.742);
      road.quadraticCurveTo(1.21, 0, 1.135, .701);
      road.bezierCurveTo(.35, .781, -.63, .68, -1.15, .75);
      road.closePath();
      sheet.add(new THREE.ExtrudeGeometry(road, { depth: .010, bevelSegments: 1,
        bevelSize: .005, bevelThickness: .004, curveSegments: 12 }), '#d1a16a', x0, -.006, 0, -Math.PI / 2);
      const lane=racingLane(road,side);
      lane.position.set(x0,.011,0);
      body.add(lane);
      sheet.build();
    }, 0, .018);
  }
  return banner;
}

// Parent the expression controls around the existing pivots so the clip
// can continue to animate the rig without accumulating a rotation per frame.
function hareExpression(rabbit,index,asset) {
  const find=name=>rabbit.group.getObjectByName('Rabbit'+name);
  function pivot(name) {
    const bone=find(name);
    if (!bone) return new THREE.Group();
    const at=bone.position;
    const swivel=joint(bone.parent,at.x,at.y,at.z);
    joint(swivel,-at.x,-at.y,-at.z).add(bone);
    return swivel;
  }
  const head=pivot('Head'), ears=[pivot('EarL'),pivot('EarR')];
  const eyes=[pivot('EyeL'),pivot('EyeR')];
  const crossfade=index===3 || index===5;
  const action=name=>{
    const clip=asset?.animations?.find(item=>item.name===name||item.name.endsWith(' '+name));
    return clip && rabbit.mixer?.clipAction(clip);
  };
  const cheek = index===6 && find('Head') ? joint(find('Head')) : null;
  if(cheek) {
    const blush=pieces(cheek);
    for(const side of [-1,1]) {
      blush.oval('#f47d67',side*.077,.053,.113,.023,.011,.004,.19,side*.68,0,14);
    }
    blush.build();
  }
  const rest=crossfade && action('Rest'), awake=crossfade && action('Idle');
  let weight;
  return t=>{
    const sleep=index===3 ? ease((t-2.46)/1.17) : index===4 ? 1 : index===5 ? 1-ease((t-.23)/.81) : 0;
    if(rest && awake && (weight!==sleep || ((index===3||t===0) && !rest.isRunning()))) {
      weight=sleep;
      rest.play().setEffectiveWeight(sleep);
      awake.play().setEffectiveWeight(1-sleep);
      rabbit.mixer.update(0);
    }
    const tease=index===1 ? ease(t/.28)*(1-ease((t-1.97)/.5)) : 0;
    const glance=index===3 ? ease((t-.1)/.8)*(1-ease((t-1.94)/.67)) : 0;
    const sorry=index===6 ? ease((t-.13)/.84)*(1-ease((t-2.31)/.89)) : 0;
    const startled=index===5 ? ease((t-.75)/.32)*(1-ease((t-1.72)/.42)) : 0;
    const tired=index===5 ? ease((t-4.68)/.65) : sorry;
    if(cheek) cheek.visible = sorry>.11;
    const laugh=tease*Math.sin(t*10.56);
    const blink=1-ease(Math.abs((t%3.87)-1.69)/.129);
    const twitch = Math.sin(t*26)*Math.exp(-((t%3.9-1.89)**2)/.034);
    head.rotation.set(-.13*tease-.094*laugh+.23*tired-.23*startled,
      -.79*glance+.27*tease+.28*startled,.23*tease-.17*sorry+.133*glance);
    eyes.forEach((eye,i)=>{
      eye.scale.y=(1-.91*blink)*(1+.15*startled-.26*tired-.22*tease)*(1-.62*sleep);
      const side=i ? 1 : -1;
      ears[i].rotation.set(-.51*tired+.11*laugh+.27*startled+.075*sleep*twitch,
        0,side*(.49*tired-.15*startled+.06*twitch)+.24*glance);
    });
    return sleep;
  };
}

// The two clips have different contact points (feet and cheek). These
// offsets are the measured lower envelope of the deformed GLB at 5% steps.
const lieDownY=[.021,.021,.022,.018,.009,0,-.009,-.015,-.017,-.019,-.019,-.014,-.004,.010,.026,.029,.025,.016,.010,.007,.006];
const riseY=[.006,.007,.010,.016,.026,.032,.034,.014,-.003,-.015,-.021,-.022,-.020,-.017,-.011,-.002,.008,.017,.022,.021,.021];
function floorAt(t,table) {
  const u=THREE.MathUtils.clamp(t,0,1)*(table.length-1);
  const i=Math.min(table.length-2, Math.floor(u));
  return THREE.MathUtils.lerp(table[i],table[i+1],u-i);
}

// One folded leaf traces the gust over the sleeping animal's ears.
function passingLeaf(root,wake) {
  const card=joint(root);
  const leaf=pieces(card);
  const points=[[-.154,0,0],[-.064,.014,-.058],[.060,.016,-.047],[.15,0,0],[.042,.019,.061],[-.083,.01,.051],[0,.032,0]];
  for(let i=0;i<6;i++) {
    const triangle = [...points[i],...points[(i+1)%6],...points[6]];
    leaf.add(surface([...triangle,...triangle],[0,2,1,3,4,5]),
      ['#d98624','#ffbc3f','#e99818','#ffdb61','#ffd04b','#ffb531'][i],0,0,0);
  }
  leaf.line('#b15c2c',[[-.191,-.014,0],[-.148,.003,0],[0,.034,0],[.15,.003,0]],.005);
  leaf.build().raycast=()=>{};
  return time=>{
    const p=THREE.MathUtils.clamp((time-(wake?0:2.49))/(wake?1.62:2.88),0,1);
    card.visible=p>0 && p<1;
    if(!card.visible) return;
    const sway=Math.sin(p*9.4);
    card.position.set((wake?-.49:-.23)+.19*sway+.94*p,
      1.48*(1-p)**2+.055+.13*p*sway, -.44+1.30*p);
    card.rotation.set(.39*sway+.29,5*p,.57*Math.sin(14*p));
    card.scale.setScalar(Math.min(1,p*9,(1-p)*10));
  };
}

function stageRace({ fold, index, live, actors, instantiateActor, helpers, pin }) {
  const sleeping = index === 3 || index === 4;
  const racing = [2, 4, 5].includes(index);
  const random = helpers.randomSequence(8976);
  const banner = track(fold, index);
  const tape = index === 5 ? ribbonOnTrack(banner) : null;
  // A tree is a story target in its own right. The whole trunk and crown can be picked.
  const treeX = sleeping ? .83 : index < 3 ? 1.27 : -1.91;
  fold(treeX, -.83, 'tree', body => {
    helpers.orchard(body, 'weeds', random);
    body.scale.setScalar(.94);
    const crown = pieces(body);
    for (const [x, y, z, size, tint] of [
      [.07, 1.32, -.05, .50, '#568249'], [.48, 1.50, -.15, .57, '#80ab4f'],
      [.84, 1.34, -.085, .42, '#b1bc4c'], [-.16, 1.50, -.17, .325, '#a6c457'],
    ]) {
      canopy(crown,x,y,z,size,tint,random);
    }
    crown.build();
  }, treeX > 1 ? -.26 : -.18, .13);
  fold(treeX<0 ? .16 : -.17,-.91,null,bunting,0,.145);
  const rabbitX = [-1.19, -1.06, -1.44, 1.32, 1.36, -1.59, -.77, -.94][index];
  const turtleX = [1.11, .92, -1.41, -1.39, -.61, -.41, .79, .86][index];
  const rabbit = instantiateActor(actors.rabbit, sleeping ? 'Rest' : 'Idle', 'rabbit');
  const expression = hareExpression(rabbit, index, actors.rabbit);
  let hopping=false;
  const hopClip=actors.rabbit?.animations?.find(item=>item.name==='Hop'||item.name.endsWith(' Hop'));
  const rabbitRoot = fold(rabbitX, sleeping || index === 2 ? -.23 : .34, 'rabbit', body => {
    body.userData.reactionAnchor = rabbit.group.getObjectByName('RabbitHead') ?? rabbit.group.getObjectByName('Rabbit.Head') ?? rabbit.group;
    body.add(rabbit.group);
    rabbit.group.scale.setScalar(sleeping ? 2.09 : 2.24);
    rabbit.group.rotation.y = sleeping ? .14 : index === 2 ? 1.23 : .64;
  }, 0, .21);
  const leaf = index===3||index===5 ? passingLeaf(rabbitRoot,index===5) : null;
  live.push(rabbit);
  const tortoise = fold(turtleX, racing ? .67 : .41, 'turtle', () => {}, 0, .18);
  const shell = joint(tortoise);
  const step = turtle(shell, index);
  const ribbon = index === 5 || index === 6 ? winnerRibbon(shell) : null;
  const rabbitShadow = shadow(rabbitRoot, .51, .445, .023);
  // The rest clip rolls onto one side, shifting the body away from its root.
  if (sleeping) rabbitShadow.position.set(-.34, .019, .085);
  const shellShadow = shadow(tortoise, .678, .463, .014);
  // A thin second printing directly under each foot keeps a sense of
  // contact on mobile screens, even without the desktop depth pass.
  const contacts=shadow(tortoise,.17,.182,0);
  const pads=new THREE.InstancedMesh(contacts.geometry,contacts.material,4);
  pads.raycast=()=>{};
  contacts.removeFromParent();
  tortoise.add(pads);
  pads.frustumCulled=false;
  const stamp=new THREE.Object3D();
  const feet=shell.children.filter(x=>x.userData.sole);
  const ink=new THREE.Vector3();
  tortoise.userData.reactionAnchor = shell.userData.reactionAnchor;
  shell.rotation.y = racing || index === 3 ? 1.12 : -.77;
  shell.scale.setScalar(racing ? .93 : 1.01);
  pin.x = index === 2 ? 1.09 : index === 4 ? -.89 : index === 5 ? -.73 : -1.18;
  pin.z = 1.22;
  let elapsed = 0, storyTime = null;
  function pose(t) {
    const progress = ease(t / 5.3);
    const distance = [0, 0, .79, .51, 2.03, 1.92, 0, 0][index] * progress;
    banner?.userData.flutter?.(t);
    if (index === 2 || index === 5) {
      const chase = index===5;
      const start = chase ? 2.05 : .31;
      const period = chase ? .91 : .79;
      const cycles = THREE.MathUtils.clamp((t-start)/period,0,3);
      const phase = cycles%1;
      // Frames 6–28 of the skeletal clip are airborne. Keep the paws
      // planted while the knees compress on both sides of each hop.
      const air = THREE.MathUtils.clamp((phase*32-5.8)/22.2,0,1);
      const travel = THREE.MathUtils.lerp(air, ease(air), .29);
      const jump = (Math.floor(cycles) + travel)/3;
      const height = Math.sin(Math.PI*air);
      rabbitRoot.position.x = (chase ? 2.07 : 3.07) * jump;
      if (!chase) banner.rotation.z = .28 * Math.sin(t * 6.82) * (1 - ease(t / 2.34));
      else {
        const win = ease((t - 3.49) / .47);
        ribbon.visible = win > 0;
        ribbon.scale.setScalar(win);
        ribbon.rotation.x = -.12*Math.sin(Math.PI*win) + .024*Math.sin(t*4)*win;
        tape.visible = win < 1;
        if (tape.visible) tape.userData.pull(t,distance,win);
      }
      const inAir=cycles>0 && cycles<3;
      if(hopClip&&rabbit.mixer) {
        if(inAir!==hopping) rabbit.playClip(inAir?'Hop':'Idle');
        hopping=inAir;
        if(inAir) rabbit.mixer.setTime(hopClip.duration*phase);
        rabbit.group.position.y=.013;
      } else rabbit.group.position.y=.021+.29*height;
      if(chase) rabbit.group.rotation.y=.64+.61*ease((t-1.58)/.62)*(1-ease((t-4.47)/.76));
      rabbitShadow.material.opacity=.93-.60*height;
      rabbitShadow.scale.setScalar(1+.17*height);
    }
    const sleep = expression(t);
    leaf?.(t);
    if (sleeping || index===5) {
      // Anchor the resting cheek at the height of the printed road.
      const breath = Math.sin(t*3.2);
      rabbit.group.rotation.z = sleep*(-.012 + .013*breath);
      const sole = .021+(.006-.021)*sleep;
      const underside = index===3 ? floorAt((t-2.46)/1.17,lieDownY) :
        index===5 ? floorAt((t-.23)/.81,riseY) : .006;
      rabbit.group.position.y = sole + .32*rabbit.group.rotation.z + .013-underside;
      rabbit.group.scale.y = (sleeping ? 2.09 : 2.24)*(1+.032*breath*sleep);
      if (sleeping) rabbit.group.rotation.y = .86-.61*sleep;
      rabbitShadow.position.x = -.34*sleep;
      rabbitShadow.position.z = .085*sleep;
      if (sleep>0) rabbitShadow.material.opacity=.89+.037*breath;
    }
    if (!sleeping && index!==5 && index!==2) rabbit.group.position.y=.013;
    shell.position.x = distance;
    shell.position.y = .022;
    shellShadow.position.x = shell.position.x;
    if(index===5) shell.rotation.y=1.12-.79*ease((t-4.17)/1.12);
    if(index===6) {
      rabbit.group.position.x=.225*ease((t-1.19)/1.15);
      rabbitShadow.position.x=rabbit.group.position.x;
      shell.position.x=-.136*ease((t-1.64)/.85);
      shellShadow.position.x=shell.position.x;
    }
    step(t, (racing || index === 3) && t < 5.3, distance);
    shell.updateMatrix();
    for (let i=0; i<feet.length; i++) {
      const foot=feet[i];
      ink.set(.058*foot.userData.sole,-.061,0).applyQuaternion(foot.quaternion)
        .add(foot.position).applyMatrix4(shell.matrix);
      stamp.position.set(ink.x,.015,ink.z);
      const away=ease((ink.y-.16)/.117);
      stamp.scale.setScalar(1.1-.97*away);
      stamp.updateMatrix();
      pads.setMatrixAt(i,stamp.matrix);
    }
    pads.instanceMatrix.needsUpdate=true;
  }
  live.push({ group: shell,
    resetMotion(reduced) {
      // A stopped replay must not retain a half-blended nap or a hop.
      if (rabbit.action && (index===2 || index===3 || index===5)) {
        hopping=false;
        rabbit.mixer.stopAllAction();
        rabbit.action.reset().setEffectiveWeight(1).play();
        rabbit.mixer.update(0);
      }
      elapsed = reduced ? 5.4 : 0;
      pose(elapsed);
    },
    setStoryTime(next, reduced) { storyTime = next; this.resetMotion(reduced); },
    updateMotion(delta) {
      const t = storyTime ? storyTime() : elapsed + delta;
      if (t + .18 < elapsed) this.resetMotion(false);
      elapsed = t;
      pose(t);
    },
  });
}

function ease(v) {
  const u = Math.min(1, Math.max(0, v));
  return u * u * (3 - 2 * u);
}

function stones(parent, amount, radius, seed) {
  const sheet = pieces(parent);
  const colors = ['#be7952','#b6a689','#77778a','#416575','#cd8846','#659187','#886258'];
  for(let i=0;i<amount;i++) {
    const theta=i*2.411;
    const distance=Math.sqrt((i%8)/8)*radius;
    const size=(.78+seed()*.28)*(amount===1 ? .83 : 1);
    const x=distance*Math.sin(theta), y=.079 + Math.floor(i/8)*.127, z=distance*Math.cos(theta);
    const rock=new THREE.SphereGeometry(1,amount===1?18:12,amount===1?10:7);
    const p=rock.attributes.position;
    const pattern=seed()*6.28;
    for(let k=0;k<p.count;k++) {
      const u=p.getX(k),v=p.getY(k),w=p.getZ(k);
      const fac=size*(1+.092*Math.cos(u*4+pattern)*Math.sin(v*5+3*w)+.064*Math.cos(w*6+pattern));
      p.setXYZ(k,.125*u*fac,.088*(v+.117*u)*fac,.113*w*fac);
    }
    rock.computeVertexNormals();
    sheet.add(rock,amount===1?'#687ea0':colors[i%colors.length],x,y,z,0,seed()*3);
    for(let j=0;j<(amount===12?3:0);j++) {
      const d=(j-1)*.031;
      sheet.oval('#e4cc9c',x+d,y+size*(.086-d*d*2.9),z+Math.sin(j*3.41+i)*.021,.008,.005,.006,0,0,0,6);
    }
  }
  sheet.build();
}

// Brief light catches on the glazed shoulder, exactly where the bird looks.
function bottleGlint(vessel) {
  const flash=joint(vessel,-.27,.719,.172);
  const cut=pieces(flash);
  for (const a of [0, Math.PI/2]) cut.oval('#fffbca',0,0,0,.021,.168,.018,0,0,a);
  cut.oval('#fff7b1',.121,.122,0,.036,.036,.031);
  const glint=cut.build();
  glint.castShadow=false;
  glint.raycast=()=>{};
  return time=>{
    const light=Math.max(0,1-Math.abs(time-1.37)/.43, .59-Math.abs(time-1.91)/.36);
    flash.visible=light>0;
    flash.scale.setScalar(ease(light));
    flash.rotation.z=.36*Math.sin(time*5);
  };
}

function stageCrow({ fold, index, live, objects, helpers, pin }) {
  const random = helpers.randomSequence(513);
  const pouring = index === 5 || index === 4;
  const drops = index === 4 ? 1 : 3;
  const drinking = index === 6;
  const searching = index === 1;
  const hovering = index === 3 || pouring || drinking;
  const bottleX = 1.07, bottleZ = .115;
  const scale = 1.21;
  let fill, peg, glint;
  const stored = [];
  if (!searching) {
    fold(bottleX, bottleZ, 'bottle', vessel => {
      vessel.scale.setScalar(scale);
      fill = bottle(vessel, objects);
      if(index===2) glint=bottleGlint(vessel);
      shadow(vessel, .56, .47, .006);
      for (let i = 0; i < (drinking || index === 7 ? 4 : pouring ? drops : 0); ++i) {
        const layer = joint(vessel, 0, .067 + i * .141, 0);
        layer.rotation.y=i*1.87;
        stones(layer, i===0?8:6, .256, random);
        stored.push(layer);
      }
    }, 0, .13);
  }
  if (searching) {
    fold(1.19, -.74, 'sun', body => {
      const disk = joint(body, 0, 1.22, .04);
      sunburst(disk);
      body.userData.reactionAnchor = disk;
      disk.scale.setScalar(1.23);
      disk.rotation.x = -.25;
    }, 0, .11);
  }
  if (index >= 4 || index === 0) {
    fold(-.37, .62, 'stone', pile => {
      pile.scale.setScalar(1.13);
      stones(pile, 12, .365, random);
      if (pouring) {
        peg = joint(pile);
        stones(peg, 1, 0, random);
      }
    }, 0, .25);
  }
  const body = fold(-1.17, .18, 'crow', () => {}, 0, .18);
  const bird = joint(body);
  const ground = shadow(body, .49, .42, .009);
  const { animate, head } = crow(bird, objects);
  body.userData.reactionAnchor = bird.userData.reactionAnchor;
  const birdSize = hovering ? 1.03 : 1.18;
  bird.scale.setScalar(birdSize);
  bird.rotation.y = hovering ? Math.PI / 2 : .88;
  pin.x = searching ? 1.12 : -1.16;
  pin.z = 1.12;
  let elapsed = 0, storyTime = null;
  // Solve the root position from a point on the posed bill. This keeps the
  // stone in the beak and the drinking tip on the meniscus as the head tilts.
  const bill = new THREE.Vector3();
  function pose(t) {
    let splash=-1, curious=0, swallow=0, relief=0, look=0, shut=0;
    glint?.(t);
    let tipX, tipY, tipZ, leave=0, liftOff=1, hold=0;
    let dip = -.12, flying = false, level = .423, wave = .5 + .42 * Math.sin(t * 3.3);
    if (searching) {
      flying = true;
      bird.position.set(-.49 + ease(t / 4.6) * 1.37, .52 + Math.sin(t * 3.7) * .10, 0);
      look=.86*Math.sin(t*2.15);
      dip = .22+.137*Math.sin(t*3.31);
    } else if (index===2) {
      const land=ease((t-.11)/1.22);
      const foldWing=ease((t-.95)/.58);
      const settle=Math.sin(Math.PI*ease((t-1.13)/.54));
      bird.position.set(-.46*(1-land),.012+.62*(1-land)-.018*settle,0);
      bird.rotation.y=.84+.35*ease((t-1.16)/.55);
      curious=ease((t-1.18)/.55)*(1-ease((t-2.84)/.77));
      look=.72*curious;
      dip=.18*settle-.21*curious+.09*Math.sin(2.53*t);
      liftOff=1-foldWing;
    } else if (index === 3 || drinking) {
      const bend = (.5 - .5 * Math.cos(t * 2.15)) ** 2.4;
      flying = true;
      if (drinking) {
        leave = ease((t - 4.61) / 2.31);
        const period=2*Math.PI/2.15;
        const first=period*.5, second=first+period;
        const sipTime=t<period ? t-first : t-second;
        const contact=ease((sipTime+.12)/.086)*(1-ease((sipTime-.135)/.13));
        const sip=ease((sipTime-.137)/.345)*(1-ease((sipTime-.56)/.41));
        swallow=sip*(1-leave);
        relief=leave;
        shut=.98*Math.max(contact,swallow);
        level=1.036-.011*ease((t-first+.07)/.31)-.011*ease((t-second+.07)/.31);
        splash=(sipTime+.092)/.456;
        wave=ease((sipTime+.11)/.43);
      }
      dip = (.065 + .881 * bend) * (1-leave);
      bird.rotation.y = 1.06 + .028 * bend;
      tipX = bottleX + .074 - .32 * (1-bend)**2;
      tipY = 1.61 + ((drinking ? level * scale - .017 : 1.241) - 1.61) * bend + swallow*.132;
      tipZ = bottleZ + .013;
    } else if (pouring) {
      // Pick up one pebble, carry it to the neck, release and let it sink.
      // All coordinates are in page units, so folded pages and the zoom camera agree.
      const elapsed = Math.max(0, t - (index === 4 ? 1.84 : .14));
      if(index===4) {
        curious=ease(t/.54)*(1-ease((t-1.26)/.62));
        look=-.79*curious;
      }
      const remaining = Math.min(drops - 1, Math.floor(elapsed / 2.8));
      const clock = elapsed - remaining * 2.8;
      const lift = ease((clock - .36) / .94);
      const back = ease((clock - 2.02) / .77);
      const forward = lift - back;
      liftOff=ease(forward/.21);
      const down = ease(clock / .36) - ease((clock - .37) / .65);
      dip = .347 + .70 * down - .13 * Math.sin(forward * Math.PI);
      bird.rotation.y = 1.07+.14*forward;
      tipX = -.37 + (bottleX + .37) * forward;
      tipZ = .62 + (bottleZ - .62) * forward;
      tipY = .49 - down * .173 + forward * 1.075 + Math.sin(forward * Math.PI) * .246;
      // The water is closer on every drop. Intersect the falling stone
      // with the current waterline, then brake and settle under the surface.
      const initial = .423 + remaining * .195;
      const release = 1.46;
      const airTime = Math.max(0,clock-release);
      const contactY = initial * scale + .077;
      const gravity = 12.8;
      const entry = Math.sqrt(2*(1.565-contactY)/gravity);
      const wet = airTime - entry;
      const floorY = scale * (.146+remaining*.141);
      const sink = Math.min(1, Math.max(0, wet/.364));
      const fallY = wet<0 ? 1.565-.5*gravity*airTime*airTime :
        THREE.MathUtils.lerp(contactY, floorY, 1-(1-sink)**2.15);
      const carried = clock < release;
      const x = carried ? tipX : bottleX + .06*sink;
      const y = carried ? (clock < .36 ? .317 : tipY) : fallY;
      const z = carried ? tipZ : bottleZ + .108*sink;
      peg.position.set((x+.37)/1.13,(y-.089)/1.13,(z-.62)/1.13);
      peg.rotation.y = Math.min(.83, airTime)*3.9;
      peg.visible = sink < 1;
      hold = ease((clock-.17)/.17) - ease((clock-1.41)/.126);
      level = initial + .195*ease(wet/.396);
      for (let i=0; i<stored.length; i++) {
        const layer=stored[i];
        layer.visible=i<remaining || (i===remaining && sink>.53);
        layer.scale.setScalar(i<remaining ? 1 : ease((sink-.53)/.47));
      }
      splash=wet/.49;
      wave = ease(wet/.55);
    } else {
      if (index === 7) level = .977;
      dip = .08 + .13 * Math.sin(t * 1.8);
      bird.position.y = .014 + .01 * Math.sin(t * 3.1);
    }
    const flight=flying ? 1 : (pouring || index===2) ? liftOff : 0;
    const gape=drinking ? .046+.035*Math.cos(t*4.3) : searching ? .16+.10*Math.sin(t*3.7) : .016+hold*.215;
    animate(t, flight, dip, gape+.105*curious+.142*relief, pouring ? Math.PI : 0,
      { curious, swallow, relief, look, shut });
    if (tipX !== undefined) {
      if (!pouring) head.position.z += .177*ease(dip/.92);
      bill.set(0, pouring ? -.149 : -.098, pouring ? .573 : .594)
        .applyQuaternion(head.quaternion).add(head.position);
      // The bill guides the neck first and only pulls the bird off the ground
      // after the feet push off. All offsets stay in the bird's local space.
      if (liftOff < 1) {
        const dy = ((tipY-.008)/birdSize-bill.y)*(1-liftOff);
        const dz = (.656-bill.z)*(1-liftOff);
        head.position.y += dy;
        head.position.z += dz;
        bill.y += dy;
        bill.z += dz;
      }
      bill.multiplyScalar(birdSize).applyQuaternion(bird.quaternion);
      bird.position.set(tipX+1.17,tipY,tipZ-.18).sub(bill);
      if (leave) {
        bird.rotation.y -= 1.8*ease((t-4.98)/1.15);
        bird.position.z -= .42*leave;
        bird.position.x+=leave*(-.16-bird.position.x);
        bird.position.y+=leave*(.93+Math.sin(t*3.4)*.064-bird.position.y);
      }
    }
    ground.position.x = bird.position.x;
    ground.position.z = bird.position.z;
    ground.material.opacity = 1 - Math.min(.75, bird.position.y);
    ground.scale.setScalar(1 + bird.position.y * .49);
    fill?.(level,wave,t,splash);
  }
  pose(0);
  live.push({ group: body,
    resetMotion(reduced) {
      // Choose distinct key poses: the first stone in the beak, then the
      // final splash at the raised water level, even with motion disabled.
      elapsed = reduced ? [1.45,1.45,1.58,1.25,2.734,7.75,1.53,1.45][index] : 0;
      pose(elapsed);
    },
    setStoryTime(next, reduced) { storyTime = next; this.resetMotion(reduced); },
    updateMotion(delta) {
      const t = storyTime ? storyTime() : elapsed + delta;
      if (t + .18 < elapsed) this.resetMotion(false);
      elapsed = t;
      pose(t);
    },
  });
}


// Only the crown of the cover art contains sky throughout. Paint a receding
// wooded ridge below it, leaving the moving paper actors as the only animals.
function paintedHorizon(ctx, width, height, art, race, index) {
  const top = race ? .287 : .327;
  ctx.drawImage(art, 0, 0, art.naturalWidth, art.naturalHeight * top, 0, 0, width, height);
  const warm = !race && index >= 5;
  const glaze = ctx.createLinearGradient(0, 0, 0, height);
  glaze.addColorStop(0, race ? '#86d5ca22' : warm ? '#fd895232' : '#6497bcab');
  glaze.addColorStop(.78, race ? '#ffef9d3a' : '#ffdf814d');
  ctx.fillStyle = glaze;
  ctx.fillRect(0, 0, width, height);
  if (race || warm) {
    ctx.fillStyle = '#ffefb2';
    ctx.beginPath();
    ctx.arc(width * (race ? .47 : .30), 136 - index * 5, 31, 0, Math.PI * 2);
    ctx.fill();
  }
  const hill = (offset, color, seed, amplitude) => {
    const heightAt = x => offset + amplitude * (Math.cos(seed + .011 * x) + .31 * Math.sin(.037 * x));
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 2) ctx.lineTo(x, heightAt(x) + 1.15 * Math.sin(x * 6.14));
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    return heightAt;
  };
  const offset = index * .271;
  hill(167, race ? '#8bb3a7' : '#bb9891', offset, 20);
  const line = hill(192, race ? '#799c78' : '#ae895f', offset + 1.8, 18);
  const foliage = race ? ['#729573', '#527d70', '#adc259'] : ['#526966', '#7d8050', '#65755a'];
  for (let i = 0; i < 67; i++) {
    const x = (i * 91.4) % width, y = line(x);
    const size = 18 + 11 * Math.sin(i * 3.67);
    ctx.fillStyle = foliage[i % 3];
    ctx.beginPath();
    ctx.ellipse(x, y + 2 - size * .35, size * (race ? .9 : .27), size, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!race) {
    for (let k = 0; k < 4; k++) {
      const x = 213 + k * 47 - index * 8, y = line(x) - 14;
      const elevation = k === 2 ? 41 : 12;
      ctx.fillStyle = '#f9dba1';
      ctx.fillRect(x, y - elevation, 41, elevation + 24);
      ctx.fillStyle = '#b9613d';
      ctx.beginPath();
      ctx.moveTo(x - 6, y - elevation + 2);
      ctx.lineTo(x + 19, y - elevation - 13);
      ctx.lineTo(x + 46, y - elevation + 2);
      ctx.fill();
      ctx.fillStyle = '#735544';
      for (let j = 0; j < 2; j++) ctx.fillRect(x + 11 + j * 15, y - elevation + 7, 5, 9);
    }
  }
  const foreground = hill(212, race ? '#adbb5d' : '#dca543', offset + 3.9, 13);
  for (let i = 0; i < 215; i++) {
    const x = i * 79.3 % width;
    ctx.fillStyle = i % 3 ? '#ffe3898c' : '#fff4d1bd';
    ctx.fillRect(x, foreground(x) + Math.abs(49 * Math.sin(i)), 2 + i % 13, 2);
  }
}

export function makeWoodlandStory(context) {
  const { page, index, group, image, landscape, fold, helpers } = context;
  const { illustrationPanel, meadowBank, mountainContour, scatteredField, randomSequence, cluster } = helpers;
  const race = page.storyId === 'race';
  const random = randomSequence(391 + index);
  const panorama = landscape ?? image;
  if (panorama) fold(0, -1.66, null, body => illustrationPanel(body, panorama, 4.97, 1.59, page.id,
    (ctx, w, h, art) => paintedHorizon(ctx, w, h, art, race, index)), 0, .062);
  for (const side of [-1, 1]) {
    const hill = side > 0 ? (race ? '#9fc565' : '#bb984f') : (race ? '#648861' : '#ad875c');
    fold(side * 1.24, -1.28, null, body => mountainContour(body, hill, 2.34, .54, side), side * .11, .1);
    scatteredField(group, race ? '#85ad6c' : '#d2ac68', side < 0, page.id, null);
    for (const [x, z, size, angle] of [[2.25, -.29, 1.26, -1.25], [1.85, 1.08, .93, -.35], [.59, -1.04, .96, .08]]) {
      fold(side * x, z, null, body => {
        meadowBank(body, race ? 'field' : 'cornflower', random);
        body.scale.setScalar(size);
      }, side * angle, .22);
    }
  }
  if (race) stageRace(context);
  else {
    if (index !== 1) fold(2.26, -.89, null, body => {
      helpers.orchard(body, 'harvest', random);
      body.scale.set(-.97, .93, .92);
    }, 0, .1);
    fold(-2.11, -.60, null, body => cluster(body, '#799251', 8, 1.51, .63), 0, .18);
    fold(2.03, -.61, null, body => cluster(body, '#9c8a43', 9, 1.74, .67), 0, .17);
    stageCrow(context);
  }
}


// Two small carved figures share the ledge with the reader's own souvenirs.
export function shelfRacers(parent, height) {
  const hare = joint(parent, -2.39, height, .12);
  const rabbit = pieces(hare);
  const fur = '#ffe7c2';
  rabbit.oval(fur, 0, .141, -.024, .119, .136, .11);
  rabbit.oval('#fff7e6', 0, .125, .044, .083, .095, .063);
  rabbit.oval('#fff7e6', -.105, .102, -.091, .056, .062, .057);
  rabbit.oval('#c74733', 0, .223, 0, .121, .035, .117);
  rabbit.oval('#de5233', -.092, .188, .089, .035, .064, .028, 0, 0, -.4);
  for (const side of [-1,1]) {
    rabbit.oval(fur, side * .075,.038,.05,.059,.038,.095,0,side*.22);
    rabbit.oval(fur, side * .11,.137,.048,.036,.074,.044,-.36,0,side*.2);
  }
  rabbit.build();
  const head = joint(hare, 0, .34, .018);
  const face = pieces(head);
  face.oval(fur, 0,0,0,.165,.144,.146,0,0,0,20);
  for (const side of [-1,1]) {
    const length = side === 1 ? .143 : .128;
    face.oval(fur, side * .077,.198,0,.046,length,.044,-.09,0,-side*.22);
    face.oval('#ed9585', side * .077,.20,.024,.025,length*.78,.021,-.09,0,-side*.22);
    face.oval('#372326',side*.071,.01,.123,.020,.024,.014,0,side*.55,0,16);
    face.oval('#fffbf2',side*.071-.003,.018,.136,.006,.007,.005);
    face.oval('#f49c87',side*.098,-.031,.108,.024,.012,.016);
    face.oval('#fff7ea',side*.024,-.042,.13,.035,.029,.019);
  }
  face.oval('#9b493f',0,-.026,.155,.018,.012,.01);
  face.build();
  const tortoise = joint(parent, 2.03, height, .10);
  tortoise.scale.setScalar(.47);
  const walk = turtle(tortoise);
  const hop = (arc, rock) => {
    hare.position.y = height + .155 * arc;
    hare.rotation.y = .36 + .47 * arc;
    head.rotation.z = -.10 + .28 * rock;
  };
  const nod = (arc, rock) => {
    tortoise.rotation.y = -.80 + .37 * arc;
    tortoise.position.x = 2.03 - .09 * arc;
    walk(arc + rock, arc > 0);
    tortoise.userData.reactionAnchor.rotation.x = .05 - .29 * arc;
  };
  hop(0, 0);
  nod(0, 0);
  return [['ornament-hare', {group: hare, pose: hop}], ['ornament-turtle', {group: tortoise, pose: nod}]];
}
