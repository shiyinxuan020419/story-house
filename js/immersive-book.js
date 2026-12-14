import { addBreeze } from './paper-breeze.js';
import { directFarmer } from './farmer-acting.js';
import * as THREE from '../vendor/three-0.187.0/three.module.js';
import { mergeGeometries } from '../vendor/three-0.187.0/addons/utils/BufferGeometryUtils.js';
import { box, canvasMap, drawCrop, standard } from './immersive-world.js?v=20261214.7';
import { makeOtherStory } from './chinese-scenes.js?v=20261214.7';
import { makeWoodlandStory } from './woodland-scenes.js?v=20261214.7';
import { orchard, meadowBank, stumpGrowth } from './paper-orchard.js';
import { paintSouvenir } from './souvenir-badge.js';

const WIDTH = 2.78;
const LENGTH = 3.83;
const DECK = 0.244;
const GUTTER_GAP = .01;
const LEAF_CLEARANCE = .006;
const fibreOverlays = new Map();

function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function paperFibre(ctx, width, height, seed, strength = 1) {
  const key = `${width}×${height}×${seed}`;
  let overlay = fibreOverlays.get(key);
  if (!overlay) {
    overlay = document.createElement('canvas');
    overlay.width = width;
    overlay.height = height;
    const grain = overlay.getContext('2d');
    const random = randomSequence(seed);
    const passes = Array.from({ length: 8 }, () => new Path2D());
    for (let i = 0; i < width * height * .048; i++) {
      const opacity = Math.floor(random() * 4);
      const pigment = random() > .48 ? 0 : 4;
      passes[opacity + pigment].rect(random() * width, random() * height, 1 + random() * 2.2, .5 + random() * .9);
    }
    for (const [index, path] of passes.entries()) {
      grain.fillStyle = index < 4 ? '#ffffff' : '#998464';
      grain.globalAlpha = .0775 + (index % 4) * .035;
      grain.fill(path);
    }
    fibreOverlays.set(key, overlay);
  }
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.drawImage(overlay, 0, 0);
  ctx.restore();
}

// A paired copperplate frame, open at the binding so the two leaves read as one spread.
function giltMargins(ctx, width, height, left) {
  ctx.save();
  if (!left) { ctx.translate(width, 0); ctx.scale(-1, 1); }
  ctx.lineCap = 'round';
  for (const [inset, tint, weight] of [[13, '#b0864b8c', 1.2], [16, '#a9804a69', .65]]) {
    ctx.strokeStyle = tint;
    ctx.lineWidth = weight;
    ctx.beginPath();
    ctx.moveTo(width - 10, inset);
    ctx.lineTo(inset + 28, inset);
    ctx.quadraticCurveTo(inset + 28, inset + 28, inset, inset + 28);
    ctx.lineTo(inset, height - inset - 28);
    ctx.quadraticCurveTo(inset + 28, height - inset - 28, inset + 28, height - inset);
    ctx.lineTo(width - 10, height - inset);
    ctx.stroke();
  }
  for (const bottom of [true, false]) {
    ctx.save();
    if (bottom) { ctx.translate(0, height); ctx.scale(1, -1); }
    ctx.translate(21, 21);
    for (let i = 0; i < 5; i++) {
      ctx.rotate(Math.PI * .4);
      ctx.beginPath();
      ctx.ellipse(0, -6, 2.8, 5.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#c77a4fa6';
      ctx.fill();
    }
    for (const angle of [0, Math.PI / 2]) {
      ctx.save();
      ctx.rotate(angle);
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.ellipse(33 + i * 10, Math.cos(i * .8) * 3.7 + (angle ? -4 : 4),
          6 - i * .48, 1.8, i % 2 ? .52 : -.52, 0, 2 * Math.PI);
        ctx.fillStyle = i % 2 ? '#bf954d91' : '#798a619c';
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

function pageTexture(image, left, printed) {
  return canvasMap((ctx, width, height) => {
    const paper = ctx.createLinearGradient(0, 0, width, height);
    paper.addColorStop(0, left ? '#f5e7cb' : '#eadcc0');
    paper.addColorStop(.2, '#fffaf0');
    paper.addColorStop(.68, '#fcf4e0');
    paper.addColorStop(1, '#ead8b4');
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, width, height);
    if (printed && image) {
      if (left) {
        const margin = 30;
        ctx.fillStyle = '#c2aa7b';
        ctx.fillRect(margin - 2, margin - 2, width - (margin - 2) * 2, height - (margin - 2) * 2);
        drawCrop(ctx, image, margin, margin, width - 2 * margin, height - 2 * margin);
      } else {
        const wash = ctx.createRadialGradient(width * .48, height * .59, 0, width * .48, height * .59, width * .5);
        wash.addColorStop(0, '#d5c48f39');
        wash.addColorStop(1, '#d5c48f00');
        ctx.fillStyle = wash;
        ctx.fillRect(0, 0, width, height);
      }
    }
    const gutter = ctx.createLinearGradient(left ? width : 0, 0, left ? width * .84 : width * .16, 0);
    gutter.addColorStop(0, '#76634879');
    gutter.addColorStop(.12, '#8c78543f');
    gutter.addColorStop(.45, '#b39c6922');
    gutter.addColorStop(1, '#ae956300');
    ctx.fillStyle = gutter;
    ctx.fillRect(0, 0, width, height);
    paperFibre(ctx, width, height, left ? 971 : 1449, .58);
    giltMargins(ctx, width, height, left);
  }, 384, 520);
}

function flippedPage(texture) {
  const mirror = texture.clone();
  mirror.repeat.x = -1;
  mirror.offset.x = 1;
  return mirror;
}

export function createPagePrinter() {
  const shared = new Map();
  const sharedTexture = (key, create) => {
    if (!shared.has(key)) shared.set(key, create());
    return shared.get(key);
  };

  function print(image, printLeft, shadeRight) {
    const illustrated = Boolean(image && printLeft);
    const leftMap = illustrated ? pageTexture(image, true, true) : sharedTexture('left', () => pageTexture(null, true, false));
    const leftMirror = illustrated ? flippedPage(leftMap) : sharedTexture('left-mirror', () => flippedPage(leftMap));
    const rightMap = sharedTexture(shadeRight && image ? 'right-shaded' : 'right',
      () => pageTexture(image, false, shadeRight));
    return { leftMap, leftMirror, rightMap, ownedMaps: illustrated ? [leftMap, leftMirror] : [] };
  }

  return { print, sharedTexture, sharedTextures: shared.values.bind(shared) };
}

function clay(color) {
  return standard(color, { roughness: 0.89 });
}

function boundEdgeMap() {
  return canvasMap((ctx, width, height) => {
    const wash = ctx.createLinearGradient(0, 0, 0, height);
    wash.addColorStop(0, '#f8eacd');
    wash.addColorStop(.45, '#eee0c0');
    wash.addColorStop(1, '#ba9d72');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
    const random = randomSequence(91);
    for (let row = 0; row < 38; row++) {
      const y = row / 38 * height + random() * 1.4;
      ctx.strokeStyle = row % 4 === 0 ? '#ac8d6080' : '#a3865f42';
      ctx.lineWidth = .45 + random() * 1.05;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 5; x <= width; x += 5) ctx.lineTo(x, y + Math.sin(x / width * 5.7 + row * .14) * 1.1);
      ctx.stroke();
    }
    paperFibre(ctx, width, height, 227, .42);
  }, 480, 104);
}

function paperStack(parent, x, material) {
  const stack = new THREE.Group();
  stack.position.x = x;
  // Folded signatures follow the curve of the top leaf. Keep the cut edges
  // just inside the board and remap the paper grain across the whole stack.
  const count = 7, sections = [];
  for (let layer = 0; layer < count; layer++) {
    const fan = layer / (count - 1);
    const w = WIDTH - .054 + fan * .032;
    const d = LENGTH - .061 + fan * .035 + Math.sin(layer * 4) * .006;
    const part = new THREE.BoxGeometry(w, 1, d, 22, 2, 2);
    const { position, uv, normal } = part.attributes;
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i), pz = position.getZ(i);
      const t = position.getY(i) + .5, u = (layer + t) / count;
      const curl = paperRise(.5 + Math.sign(x) * px / w, cornerRoundness(.5 + pz / d));
      const bow = (1 - Math.abs(2 * t - 1)) * .004;
      const outer = Math.abs(px / w) > .499;
      position.setXYZ(i, px + Math.sign(px) * (outer ? bow : 0),
        .064 + u * (.173 + curl) + (t === 0 ? .0006 : 0),
        pz + Math.sign(pz) * bow);
      if (Math.abs(normal.getY(i)) < .1) uv.setY(i, u);
    }
    part.computeVertexNormals();
    sections.push(part);
  }
  const block = mergeMeshes(stack, sections, material);
  block.castShadow = block.receiveShadow = true;
  parent.add(stack);
  return stack;
}

function sewnSpine(parent) {
  const binding = new THREE.Group();
  // A linen guard hides the gap under the moving page, with a striped
  // headband on each end. The threads are batched into one coloured mesh.
  box(binding, .072, .194, LENGTH - .044, 0, .162, 0, standard('#b29163'), false);
  const threads = [];
  for (const end of [-1, 1]) {
    const path = t => new THREE.Vector3((t - .5) * .245,
      .059 + .033 * Math.pow(2*t - 1, 2), end * (LENGTH / 2 - .008));
    for (let stitch = 0; stitch < 17; stitch++) {
      const a = path(stitch / 17), b = path((stitch + 1) / 17);
      const curve = new THREE.LineCurve3(a, b);
      const loop = new THREE.TubeGeometry(curve, 1, .021, 8, false);
      const tint = new THREE.Color(stitch % 2 ? '#f4ce7f' : '#a04525');
      const colors = new Float32Array(loop.attributes.position.count * 3);
      for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
      loop.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      threads.push(loop);
    }
  }
  mergeMeshes(binding, threads, standard('#ffffff', { vertexColors: true }));
  parent.add(binding);
  return binding;
}

function paperRise(fromGutter, corner = 0) {
  return Math.exp(-fromGutter * 10.5) * .038 + Math.sin(fromGutter * Math.PI) * .016 - corner * .003;
}

function cornerRoundness(across) {
  return Math.max(0, Math.abs(across - .5) * 2 - .90) * 10;
}

function leafMaterial(side) {
  return standard('#fff9ee', { side, roughness: .96 });
}

function flatLeaf(parent, x) {
  const geometry = new THREE.PlaneGeometry(WIDTH, LENGTH, 22, 9).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const u = geometry.attributes.uv.getX(i);
    const v = geometry.attributes.uv.getY(i);
    const fromGutter = x > 0 ? u : 1 - u;
    const corner = cornerRoundness(v);
    position.setY(i, paperRise(fromGutter, corner));
    position.setX(i, position.getX(i) * (1 - corner * .008));
  }
  geometry.computeVertexNormals();
  const leaf = new THREE.Mesh(geometry, leafMaterial(THREE.DoubleSide));
  leaf.position.set(x, DECK, 0);
  leaf.receiveShadow = true;
  parent.add(leaf);
  return leaf;
}

