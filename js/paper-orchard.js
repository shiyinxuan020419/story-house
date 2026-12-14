import * as THREE from '../vendor/three-0.187.0/three.module.js';

// Folded leaves, flowers and branches share a sheet of vertex-coloured triangles.
// Each cluster pivots on its root when the page closes.
function cutPaper() {
  const vertices = [], dyes = [];
  const colour = new THREE.Color();
  function face(a, b, c, tint, light = 1) {
    vertices.push(...a, ...b, ...c);
    colour.set(tint).multiplyScalar(light);
    for (let i = 0; i < 3; ++i) dyes.push(colour.r, colour.g, colour.b);
  }
  function stem(a, b, r, s, tint) {
    const line = new THREE.Vector3().fromArray(b).sub(new THREE.Vector3().fromArray(a)).normalize();
    const u = new THREE.Vector3(0, 0, 1).cross(line).normalize();
    const v = line.cross(u);
    let oldA, oldB;
    for (let i = 0; i <= 6; i++) {
      const t = i * Math.PI / 3;
      const offset = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)).toArray();
      const start = a.map((x, k) => x + r * offset[k]);
      const end = b.map((x, k) => x + s * offset[k]);
      if (i) {
        face(oldA, start, end, tint);
        face(end, oldB, oldA, tint);
      }
      oldA = start;
      oldB = end;
    }
  }
  function leaf(origin, angle, length, width, tint, lift = .3, round = false) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const point = (u, v, z) => [origin[0] + length * u * cos - width * v * sin,
      origin[1] + length * u * sin + width * v * cos - (round ? 0 : length * .21 * u ** 3),
      origin[2] + length * (z + lift * u)];
    const tip = point(1, 0, round ? .18 : -.026);
    const mid = point(.52, 0, .127);
    for (const side of [-1, 1]) {
      const flank = point(round ? .48 : .34, side, -.008);
      const edge = point(round ? .87 : .69, side * (round ? .78 : .69), round ? .13 : .015 * side);
      const dye = side > 0 ? .84 : 1.06;
      face(origin, flank, mid, tint, dye * .8);
      face(mid, flank, edge, tint, dye);
      face(mid, edge, tip, tint, 1.19 * dye);
    }
  }
  function flower(center, radius, turn, tint) {
    for (let i = 0; i < 5; i++) leaf(center, i * Math.PI * .4 + turn, radius, radius * .41, tint, .32, true);
    const point = a => [center[0] + Math.cos(a) * radius * .295,
      center[1] + Math.sin(a) * radius * .295, center[2] + radius * .19];
    const top = [center[0], center[1], center[2] + radius * .44];
    for (let i = 0; i < 6; i++) face(point(i * Math.PI / 3), top, point((i + 1) * Math.PI / 3), '#f4af40');
  }
  function mount(parent) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(dyes, 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide, vertexColors: true, roughness: .94, flatShading: true,
    }));
    mesh.castShadow = mesh.receiveShadow = true;
    if (!parent.userData.hotspot) mesh.raycast = () => {};
    parent.add(mesh);
    return mesh;
  }
  return { face, stem, flower, leaf, mount };
}

// A twig is tucked below each rosette so the outer leaves still have
// a support when viewed from the side. The leaves fold along a curved vein.
function spray(sheet, start, azimuth, span, palette, random, count = 7, slender = false) {
  const { leaf, stem } = sheet;
  const end = [start[0] + Math.cos(azimuth) * span, start[1] + Math.sin(azimuth) * span, start[2] + span * .35];
  stem(start, end, span * .075, span * .022, palette[0]);
  for (let j = 0; j < count; j++) {
    const t = .13 + j / (count - 1) * .87;
    const point = start.map((v, i) => v + t * (end[i] - v));
    const spin = j === count - 1 ? .05 : (j % 2 ? 1 : -1) * (1.56 - t + random() * .4);
    const length = span * (.67 + random() * .58);
    const tint = palette[Math.floor((.49 * t + .51 * random()) * palette.length)];
    leaf(point, azimuth + spin, length, length * (slender ? .13 : .28), tint, random() * .88 - .26);
  }
}

const foliage = ['#365f41', '#558441', '#88ac43', '#b2c755', '#d3d960'];
const bronze = ['#914229', '#b95129', '#dc7026', '#f1aa31', '#ffcd58'];

