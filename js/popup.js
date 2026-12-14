import * as THREE from '../vendor/three-0.187.0/three.module.js';
import { buildPaperBook, disposePaperBook, FRONT_AZIMUTH, FRONT_ELEVATION } from './paper-model.js';

const FRONT = { yaw: FRONT_AZIMUTH, pitch: FRONT_ELEVATION, zoom: 1 };
const HALF_TURN = Math.PI;
const SCENE_HEIGHT = 2.58;
const PAPER_VIEWS = {
  front: FRONT,
  side: { yaw: HALF_TURN / 2, pitch: 0.22, zoom: 1 },
  back: { yaw: HALF_TURN, pitch: 0.26, zoom: 1 },
  sky: { yaw: 0, pitch: 1.37, zoom: 1 },
};
let designs;
let styles;

function loadDesigns() {
  if (globalThis.picturebookStandalone) return Promise.resolve(globalThis.picturebookStandalone.paperScenes);
  designs ??= fetch(new URL('../book/paper-scenes.json', import.meta.url))
    .then(response => response.ok ? response.json() : {})
    .catch(() => ({}));
  return designs;
}

function loadStyle() {
  if (globalThis.picturebookStandalone) return Promise.resolve();
  if (styles) return styles;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('../css/popup.css', import.meta.url);
  styles = new Promise(resolve => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
  document.head.append(link);
  return styles;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Paper texture did not load'));
    image.src = src;
  });
}