function boardProfile(width, length, radius) {
  const x = width / 2;
  const z = length / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-x + radius, -z);
  shape.lineTo(x - radius, -z);
  shape.quadraticCurveTo(x, -z, x, -z + radius);
  shape.lineTo(x, z - radius);
  shape.quadraticCurveTo(x, z, x - radius, z);
  shape.lineTo(-x + radius, z);
  shape.quadraticCurveTo(-x, z, -x, z - radius);
  shape.lineTo(-x, -z + radius);
  shape.quadraticCurveTo(-x, -z, -x + radius, -z);
  return shape;
}

function boundBoard(parent, width, length, height, x, y, fabric, printed) {
  const shape = boardProfile(width - .017, length - .017, .065);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 2, curveSegments: 8 });
  const board = new THREE.Mesh(geometry.rotateX(-Math.PI / 2), fabric);
  board.castShadow = board.receiveShadow = true;
  const holder = new THREE.Group();
  holder.add(board);
  if (printed) {
    const top = new THREE.ShapeGeometry(boardProfile(width - .033, length - .033, .059), 8);
    for (let i = 0; i < top.attributes.position.count; i++) {
      const px = top.attributes.position.getX(i);
      const py = top.attributes.position.getY(i);
      top.attributes.uv.setXY(i, px / width + .5, py / length + .5);
    }
    top.rotateX(-Math.PI / 2);
    const label = new THREE.Mesh(top, printed);
    label.position.y = height + .009;
    holder.add(label);
  }
  holder.position.set(x, y, 0);
  parent.add(holder);
  return holder;
}

function makeCreasedLeaf(parent) {
  const columns = 33;
  const rows = 9;
  const rise = Array.from({ length: columns }, (_, column) => paperRise(column / (columns - 1)));
  const points = new Float32Array(columns * rows * 3);
  const uvs = new Float32Array(columns * rows * 2);
  const indices = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const offset = row * columns + column;
      uvs[offset * 2] = column / (columns - 1);
      uvs[offset * 2 + 1] = 1 - row / (rows - 1);
      if (row < rows - 1 && column < columns - 1) {
        indices.push(offset, offset + columns, offset + 1, offset + 1, offset + columns, offset + columns + 1);
      }
    }
  }
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.BufferAttribute(points, 3).setUsage(THREE.DynamicDrawUsage));
  mesh.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(points.length), 3).setUsage(THREE.DynamicDrawUsage));
  mesh.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  mesh.setIndex(indices);
  const frontMaterial = leafMaterial(THREE.FrontSide);
  const backMaterial = leafMaterial(THREE.BackSide);
  const front = new THREE.Mesh(mesh, frontMaterial);
  const back = new THREE.Mesh(mesh, backMaterial);
  front.frustumCulled = back.frustumCulled = false;
  front.castShadow = true;
  frontMaterial.shadowSide = THREE.DoubleSide;
  front.receiveShadow = back.receiveShadow = true;
  const packet = new THREE.Group();
  packet.add(front, back);
  packet.visible = false;
  parent.add(packet);
  let lastProgress;
  let lastDirection;

  function maps(frontMap, backMap, direction) {
    setPageMap(frontMaterial, frontMap, direction > 0 ? THREE.FrontSide : THREE.BackSide);
    setPageMap(backMaterial, backMap, direction > 0 ? THREE.BackSide : THREE.FrontSide);
  }

  function bend(progress, direction) {
    if (progress === lastProgress && direction === lastDirection) return;
    lastProgress = progress;
    lastDirection = direction;
    const base = Math.PI * progress;
    const envelope = Math.sin(base);
    const curl = envelope * (.79 + .30 * envelope ** 2);
    const hinge = Math.cos(base);
    const startAngle = base + curl * .38;
    for (let row = 0; row < rows; row++) {
      const across = row / (rows - 1);
      const corner = cornerRoundness(across);
      const cornerDrop = corner * .003;
      const round = corner * .008;
      const step = WIDTH * (1 - round) / (columns - 1);
      const frontBias = (across - .48) * curl * .54;
      const increment = (frontBias - curl) / (columns - 1);
      const cosStep = Math.cos(increment);
      const sinStep = Math.sin(increment);
      let cosAngle = Math.cos(startAngle - increment / 2);
      let sinAngle = Math.sin(startAngle - increment / 2);
      let x = (GUTTER_GAP + WIDTH / 2 * round) * hinge;
      let y = DECK + LEAF_CLEARANCE;
      for (let column = 0; column < columns; column++) {
        const along = column / (columns - 1);
        if (column) {
          const nextCos = cosAngle * cosStep - sinAngle * sinStep;
          sinAngle = sinAngle * cosStep + cosAngle * sinStep;
          cosAngle = nextCos;
          x += step * cosAngle;
          y += step * sinAngle;
        }
        const item = (row * columns + column) * 3;
        points[item] = direction * x;
        points[item + 1] = y + rise[column] - cornerDrop;
        points[item + 2] = (across - .5) * LENGTH - envelope * along ** 2 * .097;
      }
    }
    mesh.attributes.position.needsUpdate = true;
    mesh.computeVertexNormals();
  }
  return { packet, maps, bend };
}

function setPageMap(material, map, side = material.side) {
  if (Boolean(material.map) !== Boolean(map) || material.side !== side) material.needsUpdate = true;
  material.map = map;
  material.side = side;
}

export function smooth(value) {
  const x = THREE.MathUtils.clamp(value, 0, 1);
  return x * x * (3 - 2 * x);
}

export function buildPhysicalBook() {
  const root = new THREE.Group();
  const coverMat = clay('#35573e');
  const edge = standard('#fffaf0', { map: boundEdgeMap(), roughness: .98 });
  const contactMap = canvasMap((ctx, size) => {
    const falloff = ctx.createRadialGradient(size / 2, size / 2, size * .18, size / 2, size / 2, size / 2);
    falloff.addColorStop(0, '#2f231d84');
    falloff.addColorStop(.62, '#2f231d50');
    falloff.addColorStop(1, '#2f231d00');
    ctx.fillStyle = falloff;
    ctx.fillRect(0, 0, size, size);
  }, 96);
  const contact = new THREE.MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false });
  const shadows = [-WIDTH / 2, WIDTH / 2].map(x => {
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.61, 4.73).rotateX(-Math.PI / 2), contact);
    shadow.position.set(x + .035, .001, .09);
    root.add(shadow);
    return shadow;
  });
  const closingBoard = new THREE.Group();
  const coverPicture = standard('#fff9ee', { roughness: .68 });
  const closingHeight = .063;
  const closingOffset = .004;
  const closedCover = { centerX: WIDTH / 2 + .016, surfaceY: DECK + .005 + closingOffset + closingHeight + .009,
    width: WIDTH + .13, length: LENGTH + .20 };
  boundBoard(root, WIDTH + .15, LENGTH + .22, .057, WIDTH / 2 + .025, .005, coverMat);
  const backBoard = boundBoard(root, WIDTH + .15, LENGTH + .22, .057, -WIDTH / 2 - .025, .005, coverMat);
  boundBoard(root, .098, LENGTH + .21, .058, 0, .004, coverMat);
  const rightPile = paperStack(root, WIDTH / 2 + .012, edge);
  const leftPile = paperStack(root, -WIDTH / 2 - .012, edge);
  const binding = sewnSpine(root);
  const left = flatLeaf(root, -WIDTH / 2 - GUTTER_GAP);
  const right = flatLeaf(root, WIDTH / 2 + GUTTER_GAP);
  boundBoard(closingBoard, closedCover.width, closedCover.length, closingHeight, closedCover.centerX, closingOffset, coverMat, coverPicture);
  closingBoard.position.y = DECK + .005;
  root.add(closingBoard);
  const moving = makeCreasedLeaf(root);

  function setCover(map, cloth) {
    coverPicture.map = map;
    coverPicture.needsUpdate = true;
    coverMat.color.set(cloth);
  }

  function setOpen(progress) {
    closingBoard.rotation.z = Math.PI * progress;
    closingBoard.visible = progress < .998;
    backBoard.visible = leftPile.visible = left.visible = binding.visible = shadows[0].visible = progress > .35;
    if (progress < .35) rightPile.scale.y = .86 + .14 * smooth(progress / .35);
    right.visible = progress > .09;
  }

  function setPrinted(front, back = front) {
    setPageMap(left.material, front?.leftMap ?? null);
    setPageMap(right.material, back?.rightMap ?? null);
  }

  function turn(from, to, direction, progress) {
    const forward = direction > 0;
    setPrinted(forward ? from : to, forward ? to : from);
    moving.maps(forward ? from.rightMap : from.leftMirror, forward ? to.leftMirror : to.rightMap, direction);
    moving.packet.visible = true;
    moving.bend(progress, direction);
  }

  function setTurnProgress(progress, direction) {
    moving.bend(progress, direction);
  }

  function finishTurn(page) {
    moving.packet.visible = false;
    setPrinted(page);
  }

  function shiftStack(page, total) {
    const offset = (page / Math.max(total - 1, 1) - .5) * .034;
    leftPile.scale.y = 1 + offset;
    rightPile.scale.y = 1 - offset;
  }

  setOpen(0);
  root.visible = false;
  return { root, closedCover, tapSurfaces: { left, right }, setCover, setOpen, setPrinted, turn, setTurnProgress, finishTurn, shiftStack };
}

function stageBody(group, x, z, key, objects, angle = 0) {
  const fold = new THREE.Group();
  fold.position.set(x, DECK + .032, z);
  const body = new THREE.Group();
  body.rotation.y = angle;
  fold.add(body);
  group.add(fold);
  if (key) {
    body.userData.hotspot = key;
    objects.set(key, body);
  }
  return { fold, body };
}

function torus(parent, radius, thickness, x, y, z, material) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, thickness, 5, 20), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function mergeMeshes(parent, geometries, material) {
  const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
  for (const geometry of geometries) geometry.dispose();
  parent.add(mesh);
  return mesh;
}