export function orchard(parent, season, random) {
  const sheet = cutPaper();
  const { stem, flower, mount } = sheet;
  const autumn = season === 'harvest';
  const summer = season === 'weeds';
  const leaves = autumn ? bronze : foliage;
  const petals = ['#ff9587', '#ffd0ad', '#ed696e', '#fff3df'];
  function branch(path) {
    for (let i = 1; i < path.length; i++) {
      const [x, y, z, r] = path[i - 1], [u, v, w, s] = path[i];
      // Overlap the tapered ends at each bend. Cambium strips follow the trunk.
      const a = [x, y, z], b = [u, v, w];
      stem(a, [u, v + s * .55, w], r, s, i % 2 ? '#75412d' : '#81462c');
      if (s > .026) {
        for (let j = 0; j < 4; j++) {
          const theta = .48 + j * .72;
          const dx = Math.cos(theta), dz = Math.sin(theta);
          stem([x + dx * r * .88, y, z + dz * r * .88],
            [u + dx * s * .91, v, w + dz * s * .91], r * .15, s * .11, j % 2 ? '#a46b3e' : '#553322');
        }
      }
      if (s > .032) continue;
      const bearing = Math.atan2(v - y, u - x);
      const count = summer ? 2 : 4;
      for (let j = 0; j < count; j++) {
        const t = .16 + j * .84 / (count - 1);
        const origin = a.map((value, k) => value * (1 - t) + b[k] * t);
        const angle = bearing + (j % 2 ? 1 : -1) * (.56 + random() * .76);
        const tip = [origin[0] + Math.cos(angle) * .086, origin[1] + Math.sin(angle) * .086,
          origin[2] + (j % 3 ? .09 : -.098)];
        stem(origin, tip, .011, .005, '#7d452d');
        spray(sheet, tip, angle, .078 + random() * .045, leaves, random, 5);
        if (!summer && !autumn) {
          // A spray of pale petals at the front of the darker foliage.
          tip[2] += .022;
          const r = .048 + random() * .052;
          flower(tip, r, random(), petals[(random() * 4) | 0]);
          if (j % 2) flower([tip[0] - r * .67, tip[1] + r * .76, tip[2] + .023], r * .59, random(), '#ffb3a3');
        }
      }
    }
  }
  for (let k = 0; k < 6; k++) {
    const x = Math.sin(k * 1.047), z = Math.cos(k * 1.047);
    stem([0, .225, 0], [x * .135, .037, z * .127], .061, .052, '#75432d');
    stem([x * .135, .037, z * .127], [x * .275, .003, z * .232], .053, .009, '#75432d');
    spray(sheet, [x * .138, .005, z * .129], 1.52 + x, .084, foliage, random, 5, true);
  }
  branch([[0, 0, 0, .124], [.06, .41, .025, .089], [-.036, .81, .013, .071], [.12, 1.10, 0, .053],
    [.31, 1.25, .04, .043], [.60, 1.34, .06, .026], [.90, 1.49, .12, .008]]);
  branch([[.12, 1.10, 0, .041], [.094, 1.41, .04, .028], [.26, 1.58, .016, .006]]);
  branch([[-.036, .81, .013, .038], [.23, .90, .12, .026], [.46, 1.063, .14, .018], [.68, 1.08, .1, .006]]);
  branch([[-.036, .81, .013, .045], [-.16, 1.03, -.06, .023], [-.19, 1.32, -.1, .007]]);
  branch([[.60, 1.34, .06, .024], [.77, 1.29, .04, .018], [1.12, 1.33, .14, .004]]);
  branch([[.31, 1.25, .04, .024], [.40, 1.43, -.14, .017], [.59, 1.61, -.20, .004]]);
  branch([[-.16, 1.03, -.06, .025], [-.26, 1.13, .14, .016], [-.265, 1.36, .21, .004]]);
  if (parent.userData.hotspot === 'tree') {
    // Overlapping leafy fans wrap the front and sides of the summer canopy.
    for (const [x, y, z, radius] of [[.07, 1.32, -.05, .50], [.48, 1.50, -.15, .57],
        [.84, 1.34, -.085, .42], [-.16, 1.50, -.17, .325]]) {
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4;
        const d = Math.sqrt(i / 13);
        const start = [x + radius * Math.cos(a) * d, y + radius * Math.sin(a) * d * .78,
          z + radius * Math.sqrt(1 - d * d) * .67];
        spray(sheet, start, a + .75, .11 + random() * .057, foliage, random);
      }
    }
  }
  mount(parent);
}

