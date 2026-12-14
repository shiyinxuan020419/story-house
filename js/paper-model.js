import * as THREE from '../vendor/three-0.187.0/three.module.js';

const BOOK_HALF_WIDTH = 3.28;
const BOOK_HALF_DEPTH = 1.93;
const ART_WIDTH = 4.76;
const ART_HEIGHT = 5.45;
const SHEET_BASE = 0.30;
const STOCK_DEPTH = 0.042;

export const FRONT_AZIMUTH = -0.13;
export const FRONT_ELEVATION = 0.21;

const STAGE_COLOR = '#d8dfc4';
const COLORS = {
  linen: '#6e392d',
  binding: '#b66845',
  page: '#f3e6c4',
  stock: '#e8d5ae',
  brace: '#b6a378',
};

/** A deterministic grain avoids downloading a texture or changing pattern between pages. */
function paperTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  const sample = context.createImageData(256, 256);
  let seed = 6417;
  for (let i = 0; i < sample.data.length; i += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const shade = 232 + (seed % 24);
    sample.data.set([shade, shade - 4, shade - 14, 255], i);
  }
  context.putImageData(sample, 0, 0);
  return canvasTexture(canvas);
}

function canvasTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function paperHeight(x, z) {
  const across = Math.abs(x) / BOOK_HALF_WIDTH;
  return 0.18 + 0.16 * Math.sin(across * Math.PI) + across * 0.055 + 0.04 * (z / BOOK_HALF_DEPTH) ** 2;
}

function pageGeometry(offset) {
  const geometry = new THREE.PlaneGeometry(BOOK_HALF_WIDTH * 2, BOOK_HALF_DEPTH * 2, 72, 20);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    positions.setY(i, paperHeight(positions.getX(i), positions.getZ(i)) + offset);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function roundedBoard(width, depth, height, radius) {
  const x = width / 2;
  const z = depth / 2;
  const outline = new THREE.Shape();
  outline.moveTo(-x + radius, -z);
  outline.lineTo(x - radius, -z);
  outline.quadraticCurveTo(x, -z, x, -z + radius);
  outline.lineTo(x, z - radius);
  outline.quadraticCurveTo(x, z, x - radius, z);
  outline.lineTo(-x + radius, z);
  outline.quadraticCurveTo(-x, z, -x, z - radius);
  outline.lineTo(-x, -z + radius);
  outline.quadraticCurveTo(-x, -z, -x + radius, -z);
  return new THREE.ExtrudeGeometry(outline, { depth: height, bevelEnabled: false, curveSegments: 10 })
    .rotateX(-Math.PI / 2);
}

function addBook(scene, texture) {
  const book = new THREE.Group();
  scene.add(book);
  const bookCover = new THREE.Mesh(
    roundedBoard(6.93, 4.19, 0.115, 0.18),
    new THREE.MeshStandardMaterial({ color: COLORS.linen, roughness: 0.93 }),
  );
  bookCover.position.y = -0.165;
  book.add(bookCover);

  const binding = new THREE.Mesh(
    roundedBoard(6.76, 4.05, 0.051, 0.16),
    new THREE.MeshStandardMaterial({ color: COLORS.binding, roughness: 0.95 }),
  );
  binding.position.y = -0.054;
  book.add(binding);

  const stock = new THREE.Mesh(
    roundedBoard(6.54, 3.84, 0.237, 0.075),
    new THREE.MeshStandardMaterial({ color: COLORS.stock, roughness: 1 }),
  );
  stock.position.y = -0.042;
  book.add(stock);

  const shades = ['#c6a576', '#d8b98b', '#ead3a4'];
  for (let i = 0; i < 9; i++) {
    const layers = new THREE.Mesh(
      pageGeometry(-0.017 * (i + 1)),
      new THREE.MeshStandardMaterial({ color: shades[i % shades.length], roughness: 1, side: THREE.DoubleSide }),
    );
    layers.scale.setScalar(1 - i * 0.001);
    book.add(layers);

    const edge = [];
    for (const z of [BOOK_HALF_DEPTH, -BOOK_HALF_DEPTH]) {
      for (let x = -32; x <= 32; x++) {
        const worldX = (x / 32) * BOOK_HALF_WIDTH;
        edge.push(new THREE.Vector3(worldX, paperHeight(worldX, z) - (i + 1) * 0.017, z));
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(edge.splice(0)), new THREE.LineBasicMaterial({ color: shades[i % shades.length] }));
      book.add(line);
    }
  }

  const page = new THREE.Mesh(
    pageGeometry(0),
    new THREE.MeshStandardMaterial({ color: COLORS.page, map: texture, roughness: 1, side: THREE.DoubleSide }),
  );
  book.add(page);

  const seam = [];
  for (let z = -20; z <= 20; z++) {
    const worldZ = (z / 20) * BOOK_HALF_DEPTH;
    seam.push(new THREE.Vector3(0, paperHeight(0, worldZ) + 0.013, worldZ));
  }
  book.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(seam), new THREE.LineBasicMaterial({ color: '#b88758' })));
}