function barkMaps() {
  const bark = canvasMap((ctx, width, height) => {
    const wash = ctx.createLinearGradient(0, 0, 0, height);
    wash.addColorStop(0, '#bd8852');
    wash.addColorStop(.44, '#926541');
    wash.addColorStop(1, '#66523c');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
    const random = randomSequence(6689);
    for (let groove = 0; groove < 75; groove++) {
      const x = random() * width;
      const y = random() * height * .82 - height * .17;
      const run = height * (.31 + random() * .95);
      const shift = 12 * (random() - .45);
      ctx.strokeStyle = ['#66503c98', '#5a453858', '#e1af7370', '#ce99614e', '#84674791'][groove % 5];
      ctx.lineWidth = .6 + random() * 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + shift, y + run * .29, x - shift * .9, y + run * .71, x + shift * .55, y + run);
      ctx.stroke();
    }
    // Narrow light/dark lips make the creases and knotholes read at book scale.
    for (let i = 0; i < 16; i++) {
      const x = (.45 + i + random() * .5) * width / 16;
      const y = random() * .55 * height;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x - 11, y + 66, x + 4, y + 82, x - 4, y + 124);
      ctx.lineTo(x - 8, y + 157);
      ctx.lineTo(x + 4, y + 116);
      ctx.bezierCurveTo(x + 7, y + 77, x - 6, y + 53, x, y);
      ctx.fillStyle = i % 3 ? '#4c22195a' : '#efab5866';
      ctx.fill();
    }
    for (const [x, y, size] of [[.312, .443, 1], [.73, .27, .7], [.123, .65, .54]]) {
      ctx.save();
      ctx.translate(width * x, height * y);
      ctx.rotate(-.16);
      ctx.scale(size, size);
      for (let n = 5; n > 0; n--) {
        ctx.beginPath();
        ctx.moveTo(0, -n * 12);
        ctx.bezierCurveTo(-n * 1.6, -n * 5, -n * 8.1, n * 2.4, 0, n * 8);
        ctx.bezierCurveTo(n * 4, n * 3.1, n * 5.6, -n * 2.5, 0, -n * 12);
        ctx.fillStyle = n === 1 ? '#522d20' : n % 2 ? '#905633' : '#c3864a';
        ctx.fill();
        ctx.strokeStyle = n === 1 ? '#94582b' : '#683818ac';
        ctx.lineWidth = 1.75;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = '#703c23ab';
    ctx.fillRect(0, 0, width, 11);
    ctx.fillStyle = '#e8b567a5';
    ctx.fillRect(0, 11, width, 4);
    paperFibre(ctx, width, height, 9301, .75);
  }, 512, 320);
  const end = canvasMap((ctx, width, height) => {
    const centerX = width * .44;
    const centerY = height * .52;
    const wash = ctx.createRadialGradient(centerX, centerY, 15, centerX, centerY, width * .58);
    wash.addColorStop(0, '#d1a46b');
    wash.addColorStop(.34, '#e2b67d');
    wash.addColorStop(.83, '#ddb17a');
    wash.addColorStop(1, '#bb8852');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
    const random = randomSequence(4262);
    let radius = 10;
    while (radius < width * .57) {
      ctx.beginPath();
      const growth = 1.1 + random() * 2.7;
      for (let step = 0; step <= 120; step++) {
        const angle = step / 120 * 2 * Math.PI;
        const r = radius + Math.sin(angle * 3 + 1.43) * growth + Math.cos(angle * 7 + radius * .019) * growth * .61;
        const x = centerX + Math.cos(angle) * r;
        const y = centerY + Math.sin(angle) * r * .90;
        if (step) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = radius % 4 > 2 ? '#8a4628c9' : '#a06a38af';
      ctx.lineWidth = 1.48 + random() * 2.3;
      ctx.stroke();
      radius += 8 + random() * 11.5;
    }
    ctx.strokeStyle = '#764126be';
    for (const angle of [.2, 2.62, 3.14, 4.66]) {
      ctx.beginPath();
      ctx.moveTo(centerX + Math.cos(angle) * 152, centerY + Math.sin(angle) * 152);
      ctx.lineTo(centerX + Math.cos(angle + .025) * 111, centerY + Math.sin(angle + .025) * 111);
      ctx.lineTo(centerX + Math.cos(angle - .028) * 92, centerY + Math.sin(angle - .028) * 92);
      ctx.lineWidth = 3.1;
      ctx.stroke();
    }
    paperFibre(ctx, width, height, 2206);
  }, 320);
  return { bark, end };
}

function trunkGeometry() {
  const layers = [[0, .359], [.025, .355], [.066, .345], [.109, .338], [.179, .319],
    [.239, .308], [.46, .295], [.557, .302], [.591, .293], [.602, .276]];
  const segments = 72;
  const positions = [];
  const uv = [];
  const indices = [];
  for (const [row, [height, width]] of layers.entries()) {
    for (let segment = 0; segment <= segments; segment++) {
      const angle = segment / segments * Math.PI * 2;
      const uneven = Math.sin(angle * 5 + .2) * .026 + Math.cos(angle * 7 - 1.7) * .011;
      const ripple = .006 * Math.sin(angle * 22 + height * 2.1);
      const root = Math.max(0, Math.cos(angle * 6 + .44 + height * 1.8)) ** 1.8 *
        (.163 + .035 * Math.sin(angle * 3 - .37) + .016 * Math.cos(angle * 4 + .5));
      const flare = Math.max(0, 1 - height / .32) ** 2.3;
      const radius = width + uneven + ripple + Math.sin(angle * 3 + 1.6) * .019 + root * flare;
      positions.push(
        Math.cos(angle) * radius + height * .105,
        height + Math.cos(angle - .8) * .045 * height / .602,
        Math.sin(angle) * radius * .90,
      );
      uv.push(segment / segments, height / .602);
      if (row < layers.length - 1 && segment < segments) {
        const k = row * (segments + 1) + segment;
        indices.push(k, k + segments + 1, k + 1, k + 1, k + segments + 1, k + segments + 2);
      }
    }
  }
  const sideCount = indices.length;
  const capStart = positions.length / 3;
  positions.push(.057, .604, 0);
  uv.push(.45, .50);
  for (let segment = 0; segment <= segments; segment++) {
    const source = ((layers.length - 1) * (segments + 1) + segment) * 3;
    const [x, y, z] = positions.slice(source, source + 3);
    positions.push(x, y, z);
    uv.push(.50 + (x - .063) * 1.47, .50 + z * 1.56);
    if (segment < segments) indices.push(capStart, capStart + segment + 2, capStart + segment + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.addGroup(0, sideCount, 0);
  geometry.addGroup(sideCount, indices.length - sideCount, 1);
  geometry.computeVertexNormals();
  return geometry;
}

function stump(parent) {
  const maps = barkMaps();
  const bark = standard('#fff5df', { map: maps.bark, bumpMap: maps.bark, bumpScale: .023, roughness: .93 });
  const exposed = standard('#fff8e5', { map: maps.end, bumpMap: maps.end, bumpScale: .011, roughness: .90 });
  const skin = new THREE.Mesh(trunkGeometry(), [bark, exposed]);
  skin.castShadow = skin.receiveShadow = true;
  parent.add(skin);
  stumpGrowth(parent, randomSequence(9213));
}

function hoe(parent, scale = 1, shaft = 0) {
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.022, .028, 1.31, 10), clay('#a8764b'));
  handle.position.set(0, .66, 0);
  handle.castShadow = true;
  const edge = new THREE.Shape();
  edge.moveTo(-.127, -.066);
  edge.quadraticCurveTo(-.155, -.028, -.090, .022);
  edge.lineTo(-.020, .093);
  edge.lineTo(.054, .085);
  edge.lineTo(.082, .011);
  edge.quadraticCurveTo(.118, -.001, .139, -.077);
  edge.quadraticCurveTo(.007, -.108, -.127, -.066);
  const blade = new THREE.Mesh(new THREE.ExtrudeGeometry(edge, {
    depth: .023, bevelThickness: .007, bevelSize: .006, bevelSegments: 1, curveSegments: 9,
  }), standard('#63645b', { roughness: .72, metalness: .17 }));
  blade.position.set(.086, .083, .014);
  blade.rotation.set(-.08, .08, -.24);
  blade.castShadow = true;
  if (shaft) {
    handle.scale.y = (shaft + .118) / 1.31;
    handle.position.y = (.118 - shaft) / 2;
    blade.position.set(0, -shaft, .008);
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(.032, .038, .109, 10), blade.material);
    socket.position.y = -shaft + .011;
    socket.castShadow = true;
    parent.add(socket);
  } else {
    handle.rotation.z = .11;
  }
  parent.add(handle, blade);
  parent.scale.setScalar(scale);
  parent.userData.reactionAnchor = blade;
  return blade;
}

function grip(actor, side) {
  return actor.getObjectByName(`Hand${side}`) ?? actor.getObjectByName(`Hand.${side}`);
}

function groundShadow(width, depth) {
  const shadowMap = canvasMap((ctx, size) => {
    const ink = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    ink.addColorStop(0, '#4933229a');
    ink.addColorStop(.48, '#57432853');
    ink.addColorStop(1, '#57432800');
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, size, size);
  }, 64);
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false, toneMapped: false }));
  contact.raycast = () => {};
  return contact;
}

// Keep the clip's torso and leg motion. Solve both elbows in the spine's
// coordinates so scaling and folding the page cannot pull a grip off the shaft.
function hoeArm(farmer, hand, side) {
  const elbow = hand.parent;
  const shoulder = elbow.parent;
  const spine = shoulder.parent;
  const restUpper = shoulder.quaternion.clone(), restLower = elbow.quaternion.clone();
  const upper = elbow.position.clone().applyQuaternion(restUpper);
  const lower = new THREE.Vector3();
  const target = new THREE.Vector3(), pole = new THREE.Vector3(), joint = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  const toSpine = new THREE.Matrix4();
  const a = upper.length();
  upper.normalize();
  return gripPoint => {
    spine.updateWorldMatrix(true, false);
    toSpine.copy(spine.matrixWorld).invert().multiply(farmer.matrixWorld);
    target.copy(gripPoint).applyMatrix4(toSpine).sub(shoulder.position);
    const distance = target.length();
    target.normalize();
    hand.updateMatrix();
    lower.set(0, .05, 0).applyMatrix4(hand.matrix).applyQuaternion(restLower);
    const b = lower.length();
    const along = THREE.MathUtils.clamp((a * a - b * b + distance * distance) / (2 * distance), -a, a);
    pole.set(side * .88, -.8, -.45);
    pole.addScaledVector(target, -pole.dot(target)).normalize();
    joint.copy(target).multiplyScalar(along).addScaledVector(pole, Math.sqrt(a * a - along * along));
    target.multiplyScalar(distance).sub(joint).normalize();
    shoulder.quaternion.copy(rotation.setFromUnitVectors(upper, joint.normalize())).multiply(restUpper);
    target.applyQuaternion(rotation.copy(shoulder.quaternion).invert());
    elbow.quaternion.copy(rotation.setFromUnitVectors(lower.normalize(), target)).multiply(restLower);
  };
}

