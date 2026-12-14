import { createBookAudio } from './audio.js';

const icons = {
  volume: '<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7m3-10a9 9 0 0 1 0 13"/>',
  pause: '<path d="M9 5v14m6-14v14"/>',
  replay: '<path d="M4 11a8 8 0 1 1 2 6m-2-6V5m0 6h6"/>',
  music: '<path d="M9 17V6l11-2v11m-11 2c0 1.3-1.34 2.4-3 2.4s-3-.9-3-2.2S4.34 15 6 15c.9 0 2 .2 3 .7m11-.7c0 1.3-1.34 2.4-3 2.4s-3-.9-3-2.2 1.34-2.2 3-2.2c.9 0 2 .2 3 .7"/>',
  booklet: '<path d="M4 5h6l2 2 2-2h6v14h-6l-2 2-2-2H4zM12 7v14"/>',
  diorama: '<path d="m12 3 9 5v8l-9 5-9-5V8l9-5Zm0 10L3 8m9 5 9-5m-9 5v8"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};

function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function button(className, text, action) {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

export function mountReader(root, { book, resolveAsset }) {
  const single = window.matchMedia('(max-width: 720px)');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const imageURLs = new Map();
  let current = Math.max(pageFromHash(), 0);
  let active = true;
  let gesture = null;
  let turn = null;
  let continuous = false;
  let autoAdvanceFrom = null;
  let diorama = null;
  let openingDiorama = false;

  root.classList.add('reader');
  root.innerHTML = `
    <div class="reader-stage" role="region" aria-label="绘本书页"></div>
    <div class="reader-controls">
      <nav class="reader-navigation" aria-label="翻页">
        <button type="button" class="reader-nav-button" data-action="prev">上一页</button>
        <span class="reader-page-count" aria-hidden="true"></span>
        <button type="button" class="reader-nav-button" data-action="next">下一页</button>
      </nav>
      <div class="reader-audio" role="group" aria-label="音频播放">
        <button type="button" class="reader-tool" data-action="narration"></button>
        <button type="button" class="reader-tool reader-tool--icon" data-action="replay" aria-label="重听本页" title="重听本页">${icon('replay')}</button>
        <button type="button" class="reader-tool reader-music" data-action="music" aria-pressed="false">${icon('music')}<span>背景音乐</span></button>
        <button type="button" class="reader-tool reader-continuous" data-action="continuous" aria-pressed="false" title="旁白读完后自动翻页">连续听</button>
      </div>
      <div class="reader-view" role="group" aria-label="阅读视图">
        <button type="button" class="reader-tool reader-diorama-button" data-action="diorama" aria-haspopup="dialog" aria-expanded="false">${icon('diorama')}<span>立体纸雕</span></button>
        <button type="button" class="reader-tool reader-directory-button" data-action="directory" aria-haspopup="dialog" aria-label="目录">${icon('booklet')}<span>目录</span></button>
      </div>
    </div>
    <p class="reader-audio-status" role="status" hidden></p>
    <p class="reader-sr-only" role="status" aria-atomic="true"></p>
    <dialog class="reader-directory" aria-labelledby="reader-directory-title">
      <div class="reader-directory-header">
        <h2 id="reader-directory-title">绘本目录</h2>
        <button type="button" class="reader-tool reader-tool--icon" data-action="close-directory" aria-label="关闭目录">${icon('close')}</button>
      </div>
      <ol class="reader-directory-list"></ol>
    </dialog>`;

  const stage = root.querySelector('.reader-stage');
  const navigation = root.querySelector('.reader-navigation');
  const count = root.querySelector('.reader-page-count');
  const announcement = root.querySelector('.reader-sr-only');
  const audioStatus = root.querySelector('.reader-audio-status');
  const directory = root.querySelector('.reader-directory');
  const directoryList = root.querySelector('.reader-directory-list');
  const prevButton = root.querySelector('[data-action="prev"]');
  const nextButton = root.querySelector('[data-action="next"]');
  const narrationButton = root.querySelector('[data-action="narration"]');
  const replayButton = root.querySelector('[data-action="replay"]');
  const musicButton = root.querySelector('[data-action="music"]');
  const continuousButton = root.querySelector('[data-action="continuous"]');
  const dioramaButton = root.querySelector('[data-action="diorama"]');
  const directoryButton = root.querySelector('[data-action="directory"]');
  const closeDirectoryButton = root.querySelector('[data-action="close-directory"]');
  const audioControls = root.querySelector('.reader-audio');
  const audio = createBookAudio({ resolveAsset, onChange: updateAudioControls, onNarrationEnded });

  function updateAudioControls({ narration, music }) {
    const playing = narration === 'playing';
    const loading = narration === 'loading';
    const label = playing ? '暂停旁白' : loading ? '加载旁白' : narration === 'paused' ? '继续旁白' : '听旁白';
    narrationButton.innerHTML = `${icon(playing ? 'pause' : 'volume')}<span>${label}</span>`;
    const narrationUnavailable = narration === 'unavailable' || Boolean(turn?.accepted);
    narrationButton.disabled = narrationUnavailable;
    narrationButton.setAttribute('aria-busy', String(loading));
    replayButton.disabled = narrationUnavailable;
    musicButton.disabled = music === 'unavailable';
    musicButton.title = musicButton.disabled ? '在编辑绘本中添加背景音乐' : '';
    musicButton.setAttribute('aria-pressed', String(music === 'on'));
    musicButton.setAttribute('aria-busy', String(music === 'loading'));

    const message = narration === 'blocked' ? '点一下“听旁白”即可播放本页。'
      : narration === 'error' ? '本页旁白暂时无法播放。'
      : music === 'blocked' ? '点一下“背景音乐”即可开启。'
      : music === 'error' ? '背景音乐暂时无法播放。'
      : '';
    audioStatus.textContent = message;
    audioStatus.hidden = !message;
  }

  function bookmarkKey() {
    return `picture-book-bookmark:${book.title}`;
  }

  function bookmark() {
    try {
      const pageId = localStorage.getItem(bookmarkKey());
      return book.pages.findIndex(page => page.id === pageId && page.type === 'story');
    } catch {
      return -1;
    }
  }

  function saveBookmark(page) {
    if (page.type !== 'story') return;
    try {
      localStorage.setItem(bookmarkKey(), page.id);
    } catch {
      // Reading remains available when browser storage is restricted.
    }
  }

  function imageURL(path) {
    if (!path) return Promise.resolve(null);
    if (!imageURLs.has(path)) {
      const getAsset = resolveAsset;
      imageURLs.set(path, Promise.resolve().then(() => getAsset(path)).catch(() => null));
    }
    return imageURLs.get(path);
  }

  function addImage(container, page, { thumbnail = false } = {}) {
    if (!page.image) return;
    const picture = element('img', 'reader-picture');
    picture.alt = thumbnail ? '' : page.alt || page.title;
    picture.decoding = 'async';
    picture.draggable = false;
    picture.addEventListener('load', () => container.classList.add('has-image'), { once: true });
    container.append(picture);
    imageURL(page.image).then(url => {
      if (url) picture.src = url;
    });
  }

  function preloadAdjacent() {
    for (const position of [current - 1, current + 1]) {
      const page = book.pages[position];
      if (!page?.image) continue;
      imageURL(page.image).then(url => {
        if (url) new Image().src = url;
      });
    }
  }

  function artPage(page) {
    const art = element('div', 'reader-page reader-page--art');
    art.append(element('span', 'reader-picture-placeholder', '暂无插图'));
    addImage(art, page);
    return art;
  }

  function storyPosition(index) {
    const storyPages = book.pages.filter(page => page.type === 'story');
    return `${storyPages.indexOf(book.pages[index]) + 1} / ${storyPages.length}`;
  }

  function textPage(page, index) {
    const sheet = element('div', `reader-page reader-page--paper reader-page--${page.type}`);
    const inner = element('div', 'reader-page-inner');
    const caption = page.type === 'cover' ? '中国寓言' : page.type === 'ending' ? '故事读完了' : `故事 ${storyPosition(index)}`;
    const heading = element(page.type === 'cover' ? 'h1' : 'h2', 'reader-page-title', page.title || book.title);
    heading.tabIndex = -1;
    const copy = element('div', 'reader-page-copy');
    for (const line of (page.text ?? '').split(/\n+/)) {
      if (line.trim()) copy.append(element('p', '', line.trim()));
    }
    inner.append(element('div', 'reader-page-label', caption), heading);
    if (copy.childElementCount) inner.append(copy);

    if (page.type === 'cover' || page.type === 'ending') {
      const actions = element('div', 'reader-page-actions');
      const firstStory = book.pages.findIndex(item => item.type === 'story');
      const start = firstStory < 0 ? 1 : firstStory;
      if (book.pages[start]) {
        actions.append(button('reader-primary', page.type === 'cover' ? '翻开故事' : '再读一遍', () => navigate(start, { focusHeading: true })));
      }
      if (page.type === 'cover') {
        const saved = bookmark();
        if (saved > start) actions.append(button('reader-text-button', '继续上次阅读', () => navigate(saved, { focusHeading: true })));
      } else {
        actions.append(button('reader-text-button', '回到封面', () => navigate(0, { focusHeading: true })));
      }
      if (actions.childElementCount) inner.append(actions);
    }

    sheet.append(inner);
    return sheet;
  }

  function spread(index) {
    const page = book.pages[index];
    const node = element('article', `reader-spread reader-spread--${page.type}`);
    node.append(artPage(page), textPage(page, index));
    return node;
  }

  function render() {
    const hasPrevious = current > 0;
    const hasNext = current < book.pages.length - 1;
    const visible = spread(current);
    for (const [exists, direction] of [[hasPrevious, 'prev'], [hasNext, 'next']]) {
      if (!exists) continue;
      const corner = element('span', `reader-corner reader-corner--${direction}`);
      corner.setAttribute('aria-hidden', 'true');
      visible.append(corner);
    }
    stage.replaceChildren(visible);
    prevButton.disabled = !hasPrevious;
    nextButton.disabled = !hasNext;
    count.textContent = `${current + 1} / ${book.pages.length}`;
    preloadAdjacent();
  }

  function validIndex(index) {
    return index >= 0 && index < book.pages.length && index !== current;
  }

  function pageFromHash() {
    try {
      const pageId = decodeURIComponent(window.location.hash.slice(1));
      return book.pages.findIndex(page => page.id === pageId);
    } catch {
      return -1;
    }
  }

  function updatePageHash(page) {
    try {
      window.history.replaceState(window.history.state, '', `#${encodeURIComponent(page.id)}`);
    } catch {
      // Embedded readers may be unable to change the surrounding address.
    }
  }

  function onNarrationEnded() {
    if (!continuous || book.pages[current].type === 'ending' || !validIndex(current + 1)) return;
    autoAdvanceFrom = current;
    advanceWhenIdle();
  }

  function advanceWhenIdle() {
    if (!active || turn || gesture || directory.open) return;
    if (continuous && autoAdvanceFrom === current) navigate(current + 1, { userInitiated: false });
    autoAdvanceFrom = null;
  }

  function land(index, { focusHeading = false, autoplay = true } = {}) {
    const focusedControl = document.activeElement;
    current = index;
    const page = book.pages[current];
    saveBookmark(page);
    render();
    updatePageHash(page);
    if (diorama) {
      diorama.setNavigation(dioramaNavigation());
      diorama.update(page);
    }
    announcement.textContent = `第 ${current + 1} 页，共 ${book.pages.length} 页。${page.title}`;
    audio.setPage(page.narration, { autoplay });
    if (!diorama && (focusHeading || (navigation.contains(focusedControl) && focusedControl.disabled))) {
      stage.querySelector('.reader-page-title').focus({ preventScroll: true });
    }
  }

  function beginTurn(index) {
    const forward = index > current;
    const mobile = single.matches;
    const direction = forward ? 'forward' : 'backward';
    const layer = element('div', `reader-turn-layer reader-turn-layer--${direction}`);
    layer.inert = true;
    layer.setAttribute('aria-hidden', 'true');
    const still = element('div', 'reader-turn-still');
    const leaf = element('div', 'reader-leaf');
    const front = element('div', 'reader-leaf-face reader-leaf-face--front');
    const back = element('div', 'reader-leaf-face reader-leaf-face--back');
    const oldPage = book.pages[current];
    const newPage = book.pages[index];

    if (mobile) {
      layer.classList.add('reader-turn-layer--single');
      still.append(spread(index));
      front.append(spread(current));
      back.append(spread(index));
    } else if (forward) {
      still.append(artPage(oldPage), textPage(newPage, index));
      front.append(textPage(oldPage, current));
      back.append(artPage(newPage));
    } else {
      still.append(artPage(newPage), textPage(oldPage, current));
      front.append(artPage(oldPage));
      back.append(textPage(newPage, index));
    }

    leaf.append(front, back);
    layer.append(still, leaf);
    stage.append(layer);
    stage.classList.add('is-turning');
    turn = { index, direction, layer, leaf, progress: 0, accepted: false, focusHeading: false, timer: 0 };
  }

  function setProgress(progress) {
    turn.progress = Math.min(Math.max(progress, 0), 1);
    const rotation = turn.direction === 'forward' ? -180 : 180;
    turn.leaf.style.setProperty('--turn-angle', `${turn.progress * rotation}deg`);
    turn.leaf.style.setProperty('--turn-shade', (Math.sin(turn.progress * Math.PI) * 0.34).toFixed(3));
  }

  function finishTurn(allowCommit = true) {
    if (!turn) return;
    const { layer, index, accepted, focusHeading, timer } = turn;
    window.clearTimeout(timer);
    layer.remove();
    turn = null;
    stage.classList.remove('is-turning');
    if (accepted && allowCommit) land(index, { focusHeading });
    updateAudioControls(audio.getStatus());
    if (allowCommit) advanceWhenIdle();
  }

  function settleTurn(accepted, focusHeading = false) {
    turn.accepted = accepted;
    turn.focusHeading = focusHeading;
    if (accepted) {
      autoAdvanceFrom = null;
      audio.stopNarration();
      updateAudioControls(audio.getStatus());
    }
    const endpoint = accepted ? 1 : 0;
    if (reduced.matches || Math.abs(turn.progress - endpoint) < 0.01) {
      finishTurn();
      return;
    }

    const duration = Math.round(210 + Math.abs(turn.progress - endpoint) * 350);
    const leaf = turn.leaf;
    leaf.style.setProperty('--turn-duration', `${duration}ms`);
    leaf.getBoundingClientRect();
    leaf.classList.add('is-settling');
    leaf.addEventListener('transitionend', event => {
      if (event.target === leaf && event.propertyName === 'transform') finishTurn();
    });
    turn.timer = window.setTimeout(finishTurn, duration + 70);
    setProgress(endpoint);
  }

  function navigate(index, { focusHeading = false, userInitiated = true } = {}) {
    if (!active || !validIndex(index) || turn || gesture) return;
    autoAdvanceFrom = null;
    if (userInitiated) audio.unlock();
    if (reduced.matches) {
      audio.stopNarration();
      land(index, { focusHeading });
    } else {
      beginTurn(index);
      settleTurn(true, focusHeading);
    }
  }

  function pointerDown(event) {
    if (!active || gesture || turn || !event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
    const rect = stage.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const edge = Math.min(rect.width * 0.17, 100);
    const edgeDirection = x < edge ? -1 : x > rect.width - edge ? 1 : 0;
    if (!single.matches && !edgeDirection) return;
    const atCorner = event.clientY > rect.bottom - 50 && Math.min(x, rect.width - x) < 48;
    gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startTime: event.timeStamp,
      direction: single.matches ? 0 : edgeDirection,
      tapDirection: atCorner ? edgeDirection : 0,
      width: rect.width,
      captured: false,
    };
  }

  function pointerMove(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (Math.abs(dy) > 9 && Math.abs(dy) > Math.abs(dx) && !gesture.captured) {
      gesture = null;
      advanceWhenIdle();
      return;
    }
    if (!gesture.captured && Math.abs(dx) < 10) return;

    const direction = gesture.direction || (dx < 0 ? 1 : -1);
    const target = current + direction;
    const travel = dx * -direction;
    if (!gesture.captured) {
      if (travel < 0 || !validIndex(target)) return;
      gesture.direction = direction;
      gesture.captured = true;
      stage.setPointerCapture(event.pointerId);
      if (!reduced.matches) beginTurn(target);
    }

    if (turn) setProgress(travel / (gesture.width * (single.matches ? 0.85 : 0.48)));
    if (event.cancelable) event.preventDefault();
  }

  function releaseGesture() {
    const drag = gesture;
    gesture = null;
    if (drag && stage.hasPointerCapture(drag.id)) stage.releasePointerCapture(drag.id);
    return drag;
  }

  function endGesture(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    const drag = releaseGesture();

    if (event.type !== 'pointerup') {
      if (turn) settleTurn(false);
      else advanceWhenIdle();
      return;
    }

    const dx = event.clientX - drag.x;
    const tappedPage = current + drag.tapDirection;
    if (!drag.captured && validIndex(tappedPage) && Math.abs(dx) < 9 && Math.abs(event.clientY - drag.y) < 9) {
      navigate(tappedPage);
      return;
    }
    const travel = dx * -drag.direction;
    const speed = travel / Math.max(event.timeStamp - drag.startTime, 1);
    const accepted = drag.captured && (travel > Math.min(drag.width * 0.23, 128) || (travel > 34 && speed > 0.4));
    if (turn) {
      if (accepted) audio.unlock();
      settleTurn(accepted);
    } else if (accepted) {
      navigate(current + drag.direction);
    } else {
      advanceWhenIdle();
    }
  }

  function dioramaNavigation() {
    return {
      previous: current > 0 ? () => navigate(current - 1) : undefined,
      next: current < book.pages.length - 1 ? () => navigate(current + 1) : undefined,
      pageCount: count.textContent,
    };
  }

  async function showDiorama() {
    if (turn || gesture || openingDiorama || diorama) return;
    openingDiorama = true;
    dioramaButton.setAttribute('aria-busy', 'true');
    try {
      const { openPaperScene } = await import('./popup.js');
      if (!active || directory.open) return;
      diorama = openPaperScene({
        page: book.pages[current],
        resolveAsset: imageURL,
        returnFocus: dioramaButton,
        audioControls,
        ...dioramaNavigation(),
        onClose() {
          diorama = null;
          dioramaButton.setAttribute('aria-expanded', 'false');
        },
      });
      dioramaButton.setAttribute('aria-expanded', 'true');
    } catch (error) {
      console.error(error);
      audioStatus.textContent = '立体纸雕暂时无法打开，请再试一次。';
      audioStatus.hidden = false;
    } finally {
      openingDiorama = false;
      dioramaButton.removeAttribute('aria-busy');
    }
  }

  function showDirectory() {
    if (turn || gesture) return;
    directoryList.replaceChildren();
    book.pages.forEach((page, index) => {
      const item = element('li');
      const entry = button('reader-directory-entry', '', () => {
        directory.close();
        navigate(index, { focusHeading: true });
      });
      if (current === index) entry.setAttribute('aria-current', 'page');
      const thumb = element('span', 'reader-directory-thumb');
      const name = element('span', 'reader-directory-name', `${index + 1} · ${page.type === 'cover' ? '封面' : page.title}`);
      addImage(thumb, page, { thumbnail: true });
      entry.append(thumb, name);
      item.append(entry);
      directoryList.append(item);
    });
    directory.showModal();
  }

  function onLayoutChange() {
    releaseGesture();
    finishTurn();
    advanceWhenIdle();
  }

  prevButton.addEventListener('click', () => navigate(current - 1));
  nextButton.addEventListener('click', () => navigate(current + 1));
  narrationButton.addEventListener('click', () => audio.toggleNarration());
  replayButton.addEventListener('click', () => audio.replayNarration());
  musicButton.addEventListener('click', () => audio.toggleMusic());
  continuousButton.addEventListener('click', () => {
    continuous = !continuous;
    autoAdvanceFrom = null;
    continuousButton.setAttribute('aria-pressed', String(continuous));
  });
  dioramaButton.addEventListener('click', showDiorama);
  directoryButton.addEventListener('click', showDirectory);
  closeDirectoryButton.addEventListener('click', () => directory.close());
  directory.addEventListener('close', advanceWhenIdle);
  directory.addEventListener('click', event => {
    if (event.target !== directory) return;
    const bounds = directory.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) directory.close();
  });
  stage.addEventListener('pointerdown', pointerDown);
  stage.addEventListener('pointermove', pointerMove);
  stage.addEventListener('pointerleave', event => {
    if (gesture && !gesture.captured) endGesture(event);
  });
  stage.addEventListener('pointerup', endGesture);
  stage.addEventListener('pointercancel', endGesture);
  stage.addEventListener('lostpointercapture', event => {
    // Touch starts with implicit capture on a page child before capture moves to the book.
    if (event.target === stage) endGesture(event);
  });
  document.addEventListener('keydown', event => {
    if (!active || directory.open || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      if (!event.repeat) navigate(current + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  single.addEventListener('change', onLayoutChange);
  reduced.addEventListener('change', onLayoutChange);
  window.addEventListener('hashchange', () => {
    const index = window.location.hash ? pageFromHash() : 0;
    if (!active || !validIndex(index)) return;
    autoAdvanceFrom = null;
    releaseGesture();
    finishTurn(false);
    land(index, { autoplay: false });
  });

  render();
  updateAudioControls(audio.getStatus());
  audio.setPage(book.pages[current].narration);
  audio.setMusic(book.music);

  return {
    setBook(nextBook, nextResolver = resolveAsset) {
      const pageId = book.pages[current].id;
      autoAdvanceFrom = null;
      diorama?.close();
      finishTurn(false);
      releaseGesture();
      book = nextBook;
      resolveAsset = nextResolver;
      imageURLs.clear();
      current = Math.max(book.pages.findIndex(page => page.id === pageId), 0);
      render();
      updatePageHash(book.pages[current]);
      audio.setResolver(resolveAsset);
      if (active) {
        audio.setPage(book.pages[current].narration);
        audio.setMusic(book.music);
      }
    },
    setActive(value) {
      if (active === value) return;
      active = value;
      if (active) {
        audio.setPage(book.pages[current].narration);
        audio.setMusic(book.music);
      } else {
        autoAdvanceFrom = null;
        diorama?.close();
        if (directory.open) directory.close();
        finishTurn(false);
        releaseGesture();
        audio.pause();
      }
    },
  };
}