const SHEET_SILHOUETTE = [
  [0.015, 1], [0, 0.92], [0.015, 0.58], [0, 0.29], [0.043, 0.19], [0.112, 0.153],
  [0.184, 0.137], [0.253, 0.076], [0.334, 0.093], [0.472, 0.056], [0.569, 0.021],
  [0.651, 0.057], [0.748, 0.059], [0.843, 0.109], [0.925, 0.117], [1, 0.216],
  [0.985, 0.505], [1, 0.71], [1, 0.92], [0.98, 1],
];

function shapeOf(outline) {
  const shape = new THREE.Shape();
  outline.forEach(([x, y], i) => {
    const point = [(x - 0.5) * ART_WIDTH, (1 - y) * ART_HEIGHT + SHEET_BASE];
    if (i === 0) shape.moveTo(...point);
    else shape.lineTo(...point);
  });
  shape.closePath();
  return shape;
}

function surfaceOf(shape) {
  const geometry = new THREE.ShapeGeometry(shape);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    geometry.attributes.uv.setXY(i, 0.5 + vertices.getX(i) / ART_WIDTH, (vertices.getY(i) - SHEET_BASE) / ART_HEIGHT);
  }
  return geometry;
}

function sheetOf(outline, picture, paper, z, isBackdrop = false) {
  const shape = shapeOf(outline);
  const sheet = new THREE.Group();
  const surface = surfaceOf(shape);
  const edge = new THREE.ExtrudeGeometry(shape, { depth: STOCK_DEPTH, bevelEnabled: false });
  const edgeStock = new THREE.MeshStandardMaterial({ color: '#d6ae76', roughness: 1 });
  const clearFace = new THREE.MeshBasicMaterial({ visible: false });
  const rim = new THREE.Mesh(edge, [clearFace, edgeStock]);
  rim.position.z = -STOCK_DEPTH;
  sheet.add(rim);

  const front = new THREE.Mesh(surface, new THREE.MeshBasicMaterial({ map: picture, alphaTest: 0.6, transparent: false, toneMapped: false }));
  front.position.z = 0.001;
  sheet.add(front);
  const rear = new THREE.Mesh(surface, new THREE.MeshStandardMaterial({
    color: isBackdrop ? '#e2c797' : '#f1dcad',
    map: paper,
    alphaTest: 0.6,
    side: THREE.BackSide,
    roughness: 1,
  }));
  rear.position.z = -STOCK_DEPTH - 0.001;
  sheet.add(rear);
  sheet.position.z = z;
  return sheet;
}

function drawOutline(context, outline, width, height) {
  context.beginPath();
  outline.forEach(([x, y], index) => {
    if (index === 0) context.moveTo(x * width, y * height);
    else context.lineTo(x * width, y * height);
  });
  context.closePath();
  context.fill();
}

function backCutoutMap(image, layers, grain) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = context.createPattern(grain.image, 'repeat');
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = 'destination-out';
  for (const layer of layers) drawOutline(context, layer.outline, canvas.width, canvas.height);
  return canvasTexture(canvas);
}

function stencil(layers, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  for (const layer of layers) drawOutline(context, layer.outline, width, height);
  return canvas;
}

function neighborSamples(mask, width, height) {
  const nearest = Int32Array.from({ length: width * height }, (_, index) => mask[index * 4 + 3] > 6 ? -1 : index);
  const distance = (x, y, index) => (x - index % width) ** 2 + (y - Math.floor(index / width)) ** 2;
  // Propagate the nearest known color from opposite directions. This removes
  // the subject from the set dressing while preserving the field's palette.
  for (const step of [1, -1]) {
    for (let row = 0; row < height; row++) {
      const y = step > 0 ? row : height - row - 1;
      for (let column = 0; column < width; column++) {
        const x = step > 0 ? column : width - column - 1;
        const index = y * width + x;
        if (nearest[index] === index) continue;
        let best = nearest[index];
        for (const [dx, dy] of [[-step, 0], [-1, -step], [0, -step], [1, -step]]) {
          if (x + dx < 0 || x + dx >= width || y + dy < 0 || y + dy >= height) continue;
          const candidate = nearest[index + dy * width + dx];
          if (candidate < 0) continue;
          if (best < 0 || distance(x, y, candidate) < distance(x, y, best)) best = candidate;
        }
        nearest[index] = best;
      }
    }
  }
  return nearest;
}