function soilSpray(farmer) {
  const clods = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1), clay('#ffffff'), 11);
  const item = new THREE.Object3D();
  const colors = ['#795037', '#a36c42', '#bc8b55'].map(value => new THREE.Color(value));
  for (let i = 0; i < clods.count; i++) clods.setColorAt(i, colors[i % 3]);
  clods.frustumCulled = false;
  clods.raycast = () => {};
  farmer.add(clods);
  return (point, age) => {
    clods.visible = age >= 0 && age < .39;
    if (!clods.visible) return;
    for (let i = 0; i < clods.count; i++) {
      const u = Math.min(1, age / (.24 + i % 4 * .05));
      const angle = i * 2.4;
      const lift = (.42 + i % 4 * .17) * u * (1 - u);
      const size = (.013 + i % 3 * .006) * (1 - smooth((u - .67) / .33));
      item.position.set(point.x + Math.cos(angle) * (.085 + u * .17), lift + size,
        point.z + Math.sin(angle) * u * .105 - u * .08);
      item.scale.set(size, size * .83, size * 1.27);
      item.rotation.set(angle, 5 * u, angle - 7 * u);
      item.updateMatrix();
      clods.setMatrixAt(i, item.matrix);
    }
    clods.instanceMatrix.needsUpdate = true;
  };
}

function workingHoe(farmer, fixture, objects) {
  const right = grip(fixture.group, 'R'), left = grip(fixture.group, 'L');
  if (!right || !left || !fixture.action) return false;
  const rightArm = hoeArm(farmer, right, -1), leftArm = hoeArm(farmer, left, 1);
  const tool = new THREE.Group();
  const length = .837;
  const blade = hoe(tool, 1, length);
  const upright = new THREE.Vector3(0, 1, 0);
  const planted = new THREE.Vector3(-.296, .947, -.116).normalize();
  const raised = new THREE.Vector3(-.815, .275, -.505).normalize();
  const axis = new THREE.Vector3(), point = new THREE.Vector3();
  const strike = new THREE.Vector3(-.081, 0, .316);
  // Set the cutting edge parallel to the field in the planted pose.
  tool.quaternion.setFromUnitVectors(upright, planted);
  blade.rotation.set(-.34, .23, .04);
  blade.quaternion.premultiply(tool.quaternion.clone().invert());
  tool.updateMatrixWorld(true);
  let lowest = Infinity;
  const vertices = blade.geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i).applyMatrix4(blade.matrixWorld);
    lowest = Math.min(lowest, point.y);
  }
  strike.y = -.009 - lowest;
  tool.userData.hotspot = 'hoe';
  farmer.add(tool);
  objects.set('hoe', tool);
  const contact = groundShadow(.46, .24);
  farmer.add(contact);
  const spray = soilSpray(farmer);
  const soil = strike.clone().addScaledVector(planted, -length);
  fixture.alignProps = () => {
    // Match the 1.8 s Hoe clip. Ease up, accelerate into the cut and rake back.
    const time = fixture.action.time;
    const age = time - 1.27;
    const fall = THREE.MathUtils.clamp(1 + age / .35, 0, 1);
    const lift = smooth(time / .79) * (1 - fall * fall);
    const drag = .038 * (smooth(time / .67) - smooth((age - .035) / .42));
    axis.lerpVectors(planted, raised, lift).normalize();
    tool.quaternion.setFromUnitVectors(upright, axis);
    tool.position.copy(strike);
    tool.position.x -= .037 * lift;
    tool.position.y += .224 * lift;
    tool.position.z += drag - .038 - .125 * lift;
    rightArm(tool.position);
    leftArm(point.copy(tool.position).addScaledVector(axis, -.174));
    contact.position.copy(tool.position).addScaledVector(axis, -length);
    contact.position.y = 0;
    contact.visible = lift < .53;
    contact.material.opacity = 1 - smooth(lift / .53);
    spray(soil, age);
  };
  fixture.alignProps();
  return true;
}

function attachHoe(farmer, fixture, objects) {
  const hand = grip(fixture.group, 'R');
  if (!hand) return false;
  const object = new THREE.Group();
  object.userData.hotspot = 'hoe';
  objects.set('hoe', object);
  const rod = new THREE.Group();
  object.userData.reactionAnchor = hoe(rod, .89);
  rod.position.y = -.73;
  object.add(rod);
  farmer.add(object);

  const right = new THREE.Vector3();
  const left = new THREE.Vector3();
  const upright = new THREE.Vector3(0, 1, 0);
  const workingAngle = new THREE.Vector3(.15, .63, -.44).normalize();
  const opposite = grip(fixture.group, 'L');
  const toFarmer = new THREE.Matrix4();
  fixture.alignProps = () => {
    hand.updateWorldMatrix(true, false);
    toFarmer.copy(farmer.matrixWorld).invert();
    right.set(0, .045, .024).applyMatrix4(hand.matrixWorld).applyMatrix4(toFarmer);
    object.position.copy(right);
    left.set(.26, .72, -.18);
    if (opposite) {
      opposite.updateWorldMatrix(true, false);
      left.set(.018, .033, .016).applyMatrix4(opposite.matrixWorld).applyMatrix4(toFarmer);
      left.sub(right);
      if (left.y < 0) left.negate();
      left.normalize();
      left.lerp(workingAngle, .70);
    }
    object.quaternion.setFromUnitVectors(upright, left.normalize());
  };
  fixture.alignProps();
  return true;
}

function foliage(color, tips, segments = 6) {
  const geometry = new THREE.BufferGeometry();
  const positions = [];
  const colors = [];
  const indices = [];
  const basis = new THREE.Color(color);
  for (let blade = 0; blade < tips; blade++) {
    const angle = blade * 2.399 + .18 * Math.cos(blade * 3.64);
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    const height = .24 + (blade % 5) * .069;
    const width = .022 + blade % 3 * .007;
    const arc = .094 + blade % 4 * .058;
    const twist = Math.cos(blade * 1.873) * .64;
    const bend = .242 + .121 * Math.sin(blade * 2.8);
    const offset = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const abroad = .013 + arc * t ** 1.79;
      const shear = .11 * twist * Math.sin(t * Math.PI);
      const wx = Math.sin(angle + twist * t), wz = -Math.cos(angle + twist * t);
      const breadth = width * Math.max(.035, Math.sin(Math.PI * (.12 + .88 * t)) ** .88);
      const level = height * (1.11 * t - bend * t ** 4);
      for (const cross of [-1, 0, 1]) {
        const fold = cross ? -.003 : breadth * .27 * Math.sin(Math.PI * t);
        const shift = breadth * cross;
        positions.push(dx * abroad + dz * shear + wx * shift, level + fold + shift * twist * t,
          dz * abroad - dx * shear + wz * shift);
        const dye = (.55 + .48 * t + .13 * (blade % 4)) * (cross < 0 ? .80 : cross > 0 ? 1.05 : 1.16);
        colors.push(basis.r * dye * (.80 + .66 * t), basis.g * dye, basis.b * dye * (1.17 - .35 * t));
      }
      if (i === segments) continue;
      const key = offset + i * 3;
      for (let lane = 0; lane < 2; lane++) {
        const p = key + lane;
        indices.push(p, p + 3, p + 1, p + 1, p + 3, p + 4);
      }
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, standard('#fff9e8', {
    vertexColors: true, side: THREE.DoubleSide, roughness: .84,
  }));
}

function cluster(parent, color, density, height, spread = 1) {
  const tuft = foliage(color, 8);
  const field = new THREE.InstancedMesh(tuft.geometry, tuft.material, density);
  const transform = new THREE.Object3D();
  for (let i = 0; i < density; i++) {
    const angle = i * 2.399963;
    const radius = Math.sqrt((i + 1) / density) * .39 * spread;
    transform.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    transform.rotation.y = angle;
    const factor = .55 + (i % 5) * .17;
    transform.scale.set(.72, height * factor, .72);
    transform.updateMatrix();
    field.setMatrixAt(i, transform.matrix);
  }
  field.instanceMatrix.needsUpdate = true;
  field.castShadow = true;
  field.receiveShadow = true;
  parent.add(field);
}

function wildflowers(parent, tint) {
  const geometry = new THREE.SphereGeometry(1, 6, 4);
  const blooms = new THREE.InstancedMesh(geometry, clay('#ffffff'), 36);
  const petal = new THREE.Color(tint);
  const center = new THREE.Color('#bc874a');
  const stems = [];
  const tiny = new THREE.Object3D();
  for (let index = 0; index < 6; index++) {
    const x = Math.cos(index * 2.40) * (.07 + index * .028);
    const z = Math.sin(index * 2.40) * (.07 + index * .023);
    const y = .095 + index % 4 * .025;
    const bend = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x * .79, 0, z * .76),
      new THREE.Vector3(x * .82, y * .65, z),
      new THREE.Vector3(x, y, z),
    );
    stems.push(new THREE.TubeGeometry(bend, 4, .005, 3));
    tiny.position.set(x, y + .003, z);
    tiny.rotation.set(0, 0, 0);
    tiny.scale.set(.016, .010, .016);
    tiny.updateMatrix();
    blooms.setMatrixAt(30 + index, tiny.matrix);
    blooms.setColorAt(30 + index, center);
    for (let ray = 0; ray < 5; ray++) {
      const angle = ray * Math.PI * .4 + index * .37;
      tiny.position.set(x + Math.cos(angle) * .019, y, z + Math.sin(angle) * .019);
      tiny.rotation.set(0, -angle, 0);
      tiny.scale.set(.022, .008, .011);
      tiny.updateMatrix();
      const item = index * 5 + ray;
      blooms.setMatrixAt(item, tiny.matrix);
      blooms.setColorAt(item, petal);
    }
  }
  parent.add(blooms);
  mergeMeshes(parent, stems, clay('#738553'));
}