// Small shelf fungi, a new shoot and mossy herbs on the broken tree.
export function stumpGrowth(parent, random) {
  const sheet = cutPaper();
  const { stem, face } = sheet;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 - .073;
    const at = (r, h, shift) => [.012 + Math.cos(a + shift) * r, h, Math.sin(a + shift) * r * .90];
    if (i <= 2) spray(sheet, at(.366, .019, .32), .44 + random() * 2.07, .072, foliage, random, 6);
  }
  const shoot = [.403, .364, .146];
  stem([.258, .161, .123], shoot, .027, .01, '#7f502e');
  spray(sheet, shoot, .86, .11, foliage, random, 6);
  for (const [x, y, z, r] of [[.125, .293, .251, .084], [.18, .229, .239, .063], [.071, .204, .265, .055]]) {
    const spot = (a, d, h) => [x + Math.cos(a) * r * d, y + h * r, z + Math.sin(a) * r * d * .83];
    for (let i = 0; i < 10; i++) {
      const a = i * .62832, b = a + .62832;
      face([x, y + r * .42, z], spot(a, .79, .16), spot(b, .79, .16), '#ce6835');
      face(spot(a, .79, .16), spot(a, 1, 0), spot(b, 1, 0), '#ffe2ae');
      face(spot(a, .79, .16), spot(b, .79, .16), spot(b, 1, 0), '#f7c681');
      face(spot(a, 1, 0), spot(b, 1, 0), [x, y - r * .31, z], '#cb8f66');
    }
  }
  sheet.mount(parent);
}

export function meadowBank(parent, season, random) {
  const sheet = cutPaper();
  const { stem, flower, leaf, mount } = sheet;
  const autumn = season === 'harvest' || season === 'waiting' || season === 'cornflower';
  const tints = autumn ? ['#92723c', '#9a933e', '#cfb757', '#e8c269'] : ['#376545', '#628b3b', '#a3bd49', '#c1d556'];
  const petals = season === 'cornflower' ? ['#548bcc', '#7298eb', '#fff1c1'] : autumn ? ['#ffcf41', '#ffe78e', '#e57b38'] : ['#fffce6', '#ffcd42', '#fff5bc'];
  // Small clusters of contrasting leaves against the taller flowering stems.
  const center = random() * .48 - .24;
  for (let i = 0; i < 17; i++) {
    const x = random() - .5;
    const z = random() * .32 - .16;
    const size = (.58 + random() * .61) * (1.10 - Math.abs(x - center) * .68);
    const base = [x, 0, z];
    const tilt = random() - .48;
    if (i % 4 === 3) spray(sheet, base, 1.57 + tilt * 2, .168 * size, tints, random, 8);
    else for (let j = 0; j < 6; j++) {
      const fan = .42 + j * .458 + tilt * .43;
      const length = size * (.13 + Math.sin(fan) * .16 + random() * .096);
      leaf(base, fan, length, length * (i % 3 ? .085 : .19), tints[(random() * 4) | 0], random() * 1.16 - .58);
    }
    if (i % 2) continue;
    const top = [x + tilt * .18, size * .30 + random() * .11, z + .03];
    const mid = [x + tilt * .047, top[1] * .60, z];
    stem(base, mid, .009, .007, tints[1]);
    stem(mid, top, .007, .005, tints[1]);
    if (i % 6 === 4) {
      // A bent ear of grass rising just above each bank.
      const side = tilt > 0 ? 1 : -1;
      const end = [top[0] + side * .12, top[1] + .10, top[2]];
      stem(top, end, .005, .002, tints[2]);
      for (let k = 0; k < 7; k++) {
        const p = top.map((x, n) => x + k * (end[n] - x) / 7);
        leaf(p, (side < 0 ? 2.45 : .69) + (k % 2 ? .59 : -.59), .075, .013,
          autumn ? '#e6a950' : '#e2d568', .19, true);
      }
    } else {
      const r = .049 + random() * .041;
      flower(top, r, random(), petals[i % 3]);
      if (i % 4 === 0) {
        const bud = [top[0] + .081, top[1] - .05, top[2] + .034];
        stem(mid, bud, .005, .003, tints[1]);
        flower(bud, r * .65, random(), petals[(i + 2) % 3]);
      }
    }
  }
  return mount(parent);
}