function frontCutoutMap(image, layers) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const fill = document.createElement('canvas');
  const width = fill.width = 168;
  const height = fill.height = 210;
  const patch = fill.getContext('2d', { willReadFrequently: true });
  patch.drawImage(image, 0, 0, width, height);
  const pixels = patch.getImageData(0, 0, width, height);
  const mask = stencil(layers, width, height).getContext('2d').getImageData(0, 0, width, height).data;
  const nearest = neighborSamples(mask, width, height);
  for (let index = 0; index < nearest.length; index++) {
    const neighbor = nearest[index];
    if (neighbor === index) continue;
    const color = neighbor < 0 ? [154, 165, 112] : pixels.data.subarray(neighbor * 4, neighbor * 4 + 3);
    pixels.data.set(color, index * 4);
  }
  patch.putImageData(pixels, 0, 0);

  const layerCanvas = stencil(layers, canvas.width, canvas.height);
  const layerContext = layerCanvas.getContext('2d');
  layerContext.globalCompositeOperation = 'source-in';
  layerContext.drawImage(fill, 0, 0, canvas.width, canvas.height);
  context.drawImage(layerCanvas, 0, 0);
  return canvasTexture(canvas);
}

function paperFoot(material, x, y, z, width, depth) {
  const ground = paperHeight(x, z);
  const top = Math.max(y, ground + 0.19);
  const shape = new THREE.Shape();
  shape.moveTo(0, ground);
  shape.lineTo(-depth, ground);
  shape.lineTo(-0.021, top);
  shape.closePath();
  const support = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false }),
    material,
  );
  support.rotation.y = -Math.PI / 2;
  support.position.set(x + width / 2, 0, z - 0.045);
  return support;
}

function groundShadow(scene) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  const shade = context.createRadialGradient(64, 64, 7, 64, 64, 61);
  shade.addColorStop(0, '#6b563567');
  shade.addColorStop(0.57, '#6b56353b');
  shade.addColorStop(1, '#6b563500');
  context.fillStyle = shade;
  context.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(10.1, 6.8), new THREE.MeshBasicMaterial({
    map: canvasTexture(canvas), transparent: true, depthWrite: false,
  }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.17;
  scene.add(shadow);
}

export function buildPaperBook(image, design) {
  const scene = new THREE.Scene();
  groundShadow(scene);

  const grain = paperTexture();
  addBook(scene, grain);
  const imageMap = new THREE.Texture(image);
  imageMap.colorSpace = THREE.SRGBColorSpace;
  imageMap.anisotropy = 4;
  imageMap.needsUpdate = true;

  const layers = (design?.layers ?? []).map(layer => ({
    depth: Math.min(1, Math.max(0, layer.depth)),
    outline: layer.outline.map(([x, y]) => [x / design.width, y / design.height]),
  }));
  const braces = new THREE.MeshStandardMaterial({
    color: COLORS.brace, map: grain, roughness: 1, transparent: true, depthWrite: false,
  });
  scene.userData.braceMaterial = braces;
  const backdropZ = -1.15;
  const frontBackdrop = layers.length ? frontCutoutMap(image, layers) : imageMap;
  const rearBackdrop = layers.length ? backCutoutMap(image, layers, grain) : grain;
  scene.add(sheetOf(SHEET_SILHOUETTE, frontBackdrop, rearBackdrop, backdropZ, true));
  scene.add(paperFoot(braces, -1.59, 1.85, backdropZ, 0.16, 0.50));
  scene.add(paperFoot(braces, 1.59, 1.85, backdropZ, 0.16, 0.50));

  for (const layer of layers) {
    const z = -0.77 + layer.depth * 2.10;
    const sheet = sheetOf(layer.outline, imageMap, grain, z);
    // Register each cutout against the opening view so its paper edge, rather
    // than an empty duplicate silhouette, defines the depth from the front.
    const offset = (z - backdropZ) * 0.94;
    sheet.position.x = offset * Math.tan(FRONT_AZIMUTH);
    sheet.position.y = offset * Math.tan(FRONT_ELEVATION) / Math.cos(FRONT_AZIMUTH);
    scene.add(sheet);
    const bottom = [...layer.outline].sort((a, b) => b[1] - a[1]).slice(0, 3);
    const supportX = (bottom.reduce((sum, point) => sum + point[0], 0) / bottom.length - 0.5) * ART_WIDTH + sheet.position.x;
    const supportTop = SHEET_BASE + (1 - bottom[0][1]) * ART_HEIGHT + sheet.position.y + 0.12;
    scene.add(paperFoot(braces, supportX, supportTop, z, 0.074, 0.36));
  }

  scene.add(new THREE.HemisphereLight('#fff4ce', STAGE_COLOR, 2.05));
  const key = new THREE.DirectionalLight('#ffe5b6', 1.85);
  key.position.set(-5, 8, 5);
  scene.add(key);
  const bounce = new THREE.DirectionalLight('#fff8e3', 0.70);
  bounce.position.set(3, 4, -5);
  scene.add(bounce);
  return scene;
}

export function disposePaperBook(scene) {
  const resources = new Set();
  scene?.traverse(object => {
    if (object.geometry) resources.add(object.geometry);
    for (const material of [].concat(object.material || [])) {
      resources.add(material);
      if (material.map) resources.add(material.map);
    }
  });
  for (const resource of resources) resource.dispose();
}
