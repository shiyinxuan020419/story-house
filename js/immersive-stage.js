import { directSpread } from './story-camera.js';
import { contactLight, finishPaper } from './book-light.js?v=20261214.7';
import * as THREE from '../vendor/three-0.187.0/three.module.js';
import { GLTFLoader } from '../vendor/three-0.187.0/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from '../vendor/three-0.187.0/addons/utils/SkeletonUtils.js';
import { buildReadingRoom, canvasMap, READING_POSITION, SHELF_DISPLAY_Y, standard } from './immersive-world.js?v=20261214.7';
import { buildPhysicalBook, createPagePrinter, makeBookPage, makeSouvenir, smooth, STORY_PINS } from './immersive-book.js?v=20261214.7';

const MODEL_PATHS = {
  farmer: 'immersive/models/farmer.glb',
  rabbit: 'immersive/models/rabbit.glb',
};
const MAX_CANVAS_PIXELS = 1_650_000;
const SHADOW_REDRAW_INTERVAL = 1000 / 30;
const TURN_DRAG_SLOP = 8;
const TURN_SAMPLE_WINDOW = 88;
const TURN_MAX_FRAME_MS = 34;
const TURN_ANGLE_PADDING = .018;
const TURN_FLAT_ANGLE = Math.acos(1 - 2 * TURN_ANGLE_PADDING);

const STATION = {
  shelf: {
    shelf: 1,
    position: new THREE.Vector3(.05, 4.04, 9.85),
    target: new THREE.Vector3(0, 2.70, .08),
  },
  closed: {
    closed: 1,
    position: new THREE.Vector3(14.19, 8.18, 5.68),
    target: new THREE.Vector3(14.90, 2.27, 1.53),
  },
  open: {
    position: new THREE.Vector3(13.10, 7.04, 8.49),
    target: new THREE.Vector3(13.50, 2.62, 1.44),
  },
};

function loadImage(path, resolveAsset) {
  if (!path) return Promise.resolve(null);
  return Promise.resolve().then(() => resolveAsset(path)).then(url => {
    if (!url) return null;
    return new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = url;
    });
  }).catch(() => null);
}

function resourcesOf(object) {
  const resources = new Set();
  object?.traverse(child => {
    if (child.geometry) resources.add(child.geometry);
    for (const material of [].concat(child.material || [])) {
      resources.add(material);
      for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
    }
    if (child.skeleton) resources.add(child.skeleton);
    if (child.isLight && child.shadow) resources.add(child.shadow);
  });
  return resources;
}

function disposeResources(resources, preserve = new Set()) {
  for (const resource of resources) {
    if (!preserve.has(resource)) resource.dispose?.();
  }
}

function copyPose(pose) {
  return { ...pose, position: pose.position.clone(), target: pose.target.clone() };
}

function configureLighting(scene) {
  scene.background = new THREE.Color('#555e4e');
  scene.fog = new THREE.Fog('#555e4e', 24, 50);
  const sky = new THREE.HemisphereLight('#e5edff', '#dea57d', 1.25);
  scene.add(sky);
  const sun = new THREE.DirectionalLight('#ffe2b6', 2.5);
  sun.castShadow = true;
  sun.shadow.camera.left = -6.8;
  sun.shadow.camera.right = 6.8;
  sun.shadow.camera.top = 5.8;
  sun.shadow.camera.bottom = -5.8;
  sun.shadow.camera.near = .6;
  sun.shadow.camera.far = 24;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.normalBias = .009;
  sun.shadow.bias = -.00021;
  sun.shadow.radius = 2.65;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#beddfb', .54);
  const edge = new THREE.DirectionalLight('#fff1c4', 1.2);
  scene.add(fill, fill.target, edge, edge.target);
  const sunlight = {
    stump: ['#ffdfad', '#ffe5af'], boat: ['#fff1d6', '#d3faff'], jar: ['#ffe6c4', '#ffdabd'],
    race: ['#ffebbd', '#f3ffcf'], crow: ['#ffdaad', '#ffe6b7'],
  };
  return (x, story) => {
    const reading = x / READING_POSITION.x;
    const [key, rim] = sunlight[story] ?? sunlight.stump;
    const mix = (a, b) => THREE.MathUtils.lerp(a, b, reading);
    sky.intensity = mix(1.25, 1.04);
    sky.color.set('#e5edff').lerp(new THREE.Color('#cadfff'), reading);
    sun.color.set('#ffe2b6').lerp(new THREE.Color(key), reading);
    sun.intensity = mix(2.34, 3.28);
    sun.position.set(x - mix(5.7, 7.65), mix(10.8, 9.38), mix(5.2, 4.1));
    // Keep the same texel budget as the shelf but spend it on the open set.
    const ortho = sun.shadow.camera;
    ortho.right = mix(6.8, 4.6);
    ortho.left = -ortho.right;
    ortho.top = mix(5.8, 4.48);
    ortho.bottom = -ortho.top;
    ortho.updateProjectionMatrix();
    sun.shadow.radius = mix(2.65, 4.65);
    sun.shadow.normalBias = mix(.009, .006);
    sun.shadow.intensity = mix(1, .87);
    sun.target.position.set(x, 2.45, .62);
    edge.color.set('#fff1c4').lerp(new THREE.Color(rim), reading);
    edge.position.set(x + mix(2.7, 4.25), mix(6.7, 5.85), -5.1);
    edge.intensity = mix(.48, 2.12);
    fill.intensity = mix(.54, .68);
    edge.target.position.set(x, 2.3, 1.2);
    fill.position.set(x + 4.1, 5.2, 4.0);
    fill.target.position.set(x, 2.57, .31);
  };
}

function fallbackModel(kind) {
  const rabbit = kind === 'rabbit';
  const group = new THREE.Group();
  const primary = standard(rabbit ? '#dcc0a0' : '#717f66');
  const secondary = standard(rabbit ? '#caaa99' : '#c8895e');
  const add = (x, y, z, sx, sy, sz, material) => {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    group.add(mesh);
  };
  if (rabbit) {
    add(0, .17, 0, .16, .18, .22, primary);
    add(0, .34, .12, .125, .13, .13, primary);
    add(-.066, .48, .09, .047, .148, .034, secondary);
    add(.066, .48, .09, .047, .148, .034, secondary);
  } else {
    const trousers = standard('#795a43');
    const hat = standard('#ba8f4b');
    add(-.111, .29, 0, .127, .29, .137, trousers);
    add(.111, .29, .005, .127, .29, .137, trousers);
    add(0, .73, 0, .29, .34, .19, primary);
    add(0, 1.146, .04, .194, .208, .17, secondary);
    add(0, 1.327, .05, .39, .073, .36, hat);
    add(0, 1.40, .05, .235, .11, .215, hat);
    add(-.28, .68, .07, .09, .24, .087, primary);
    add(.28, .68, .07, .09, .24, .087, primary);
  }
  return { group, mixer: null };
}

function actorInstance(asset, clip, kind) {
  if (!asset?.scene) return fallbackModel(kind);
  const group = cloneSkeleton(asset.scene);
  group.traverse(child => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;
    if (child.isSkinnedMesh) child.frustumCulled = false;
  });
  const mixer = new THREE.AnimationMixer(group);
  const findClip = name => asset.animations?.find(item => item.name === name || item.name.endsWith(` ${name}`));
  const base = findClip(clip) ?? findClip('Idle') ?? asset.animations?.[0];
  const action = base ? mixer.clipAction(base).play() : null;
  if (action && kind === 'rabbit' && ['Hop', 'Impact'].includes(clip)) {
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
  }
  mixer.update(0);
  function playClip(name, once = false) {
    const next = findClip(name);
    if (!next) return;
    mixer.stopAllAction();
    const motion = mixer.clipAction(next).reset();
    motion.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    motion.clampWhenFinished = once;
    motion.play();
    mixer.update(0);
    return motion;
  }
  return { group, mixer, action, playClip };
}

function paperAccent() {
  const map = canvasMap((ctx, size) => {
    ctx.translate(size / 2, size / 2);
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff5d8';
    ctx.fillStyle = '#bd702c';
    for (const [angle, radius, length] of [[-2.47, 32, 11], [-1.63, 39, 14], [-.63, 35, 10], [.51, 35, 8]]) {
      ctx.save();
      ctx.rotate(angle);
      ctx.translate(radius, 0);
      ctx.beginPath();
      ctx.moveTo(-length / 2, 0);
      ctx.quadraticCurveTo(0, -1.5, length / 2, -4.5);
      ctx.quadraticCurveTo(length * .93, 0, length / 2, 4.5);
      ctx.quadraticCurveTo(0, 1.5, -length / 2, 0);
      ctx.closePath();
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
  }, 112);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, depthTest: false, toneMapped: false }));
  sprite.visible = false;
  sprite.renderOrder = 5;
  return sprite;
}

function paperImpression() {
  const map = canvasMap((ctx, size) => {
    ctx.translate(size / 2, size / 2);
    const ink = ctx.createRadialGradient(0, 0, 6, 0, 0, 49);
    ink.addColorStop(0, '#88623830');
    ink.addColorStop(.77, '#92724a24');
    ink.addColorStop(1, '#92724a00');
    ctx.fillStyle = ink;
    ctx.fillRect(-50, -50, 100, 100);
    ctx.lineCap = 'round';
    for (const [from, to, radius, color] of [[.18, 2.13, 38, '#826038b3'], [2.38, 3.36, 39, '#a5784b94'],
      [3.58, 5.06, 36, '#8e694389'], [5.21, 6.21, 39, '#7d5939af'], [.40, 2.11, 44, '#fff2c7b5'],
      [3.65, 5.27, 41, '#fff5d3a4']]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, radius * .96, -.11, from, to);
      ctx.lineWidth = radius > 40 ? 2 : 2.45;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }, 104);
  const material = new THREE.MeshBasicMaterial({ map, depthWrite: false, transparent: true, toneMapped: false });
  const print = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), material);
  print.visible = false;
  print.renderOrder = 3;
  return print;
}

