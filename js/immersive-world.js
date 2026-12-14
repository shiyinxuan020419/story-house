import { paintValley } from './shelf-landscape.js';
import { shelfRacers } from './woodland-scenes.js?v=20261214.7';
import * as THREE from '../vendor/three-0.187.0/three.module.js';

export const READING_POSITION = new THREE.Vector3(13.5, 1.87, 1.3);
export const SHELF_ELM = '#805337';
export const SHELF_DISPLAY_Y = 4.30;
const EDITIONS = {
  stump: { title: '守株待兔', cloth: '#145842', light: '#2e8268', dark: '#103526', petal: '#fbab84', wash: '#ffefcd', corners: 6 },
  boat: { title: '刻舟求剑', cloth: '#214e83', light: '#3b8ca6', dark: '#142959', petal: '#b0ebf8', wash: '#dff4fa', corners: [6, 6, 64, 64] },
  jar: { title: '司马光击瓮', cloth: '#95303a', light: '#c64d3d', dark: '#6a1723', petal: '#ffc46b', wash: '#fff1d7', corners: [52, 52, 6, 6] },
  race: { title: '龟兔赛跑', cloth: '#bb571c', light: '#ed993c', dark: '#702914', petal: '#ffcc73', wash: '#ffefc1', corners: 29 },
  crow: { title: '乌鸦喝水', cloth: '#643d71', light: '#9e6082', dark: '#3a1e4d', petal: '#ffbaca', wash: '#fae9fa', corners: [6, 6, 86, 86] },
};