function terrace(parent, harvest, broad = false) {
  const trays = new THREE.BufferGeometry();
  const positions = [], colors = [], indices = [];
  const cross = [[.13, .004], [.10, .032], [.072, .074], [.036, .078], [-.078, .061], [-.108, .010]];
  const tones = (harvest ? ['#77673e', '#9b7547', '#d4aa67', '#c69957', '#a5824c', '#827149'] :
    ['#735c3d', '#a78354', '#d0ac78', '#b38c58', '#987343', '#7b683f']).map(hex => new THREE.Color(hex));
  const tuft = foliage(harvest ? '#dbac43' : '#7eac47', 8, 5);
  const plantCount = broad ? 8 : 6;
  const plants = new THREE.InstancedMesh(tuft.geometry, tuft.material, plantCount * 4);
  const sproutPose = new THREE.Object3D();
  const point = new THREE.Vector3();
  for (let row = 0; row < 4; row++) {
    const z = row * (broad ? .322 : .272);
    const span = (broad ? .96 : .82) - row * .031;
    const path = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-span - .11 + row * .036, 0, z - .37),
      new THREE.Vector3(-.11, 0, z - .02 - row * .02),
      new THREE.Vector3(span + row * .026, 0, z - .41),
    );
    const start = positions.length / 3;
    const segments = 20;
    for (let step = 0; step <= segments; step++) {
      const t = step / segments;
      const taper = .16 + .84 * Math.min(1, Math.sin(Math.PI * t) * 3.7);
      path.getPoint(t, point);
      for (const [lane, [depth, height]] of cross.entries()) {
        const variation = 1 + .045 * Math.sin(step * 1.72 + row * .9) + .027 * Math.cos(step * .66 + lane);
        const shade = tones[lane];
        const relief = .011 * Math.sin(t * 11 + row * 2.12);
        const undulation = .015 * Math.cos(t * 8.5 - row);
        positions.push(point.x, Math.max(.001, height * taper * (1.49 - row * .16) + relief), point.z + depth * taper + undulation);
        colors.push(shade.r * variation, shade.g * variation, shade.b * variation);
        if (step < segments && lane < cross.length - 1) {
          const a = start + step * cross.length + lane;
          indices.push(a, a + cross.length, a + 1, a + 1, a + cross.length, a + cross.length + 1);
        }
      }
    }
    for (let sprout = 0; sprout < plantCount; sprout++) {
      const seed = row * plantCount + sprout;
      const t = .074 + sprout * .85 / (plantCount - 1) + .012 * Math.sin(seed * 7.3);
      path.getPoint(t, sproutPose.position);
      sproutPose.position.y = .055 + (3 - row) * .009;
      sproutPose.position.z += .018 * Math.cos(seed * 2.4);
      sproutPose.rotation.set(.087 * Math.cos(seed), seed * 2.398, Math.sin(seed * 3.72) * .118);
      // Keep the back corner clear of the stump on the first spread.
      const trim = broad && row < 2 && t > .55 ? .57 : 1;
      const size = trim * (.76 + .159 * Math.sin(seed * 2.38) + .076 * Math.cos(seed * 1.48));
      sproutPose.scale.set(.81 + .095 * Math.sin(seed), size, .84);
      sproutPose.updateMatrix();
      plants.setMatrixAt(seed, sproutPose.matrix);
      const tint = harvest ? ['#fff9a7', '#ffebbc', '#f0bb71'] : ['#e4ffbd', '#fff8ac', '#b7e9db'];
      plants.setColorAt(seed, new THREE.Color(tint[(row + sprout * 2) % 3]));
    }
  }
  trays.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  trays.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  trays.setIndex(indices);
  const planes = trays.toNonIndexed();
  trays.dispose();
  planes.computeVertexNormals();
  const foldedRows = new THREE.Mesh(planes, standard('#ffffff', { vertexColors: true, side: THREE.DoubleSide, roughness: 1 }));
  foldedRows.castShadow = foldedRows.receiveShadow = true;
  plants.castShadow = true;
  parent.add(foldedRows, plants);
  // Rotate each rooted sprout in place, preserving its position in the furrow.
  const poses = plants.instanceMatrix.array.slice();
  return time => {
    const data = plants.instanceMatrix.array;
    for (let i = 0; i < plants.count; ++i) {
      const base = i * 16;
      const angle = Math.sin(time * 2.68 - poses[base + 12] * 3 + poses[base + 14]) * .22;
      const c = Math.cos(angle), s = Math.sin(angle);
      for (let j = base; j < base + 12; j += 4) {
        data[j] = c * poses[j] - s * poses[j + 1];
        data[j + 1] = s * poses[j] + c * poses[j + 1];
      }
    }
    plants.instanceMatrix.needsUpdate = true;
  };
}

function grainBundle(parent) {
  const grains = ['#d7ab54', '#e7c274', '#b68b43'].map(color => new THREE.Color(color));
  const shape = new THREE.SphereGeometry(1, 6, 4);
  const kernels = new THREE.InstancedMesh(shape, clay('#ffffff'), 84);
  const stalks = [];
  const grain = new THREE.Object3D();
  for (let index = 0; index < 12; index++) {
    const angle = index * 2.4;
    const x = Math.cos(angle), z = Math.sin(angle);
    const height = .45 + index % 6 * .044;
    const bow = .217 + .064 * Math.cos(index * 1.36);
    const tip = new THREE.Vector3(x * bow, height - .063, z * bow);
    const stem = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x * .113, 0, z * .113), new THREE.Vector3(x * .076, .24, z * .076),
      new THREE.Vector3(x * .137, height, z * .137), tip,
    ]);
    stalks.push(new THREE.TubeGeometry(stem, 9, .008, 4, false));
    for (let n = 0; n < 7; n++) {
      const tint = (n + index) % grains.length;
      grain.position.copy(stem.getPoint(.56 + .072 * n)).addScaledVector(new THREE.Vector3(-z, -.18, x), n % 2 ? .013 : -.014);
      grain.position.y -= .019;
      grain.scale.set(.0185, .035, .0155);
      grain.rotation.set(-z * .51, 0, x * .51);
      grain.updateMatrix();
      const item = index * 7 + n;
      kernels.setMatrixAt(item, grain.matrix);
      kernels.setColorAt(item, grains[tint]);
    }
  }
  parent.add(kernels);
  mergeMeshes(parent, stalks, standard('#bf9650', { roughness: 1 }));
  const twine = torus(parent, .089, .013, 0, .227, 0, clay('#dbcb9e'));
  twine.scale.y = .88;
  torus(parent, .081, .008, 0, .212, 0, clay('#ece2bb'));
}