function signedAngle(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function makeDialog() {
  const dialog = document.createElement('dialog');
  dialog.className = 'paper-scene';
  dialog.setAttribute('aria-labelledby', 'paper-scene-heading');
  dialog.innerHTML = `
    <header class="paper-scene-header">
      <div class="paper-scene-name">立体纸雕</div>
      <button class="paper-scene-close" type="button" data-action="close" autofocus>返回绘本</button>
    </header>
    <div class="paper-scene-content">
      <div class="paper-scene-diorama">
        <div class="paper-scene-viewport">
          <p class="paper-scene-loading" data-status role="status">正在展开纸雕</p>
          <img class="paper-scene-fallback" data-fallback alt="" hidden>
        </div>
        <div class="paper-scene-views" role="group" aria-label="纸雕视角" hidden>
          <button type="button" data-view="front" aria-pressed="true">正面</button>
          <button type="button" data-view="side" aria-pressed="false">侧面</button>
          <button type="button" data-view="back" aria-pressed="false">背面</button>
          <button type="button" data-view="sky" aria-pressed="false">俯视</button>
          <button type="button" data-zoom="-1" aria-label="缩小">−</button>
          <button type="button" data-zoom="1" aria-label="放大">＋</button>
        </div>
        <p class="paper-scene-help" id="paper-scene-help" hidden>拖动旋转，滚轮或双指缩放。聚焦画面后也可用方向键。</p>
      </div>
      <section class="paper-scene-story" aria-labelledby="paper-scene-heading">
        <h2 id="paper-scene-heading" tabindex="-1"></h2>
        <div class="paper-scene-text" data-text></div>
        <div class="paper-scene-audio" data-audio></div>
      </section>
    </div>
    <footer class="paper-scene-navigation" aria-label="纸雕翻页">
      <button type="button" data-action="previous">上一页</button>
      <span data-page-count></span>
      <button type="button" data-action="next">下一页</button>
    </footer>
  `;
  return dialog;
}

export function openPaperScene({
  page, resolveAsset, returnFocus, previous, next, onClose, audioControls, pageCount,
}) {
  const dialog = makeDialog();
  const find = selector => dialog.querySelector(selector);
  const viewport = find('.paper-scene-viewport');
  const rendererHelp = find('.paper-scene-help');
  const views = find('.paper-scene-views');
  const buttons = [...views.querySelectorAll('[data-view]')];
  const status = find('[data-status]');
  const fallback = find('[data-fallback]');
  const heading = find('#paper-scene-heading');
  const text = find('[data-text]');
  const nav = find('.paper-scene-navigation');
  const previousButton = find('[data-action="previous"]');
  const nextButton = find('[data-action="next"]');
  const audioParent = audioControls?.parentNode;
  const audioNext = audioControls?.nextSibling;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 45);
  const view = { ...FRONT };
  const target = { ...FRONT };
  const pointers = new Map();
  let resize;
  let animation = 0;
  let loadGeneration = 0;
  let closed = false;
  let renderer;
  let model;
  let halfHeight = 4.22;
  let canvasAspect = 1;

  function measure() {
    if (!renderer) return;
    const rect = viewport.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    canvasAspect = rect.width / rect.height;
    halfHeight = Math.max(3.43, 4.38 / canvasAspect);
    renderer.setSize(rect.width, rect.height, false);
    requestFrame();
  }

  function render() {
    animation = 0;
    if (!model || !renderer) return;
    const yawDiff = signedAngle(view.yaw, target.yaw);
    const pitchDiff = target.pitch - view.pitch;
    const zoomDiff = target.zoom - view.zoom;
    const ease = motion.matches ? 1 : 0.25;
    view.yaw += yawDiff * ease;
    view.pitch += pitchDiff * ease;
    view.zoom += zoomDiff * ease;
    const half = halfHeight / view.zoom;
    camera.left = -half * canvasAspect;
    camera.right = half * canvasAspect;
    camera.top = half;
    camera.bottom = -half;
    camera.updateProjectionMatrix();
    const radius = 12;
    const distance = radius * Math.cos(view.pitch);
    const height = SCENE_HEIGHT - 0.75 * Math.max(0, view.pitch - FRONT.pitch);
    camera.position.set(Math.sin(view.yaw) * distance, height + Math.sin(view.pitch) * radius, Math.cos(view.yaw) * distance);
    camera.lookAt(0, height, 0);
    const supportAngle = Math.abs(signedAngle(FRONT.yaw, view.yaw));
    model.userData.braceMaterial.opacity = 0.26 + 0.74 * Math.min(1, supportAngle / 1.4);
    renderer.render(model, camera);
    if (ease < 1 && Math.max(Math.abs(yawDiff), Math.abs(pitchDiff), Math.abs(zoomDiff)) > 0.002) requestFrame();
  }

  function requestFrame() {
    if (!animation && !closed) animation = requestAnimationFrame(render);
  }

  function setPreset(name) {
    Object.assign(target, PAPER_VIEWS[name]);
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.view === name));
    requestFrame();
  }

  function turn(dx, dy) {
    target.yaw -= dx;
    target.pitch = THREE.MathUtils.clamp(target.pitch + dy, -0.24, 1.48);
    for (const button of buttons) button.setAttribute('aria-pressed', 'false');
    requestFrame();
  }

  function zoom(multiplier) {
    target.zoom = THREE.MathUtils.clamp(target.zoom * multiplier, 0.8, 1.8);
    requestFrame();
  }

  function fallbackMode(message, src, activePage) {
    resize?.disconnect();
    if (renderer) renderer.domElement.hidden = true;
    views.hidden = true;
    rendererHelp.hidden = true;
    status.hidden = false;
    status.textContent = message;
    if (src) {
      fallback.src = src;
      fallback.alt = activePage?.alt || activePage?.title || '';
      fallback.hidden = false;
      viewport.classList.add('is-fallback');
    }
  }

  function connectRenderer() {
    if (renderer) return;
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.className = 'paper-scene-canvas';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-describedby', 'paper-scene-help');
    viewport.append(canvas);
    resize = new ResizeObserver(measure);
    resize.observe(viewport);

    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      pointers.set(event.pointerId, [event.clientX, event.clientY]);
      canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', event => {
      const initial = pointers.get(event.pointerId);
      if (!initial) return;
      const point = [event.clientX, event.clientY];
      if (pointers.size === 1) {
        turn((point[0] - initial[0]) * 0.013, (point[1] - initial[1]) * 0.010);
      } else if (pointers.size === 2) {
        const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)[1];
        const distance = ([x, y]) => Math.hypot(x - other[0], y - other[1]);
        zoom(distance(point) / Math.max(1, distance(initial)));
      }
      pointers.set(event.pointerId, point);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, event => pointers.delete(event.pointerId));
    }
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      zoom(Math.exp(-event.deltaY * 0.0016));
    }, { passive: false });
    canvas.addEventListener('keydown', event => {
      const actions = {
        ArrowLeft: () => turn(0.15, 0),
        ArrowRight: () => turn(-0.15, 0),
        ArrowDown: () => turn(0, 0.1),
        ArrowUp: () => turn(0, -0.1),
        '+': () => zoom(1.12),
        '-': () => zoom(0.89),
        Home: () => setPreset('front'),
      };
      if (!Object.hasOwn(actions, event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      actions[event.key]();
    });
    canvas.addEventListener('webglcontextlost', event => {
      if (closed) return;
      event.preventDefault();
      fallbackMode('当前设备已切到插画视图', fallback.src, page);
    });
  }

  function setNavigation(options = {}) {
    ({ previous, next } = options);
    if (options.pageCount !== undefined) pageCount = options.pageCount;
    find('[data-page-count]').textContent = pageCount || '';
    previousButton.disabled = typeof previous !== 'function';
    nextButton.disabled = typeof next !== 'function';
    nav.hidden = previousButton.disabled && nextButton.disabled;
    if (document.activeElement === previousButton && previousButton.disabled) nextButton.focus();
    if (document.activeElement === nextButton && nextButton.disabled) previousButton.focus();
  }

  async function update(activePage) {
    page = activePage;
    const sequence = ++loadGeneration;
    heading.textContent = activePage.title || '立体纸雕';
    text.replaceChildren(...(activePage.text || '').split(/\n+/).filter(Boolean).map(line => {
      const paragraph = document.createElement('p');
      paragraph.textContent = line;
      return paragraph;
    }));
    fallback.hidden = true;
    fallback.removeAttribute('src');
    viewport.classList.remove('is-fallback');
    if (renderer) renderer.domElement.hidden = true;
    status.textContent = '正在展开纸雕';
    status.hidden = false;
    try {
      const src = activePage.image ? await resolveAsset(activePage.image) : null;
      if (closed || sequence !== loadGeneration) return;
      if (!src) {
        fallbackMode('这一页还没有插画', null, activePage);
        return;
      }
      fallback.src = src;
      const [image, collection] = await Promise.all([loadImage(src), loadDesigns()]);
      if (closed || sequence !== loadGeneration) return;
      await loadStyle();
      if (closed || sequence !== loadGeneration) return;
      connectRenderer();
      const design = collection[activePage.id];
      const selected = design?.image === activePage.image ? design : undefined;
      const incoming = buildPaperBook(image, selected);
      disposePaperBook(model);
      model = incoming;
      renderer.domElement.setAttribute('aria-label', `可旋转的立体纸雕。\u0020${activePage.alt || activePage.title || ''}`);
      renderer.domElement.hidden = false;
      rendererHelp.hidden = false;
      views.hidden = false;
      status.hidden = true;
      resize.observe(viewport);
      measure();
    } catch (error) {
      if (closed || sequence !== loadGeneration) return;
      const preview = fallback.getAttribute('src');
      fallbackMode(preview ? '当前设备使用插画视图' : '暂时无法打开这页插画', preview, activePage);
    }
  }

  function cleanup() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(animation);
    resize?.disconnect();
    disposePaperBook(model);
    renderer?.dispose();
    renderer?.forceContextLoss();
    if (audioParent) {
      const sibling = audioNext?.parentNode === audioParent ? audioNext : null;
      audioParent.insertBefore(audioControls, sibling);
    }
    dialog.remove();
    onClose?.();
    returnFocus?.focus({ preventScroll: true });
  }

  function close() {
    if (dialog.open) dialog.close();
    else cleanup();
  }

  find('[data-action="close"]').addEventListener('click', close);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('close', cleanup, { once: true });
  previousButton.addEventListener('click', () => previous?.());
  nextButton.addEventListener('click', () => next?.());
  buttons.forEach(button => button.addEventListener('click', () => setPreset(button.dataset.view)));
  for (const button of views.querySelectorAll('[data-zoom]')) {
    button.addEventListener('click', () => zoom(button.dataset.zoom === '1' ? 1.16 : 0.86));
  }
  if (audioControls) find('[data-audio]').append(audioControls);
  setNavigation({ previous, next, pageCount });
  document.body.append(dialog);
  loadStyle().then(() => {
    if (!closed) dialog.showModal();
  });
  update(page);

  return { update, setNavigation, close };
}