export function canvasMap(draw, width = 512, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function drawCrop(context, image, x, y, width, height) {
  if (!image) return;
  const ratio = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const cropWidth = width / ratio;
  const cropHeight = height / ratio;
  context.drawImage(image, (image.naturalWidth - cropWidth) / 2, (image.naturalHeight - cropHeight) / 2, cropWidth, cropHeight, x, y, width, height);
}

function grain(context, width, height, color, alpha, count) {
  let seed = 87491;
  context.fillStyle = color;
  context.globalAlpha = alpha;
  for (let index = 0; index < count; index++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const x = (seed / 4294967296) * width;
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const y = (seed / 4294967296) * height;
    context.fillRect(x, y, index % 6 + 1, index % 2 + 1);
  }
  context.globalAlpha = 1;
}

function woodTexture() {
  const texture = canvasMap((ctx, width, height) => {
    const seams = [0, 89, 204, 300, 409, height];
    const boards = ['#ba9273', '#c49e7c', '#be9976', '#c6a280', '#bd9775'];
    const knots = [[148, 54, 61, 12], [685, 256, 84, 16], [392, 387, 45, 8]];
    for (let board = 0; board < boards.length; board++) {
      const from = seams[board];
      const to = seams[board + 1];
      const bevel = ctx.createLinearGradient(0, from, 0, to);
      bevel.addColorStop(0, '#8a634e');
      bevel.addColorStop(.034, '#d3ad86');
      bevel.addColorStop(.23, boards[board]);
      bevel.addColorStop(.97, boards[board]);
      bevel.addColorStop(1, '#a27a60');
      ctx.fillStyle = bevel;
      ctx.fillRect(0, from, width, to - from);
    }
    for (let row = 0; row < 205; row++) {
      const y = row * 2.5;
      ctx.strokeStyle = row % 12 === 0 ? '#6e4e383b' : row % 3 ? '#56331c1f' : '#e5caab59';
      ctx.lineWidth = row % 7 === 0 ? 1.25 : .62;
      ctx.beginPath();
      for (let x = 0; x <= width; x += 8) {
        let line = y + Math.sin(x * .011 + row * .073) * (1.5 + (row % 5) * .35) + Math.sin(x * .004 + row) * 4;
        for (const [cx, cy, horizontal, vertical] of knots) {
          const dx = (x - cx) / horizontal;
          const dy = (y - cy) / vertical;
          line += Math.sign(dy) * vertical * Math.exp(-dx * dx - dy * dy * .48) * .62;
        }
        if (x) ctx.lineTo(x, line);
        else ctx.moveTo(x, line);
      }
      ctx.stroke();
    }
    for (const [cx, cy, horizontal, vertical] of knots) {
      for (let ring = 2; ring <= 5; ring++) {
        ctx.strokeStyle = ring % 2 ? '#764f4049' : '#e4bb944a';
        ctx.lineWidth = ring < 4 ? 1.1 : .8;
        ctx.beginPath();
        ctx.ellipse(cx, cy, horizontal * ring / 6, vertical * ring / 6, .025, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Alternating bands of darker earlywood and warm sapwood.
    for (let row = 0; row < 52; row++) {
      const y = row * 10;
      ctx.lineWidth = 2 + (row % 4);
      ctx.strokeStyle = row % 3 ? '#824a2510' : '#fff1b119';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(328, y - 14 * Math.cos(row * .28), 766, y + 15 * Math.cos(row * .2), width, y);
      ctx.stroke();
    }
    grain(ctx, width, height, '#472e1c', .078, 11500);
    grain(ctx, width, height, '#f4d9b4', .055, 11500);
  }, 1024, 512);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

// The same stamp appears in the binding and on the corners of the desk blotter.
function leafSpray(ctx, x, y, scale, rotation, ink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(scale, scale);
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(25, -12, 69, -6);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const a = i * 14 + 7;
      const b = -2 - Math.sin(i * .65) * 5;
      ctx.beginPath();
      ctx.moveTo(a, b);
      ctx.quadraticCurveTo(a + 2, b + side * 13, a + 16, b + side * 16);
      ctx.quadraticCurveTo(a + 14, b + side * 4, a, b);
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.ellipse(70, -6, 12, 4.2, .06, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function flower(ctx, x, y, r, color, center) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(0, -r * .54, r * .38, r * .58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.PI * .4);
  }
  ctx.fillStyle = center;
  ctx.beginPath();
  ctx.arc(0, 0, r * .29, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Balance over two lines in Latin editions. Keep short CJK titles on one line.
function titleLines(title) {
  if (title === 'のどの渇いたカラス') return ['のどの渇いた', 'カラス'];
  if (title.includes('\n')) return title.split('\n', 2);
  const words = title.split(/\s+/);
  if (words.length === 1) {
    if (title.length <= 8) return [title];
    const middle = Math.ceil(title.length / 2);
    return [title.slice(0, middle), title.slice(middle)];
  }
  if (title.length < 12) return [title];
  let split = 1;
  for (let i = 2; i < words.length; i++) {
    const gap = j => Math.abs(words.slice(0, j).join(' ').length - title.length / 2);
    if (gap(i) < gap(split)) split = i;
  }
  return [words.slice(0, split).join(' '), words.slice(split).join(' ')];
}

function printBinding(ctx, image, edition, title, fullCover) {
  ctx.save();
  ctx.scale(ctx.canvas.width / 512, ctx.canvas.height / 700);
  const cloth = ctx.createLinearGradient(0, 0, 512, 520);
  cloth.addColorStop(0, edition.light);
  cloth.addColorStop(.47, edition.cloth);
  cloth.addColorStop(1, edition.dark);
  ctx.fillStyle = cloth;
  ctx.fillRect(0, 0, 512, 700);
  // Short changes of value catch the light along the metallic edges.
  const foil = ctx.createLinearGradient(9, 0, 490, 319);
  foil.addColorStop(0, '#b87739');
  foil.addColorStop(.08, '#fff1ae');
  foil.addColorStop(.12, '#f2be58');
  foil.addColorStop(.25, '#ac6530');
  foil.addColorStop(.39, '#f4cf68');
  foil.addColorStop(.45, '#fff4b1');
  foil.addColorStop(.49, '#edb454');
  foil.addColorStop(.72, '#b26725');
  foil.addColorStop(.85, '#ffda79');
  foil.addColorStop(.96, '#fff4bd');
  foil.addColorStop(1, '#c89342');
  ctx.strokeStyle = foil;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(32, 13, 465, 674);
  ctx.lineWidth = 1.1;
  ctx.strokeRect(37, 18, 455, 664);
  const frame = new Path2D();
  const top = fullCover ? 26 : 219;
  frame.roundRect(45, top, 439, 650 - top, edition.corners);
  ctx.save();
  ctx.clip(frame);
  if (image) {
    drawCrop(ctx, image, 44, top, 441, 650 - top);
    if (fullCover) {
      const wash = ctx.createLinearGradient(0, 26, 0, 244);
      wash.addColorStop(0, edition.wash + '55');
      wash.addColorStop(.48, edition.wash + 'be');
      wash.addColorStop(1, edition.wash + '00');
      ctx.fillStyle = wash;
      ctx.fillRect(45, 26, 439, 218);
    }
  } else {
    flower(ctx, 264, 408, 77, foil, edition.dark);
    leafSpray(ctx, 253, 499, 1.5, -2.5, foil);
    leafSpray(ctx, 275, 499, 1.5, -.64, foil);
  }
  ctx.restore();
  // A blind-pressed line casts a soft shadow into the inset painting.
  ctx.save();
  ctx.clip(frame);
  ctx.shadowColor = '#33121460';
  ctx.shadowBlur = 7;
  ctx.shadowOffsetY = 2;
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#6d4a2e';
  ctx.stroke(frame);
  ctx.restore();
  ctx.strokeStyle = '#381b1666';
  ctx.lineWidth = 8;
  ctx.stroke(frame);
  ctx.strokeStyle = foil;
  ctx.lineWidth = 4;
  ctx.stroke(frame);

  const lines = titleLines(title);
  const single = lines.length === 1;
  const ink = fullCover && image ? edition.dark : '#fff3ca';
  ctx.save();
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.shadowColor = fullCover && image ? '#fff4d8' : '#301427';
  ctx.shadowOffsetY = 3;
  ctx.shadowBlur = 1.5;
  const font = /[ぁ-ヿ]/.test(title)
    ? '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif CJK JP", serif'
    : 'Georgia, "Book Song", "Songti SC", "Noto Serif CJK SC", serif';
  ctx.font = `bold ${single ? 91 : 61}px ${font}`;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = ink;
  lines.forEach((line, i) => {
    const y = single ? 160 : 117 + 61 * i;
    ctx.strokeText(line, 264, y, 396);
    ctx.fillText(line, 264, y, 396);
  });
  ctx.restore();

  const accent = fullCover && image ? edition.cloth : foil;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(264, 0);
    ctx.scale(side, 1);
    leafSpray(ctx, 19, 668, .70, .03, foil);
    leafSpray(ctx, 15, 58, .53, .1, accent);
    ctx.restore();
  }
  flower(ctx, 264, 56, 12, accent, '#f8c760');
  flower(ctx, 264, 664, 13, edition.petal, '#fff2bd');
  grain(ctx, 512, 700, '#1b1513', .07, 6200);
  grain(ctx, 512, 700, '#fff3ca', .08, 4100);

  // A shallow shadow on either side of the pressed hinge reads at shelf scale.
  const hinge = ctx.createLinearGradient(0, 0, 31, 0);
  hinge.addColorStop(0, '#130f1c9c');
  hinge.addColorStop(.29, '#fffad63c');
  hinge.addColorStop(.56, '#fffad608');
  hinge.addColorStop(.75, '#140d1e93');
  hinge.addColorStop(.86, '#fffad652');
  hinge.addColorStop(1, '#fffad600');
  ctx.fillStyle = hinge;
  ctx.fillRect(0, 0, 31, 700);
  ctx.fillStyle = foil;
  for (const y of [44, 53, 644, 653]) ctx.fillRect(0, y, 20, 4);
  // Foil corner mounts and two short stitched lines along the cloth hinge.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    ctx.save();
    ctx.translate(sx < 0 ? 501 : 28, sy < 0 ? 690 : 10);
    ctx.scale(sx, sy);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(50, 0);
    ctx.quadraticCurveTo(45, 11, 26, 12);
    ctx.quadraticCurveTo(20, 24, 12, 26);
    ctx.quadraticCurveTo(11, 45, 0, 50);
    ctx.closePath();
    const gold = ctx.createLinearGradient(0, 0, 31, 25);
    gold.addColorStop(0, '#f8cb75');
    gold.addColorStop(.18, '#e4ac52');
    gold.addColorStop(.41, '#fff1b4');
    gold.addColorStop(.6, '#dda44b');
    gold.addColorStop(.95, '#ba7233');
    ctx.fillStyle = gold;
    ctx.shadowColor = '#25100a95';
    ctx.shadowBlur = 2;
    ctx.shadowOffsetY = 1;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#693319';
    ctx.lineWidth = 1;
    ctx.stroke();
    flower(ctx, 9, 9, 5, edition.dark, '#ffefba');
    ctx.strokeStyle = '#fffae2b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(3, 36);
    ctx.lineTo(3, 3);
    ctx.lineTo(36, 3);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#1b0b1259';
  ctx.fillRect(11, 68, 1, 566);
  ctx.fillRect(21, 0, 2, 700);
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = '#efc584b0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(13, 71);
  ctx.lineTo(13, 629);
  ctx.stroke();

  ctx.restore();
}

export function editionCover(image, storyId, fullCover, title) {
  const edition = EDITIONS[storyId] ?? EDITIONS.stump;
  return canvasMap(ctx => printBinding(ctx, image, edition, title || edition.title, fullCover), 640, 875);
}

export function standard(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, ...extra });
}

export function box(parent, width, height, depth, x, y, z, material, shadow = true) {
  const shape = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  shape.position.set(x, y, z);
  shape.castShadow = shadow;
  shape.receiveShadow = true;
  parent.add(shape);
  return shape;
}

// Round only the mouldings and book boards, leaving the exported box primitive
// cheap for the many small pieces of the paper scenes.
function easedBox(parent, width, height, depth, x, y, z, material, shadow = true, fillet = .025) {
  const radius = Math.min(fillet, width * .47, height * .47, depth * .47);
  const geometry = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5);
  const { position, normal, uv } = geometry.attributes;
  const inset = new THREE.Vector3(width, height, depth).multiplyScalar(.5).addScalar(-radius);
  const point = new THREE.Vector3();
  const face = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const curve = v => Math.sign(v) * Math.max(0, (Math.abs(v) - .1) / .4) ** 1.27;
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    face.fromBufferAttribute(normal, i);
    direction.set(curve(point.x), curve(point.y), curve(point.z)).normalize();
    point.set(Math.sign(point.x), Math.sign(point.y), Math.sign(point.z))
      .multiply(inset).addScaledVector(direction, radius);
    normal.setXYZ(i, direction.x, direction.y, direction.z);
    position.setXYZ(i, point.x, point.y, point.z);
    const u = face.x ? -face.x * point.z / depth : (face.z || 1) * point.x / width;
    const v = face.y ? -face.y * point.z / depth : point.y / height;
    uv.setXY(i, u + .5, v + .5);
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// A lathe follows the actual profile of the turned wood or metal. Drives the
// contours of the lamp, drawer pulls and book spines without stacking cylinders.
function turned(parent, section, material, x, y, z, segments = 32) {
  const geometry = new THREE.LatheGeometry(section.map(([r, h]) => new THREE.Vector2(r, h)), segments);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function boundSpine(parent, edition) {
  const spineMap = canvasMap((ctx, w, h) => {
    ctx.fillStyle = edition.cloth;
    ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, edition.dark, .22, 2500);
    grain(ctx, w, h, edition.light, .26, 2800);
    for (let i = 0; i < w; i += 3) {
      ctx.fillStyle = i % 2 ? '#ffe7b414' : '#31150615';
      ctx.fillRect(i, 0, 1, h);
    }
    const foil = ctx.createLinearGradient(0, 0, w, 0);
    foil.addColorStop(0, '#ab7643');
    foil.addColorStop(.35, '#ffecac');
    foil.addColorStop(.58, '#cc8b45');
    foil.addColorStop(.74, '#fff2b7');
    foil.addColorStop(1, '#b27c34');
    ctx.fillStyle = foil;
    for (const y of [32, 119, h - 119, h - 32]) {
      ctx.fillRect(0, y - 7, w, 2);
      ctx.fillRect(0, y - 2, w, 4);
      ctx.fillRect(0, y + 5, w, 2);
    }
    flower(ctx, w * .75, h / 2, 16, foil, '#b04e31');
    leafSpray(ctx, w * .75, h / 2 + 20, .7, 1.58, foil);
    leafSpray(ctx, w * .75, h / 2 - 20, .7, -1.55, foil);
  }, 192, 512);
  const profile = [[0, -.805], [.097, -.805], [.106, -.8]];
  for (const center of [-.704, -.431, .431, .704]) {
    profile.push([.106, center - .023], [.113, center - .013], [.114, center + .013], [.106, center + .023]);
  }
  profile.push([.106, .8], [.097, .805], [0, .805]);
  const spine = turned(parent, profile, standard('#ffffff', { map: spineMap, roughness: .63 }), -.552, 0, 0, 24);
  spine.scale.x = .54;
  const { position, uv } = spine.geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setY(i, .5 + position.getY(i) / 1.61);
}

function coverPlate() {
  const w = 1.18, h = 1.61;
  const shape = new THREE.Shape();
  const a = w / 2, b = h / 2;
  shape.moveTo(-a, -b);
  shape.lineTo(a - .026, -b);
  shape.quadraticCurveTo(a, -b, a, -b + .026);
  shape.lineTo(a, b - .026);
  shape.quadraticCurveTo(a, b, a - .026, b);
  shape.lineTo(-a, b);
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 4);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / w + .5, position.getY(i) / h + .5);
  geometry.parameters.width = w;
  geometry.parameters.height = h;
  return geometry;
}

function cylinder(parent, top, base, height, position, material) {
  const object = new THREE.Mesh(new THREE.CylinderGeometry(top, base, height, 20), material);
  object.position.set(...position);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function floorPrint(color, strength) {
  const map = canvasMap((ctx, size) => {
    const halo = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    halo.addColorStop(0, color + 'ff');
    halo.addColorStop(.31, color + '80');
    halo.addColorStop(.65, color + '22');
    halo.addColorStop(1, color + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);
  }, 96);
  return new THREE.MeshBasicMaterial({ map, transparent: true, opacity: strength, depthWrite: false, toneMapped: false });
}

function layPrint(parent, material, x, y, z, width, depth) {
  const print = new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), material);
  print.position.set(x, y, z);
  parent.add(print);
  return print;
}

function plant(parent, x, y, z, tone = 'celadon') {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  const potColors = tone === 'celadon' ? ['#93a697', '#cad5ad', '#596e63'] : ['#b96d4c', '#d99c72', '#956548'];
  const potteryColors = potColors.map(value => new THREE.Color(value));
  const ceramic = canvasMap((ctx, w, h) => {
    ctx.fillStyle = '#fff8ea';
    ctx.fillRect(0, 0, w, h);
    const accent = tone === 'celadon' ? '#2e6774' : '#ac6a51';
    const ink = tone === 'celadon' ? '#779a97' : '#dca385';
    ctx.lineWidth = 3;
    ctx.strokeStyle = accent;
    for (const y of [49, 57, 183, 190]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const x = i * w / 8 + 32;
      flower(ctx, x, 117, 19, accent, '#e8bf74');
      leafSpray(ctx, x - 14, 94, .27, -1.9, ink);
      leafSpray(ctx, x + 14, 142, .27, 1.34, ink);
    }
    grain(ctx, w, h, '#915f40', .11, 3100);
  }, 512, 256);
  const vessel = standard('#fffdf4', { map: ceramic, roughness: .29, vertexColors: true });

  const profile = [[.08, 0], [.195, 0], [.205, .05], [.231, .085], [.258, .17],
    [.275, .265], [.269, .336], [.266, .365], [.262, .379], [.255, .39], [.256, .415], [.272, .429], [.271, .451],
    [.241, .455], [.228, .419], [.236, .35], [.234, .30], [.16, .24], [0, .24]];
  const turnedClay = new THREE.LatheGeometry(profile.map(([radius, level]) => new THREE.Vector2(radius, level)), 32);
  const surface = turnedClay.getAttribute('position');
  const bodyColors = [];
  const clayUV = turnedClay.attributes.uv;
  for (let vertex = 0; vertex < surface.count; vertex++) {
    const height = surface.getY(vertex);
    clayUV.setY(vertex, height / .455);
    const palette = height < .09 ? 2 : (height > .422 || (height > .36 && height < .382) ? 1 : 0);
    const color = potteryColors[palette];
    bodyColors.push(color.r, color.g, color.b);
  }
  turnedClay.setAttribute('color', new THREE.Float32BufferAttribute(bodyColors, 3));
  const pottery = new THREE.Mesh(turnedClay, vessel);
  pottery.castShadow = true;
  pottery.receiveShadow = true;
  group.add(pottery);
  cylinder(group, .224, .224, .013, [0, .408, 0], standard('#443a2e'));
  const foliage = ['#519850', '#aab94a', '#3b855e', '#bad47b'].map(color => new THREE.Color(color));
  const positions = [];
  const indices = [];
  const shades = [];
  for (let i = 0; i < 19; i++) {
    const angle = i * 2.399;
    const spread = .24 + (i % 6) * .088;
    const height = .29 + (i * 17 % 21) * .030;
    const start = positions.length / 3;
    const shade = foliage[i % foliage.length];
    for (let n = 0; n <= 9; n++) {
      const t = n / 9;
      const width = .086 * Math.sin(Math.PI * t) ** .73;
      const reach = .031 + spread * t ** 1.4;
      const level = .41 + height * Math.sin(t * (1.66 + .87 * spread));
      for (const side of [-1, 0, 1]) {
        positions.push(
          Math.sin(angle) * reach + Math.cos(angle) * width * side,
          level - Math.abs(side) * width * .24,
          Math.cos(angle) * reach - Math.sin(angle) * width * side,
        );
        const variation = .58 + t * .5 + (side === 0 ? .15 : 0);
        shades.push(shade.r * variation, shade.g * variation, shade.b * variation);
      }
      if (n < 9) for (const column of [0, 1]) {
        const v = start + n * 3 + column;
        indices.push(v, v + 3, v + 1, v + 3, v + 4, v + 1);
      }
    }
  }
  const foliageGeometry = new THREE.BufferGeometry();
  foliageGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  foliageGeometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  foliageGeometry.setIndex(indices);
  foliageGeometry.computeVertexNormals();
  const leaves = new THREE.Mesh(foliageGeometry, standard('#ffffff', { side: THREE.DoubleSide, roughness: .66, vertexColors: true, emissive: '#122415' }));
  leaves.name = 'Plant foliage';
  leaves.castShadow = true;
  group.add(leaves);
  // Small daisy heads sit at the tips of gently bending stems. Combine their
  // petals and pollen discs into a single instanced draw for each planter.
  const blooms = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 6), standard('#ffffff'), 27);
  const petal = new THREE.Object3D();
  let index = 0;
  for (const [x, y, z, radius] of [[-.21, 1.05, .11, .106], [.045, 1.34, .144, .096], [.27, .92, .21, .081]]) {
    const tip = new THREE.Vector3(x, y, z);
    const stem = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, .41, 0),
      new THREE.Vector3(x * .28, y * .98, z * .28), tip);
    leaves.add(new THREE.Mesh(new THREE.TubeGeometry(stem, 8, .008, 6), standard('#788841')));
    for (let n = 0; n <= 8; n++) {
      const a = n * Math.PI / 4 + x;
      const ring = n < 8 ? radius * .56 : 0;
      petal.position.set(x + Math.cos(a) * ring, y + Math.sin(a) * ring * .88,
        z - Math.sin(a) * ring * .46 + (n === 8 ? .014 : 0));
      petal.rotation.set(-.51, -.11, a);
      petal.scale.set((n < 8 ? .58 : .32) * radius, .28 * radius, .17 * radius);
      petal.updateMatrix();
      blooms.setMatrixAt(index, petal.matrix);
      blooms.setColorAt(index++, new THREE.Color(n === 8 ? '#ee9325' : x < 0 ? '#ffbd7e' : '#fff6cf'));
    }
  }
  leaves.add(blooms);
  return group;
}