function scatteredField(group, color, left, chapter, layout) {
  const x = left ? -1.44 : 1.42;
  const track = chapter.startsWith('race');
  const dry = chapter.startsWith('crow');
  const fieldWidth = 2.61;
  const fieldDepth = chapter === 'rabbit' && !left ? 3.10 : 2.99;
  const fieldZ = left ? .04 : .02;
  const outline = new THREE.Shape();
  const stepCount = 48;
  const offset = (left ? .7 : 2.2) + (chapter === 'rabbit' ? .66 : chapter === 'harvest' ? 1.25 : 0);
  const contour = channel => Math.sign(channel) * Math.abs(channel) ** .73;
  for (let i = 0; i < stepCount; i++) {
    const t = i / stepCount * 2 * Math.PI;
    const irregular = 1 + .055 * Math.cos(t * 3 + offset) + .048 * Math.sin(t * 5 + offset) + .017 * Math.sin(t * 9);
    const xx = contour(Math.cos(t)) * fieldWidth * .46 * irregular;
    const zz = contour(Math.sin(t)) * fieldDepth * .47 * irregular;
    if (i) outline.lineTo(xx, -zz);
    else outline.moveTo(xx, -zz);
  }
  outline.closePath();
  const earth = canvasMap((ctx, width, height) => {
    const wash = ctx.createLinearGradient(width * .1, 0, width * .8, height);
    wash.addColorStop(0, color);
    wash.addColorStop(.56, new THREE.Color(color).lerp(new THREE.Color(dry ? '#daae6d' : '#aab583'), .51).getStyle());
    wash.addColorStop(1, dry ? '#bf925c' : chapter === 'harvest' ? '#a1935f' : '#8c985f');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
    ctx.save();
    ctx.scale(width, height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (chapter === 'field' && left) {
      ctx.fillStyle = '#b18260';
      ctx.beginPath();
      ctx.moveTo(.08, .59);
      ctx.bezierCurveTo(.15, .36, .62, .25, .84, .40);
      ctx.bezierCurveTo(1.03, .55, .89, .83, .65, .89);
      ctx.bezierCurveTo(.41, .94, .10, .81, .08, .59);
      ctx.fill();
      for (let row = 0; row < 4; row++) {
        const y = .47 + row * .085;
        ctx.beginPath();
        ctx.moveTo(.19 - .012 * row, y + .035);
        ctx.bezierCurveTo(.32, y - .065, .65, y - .041, .85, y + .017);
        ctx.strokeStyle = ['#84593b7a', '#d5ac768a'][row % 2];
        ctx.lineWidth = .021;
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(left ? .38 : .15, 1.03);
      ctx.bezierCurveTo(left ? .34 : .18, .71, .53, .48, left ? .77 : .86, .07);
      ctx.lineWidth = chapter === 'rabbit' && !left ? .226 : .130;
      ctx.strokeStyle = '#d9bd858f';
      ctx.stroke();
      ctx.lineWidth *= .63;
      ctx.strokeStyle = '#ead29a7d';
      ctx.stroke();
    }
    ctx.restore();
    // Broken, overlapping strokes follow the sloping terraces.
    const random = randomSequence(left ? 3817 : 11219);
    // Transparent washes bleed together in the grass beside the path.
    for (let i = 0; i < 42; i++) {
      const a = i * 2.39996;
      const d = .32 + random() * .133;
      const x = (.5 + d * Math.cos(a)) * width;
      const y = (.5 + d * Math.sin(a)) * height;
      const r = 17 + random() * 55;
      const patch = ctx.createRadialGradient(x, y, 0, x, y, r);
      patch.addColorStop(0, i % 3 ? (dry ? '#a9682b4f' : '#34642c64') : '#f7d45873');
      patch.addColorStop(1, dry ? '#c9863a00' : '#61873400');
      ctx.fillStyle = patch;
      ctx.fillRect(x-r, y-r, 2*r, 2*r);
    }
    if (chapter === 'field' && left) {
      // A short furrow directly beneath the blade, on the same painted surface.
      ctx.save();
      ctx.scale(width, height);
      ctx.translate(.638, .84);
      ctx.rotate(-.12);
      ctx.scale(.105, .045);
      const soil = ctx.createRadialGradient(0, 0, .17, 0, 0, 1);
      soil.addColorStop(0, '#72462de0');
      soil.addColorStop(1, '#b56c3700');
      ctx.fillStyle = soil;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();
    }
    for (let pass = 0; pass < 730; pass++) {
      const x = random() * width, y = random() * height;
      const length = (pass < 180 ? 23 : 6) * (.33 + random());
      ctx.strokeStyle = ['#68843a3c', '#fcde7152', '#fff5c760', '#4d763a38', '#9fb05253'][pass % 5];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + length * .35, y - 2, x + length, y - 1 - length * .15);
      ctx.lineWidth = pass < 180 ? 3 : 1.2;
      ctx.stroke();
    }
    for (let i = 0; i < 530; i++) {
      ctx.fillStyle = ['#405c3b28', '#634c2b26', '#f3dfab56', '#f2dda21d'][i % 4];
      ctx.fillRect(random() * width, random() * height, 1 + random() * 4, .6 + random() * 1.35);
    }
    paperFibre(ctx, width, height, 1781, .70);
    if (!dry && !track && (layout || !left)) {
      const contacts = layout ? [...(left ? layout.contacts.left : layout.contacts.right)] :
        [[1.38, -.08, .53, .35, 1], [1.16, -.54, .98, .55, .48], [.69, .83, .34, .24, .52]];
      if (chapter === 'weeds') contacts.push([1.55, .64, .57, .38, .62]);
      if (!left && ['luck', 'waiting', 'weeds'].includes(chapter)) contacts.push([.66, .52, .44, .31, .76]);
      for (const [spotX, spotZ, radiusX, radiusZ, opacity] of contacts) {
        ctx.save();
        ctx.translate(((spotX - x) / fieldWidth + .5) * width, ((spotZ - fieldZ) / fieldDepth + .5) * height);
        ctx.scale(radiusX / fieldWidth * width, radiusZ / fieldDepth * height);
        const shadow = ctx.createRadialGradient(0, 0, .20, 0, 0, 1);
        shadow.addColorStop(0, layout ? '#3626198a' : '#34251555');
        shadow.addColorStop(.33, layout ? '#49352056' : '#49352037');
        shadow.addColorStop(1, '#49352000');
        ctx.fillStyle = shadow;
        ctx.globalAlpha = opacity;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
    }
  }, 384);
  // Die-cut terraces. Each concentric strip follows the same scalloped contour
  // as the printed grass. Restrict the relief to the margins to keep the playing
  // surface level for the animals and the path through the middle of the page.
  const contourPoints = outline.getPoints().slice(0, -1);
  const positions = [], colors = [], indices = [];
  const strata = [
    [1.052, .004, '#997040'], [1.052, .011, '#d9bb86'], [1.048, .014, '#f2d69f'],
    [1.029, .014, '#c69f5b'], [1.029, .021, dry ? '#ba7539' : '#737e39'],
    [1.020, .023, dry ? '#dfaa59' : '#acb456'], [1.00, .023, dry ? '#dbb672' : '#809745'],
    [1.00, .028, dry ? '#e8c380' : '#d5cf84'],
  ];
  for (const [layer, [scale, height, tint]] of strata.entries()) {
    const dye = new THREE.Color(tint);
    for (let i = 0; i < contourPoints.length; i++) {
      const p = contourPoints[i];
      const wave = Math.sin(i * .6545 + offset) * .53 + Math.cos(i * .3927 + offset) * .47;
      const width = scale + (scale - 1) * wave * .46;
      positions.push(p.x * width, height, -p.y * width);
      const value = .94 + .13 * wave;
      colors.push(dye.r * value, dye.g * value, dye.b * value);
      if (layer) {
        const a = (layer - 1) * contourPoints.length + i;
        const b = (layer - 1) * contourPoints.length + (i + 1) % contourPoints.length;
        const c = a + contourPoints.length, d = b + contourPoints.length;
        indices.push(a, c, b, c, d, b);
      }
    }
  }
  const edgeGeometry = new THREE.BufferGeometry();
  edgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  edgeGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  edgeGeometry.setIndex(indices);
  edgeGeometry.computeVertexNormals();
  const backing = new THREE.Mesh(edgeGeometry, standard('#fffdf4', {
    side: THREE.DoubleSide, flatShading: true, vertexColors: true, roughness: 1,
  }));
  backing.position.set(x, DECK, fieldZ);
  backing.receiveShadow = true;
  const surface = new THREE.ShapeGeometry(outline).rotateX(-Math.PI / 2);
  const { position, uv } = surface.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, .5 + position.getX(i) / fieldWidth, .5 - position.getZ(i) / fieldDepth);
  const grass = new THREE.Mesh(
    surface,
    standard('#fff7df', { map: earth, roughness: 1 }),
  );
  grass.position.set(x, DECK + .028, fieldZ);
  grass.receiveShadow = true;
  group.add(backing, grass);
  const grassTexture = foliage(new THREE.Color(color).lerp(new THREE.Color('#3b6343'), .56), 6, 4);
  const blades = new THREE.InstancedMesh(grassTexture.geometry, grassTexture.material, layout ? 20 : 23);
  const item = new THREE.Object3D();
  const ink = new THREE.Color();
  for (let i = 0; i < blades.count; i++) {
    const angle = i * 2.398;
    const radius = .51 + (i % 9) * .048;
    const bladeX = x + Math.cos(angle) * radius * 1.04;
    item.position.set(bladeX, DECK + .03, fieldZ + Math.sin(angle) * radius * 1.23);
    if (track && item.position.z > -.61 && item.position.z < .99) item.position.z = i % 2 ? -.79 : 1.09;
    if (dry && Math.abs(bladeX) < 1.73 && item.position.z > -.62 && item.position.z < .92)
      item.position.z = i % 2 ? -.83 : 1.08;
    item.rotation.y = angle + offset;
    const scale = (radius > .66 ? .39 : .17) + (i % 9) * .031;
    item.scale.set(scale, scale * (.77 + .24 * Math.cos(angle * .59)), scale);
    item.updateMatrix();
    blades.setMatrixAt(i, item.matrix);
    blades.setColorAt(i, ink.setScalar(.65 + .10 * (i % 5)));
  }
  group.add(blades);
}

function paperFeet(parent, places, span, color) {
  const positions = [], indices = [];
  for (const x of places) {
    const start = positions.length / 3;
    positions.push(x - span * .52, .004, -.014, x + span * .52, .004, -.014,
      x + span * .41, .004, .14, x - span * .44, .004, .154,
      x - span * .52, .066, -.014, x + span * .52, .066, -.014);
    indices.push(start, start + 3, start + 2, start, start + 2, start + 1,
      start, start + 1, start + 5, start, start + 5, start + 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const tabs = new THREE.Mesh(geometry, standard(color, { side: THREE.DoubleSide, roughness: 1 }));
  tabs.receiveShadow = true;
  parent.add(tabs);
}

function mountainContour(parent, color, width, height, side) {
  const outline = new THREE.Shape();
  const points = [[-.5, .04], [-.45, .30], [-.31, .43], [-.21, .65], [-.12, .79],
    [-.02, .97], [.13, .69], [.25, .76], [.36, .48], [.43, .43], [.5, .08]];
  if (side > 0) points.reverse();
  outline.moveTo(-width * .5, 0);
  for (const [x, y] of points) outline.lineTo(x * width * -side, y * height);
  outline.lineTo(width * .5, 0);
  outline.closePath();
  const edgeShape = new THREE.ExtrudeGeometry(outline, { depth: .021, bevelEnabled: true, bevelThickness: .006, bevelSize: .006, bevelSegments: 1 });
  const edge = new THREE.Mesh(edgeShape, clay('#d5c793'));
  edge.position.z = -.033;
  edge.castShadow = true;
  const faceShape = new THREE.ShapeGeometry(outline);
  const { position, uv } = faceShape.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / width + .5, position.getY(i) / height);
  const tint = canvasMap((ctx, w, h) => {
    const wash = ctx.createLinearGradient(0, 0, 0, h);
    wash.addColorStop(0, new THREE.Color(color).lerp(new THREE.Color('#e1d49b'), .36).getStyle());
    wash.addColorStop(.60, color);
    wash.addColorStop(1, new THREE.Color(color).lerp(new THREE.Color('#455b40'), .48).getStyle());
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
    for (let row = 0; row < 3; row++) {
      const y = h * (.68 + .105 * row);
      ctx.beginPath();
      ctx.moveTo(-8, y + h * .2);
      ctx.bezierCurveTo(w * .23, y - 4, w * .44, y - h * .24, w + 6, y - h * .12);
      ctx.strokeStyle = ['#f2e2b14b', '#394d3530', '#ece1b63a'][row];
      ctx.lineWidth = row === 1 ? 5 : 2;
      ctx.stroke();
    }
    paperFibre(ctx, w, h, 2043, .68);
  }, 192, 96);
  const face = new THREE.Mesh(faceShape, standard('#fffbe9', { map: tint, side: THREE.DoubleSide, roughness: 1 }));
  face.receiveShadow = true;
  parent.add(edge, face);
  paperFeet(parent, [-width * .28, width * .27], .27, '#b8aa79');
}

function illustrationPanel(parent, image, width, height, season, paint, vista) {
  const outline = new THREE.Shape();
  outline.moveTo(-width / 2, 0);
  outline.lineTo(-width / 2, height * .74);
  outline.quadraticCurveTo(-width * .5, height * .86, -width * .46, height * .87);
  outline.bezierCurveTo(-width * .35, height * .85, -width * .28, height * 1.05, -width * .15, height * .975);
  outline.bezierCurveTo(-width * .04, height * .91, width * .04, height * .88, width * .14, height * .945);
  outline.bezierCurveTo(width * .30, height * 1.06, width * .33, height * .88, width * .46, height * .86);
  outline.quadraticCurveTo(width * .50, height * .855, width * .50, height * .74);
  outline.lineTo(width / 2, 0);
  outline.closePath();
  const backingGeometry = new THREE.ExtrudeGeometry(outline, { depth: .035, bevelEnabled: false, curveSegments: 12 });
  const backing = new THREE.Mesh(backingGeometry, clay('#d3c395'));
  backing.position.z = -.041;
  backing.castShadow = true;
  parent.add(backing);
  const art = canvasMap((ctx, w, h) => {
    const iw = image.naturalWidth;
    const ih = image.naturalHeight;
    const horizon = { rabbit: .164, field: .21, cover: .205, luck: .205, waiting: .27, weeds: .22, harvest: .184, ending: .27 };
    if (vista) {
      const progress = Math.min(1, (Number(season.slice(-1)) || 0) / 6);
      const scale = .95 - Math.sin(Math.PI * progress) * .065;
      const cropWidth = vista.naturalHeight * width / height * scale;
      const cropHeight = vista.naturalHeight * scale;
      const origin = season.startsWith('crow') ? 1 - progress : progress;
      ctx.drawImage(vista, (vista.naturalWidth - cropWidth) * (.12 + origin * .76),
        (vista.naturalHeight - cropHeight) * .6, cropWidth, cropHeight, 0, 0, w, h);
    } else if (paint) paint(ctx, w, h, image);
    else ctx.drawImage(image, 0, 0, iw, ih * (horizon[season] ?? .18), 0, 0, w, h);
    ctx.fillStyle = season === 'harvest' ? '#e89c4e30' : season === 'waiting' ? '#bd703829' :
      (season === 'field' || season === 'rabbit' ? '#f1e9bc36' : '#f3e6bb2a');
    ctx.fillRect(0, 0, w, h);
    paperFibre(ctx, w, h, 1131, .46);
  }, vista ? 1024 : 896, vista ? 320 : 270);
  // Use the very same triangulation on the cut edge and the printed face.
  const faceGroup = backingGeometry.groups[0];
  const geometry = new THREE.BufferGeometry();
  const vertices = backingGeometry.attributes.position.array;
  const start = (faceGroup.start + faceGroup.count / 2) * 3;
  const front = vertices.slice(start, start + faceGroup.count / 2 * 3);
  geometry.setAttribute('position', new THREE.BufferAttribute(front, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(front.length / 3 * 2), 2));
  geometry.translate(0, 0, -.035);
  const uv = geometry.attributes.uv;
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    uv.setXY(i, positions.getX(i) / width + .5, positions.getY(i) / height);
  }
  const printedPaper = new THREE.Mesh(geometry, standard('#fffbeb', {
    map: art, emissive: '#e1dbc4', emissiveMap: art, emissiveIntensity: .17, roughness: .95,
  }));
  // A shallow tilt lets the reader see the sky even from above.
  for (const surface of [backingGeometry, geometry]) {
    const v = surface.attributes.position;
    for (let i = 0; i < v.count; ++i) {
      v.setZ(i, v.getZ(i) + v.getY(i) * .118);
    }
    surface.computeVertexNormals();
  }
  printedPaper.receiveShadow = true;
  parent.add(printedPaper);
  paperFeet(parent, [-width * .32, width * .32], .36, '#d0c095');
}

function meadowLayer(parent, image, ink, side, foreground = false) {
  const width = foreground ? .97 : side < 0 ? 1.14 : 1.30;
  const height = foreground ? .36 : side < 0 ? .21 : .23;
  const silhouette = new THREE.Shape();
  silhouette.moveTo(-width / 2, 0);
  silhouette.quadraticCurveTo(-width * .46, height * .10, -width * .38, height * .38);
  silhouette.quadraticCurveTo(-width * .31, height * .68, -width * .25, height * .59);
  silhouette.quadraticCurveTo(-width * .19, height * .52, -width * .14, height * .76);
  silhouette.quadraticCurveTo(-width * .07, height, -width * .012, height * .73);
  silhouette.quadraticCurveTo(width * .041, height * .51, width * .095, height * .57);
  silhouette.quadraticCurveTo(width * .18, height * .24, width * .26, height * .41);
  silhouette.quadraticCurveTo(width * .36, height * .53, width / 2, height * .08);
  silhouette.lineTo(width / 2, 0);
  silhouette.closePath();
  const edge = new THREE.Mesh(
    new THREE.ExtrudeGeometry(silhouette, { depth: .022, bevelEnabled: false, curveSegments: 8 }),
    clay('#d3c69a'),
  );
  edge.position.z = -.023;
  parent.add(edge);
  const front = new THREE.ShapeGeometry(silhouette, 10);
  for (let i = 0; i < front.attributes.position.count; i++) {
    front.attributes.uv.setXY(i, front.attributes.position.getX(i) / width + .5, front.attributes.position.getY(i) / height);
  }
  const dyed = canvasMap((ctx, w, h) => {
    const iw = image.naturalWidth;
    const ih = image.naturalHeight;
    ctx.fillStyle = ink;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = foreground ? .55 : .63;
    ctx.drawImage(image, iw * (side < 0 ? .025 : .785), ih * .59, iw * .19, ih * .21, 0, 0, w, h);
    ctx.globalAlpha = 1;
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#ffecb844');
    shade.addColorStop(.54, '#e5cc9412');
    shade.addColorStop(1, '#3f51373c');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
    paperFibre(ctx, w, h, 1906, .52);
  }, 324, 84);
  const paper = new THREE.Mesh(front, standard('#fcf6df', { map: dyed, roughness: .94, side: THREE.DoubleSide }));
  paper.castShadow = paper.receiveShadow = true;
  parent.add(paper);
  paperFeet(parent, [-width * .19, width * .22], .19, '#c5b780');
}

export function makeSouvenir(parent, id) {
  const coin = new THREE.Group();
  coin.position.set(0, .28, 0);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(.179, .179, .043, 24), standard('#b9813f', { metalness: .38 }));
  rim.rotation.x = Math.PI / 2;
  coin.add(rim);
  const face = new THREE.Mesh(new THREE.CircleGeometry(.157, 32), new THREE.MeshBasicMaterial({
    map: canvasMap((ctx, width) => paintSouvenir(ctx, id, width), 128, 128),
  }));
  face.position.z = .024;
  coin.add(face);
  parent.userData.token = coin;
  parent.add(coin);
}

