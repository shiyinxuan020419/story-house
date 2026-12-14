import { woodlandClock, sceneBeat, playSceneSound } from './scene-beats.js?v=20261214.7';
import { createIllustratedStage } from './illustrated-stage.js?v=20261214.7';
import { createBookAudio } from './audio.js';
import { SpeechAudio } from './speech-audio.js';
import { clips } from './voice-data.js';
import { createBookStore } from './store.js';
import { createImmersiveStage } from './immersive-stage.js?v=20261214.7';
import { localeIds, uiCopy } from './immersive-copy.js?v=20261214.2';
import { element, burstFrom, renderWords, renderCollection, renderExploration, renderReview, renderSettings, createQuiz, vocabularyIllustration } from './immersive-panels.js';
import { createCatalog, storyIds } from './story-catalog.js';
import { createReaderProfiles, renderReaders, readShelf, saveShelf } from './immersive-readers.js';
import { renderChapters } from './immersive-chapters.js';
import { createEditionPicker } from './immersive-editions.js';
import { souvenirCanvas } from './souvenir-badge.js';

import { decorateRoom } from './room-details.js';

const main = document.querySelector('#immersive');
decorateRoom(main);
const query = selector => main.querySelector(selector);
const controls = name => [...main.querySelectorAll(`[data-action="${name}"]`)];
const autoDelay = 2800;
const embedded = globalThis.picturebookImmersive;
const pageDiscoveries = {
  field: ['hoe', 'seedling'],
  rabbit: ['rabbit', 'stump'],
  luck: ['farmer', 'rabbit'],
  waiting: ['hoe', 'stump'],
  weeds: ['weeds', 'seedling'],
  harvest: ['rice', 'farmer'],
};
const farmerCue = /^(?:农夫|farmer|paysan|fermier|campesino|農夫|お百姓さん)$/iu;
const rabbitCue = /^(?:兔子|野兔|rabbit|lapin|conejo|野ウサギ|ウサギ)$/iu;
const impactCue = /^(?:砰|thump|boum|pum|ドン)$/iu;
const languageMarks = { zh: '中', en: 'EN', fr: 'FR', es: 'ES', ja: '日' };

function discoveriesFor(page) {
  return page.type === 'story' ? page.targets ?? pageDiscoveries[page.id] ?? [] : [];
}

function discoveryId(page, target) {
  return `${page.id}:${target}`;
}

function distributionResolver() {
  const urls = new Map();
  return async path => {
    if (!path) return null;
    if (embedded) {
      if (!Object.hasOwn(embedded.assets, path)) return null;
      if (!urls.has(path)) {
        const asset = embedded.assets[path];
        const content = Uint8Array.fromBase64
          ? Uint8Array.fromBase64(asset.base64)
          : Uint8Array.from(atob(asset.base64), character => character.charCodeAt(0));
        urls.set(path, URL.createObjectURL(new Blob([content], { type: asset.type })));
      }
      return urls.get(path);
    }
    return new URL(path, document.baseURI).href;
  };
}

async function json(path) {
  const response = await fetch(new URL(path, document.baseURI));
  if (!response.ok) throw new Error(`Could not open ${path}`);
  return response.json();
}

function playRoomSound(getLevel) {
  let context;
  let rustle;
  return function sound(kind) {
    const level = getLevel();
    if (!level) return;
    const Mixer = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Mixer) return;
    try {
      context ||= new Mixer();
      if (context.state !== 'running') void context.resume().catch(() => {});
      const now = context.currentTime;
      const gain = context.createGain();
      gain.gain.value = level;
      gain.connect(context.destination);
      if (kind === 'paper') {
        if (!rustle) {
          const samples = Math.floor(context.sampleRate * .36);
          rustle = context.createBuffer(1, samples, context.sampleRate);
          const data = rustle.getChannelData(0);
          let previous = 0;
          for (let index = 0; index < samples; index++) {
            previous = .68 * previous + .32 * (Math.random() * 2 - 1);
            data[index] = previous * Math.sin(Math.PI * index / samples) ** 1.45;
          }
        }
        const source = context.createBufferSource();
        const band = context.createBiquadFilter();
        band.type = 'bandpass';
        band.frequency.setValueAtTime(1250, now);
        band.frequency.exponentialRampToValueAtTime(480, now + .32);
        gain.gain.value = .17 * level;
        source.buffer = rustle;
        source.connect(band);
        band.connect(gain);
        source.start();
        return;
      }
      if (kind === 'clay' || kind === 'splash') return playSceneSound(context, gain, kind);
      if (kind === 'plop') {
        const bubble = context.createOscillator();
        bubble.frequency.setValueAtTime(370, now);
        bubble.frequency.exponentialRampToValueAtTime(795, now+.092);
        gain.gain.setValueAtTime(.001, now);
        gain.gain.exponentialRampToValueAtTime(.085*level, now+.009);
        gain.gain.exponentialRampToValueAtTime(.001, now+.14);
        bubble.connect(gain);
        bubble.start(); bubble.stop(now+.15);
        return;
      }
      if (kind === 'impact') {
        const voice = context.createOscillator();
        voice.frequency.setValueAtTime(118, now);
        voice.frequency.exponentialRampToValueAtTime(48, now + .075);
        gain.gain.setValueAtTime(.15 * level, now);
        gain.gain.exponentialRampToValueAtTime(.001 * level, now + .14);
        voice.connect(gain);
        voice.start();
        voice.stop(now + .15);
        return;
      }
      const notes = kind === 'reward' ? [523.25, 659.25, 783.99] : [392];
      for (const [index, frequency] of notes.entries()) {
        const start = now + index * .085;
        const voice = context.createOscillator();
        const envelope = context.createGain();
        voice.type = 'sine';
        voice.frequency.setValueAtTime(frequency, start);
        envelope.gain.setValueAtTime(.001, start);
        envelope.gain.exponentialRampToValueAtTime(kind === 'reward' ? .07 : .035, start + .009);
        envelope.gain.exponentialRampToValueAtTime(.001, start + .19);
        voice.connect(envelope);
        envelope.connect(gain);
        voice.start(start);
        voice.stop(start + .22);
      }
    } catch { /* Effects must not interrupt reading. */ }
  };
}

function setHidden(node, hidden) { node.hidden = hidden; }