function lamp(parent, x, y, z, { scale = 1, shelf = false } = {}) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.scale.setScalar(scale);
  if (!shelf) group.userData.hotspot = 'desk-lamp';
  parent.add(group);
  const bronze = standard('#b87e40', { metalness: .39, roughness: .38 });
  const gilt = standard('#ffcc77', { metalness: .31, roughness: .37 });
  turned(group, [
    [0, 0], [.264, 0], [.287, .01], [.302, .025], [.304, .041], [.296, .048],
    [.28, .051], [.273, .068], [.245, .078], [.206, .084], [.174, .091],
    [.155, .105], [.143, .12], [.109, .129], [.096, .144], [.094, .154],
    [.08, .163], [.071, .19], [.061, .199], [.05, .219], [.035, .249],
    [.022, .59], [.037, .626], [.058, .647], [.062, .664], [.043, .697],
    [.03, .734], [.029, .816], [0, .816],
  ], bronze, 0, 0, 0, 40);
  turned(group, [[.053, .202], [.061, .212], [.047, .247], [.022, .282],
    [.022, .319], [.034, .327], [.019, .337]], gilt, 0, 0, 0);
  turned(group, [[.263, .063], [.278, .068], [.278, .074], [.253, .081]],
    gilt, 0, 0, 0, 40);
  const cord = turned(group, [[.004, 0], [.004, .38]], bronze, .18, .46, .088, 8);
  turned(cord, [[0, -.028], [.024, -.013], [.027, .006], [.013, .029], [.006, .043]],
    gilt, 0, 0, 0, 16);
  const shadeMap = canvasMap((ctx, w, h) => {
    const fiber = ctx.createLinearGradient(0, 0, 0, h);
    fiber.addColorStop(0, '#ead7ad');
    fiber.addColorStop(.55, '#fbebc3');
    fiber.addColorStop(1, '#d4ad76');
    ctx.fillStyle = fiber;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 36; i++) {
      ctx.fillStyle = i % 2 ? '#f8e9c522' : '#8b674839';
      ctx.fillRect(i * w / 36, 0, w / 100, h);
    }
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc(16 + i * 32, h - 10, 16, Math.PI, 2 * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#99632b99';
      ctx.stroke();
      flower(ctx, 16 + i * 32, h - 42, 6, '#ac793c96', '#fff0c1');
    }
    grain(ctx, w, h, '#6c542f', .12, 4300);
  }, 256);
  const folds = new THREE.CylinderGeometry(.12, .38, .35, 72, 10, true);
  const lampPosition = folds.attributes.position;
  for (let i = 0; i < lampPosition.count; i++) {
    const v = folds.attributes.uv.getY(i);
    const crease = (i % 73) % 2 ? -.019 : .019;
    const scale = 1 + (crease - .078) * Math.sin(v * Math.PI);
    lampPosition.setXYZ(i, lampPosition.getX(i) * scale, lampPosition.getY(i), lampPosition.getZ(i) * scale);
  }
  folds.computeVertexNormals();
  const shade = new THREE.Mesh(folds,
    standard('#fff6df', { map: shadeMap, emissive: '#f7c575', emissiveIntensity: .18, side: THREE.DoubleSide }));
  shade.position.set(0, .885, .08);
  shade.rotation.x = -.083;
  for (const [height, radius] of [[-.173, .38], [.175, .12]]) {
    const binding = new THREE.Mesh(new THREE.TorusGeometry(radius, .012, 7, 56), standard('#bf9b67', { roughness: .53 }));
    binding.rotation.x = -Math.PI / 2;
    binding.position.y = height;
    shade.add(binding);
  }
  shade.castShadow = true;
  group.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.07, 12, 8), standard('#fff3b6', { emissive: '#ffd992', emissiveIntensity: .8 }));
  bulb.position.set(0, .76, .14);
  group.add(bulb);
  const glow = layPrint(parent, floorPrint('#ffd28e', .55),
    x + .10 * scale, y + .009, z + .19 * scale, 2.79 * scale, 2.32 * scale);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow.material.map, transparent: true, opacity: shelf ? .32 : .17,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.position.set(0, .78, .02);
  halo.scale.set(2.65, 2.21, 1);
  group.add(halo);
  const lampIntensity = shelf ? 2.1 : 2.75;
  const lampLight = new THREE.PointLight('#ffd594', lampIntensity, shelf ? 2.3 : 3.9, 2);
  lampLight.position.set(0, .72, .17);
  group.add(lampLight);
  let lit = true;
  return { group, light: lampLight, toggle() {
    lit = !lit;
    halo.visible = glow.visible = lit;
    lampLight.intensity = lit ? lampIntensity : 0;
    bulb.material.emissiveIntensity = lit ? .8 : .05;
    shade.material.color.set(lit ? '#fff6df' : '#b5a887');
    shade.material.emissiveIntensity = lit ? .18 : 0;
    return lit;
  } };
}