function crossingRabbit(body, rabbit) {
  const start = new THREE.Vector3(-.86, 0, .87);
  const end = new THREE.Vector3(-.04, 0, -.30);
  const hopTime = 32 / 30; // 33 keys including the initial pose
  // The root, limbs and leaf burst must all sample the same playhead.
  rabbit.motionDrivesMixer = true;
  const contact = groundShadow(.85, .65);
  body.add(contact);
  const setContact = () => {
    contact.position.copy(rabbit.group.position);
    contact.position.y = .001;
  };
  const takeoffAngle = Math.atan2(end.x - start.x, end.z - start.z);
  const restingAngle = -.40;
  const idleAngle = -.59;
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -.052);
  leafShape.quadraticCurveTo(-.026, -.015, 0, .058);
  leafShape.quadraticCurveTo(.033, .015, 0, -.052);
  const leafGeometry = new THREE.ShapeGeometry(leafShape);
  const needles = ['#b2a34f', '#788849', '#e1aa58', '#c6bf79'].map(color => new THREE.Color(color));
  const leaves = new THREE.InstancedMesh(leafGeometry, standard('#ffffff', { side: THREE.DoubleSide, roughness: .8 }), 14);
  leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leaves.frustumCulled = false;
  leaves.raycast = () => {};
  for (let index = 0; index < leaves.count; index++) leaves.setColorAt(index, needles[index % needles.length]);
  const leaf = new THREE.Object3D();
  body.add(leaves);
  let elapsed = 0;
  let previous = 0;
  let hopping = false;
  let struck = false;
  let clock, pose;
  rabbit.resetMotion = reduced => {
    elapsed = previous = 0;
    hopping = false;
    struck = reduced;
    leaves.visible = false;
    rabbit.group.position.copy(reduced ? end : start);
    rabbit.group.rotation.y = reduced ? restingAngle : idleAngle;
    contact.material.opacity = 1;
    contact.scale.setScalar(1);
    setContact();
    pose = rabbit.playClip?.(reduced ? 'Rest' : 'Idle');
  };
  rabbit.setNarrationCue = (cue, reduced) => {
    clock = cue;
    rabbit.resetMotion(reduced);
  };
  rabbit.updateMotion = delta => {
    elapsed += delta;
    const time = clock ? clock.time() : elapsed;
    if (time + .18 < previous || (struck && time < (clock?.impact ?? 0))) rabbit.resetMotion(false);
    const elapsedSinceFrame = time - previous;
    previous = time;
    const impactAt = clock?.impact ?? hopTime + .28;
    const travelAt = impactAt - hopTime;
    const turn = smooth((time - travelAt + .23) / .39);
    if (!struck) rabbit.group.rotation.y = THREE.MathUtils.lerp(idleAngle, takeoffAngle, turn);
    if (time < travelAt) {
      rabbit.mixer?.setTime(time);
      return;
    }
    if (!hopping) {
      hopping = true;
      pose = rabbit.playClip?.('Hop', true);
    }
    // The hind feet push off at frame 6. Avoid sliding through the
    // crouch, then travel at nearly constant speed during the jump.
    const stride = THREE.MathUtils.clamp(((time - travelAt) * 30 - 5) / 27, 0, 1);
    const progress = stride < .12 ? stride * stride / .2256 : (stride - .06) / .94;
    rabbit.group.position.lerpVectors(start, end, progress);
    setContact();
    if (time >= impactAt && !struck) {
      struck = true;
      pose = rabbit.playClip?.('Impact', true);
      if (elapsedSinceFrame < .32) clock?.onImpact?.();
    }
    const after = time - impactAt;
    // Seek only the active clip. Resetting a clamped mixer every frame
    // would rewind the resting pose once the impact clip finishes.
    if (pose) {
      pose.time = Math.min(pose.getClip().duration, struck ? after : time - travelAt);
      rabbit.mixer.update(0);
    }
    if (struck) rabbit.group.rotation.y = THREE.MathUtils.lerp(takeoffAngle, restingAngle, smooth(after / .43));
    const rising = (time - travelAt) * 30;
    const height = struck ? .47 * Math.sin(Math.PI * Math.min(1, after/.62)) :
      smooth((rising - 5) / 6) * (1 - smooth((rising - 11) / 16));
    contact.material.opacity = 1 - .49 * height;
    contact.scale.setScalar(1 + .19 * height);
    leaves.visible = after >= 0 && after < .83;
    if (leaves.visible) {
      for (let index = 0; index < leaves.count; index++) {
        const direction = index * 2.40;
        const force = .35 + index % 5 * .125;
        leaf.position.set(end.x + .22 + Math.cos(direction) * after * force, Math.max(.018, .14 + after * (1.38 + index % 3 * .33) - after ** 2 * 2.3), end.z - .14 + Math.sin(direction) * after * force);
        leaf.rotation.set(after * (4 + index % 5), direction + after * 3.5, direction - after * (5 + index % 4));
        leaf.scale.setScalar(.72 + index % 4 * .1);
        leaf.updateMatrix();
        leaves.setMatrixAt(index, leaf.matrix);
      }
      leaves.instanceMatrix.needsUpdate = true;
    }
  };
  rabbit.resetMotion(false);
}

export const STORY_PINS = {
  boat: ['boat', 'fish', 'mark', 'river', 'guest'],
  jar: ['butterfly', 'jar', 'kid', 'stone', 'water'],
  race: ['rabbit', 'start', 'tree', 'turtle', 'finish'],
  crow: ['sun', 'bottle', 'beak', 'pebble', 'crow'],
};

const PINS = {
  1: ['hat', -1.68, .99],
  2: ['hoe', -1.80, .76],
  3: ['ears', 1.37, .82],
  4: ['stump', 1.22, 1.13],
  6: ['rice', .75, .98],
};

const PLATES = {
  cover: ['Idle', 'Idle', '#9eb878', -.73, .29, 1.63, .61],
  field: ['Hoe', null, '#a5b77c', -1.11, .52, 1.46, .19],
  rabbit: ['Idle', 'Hop', '#acb77d', -1.49, -.22, 1.38, .24],
  luck: ['Hold', 'Rest', '#9dab6b', .67, .64, -.35, .77],
  waiting: ['Sit', null, '#a9a271', .66, .46, 1.58, .54],
  weeds: ['Sit', null, '#799362', .62, .40, 1.47, .66],
  harvest: ['Harvest', null, '#baab70', -.44, .35, 1.58, .62],
  ending: ['Walk', null, '#a7ae73', -.62, .44, 1.63, .63],
};