export async function createImmersiveStage(canvas, {
  book, books = { stump: book }, titles, resolveAsset, resolveSceneAsset, resumePage, onPickEdition, onHit,
  onDragBegin, onDragProgress, onDragEnd, onUnavailable, onBrowseShelf, onTurnEdge, onHover, onShelfHover, useAlternateCover,
}) {
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
  if (!context || context.isContextLost()) throw new Error('WebGL 2 unavailable');
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: false, antialias: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .96;
  const contact = contactLight(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const camera = new THREE.PerspectiveCamera(34.5, 1, .1, 60);
  const scene = new THREE.Scene();
  const centerLighting = configureLighting(scene);
  const reactionBadge = paperAccent();
  scene.add(reactionBadge);

  const loader = new GLTFLoader();
  const modelAssets = {};
  const protectedResources = new Set();
  let disposed = false;
  let lost = false;
  const modelLoads = new Map(Object.entries(MODEL_PATHS).map(([kind, path]) => [kind, loadModel(kind, path)]));
  async function loadModel(kind, path) {
    try {
      const url = await resolveSceneAsset(path);
      if (!url) return;
      const asset = await loader.loadAsync(url);
      const resources = resourcesOf(asset.scene);
      if (disposed) {
        disposeResources(resources);
        return;
      }
      modelAssets[kind] = asset;
      for (const resource of resources) protectedResources.add(resource);
    } catch {
      // An unavailable character keeps the page readable as an original model sketch.
    }
  }
  const actorsReady = Promise.all(modelLoads.values());
  const noActors = Promise.resolve();
  function modelsFor(id) {
    if (id === 'stump') return actorsReady;
    if (id === 'race') return modelLoads.get('rabbit');
    return noActors;
  }
  // Keep the shelf responsive even if one of the other books is slow to arrive.
  const loadArt = path => loadImage(path, path?.startsWith('immersive/') ? resolveSceneAsset : resolveAsset);
  const illustrations = new Map();
  const backdrops = new Map();
  const coverRequests = new Map(Object.entries(books).map(([id, story]) => [
    id, loadArt(story.pages[0].image).then(image => {
      if (image) illustrations.set(id, image);
      return image;
    }),
  ]));
  const [firstCover, wallpaper, alternateCover] = await Promise.all([
    coverRequests.get('stump'),
    loadImage('immersive/materials/rice-wallpaper.webp', resolveSceneAsset),
    useAlternateCover ? loadImage('immersive/materials/fable-cover.webp', resolveSceneAsset) : null,
  ]);
  const shelfImages = new Map(illustrations);
  if (alternateCover) shelfImages.set('stump', alternateCover);
  const { room, desk, shelf, mural, volumes, bookmarks, updateProgress, updateCovers, shelfLights, shelfMotifs, shelfObjects, tintShelf, deskLamp } =
    buildReadingRoom(scene, alternateCover ?? firstCover, wallpaper, Boolean(alternateCover), shelfImages, titles);
  for (const [id, request] of coverRequests) {
    if (shelfImages.has(id)) continue;
    void request.then(image => {
      if (!image || disposed || lost) return;
      shelfImages.set(id, image);
      if (updateCovers(shelfImages, titles)) scheduleFrame();
    });
  }
  book = books.stump;
  let storyId = 'stump';
  const shelfIds = [...volumes.keys()];
  const shelfPoses = new Map([...volumes].map(([id, volume]) => [id, {
    volume, restDepth: volume.position.z, restHeight: volume.position.y, restAngles: volume.rotation.clone(),
    hinge: volume.getObjectByName('Shelf book cover hinge'), tilt: new THREE.Vector2(),
    light: shelfLights.get(id), motif: shelfMotifs.get(id), lift: 0, velocity: 0,
  }]));
  const coverBounds = new THREE.Box3(new THREE.Vector3(-.61, -.82, -.115), new THREE.Vector3(.61, .82, .115));
  const hoveredCoverBounds = coverBounds.clone().expandByVector(new THREE.Vector3(.05, .14, .068));
  const bookmark = bookmarks.values().next().value;
  const bookmarkBounds = bookmark.geometry.boundingBox.clone().translate(bookmark.position)
    .expandByVector(new THREE.Vector3(.015, .015, .013));
  const localCoverRay = new THREE.Ray();
  const inverseCover = new THREE.Matrix4();
  const coverHit = new THREE.Vector3();
  const coverAim = new THREE.Vector2();
  const pointerTilt = new THREE.Vector2();
  const neutralTilt = new THREE.Vector2();
  const shelfTint = new THREE.Color(0, 0, 0);
  for (const [key, { group }] of shelfObjects) {
    group.userData.hotspot = key;
    const bounds = new THREE.Box3().setFromObject(group);
    const inverse = inverseCover.copy(group.matrixWorld).invert();
    bounds.applyMatrix4(inverse);
    const accent = bounds.getCenter(new THREE.Vector3());
    accent.y = bounds.max.y;
    accent.z += .05;
    group.userData.ornamentBounds = bounds.expandByScalar(.058);
    group.userData.ornamentAccent = accent;
  }
  const souvenirBounds = new THREE.Box3(new THREE.Vector3(-.19, 0, -.11), new THREE.Vector3(.19, .48, .12));
  const souvenirBase = new THREE.CylinderGeometry(.159, .183, .055, 20);
  const shelfTokenHeight = .225;
  const souvenirWood = standard('#6e563a', { roughness: .91 });
  const shelfSouvenirs = new Map();
  const stumpPins = ['hat', 'hoe', 'ears', 'stump', 'rice'];
  function displaySouvenir(id, position) {
    const stand = new THREE.Group();
    stand.position.set((position - 2) * .77, SHELF_DISPLAY_Y, .38);
    stand.userData.hotspot = `souvenir-${id}`;
    const base = new THREE.Mesh(souvenirBase, souvenirWood);
    base.position.y = .024;
    base.receiveShadow = true;
    stand.add(base);
    makeSouvenir(stand, id);
    stand.userData.token.position.y = shelfTokenHeight;
    shelf.add(stand);
    shelfSouvenirs.set(id, stand);
    return stand;
  }
  const physical = buildPhysicalBook();
  desk.add(physical.root);
  const reactionPrint = paperImpression();
  physical.root.add(reactionPrint);
  const printer = createPagePrinter();
  const activePages = new Map();
  const pageImages = new Map();
  const pageWarmups = new WeakMap();
  let modelsReady = false;
  let modelPending;
  function trackModels() {
    const pending = modelsFor(storyId);
    modelPending = pending;
    modelsReady = false;
    void pending.then(() => {
      if (pending !== modelPending) return;
      modelsReady = true;
      scheduleWarmup();
    });
  }
  let warmQueue = [];
  let warmHandle = null;
  let openingPreparation = null;
  const requestIdle = window.requestIdleCallback?.bind(window) ?? (work => setTimeout(work, 40));
  const cancelIdle = window.cancelIdleCallback?.bind(window) ?? clearTimeout;
  const raycaster = new THREE.Raycaster();
  const rayPoint = new THREE.Vector2();
  const projectedAnchor = new THREE.Vector3();
  const skinnedVertex = new THREE.Vector3();
  const cameraAim = new THREE.Vector3();
  const labelOffsets = new WeakMap();
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reducePreferences = { forced: false };
  const view = copyPose(STATION.shelf);
  let edition = storyId;
  let location = 'shelf';
  let viewportHeight = 900;
  let index = 0;
  let lastReadPage = resumePage;
  let operation = 0;
  let frameId = 0;
  let lastPaint = 0;
  let lastShadowPaint = -Infinity;
  let shadowDirty = true;
  let lightingX, lightingStory;
  let tween = null;
  let preview = null;
  let volumeTransfer = null;
  let pressing = null;
  let carry = null;
  let narratedView = null;
  let playbackPaused = false;
  function setPlaybackPaused(paused) {
    if (playbackPaused === paused) return;
    playbackPaused = paused;
    if (!paused) {
      lastPaint = 0;
      invalidate();
    }
  }
  let focused = null;
  let zoomed = false;
  let reaction = null;
  let reactionTimer;
  let pointerContact = null;
  let returningProp = null;
  let collected = new Set();
  let browsedEdition = storyId;
  let shelfInitialized = false;
  let hoveredVolume = null;
  let coverUnderPointer = null;
  let tiltedCover = null;
  const shelfReactions = new Map();
  const shelfDecorMotion = new Map();
  const pinPreviews = new Map();
  let hoveredPin = null;
  let shelfInMotion = false;
  let shelfTintWeight = 0;
  let hoverFrame = 0;
  let pendingHover = null;

  const motionReduced = requested => Boolean(requested || motionQuery.matches || reducePreferences.forced);

  function fitCamera() {
    const { aspect } = camera;
    const portrait = aspect < .9;
    const shelf = view.shelf ?? 0;
    const closed = view.closed ?? 0;
    const open = 1 - shelf - closed;
    // Shift the lens, not the viewing direction. This keeps the two pages in
    // proportion and keeps raycasting aligned with the visible paper.
    const shelfZoom = portrait ? Math.min(.85, 1.67 * aspect) : Math.min(1, aspect / 1.42);
    const coverZoom = portrait ? Math.min(.48, aspect) : Math.min(1, aspect / 1.53);
    // Leave room for the fore-edge and the binding in a normal reading view.
    // Very wide phones have the controls below the spread, so lift the book a little.
    const wide = smooth((aspect - 1.70) / .46);
    const pageZoom = portrait ? Math.min(.50, aspect * .74) : Math.min(.97, aspect / 1.945);
    const cx = portrait ? .5 : .5 + .178 * closed + .150 * open;
    const portraitY = .318 + .034 * smooth((.67 - aspect) / .20);
    const cy = .5 * shelf + (portrait ? .29 : .49) * closed + (portrait ? portraitY : .485 - wide * .019) * open;
    const zoom = shelfZoom * shelf + coverZoom * closed + pageZoom * open;
    const dx = .5 - cx;
    const dy = .5 - cy;
    if (!camera.view?.enabled || camera.zoom !== zoom || camera.view?.offsetX !== dx * aspect || camera.view?.offsetY !== dy) {
      camera.zoom = zoom;
      camera.setViewOffset(aspect, 1, dx * aspect, dy, aspect, 1);
    }
    cameraAim.copy(view.target);
    cameraAim.x += (view.browse ?? 0) * (portrait ? 1 : .045);
    cameraAim.y += .24 * shelf * smooth((700 - viewportHeight) / 260);
    camera.position.subVectors(view.position, view.target).add(cameraAim);
    camera.lookAt(cameraAim);
  }

  function render(time) {
    frameId = 0;
    if (disposed || lost) return;
    const delta = lastPaint ? Math.min((time - lastPaint) / 1000, .046) : 0;
    lastPaint = time;
    const changing = tween;
    if (changing) {
      changing.start ??= time;
      if (changing.frameLimit) {
        changing.start += Math.max(0, time - (changing.lastFrame ?? time) - changing.frameLimit);
        changing.lastFrame = time;
      }
      const fraction = THREE.MathUtils.clamp((time - changing.start) / changing.duration, 0, 1);
      changing.update(smooth(fraction), fraction);
      if (fraction >= 1 && tween === changing) {
        tween = null;
        changing.resolve(true);
      }
    }
    const turningPaper = paintPendingTurn();
    const adjustingVolumes = updateShelfVolumes(shelfInMotion ? delta : Math.min(delta, 1 / 60));
    const reactingShelf = updateShelfSouvenirs(time);
    const reactingDecor = updateShelfDecor(time);
    const adjustingPin = updatePinPreviews(Math.min(delta, 1 / 60));
    const current = activePages.get(index);
    const playing = location === 'open' && !playbackPaused && !preview && !motionReduced() && Boolean(current?.live.some(actor => actor.mixer || actor.updateMotion));
    if (playing) {
      for (const actor of current.live) {
        if (!actor.motionDrivesMixer) actor.mixer?.update(delta);
        actor.updateMotion?.(delta);
        actor.alignProps?.();
      }
    }
    if (reaction) updateReaction(time);
    const reactingPage = Boolean(reaction?.pose);
    if (returningProp) {
      shadowDirty = true;
      const { object, from, origin, start } = returningProp;
      const progress = Math.min(1, (time - start) / 370);
      object.position.lerpVectors(from, origin, smooth(progress));
      if (progress === 1) returningProp = null;
    }
    if (narratedView && playing && !tween && !pressing && !focused && !zoomed) {
      directSpread(view, STATION.open, READING_POSITION, storyId, index, narratedView);
    }
    fitCamera();
    const inFlight = location === 'travelling' || (location === 'closing' && carry);
    const lightCenter = inFlight ? THREE.MathUtils.clamp(view.target.x, 0, READING_POSITION.x)
      : location === 'shelf' ? 0 : READING_POSITION.x;
    // Detach a few hundred static objects to skip matrix updates and
    // shadow traversals while reading. The lamp light stays in the room.
    if (location === 'shelf' || inFlight) {
      if (!shelf.parent) room.add(shelf);
    } else if (shelf.parent) shelf.removeFromParent();
    // Pull the painted backdrop out of the reading camera's wide left margin.
    mural.material.opacity = 1 - smooth((lightCenter - 5.2) / 4.8);
    mural.visible = mural.material.opacity > .001;
    if (lightCenter !== lightingX || lightingStory !== storyId) {
      centerLighting(lightCenter, storyId);
      lightingStory = storyId;
      lightingX = lightCenter;
      shadowDirty = true;
    }
    const movingShadows = inFlight || location === 'opening' || location === 'closing'
      || preview || playing || adjustingVolumes || reactingDecor || reactingPage || pressing?.prop || returningProp;
    // The sunlight stays in the room as the reader looks around. Reuse its map
    // across color frames and refresh it when a casting surface actually moves.
    if (adjustingVolumes || reactingDecor || reactingPage || (changing && location !== 'open') || turningPaper
      || playing || returningProp) shadowDirty = true;
    if (shadowDirty && (!movingShadows || time - lastShadowPaint >= SHADOW_REDRAW_INTERVAL - 1)) {
      renderer.shadowMap.needsUpdate = true;
      lastShadowPaint = time;
      shadowDirty = false;
    }
    if (contact) contact.render(scene, camera, 1 - (view.shelf ?? 0) - (view.closed ?? 0));
    else renderer.render(scene, camera);
    scheduleWarmup();
    const active = tween || (reaction && !reaction.reduced) || returningProp || playing || adjustingVolumes || reactingShelf
      || reactingDecor || adjustingPin || (preview && shadowDirty);
    if (active && !document.hidden) scheduleFrame();
  }

  function scheduleFrame() {
    if (!frameId && !disposed && !lost) frameId = requestAnimationFrame(render);
  }

  function invalidate() {
    shadowDirty = true;
    scheduleFrame();
  }

  function abortTween() {
    if (tween) tween.resolve(false);
    tween = null;
  }

  function animate(duration, update, reduced = false, frameLimit) {
    abortTween();
    if (motionReduced(reduced)) {
      update(1, 1);
      invalidate();
      return Promise.resolve(true);
    }
    return new Promise(resolve => {
      tween = { duration, update, resolve, frameLimit };
      invalidate();
    });
  }

  function setCamera(destination, progress, starting) {
    view.position.lerpVectors(starting.position, destination.position, progress);
    view.target.lerpVectors(starting.target, destination.target, progress);
    view.shelf = THREE.MathUtils.lerp(starting.shelf ?? 0, destination.shelf ?? 0, progress);
    view.closed = THREE.MathUtils.lerp(starting.closed ?? 0, destination.closed ?? 0, progress);
    view.browse = THREE.MathUtils.lerp(starting.browse ?? 0, destination.browse ?? 0, progress);
  }

  function measure() {
    if (disposed) return;
    const { width, height } = canvas.getBoundingClientRect();
    if (width < 2 || height < 2) return;
    if (pressing && (camera.aspect !== width / height || viewportHeight !== height)) cancelGesture();
    viewportHeight = height;
    camera.aspect = width / height;
    camera.clearViewOffset();
    const ratio = Math.min(window.devicePixelRatio || 1, width < 740 ? 1.75 : 1.25, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
    renderer.setDrawingBufferSize(Math.round(width), Math.round(height), ratio);
    scheduleFrame();
  }

  const observer = new ResizeObserver(measure);
  observer.observe(canvas);
  measure();

  function clearReaction() {
    clearTimeout(reactionTimer);
    reactionTimer = undefined;
    reactionBadge.visible = false;
    reactionPrint.visible = false;
    if (reaction?.pose) {
      reaction.pose(0, 0);
      shadowDirty = true;
    }
    reaction = null;
  }

  function placeReactionBadge() {
    const { anchor, offset, object, triangle } = reaction;
    const position = reactionBadge.position;
    if (!triangle) {
      anchor.localToWorld(position.copy(offset));
      return;
    }
    // A real surface hit on a moving actor is kept in the triangle's barycentric coordinates.
    object.updateWorldMatrix(true, true);
    const { a, b, c, weights } = triangle;
    anchor.getVertexPosition(a, position).multiplyScalar(weights.x);
    position.addScaledVector(anchor.getVertexPosition(b, skinnedVertex), weights.y);
    position.addScaledVector(anchor.getVertexPosition(c, skinnedVertex), weights.z);
    position.applyMatrix4(anchor.matrixWorld);
  }

  function updateReaction(time) {
    reaction.start ??= time;
    const fraction = Math.min(1, (time - reaction.start) / reaction.duration);
    if (fraction === 1) {
      clearReaction();
      return;
    }
    const reduced = reaction.reduced || motionReduced();
    if (!reduced && reaction.pose) {
      const arc = Math.sin(Math.PI * smooth(fraction));
      const rock = Math.sin(fraction * Math.PI * 3.5) * (1 - fraction);
      reaction.pose(arc, rock);
    } else reaction.pose?.(0, 0);
    placeReactionBadge();
    const growth = reduced ? 1 : .85 + smooth(fraction) * .28;
    const fade = reduced ? 1 : 1 - smooth((fraction - .38) / .62);
    // Leave the face clear when a child taps an eye or follows a spoken name.
    reactionBadge.center.set(.5, reaction.portrait ? .02 : .5);
    reactionBadge.scale.setScalar(reaction.size * growth);
    reactionBadge.material.opacity = reaction.strength * fade;
    reactionBadge.visible = true;
    if (reaction.print) {
      physical.root.worldToLocal(reactionPrint.position.copy(reactionBadge.position));
      const leafY = physical.tapSurfaces.left.position.y;
      reactionPrint.position.y = leafY + .04;
      const radius = reaction.print * growth;
      reactionPrint.scale.set(radius, 1, radius * .70);
      reactionPrint.material.opacity = .83 * fade;
      reactionPrint.visible = true;
    }
  }

  function clearCarry() {
    carry?.removeFromParent();
    carry = null;
  }

  function setLocale(id) {
    const volume = volumes.get(id);
    if (!volume) return;
    edition = id;
    physical.setCover(volume.userData.cover, volume.userData.cloth);
    invalidate();
  }

  function setBook(id, resume = 1) {
    if (disposed || lost || location !== 'shelf' || !Object.hasOwn(books, id)) return false;
    if (storyId !== id) {
      operation++;
      openingPreparation = null;
      if (warmHandle !== null) cancelIdle(warmHandle);
      warmHandle = null;
      warmQueue = [];
      pageImages.clear();
      pinPreviews.clear();
      trimPages(() => false);
      storyId = id;
      trackModels();
      book = books[id];
      setCollected([]);
      index = 0;
      lastReadPage = resume;
      warmOpening();
    } else setResumePage(resume);
    setLocale(id);
    return true;
  }

  function updateTitles(next) {
    titles = next;
    if (updateCovers(shelfImages, titles)) scheduleFrame();
  }

  function setShelfProgress(progress) {
    if (updateProgress(progress)) scheduleFrame();
  }

  function playShelfSouvenir(id) {
    const stand = shelfSouvenirs.get(id);
    if (location !== 'shelf' || !stand?.visible || disposed || lost) return false;
    const token = stand.userData.token;
    const reduced = motionReduced();
    if (!reduced && !shelfReactions.has(token)) shelfReactions.set(token, null);
    clearReaction();
    reaction = {
      object: stand, anchor: token, offset: new THREE.Vector3(0, .04, .044),
      reduced, strength: 1, duration: 660, size: .60,
    };
    scheduleFrame();
    return true;
  }

  function updateShelfSouvenirs(time) {
    if (!shelfReactions.size) return false;
    const stop = location !== 'shelf' || motionReduced();
    for (const [token, from] of shelfReactions) {
      const start = from ?? time;
      if (from === null) shelfReactions.set(token, start);
      const progress = stop ? 1 : Math.min((time - start) / 740, 1);
      if (progress === 1) {
        token.position.y = shelfTokenHeight;
        token.rotation.set(0, 0, 0);
        shelfReactions.delete(token);
      } else {
        const arc = Math.sin(Math.PI * smooth(progress));
        const rock = Math.sin(progress * Math.PI * 3.3) * (1 - progress);
        token.position.y = shelfTokenHeight + arc * .12;
        token.rotation.set(-arc * .16, arc * .52, rock * .21);
      }
    }
    return shelfReactions.size > 0;
  }

  function playShelfOrnament(key) {
    const ornament = shelfObjects.get(key);
    if (location !== 'shelf' || !ornament || disposed || lost) return false;
    const { group, activate, pose } = ornament;
    const value = activate?.();
    const reduced = motionReduced();
    if (!reduced && pose && !shelfDecorMotion.has(ornament)) shelfDecorMotion.set(ornament, null);
    clearReaction();
    reaction = {
      object: group, anchor: group, offset: group.userData.ornamentAccent,
      reduced, strength: 1, duration: 710, size: .65,
    };
    invalidate();
    return value;
  }

  function updateShelfDecor(time) {
    if (!shelfDecorMotion.size) return false;
    const stop = location !== 'shelf' || motionReduced();
    for (const [ornament, from] of shelfDecorMotion) {
      const start = from ?? time;
      if (from === null) shelfDecorMotion.set(ornament, start);
      const progress = stop ? 1 : Math.min(1, (time - start) / 780);
      if (progress === 1) {
        ornament.pose(0, 0);
        shelfDecorMotion.delete(ornament);
        shadowDirty = true;
      } else {
        ornament.pose(Math.sin(Math.PI * smooth(progress)),
          Math.sin(progress * Math.PI * 3.2) * (1 - progress));
      }
    }
    return shelfDecorMotion.size > 0;
  }

  function setHoveredPin(key) {
    const object = location === 'open' && key?.startsWith('pin-') ? activePages.get(index)?.objects.get(key) : null;
    const token = object?.visible ? object.userData.token ?? null : null;
    if (token === hoveredPin) return;
    hoveredPin = token;
    if (token && !pinPreviews.has(token)) {
      pinPreviews.set(token, { amount: 0, height: token.position.y });
    }
    if (pinPreviews.size) scheduleFrame();
  }

  function updatePinPreviews(delta) {
    let active = false;
    const staticMotion = motionReduced();
    for (const [token, pose] of pinPreviews) {
      const goal = token === hoveredPin && location === 'open' && !preview && token.parent?.visible ? 1 : 0;
      const atRest = staticMotion || Math.abs(pose.amount - goal) < .004;
      pose.amount = atRest ? goal : THREE.MathUtils.damp(pose.amount, goal, 18, delta);
      token.position.y = pose.height + (staticMotion ? 0 : .037 * pose.amount);
      token.scale.setScalar(1 + .24 * pose.amount);
      if (!goal && atRest) pinPreviews.delete(token);
      active ||= !atRest;
    }
    return active;
  }

  function setShelfHover(id) {
    const next = location === 'shelf' && volumes.has(id) ? id : null;
    if (hoveredVolume === next) return;
    hoveredVolume = next;
    invalidate();
  }

  function reportCoverUnderPointer(id) {
    if (coverUnderPointer === id) return;
    coverUnderPointer = id;
    onShelfHover?.(id);
  }

  function pointShelfCover(id) {
    if (tiltedCover === id && (!id || pointerTilt.distanceToSquared(coverAim) < .0005)) return;
    tiltedCover = id;
    pointerTilt.copy(id ? coverAim : neutralTilt);
    scheduleFrame();
  }

  function placeShelfVolume(pose) {
    const lift = THREE.MathUtils.clamp(pose.lift, 0, 1);
    pose.volume.position.y = pose.restHeight + .17 * lift;
    pose.volume.position.z = pose.restDepth + .30 * lift;
    pose.volume.rotation.set(
      pose.restAngles.x + (.19 + .086 * pose.tilt.y) * lift,
      pose.restAngles.y + (-.16 + .118 * pose.tilt.x) * lift,
      pose.restAngles.z - .035 * pose.tilt.x * lift,
    );
    if (pose.hinge) pose.hinge.rotation.y = -.115 * lift;
    pose.volume.userData.coverSurface.emissiveIntensity = .16 * lift;
    pose.light.material.opacity = .15 + .68 * lift;
    if (lift > .006) pose.motif.userData.paint();
    pose.motif.material.opacity = lift;
    pose.motif.visible = pose.motif.material.opacity > .006;
  }

  function updateShelfVolumes(delta) {
    if (location !== 'shelf' && location !== 'travelling') {
      shelfInMotion = false;
      return false;
    }
    const stiffness = 21;
    const decay = Math.exp(-stiffness * delta);
    let moving = false;
    let tintWeight = 0;
    const reduced = motionReduced();
    const steer = 1 - Math.exp(-24 * delta);
    shelfTint.setRGB(0, 0, 0);
    for (const [id, pose] of shelfPoses) {
      const lift = id === hoveredVolume ? 1 : 0;
      const difference = pose.lift - lift;
      if (reduced || (Math.abs(difference) < .001 && Math.abs(pose.velocity) < .02)) {
        pose.lift = lift;
        pose.velocity = 0;
      } else {
        // A critically damped spring preserves velocity when the pointer changes books mid-motion.
        const slope = pose.velocity + stiffness * difference;
        pose.lift = lift + (difference + slope * delta) * decay;
        pose.velocity = (pose.velocity - stiffness * slope * delta) * decay;
        moving = true;
      }
      const aim = !reduced && lift && id === tiltedCover ? pointerTilt : neutralTilt;
      if (!reduced && pose.tilt.distanceToSquared(aim) > .000016) {
        pose.tilt.lerp(aim, steer);
        moving = true;
      } else pose.tilt.copy(aim);
      placeShelfVolume(pose);
      const weight = Math.max(0, pose.lift);
      const tint = pose.light.material.color;
      tintWeight += weight;
      shelfTint.r += tint.r * weight;
      shelfTint.g += tint.g * weight;
      shelfTint.b += tint.b * weight;
    }
    if (tintWeight) shelfTint.multiplyScalar(1 / tintWeight);
    shelfTintWeight = Math.min(1, tintWeight);
    tintShelf(shelfTint, shelfTintWeight);
    shelfInMotion = moving;
    return moving;
  }

  function browseEdition(id) {
    const volume = volumes.get(id);
    if (!volume || location !== 'shelf') return Promise.resolve(false);
    browsedEdition = id;
    const pose = copyPose(STATION.shelf);
    pose.browse = volume.position.x;
    const starting = copyPose(view);
    const originDepths = [...shelfPoses.values()].map(item => [item, item.restDepth]);
    // On a narrow display the first frame should already show the chosen
    // book under the title. Later swipes can animate between adjacent books.
    const first = !shelfInitialized;
    shelfInitialized = true;
    return animate(camera.aspect < .9 ? 275 : 390, progress => {
      setCamera(pose, progress, starting);
      for (const [item, depth] of originDepths) {
        item.restDepth = THREE.MathUtils.lerp(depth, item.volume === volume ? .617 : .457, progress);
      }
    }, first);
  }

  function volumeFlight(volume, reverse) {
    clearCarry();
    // The outer group holds the cover texture as metadata. Copy its meshes to keep their GPU resources shared.
    const visibleVolume = new THREE.Group();
    visibleVolume.add(...volume.children.map(mesh => mesh.clone()));
    const ribbon = visibleVolume.getObjectByName('Reading progress bookmark');
    const ribbonHeight = ribbon.position.y;
    const hinge = visibleVolume.getObjectByName('Shelf book cover hinge');
    const shelfOpening = hinge?.rotation.y ?? 0;
    scene.add(visibleVolume);
    carry = visibleVolume;
    const upright = volume.getWorldQuaternion(new THREE.Quaternion());
    const horizontal = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const shelfPoint = volume.getWorldPosition(new THREE.Vector3());
    const { centerX, surfaceY, width, length } = physical.closedCover;
    const coverFace = volume.getObjectByName('Shelf book cover illustration')
      ?? volume.children.find(item => item.material === volume.userData.coverSurface);
    const coverDepth = coverFace?.position.z ?? .112;
    const edgeDepth = coverDepth - coverBounds.min.z;
    const thicknessScale = (surfaceY + .003) / edgeDepth;
    const deskPoint = READING_POSITION.clone().add(new THREE.Vector3(
      centerX, surfaceY - coverDepth * thicknessScale, 0,
    ));
    const silhouette = coverFace?.geometry.parameters;
    const deskScale = new THREE.Vector3(width / (silhouette?.width ?? 1.18),
      length / (silhouette?.height ?? 1.61), thicknessScale);
    const fullScale = new THREE.Vector3(1, 1, 1);
    const path = new THREE.CubicBezierCurve3(
      shelfPoint,
      shelfPoint.clone().add(new THREE.Vector3(1.7, 1.30, 3.18)),
      deskPoint.clone().add(new THREE.Vector3(-2.32, 2.50, 2.85)),
      deskPoint,
    );
    function paint(value) {
      if (!carry) return;
      const elapsed = reverse ? 1 - value : value;
      const approach = THREE.MathUtils.clamp((elapsed - .77) / .15, 0, 1);
      // Match the travel speed into the approach, then meet the desktop at zero speed.
      const at = elapsed < .77 ? elapsed : .77 + .23 * smooth(approach)
        + .15 * approach * (1 - approach) ** 2;
      path.getPoint(at, carry.position);
      carry.quaternion.slerpQuaternions(upright, horizontal, smooth((at - .045) / .955));
      carry.scale.lerpVectors(fullScale, deskScale, smooth(at));
      ribbon.position.y = ribbonHeight - .33 * smooth(at);
      if (hinge) hinge.rotation.y = shelfOpening * (1 - smooth((at - .42) / .54));
      // Compress the gathered pages briefly, keeping the lower edge on the desk.
      const contact = THREE.MathUtils.clamp((elapsed - .92) / .08, 0, 1);
      const give = Math.sin(Math.PI * contact) ** 2 * .038 * deskScale.z;
      carry.scale.z -= give;
      carry.position.y += give * coverBounds.min.z;
    }
    return { paint, arrival: reverse ? shelfPoint : deskPoint };
  }

  function returnLiftedVolume(volume) {
    const from = carry.position.clone();
    const to = volume.getWorldPosition(new THREE.Vector3());
    const fromRotation = carry.quaternion.clone();
    const toRotation = volume.getWorldQuaternion(new THREE.Quaternion());
    const fromScale = carry.scale.clone();
    const toScale = volume.getWorldScale(new THREE.Vector3());
    const hinge = carry.getObjectByName('Shelf book cover hinge');
    const fromHinge = hinge?.rotation.y ?? 0;
    const ribbon = carry.getObjectByName('Reading progress bookmark');
    const ribbonHeight = ribbon.position.y;
    const finishedRibbonHeight = volume.getObjectByName('Reading progress bookmark').position.y;
    const distance = from.distanceTo(to);
    const rise = Math.min(.46, distance * .18);
    return {
      arrival: to,
      duration: Math.min(1040, 340 + distance * 52),
      paint(fraction) {
        carry.position.lerpVectors(from, to, fraction);
        carry.position.y += Math.sin(Math.PI * fraction) * rise;
        carry.quaternion.slerpQuaternions(fromRotation, toRotation, fraction);
        carry.scale.lerpVectors(fromScale, toScale, fraction);
        if (hinge) hinge.rotation.y = fromHinge * (1 - fraction);
        ribbon.position.y = THREE.MathUtils.lerp(ribbonHeight, finishedRibbonHeight, fraction);
      },
    };
  }

  function trackFlight(destination, arrival) {
    // Keep the cover in view along its curved path. Preserve camera offsets
    // at both ends, including a partially lifted volume if the reader cancels.
    const starting = copyPose(view);
    const departureOffset = starting.target.clone().sub(carry.position);
    const arrivalOffset = destination.target.clone().sub(arrival);
    const translation = new THREE.Vector3();
    return progress => {
      setCamera(destination, progress, starting);
      const departure = 1 - smooth(progress / .53);
      const approach = 1 - smooth((1 - progress) / .53);
      view.browse = (starting.browse ?? 0) * departure + (destination.browse ?? 0) * approach;
      translation.copy(carry.position).sub(view.target)
        .addScaledVector(departureOffset, departure)
        .addScaledVector(arrivalOffset, approach);
      view.target.add(translation);
      view.position.add(translation);
    };
  }

  async function selectEdition(id) {
    const volume = volumes.get(id);
    if (!volume || location !== 'shelf' || disposed || lost) return false;
    if (pressing) cancelGesture();
    if (id !== storyId && !setBook(id)) return false;
    const token = ++operation;
    preview = null;
    clearReaction();
    for (const item of volumes.values()) item.visible = item !== volume;
    physical.root.visible = false;
    physical.setOpen(0);
    setLocale(id);
    const { paint: fly, arrival } = volumeFlight(volume, false);
    pointShelfCover(null);
    setShelfHover(null);
    reportCoverUnderPointer(null);
    browsedEdition = id;
    location = 'travelling';
    fly(0);
    const follow = trackFlight(STATION.closed, arrival);
    const transfer = animate(1060, progress => {
      fly(progress);
      follow(progress);
    });
    volumeTransfer = transfer;
    const complete = await transfer;
    if (volumeTransfer === transfer) volumeTransfer = null;
    if (!complete || token !== operation || disposed) return false;
    clearCarry();
    physical.root.visible = true;
    location = 'closed';
    invalidate();
    return true;
  }

  function requestPageImage(pageIndex) {
    if (pageImages.has(pageIndex)) return pageImages.get(pageIndex);
    const asset = { ready: false, image: null };
    const cover = coverRequests.get(storyId);
    const path = book.pages[pageIndex].image;
    // This wide print is shared by the book's pop-ups. Leave the shelf fast
    // and retain the original procedural scenery if a print cannot load.
    if (storyId !== 'stump' && !backdrops.has(storyId)) {
      backdrops.set(storyId, loadArt('immersive/materials/' + storyId + '-vista.webp'));
    }
    // A vista supplies the complete pop-up print. Only decode the fallback
    // illustration if that shared backdrop is unavailable.
    const art = pageIndex === 0 ? cover : storyId === 'stump' ? loadArt(path)
      : backdrops.get(storyId).then(vista => vista || loadArt(path));
    asset.pending = Promise.all([art, cover, backdrops.get(storyId)]).then(async ([image, , vista]) => {
      asset.vista = vista;
      await image?.decode?.().catch(() => {});
      asset.image = image;
      asset.ready = true;
      if (pageImages.get(pageIndex) === asset) scheduleWarmup();
      return image;
    });
    pageImages.set(pageIndex, asset);
    return asset;
  }

  function buildPage(pageIndex, image) {
    if (disposed || lost) return null;
    if (activePages.has(pageIndex)) return activePages.get(pageIndex);
    const page = makeBookPage(book.pages[pageIndex], pageIndex, image, modelAssets, actorInstance,
      illustrations.get(storyId), printer, pageImages.get(pageIndex)?.vista);
    // Three updates world matrices even for invisible descendants. Keep
    // prewarmed spreads off the scene graph until their paper starts rising.
    for (const texture of printer.sharedTextures()) protectedResources.add(texture);
    finishPaper(page.group);
    const emerge = page.emerge;
    page.emerge = progress => {
      emerge(progress);
      if (page.group.visible) {
        if (!page.group.parent) physical.root.add(page.group);
      } else page.group.removeFromParent();
    };
    activePages.set(pageIndex, page);
    syncPins(page);
    return page;
  }

  async function prepare(pageIndex) {
    if (activePages.has(pageIndex)) return activePages.get(pageIndex);
    if (!book.pages[pageIndex]) return null;
    const asset = requestPageImage(pageIndex);
    const [image] = await Promise.all([asset.pending, modelPending]);
    return pageImages.get(pageIndex) === asset ? buildPage(pageIndex, image) : null;
  }

  function prewarmPageResources(page) {
    if (pageWarmups.has(page)) return pageWarmups.get(page);
    for (const texture of [page.leftMap, page.leftMirror, page.rightMap, ...resourcesOf(page.group)]) {
      if (texture.isTexture) renderer.initTexture(texture);
    }
    const warmup = { ready: false, pending: null };
    warmup.pending = (contact ? contact.compile(page.group, camera, scene)
      : renderer.compileAsync(page.group, camera, scene)).catch(() => {}).then(() => {
      warmup.ready = true;
    });
    pageWarmups.set(page, warmup);
    return warmup;
  }

  async function prepareOpening(pageIndex, onProgress) {
    if (disposed || lost || !book.pages[pageIndex]) return false;
    const request = { pageIndex };
    openingPreparation = request;
    const current = () => openingPreparation === request && !disposed && !lost;
    try {
      const cachedPage = activePages.get(pageIndex);
      const art = cachedPage ? null : requestPageImage(pageIndex);
      let lastReported = -1;
      const notify = () => {
        if (!current()) return;
        const artReady = !art || art.ready;
        const paperReady = Boolean(pageWarmups.get(activePages.get(pageIndex))?.ready);
        const completed = Number(modelsReady) + Number(artReady) + Number(paperReady);
        if (lastReported === completed) return;
        lastReported = completed;
        const step = paperReady ? 'ready' : !modelsReady ? 'characters' : !artReady ? 'illustration' : 'paper';
        onProgress?.({ completed, total: 3, step });
      };
      notify();
      if (lastReported === 3) return true;
      const [image] = await Promise.all([
        art?.pending.then(image => { notify(); return image; }),
        modelPending.then(notify),
      ]);
      // Decode assets during the flight, then assemble and upload the paper scene after it lands.
      if (volumeTransfer) await volumeTransfer;
      if (!current()) return false;
      const page = activePages.get(pageIndex) ?? buildPage(pageIndex, image);
      if (!page) return false;
      await prewarmPageResources(page).pending;
      notify();
      return current();
    } finally {
      if (openingPreparation === request) openingPreparation = null;
    }
  }

  function trimPages(keep) {
    for (const [at, page] of activePages) {
      if (keep(at)) continue;
      page.group.removeFromParent();
      for (const { mixer, group } of page.live) {
        mixer?.stopAllAction();
        mixer?.uncacheRoot(group);
      }
      disposeResources(new Set([...resourcesOf(page.group), ...page.ownedMaps]), protectedResources);
      activePages.delete(at);
    }
  }

  function scheduleWarmup() {
    if (disposed || lost || document.hidden || pressing || tween || preview || warmHandle !== null || !modelsReady) return;
    const next = warmQueue[0];
    const asset = pageImages.get(next);
    if (!asset?.ready) return;
    warmHandle = requestIdle(() => {
      warmHandle = null;
      if (!disposed && !lost && !document.hidden && !pressing && !tween && !preview && warmQueue[0] === next && pageImages.get(next) === asset) {
        warmQueue.shift();
        if (!activePages.has(next)) {
          const page = buildPage(next, asset.image);
          prewarmPageResources(page);
        }
      }
      scheduleWarmup();
    }, { timeout: 220 });
  }

  function warmPages(candidates) {
    const wanted = new Set(candidates.filter(value => book.pages[value]));
    warmQueue = [...wanted].filter(value => !activePages.has(value));
    for (const value of pageImages.keys()) if (!wanted.has(value)) pageImages.delete(value);
    for (const value of warmQueue) requestPageImage(value);
    scheduleWarmup();
  }

  function warmOpening() {
    const candidates = [1, 2, 0, lastReadPage];
    trimPages(at => candidates.includes(at));
    warmPages(candidates);
  }

  function setResumePage(pageIndex) {
    if (lastReadPage === pageIndex) return;
    lastReadPage = pageIndex;
    if (location === 'shelf') warmOpening();
  }

  function prefetchImage(pageIndex) {
    if (book.pages[pageIndex] && !activePages.has(pageIndex)) requestPageImage(pageIndex);
  }

  function resetPageMotion(page, reduced) {
    for (const actor of page.live) {
      actor.action?.reset().play();
      actor.resetMotion?.(reduced);
      actor.mixer?.update(0);
      actor.alignProps?.();
    }
  }

  function showAt(pageIndex, page, direction = 1) {
    for (const other of activePages.values()) if (other !== page) other.emerge(0);
    narratedView = null;
    index = pageIndex;
    lastReadPage = index;
    physical.finishTurn(page);
    physical.shiftStack(index, book.pages.length);
    page.emerge(1);
    resetPageMotion(page, motionReduced());
    trimPages(at => Math.abs(at - index) <= 1);
    warmPages([index, index + direction, index - direction]);
  }

  async function open(pageIndex, opts = {}) {
    if (disposed || lost || location !== 'closed') return false;
    if (openingPreparation?.pageIndex !== pageIndex) openingPreparation = null;
    const token = ++operation;
    abortTween();
    prefetchImage(pageIndex + 1);
    prefetchImage(pageIndex - 1);
    const page = await prepare(pageIndex);
    if (!page || disposed || token !== operation) return false;
    clearCarry();
    preview = null;
    physical.root.visible = true;
    physical.setOpen(0);
    physical.setPrinted(page);
    location = 'opening';
    const starting = copyPose(view);
    const complete = await animate(1160, (progress, elapsed) => {
      physical.setOpen(smooth(elapsed / .55));
      setCamera(STATION.open, progress, starting);
      page.emerge((elapsed - .56) / .44);
    }, opts.reduced);
    if (!complete || token !== operation || disposed) return false;
    physical.setOpen(1);
    showAt(pageIndex, page);
    location = 'open';
    invalidate();
    return true;
  }

  function foldPair(turnState) {
    // Reversible phases for both drag and automatic turns. The moving
    // sheet only leaves the stack while both pop-ups are fully folded.
    const progress = turnState.progress;
    turnState.fromPage.emerge(1 - progress / .205);
    turnState.toPage?.emerge((progress - .795) / .205);
    const fraction = THREE.MathUtils.clamp((progress-.205)/.59,0,1);
    const printedDestination = turnState.toPage ?? turnState.fromPage;
    if (turnState.printedDestination !== printedDestination) {
      physical.turn(turnState.fromPage, printedDestination, turnState.direction, fraction);
      turnState.printedDestination = printedDestination;
    } else {
      physical.setTurnProgress(fraction, turnState.direction);
    }
  }

  function paintPendingTurn() {
    if (!preview?.dirty || !preview.fromPage) return false;
    preview.dirty = false;
    if (preview.progress === 0 && !preview.printedDestination) return false;
    foldPair(preview);
    return true;
  }

  function getTurn(from, to, progress) {
    if (preview?.from === from && preview.to === to) {
      if (preview.progress !== progress) {
        preview.progress = progress;
        preview.dirty = true;
        invalidate();
      }
      return preview;
    }
    const slot = {
      from, to, direction: Math.sign(to - from), progress, dirty: true,
      fromPage: activePages.get(from), toPage: activePages.get(to),
    };
    preview = slot;
    invalidate();
    slot.ready = slot.toPage ? Promise.resolve(true) : prepare(to).then(toPage => {
      if (disposed || lost || preview !== slot || !toPage) return false;
      slot.toPage = toPage;
      slot.dirty = true;
      invalidate();
      return true;
    }).catch(() => false);
    return slot;
  }

  function scrub(from, to, progress) {
    if (location !== 'open' || disposed || lost || motionReduced() || from === to || !book.pages[to]) return;
    if (!preview) {
      clearPropMotion();
      abortTween();
    }
    getTurn(from, to, THREE.MathUtils.clamp(progress, 0, 1));
  }

  async function settle(from, to, progress, commit, opts = {}) {
    if (location !== 'open' || disposed || lost || from === to || !book.pages[to]) return false;
    if (pressing && !pressing.direction) cancelGesture();
    const token = ++operation;
    clearPropMotion();
    if (commit) prefetchImage(to + Math.sign(to - from));
    const reduced = motionReduced(opts.reduced);
    const slot = getTurn(from, to, reduced ? 0 : progress);
    const waiting = commit && !slot.toPage;
    const ready = !waiting || await slot.ready;
    if (disposed || lost || token !== operation || preview !== slot) return false;
    if (waiting && ready && !reduced) {
      await prewarmPageResources(slot.toPage).pending;
      if (disposed || lost || token !== operation || preview !== slot) return false;
    }
    const advance = commit && ready;
    const end = advance ? 1 : 0;
    const initial = slot.progress;
    const remaining = Math.abs(end - initial);
    const starting = copyPose(view);
    focused = null;
    zoomed = false;
    const velocity = waiting ? 0 : (slot.releaseVelocity ?? 0) * Math.sign(end - initial);
    const duration = remaining === 0 ? 0
      : (advance ? 196 + remaining * 710 : 140 + remaining * 410) / (1 + Math.max(0, velocity) * 95);
    const launch = THREE.MathUtils.clamp(remaining ? velocity * duration / remaining : 0, 0, 2.5);
    const complete = await animate(duration, (fraction, elapsed) => {
      setCamera(STATION.open, fraction, starting);
      // Cubic Hermite: inherit release speed, with zero speed against the paper stack.
      const easing = fraction + launch * elapsed * (1 - elapsed) ** 2;
      slot.progress = THREE.MathUtils.lerp(initial, end, easing);
      slot.dirty = true;
    }, opts.reduced || duration === 0, TURN_MAX_FRAME_MS);
    if (!complete || token !== operation || disposed) return false;
    preview = null;
    if (advance) {
      showAt(to, slot.toPage, slot.direction);
    } else {
      slot.toPage?.emerge(0);
      slot.fromPage?.emerge(1);
      physical.finishTurn(slot.fromPage);
    }
    invalidate();
    return !commit || advance;
  }

  function turn(from, to, opts = {}) {
    return settle(from, to, 0, true, opts);
  }

  async function close(opts = {}) {
    if (disposed || lost || location === 'shelf' || location === 'closing') return false;
    if (pressing && !pressing.direction) cancelGesture();
    openingPreparation = null;
    const token = ++operation;
    abortTween();
    clearPropMotion();
    const active = activePages.get(index);
    const previousLocation = location;
    const returningFromFlight = previousLocation === 'travelling' && Boolean(carry);
    const returningTint = returningFromFlight ? shelfTint.clone() : null;
    const returningWeight = shelfTintWeight;
    const returningLights = returningFromFlight ? [...shelfPoses.values()].map(({ light, motif }) => ({
      light, motif, glow: light.material.opacity, pattern: motif.material.opacity,
    })) : [];
    location = 'closing';
    preview = null;
    focused = null;
    zoomed = false;
    if (previousLocation === 'open' || previousLocation === 'opening') {
      physical.finishTurn(active);
      const starting = copyPose(view);
      const finished = await animate(940, (progress, elapsed) => {
        setCamera(STATION.closed, progress, starting);
        active?.emerge(1 - elapsed / .42);
        physical.setOpen(1 - smooth((elapsed - .43) / .57));
      }, opts.reduced);
      if (!finished || token !== operation || disposed) return false;
    }
    const volume = volumes.get(edition) ?? volumes.values().next().value;
    for (const [id, pose] of shelfPoses) {
      pose.lift = 0;
      pose.velocity = 0;
      pose.tilt.set(0, 0);
      pose.restDepth = id === browsedEdition ? .617 : .457;
      pose.volume.visible = pose.volume !== volume;
      placeShelfVolume(pose);
    }
    const transfer = returningFromFlight ? returnLiftedVolume(volume) : { duration: 1040, ...volumeFlight(volume, true) };
    physical.root.visible = false;
    transfer.paint(0);
    const follow = trackFlight({ ...STATION.shelf, browse: volume.position.x }, transfer.arrival);
    const arrived = await animate(transfer.duration, progress => {
      transfer.paint(progress);
      follow(progress);
      if (returningTint) {
        const fade = 1 - smooth(progress / .66);
        tintShelf(returningTint, returningWeight * fade);
        for (const { light, motif, glow, pattern } of returningLights) {
          light.material.opacity = THREE.MathUtils.lerp(.15, glow, fade);
          motif.material.opacity = pattern * fade;
          motif.visible = motif.material.opacity > .006;
        }
      }
    }, opts.reduced);
    if (!arrived || token !== operation || disposed) return false;
    clearCarry();
    for (const item of volumes.values()) item.visible = true;
    location = 'shelf';
    warmOpening();
    invalidate();
    return true;
  }

  function objectCenter(object) {
    const box = new THREE.Box3().setFromObject(object);
    return box.isEmpty() ? object.getWorldPosition(new THREE.Vector3()) : box.getCenter(new THREE.Vector3());
  }

  function labelTarget(key) {
    if (location !== 'open' || preview) return null;
    const target = activePages.get(index)?.objects.get(key);
    for (let parent = target; parent; parent = parent.parent) {
      if (!parent.visible) return null;
    }
    return target ?? null;
  }

  function hasTarget(key) {
    return Boolean(labelTarget(key));
  }

  function screenAnchor(key) {
    const object = labelTarget(key);
    if (!object) return null;
    const attachment = object.userData.reactionAnchor;
    if (attachment) {
      projectedAnchor.setFromMatrixPosition(attachment.matrixWorld);
      projectedAnchor.y += .13;
    } else {
      let offset = labelOffsets.get(object);
      if (!offset) {
        const bounds = new THREE.Box3().setFromObject(object);
        offset = new THREE.Vector3();
        if (!bounds.isEmpty()) {
          bounds.getCenter(offset);
          offset.y = bounds.max.y + .07;
          object.worldToLocal(offset);
        }
        labelOffsets.set(object, offset);
      }
      projectedAnchor.copy(offset).applyMatrix4(object.matrixWorld);
    }
    projectedAnchor.project(camera);
    const { x, y, z } = projectedAnchor;
    if (Math.abs(x) > 1 || Math.abs(y) > 1 || Math.abs(z) > 1) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: rect.left + (x + 1) * rect.width / 2, y: rect.top + (1 - y) * rect.height / 2 };
  }

  function targetPosition(object) {
    const position = object.userData.reactionAnchor?.getWorldPosition(new THREE.Vector3()) ?? objectCenter(object);
    const field = book.pages[index]?.id === 'field' && activePages.get(index);
    if (field && object === field.objects.get('hoe')) {
      const farmer = field.objects.get('farmer');
      if (farmer) position.lerp(targetPosition(farmer), .63);
    }
    position.y = THREE.MathUtils.clamp(position.y, 2.23, 3.56);
    return position;
  }

  function focusObject(object, stronger) {
    const center = targetPosition(object);
    const heldHoe = book.pages[index]?.id === 'field' && object === activePages.get(index)?.objects.get('hoe');
    const farmer = object === activePages.get(index)?.objects.get('farmer');
    if (farmer || heldHoe) center.y = THREE.MathUtils.clamp(center.y, 2.94, 3.12);
    const distance = farmer || heldHoe ? (stronger ? 4.92 : 5.65) : (stronger ? 3.68 : 5.06);
    const axis = STATION.open.position.clone().sub(STATION.open.target).normalize();
    const target = { position: center.clone().addScaledVector(axis, distance), target: center };
    const starting = copyPose(view);
    return animate(510, progress => setCamera(target, progress, starting));
  }

  function focus(key, { close = false } = {}) {
    if (location !== 'open' || disposed || preview || key.startsWith('pin-')) return Promise.resolve(false);
    const object = activePages.get(index)?.objects.get(key);
    if (!object) return Promise.resolve(false);
    pulse(key, true);
    narratedView = null;
    focused = key;
    zoomed = close;
    return focusObject(object, close);
  }

  function pulse(key, clicked = false) {
    if (location !== 'open' || preview || (motionReduced() && !clicked)) return;
    const page = activePages.get(index);
    const object = page?.objects.get(key);
    if (!object || object === pressing?.prop?.object || object === returningProp?.object) return;
    if (!clicked && reaction?.object === object) return;
    clearReaction();
    const hit = clicked && pointerContact?.key === key ? pointerContact.intersection : null;
    const anchor = hit?.object ?? object.userData.reactionAnchor ?? object;
    const triangle = anchor.isSkinnedMesh && hit?.barycoord && hit.face
      ? { a: hit.face.a, b: hit.face.b, c: hit.face.c, weights: hit.barycoord }
      : null;
    const offset = hit ? anchor.worldToLocal(hit.point.clone())
      : anchor === object ? anchor.worldToLocal(objectCenter(object)) : new THREE.Vector3();
    const reduced = motionReduced();
    const actor = key === 'farmer' || key === 'rabbit';
    const portrait = actor || ['kid', 'guang', 'guest', 'turtle', 'crow'].includes(key);
    const held = object.parent === page.objects.get('farmer');
    const y = object.position.y;
    const tilt = object.rotation.z;
    const pose = clicked && !reduced && !held ? (arc, rock) => {
      object.position.y = y + arc * (actor ? .076 : .034);
      object.rotation.z = tilt + rock * (actor ? .068 : .093);
    } : null;
    reaction = {
      object, anchor, offset, triangle, pose, reduced, portrait,
      strength: clicked ? .93 : .57, duration: clicked ? 620 : 435,
      size: portrait ? .60 : hit ? .67 : .72,
      print: clicked ? actor ? .91 : key === 'hoe' ? .62 : .76 : 0,
    };
    if (reduced) {
      reactionTimer = setTimeout(() => {
        clearReaction();
        scheduleFrame();
      }, reaction.duration);
    }
    scheduleFrame();
  }

  function guideNarration(key) {
    if (location !== 'open' || disposed || preview || pressing || focused || zoomed || motionReduced()) return false;
    const object = activePages.get(index)?.objects.get(key);
    if (!object) return false;
    pulse(key);
    if (narratedView) return false;
    const starting = copyPose(view);
    const center = targetPosition(object);
    // Keep the rabbit's entire path visible, including the stump on the right.
    const crossing = book.pages[index]?.id === 'rabbit';
    const aim = STATION.open.target.clone().lerp(center, crossing ? .15 : .38);
    const target = {
      target: aim,
      position: aim.clone().addScaledVector(STATION.open.position.clone().sub(STATION.open.target), crossing ? .94 : .88),
    };
    void animate(720, progress => setCamera(target, progress, starting));
    return true;
  }

  function zoom() {
    if (location !== 'open' || disposed || preview) return Promise.resolve(false);
    const object = focused && activePages.get(index)?.objects.get(focused);
    if (zoomed) return resetFocus();
    narratedView = null;
    zoomed = true;
    if (object) return focusObject(object, true);
    const start = copyPose(view);
    const target = {
      target: STATION.open.target.clone(),
      position: STATION.open.target.clone().lerp(STATION.open.position, .81),
    };
    return animate(410, progress => setCamera(target, progress, start));
  }

  function resetFocus() {
    focused = null;
    zoomed = false;
    clearReaction();
    if (location !== 'open' || disposed || preview) return Promise.resolve(false);
    const starting = copyPose(view);
    return animate(410, progress => setCamera(STATION.open, progress, starting));
  }

  function syncPins(page) {
    for (const [key, object] of page.objects) {
      if (key.startsWith('pin-')) object.visible = !collected.has(key.slice(4));
    }
  }

  function setCollected(ids) {
    collected = new Set(ids);
    for (const page of activePages.values()) syncPins(page);
    for (const stand of shelfSouvenirs.values()) stand.visible = false;
    for (const [position, id] of (STORY_PINS[storyId] ?? stumpPins).entries()) {
      if (!collected.has(id)) continue;
      const stand = shelfSouvenirs.get(id) ?? displaySouvenir(id, position);
      stand.visible = true;
    }
    invalidate();
  }

  let appliedMotionPreference = motionReduced();
  function setReducedMotion(flag) {
    reducePreferences.forced = Boolean(flag);
    syncMotionPreference();
  }

  function syncMotionPreference() {
    const reduced = motionReduced();
    if (reduced === appliedMotionPreference) return;
    appliedMotionPreference = reduced;
    if (reduced && tween) {
      const changing = tween;
      tween = null;
      changing.update(1, 1);
      changing.resolve(true);
    }
    // Switch to the composed still instead of stranding an action mid-flight.
    // Restoring movement reuses the narration clock, including its playhead.
    const page = activePages.get(index);
    if (location === 'open' && page) {
      resetPageMotion(page, reduced);
      if (reduced && narratedView && !focused && !zoomed) setCamera(STATION.open,1,view);
    }
    invalidate();
  }

  function setReadingTrack(track) {
    const wasMoving = narratedView && !track;
    narratedView = track;
    for (const actor of activePages.get(index)?.live ?? []) actor.setStoryTime?.(track?.sceneTime ?? null, motionReduced());
    if (wasMoving && !zoomed && !focused && !preview && location==='open') void resetFocus();
  }

  function setNarrationCue(cue) {
    for (const actor of activePages.get(index)?.live ?? []) actor.setNarrationCue?.(cue, motionReduced());
    invalidate();
  }

  function aimRay(event) {
    const rect = canvas.getBoundingClientRect();
    rayPoint.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(rayPoint, camera);
  }

  function shelfCoverAt() {
    let hit = null;
    let nearest = Infinity;
    for (const [id, volume] of volumes) {
      if (!volume.visible) continue;
      inverseCover.copy(volume.matrixWorld).invert();
      localCoverRay.copy(raycaster.ray).applyMatrix4(inverseCover);
      if (!localCoverRay.intersectBox(coverBounds, coverHit)
        && (!bookmarks.get(id).visible || !localCoverRay.intersectBox(bookmarkBounds, coverHit))) continue;
      const { x, y } = coverHit;
      const distance = coverHit.applyMatrix4(volume.matrixWorld).distanceToSquared(raycaster.ray.origin);
      if (distance < nearest) {
        hit = id;
        nearest = distance;
        coverAim.set(x / .59, y / .805).clampScalar(-1, 1);
      }
    }
    const heldCover = volumes.get(coverUnderPointer);
    if (!hit && heldCover?.visible) {
      // A small exit margin lets the cover lift beneath a nearly stationary pointer.
      inverseCover.copy(heldCover.matrixWorld).invert();
      localCoverRay.copy(raycaster.ray).applyMatrix4(inverseCover);
      if (localCoverRay.intersectBox(hoveredCoverBounds, coverHit)) {
        coverAim.set(coverHit.x / .59, coverHit.y / .805).clampScalar(-1, 1);
        return coverUnderPointer;
      }
    }
    return hit;
  }

  function targetAt(event, receipt) {
    aimRay(event);
    if (location === 'shelf') {
      const cover = shelfCoverAt();
      if (cover) return cover;
      for (const stand of shelfSouvenirs.values()) {
        if (!stand.visible) continue;
        inverseCover.copy(stand.matrixWorld).invert();
        localCoverRay.copy(raycaster.ray).applyMatrix4(inverseCover);
        if (localCoverRay.intersectsBox(souvenirBounds)) return stand.userData.hotspot;
      }
      for (const [key, { group }] of shelfObjects) {
        inverseCover.copy(group.matrixWorld).invert();
        localCoverRay.copy(raycaster.ray).applyMatrix4(inverseCover);
        if (localCoverRay.intersectsBox(group.userData.ornamentBounds)) return key;
      }
      return null;
    }
    if (location !== 'open' || preview) return null;
    const targets = [...(activePages.get(index)?.objects.values() ?? []), deskLamp.group];
    const intersections = raycaster.intersectObjects(targets.filter(item => item.visible), true);
    for (const intersection of intersections) {
      let candidate = intersection.object;
      while (candidate && candidate !== scene) {
        if (!candidate.visible) break;
        if (candidate.userData.storyId) return candidate.userData.storyId;
        if (candidate.userData.hotspot) {
          const key = candidate.userData.hotspot;
          if (!(key.startsWith('pin-') && collected.has(key.slice(4)))) {
            if (receipt) {
              receipt.key = key;
              receipt.intersection = intersection;
            }
            return key;
          }
        }
        candidate = candidate.parent;
      }
    }
    return null;
  }

  function pageEdgeAt(event, alreadyAimed = false, edge = .18) {
    if (location !== 'open' || preview || focused || zoomed) return 0;
    const { left, right } = physical.tapSurfaces;
    if (!alreadyAimed) aimRay(event);
    const hit = raycaster.intersectObjects([left, right], false)[0];
    if (hit?.object === right && hit.uv.x > 1 - edge && book.pages[index + 1]) return 1;
    if (hit?.object === left && hit.uv.x < edge && book.pages[index - 1]) return -1;
    return 0;
  }

  function cancelPointerHover() {
    cancelAnimationFrame(hoverFrame);
    hoverFrame = 0;
    pendingHover = null;
  }

  function clearHover() {
    cancelPointerHover();
    canvas.style.cursor = '';
    pointShelfCover(null);
    reportCoverUnderPointer(null);
    setHoveredPin(null);
    onHover?.(null);
  }

  function queuePointerHover(event) {
    pendingHover = event;
    if (hoverFrame) return;
    hoverFrame = requestAnimationFrame(() => {
      const hover = pendingHover;
      hoverFrame = 0;
      pendingHover = null;
      if (hover && !disposed && !lost && !pressing) updatePointerHover(hover);
    });
  }

  function updatePointerHover(event) {
    const key = targetAt(event);
    const prop = location === 'open' && activePages.get(index)?.objects.get(key)?.userData.canDrag;
    canvas.style.cursor = prop ? 'grab' : key || pageEdgeAt(event, true) ? 'pointer' : '';
    const cover = location === 'shelf' && volumes.has(key) ? key : null;
    pointShelfCover(cover);
    reportCoverUnderPointer(cover);
    setHoveredPin(key);
    onHover?.(location === 'open' || shelfObjects.has(key) || key?.startsWith('souvenir-') ? key : null,
      event.clientX, event.clientY);
  }

  function clearPropMotion() {
    clearReaction();
    setHoveredPin(null);
    if (returningProp) returningProp.object.position.copy(returningProp.origin);
    if (pressing?.prop) pressing.prop.object.position.copy(pressing.prop.origin);
    returningProp = null;
  }

  function projectedTurnDistance(width) {
    const { left, right } = physical.tapSurfaces;
    const halfLeaf = right.geometry.parameters.width / 2;
    const project = (leaf, edge) => leaf.localToWorld(new THREE.Vector3(edge, 0, .65)).project(camera).x;
    const span = (project(right, halfLeaf) - project(left, -halfLeaf)) * width / 2;
    return Math.max(span, width * .28);
  }

  function pointerDown(event) {
    if (!event.isPrimary || event.button !== 0 || pressing || disposed || lost || preview) return;
    if (location !== 'open' && location !== 'shelf') return;
    const pauseBrowse = location === 'shelf' && Boolean(tween);
    if (pauseBrowse) abortTween();
    cancelPointerHover();
    onHover?.(null);
    pressing = {
      id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp,
      direction: 0, moved: false, pauseBrowse,
      shelfStart: location === 'shelf' ? copyPose(view) : null,
    };
    if (location === 'open' && !preview) {
      const reduced = motionReduced();
      const key = reduced ? null : targetAt(event);
      pressing.edge = pageEdgeAt(event, !reduced, .29);
      pressing.swipe = event.pointerType === 'touch';
      const object = activePages.get(index)?.objects.get(key);
      if (object?.userData.canDrag) {
        clearPropMotion();
        abortTween();
        const point = object.getWorldPosition(new THREE.Vector3());
        const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), point);
        const grip = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
        if (grip) {
          pressing.prop = { object, key, plane, grip: object.parent.worldToLocal(grip), origin: object.position.clone() };
          canvas.style.cursor = 'grabbing';
        }
      }
    }
    canvas.setPointerCapture(event.pointerId);
  }

  function sampleTurnDrag(held, event, dx) {
    const travel = THREE.MathUtils.clamp((-dx * held.direction - TURN_DRAG_SLOP) / held.turnDistance, 0, 1);
    if (travel === held.travel) return;
    const arc = Math.acos(1 - 2 * (TURN_ANGLE_PADDING + travel * (1 - 2 * TURN_ANGLE_PADDING)));
    const angle = (arc - TURN_FLAT_ANGLE) / (Math.PI - 2 * TURN_FLAT_ANGLE);
    const progress = THREE.MathUtils.lerp(travel, angle, .68);
    held.travel = travel;
    const samples = held.turnSamples;
    samples.push({ time: event.timeStamp, travel, progress });
    while (samples.length > 2 && samples[1].time < event.timeStamp - TURN_SAMPLE_WINDOW) samples.shift();
    onDragProgress?.(progress);
  }

  function releaseTurnDrag(held, event) {
    const samples = held.turnSamples;
    const latest = samples.at(-1);
    const idle = event.timeStamp - latest.time;
    const windowStart = event.timeStamp - TURN_SAMPLE_WINDOW;
    const start = samples.find(sample => sample.time >= windowStart) ?? latest;
    const elapsed = latest.time - start.time;
    const gain = elapsed >= 12 ? (1 - smooth(idle / TURN_SAMPLE_WINDOW)) / elapsed : 0;
    const travelVelocity = (latest.travel - start.travel) * gain;
    const previewVelocity = (latest.progress - start.progress) * gain;
    const predictedTravel = held.travel + THREE.MathUtils.clamp(travelVelocity * 115, -.20, .18);
    if (preview) preview.releaseVelocity = event.type === 'pointerup' ? previewVelocity : 0;
    return held.travel >= .55 || (held.travel > .085 && predictedTravel >= .22);
  }

  function pointerMove(event) {
    const held = pressing;
    if (!held || held.id !== event.pointerId) {
      if (!held && (event.pointerType === 'mouse' || event.pointerType === 'pen')) queuePointerHover(event);
      return;
    }
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    if (Math.hypot(dx, dy) > 9) held.moved = true;
    if (held.prop && held.moved) {
      const { object, plane, grip, origin } = held.prop;
      aimRay(event);
      const point = raycaster.ray.intersectPlane(plane, new THREE.Vector3());
      if (point) {
        const delta = object.parent.worldToLocal(point).sub(grip);
        object.position.set(
          origin.x + THREE.MathUtils.clamp(delta.x, -.66, .66),
          origin.y + THREE.MathUtils.clamp(delta.y, -.06, .62),
          origin.z + THREE.MathUtils.clamp(delta.z, -.48, .48),
        );
        invalidate();
      }
      return;
    }
    if (held.shelfStart && location === 'shelf' && held.moved && (held.panning || Math.abs(dx) > Math.abs(dy) * 1.3)) {
      if (!held.panning) {
        clearHover();
        held.panning = true;
        canvas.style.cursor = 'grabbing';
      }
      // Drag at the projected scale of the shelf. Allow a little give at
      // either end, then return even when the app has no next book to select.
      const portrait = camera.aspect < .9;
      const width = 2 * (camera.position.z - .6) * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
        * camera.aspect / camera.zoom;
      const index = shelfIds.indexOf(browsedEdition);
      const edge = dx > 0 ? index === 0 : index === shelfIds.length - 1;
      const limit = portrait ? 1.59 : .52;
      const slide = THREE.MathUtils.clamp(-dx * width / canvas.clientWidth, -limit, limit) * (edge ? .19 : 1);
      view.target.x = held.shelfStart.target.x + slide;
      view.position.x = held.shelfStart.position.x + slide;
      scheduleFrame();
      return;
    }
    if (location !== 'open' || ((focused || zoomed) && !held.swipe)) return;
    if (!held.direction && Math.abs(dx) > TURN_DRAG_SLOP && Math.abs(dx) > Math.abs(dy) * 1.3) {
      const direction = dx < 0 ? 1 : -1;
      if ((held.edge === direction || held.swipe) && onDragBegin?.(direction) !== false) {
        held.direction = direction;
        held.travel = 0;
        held.turnDistance = projectedTurnDistance(canvas.clientWidth) - TURN_DRAG_SLOP;
        held.turnSamples = [{ time: held.time, travel: 0, progress: 0 }];
        canvas.style.cursor = 'grabbing';
      }
    }
    if (held.direction) sampleTurnDrag(held, event, dx);
  }

  function pointerUp(event) {
    if (!pressing || pressing.id !== event.pointerId) return;
    const held = pressing;
    pressing = null;
    scheduleWarmup();
    if (held.panning || held.prop) canvas.style.cursor = '';
    if (held.prop && held.moved) {
      const { object, origin } = held.prop;
      returningProp = { object, origin, from: object.position.clone(), start: performance.now() };
      canvas.style.cursor = 'grab';
      invalidate();
      return;
    }
    if (held.direction) {
      const released = event.type === 'pointerup';
      if (released) sampleTurnDrag(held, event, event.clientX - held.x);
      canvas.style.cursor = '';
      onDragEnd?.(released && releaseTurnDrag(held, event));
      return;
    }
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    if (held.shelfStart && location === 'shelf') {
      const threshold = Math.min(45, canvas.clientWidth * .11);
      if (event.type === 'pointerup' && Math.abs(dx) > threshold && Math.abs(dx) > Math.abs(dy) * 1.4) {
        const before = browsedEdition;
        onBrowseShelf?.(dx < 0 ? 1 : -1);
        if (before === browsedEdition) void browseEdition(before);
        return;
      }
      if (held.panning || held.pauseBrowse) void browseEdition(browsedEdition);
    }
    if (event.type !== 'pointerup' || held.moved || Boolean(held.shelfStart) !== (location === 'shelf')) return;
    const receipt = location === 'open' ? {} : undefined;
    const hit = targetAt(event, receipt);
    const point = { x: event.clientX, y: event.clientY };
    if (location === 'shelf' && shelfObjects.has(hit)) {
      const active = playShelfOrnament(hit);
      onHit?.(hit, { ...point, active });
    } else if (hit?.startsWith('souvenir-') && location === 'shelf') {
      playShelfSouvenir(hit.slice(9));
      onHit?.(hit, point);
    } else if (hit && location === 'shelf') onPickEdition?.(hit);
    else if (hit === 'desk-lamp' && location === 'open') {
      onHit?.(deskLamp.toggle() ? 'lampOn' : 'lampOff', point);
      invalidate();
    } else if (hit && location === 'open') {
      if (hit.startsWith('pin-')) setHoveredPin(null);
      pointerContact = receipt;
      try {
        onHit?.(hit, point);
      } finally {
        pointerContact = null;
      }
    } else if (location === 'open') {
      const direction = pageEdgeAt(event, true);
      if (direction) onTurnEdge?.(direction);
      else if (focused || zoomed) onHit?.('background');
    }
  }

  function cancelGesture() {
    if (!pressing) return;
    const pointerId = pressing.id;
    pointerUp({ type: 'pointercancel', pointerId });
    if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId);
  }

  function handleEscape(event) {
    if (event.key !== 'Escape' || !pressing || event.defaultPrevented) return;
    if (event.target?.closest?.('input, textarea, select, [contenteditable], dialog')) return;
    cancelGesture();
  }

  function visibilityChanged() {
    if (document.hidden) {
      cancelGesture();
      cancelAnimationFrame(frameId);
      frameId = 0;
      cancelPointerHover();
    } else {
      lastPaint = 0;
      invalidate();
    }
  }

  function contextLost(event) {
    event.preventDefault();
    lost = true;
    operation++;
    abortTween();
    onUnavailable?.();
  }

  canvas.addEventListener('pointerdown', pointerDown);
  canvas.addEventListener('pointermove', pointerMove);
  canvas.addEventListener('pointerleave', clearHover);
  canvas.addEventListener('pointerup', pointerUp);
  canvas.addEventListener('pointercancel', pointerUp);
  canvas.addEventListener('lostpointercapture', pointerUp);
  canvas.addEventListener('webglcontextlost', contextLost);
  document.addEventListener('visibilitychange', visibilityChanged);
  window.addEventListener('blur', cancelGesture);
  window.addEventListener('keydown', handleEscape);
  motionQuery.addEventListener('change', syncMotionPreference);

  function dispose() {
    if (disposed) return;
    disposed = true;
    operation++;
    abortTween();
    cancelAnimationFrame(frameId);
    cancelPointerHover();
    observer.disconnect();
    document.removeEventListener('visibilitychange', visibilityChanged);
    window.removeEventListener('blur', cancelGesture);
    window.removeEventListener('keydown', handleEscape);
    motionQuery.removeEventListener('change', syncMotionPreference);
    for (const [event, listener] of [
      ['pointerdown', pointerDown], ['pointermove', pointerMove], ['pointerleave', clearHover], ['pointerup', pointerUp],
      ['pointercancel', pointerUp], ['lostpointercapture', pointerUp], ['webglcontextlost', contextLost],
    ]) canvas.removeEventListener(event, listener);
    clearCarry();
    clearReaction();
    if (!shelf.parent) room.add(shelf);
    const resources = resourcesOf(scene);
    for (const page of activePages.values()) {
      if (!page.group.parent) for (const resource of resourcesOf(page.group)) resources.add(resource);
      for (const texture of page.ownedMaps) resources.add(texture);
      for (const actor of page.live) actor.mixer?.stopAllAction();
    }
    for (const resource of protectedResources) resources.add(resource);
    for (const texture of printer.sharedTextures()) resources.add(texture);
    disposeResources(resources);
    activePages.clear();
    pageImages.clear();
    illustrations.clear();
    backdrops.clear();
    shelfImages.clear();
    coverRequests.clear();
    scene.clear();
    if (warmHandle !== null) cancelIdle(warmHandle);
    contact?.dispose();
    renderer.dispose();
  }

  setLocale(edition);
  invalidate();
  warmOpening();
  trackModels();
  return {
    selectEdition, browseEdition, setShelfHover, setShelfProgress, playShelfSouvenir, prepareOpening,
    open, turn, scrub, settle, close,
    setBook, updateTitles, setLocale, focus, pulse, hasTarget, screenAnchor, guideNarration, zoom, resetFocus,
    setCollected, setReducedMotion, setResumePage, setNarrationCue, setReadingTrack, setPlaybackPaused, dispose,
  };
}