function shelfPaper() {
  const edge = canvasMap((ctx, width, height) => {
    const wash = ctx.createLinearGradient(0, 0, 0, height);
    wash.addColorStop(0, '#c1a373');
    wash.addColorStop(.17, '#e5d0a5');
    wash.addColorStop(.49, '#fbefd2');
    wash.addColorStop(.88, '#e7d0a3');
    wash.addColorStop(1, '#c3a371');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, width, height);
    for (let ply = 1; ply < 24; ply++) {
      const y = ply * height / 24 + Math.sin(ply * 2.31) * 1.2;
      ctx.lineWidth = ply % 5 === 0 ? 1.4 : .66;
      ctx.strokeStyle = ply % 5 === 0 ? '#896945a8' : '#96724f72';
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 6; x <= width; x += 6) {
        ctx.lineTo(x, y + Math.sin(x * .026 + ply * .32) * .48);
      }
      ctx.stroke();
    }
    grain(ctx, width, height, '#876747', .10, 2100);
  }, 480, 96);
  return standard('#fffaed', { map: edge, roughness: .97 });
}

function bookVolume(texture, storyId, paper) {
  const group = new THREE.Group();
  const material = standard(EDITIONS[storyId].cloth);
  const cover = standard('#ffffff', {
    map: texture, roughness: .68, emissive: '#fff8ea', emissiveMap: texture, emissiveIntensity: 0,
  });
  const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.54, .15, 1, 1, 24), paper);
  pageBlock.position.x = .009;
  pageBlock.castShadow = pageBlock.receiveShadow = true;
  group.add(pageBlock);
  const { position, normal, uv } = pageBlock.geometry.attributes;
  for (let vertex = 0; vertex < position.count; vertex++) {
    const foreEdge = Math.abs(normal.getX(vertex)) > .5;
    const face = Math.abs(normal.getZ(vertex)) > .5;
    const across = foreEdge ? position.getY(vertex) / 1.54 : position.getX(vertex) / 1.12;
    const through = face ? .49 + position.getY(vertex) * .012 : .5 + position.getZ(vertex) / .15;
    // Slightly inset the folds between the individual signatures.
    if (!face) {
      const folded = Math.abs(Math.sin(through * Math.PI * 6));
      const shift = folded * .0035 - Math.sin(through * Math.PI) * .009;
      if (position.getX(vertex) > .5) position.setX(vertex, position.getX(vertex) + shift);
      position.setY(vertex, position.getY(vertex) * (1 + .003 * folded));
    }
    uv.setXY(vertex, across + .5, through);
  }
  pageBlock.geometry.computeVertexNormals();
  easedBox(group, 1.18, 1.61, .045, 0, 0, -.092, material, true, .014);
  const hinge = new THREE.Group();
  hinge.name = 'Shelf book cover hinge';
  hinge.position.x = -.555;
  group.add(hinge);
  easedBox(hinge, 1.18, 1.61, .043, .555, 0, .088, material, true, .012);
  const printedCover = new THREE.Mesh(coverPlate(), cover);
  printedCover.name = 'Shelf book cover illustration';
  printedCover.position.set(.555, 0, .112);
  hinge.add(printedCover);
  boundSpine(group, EDITIONS[storyId]);
  group.userData.storyId = storyId;
  group.userData.cover = texture;
  group.userData.coverSurface = cover;
  group.userData.cloth = EDITIONS[storyId].cloth;
  return group;
}