const SCENERY = {
  cover: ['#9aab75', '#63836a', false],
  field: ['#9aac76', '#618561', true],
  rabbit: ['#91a46d', '#638460', true],
  luck: ['#a1ac70', '#6b8863', false],
  waiting: ['#bda368', '#89866a', true],
  weeds: ['#90a06a', '#648266', true],
  harvest: ['#c7aa6b', '#8a9465', true],
  ending: ['#a7ad78', '#6d886b', true],
};

const HERO_LAYOUTS = {
  field: {
    backdrop: [4.99, 1.55], farmer: [1.20, -.27], stump: [2.02, -.77, .73], ridge: [1.49, -.49, 1.02],
    seedling: [.74, .70, .78],
    contacts: {
      left: [[-1.11, .52, .61, .42, .88], [-.96, .86, .49, .28, .50]],
      right: [[2.02, -.77, .39, .27, .81], [1.49, -.17, .94, .70, .56], [.74, .70, .35, .24, .59]],
    },
  },
  rabbit: {
    backdrop: [4.99, 1.54], farmer: [.96, .29], stump: [1.89, -.47, 1.17], ridge: [-1.25, -.96, .71],
    seedling: [2.09, .71, .71],
    contacts: {
      left: [[-1.49, -.22, .50, .28, .78], [-1.25, -.96, .85, .43, .52]],
      right: [[1.89, -.47, .64, .39, .94], [2.09, .71, .35, .24, .59]],
    },
  },
};

function isPlate(page) {
  return typeof page?.id === 'string' && Object.hasOwn(PLATES, page.id);
}

export function makeBookPage(page, index, image, actors, instantiateActor, landscape, printer, vista) {
  const group = new THREE.Group();
  const parts = [];
  const objects = new Map();
  const live = [];
  const plate = isPlate(page) ? PLATES[page.id] : [null, null, '#a4b578', 0, 0, 0, 0];
  const [farmerClip, rabbitClip, fieldColor, fx, fz, rx, rz] = plate;
  const layout = Object.hasOwn(HERO_LAYOUTS, page.id) ? HERO_LAYOUTS[page.id] : null;
  const original = page.image === `media/${page.id === 'ending' ? 'tomorrow' : page.id}.webp`;
  const alternate = Object.hasOwn(STORY_PINS, page.storyId);
  const print = printer.print(image, !alternate && (!original || !farmerClip), alternate || Boolean(farmerClip));

  function fold(x, z, key, add, angle = 0, delay = 0) {
    const { fold, body } = stageBody(group, x, z, key, objects, angle);
    parts.push({ fold, delay });
    add(body);
    return body;
  }

  if (farmerClip) {
    const [hill, farHill, pageLandscape] = SCENERY[page.id];
    const panorama = pageLandscape && original && image ? image : landscape;
    if (panorama) {
      const [width, height] = layout?.backdrop ?? [4.99, 1.57];
      fold(0, -1.59, null, body => illustrationPanel(body, panorama, width, height, page.id), 0, .055);
    }
    const horizonHeight = page.id === 'rabbit' ? .60 : .51;
    fold(-1.24, -1.33, null, body => mountainContour(body, farHill, 2.19, horizonHeight, -1), -.12, .09);
    fold(1.20, -1.24, null, body => mountainContour(body, hill, 2.25, horizonHeight * .87, 1), .125, .12);
    scatteredField(group, fieldColor, false, page.id, layout);
    scatteredField(group, fieldColor, true, page.id, layout);
    const random = randomSequence(2177 + index * 87);
    fold(-2.32, -.83, null, body => orchard(body, page.id, random), -.09, .109);
    // Keep a clear opening for the rabbit's landing and each interactive token.
    const banks = [[-2.22, .08, .94, .89], [-2.05, 1.02, .79, .34],
      [1.88, 1.09, 1.06, -.29], [2.30, .24, .82, -.99], [.31, -.95, 1, .06]];
    for (const [x, z, size, angle] of banks) {
      fold(x, z, null, body => {
        meadowBank(body, page.id, random);
        body.scale.setScalar(size);
      }, angle, .18 + random() * .095);
    }
    if (page.id === 'rabbit') {
      fold(2.26, .33, null, body => cluster(body, '#537549', 8, 1.54, .71), .39, .18);
      fold(.71, .68, null, body => cluster(body, '#678556', 4, .76, .62), -.31, .19);
    }
  }

  let farmerUsesHoe = false;
  if (farmerClip) {
    let fixture;
    const farmer = fold(fx, fz, 'farmer', body => {
      fixture = instantiateActor(actors.farmer, farmerClip, 'farmer');
      body.add(fixture.group);
      body.userData.reactionAnchor = fixture.group.getObjectByName('Head');
      live.push(fixture);
    }, -.18, .13);
    if (layout) {
      farmer.scale.setScalar(layout.farmer[0]);
      farmer.rotation.y = layout.farmer[1];
    } else if (page.id === 'cover') farmer.rotation.y = .21;
    if (page.id === 'field') farmerUsesHoe = workingHoe(farmer, fixture, objects);
    if (page.id === 'ending') farmerUsesHoe = attachHoe(farmer, fixture, objects);
    if (page.id === 'luck' && rabbitClip) {
      const rabbit = instantiateActor(actors.rabbit, rabbitClip, 'rabbit');
      rabbit.group.scale.setScalar(.76);
      const holder = new THREE.Group();
      holder.position.set(.20, .89, .37);
      holder.rotation.set(.12, -.83, -.69);
      holder.userData.hotspot = 'rabbit';
      holder.userData.reactionAnchor = rabbit.group.getObjectByName('RabbitHead') ?? rabbit.group.getObjectByName('Rabbit.Head');
      holder.add(rabbit.group);
      farmer.add(holder);
      objects.set('rabbit', holder);
      live.push(rabbit);
    }
    directFarmer(fixture, page.id, objects.get('rabbit'));
  }

  if (rabbitClip && page.id !== 'luck') {
    fold(rx, rz, 'rabbit', body => {
      const rabbit = instantiateActor(actors.rabbit, rabbitClip, 'rabbit');
      body.add(rabbit.group);
      body.userData.reactionAnchor = rabbit.group.getObjectByName('RabbitHead') ?? rabbit.group.getObjectByName('Rabbit.Head');
      if (page.id === 'rabbit') {
        rabbit.group.scale.setScalar(1.43);
        crossingRabbit(body, rabbit);
      }
      live.push(rabbit);
    }, page.id === 'rabbit' ? 0 : -.31, .25);
  }

  if (farmerClip) {
    const [stumpX, stumpZ, stumpSize] = layout?.stump ?? [1.31, -.14, 1];
    fold(stumpX, stumpZ, 'stump', body => {
      stump(body);
      body.scale.setScalar(stumpSize);
    }, .1, .11);
    if (page.id !== 'luck' && !farmerUsesHoe) {
      fold(-1.71, .92, 'hoe', body => {
        hoe(body, .76);
        body.rotation.z = -.61;
        body.userData.canDrag = page.id === 'waiting' || page.id === 'weeds';
      }, -.12, .22);
    }
    const [ridgeX, ridgeZ, ridgeSize] = layout?.ridge ?? [1.15, -.53, 1];
    let wind;
    fold(ridgeX, ridgeZ, 'ridge', body => {
      wind = terrace(body, page.id === 'harvest', page.id === 'field');
      body.scale.setScalar(ridgeSize);
    }, -.03, .08);
    const [seedlingX, seedlingZ, seedlingSize] = layout?.seedling ?? [.68, .83, 1];
    fold(seedlingX, seedlingZ, 'seedling', body => cluster(body, '#678e50', 5, .71, .54 * seedlingSize), 0, .16);
    if (page.id === 'weeds') {
      fold(1.55, .64, 'weeds', body => cluster(body, '#65794b', 10, 1.62, 1.13), .32, .27);
      fold(.37, -.42, null, body => cluster(body, '#809150', 7, 1.19), .32, .26);
    }
    if (page.id === 'harvest') {
      fold(1.74, .81, 'rice', body => {
        grainBundle(body);
        body.userData.canDrag = true;
      }, 0, .26);
      fold(.70, .20, null, grainBundle, 0, .23);
      fold(2.02, -.08, null, grainBundle, 0, .17);
    }
    const weeds = objects.get('weeds');
    let age = 0;
    live.push({
      group,
      resetMotion(reduced) {
        age = 0;
        wind(0);
        if (weeds) weeds.scale.y = reduced ? 1.13 : .35;
      },
      updateMotion(delta) {
        age += delta;
        wind(age);
        if (weeds) weeds.scale.y = .35 + .78 * smooth(age / 4.6);
      },
    });
  }
  const [key, x, z] = PINS[index] ?? [];
  const pin = alternate ? { key: STORY_PINS[page.storyId][index - 1], x: 1.77, z: 1.21 }
    : { key: farmerClip && key, x, z };
  if (alternate) {
    const create = ['race', 'crow'].includes(page.storyId) ? makeWoodlandStory : makeOtherStory;
    const helpers = { sharedTexture: printer.sharedTexture, foliage, cluster, wildflowers, stump, meadowBank, orchard, clay,
      illustrationPanel: (node, art, w, h, id, paint) => illustrationPanel(node, art, w, h, id, paint, vista),
      mountainContour, scatteredField, meadowLayer, randomSequence, DECK };
    create({ page, index, image, actors, instantiateActor, landscape, fold, objects, live, group, pin, helpers });
  }
  if (pin.key) {
    const { key, x, z } = pin;
    fold(x, z, `pin-${key}`, body => makeSouvenir(body, key), 0, .26);
  }

  if (farmerClip || alternate) addBreeze({page,index,fold,group,live,objects});

  let emergence = 0;
  function emerge(progress) {
    progress = THREE.MathUtils.clamp(progress, 0, 1);
    if (progress === emergence) return;
    emergence = progress;
    group.visible = progress > .005;
    if (!group.visible) return;
    for (const { fold, delay } of parts) {
      const rise = smooth((progress - delay) / (1 - delay));
      fold.visible = rise > .008;
      // Each cross-section rotates about its own paper foot. A rigid rotation
      // of the entire diorama would push the near half through the page.
      const {x,y,z} = fold.position;
      const reach = Math.max(.08, Math.min(1, (1.90-z)*.49));
      const tilt = (1-rise) * Math.PI * .5;
      fold.matrixAutoUpdate = false;
      fold.matrix.set(1,0,0,x,
        0,Math.max(.001, Math.cos(tilt)),0,y,
        0,reach*Math.sin(tilt),1,z,
        0,0,0,1);
      fold.matrixWorldNeedsUpdate = true;
    }
  }

  group.visible = false;
  return { group, objects, live, ...print, emerge };
}