async function launch() {
  const resolveSceneAsset = distributionResolver();
  const [seed, firstEdition] = await Promise.all([
    embedded?.book ?? json('./book/book.json'),
    embedded?.edition ?? json('./immersive/edition.json'),
  ]);
  const embeddedBook = embedded && Object.fromEntries(Object.entries(embedded.assets).filter(([path]) => path.startsWith('book/media/')).map(([path, asset]) => [path.slice(5), asset]));
  const store = await createBookStore(seed, { embeddedAssets: embeddedBook });
  const { books, editions } = createCatalog(store.getBook(), firstEdition);
  const profiles = createReaderProfiles({ reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
  let { activeStory, records, preferences } = readShelf(profiles.getProgress(), storyIds);
  let book, edition, saved, validDiscoveries;
  const pageIndex = id => book.pages.findIndex(page => page.id === id);

  function activateBook(id) {
    activeStory = id;
    book = books[id];
    edition = editions[id];
    validDiscoveries = new Set(book.pages.flatMap(page => discoveriesFor(page).map(target => discoveryId(page, target))));
    saved = { ...preferences, ...records[id] };
    if (pageIndex(saved.page) < 0) saved.page = null;
    saved.read = saved.read.filter(key => pageIndex(key) >= 0);
    saved.pins = saved.pins.filter(key => edition.pins.some(pin => pin.id === key));
    saved.heard = saved.heard.filter(key => edition.vocab.some(entry => entry.id === key));
    const words = new Set(localeIds.flatMap(locale => edition.vocab.map(entry => locale + ':' + entry.id)));
    saved.learned = saved.learned.filter(key => words.has(key));
    saved.discoveries = saved.discoveries.filter(key => validDiscoveries.has(key));
    saved.quizSolved = saved.quizSolved.filter(key => edition.quiz.some(question => question.id === key));
    saved.best = Math.min(saved.best, edition.quiz.length);
  }

  activateBook(activeStory);
  const save = () => {
    for (const key of Object.keys(preferences)) preferences[key] = saved[key];
    saveShelf(profiles, activeStory, saved, records);
  };
  const t = (name, variables) => uiCopy(saved.locale, name, variables);
  const titleOf = id => id === 'stump' && saved.locale === 'zh' ? books[id].title : editions[id].locales[saved.locale].title;
  const shelfTitles = () => Object.fromEntries(storyIds.map(id => [id, titleOf(id)]));
  const shelfProgress = () => Object.fromEntries(storyIds.map(id => [id, records[id].read.length / books[id].pages.length]));
  const targetName = key => edition.vocab.find(entry => entry.target === key && entry.id !== 'luck')?.labels[saved.locale].word ?? t(key);
  const learningLocale = () => saved.learningLocale !== saved.locale ? saved.learningLocale : '';
  const recordedClip = new Audio();
  const spokenClip = new SpeechAudio();
  let volume = recordedClip;
  const narrationControls = controls('narrate');
  const sound = playRoomSound(() => saved.soundEffects ? saved.effectsVolume : 0);
  const shelf = query('#shelf');
  const editionCards = query('#editions');
  const intro = query('#intro');
  const introProgress = query('#intro-progress');
  const openingProgress = query('#opening-progress');
  const openingStatus = query('#opening-status');
  const reading = query('#reading');
  const storyCard = query('#story-card');
  const script = query('#page-script');
  const bookmark = query('.room-bookmark');
  const exploration = query('#page-exploration');
  const sceneWord = query('#scene-word');
  const caption = query('#hit-caption');
  const tooltip = query('#hit-hover');
  const shelfLabel = query('#shelf-label');
  const wordDetail = query('#word-detail');
  const dialog = query('#room-dialog');
  const dialogBody = query('#dialog-body');
  const bookPosition = index => book.pages[index];
  let stage;
  let sceneFollowsVoice = false;
  let illustrated = false;
  let rebuilding = false;
  const displayKey = 'picturebook:display';
  try { illustrated = localStorage.getItem(displayKey) === 'illustrated'; } catch { /* Private session. */ }
  let phase = 'shelf';
  let previewed = activeStory;
  let coverHover = null;
  let cardHover = null;
  let cardFocus = null;
  let shelfHover = null;
  let current = 0;
  let busy = false;
  let takingBook = false;
  let returningBook = false;
  let drag;
  let detailZoom = false;
  let visibleCard = false;
  let selfReady = false;
  let selfTimer;
  let autoTimer;
  let narrationTimer;
  let cueLoop;
  let captionTimer;
  let shelfLabelTimer;
  let shelfLabelKey;
  let focusTimer;
  let wordTimer;
  let wordAnchor;
  let lastNarrationFocus = -Infinity;
  let track = { file: null, cues: [] };
  let cueButtons = [];
  let lastCue;
  let sceneWordFrame = 0;
  let sceneWordHalfWidth = 0;
  let manualSceneWord;
  let narrationSceneWord;
  let clipTicket = 0;
  let clipFinish;
  let clipResume = false;
  let panelDispose;
  let panelResume = false;
  let panelAdvance = false;
  let backdropDown = false;
  let openingClassic = false;
  let openingPreparation;

  const resolveBookAsset = path => path?.startsWith('immersive/') ? resolveSceneAsset(path) : store.resolveAsset(path);
  const resolveNarration = path => path?.startsWith('media/') ? resolveBookAsset(path) : resolveSceneAsset(path);
  const audio = createBookAudio({ resolveAsset: resolveNarration, onChange: audioState, onNarrationEnded });
  const updateEditions = createEditionPicker({
    root: editionCards, positions: query('#edition-positions'), books, editions, resolveAsset: resolveBookAsset, onBrowse: browseTo,
  });
  volume.preload = 'auto';

  function originalPage(page) {
    return page.storyId ? page : seed.pages.find(item => item.id === page.id);
  }

  function getPage(index = current) {
    const page = bookPosition(index);
    const original = originalPage(page);
    const localized = edition.locales[saved.locale].pages[page.id];
    const customized = !original || page.title !== original.title || page.text !== original.text || page.narration !== original.narration
      || (page.narration && store.getMediaSizes().has(page.narration));
    if (!localized || customized) return { ...page, file: page.narration, cues: [] };
    return { ...page, ...localized, file: localized.narration };
  }

  function report(text, visible = false) {
    query('#room-announcement').textContent = '';
    setTimeout(() => { query('#room-announcement').textContent = text; }, 0);
    if (!visible) return;
    clearTimeout(captionTimer);
    caption.textContent = text;
    caption.hidden = false;
    captionTimer = setTimeout(() => { caption.hidden = true; }, 2700);
  }

  function stopTimers() {
    cancelAutoTurn();
    cancelScheduledNarration();
    clearTimeout(selfTimer);
    clearTimeout(focusTimer);
    hideWordDetail();
    clearSceneWords();
  }

  function cancelScheduledNarration() {
    clearTimeout(narrationTimer);
    narrationTimer = undefined;
  }

  function narrationPending() {
    return clipResume || narrationTimer !== undefined || audio.isNarrationRequested();
  }

  function cancelAutoTurn() {
    clearTimeout(autoTimer);
    autoTimer = undefined;
  }

  function clearCue() {
    cancelAnimationFrame(cueLoop);
    cueLoop = undefined;
    lastCue?.classList.remove('is-reading');
    lastCue = undefined;
    narrationSceneWord = undefined;
  }

  function clearSceneWords() {
    cancelAnimationFrame(sceneWordFrame);
    sceneWordFrame = 0;
    manualSceneWord = narrationSceneWord = undefined;
    if (sceneWord) sceneWord.hidden = true;
  }

  function paintSceneWord(time) {
    sceneWordFrame = 0;
    if (busy || phase !== 'reading' || dialog.open) return clearSceneWords();
    const word = manualSceneWord?.until > time ? manualSceneWord
      : narrationSceneWord?.until > time ? narrationSceneWord : null;
    const point = word && stage?.screenAnchor(word.target);
    if (point) {
      if (sceneWord.hidden || sceneWord.textContent !== word.label) {
        sceneWord.hidden = false;
        sceneWord.textContent = word.label;
        sceneWordHalfWidth = sceneWord.offsetWidth / 2 + 10;
      }
      const x = Math.min(innerWidth - sceneWordHalfWidth, Math.max(sceneWordHalfWidth, point.x));
      sceneWord.style.left = `${x.toFixed(1)}px`;
      sceneWord.style.top = `${Math.max(100, point.y - 14).toFixed(1)}px`;
    } else sceneWord.hidden = true;
    if (word) sceneWordFrame = requestAnimationFrame(paintSceneWord);
  }

  function showSceneWord(target, label, duration, narrated = false) {
    if (!sceneWord || !label || !stage?.hasTarget(target)) return false;
    const word = { target, label, until: performance.now() + duration };
    if (narrated) narrationSceneWord = word;
    else manualSceneWord = word;
    if (!sceneWordFrame) sceneWordFrame = requestAnimationFrame(paintSceneWord);
    return true;
  }

  let holdTextUntil = 0;
  const holdText = () => { holdTextUntil = performance.now() + 2900; };
  storyCard.addEventListener('wheel', holdText, { passive: true });
  storyCard.addEventListener('touchmove', holdText, { passive: true });
  function paintCue(at) {
    const time = at ?? audio.getNarrationTime();
    stage?.tickNarrationCue?.(time);
    const cue = cueButtons.find(item => time >= item.timing.start && time < item.timing.end);
    const active = cue?.button;
    if (cue?.target && (active !== lastCue || !narrationSceneWord) && !busy && !dialog.open) {
      showSceneWord(cue.target, cue.label, Math.max(680, (cue.timing.end - time) * 1000 + 140), true);
    }
    if (active !== lastCue) {
      lastCue?.classList.remove('is-reading');
      active?.classList.add('is-reading');
      lastCue = active;
      const now = performance.now();
      if (active && now > holdTextUntil && !dialog.open && wordDetail.hidden &&
          storyCard.scrollHeight > storyCard.clientHeight) {
        const bounds = storyCard.getBoundingClientRect(), word = active.getBoundingClientRect();
        if (word.top < bounds.top + 4 || word.bottom > bounds.bottom - 7) {
          storyCard.scrollTop += word.top - bounds.top - bounds.height * .32;
        }
      }
      if (cue?.target && !busy && !detailZoom && wordDetail.hidden && !dialog.open &&
          now - lastNarrationFocus >= 1450 && stage?.guideNarration(cue.target)) {
        lastNarrationFocus = now;
        clearTimeout(focusTimer);
        focusTimer = setTimeout(() => {
          if (!busy && phase === 'reading') stage.resetFocus();
        }, 2900);
      }
    }
  }

  function updateVoiceProgress() {
    const value = Math.floor(audio.getNarrationProgress() * 1000) / 10 + '%';
    for (const control of narrationControls) {
      if (control.style.getPropertyValue('--voice-progress') !== value) control.style.setProperty('--voice-progress', value);
    }
  }

  function updateCue() {
    paintCue();
    updateVoiceProgress();
    cueLoop = requestAnimationFrame(updateCue);
  }

  function syncMotion(status = audio.getStatus()) {
    // Independent reading has its own clock even if the audio player is paused.
    stage?.setPlaybackPaused?.(dialog.open || (status.narration === 'paused' && (saved.mode === 'listen' || sceneFollowsVoice)));
  }

  function audioState(status) {
    syncMotion(status);
    const active = status.narration === 'playing' || (status.narration === 'loading' && audio.isNarrationRequested());
    updateVoiceProgress();
    for (const control of narrationControls) {
      control.disabled = busy || status.narration === 'unavailable';
      control.setAttribute('aria-busy', String(status.narration === 'loading'));
      control.querySelector('.room-play-mark').textContent = active ? 'Ⅱ' : '▶';
    }
    const label = active ? 'pause' : { paused: 'continue', ended: 'replay' }[status.narration] ?? 'listen';
    query('#narrate-label').textContent = t(label);
    controls('music')[0].setAttribute('aria-pressed', String(['on', 'loading'].includes(status.music)));
    if (status.narration === 'playing' && cueLoop === undefined) cueLoop = requestAnimationFrame(updateCue);
    if (status.narration !== 'playing') {
      cancelAnimationFrame(cueLoop);
      cueLoop = undefined;
      narrationSceneWord = undefined;
      if (!['paused', 'loading'].includes(status.narration)) clearCue();
    }
    if (status.narration === 'blocked') report(t('audioBlocked'), true);
    if (status.narration === 'error' && phase === 'reading') report(t('audioMissing'), true);
  }

  function finishClip() {
    const finish = clipFinish;
    clipFinish = undefined;
    volume.pause();
    audio.setSpeechOverlay(false);
    finish?.();
  }

  function stopClip({ resume = false } = {}) {
    clipTicket++;
    finishClip();
    if (volume === spokenClip) volume.load();
    else if (volume.hasAttribute('src')) {
      volume.removeAttribute('src');
      volume.load();
    }
    if (resume && clipResume && phase === 'reading' && !busy && !openingClassic && !dialog.open) audio.resumeNarration();
    clipResume = false;
  }

  async function playClip(file, { start = 0, end, resume = false, onStart, onProgress, rate = Math.min(saved.narrationRate, 1) } = {}) {
    if (!file || document.hidden || openingClassic) return false;
    const wantsResume = resume && narrationPending();
    cancelScheduledNarration();
    stopClip();
    clipResume = wantsResume;
    audio.pauseNarration();
    cancelAutoTurn();
    const ticket = clipTicket;
    let url;
    file = clips[file] ?? file;
    const synthesize = file.startsWith('speech:');
    try { url = synthesize ? file : await resolveNarration(file); } catch { /* The page remains readable. */ }
    if (ticket !== clipTicket) return false;
    if (!url) { report(t('audioMissing'), true); stopClip({ resume: true }); return false; }
    volume = synthesize ? spokenClip : recordedClip;
    if (synthesize) {
      if (end !== undefined) {
        const cue = track.cues?.find(item => item.start === start && item.end === end);
        if (cue) url = 'speech:' + saved.locale + ':' + track.text.slice(cue.from, cue.to);
        start = 0;
        end = undefined;
      }
      volume.load(url);
    } else volume.src = url;
    if (!synthesize) {
      volume.preservesPitch = true;
      volume.defaultPlaybackRate = rate;
    }
    volume.playbackRate = rate;
    if (start) {
      try { volume.currentTime = start; } catch { /* Metadata is not ready yet. */ }
    }
    audio.setSpeechOverlay(true);
    return new Promise(resolve => {
      let timer;
      let stallTimer;
      let played = false;
      const progress = () => {
        clearTimeout(stallTimer);
        stallTimer = setTimeout(failClip, 8000);
        if (!onProgress) return;
        const duration = (end ?? volume.duration) - start;
        if (Number.isFinite(duration) && duration > 0) {
          onProgress(Math.min(1, Math.max(0, (volume.currentTime - start) / duration)));
        }
      };
      const cleanup = () => {
        clearInterval(timer);
        clearTimeout(stallTimer);
        volume.removeEventListener('ended', endClip);
        volume.removeEventListener('error', failClip);
        volume.removeEventListener('timeupdate', progress);
        resolve(played);
      };
      const endClip = event => {
        if (ticket !== clipTicket || (event && !volume.ended)) return;
        stopClip({ resume: true });
      };
      const failClip = error => {
        if (ticket !== clipTicket) return;
        if (error?.type === 'error' && !volume.error) return;
        report(t(error?.name === 'NotAllowedError' ? 'audioBlocked' : 'audioMissing'), true);
        stopClip({ resume: true });
      };
      clipFinish = cleanup;
      volume.addEventListener('ended', endClip);
      volume.addEventListener('error', failClip);
      volume.addEventListener('timeupdate', progress);
      stallTimer = setTimeout(failClip, 8000);
      if (end !== undefined) {
        timer = setInterval(() => {
          if (volume.currentTime >= end) endClip();
        }, 28);
      }
      volume.play().then(() => {
        if (ticket !== clipTicket) return;
        played = true;
        onStart?.();
        progress();
      }, failClip);
    });
  }

  function markRead() {
    const id = bookPosition(current).id;
    if (saved.read.includes(id)) return;
    saved.read.push(id);
    save();
    renderProgress();
    renderCounters();
    renderSelfDone();
    sound('reward');
    const star = query('#stars [aria-current="page"]');
    if (!saved.reduced && star) {
      const origin = query('#page-title').getBoundingClientRect();
      const result = star.getBoundingClientRect();
      const flying = element('span', 'room-flying-star', '★');
      flying.setAttribute('aria-hidden', 'true');
      flying.style.left = `${origin.left + origin.width / 2}px`;
      flying.style.top = `${origin.top + origin.height / 2}px`;
      document.body.append(flying);
      flying.animate([
        { transform: 'translate(-50%, -50%) scale(.25)', opacity: .3 },
        { transform: 'translate(-50%, -95%) scale(1.12)', opacity: 1, offset: .25 },
        { transform: `translate(${result.left + result.width / 2 - origin.left - origin.width / 2 - 10}px, ${result.top + result.height / 2 - origin.top - origin.height / 2 - 12}px) scale(.68)`, opacity: 1 },
      ], { duration: 610, easing: 'cubic-bezier(.25,.62,.32,1)', fill: 'forwards' }).finished.then(() => {
        flying.remove();
        if (star.isConnected) burstFrom(star, false);
      }, () => flying.remove());
    }
    report(t('progressStar'));
  }

  function onNarrationEnded() {
    if (phase !== 'reading' || busy || dialog.open || openingClassic) return;
    markRead();
    if (saved.mode === 'listen' && !saved.autoTurn && !detailZoom && !visibleCard) {
      const key = discoveriesFor(track).find(k => stage?.hasTarget(k) && !saved.discoveries.includes(discoveryId(track,k)));
      if (key) {
        const item = edition.vocab.find(item => item.target === key && item.id !== 'luck');
        const label = item?.labels[saved.locale].word ?? t(key);
        stage.pulse(key);
        showSceneWord(key, label, 2400);
        report(t('discoveryHint', {word:label}));
      }
    }
    scheduleAutoTurn();
  }

  function scheduleAutoTurn() {
    cancelAutoTurn();
    if (saved.mode !== 'listen' || !saved.autoTurn || current >= book.pages.length - 1) return;
    const startingPage = current;
    autoTimer = setTimeout(() => {
      if (document.hidden) return;
      autoTimer = undefined;
      if (phase === 'reading' && current === startingPage && !dialog.open && !openingClassic &&
          saved.mode === 'listen' && saved.autoTurn && audio.getStatus().narration === 'ended') {
        void execute(() => turnTo(current + 1));
      }
    }, autoDelay);
  }

  function syncAudioVisibility() {
    audio.setBackgrounded(document.hidden);
    if (document.hidden) {
      clearTimeout(autoTimer);
      stopClip({ resume: true });
    } else if (autoTimer !== undefined) scheduleAutoTurn();
  }
  document.addEventListener('visibilitychange', syncAudioVisibility);
  syncAudioVisibility();

  function renderProgress() {
    const stars = query('#stars');
    const fragment = document.createDocumentFragment();
    for (const [index, page] of book.pages.entries()) {
      const complete = saved.read.includes(page.id);
      const button = element('button', `room-star${complete ? ' is-done' : ''}`, complete ? '★' : '☆');
      button.type = 'button';
      button.dataset.go = String(index);
      const title = getPage(index).title;
      button.setAttribute('aria-label', `${index + 1}. ${title}`);
      button.title = title;
      if (index === current) button.setAttribute('aria-current', 'page');
      fragment.append(button);
    }
    stars.replaceChildren(fragment);
    query('#page-count').textContent = `${current + 1} / ${book.pages.length}`;
    const ratio = saved.read.length / book.pages.length;
    const percent = new Intl.NumberFormat(document.documentElement.lang, { style: 'percent' }).format(ratio);
    const page = getPage();
    bookmark.style.setProperty('--read-fraction', ratio);
    query('#bookmark-count').textContent = percent;
    query('#bookmark-page').textContent = page.type === 'story' ? String(current).padStart(2, '0') : '◆';
    bookmark.setAttribute('aria-label', t('pageBookmark', { page: page.title, percent }));
  }

  function renderCounters() {
    const counters = query('#room-counters');
    const progress = Object.values(records);
    const total = key => progress.reduce((sum, entry) => sum + entry[key].length, 0);
    const scores = [total('read'), total('quizSolved'), total('pins')];
    const maxima = [Object.values(books).reduce((sum, item) => sum + item.pages.length, 0),
      ...['quiz', 'pins'].map(key => Object.values(editions).reduce((sum, item) => sum + item[key].length, 0))];
    const labels = [t('stars'), t('quizSolved'), t('souvenirs')];
    const summary = labels.map((label, i) => label + ' ' + scores[i] + '/' + maxima[i]).join(' · ');
    counters.setAttribute('aria-label', t('collection') + ' · ' + summary);
    counters.title = summary;
    counters.replaceChildren(...scores.map((n, i) => {
      const node = element('span', 'counter-value');
      node.append(element('b', '', ['★', '✓', '◆'][i]), String(n), element('small', '', '/' + maxima[i]));
      return node;
    }));
    renderEditions();
    stage?.setShelfProgress(shelfProgress());
  }

  function getVocabularyAt(page, start, end) {
    const haystack = page.text.toLocaleLowerCase();
    const separated = ['en', 'es', 'fr'].includes(saved.locale);
    for (const vocab of edition.vocab) {
      const word = vocab.labels[saved.locale].word.toLocaleLowerCase();
      const occurrence = haystack.indexOf(word, Math.max(0, start - word.length + 1));
      if (occurrence >= 0 && separated &&
          (/\p{L}/u.test(haystack[occurrence - 1] || '') || /\p{L}/u.test(haystack[occurrence + word.length] || ''))) continue;
      if (occurrence !== -1 && occurrence + word.length > start && occurrence < end) return vocab;
    }
    return null;
  }

  function sayWord(timing, vocabulary, target, button, keyboard) {
    if (busy || phase !== 'reading' || dialog.open) return;
    audio.unlock();
    sound('tap');
    burstFrom(button, saved.reduced);
    if (vocabulary) {
      const locale = saved.locale;
      const term = vocabulary.labels[locale];
      const explanation = [term.pronunciation === term.word ? '' : term.pronunciation, term.gloss].filter(Boolean).join(' · ');
      showWordDetail(button, term.word, explanation, {
        locale, vocabulary, keyboard,
        pronounce: () => playClip(term.audio, { resume: true, onStart: () => markHeard(vocabulary.id, locale) }),
      });
    } else {
      showWordDetail(button, button.textContent);
      void playClip(track.file, { start: timing.start, end: timing.end, resume: true });
    }
    if (target && stage?.hasTarget(target)) {
      if (vocabulary?.id !== 'luck' && !impactCue.test(button.textContent)) discover(target);
      focusOn(target);
      showSceneWord(target, vocabulary?.labels[saved.locale].word ?? button.textContent, 1640);
    }
  }

  function markHeard(id, locale = saved.locale) {
    const sameLanguage = locale === saved.locale;
    const words = sameLanguage ? saved.heard : saved.learned;
    const key = sameLanguage ? id : `${locale}:${id}`;
    if (words.includes(key)) return;
    words.push(key);
    save();
  }

  function learningWord(entry, locale) {
    const term = entry.labels[locale];
    const word = element('button', 'room-learning-word', term.word);
    word.type = 'button';
    word.lang = locale === 'zh' ? 'zh-CN' : locale;
    word.dataset.learningWord = entry.id;
    word.setAttribute('aria-label', uiCopy(locale, 'wordsPlay', { word: term.word }));
    word.title = t('wordsPlay', { word: term.word });
    word.classList.toggle('is-learned', saved.learned.includes(`${locale}:${entry.id}`));
    word.addEventListener('click', event => {
      if (busy || phase !== 'reading' || dialog.open) return;
      audio.unlock();
      sound('tap');
      const native = entry.labels[saved.locale].word;
      const pronunciation = term.pronunciation !== term.word ? term.pronunciation : '';
      showWordDetail(word, term.word, [pronunciation, native].filter(Boolean).join(' · '), {
        locale, vocabulary: entry, keyboard: event.detail === 0,
        pronounce: () => playClip(term.audio, { resume: true, onStart: () => {
          markHeard(entry.id, locale);
          word.classList.add('is-learned');
        } }),
      });
      if (stage?.hasTarget(entry.target)) {
        if (entry.id !== 'luck') discover(entry.target);
        focusOn(entry.target);
        showSceneWord(entry.target, term.word, 1700);
      }
    });
    return word;
  }

  function renderPageExploration(page) {
    if (!exploration) return;
    const targets = discoveriesFor(page).filter(key => stage?.hasTarget(key)).map(key => {
      const vocabulary = edition.vocab.find(item => item.target === key && item.id !== 'luck');
      return {
        key,
        label: vocabulary?.labels[saved.locale].word ?? t(key),
        found: saved.discoveries.includes(discoveryId(page, key)),
      };
    });
    renderExploration(exploration, { targets, t, onHint(key, label, found) {
      if (busy || phase !== 'reading' || dialog.open) return;
      if (found) { hit(key); return; }
      sound('tap');
      stage.pulse(key);
      showSceneWord(key, label, 1450);
      report(t('discoveryHint', { word: label }));
    } });
  }

  function discover(target) {
    const page = bookPosition(current);
    const id = discoveryId(page, target);
    if (!discoveriesFor(page).includes(target) || saved.discoveries.includes(id)) return;
    saved.discoveries.push(id);
    save();
    renderPageExploration(page);
  }

  function hideWordDetail({ returnFocus = false } = {}) {
    clearTimeout(wordTimer);
    wordDetail.hidden = true;
    wordAnchor?.classList.remove('is-tapped');
    if (returnFocus) wordAnchor?.focus({ preventScroll: true });
    wordAnchor = undefined;
  }

  function dismissWordDetail() {
    hideWordDetail({ returnFocus: wordDetail.contains(document.activeElement) });
    manualSceneWord = undefined;
    if (!detailZoom && !busy && phase === 'reading') {
      clearTimeout(focusTimer);
      void stage.resetFocus();
    }
  }

  function positionWordDetail() {
    if (wordDetail.hidden || !wordAnchor) return;
    const box = wordAnchor.getBoundingClientRect();
    const width = wordDetail.offsetWidth;
    const height = wordDetail.offsetHeight;
    const illustrated = wordDetail.classList.contains('has-art');
    const left = illustrated && innerWidth >= 750 ? innerWidth - width - Math.min(86, innerWidth * .055)
      : illustrated ? (innerWidth - width) / 2 : box.left;
    const top = illustrated ? box.top - height * .38 : box.top - height - 10;
    wordDetail.style.left = `${Math.max(12, Math.min(innerWidth - width - 12, left))}px`;
    wordDetail.style.top = `${Math.max(76, Math.min(innerHeight - height - 18, top))}px`;
  }

  function showWordDetail(anchor, word, explanation, { locale = saved.locale, vocabulary, pronounce, keyboard = false } = {}) {
    hideWordDetail();
    wordAnchor = anchor;
    anchor.classList.add('is-tapped');
    const title = element('strong', '', word);
    title.id = 'word-detail-title';
    title.lang = locale === 'zh' ? 'zh-CN' : locale;
    const copy = element('div', 'room-word-detail-copy');
    copy.append(title);
    if (explanation) copy.append(element('small', '', explanation));
    const page = vocabulary && book.pages.find(item => item.id === vocabulary.pageId);
    const art = page?.image && vocabularyIllustration(page, vocabulary, resolveBookAsset);
    const illustrated = Boolean(pronounce);
    wordDetail.classList.toggle('has-art', illustrated);
    wordDetail.replaceChildren(...[art, copy].filter(Boolean));
    wordDetail.setAttribute('role', illustrated ? 'region' : 'presentation');
    if (illustrated) wordDetail.removeAttribute('aria-hidden');
    else wordDetail.setAttribute('aria-hidden', 'true');
    if (illustrated) {
      wordDetail.setAttribute('aria-labelledby', title.id);
      const replay = element('button', 'room-word-replay');
      replay.type = 'button';
      const playMark = element('span', 'room-word-replay-mark', '▶');
      playMark.setAttribute('aria-hidden', 'true');
      const replayLabel = element('span', '', t('wordListenAgain'));
      replay.append(playMark, replayLabel);
      const close = element('button', 'room-word-close', '×');
      close.type = 'button';
      close.setAttribute('aria-label', t('dismiss'));
      close.addEventListener('click', dismissWordDetail);
      let playCount = 0;
      const speak = async () => {
        const attempt = ++playCount;
        replay.classList.add('is-playing');
        playMark.textContent = '♪';
        replayLabel.textContent = t('wordSpeaking');
        await pronounce();
        if (attempt === playCount && replay.isConnected) {
          replay.classList.remove('is-playing');
          playMark.textContent = '▶';
          replayLabel.textContent = t('wordListenAgain');
        }
      };
      replay.addEventListener('click', () => { audio.unlock(); void speak(); });
      wordDetail.append(replay, close);
      void speak();
      if (keyboard) requestAnimationFrame(() => {
        if (!wordDetail.hidden && replay.isConnected) replay.focus({ preventScroll: true });
      });
    } else wordDetail.removeAttribute('aria-labelledby');
    wordDetail.hidden = false;
    positionWordDetail();
    const waitForReading = () => {
      if (wordDetail.matches(':hover, :focus-within') || wordDetail.querySelector('.is-playing')) {
        wordTimer = setTimeout(waitForReading, 900);
      } else hideWordDetail();
    };
    wordTimer = setTimeout(waitForReading, illustrated ? 5200 : 1450);
    report(explanation ? `${word} · ${explanation}` : word);
  }

  function fillText(page, reveal) {
    const fragment = document.createDocumentFragment();
    const learning = learningLocale();
    const added = new Set();
    const cues = page.cues ?? [];
    cueButtons = [];
    let offset = 0;
    for (const paragraph of page.text.split('\n')) {
      const row = element('p');
      let cursor = offset;
      const end = offset + paragraph.length;
      for (const [index, timing] of cues.entries()) {
        if (timing.from < cursor || timing.to > end || timing.from >= timing.to) continue;
        if (timing.from > cursor) row.append(document.createTextNode(page.text.slice(cursor, timing.from)));
        const vocabulary = getVocabularyAt(page, timing.from, timing.to);
        const text = page.text.slice(timing.from, timing.to);
        let target = vocabulary?.target ?? null;
        if (!target) {
          if (farmerCue.test(text)) target = 'farmer';
          else if (rabbitCue.test(text)) target = 'rabbit';
          else if (page.id === 'rabbit' && impactCue.test(text)) target = 'stump';
        }
        const word = element('button', `room-word${vocabulary ? ' is-keyword' : ''}`, text);
        word.type = 'button';
        word.addEventListener('click', event => sayWord(timing, vocabulary, target, word, event.detail === 0));
        if (reveal) word.style.setProperty('--word-delay', `${Math.min(200, cueButtons.length * 16)}ms`);
        if (target) word.addEventListener('pointerenter', () => { if (!busy) stage?.pulse(target); });
        const punctuation = page.text.slice(timing.to, end).match(/^[，。！？；：、）》」…,.!?:;”’）]+/u)?.[0] ?? '';
        const next = cues[index + 1];
        const practice = learning && vocabulary && !added.has(vocabulary.id)
          && (!next || next.from >= end || getVocabularyAt(page, next.from, next.to)?.id !== vocabulary.id);
        if (practice) added.add(vocabulary.id);
        if (punctuation || practice) {
          const group = element('span', 'room-word-group');
          group.append(word);
          if (practice) group.append(learningWord(vocabulary, learning));
          if (punctuation) group.append(document.createTextNode(punctuation));
          row.append(group);
        } else row.append(word);
        const label = vocabulary?.labels[saved.locale].word ?? (impactCue.test(text) ? text + punctuation : text);
        cueButtons.push({ timing, button: word, target, label });
        cursor = timing.to + punctuation.length;
      }
      if (cursor < end) row.append(document.createTextNode(page.text.slice(cursor, end)));
      fragment.append(row);
      offset = end + 1;
    }
    script.classList.toggle('is-revealing', reveal);
    script.replaceChildren(fragment);
  }

  function renderSelfDone() {
    for (const control of controls('done')) control.hidden = saved.mode !== 'self' || !selfReady || saved.read.includes(bookPosition(current).id);
  }

  function armSelfDone() {
    clearTimeout(selfTimer);
    selfReady = false;
    renderSelfDone();
    if (saved.mode !== 'self') return;
    const page = current;
    const delay = Math.min(5600, Math.max(1700, Array.from(getPage().text).length * 47));
    selfTimer = setTimeout(() => {
      if (phase === 'reading' && current === page && saved.mode === 'self') {
        selfReady = true;
        renderSelfDone();
      }
    }, delay);
  }

  function renderPage({ focus = false, reveal = false } = {}) {
    const page = getPage();
    const kicker = page.type === 'cover' ? t('cover') : page.type === 'ending' ? t('ending') : t('page', { number: current });
    query('#page-kicker').textContent = kicker;
    const title = query('#page-title');
    title.textContent = page.title || t('unnamed');
    setHidden(query('#ending-actions'), page.type !== 'ending');
    fillText(page, reveal && !saved.reduced);
    renderPageExploration(page);
    renderProgress();
    armSelfDone();
    if (focus) { holdTextUntil = 0; storyCard.scrollTop = 0; title.focus({ preventScroll: true }); }
    report(`${kicker} · ${title.textContent}`);
  }

  function renderEditions() {
    shelf.classList.toggle('has-souvenirs', saved.pins.length > 0);
    updateEditions({ selected: previewed, activeStory, progress: records, titles: shelfTitles(), t });
    controls('browse-prev')[0].disabled = previewed === storyIds[0];
    controls('browse-next')[0].disabled = previewed === storyIds.at(-1);
  }

  function syncShelfHover() {
    const next = phase === 'shelf' && !busy ? cardHover ?? coverHover ?? cardFocus : null;
    if (shelfHover === next) return;
    shelfHover = next;
    for (const card of editionCards.children) {
      card.classList.toggle('is-hovered', card.dataset.edition === next);
    }
    stage?.setShelfHover(next);
  }

  function cardLocale(target) {
    return target?.closest?.('[data-edition]')?.dataset.edition ?? null;
  }

  function previewCard(event) {
    if (event.pointerType === 'touch') return;
    const entered = event.type === 'pointerover';
    cardHover = cardLocale(entered ? event.target : event.relatedTarget);
    syncShelfHover();
  }

  editionCards.addEventListener('pointerover', previewCard);
  editionCards.addEventListener('pointerout', previewCard);
  editionCards.addEventListener('focusin', event => {
    cardFocus = event.target.matches(':focus-visible') ? cardLocale(event.target) : null;
    syncShelfHover();
  });
  editionCards.addEventListener('focusout', () => {
    cardFocus = null;
    syncShelfHover();
  });

  function renderIntro() {
    const content = edition.locales[saved.locale];
    query('#intro-title').textContent = saved.locale === 'zh' ? book.title : content.title;
    query('#intro-blurb').textContent = content.blurb;
    const earlier = pageIndex(saved.page);
    controls('resume')[0].hidden = earlier < 0 || earlier === 1;
  }

  function paintOpeningProgress(status) {
    openingProgress.max = status.total;
    openingProgress.value = status.completed;
    introProgress.dataset.step = status.step;
    setOpeningProgressVisible(phase === 'intro' && status.step !== 'ready');
    openingStatus.textContent = t(`opening-${status.step}`, { count: status.completed, total: status.total });
  }

  function setOpeningProgressVisible(visible) {
    introProgress.classList.toggle('is-idle', !visible);
    introProgress.setAttribute('aria-hidden', String(!visible));
  }

  function prepareIntroPage(index) {
    if (openingPreparation?.index === index) return openingPreparation.promise;
    const request = { index, status: { completed: 0, total: 3, step: 'characters' } };
    openingPreparation = request;
    paintOpeningProgress(request.status);
    request.promise = stage.prepareOpening(index, status => {
      if (openingPreparation !== request) return;
      request.status = status;
      paintOpeningProgress(status);
    }).then(ready => {
      if (!ready && openingPreparation === request) {
        openingPreparation = null;
        setOpeningProgressVisible(false);
      }
      return ready;
    }).catch(() => {
      if (openingPreparation === request) {
        openingPreparation = null;
        setOpeningProgressVisible(false);
      }
      return false;
    });
    return request.promise;
  }

  function localize() {
    main.classList.toggle('is-reduced', saved.reduced);
    main.classList.toggle('has-large-text', saved.textSize === 'large');
    audio.setMusicVolume(saved.musicVolume);
    audio.setNarrationRate(saved.narrationRate);
    document.documentElement.lang = saved.locale === 'zh' ? 'zh-CN' : saved.locale;
    document.title = (phase === 'shelf' ? t('bookcase') : titleOf(activeStory)) + ' · ' + t('brand');
    query('#shelf-title').textContent = t('bookcase');
    for (const item of main.querySelectorAll('[data-copy]')) item.textContent = t(item.dataset.copy);
    for (const item of main.querySelectorAll('[data-aria]')) item.setAttribute('aria-label', t(item.dataset.aria));
    query('#intro .room-eyebrow').textContent = t(({ jar:'history', race:'aesop', crow:'aesop' })[activeStory] ?? 'tale');
    main.dataset.story = activeStory;
    for (const tool of main.querySelectorAll('.room-tools button [data-copy]')) tool.parentNode.title = tool.textContent;
    const languageButton = controls('language')[0];
    query('#language-mark').textContent = languageMarks[saved.locale];
    languageButton.title = t('language') + ' · ' + edition.locales[saved.locale].label;
    languageButton.setAttribute('aria-label', languageButton.title);
    renderIntro();
    if (openingPreparation?.status) paintOpeningProgress(openingPreparation.status);
    renderCounters();
    const activeReader = profiles.getActive().name ?? t('readerDefault');
    const readersButton = controls('readers')[0];
    readersButton.title = activeReader;
    readersButton.setAttribute('aria-label', `${t('readers')} · ${activeReader}`);
    syncZoomControl();
    audioState(audio.getStatus());
    if (phase === 'reading') renderPage();
  }

  function updateFrame() {
    document.title = (phase === 'shelf' ? t('bookcase') : titleOf(activeStory)) + ' · ' + t('brand');
    main.dataset.phase = phase;
    setHidden(shelf, phase !== 'shelf' || !stage);
    shelf.classList.toggle('is-departing', phase === 'shelf' && busy);
    setHidden(intro, phase !== 'intro');
    setHidden(reading, phase !== 'reading');
    controls('cancel-transfer')[0].hidden = !takingBook || returningBook;
    if (phase !== 'shelf' || busy) shelfLabel.hidden = true;
    controls('zoom')[0].hidden = phase !== 'reading';
    controls('language')[0].disabled = busy || !stage;
    const stageNav = [['previous', current <= 0], ['next', current >= book.pages.length - 1], ['open', false], ['resume', false], ['close', false]];
    for (const [action, boundary] of stageNav) for (const control of controls(action)) control.disabled = busy || boundary;
    controls('mode-listen')[0].setAttribute('aria-pressed', String(saved.mode === 'listen'));
    controls('mode-self')[0].setAttribute('aria-pressed', String(saved.mode === 'self'));
    storyCard.classList.toggle('is-turning', busy && phase === 'reading');
    audioState(audio.getStatus());
  }

  function closeDetail() {
    clearTimeout(focusTimer);
    clearSceneWords();
    hideWordDetail();
    detailZoom = false;
    syncZoomControl();
    stage?.resetFocus();
    if (visibleCard) toggleCard();
  }

  async function preparePage(index, { autoplay = saved.mode === 'listen', startAt = 0, focus = false, settle = false } = {}) {
    current = index;
    saved.page = bookPosition(index).id;
    save();
    track = getPage();
    lastNarrationFocus = -Infinity;
    clearCue();
    renderPage({ focus, reveal: settle });
    updateFrame();
    configureSceneClock(autoplay || saved.mode === 'listen');
    cancelScheduledNarration();
    const loading = audio.setPage(track.file, { autoplay: autoplay && !settle, startAt });
    if (autoplay && settle && track.file) narrationTimer = setTimeout(() => {
      narrationTimer = undefined;
      if (!busy && phase === 'reading' && current === index && !dialog.open && !openingClassic) audio.resumeNarration();
    }, saved.reduced ? 0 : 900);
    return loading;
  }

  function configureSceneClock(narrated = saved.mode === 'listen') {
    sceneFollowsVoice = narrated;
    syncMotion();
    const event = narrated && sceneBeat(track);
    const end = track.cues?.at(-1)?.end;
    const second = track.text.indexOf('\n');
    const nextLine = second < 0 ? null : track.cues?.find(cue=>cue.from>second);
    stage?.setReadingTrack?.(narrated && end>3 && current>=1 && current<=6 ? {
      time: audio.getNarrationTime, end,
      sceneTime: woodlandClock(track, audio.getNarrationTime, () => sound('plop')),
      beat: event?.impact ? event.impact+.88 : Math.max(end*.37,Math.min(end*.61,nextLine?.start ?? end*.5)),
    } : null);
    stage?.setNarrationCue(event ? {
      ...event, time: audio.getNarrationTime,
      onImpact: () => sound(event.sound),
    } : null);
  }

  async function selectEdition(id) {
    if (busy || phase !== 'shelf' || !storyIds.includes(id)) return;
    audio.unlock();
    busy = true;
    takingBook = true;
    coverHover = cardHover = cardFocus = null;
    syncShelfHover();
    previewed = id;
    activateBook(id);
    current = 0;
    stage.setBook(id, pageIndex(saved.page));
    stage.setCollected(saved.pins);
    save();
    localize();
    updateFrame();
    sound('tap');
    try {
      openingPreparation = null;
      const transfer = stage.selectEdition(id);
      void prepareIntroPage(1);
      if (!await transfer) {
        openingPreparation = null;
        return;
      }
      phase = 'intro';
      if (openingPreparation) paintOpeningProgress(openingPreparation.status);
    } finally {
      takingBook = false;
      if (!returningBook) busy = false;
      updateFrame();
    }
    if (phase === 'intro') controls('open')[0].focus({ preventScroll: true });
  }

  async function cancelTransfer() {
    if (!takingBook || returningBook) return;
    returningBook = true;
    openingPreparation = null;
    setOpeningProgressVisible(false);
    updateFrame();
    try { await stage.close({ reduced: saved.reduced }); }
    finally {
      returningBook = false;
      busy = false;
      updateFrame();
    }
    query(`[data-edition="${previewed}"]`)?.focus({ preventScroll: true });
  }

  async function openBook(target = 1) {
    if (busy || phase !== 'intro') return;
    if (!book.pages[target]) target = 1;
    audio.unlock();
    busy = true;
    updateFrame();
    try {
      await prepareIntroPage(target);
      intro.classList.add('is-opening');
      sound('paper');
      if (!await stage.open(target, { reduced: saved.reduced })) return;
      // The introduction presents the cover and blurb. Natural playback starts on page 1.
      const cover = book.pages[0].id;
      if (target > 0 && !saved.read.includes(cover)) {
        saved.read.push(cover);
        save();
        renderCounters();
      }
      phase = 'reading';
      openingPreparation = null;
    } finally {
      intro.classList.remove('is-opening');
      busy = false;
      updateFrame();
    }
    await preparePage(target, { focus: true, settle: true });
  }

  const validTurn = target => Number.isInteger(target) && target >= 0 && target < book.pages.length && target !== current;

  function startTurn() {
    const prior = { playing: narrationPending(), advance: autoTimer !== undefined };
    stopTimers();
    stopClip();
    closeDetail();
    audio.pauseNarration();
    busy = true;
    updateFrame();
    return prior;
  }

  function restoreReading(playing, advance) {
    if (openingClassic || dialog.open || phase !== 'reading') return;
    if (!selfReady) armSelfDone();
    if (playing) audio.resumeNarration();
    else if (advance && audio.getStatus().narration === 'ended') scheduleAutoTurn();
  }

  async function turnTo(target) {
    if (busy || phase !== 'reading' || !validTurn(target)) return;
    audio.unlock();
    const from = current;
    const prior = startTurn();
    try {
      if (!saved.reduced) sound('paper');
      if (!await stage.turn(from, target, { reduced: saved.reduced })) {
        restoreReading(prior.playing, prior.advance);
        return;
      }
    } finally {
      busy = false;
      updateFrame();
    }
    await preparePage(target, { focus: true, settle: true });
  }

  function beginDrag(direction) {
    if (busy || phase !== 'reading' || (direction < 0 && current <= 0) || !validTurn(current + direction)) return false;
    drag = { from: current, target: current + direction, position: 0, prior: startTurn() };
    return true;
  }

  function scrubDrag(progress) {
    if (!drag) return;
    drag.position = progress;
    if (!saved.reduced) stage.scrub(drag.from, drag.target, progress);
  }

  async function endDrag(commit) {
    const active = drag;
    if (!active) return;
    drag = undefined;
    const { from, target, position, prior } = active;
    if (commit) audio.unlock();
    try {
      if (commit && !saved.reduced) sound('paper');
      if (!await stage.settle(from, target, position, commit, { reduced: saved.reduced })) {
        restoreReading(prior.playing, prior.advance);
        return;
      }
    } finally {
      busy = false;
      updateFrame();
    }
    if (commit) await preparePage(target, { focus: true, settle: true });
    else restoreReading(prior.playing, prior.advance);
  }

  async function closeBook() {
    if (busy || phase === 'shelf') return;
    openingPreparation = null;
    setOpeningProgressVisible(false);
    busy = true;
    stopTimers();
    stopClip();
    closeDetail();
    audio.stopNarration();
    clearCue();
    updateFrame();
    try {
      if (!saved.reduced) sound('paper');
      if (!await stage.close({ reduced: saved.reduced })) return;
      phase = 'shelf';
    } finally {
      busy = false;
      updateFrame();
    }
    query(`[data-edition="${previewed}"]`)?.focus({ preventScroll: true });
  }

  async function switchReader(id) {
    if (busy || id === profiles.getActive().id) return;
    panelResume = false;
    dialog.close();
    if (phase !== 'shelf') await closeBook();
    if (phase !== 'shelf') return;
    const progress = profiles.switch(id);
    if (!progress) return;
    ({ activeStory, records, preferences } = readShelf(progress, storyIds));
    activateBook(activeStory);
    previewed = activeStory;
    const resumePage = pageIndex(saved.page);
    current = Math.max(0, resumePage);
    stage.setReducedMotion(saved.reduced);
    stage.setBook(activeStory, pageIndex(saved.page));
    stage.updateTitles(shelfTitles());
    stage.setCollected(saved.pins);
    stage.setResumePage(resumePage);
    stage.browseEdition(previewed);
    localize();
    updateFrame();
    controls('readers')[0].focus({ preventScroll: true });
    report(t('readerSelected', { name: profiles.getActive().name ?? t('readerDefault') }));
  }

  function browse(direction) {
    const id = storyIds[storyIds.indexOf(previewed) + direction];
    if (id) browseTo(id);
  }

  function browseTo(id) {
    if (busy || phase !== 'shelf' || !stage || !storyIds.includes(id)) return;
    previewed = id;
    renderEditions();
    stage.browseEdition(previewed);
  }

  function turnNearby(direction) {
    if (direction < 0 && current <= 0) return;
    return turnTo(current + direction);
  }

  async function changeLanguage(locale, autoplay = !dialog.open && saved.mode === 'listen') {
    if (!localeIds.includes(locale) || locale === saved.locale || busy) return;
    stopTimers();
    stopClip();
    audio.stopNarration();
    clearCue();
    clearSceneWords();
    hideWordDetail();
    if (saved.learningLocale === locale) saved.learningLocale = saved.locale;
    saved.locale = locale;

    save();
    localize();
    stage.updateTitles(shelfTitles());
    if (dialog.open) {
      renderPanel('settings');
      query('#language')?.focus({ preventScroll: true });
    }
    if (phase === 'reading') await preparePage(current, { autoplay });
  }

  function renderLanguageMenu() {
    const trigger = controls('language')[0];
    trigger.setAttribute('aria-expanded', 'true');
    const list = element('div', 'room-language-list');
    const buttons = localeIds.map(id => {
      const button = element('button');
      button.type = 'button';
      button.lang = id === 'zh' ? 'zh-CN' : id;
      button.dataset.storyLanguage = id;
      button.setAttribute('aria-pressed', String(id === saved.locale));
      const mark = element('span', 'room-language-mark', languageMarks[id]);
      mark.setAttribute('aria-hidden', 'true');
      button.append(mark, edition.locales[id].label);
      button.addEventListener('click', () => {
        dialog.close();
        if (id === saved.locale) return;
        // Transfer playback intent to the new recording. Dismissing the
        // menu without changing languages uses the normal dialog resume.
        const play = panelResume;
        panelResume = panelAdvance = false;
        if (play) audio.unlock();
        void execute(() => changeLanguage(id, play));
      });
      return button;
    });
    list.append(...buttons);
    list.addEventListener('keydown', event => {
      const at = buttons.indexOf(event.target);
      if (at < 0) return;
      const next = { ArrowUp: at - 1, ArrowDown: at + 1, Home: 0, End: buttons.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      buttons[(next + buttons.length) % buttons.length].focus();
    });
    dialogBody.replaceChildren(list);
    buttons[localeIds.indexOf(saved.locale)].focus();
    panelDispose = () => trigger.setAttribute('aria-expanded', 'false');
  }

  function toggleCard() {
    storyCard.scrollTop = 0;
    visibleCard = !visibleCard;
    storyCard.classList.toggle('is-expanded', visibleCard);
    query('#page-script').classList.toggle('is-expanded', visibleCard);
    controls('card')[0].setAttribute('aria-pressed', String(visibleCard));
    positionWordDetail();
  }

  function syncZoomControl() {
    const zoom = controls('zoom')[0];
    const label = t(detailZoom ? 'zoomOut' : 'zoom');
    zoom.setAttribute('aria-pressed', String(detailZoom));
    zoom.title = label;
    query('#zoom-label').textContent = label;
  }

  function toggleZoom() {
    if (phase !== 'reading' || busy) return;
    clearTimeout(focusTimer);
    detailZoom = !detailZoom;
    syncZoomControl();
    if (detailZoom) stage.zoom();
    else stage.resetFocus();
  }

  function focusOn(key) {
    clearTimeout(focusTimer);
    void stage?.focus(key, { close: detailZoom });
    focusTimer = setTimeout(() => {
      if (!busy && phase === 'reading' && !detailZoom) stage.resetFocus();
    }, 2350);
  }

  function animatePin(id, point) {
    const target = query('#room-counters span:last-child');
    if (saved.reduced || !point || !target) return;
    const badge = souvenirCanvas(id);
    badge.className = 'room-flying-pin';
    badge.setAttribute('aria-hidden', 'true');
    badge.style.left = `${point.x}px`;
    badge.style.top = `${point.y}px`;
    const box = target.getBoundingClientRect();
    const dx = box.x + box.width / 2 - point.x;
    const dy = box.y + box.height / 2 - point.y;
    document.body.append(badge);
    badge.animate([
      { transform: 'translate(-50%, -50%) scale(.30)', opacity: .65 },
      { transform: 'translate(-50%, -105%) rotate(-10deg) scale(1.10)', opacity: 1, offset: .31 },
      { transform: `translate(calc(${dx}px - 50%), calc(${dy}px - 50%)) rotate(12deg) scale(.28)`, opacity: .72 },
    ], { duration: 690, easing: 'cubic-bezier(.27,.65,.22,1)', fill: 'forwards' }).finished.then(() => {
      badge.remove();
      if (target.isConnected) burstFrom(target, saved.reduced);
    }, () => badge.remove());
  }

  function hit(key, point) {
    if (phase === 'shelf' && !busy && !dialog.open && /^(souvenir|ornament)-/.test(key)) {
      const pin = edition.pins.find(item => item.id === key.slice(9));
      const name = pin?.label[saved.locale] ?? t(key === 'ornament-lamp' && typeof point?.active === 'boolean'
        ? point.active ? 'lampOn' : 'lampOff' : key);
      sound('tap');
      report(name);
      if (point) {
        tooltip.hidden = true;
        shelfLabelKey = key;
        shelfLabel.textContent = name;
        shelfLabel.style.left = `${Math.min(innerWidth - 70, Math.max(70, point.x))}px`;
        shelfLabel.style.top = `${Math.max(95, point.y - 38)}px`;
        shelfLabel.hidden = false;
        burstFrom(shelfLabel, saved.reduced);
        clearTimeout(shelfLabelTimer);
        shelfLabelTimer = setTimeout(() => { shelfLabel.hidden = true; }, 1200);
      }
      return;
    }
    if (busy || phase !== 'reading' || dialog.open) return;
    if (key === 'background') { closeDetail(); return; }
    if (key === 'lampOn' || key === 'lampOff') {
      sound('tap');
      report(t(key), true);
      return;
    }
    if (key.startsWith('pin-')) {
      const id = key.slice(4);
      const pin = edition.pins.find(item => item.id === id);
      if (!pin || saved.pins.includes(id)) return;
      saved.pins.push(id);
      save();
      stage.setCollected(saved.pins);
      renderCounters();
      sound('reward');
      animatePin(id, point);
      report(t('collected', { name: pin.label[saved.locale] }), true);
      return;
    }
    focusOn(key);
    sound('tap');
    const vocab = edition.vocab.find(entry => entry.target === key && entry.id !== 'luck');
    const label = vocab?.labels[saved.locale].word ?? t(key);
    discover(key);
    report(label, !showSceneWord(key, label, 1570));
    if (vocab) {
      void playClip(vocab.labels[saved.locale].audio, { resume: true, onStart: () => markHeard(vocab.id) });
    } else {
      const cue = cueButtons.find(item => item.target === key && !item.button.classList.contains('is-keyword'));
      if (cue) void playClip(track.file, { start: cue.timing.start, end: cue.timing.end, resume: true });
    }
  }

  function hover(key, x, y) {
    if (key && key !== shelfLabelKey) shelfLabel.hidden = true;
    tooltip.hidden = !key || busy || dialog.open || (!shelfLabel.hidden && key === shelfLabelKey);
    if (tooltip.hidden) return;
    const souvenir = key.startsWith('souvenir-') && edition.pins.find(item => item.id === key.slice(9));
    tooltip.textContent = souvenir ? souvenir.label[saved.locale] : key.startsWith('pin-') ? t('collectHint') : targetName(key);
    tooltip.style.left = `${Math.min(innerWidth - 70, Math.max(70, x))}px`;
    tooltip.style.top = `${Math.max(106, y - 14)}px`;
  }

  function readMode(mode) {
    if (busy || saved.mode === mode) return;
    stopTimers();
    stopClip();
    saved.mode = mode;
    save();
    updateFrame();
    armSelfDone();
    configureSceneClock();
    audio.unlock();
    if (mode === 'self') audio.pauseNarration();
    else if (audio.getStatus().narration === 'ended') audio.replayNarration();
    else audio.resumeNarration();
  }

  function jumpFromPanel(index) {
    if (index === current) { dialog.close(); return; }
    panelResume = false;
    dialog.close();
    void execute(() => turnTo(index));
  }

  async function openFromCollection(index, id) {
    if (activeStory === id && phase === 'reading') { jumpFromPanel(index); return; }
    panelResume = false;
    dialog.close();
    if (id !== activeStory && phase !== 'shelf') await closeBook();
    if (phase === 'shelf') await selectEdition(id);
    if (phase === 'intro') await openBook(index);
  }

  function collectionAchievements(book, edition, saved) {
    const readStory = book.pages.every(page => page.type === 'cover' || saved.read.includes(page.id));
    return [
      { name: 'achievementFirst', goal: 'achievementFirstGoal', earned: saved.pins.length > 0 },
      { name: 'achievementPins', goal: 'achievementPinsGoal', earned: saved.pins.length === edition.pins.length },
      { name: 'achievementStory', goal: 'achievementStoryGoal', earned: readStory },
      { name: 'achievementQuiz', goal: 'achievementQuizGoal', earned: saved.quizSolved.length === edition.quiz.length },
    ];
  }

  function renderPhrasebook(locale = saved.locale) {
    const target = learningLocale();
    const languages = target ? [
      { id: saved.locale, label: t('learningStory') },
      { id: target, label: edition.locales[target].label },
    ] : [];
    const heard = locale === saved.locale ? saved.heard
      : edition.vocab.filter(entry => saved.learned.includes(`${locale}:${entry.id}`)).map(entry => entry.id);
    renderWords(dialogBody, {
      entries: edition.vocab, pages: book.pages.map((_, index) => getPage(index)), currentPageId: bookPosition(current).id,
      t, locale, storyLocale: saved.locale, heard, resolveAsset: resolveBookAsset, languages,
      onLanguage: id => {
        if (id === locale) return;
        stopClip();
        renderPhrasebook(id);
        dialogBody.querySelector(`[data-vocab-language="${id}"]`)?.focus({ preventScroll: true });
      },
      onPage: phase === 'reading' ? jumpFromPanel : undefined,
      onWord: (entry, onStart) => {
        audio.unlock();
        sound('tap');
        return playClip(entry.labels[locale].audio, { onStart: () => {
          markHeard(entry.id, locale);
          onStart();
        } });
      },
    });
  }

  function renderReadingReview() {
    const pages = book.pages.flatMap((page, index) => {
      if (page.type !== 'story') return [];
      const targets = discoveriesFor(page);
      return [{
        index, image: page.image, title: getPage(index).title, read: saved.read.includes(page.id), total: targets.length,
        count: targets.filter(target => saved.discoveries.includes(discoveryId(page, target))).length,
      }];
    });
    renderReview(dialogBody, {
      t, pages, resolveAsset: resolveBookAsset, onPage: jumpFromPanel, onWords: () => changePanel('words'), onQuiz: () => changePanel('quiz'),
      stats: [
        [`${saved.read.length} / ${book.pages.length}`, t('stars')],
        ...(validDiscoveries.size ? [[`${saved.discoveries.length} / ${validDiscoveries.size}`, t('reviewDiscoveries')]] : []),
        [`${saved.heard.length} / ${edition.vocab.length}`, t('reviewWords')],
        [`${saved.pins.length} / ${edition.pins.length}`, t('souvenirs')],
        [`${saved.best} / ${edition.quiz.length}`, t('best')],
      ],
    });
  }

  function changePanel(name) {
    panelDispose?.();
    panelDispose = undefined;
    stopClip();
    renderPanel(name);
    const title = query('#dialog-title');
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }

  function showPanel(name) {
    if (!stage || busy || dialog.open) return;
    panelResume = narrationPending();
    panelAdvance = autoTimer !== undefined;
    stopTimers();
    stopClip();
    audio.pauseNarration();
    dialog.showModal();
    syncMotion();
    renderPanel(name);
  }

  function renderPanel(name) {
    dialogBody.scrollTop = 0;
    dialog.scrollTop = 0;
    query('#dialog-title').textContent = t(name);
    switch (name) {
      case 'language':
        renderLanguageMenu();
        break;
      case 'words':
        renderPhrasebook();
        break;
      case 'chapters':
        renderChapters(dialogBody, {
          pages: book.pages.map((_, index) => getPage(index)), current, read: saved.read,
          t, locale: saved.locale, resolveAsset: resolveBookAsset, onPage: jumpFromPanel,
        });
        break;
      case 'review':
        renderReadingReview();
        break;
      case 'collection': {
        const picker = element('div', 'room-collection-picker');
        const content = element('div');
        content.id = 'collection-content';
        const select = id => {
          const chosen = editions[id];
          const locale = saved.locale;
          for (const button of picker.children) button.setAttribute('aria-pressed', String(button.dataset.book === id));
          renderCollection(content, {
            book: books[id], title: titleOf(id), pins: chosen.pins, locale, quiz: chosen.quiz, t, saved: records[id],
            achievements: collectionAchievements(books[id], chosen, records[id]),
            getPageTitle: index => {
              const page = books[id].pages[index];
              return chosen.locales[locale].pages[page.id]?.title ?? page.title;
            },
            resolveAsset: resolveBookAsset, onOpen: index => void execute(() => openFromCollection(index, id)),
          });
        };
        for (const id of storyIds) {
          const button = element('button', '', titleOf(id));
          button.type = 'button';
          button.dataset.book = id;
          button.addEventListener('click', () => select(id));
          picker.append(button);
        }
        dialogBody.replaceChildren(picker, content);
        select(phase === 'shelf' ? previewed : activeStory);
        break;
      }
      case 'readers':
        renderReaders(dialogBody, { profiles, t, onSelect: id => void execute(() => switchReader(id)) });
        break;
      case 'settings':
        renderSettings(dialogBody, {
          classicTitle: books.stump.title, storyLocale: saved.locale, locales: edition.locales, onStoryLocale: locale => void execute(() => changeLanguage(locale)),
          saved, t, showClassic: () => showClassic(), showEditor: () => showClassic(true),
          learningLanguages: localeIds.map(id => ({ id, label: edition.locales[id].label })),
          onSetting(key, value) {
            saved[key] = value;
            save();
            if (key === 'reduced') {
              main.classList.toggle('is-reduced', value);
              stage.setReducedMotion(value);
            }
            if (key === 'narrationRate') audio.setNarrationRate(value);
            if (key === 'musicVolume') audio.setMusicVolume(value);
            if (key === 'textSize') main.classList.toggle('has-large-text', value === 'large');
            if (key === 'learningLocale' && phase === 'reading') renderPage();
          },
        });
        addDisplaySetting();
        break;
      case 'quiz':
        panelDispose = createQuiz(dialogBody, {
          questions: edition.quiz, positive: edition.quizCorrectAudio, locale: saved.locale, t, resolveAsset: resolveSceneAsset,
          stopAudio: stopClip, playAudio: (file, opts) => playClip(file, { ...opts, rate: saved.narrationRate }), onScore: score => { saved.best = Math.max(saved.best, score); save(); renderCounters(); },
          onAnswer: (id, correct) => {
            if (!correct || saved.quizSolved.includes(id)) return;
            saved.quizSolved.push(id);
            save();
            renderCounters();
          },
          sound, reduced: () => saved.reduced, onClose: () => dialog.close(), onReview: () => changePanel('review'),
        });
        break;
    }
  }

  function addDisplaySetting() {
    const label = element('label', 'room-display-setting', t('display'));
    const select = element('select');
    select.id = 'room-display';
    for (const option of ['paper', 'illustrated']) {
      const choice = element('option', '', t(option));
      choice.value = option;
      choice.selected = illustrated === (option === 'illustrated');
      select.append(choice);
    }
    select.addEventListener('change', () => void execute(() => changeDisplay(select.value === 'illustrated')));
    label.append(select);
    dialogBody.querySelector('.room-narration-rate')?.after(label);
  }

  async function showClassic(edit = false) {
    if (openingClassic) return;
    if (!embedded) {
      location.href = edit ? './classic.html?edit=1' : './classic.html';
      return;
    }
    openingClassic = true;
    const returnButton = document.querySelector('#classic-return');
    const editButton = document.querySelector('#classic-edit');
    const root = document.querySelector('#classic-reader');
    const editor = document.querySelector('#classic-editor');
    if (dialog.open) dialog.close();
    stopTimers();
    stopClip();
    audio.pause();
    stage?.dispose();
    main.hidden = true;
    document.body.classList.add('has-classic');
    document.querySelector('#classic-section').hidden = false;
    returnButton.textContent = t('immersive');
    editButton.textContent = t('editing');
    returnButton.addEventListener('click', () => location.reload());
    const { mountReader } = await import('./reader.js');
    const reader = mountReader(root, { book: store.getBook(), resolveAsset: resolveBookAsset });
    let view;
    async function toggle() {
      if (view) { view.requestClose(); return; }
      const { mountEditor } = await import('./editor.js');
      reader.setActive(false);
      root.hidden = true;
      editor.hidden = false;
      view = mountEditor(editor, store, { onClose() {
        view?.();
        view = undefined;
        editor.hidden = true;
        root.hidden = false;
        reader.setBook(store.getBook(), resolveBookAsset);
        reader.setActive(true);
      } });
    }
    editButton.addEventListener('click', toggle);
    if (edit) await toggle();
  }

  function onDialogBackdrop(event) {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom;
  }
  dialog.addEventListener('pointerdown', event => { backdropDown = onDialogBackdrop(event); });
  dialog.addEventListener('pointercancel', () => { backdropDown = false; });
  dialog.addEventListener('click', event => {
    if (backdropDown && onDialogBackdrop(event)) dialog.close();
    backdropDown = false;
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    syncMotion();
    backdropDown = false;
    panelDispose?.();
    panelDispose = undefined;
    stopClip();
    if (rebuilding) return;
    if (!busy) restoreReading(panelResume, panelAdvance);
    panelResume = panelAdvance = false;
  });


  function toggleNarration() {
    cancelAutoTurn();
    cancelScheduledNarration();
    stopClip();
    audio.unlock();
    const status = audio.getStatus().narration;
    if (status === 'ended' || (!sceneFollowsVoice && status !== 'playing')) {
      configureSceneClock(true);
    }
    audio.toggleNarration();
  }

  const actionMap = {
    'browse-next': () => browse(1), 'browse-prev': () => browse(-1),
    open: () => openBook(), resume: () => openBook(pageIndex(saved.page)),
    next: () => turnNearby(1), previous: () => turnNearby(-1),
    close: closeBook, again: () => turnTo(1),
    narrate: toggleNarration,
    music: () => audio.toggleMusic(), zoom: toggleZoom, card: toggleCard,
    'mode-listen': () => readMode('listen'), 'mode-self': () => readMode('self'),
    language: () => showPanel('language'),
    words: () => showPanel('words'), settings: () => showPanel('settings'), readers: () => showPanel('readers'),
    chapters: () => showPanel('chapters'), bookmark: () => showPanel('chapters'), review: () => showPanel('review'),
    collection: () => showPanel('collection'), quiz: () => showPanel('quiz'),
    done: () => { if (selfReady && saved.mode === 'self') markRead(); },
    'cancel-transfer': cancelTransfer, dismiss: () => dialog.close(), classic: () => showClassic(),
  };
  async function execute(action) {
    try { await action(); }
    catch (error) {
      console.error(error);
      report(t('loadFail'), true);
    }
  }
  main.addEventListener('click', event => {
    const control = event.target.closest('[data-action], [data-edition], [data-go]');
    if (!control) {
      if (phase === 'reading' && !busy && storyCard.contains(event.target) && !event.target.closest('button, a')) toggleCard();
      return;
    }
    if (control.dataset.edition) { void execute(() => selectEdition(control.dataset.edition)); return; }
    if (control.dataset.go !== undefined) { void execute(() => turnTo(Number(control.dataset.go))); return; }
    const action = actionMap[control.dataset.action];
    if (!action || (!stage && control.dataset.action !== 'classic')) return;
    event.preventDefault();
    if (busy && !['music', 'classic', 'cancel-transfer'].includes(control.dataset.action)) return;
    void execute(action);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && takingBook && !returningBook) {
      event.preventDefault();
      void execute(cancelTransfer);
      return;
    }
    if (!stage || dialog.open || main.hidden || busy || event.altKey || event.metaKey || event.ctrlKey || event.target.closest('select, textarea, input')) return;
    const direction = ['ArrowLeft', 'PageUp'].includes(event.key) ? -1 : ['ArrowRight', 'PageDown'].includes(event.key) ? 1 : 0;
    if (direction && (phase === 'shelf' || phase === 'reading')) {
      event.preventDefault();
      if (phase === 'shelf') browse(direction);
      else void execute(() => turnNearby(direction));
    } else if (phase === 'shelf' && event.key === 'Enter' && !event.target.closest('button,a')) {
      event.preventDefault();
      void execute(() => selectEdition(previewed));
    } else if (phase === 'reading' && event.key === 'Home') {
      event.preventDefault();
      void execute(() => turnTo(1));
    } else if (phase === 'reading' && /^[rml]$/i.test(event.key)) {
      const shortcut = { r: 'narrate', m: 'music', l: 'zoom' }[event.key.toLowerCase()];
      void execute(actionMap[shortcut]);
    } else if (phase === 'intro' && ['Enter', ' '].includes(event.key) && !event.target.closest('button, a')) {
      event.preventDefault();
      void execute(() => openBook());
    } else if (event.key === 'Escape' && phase === 'reading') {
      if (!wordDetail.hidden) dismissWordDetail();
      else closeDetail();
    }
    else if (event.key === 'Escape' && phase === 'intro') void execute(closeBook);
  });
  document.addEventListener('pointerdown', event => {
    if (!wordDetail.hidden && !wordDetail.contains(event.target) && !event.target.closest('.room-word, .room-learning-word')) hideWordDetail();
  });
  addEventListener('resize', positionWordDetail);
  storyCard.addEventListener('scroll', positionWordDetail, { passive: true });
  const canvas = query('#room-canvas');
  canvas.addEventListener('wheel', event => {
    if (!stage || phase !== 'shelf' || busy) return;
    event.preventDefault();
    const now = performance.now();
    if (now - (canvas.wheelTime ?? -300) < 220) return;
    canvas.wheelTime = now;
    browse((event.deltaX || event.deltaY) > 0 ? 1 : -1);
  }, { passive: false });
  localize();
  updateFrame();
  audio.setMusic(book.music);
  function stageOptions() {
    return {
      editions, getLocale: () => saved.locale, targetsFor: discoveriesFor,
      book: books.stump, books, titles: shelfTitles(), resolveAsset: resolveBookAsset, resolveSceneAsset,
      resumePage: pageIndex(saved.page),
      useAlternateCover: books.stump.pages[0].image === seed.pages[0].image && !store.getMediaSizes().has(seed.pages[0].image),
      onPickEdition: id => void execute(() => selectEdition(id)),
      onShelfHover: locale => {
        coverHover = locale;
        syncShelfHover();
      },
      onBrowseShelf: browse, onTurnEdge: direction => void execute(() => turnNearby(direction)), onHover: hover,
      onHit: hit, onDragBegin: beginDrag, onDragProgress: scrubDrag,
      onDragEnd: commit => void execute(() => endDrag(commit)),
      onUnavailable: () => {
        if (!openingClassic && !illustrated) void execute(() => changeDisplay(true, true));
      },
    };
  }

  // Rebuild only the renderer. The active book, reader, page and sound channel stay alive.
  async function changeDisplay(flat, failure = false) {
    if (rebuilding || openingClassic || (stage && illustrated === flat && !failure)) return;
    rebuilding = busy = true;
    const shouldResume = !dialog.open && narrationPending();
    const shouldAdvance = autoTimer !== undefined;
    const controlsToLock = [...dialog.querySelectorAll('select, input, button')].filter(control => !control.disabled);
    controlsToLock.forEach(control => { control.disabled = true; });
    const previous = stage;
    const fromIntro = phase === 'intro';
    const fromPage = phase === 'reading';
    const loading = query('#room-loading');
    try {
      if (previous) {
        stopTimers();
        stopClip();
        audio.pauseNarration();
        closeDetail();
        stage = null;
        openingPreparation = drag = null;
        previous.dispose();
        tooltip.hidden = true;
      }
      updateFrame();
      loading.hidden = false;
      if (!flat) {
        try {
          stage = await createImmersiveStage(canvas, stageOptions());
        } catch (error) {
          console.warn('3D display unavailable', error);
          flat = true;
          failure = true;
        }
      }
      if (flat) stage = await createIllustratedStage(canvas, stageOptions());
      illustrated = flat;
      stage.setReducedMotion(saved.reduced || !!previous);
      stage.setBook(activeStory, pageIndex(saved.page));
      stage.updateTitles(shelfTitles());
      stage.setCollected(saved.pins);
      stage.setShelfProgress(shelfProgress());
      stage.browseEdition(previewed);
      stage.setShelfHover(shelfHover);
      if (fromPage || fromIntro) {
        await stage.selectEdition(activeStory);
        if (fromPage) {
          await stage.open(current, {reduced:true});
          configureSceneClock(sceneFollowsVoice);
          renderPageExploration(getPage());
        }
      }
      stage.setReducedMotion(saved.reduced);
      if (previous && !failure) {
        try { localStorage.setItem(displayKey, flat ? 'illustrated' : 'paper'); } catch { /* Private session. */ }
      }
      if (failure) report(t('fallback'), true);
      loading.hidden = true;
      if (query('#room-display')) query('#room-display').value = illustrated ? 'illustrated' : 'paper';
    } finally {
      controlsToLock.forEach(control => { control.disabled = false; });
      rebuilding = busy = false;
      updateFrame();
      if (phase === 'reading' && !dialog.open && !openingClassic) {
        restoreReading(shouldResume || panelResume, shouldAdvance || panelAdvance);
        panelResume = panelAdvance = false;
      }
    }
  }
  await changeDisplay(illustrated);
}

launch().catch(error => {
  console.error(error);
  query('#room-loading-text').textContent = '书房暂时打不开，请刷新或打开普通绘本。';
  query('.room-loader').hidden = true;
});