function makeProgressBookmarks(volumes) {
  const shape = new THREE.Shape();
  shape.moveTo(-.124, -.24);
  shape.quadraticCurveTo(-.113, -.02, -.121, .129);
  shape.quadraticCurveTo(-.12, .147, -.104, .15);
  shape.lineTo(.105, .148);
  shape.quadraticCurveTo(.123, .148, .124, .129);
  shape.quadraticCurveTo(.113, -.04, .124, -.24);
  shape.lineTo(.008, -.185);
  shape.closePath();

  const geometry = new THREE.ShapeGeometry(shape, 5);
  const { position, uv } = geometry.attributes;
  for (let index = 0; index < position.count; index++) {
    uv.setXY(index, position.getX(index) / .248 + .5, (position.getY(index) + .24) / .39);
  }
  geometry.computeBoundingBox();

  const bookmarks = new Map();
  for (const [storyId, volume] of volumes) {
    const map = canvasMap(() => {}, 128, 200);
    const material = standard('#fff8ea', { map, side: THREE.DoubleSide, roughness: .95 });
    const bookmark = new THREE.Mesh(geometry, material);
    bookmark.userData.percent = 0;
    bookmark.name = 'Reading progress bookmark';
    bookmark.position.set(.315, .884, .044);
    bookmark.visible = false;
    volume.add(bookmark);
    bookmarks.set(storyId, bookmark);
  }
  function updateProgress(fractions = {}) {
    let changed = false;
    for (const [id, bookmark] of bookmarks) {
      const percent = Math.round(THREE.MathUtils.clamp(fractions[id] || 0, 0, 1) * 100);
      if (bookmark.userData.percent === percent) continue;
      bookmark.userData.percent = percent;
      bookmark.visible = percent > 0;
      if (percent) paintBookmark(bookmark.material.map, percent);
      changed = true;
    }
    return changed;
  }

  function paintBookmark(map, percent) {
    const ctx = map.image.getContext('2d');
    ctx.fillStyle = '#9b533d';
    ctx.fillRect(0, 0, 128, 200);
    grain(ctx, 128, 200, '#452d24', .15, 5300);
    grain(ctx, 128, 200, '#f7d9a7', .20, 4900);
    ctx.strokeStyle = '#e1ad779f';
    ctx.lineWidth = 2;
    ctx.strokeRect(9, 11, 110, 179);
    ctx.fillStyle = '#f9ecce';
    ctx.beginPath();
    ctx.roundRect(15, 21, 98, 48, 5);
    ctx.fill();
    ctx.fillStyle = '#533827';
    ctx.font = '700 32px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${percent}%`, 64, 45, 94);
    ctx.strokeStyle = '#e1ad77';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(45, 120);
    ctx.quadraticCurveTo(48, 94, 83, 79);
    for (const [x, y] of [[51, 103], [61, 94], [71, 87]]) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x - 3, y - 10, x + 1, y - 14);
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 9, y + 2, x + 13, y - 2);
    }
    ctx.stroke();
    map.needsUpdate = true;
  }

  return { bookmarks, updateProgress };
}

function stackedNotebooks(parent, x, y, z, small = false) {
  const paper = shelfPaper();
  const stampedLinen = canvasMap((ctx, w, h) => {
    ctx.fillStyle = '#47676a';
    ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, '#321910', .14, 2100);
    ctx.strokeStyle = '#d4ae75';
    ctx.lineWidth = 2;
    ctx.strokeRect(21, 9, w - 31, h - 18);
    ctx.fillStyle = '#1e3b44';
    ctx.fillRect(9, 0, 4, h);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(136, 94);
      ctx.scale(side, 1);
      leafSpray(ctx, 21, 0, .70, .1, '#f2c98e');
      ctx.restore();
    }
    flower(ctx, 136, 94, 17, '#f3b374', '#fee5a7');
  }, 256, 192);
  const stack = new THREE.Group();
  stack.position.set(x, y, z);
  parent.add(stack);
  let coverHinge = null;
  for (const [index, cloth] of ['#9a5c46', '#697357', '#725847'].entries()) {
    const material = standard(cloth, { roughness: .88 });
    const book = new THREE.Group();
    book.position.set(index * .034, index * .097, 0);
    book.rotation.y = [-.09, .058, -.13][index];
    if (small) book.scale.set(.8, .84, .77);
    const width = .85 - index * .038;
    easedBox(book, width, .07, .56, 0, 0, -.012, paper, false);
    const topMat = index === 2 ? standard('#ffffff', { map: stampedLinen }) : material;
    const top = easedBox(book, width + .026, .02, .60, 0, .038, 0, topMat, false);
    if (small && index === 2) {
      coverHinge = new THREE.Group();
      coverHinge.position.set(-width / 2, top.position.y, 0);
      book.add(coverHinge);
      coverHinge.add(top);
      top.position.set(width / 2, 0, 0);
    }
    easedBox(book, width + .026, .016, .60, 0, -.04, 0, material, false);
    easedBox(book, .036, .088, .59, -width / 2, 0, 0, material, false);
    if (index === 2) {
      const ribbon = new THREE.Shape();
      ribbon.moveTo(-.039, 0);
      ribbon.lineTo(.039, 0);
      ribbon.lineTo(.039, -.158);
      ribbon.lineTo(0, -.129);
      ribbon.lineTo(-.039, -.158);
      ribbon.closePath();
      const mark = new THREE.Mesh(new THREE.ShapeGeometry(ribbon),
        standard('#bc4b32', { side: THREE.DoubleSide }));
      mark.position.set(.19, .012, .286);
      mark.rotation.x = -.42;
      book.add(mark);
    }
    stack.add(book);
  }
  return { group: stack, hinge: coverHinge };
}

function oakMaterials(wood) {
  const paintedGrain = canvasMap((ctx, w, h) => {
    ctx.fillStyle = '#e6e1ce';
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = .25;
    ctx.drawImage(wood.image, 0, 0, w, h);
    ctx.globalAlpha = 1;
    grain(ctx, w, h, '#4d5b47', .09, 11600);
  }, 512, 256);
  const railMap = canvasMap((ctx, w, h) => {
    ctx.drawImage(wood.image, 0, 104, 1024, 48, 0, 0, w, h);
    const lip = ctx.createLinearGradient(0, 0, 0, h);
    lip.addColorStop(0, '#5b2f1d40');
    lip.addColorStop(.13, '#fff6bd91');
    lip.addColorStop(.4, '#e1b76945');
    lip.addColorStop(.77, '#5929162b');
    lip.addColorStop(1, '#3c1f13af');
    ctx.fillStyle = lip;
    ctx.fillRect(0, 0, w, h);
  }, 1024, 32);
  return {
    rail: standard('#ffdda9', { map: railMap, roughness: .6 }),
    painted: standard('#397366', { map: paintedGrain, roughness: .88 }),
    panel: standard('#548778', { map: paintedGrain, roughness: .84 }),
    dark: standard('#223f3f', { map: paintedGrain, roughness: .88 }),
    bevel: standard('#c8a575', { roughness: .8 }),
    oak: standard('#ffe2b0', { map: wood, roughness: .73 }),
    edge: standard('#dda577', { map: wood, roughness: .78 }),
  };
}

function filteredDaylight() {
  const light = canvasMap((ctx, w, h) => {
    const shade = document.createElement('canvas');
    shade.width = w; shade.height = h;
    const pen = shade.getContext('2d');
    pen.setTransform(1, 0, -.59, 1, w * .35, 0);
    const sun = pen.createLinearGradient(0, 0, 0, h);
    sun.addColorStop(0, '#ffebbe');
    sun.addColorStop(.50, '#ffdaa0');
    sun.addColorStop(1, '#cf8c5a');
    pen.fillStyle = sun;
    for (const [x, width] of [[62,132],[213,143],[375,133]]) {
      pen.fillRect(x, 44, width, 211);
      pen.fillRect(x, 273, width, 221);
    }
    pen.resetTransform();
    let state = 917;
    const rng = () => (state = Math.imul(state, 48271) >>> 0) / 4294967296;
    pen.fillStyle = pen.strokeStyle = '#130f0b';
    function sprig(x, y, length, angle, depth) {
      const ex = x + length * Math.cos(angle), ey = y + length * Math.sin(angle);
      pen.lineWidth = depth * 2 + 1;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.quadraticCurveTo((x + ex) * .5 + 12, (y + ey) * .5 + 7, ex, ey);
      pen.stroke();
      if (depth) {
        sprig(ex, ey, length * .74, angle - .18 - rng() * .52, depth - 1);
        sprig(ex, ey, length * .76, angle + .15 + rng() * .67, depth - 1);
      } else {
        for (let i=0; i<6; i++) {
          pen.beginPath();
          pen.ellipse(ex + rng()*56 - 28, ey + rng()*60 - 30, 12 + rng()*15, 6 + rng()*5, angle + rng()*1.5 - .75, 0, Math.PI*2);
          pen.fill();
        }
      }
    }
    sprig(560, 310, 109, -2.63, 3);
    sprig(-27, 236, 94, .31, 3);
    sprig(285, -14, 62, 1.38, 2);
    ctx.fillStyle = '#000';
    ctx.fillRect(0,0,w,h);
    ctx.filter = 'blur(9px)';
    ctx.drawImage(shade,0,0);
    ctx.filter = 'none';
    ctx.fillRect(0,0,w,2);
    ctx.fillRect(0,h-2,w,2);
    ctx.fillRect(0,0,2,h);
    ctx.fillRect(w-2,0,2,h);
  });
  light.channel = 1;
  return light;
}

function projectDaylight(mesh, light, intensity, project) {
  const {position} = mesh.geometry.attributes;
  const uv = [];
  for (let i=0; i<position.count; i++) {
    uv.push(...project(position.getX(i), position.getY(i), position.getZ(i)));
  }
  mesh.geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(uv, 2));
  mesh.material.lightMap = light;
  mesh.material.lightMapIntensity = intensity;
}

function paperWall(room, material, daylight) {
  // Tint the paper where daylight from the window reaches the patterned wall.
  // Vertex colours keep this independent of the hover tint and cast shadows.
  const geometry = new THREE.PlaneGeometry(65, 13, 252, 36);
  const { position } = geometry.attributes;
  const tint = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) + 7;
    const y = position.getY(i) + 6.5;
    const u = x - .98 * (5.9 - y);
    const sunlight = Math.exp(-((u + 4) ** 2) / 6) + .67 * Math.exp(-((u - 11) ** 2) / 3);
    const panes = .3 + .7 * Math.min(1, 4.3 * Math.sin(u * 1.48 - .38) ** 2);
    const k = sunlight * panes * Math.min(1, Math.max(0, (y - .8) / 2));
    const shade = .77 + .2 * Math.min(1, Math.abs(x) / 4);
    tint.push(shade + 1.16 * k, shade + .65 * k, shade + .22 * k);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  material.vertexColors = true;
  const wall = new THREE.Mesh(geometry, material);
  wall.position.set(7, 6.5, -2.02);
  wall.receiveShadow = true;
  projectDaylight(wall, daylight, 4.5, (x,y) => [(x-1.05)/7.8, (y+5.5)/6.4]);
  room.add(wall);
}

function galleryWallMap(wallpaper) {
  return canvasMap((ctx, w, h) => {
    ctx.fillStyle = '#6e9389';
    ctx.fillRect(0, 0, w, h);
    if (wallpaper) {
      // Extract the printed silhouettes from the rice paper and tint them jade.
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = .34;
      ctx.filter = 'grayscale(1) brightness(63%) contrast(325%)';
      ctx.drawImage(wallpaper, 0, 0, w, h);
      ctx.filter = 'none';
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    grain(ctx, w, h, '#193d35', .074, 9600);
    grain(ctx, w, h, '#c0b998', .08, 5200);
  }, 512);
}

function galleryWindow(parent, x, y, z) {
  const width = 3.58;
  const height = 4.06;
  const maple = standard('#5e6450', { roughness: .9 });
  const putty = standard('#8b8c6b', { roughness: .83 });
  const glassMap = canvasMap((ctx, w, h) => {
    const tint = ctx.createLinearGradient(0, 0, w * .85, h);
    tint.addColorStop(0, '#e1dfb9');
    tint.addColorStop(.38, '#acbaa1');
    tint.addColorStop(.73, '#c1d299');
    tint.addColorStop(1, '#b2c894');
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    const daylight = ctx.createRadialGradient(.24 * w, .15 * h, 0, .28 * w, .22 * h, .79 * w);
    daylight.addColorStop(0, '#faf0c788');
    daylight.addColorStop(1, '#f2e4b500');
    ctx.fillStyle = daylight;
    ctx.fillRect(0, 0, w, h);
    // Successive layers of foothills behind the frosted window.
    ctx.filter = 'blur(4px)';
    for (let k = 0; k < 3; k++) {
      ctx.fillStyle = ['#78976a21', '#6c9d6540', '#66965e47'][k];
      ctx.beginPath();
      ctx.moveTo(-10, h);
      for (let step = -10; step < w + 15; step += 6) {
        const y = h * (.38 + k * .083) + 31 * Math.sin(step * .019 + k * 3)
          + 18 * Math.sin(step * .028 + k * 1.2) + 4 * Math.cos(step * .13);
        ctx.lineTo(step, y);
      }
      ctx.lineTo(w + 15, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.filter = 'blur(3px)';
    for (let stem = 0; stem < 8; stem++) {
      const base = stem * w / 6 - 20;
      const height = h * (.56 + .064 * (stem * 3 % 6));
      const bow = (stem % 2 ? 1 : -1) * (55 + stem * 8);
      ctx.strokeStyle = '#2d52426e';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(base, h + 8);
      ctx.quadraticCurveTo(base + bow * .18, h - height * .55, base + bow, h - height);
      ctx.stroke();
      for (let leaf = 1; leaf <= 7; leaf++) {
        const at = leaf / 8;
        const side = leaf % 2 ? 1 : -1;
        const ax = base + bow * at * at;
        const ay = h - height * at;
        ctx.fillStyle = leaf % 3 ? '#42685065' : '#617f4d78';
        ctx.beginPath();
        ctx.ellipse(ax + side * 16, ay - 10, 32 - at * 11, 4 + leaf % 5, side * -.51, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.filter = 'none';
    grain(ctx, w, h, '#63816d', .14, 13500);
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, '#2c433a00');
    shade.addColorStop(1, '#4a68471f');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  }, 384, 448);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: glassMap, color: '#fffce4', toneMapped: false }));
  glass.position.set(x, y, z);
  parent.add(glass);
  for (const side of [-1, 1]) {
    easedBox(parent, .18, height + .25, .145, x + side * (width / 2 + .05), y, z + .047, maple, false);
    easedBox(parent, width + .19, .14, .153, x, y + side * (height / 2 + .02), z + .041, maple, false);
  }
  box(parent, .071, height, .065, x, y, z + .052, putty, false);
  box(parent, width, .073, .066, x, y + .04, z + .052, putty, false);
  easedBox(parent, width + .46, .10, .31, x, y - height / 2 - .10, z + .096, maple, false);
  return glass;
}

function desktopMat(parent) {
  const width = 6.64;
  const length = 4.68;
  const outline = new THREE.Shape();
  outline.moveTo(-width / 2 + .19, -length / 2);
  outline.lineTo(width / 2 - .19, -length / 2);
  outline.quadraticCurveTo(width / 2, -length / 2, width / 2, -length / 2 + .19);
  outline.lineTo(width / 2, length / 2 - .19);
  outline.quadraticCurveTo(width / 2, length / 2, width / 2 - .19, length / 2);
  outline.lineTo(-width / 2 + .19, length / 2);
  outline.quadraticCurveTo(-width / 2, length / 2, -width / 2, length / 2 - .19);
  outline.lineTo(-width / 2, -length / 2 + .19);
  outline.quadraticCurveTo(-width / 2, -length / 2, -width / 2 + .19, -length / 2);

  const matMap = canvasMap((ctx, w, h) => {
    const felt = ctx.createLinearGradient(0, 0, w, h);
    felt.addColorStop(0, '#578b76');
    felt.addColorStop(.39, '#36655d');
    felt.addColorStop(1, '#274d49');
    ctx.fillStyle = felt;
    ctx.fillRect(0, 0, w, h);
    grain(ctx, w, h, '#d5cab0', .14, 14500);
    grain(ctx, w, h, '#302c21', .17, 17000);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      ctx.save();
      ctx.translate(sx < 0 ? w - 32 : 32, sy < 0 ? h - 32 : 32);
      ctx.scale(sx, sy);
      leafSpray(ctx, 13, 2, .77, .06, '#dfba78cc');
      leafSpray(ctx, 2, 13, .77, Math.PI / 2 - .06, '#dfba78cc');
      flower(ctx, 0, 0, 9, '#f1d699', '#ad8158');
      ctx.restore();
    }
    // Woven cloth and a fine rolled binding catching the light.
    for (let i = 0; i < h; i += 3) {
      ctx.fillStyle = i % 2 ? '#fffbea0a' : '#01191911';
      ctx.fillRect(0, i, w, 1);
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#edd59150';
    ctx.beginPath();
    ctx.roundRect(20, 20, w - 40, h - 40, 14);
    ctx.stroke();
    ctx.lineWidth = 13;
    ctx.strokeStyle = '#183b37';
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 15);
    ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ebcf97c2';
    ctx.setLineDash([5.5, 4]);
    ctx.beginPath();
    ctx.roundRect(13, 13, w - 26, h - 26, 13);
    ctx.stroke();
  }, 960, 678);
  const geometry = new THREE.ShapeGeometry(outline, 6);
  const { position, uv } = geometry.attributes;
  for (let vertex = 0; vertex < position.count; vertex++) {
    uv.setXY(vertex, .5 + position.getX(vertex) / width, .5 + position.getY(vertex) / length);
  }
  geometry.rotateX(-Math.PI / 2);
  const cloth = new THREE.Mesh(geometry, standard('#d2d9c8', { map: matMap, roughness: .98 }));
  cloth.position.set(.04, -.028, .05);
  cloth.receiveShadow = true;
  parent.add(cloth);
}

function shelfHaloTexture() {
  return canvasMap((ctx, w, h) => {
    const glow = ctx.createRadialGradient(w * .50, h * .36, 0, w * .50, h * .44, h * .52);
    glow.addColorStop(0, '#ffffffcd');
    glow.addColorStop(.40, '#ffffff8e');
    glow.addColorStop(.72, '#ffffff29');
    glow.addColorStop(1, '#ffffff00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }, 128);
}

export function buildReadingRoom(scene, coverImage, wallpaper, fullCover, paintings, titles) {
  const room = new THREE.Group();
  const shelf = new THREE.Group();
  const desk = new THREE.Group();
  scene.add(room);
  room.add(shelf, desk);
  desk.position.copy(READING_POSITION);
  const wood = woodTexture();
  const floor = wood.clone();
  floor.repeat.set(5, 12);
  const wall = galleryWallMap(wallpaper);
  wall.wrapS = THREE.MirroredRepeatWrapping;
  wall.wrapT = THREE.RepeatWrapping;
  wall.offset.y = .35;
  wall.repeat.set(16.5, 3.3);
  const finish = oakMaterials(wood);
  const contact = floorPrint('#281e1b', .43);

  box(room, 65, .12, 33, 7, -.07, 3, standard('#69685b', { map: floor, roughness: .88 }), false);
  const wallPaint = standard('#c9e5e3', { map: wall, emissive: '#637272', emissiveMap: wall, roughness: .95 });
  const daylight = filteredDaylight();
  paperWall(room, wallPaint, daylight);
  box(room, 65, .69, .13, 7, .34, -1.986, finish.dark, false);
  box(room, 65, .086, .19, 7, .72, -1.932, finish.bevel, false);
  box(room, 65, .044, .25, 7, .68, -1.899, finish.painted, false);
  for (let x = -19; x <= 35; x += 1.46) {
    box(room, .024, .61, .02, x, .34, -1.916, finish.panel, false);
  }
  const shelfWindow = galleryWindow(room, -7.04, 3.52, -1.91);
  galleryWindow(room, 16.6, 4.48, -1.91);

  // Keep open sight lines between the picture rail and the reading table.
  const panelShape = new THREE.PlaneGeometry(16, 7.2);
  const muralMap = story => canvasMap((ctx,w,h)=>paintValley(ctx,w,h,story), 1440, 648);
  const backing = new THREE.MeshBasicMaterial({map:muralMap('home'),toneMapped:false,transparent:true});
  const panel = new THREE.Mesh(panelShape,backing);
  panel.position.set(0,3.60,-.80);
  panel.renderOrder = -2;
  shelf.add(panel);
  const ash = finish.oak.clone();
  ash.color.set('#ffebc7');
  for (const [y, width] of [[4.227,10.56],[1.704,10.42]]) {
    easedBox(shelf,width,.144,1.6,0,y,0,ash);
    easedBox(shelf,width+.018,.089,.062,0,y-.007,.79,finish.rail,false);
    easedBox(shelf,width-.013,.016,.042,0,y+.046,.813,finish.bevel,false);
    easedBox(shelf,width-.02,.025,.075,0,y-.052,.795,finish.edge,false);
    for (const x of [-3.82,3.82]) {
      easedBox(shelf,.129,.425,.146,x,y-.238,-.656,finish.edge);
      const brace=easedBox(shelf,.108,.108,.864,x,y-.231,-.245,ash);
      brace.rotation.x=-.43;
      easedBox(shelf,.144,.076,.83,x,y-.087,-.274,finish.rail);
    }
  }
  easedBox(shelf,11.74,.185,5.74,0,1.372,2.067,ash,false);
  easedBox(shelf,11.70,.057,.081,0,1.35,4.934,finish.rail,false);
  const sideBooks=stackedNotebooks(shelf,3.65,1.54,2.32);
  sideBooks.group.rotation.y=-.37;
  layPrint(shelf,contact,3.61,1.47,2.33,1.45,1.18);
  const deskPlant = plant(shelf,-3.56,1.47,2.43);
  deskPlant.scale.setScalar(.85);
  layPrint(shelf,contact,-3.56,1.47,2.43,.89,.78);
  layPrint(shelf, contact, -3.36, SHELF_DISPLAY_Y + .002, -.157, .85, .59);
  const shelfPlant = plant(shelf, -3.36, SHELF_DISPLAY_Y, -.16, 'terracotta');
  shelfPlant.scale.setScalar(.65);
  const foliage = shelfPlant.getObjectByName('Plant foliage');
  const notes = stackedNotebooks(shelf, 2.69, SHELF_DISPLAY_Y + .054, -.24, true);
  const shelfLamp = lamp(shelf, 3.48, SHELF_DISPLAY_Y, -.21, { scale: .54, shelf: true });
  layPrint(shelf, contact, -2.39, SHELF_DISPLAY_Y + .002, .12, .62, .44);
  layPrint(shelf, contact, 2.03, SHELF_DISPLAY_Y + .002, .10, .72, .54);
  const shelfObjects = new Map([
    ...shelfRacers(shelf, SHELF_DISPLAY_Y),
    ['ornament-planter', { group: shelfPlant, pose: (arc, rock) => {
      foliage.rotation.x = -.16 * arc;
      foliage.rotation.z = .19 * rock;
    } }],
    ['ornament-notes', { group: notes.group, pose: (arc, rock) => {
      notes.hinge.rotation.z = .76 * arc + .06 * rock;
    } }],
    ['ornament-lamp', { group: shelfLamp.group, activate: shelfLamp.toggle }],
  ]);

  // Keep the two room lights in the shader when the reader leaves the shelf.
  room.attach(shelfLamp.light);
  const volumes = new Map();
  const shelfLights = new Map();
  const shelfMotifs = new Map();
  const glowMap = shelfHaloTexture();
  const glowGeometry = new THREE.PlaneGeometry(1.88, 2.26);
  const footShadow = floorPrint('#1a1218', .86);
  const slant = [-.15, .044, -.065, .112, -.065];
  const paper = shelfPaper();
  const inks = ['#adc77f', '#83b3da', '#df9977', '#e8ab68', '#cc9bda'];
  const covers = new Map();
  Object.keys(EDITIONS).forEach((storyId, position) => {
    const image = paintings?.get(storyId) ?? (storyId === 'stump' ? coverImage : null);
    const title = titles?.[storyId] || EDITIONS[storyId].title;
    const texture = editionCover(image, storyId, fullCover || storyId !== 'stump', title);
    const volume = bookVolume(texture, storyId, paper);
    covers.set(storyId, { image, title, texture });
    volume.position.set((position - 2) * 1.59, 2.600, .457);
    volume.rotation.set(-.057, slant[position], -.018 + position * .009);
    layPrint(shelf, footShadow, volume.position.x + .045, 1.786, .46, 1.94, .82);

    const light = new THREE.Mesh(glowGeometry, new THREE.MeshBasicMaterial({
      map: glowMap, color: inks[position], opacity: .15, transparent: true, depthWrite: false, toneMapped: false,
    }));
    light.position.set(volume.position.x, 2.95, -.607);
    const motif = new THREE.Mesh(panelShape, new THREE.MeshBasicMaterial({
      map: backing.map, opacity: 0, transparent: true, depthWrite: false, toneMapped: false,
    }));
    // Keep the material variant stable. Only paint this mural when requested.
    motif.userData.paint = () => {
      if (motif.material.map === backing.map) motif.material.map = muralMap(storyId);
    };
    motif.position.set(0, 3.60, -.797 + position * .0006);
    motif.visible = false;
    shelf.add(motif);
    shelf.add(light, volume);
    shelfMotifs.set(storyId, motif);
    shelfLights.set(storyId, light);
    volumes.set(storyId, volume);
  });

  // Shelf, travelling book and desk share one texture per story. Repaint it
  // in place so a language change during a flight keeps all three in sync.
  function updateCovers(images, labels) {
    let changed = false;
    for (const [id, cover] of covers) {
      const image = images?.get(id) ?? cover.image;
      const title = labels?.[id] || cover.title;
      if (cover.image === image && cover.title === title) continue;
      const context = cover.texture.image.getContext('2d');
      printBinding(context, image, EDITIONS[id], title, fullCover || id !== 'stump');
      cover.texture.needsUpdate = true;
      cover.image = image;
      cover.title = title;
      changed = true;
    }
    return changed;
  }

  const { bookmarks, updateProgress } = makeProgressBookmarks(volumes);
  const desktop = easedBox(desk, 8.49, .21, 7.11, .05, -.14, .95, finish.oak.clone(), false);
  projectDaylight(desktop, daylight, 2.6, (x,y,z) => [.48 + x / 10.8, .62 - z / 9.2]);
  desktop.receiveShadow = true;
  box(desk, 8.55, .063, .11, .05, -.166, 4.51, finish.edge, false);
  box(desk, 8.50, .085, .12, .05, -.235, 4.42, finish.painted, false);
  box(desk, 8.23, .40, .12, .05, -.439, 4.32, finish.painted, false);
  box(desk, 8.14, .043, .085, .05, -.606, 4.39, finish.bevel, false);
  for (const x of [-3.72, 3.82]) for (const z of [-2.01, 4.10]) {
    box(desk, .40, 1.66, .42, x, -1.031, z, finish.painted);
    box(desk, .326, .164, .345, x, -1.760, z, finish.dark, false);
  }
  desktopMat(desk);
  const deskLamp = lamp(desk, -3.03, -.034, -1.57, { scale: 1.08 });
  layPrint(desk, contact, -3.03, -.026, -1.50, 1.12, .83);
  layPrint(desk, contact, 3.36, -.029, -1.63, 1.06, .83);
  layPrint(desk, contact, 3.46, -.030, .97, 1.43, 1.12);
  plant(desk, 3.36, -.032, -1.65);
  stackedNotebooks(desk, 3.45, .011, .89);

  const atmosphere = [
    [wallPaint, .49],
    [backing, .06],
    [shelfWindow.material, .48],
  ].map(([material, response]) => ({ material, response, neutral: material.color.clone() }));
  function tintShelf(color, amount) {
    for (const { material, response, neutral } of atmosphere) {
      material.color.copy(neutral).lerp(color, response * amount);
    }
  }
  return { room, shelf, desk, mural: panel, volumes, bookmarks, updateProgress, updateCovers, shelfLights, shelfMotifs, shelfObjects, tintShelf, deskLamp };
}
