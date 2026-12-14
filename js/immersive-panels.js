import { souvenirCanvas } from './souvenir-badge.js';
import { NARRATION_RATES } from './audio.js';

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function control(text, action, className) {
  const button = element('button', className, text);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

export function burstFrom(node, reduced) {
  if (reduced || !node) return;
  const bounds = node.getBoundingClientRect();
  const layer = element('div', 'room-burst');
  layer.setAttribute('aria-hidden', 'true');
  layer.style.left = `${bounds.x + bounds.width / 2}px`;
  layer.style.top = `${bounds.y + bounds.height / 2}px`;
  for (let i = 0; i < 18; i++) {
    const piece = element('i');
    const angle = (i / 18) * Math.PI * 2;
    const distance = 30 + ((i * 23) % 75);
    piece.style.setProperty('--burst-x', `${Math.cos(angle) * distance}px`);
    piece.style.setProperty('--burst-y', `${Math.sin(angle) * distance - 12}px`);
    piece.style.setProperty('--burst-hue', ['#995033', '#d7a842', '#688458', '#e6cb87'][i % 4]);
    piece.style.setProperty('--burst-delay', `${i % 4 * 15}ms`);
    layer.append(piece);
  }
  (node.closest('dialog[open]') ?? document.body).append(layer);
  setTimeout(() => layer.remove(), 1000);
}

function speaker() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', 'M3 9H7L12 5V19L7 15H3Z M16 8Q20 12 16 16 M19 5Q26 12 19 19');
  svg.append(path);
  return svg;
}

// Framing on the built-in illustrations. The original cover shows the
// whole rabbit, and the preceding scene illustrates the farmer’s lucky find.
const wordCrops = {
  stump: [.74, .64, 2], hoe: [.35, .61, 2], seedling: [.72, .78, 3],
  rabbit: [.23, .68, 2.15, 'media/cover.webp'], ridge: [.67, .37, 2.35],
  weeds: [.28, .68, 2.25], rice: [.29, .34, 2.65], luck: [.42, .38, 1.55, 'media/luck.webp'],
  'boat-boat': [.59, .58, 1], 'boat-guest': [.45, .45, 1.45],
  'boat-fish': [.68, .83, 2.05, 'immersive/materials/boat5.webp'], 'boat-mark': [.54, .8, 2.6],
  'jar-guang': [.55, .56, 1.28], 'jar-butterfly': [.806, .26, 3.75],
  'jar-kid': [.612, .474, 1.56], 'jar-jar': [.82, .71, 1.42],
  'jar-stone': [.70, .91, 3.32], 'jar-water': [.57, .78, 2.15],
  'race-rabbit': [.31, .5, 1.07], 'race-turtle': [.69, .72, 1.63],
  'race-start': [.08, .41, 1.68, 'immersive/materials/race1.webp'],
  'race-tree': [.21, .25, 1.8], 'race-finish': [.54, .62, 1.19],
  'crow-crow': [.3, .4, 1.15], 'crow-sun': [.84, .14, 2.55], 'crow-bottle': [.72, .59, 1.26],
  'crow-water': [.66, .68, 2.25, 'immersive/materials/crow6.webp'],
  'crow-beak': [.53, .54, 2.25], 'crow-stone': [.56, .79, 2.12],
};

export function groupWords(pages, entries) {
  const groups = pages.map((page, index) => ({ page, index, entries: [] }));
  const byId = new Map(groups.map(group => [group.page.id, group]));
  const other = { page: null, index: -1, entries: [] };
  for (const entry of entries) (byId.get(entry.pageId) ?? other).entries.push(entry);
  return [...groups, other].filter(group => group.entries.length);
}

export function vocabularyIllustration(page, entry, resolveAsset) {
  const art = element('span', 'room-vocab-art');
  art.setAttribute('aria-hidden', 'true');
  const image = element('img');
  image.alt = '';
  image.decoding = 'async';
  const original = page.image === `media/${page.id}.webp` || page.image === `immersive/materials/${page.id}.webp`;
  const [x, y, magnification, scene] = original && wordCrops[entry.id] ? wordCrops[entry.id] : [.5, .5, 1];
  image.addEventListener('load', () => {
    const { naturalWidth: width, naturalHeight: height } = image;
    const side = Math.min(width, height) / magnification;
    const left = Math.min(width - side, Math.max(0, width * x - side / 2));
    const top = Math.min(height - side, Math.max(0, height * y - side / 2));
    image.style.width = `${width / side * 100}%`;
    image.style.height = `${height / side * 100}%`;
    image.style.left = `${-left / side * 100}%`;
    image.style.top = `${-top / side * 100}%`;
    art.append(image);
  }, { once: true });
  image.addEventListener('error', () => art.remove(), { once: true });
  Promise.resolve().then(() => resolveAsset(scene ?? page.image)).then(url => {
    if (url) image.src = url;
    else art.remove();
  }).catch(() => art.remove());
  return art;
}

export function renderWords(root, { entries, pages, currentPageId, locale, storyLocale = locale, t, heard, resolveAsset, onPage, onWord, languages = [], onLanguage }) {
  if (!entries.length) {
    root.replaceChildren(element('p', '', t('noWords')));
    return;
  }
  const known = new Set(heard);
  const phrasebook = element('div', 'room-phrasebook');
  const header = element('div', 'room-vocab-header');
  const summary = element('p', 'room-vocab-summary');
  const meter = element('progress', 'room-vocab-meter');
  meter.max = entries.length;
  const tip = element('p', 'room-vocab-tip', {
    zh: '点词卡，听读音。', en: 'Tap a card to hear the word.',
    fr: 'Touche une carte pour écouter le mot.', es: 'Toca una tarjeta para oír la palabra.',
    ja: 'カードを押して、ことばを聞こう。',
  }[storyLocale]);
  const status = element('p', 'room-vocab-status');
  status.setAttribute('role', 'status');
  const groups = element('div', 'room-vocab-groups');
  let activeButton;
  let playback = 0;
  let ordinal = 0;

  function progress() {
    const count = entries.filter(entry => known.has(entry.id)).length;
    summary.textContent = t('wordsHeard', { count, total: entries.length });
    meter.value = count;
    meter.setAttribute('aria-label', summary.textContent);
  }

  function wordCard(entry, page) {
    const item = entry.labels[locale];
    const id = `room-phrasebook-${ordinal++}`;
    const text = element('span', 'room-vocab-text');
    const word = element('strong', '', item.word);
    word.lang = locale;
    const pronunciation = item.pronunciation && element('small', 'room-vocab-pronunciation', item.pronunciation);
    const native = entry.labels[storyLocale];
    const gloss = element('small', 'room-vocab-gloss', locale === storyLocale ? item.gloss : `${native.word} · ${native.gloss}`);
    gloss.id = `${id}-gloss`;
    if (pronunciation) {
      pronunciation.id = `${id}-pronunciation`;
      pronunciation.lang = locale === 'zh' ? 'zh-Latn' : locale;
    }
    text.append(word, ...[pronunciation, gloss].filter(Boolean));
    const replay = element('span', 'room-vocab-play');
    replay.append(speaker());
    replay.setAttribute('aria-hidden', 'true');
    const stamp = element('span', 'room-vocab-heard');
    stamp.id = `${id}-heard`;
    const tick = element('span', '', '✓');
    tick.setAttribute('aria-hidden', 'true');
    stamp.append(tick, element('span', 'room-visually-hidden', t('wordsHeardFlag')));

    const button = control(undefined, async () => {
      if (activeButton === button) return;
      const ticket = ++playback;
      const newWord = !known.has(entry.id);
      activeButton?.classList.remove('is-playing', 'is-waiting');
      activeButton = button;
      button.classList.remove('has-audio-error');
      button.classList.add('is-waiting');
      status.textContent = '';
      status.classList.remove('is-error');
      const started = () => {
        if (ticket !== playback || !root.contains(button)) return;
        known.add(entry.id);
        reflectHeard();
        progress();
        button.classList.remove('is-waiting');
        button.classList.add('is-playing');
        if (newWord && meter.value === meter.max) burstFrom(replay, !!root.closest('.is-reduced'));
        status.textContent = t('wordsPlaying', { word: item.word });
      };
      let played = false;
      try { played = await onWord(entry, started); } catch { /* Playback status stays in the phrasebook. */ }
      if (played && !known.has(entry.id)) started();
      if (ticket !== playback) return;
      button.classList.remove('is-playing', 'is-waiting');
      button.classList.toggle('has-audio-error', !played);
      activeButton = undefined;
      status.classList.toggle('is-error', !played);
      status.textContent = played ? '' : t('audioMissing');
    }, 'room-vocab-item');
    button.dataset.vocabWord = entry.id;

    function reflectHeard() {
      const reviewed = known.has(entry.id);
      button.classList.toggle('is-heard', reviewed);
      stamp.hidden = !reviewed;
      button.setAttribute('aria-label', t(reviewed ? 'wordsReplay' : 'wordsPlay', { word: item.word }));
      button.setAttribute('aria-describedby', [pronunciation?.id, gloss.id, reviewed && stamp.id].filter(Boolean).join(' '));
    }

    const art = page?.image && resolveAsset ? vocabularyIllustration(page, entry, resolveAsset) : null;
    const actions = element('span', 'room-vocab-card-actions');
    actions.append(replay, stamp);
    button.append(...[art, text, actions].filter(Boolean));
    reflectHeard();
    const row = element('li');
    row.append(button);
    return row;
  }

  for (const { page, index, entries: words } of groupWords(pages, entries)) {
    const section = element('section', 'room-vocab-group');
    section.dataset.vocabPage = page?.id ?? 'other';
    const title = page?.title ?? t('wordsOther');
    const bar = element('header', 'room-vocab-group-head');
    const heading = element('h3', '', title);
    heading.id = `room-phrasebook-page-${index}`;
    section.setAttribute('aria-labelledby', heading.id);
    bar.append(heading);
    if (page && page.id === currentPageId) {
      section.setAttribute('aria-current', 'page');
      bar.append(element('span', 'room-vocab-current', t('wordsCurrent')));
    } else if (page && onPage) {
      const jump = control(undefined, () => onPage(index), 'room-vocab-jump');
      jump.append(element('span', '', { zh: '翻到这页', en: 'Go to page', fr: 'Voir la page', es: 'Ver página', ja: 'ページへ' }[storyLocale]), ' ↗');
      jump.setAttribute('aria-label', t('wordsJump', { title }));
      jump.title = jump.getAttribute('aria-label');
      jump.dataset.vocabJump = page.id;
      bar.append(jump);
    }
    const list = element('ul', 'room-vocab');
    for (const entry of words) list.append(wordCard(entry, page));
    section.append(bar, list);
    groups.append(section);
  }
  progress();
  if (languages.length) {
    const choices = element('div', 'room-vocab-languages');
    choices.setAttribute('role', 'group');
    choices.setAttribute('aria-label', t('learningLanguage'));
    for (const { id, label } of languages) {
      const choice = control(label, () => onLanguage(id));
      choice.dataset.vocabLanguage = id;
      choice.setAttribute('aria-pressed', String(id === locale));
      choices.append(choice);
    }
    header.append(choices);
  }
  header.append(summary, meter, tip, status);
  phrasebook.append(header, groups);
  root.replaceChildren(phrasebook);
  root.scrollTop = 0;
}

function renderStats(values, className = 'room-stats') {
  const stats = element('div', className);
  for (const [value, label] of values) {
    const stat = element('div', 'room-stat');
    stat.append(element('strong', '', value), element('small', '', label));
    stats.append(stat);
  }
  return stats;
}

export function renderExploration(root, { targets, t, onHint }) {
  root.hidden = !targets.length;
  if (!targets.length) {
    root.replaceChildren();
    return;
  }
  const header = element('div', 'room-exploration-head');
  const progress = element('span', 'room-exploration-progress', t('discoveryProgress', {
    count: targets.filter(target => target.found).length,
    total: targets.length,
  }));
  progress.setAttribute('role', 'status');
  header.append(element('strong', '', t('discover')), progress);
  const items = element('div', 'room-exploration-targets');
  for (const { key, label, found } of targets) {
    const button = control(undefined, () => onHint(key, label, found), `room-exploration-target${found ? ' is-found' : ''}`);
    button.dataset.discovery = key;
    button.setAttribute('aria-label', t(found ? 'discoveryFound' : 'discoveryHint', { word: label }));
    const mark = element('span', 'room-exploration-mark', found ? '✓' : '◇');
    mark.setAttribute('aria-hidden', 'true');
    button.append(mark, element('span', '', label));
    items.append(button);
  }
  root.replaceChildren(header, items);
}

export function renderReview(root, { stats, pages, t, resolveAsset, onPage, onWords, onQuiz }) {
  const panel = element('div', 'room-review');
  const chapters = element('div', 'room-review-chapters');
  for (const page of pages) {
    const button = control(undefined, () => onPage(page.index), 'room-review-page');
    button.dataset.reviewPage = String(page.index);
    if (page.image && resolveAsset) {
      const image = element('img');
      image.alt = '';
      image.decoding = 'async';
      image.addEventListener('load', () => button.prepend(image), { once: true });
      Promise.resolve().then(() => resolveAsset(page.image)).then(url => {
        if (url) image.src = url;
      }).catch(() => {});
    }
    const state = [t(page.read ? 'chapterRead' : 'chapterUnread')];
    if (page.total) state.push(t('discoveryProgress', { count: page.count, total: page.total }));
    button.append(element('strong', '', page.title), element('small', '', state.join(' · ')));
    chapters.append(button);
  }
  const actions = element('div', 'room-review-actions');
  actions.append(control(t('words'), onWords), control(t('quiz'), onQuiz, 'room-primary'));
  panel.append(
    element('p', 'room-review-summary', t('reviewSummary')),
    renderStats(stats, 'room-review-stats'),
    element('h3', 'room-review-heading', t('reviewRevisit')),
    chapters,
    actions,
  );
  root.replaceChildren(panel);
  root.scrollTop = 0;
}

export function renderCollection(root, {
  book, title, pins, locale, t, saved, quiz, achievements, getPageTitle, resolveAsset, onOpen,
}) {
  const panel = element('div', 'room-collection-stack');
  const record = element('section', 'room-collection-book');
  const cover = element('span', 'room-collection-cover');
  cover.setAttribute('aria-hidden', 'true');
  const image = element('img');
  image.alt = '';
  image.decoding = 'async';
  image.addEventListener('load', () => cover.replaceChildren(image), { once: true });
  cover.append(element('span', 'room-collection-bookmark'));
  void Promise.resolve().then(() => resolveAsset(book.pages[0].image)).then(url => {
    if (url) image.src = url;
  }).catch(() => {});
  const reading = element('div');
  const index = book.pages.findIndex(page => page.id === saved.page);
  const caption = index >= 0 ? t('lastReadPage', { title: getPageTitle(index) }) : t('notStarted');
  const meter = element('progress');
  meter.value = saved.read.length;
  meter.max = book.pages.length;
  meter.setAttribute('aria-label', t('progress'));
  const actions = element('div', 'room-collection-book-actions');
  const continueReading = control(t(index >= 0 ? 'resume' : 'open'), () => onOpen(index >= 0 ? index : 1), 'room-primary');
  continueReading.dataset.collectionOpen = String(index >= 0 ? index : 1);
  actions.append(continueReading);
  reading.append(element('h3', '', title), element('p', '', caption), meter, actions);
  record.append(cover, reading);
  const stats = renderStats([
    [`${saved.read.length} / ${book.pages.length}`, t('stars')],
    [`${saved.pins.length} / ${pins.length}`, t('souvenirs')],
    [`${saved.best} / ${quiz.length}`, t('best')],
  ]);
  const quizProgress = element('section', 'room-collection-quiz');
  const questions = element('ol', 'room-collection-questions');
  const solved = new Set(saved.quizSolved);
  quiz.forEach((question, index) => {
    const done = solved.has(question.id);
    const item = element('li', 'room-collection-question', String(index + 1));
    item.dataset.solved = String(done);
    item.title = question.prompt[locale];
    item.setAttribute('aria-label', t(done ? 'quizSolvedItem' : 'quizPendingItem', { number: index + 1 }));
    questions.append(item);
  });
  quizProgress.append(element('h3', 'room-collection-heading', t('quizSolved')), questions);
  const milestones = element('ul', 'room-achievements');
  milestones.setAttribute('aria-label', t('achievements'));
  for (const { name, goal, earned } of achievements) {
    const item = element('li', `room-achievement${earned ? ' is-earned' : ''}`);
    const mark = element('span', 'room-achievement-mark', earned ? '✓' : '◇');
    mark.setAttribute('aria-hidden', 'true');
    const detail = element('div', 'room-achievement-detail');
    detail.append(element('strong', '', t(name)), element('small', '', t(goal)));
    item.append(mark, detail, element('small', 'room-achievement-status', t(earned ? 'achievementEarned' : 'achievementPending')));
    milestones.append(item);
  }
  const collectionTitle = element('h3', 'room-collection-heading', t('souvenirs'));
  const list = element('ul', 'room-pin-list');
  list.setAttribute('aria-label', t('souvenirs'));
  for (const pin of pins) {
    const found = saved.pins.includes(pin.id);
    const tile = element('li', found ? 'is-found' : 'is-locked');
    const badge = souvenirCanvas(pin.id);
    badge.setAttribute('aria-hidden', 'true');
    tile.append(badge, element('strong', '', found ? pin.label[locale] : t('hiddenPin')));
    if (found) tile.append(element('small', '', t('found')));
    list.append(tile);
  }
  if (saved.pins.length < pins.length) {
    collectionTitle.append(element('small', '', {
      zh: '翻开书，在纸页上找一找吧！', en: 'Look for souvenirs on the pages!',
      fr: 'Cherche les souvenirs au fil des pages !', es: '¡Busca recuerdos en las páginas!',
      ja: 'ページの中でさがしてみよう！',
    }[locale]));
  }
  panel.append(record, stats, collectionTitle, list, quizProgress, element('h3', 'room-collection-heading', t('achievements')), milestones);
  root.replaceChildren(panel);
  root.scrollTop = 0;
}

export function renderSettings(root, { classicTitle, saved, t, showClassic, showEditor, onSetting, learningLanguages, storyLocale, locales, onStoryLocale }) {
  const items = element('div', 'room-settings');
  if (locales && onStoryLocale) {
    const storyLabel = element('label', 'room-story-language', t('language'));
    const story = element('select');
    story.id = 'language';
    for (const [id, locale] of Object.entries(locales)) {
      const option = element('option', '', locale.label);
      option.lang = id;
      option.value = id;
      option.selected = id === storyLocale;
      story.append(option);
    }
    story.addEventListener('change', () => onStoryLocale(story.value));
    storyLabel.append(story);
    items.append(storyLabel);
  }
  const rateLabel = element('label', 'room-narration-rate', t('narrationRate'));
  const rate = element('select');
  rate.id = 'room-narration-rate';
  for (const value of NARRATION_RATES) {
    const option = element('option', '', `${value}×`);
    option.value = String(value);
    option.selected = value === (saved.narrationRate ?? 1);
    rate.append(option);
  }
  rate.addEventListener('change', () => onSetting('narrationRate', Number(rate.value)));
  rateLabel.append(rate);
  items.append(rateLabel);
  for (const key of ['autoTurn', 'reduced', 'soundEffects']) {
    const label = element('label', '', t(key));
    const input = element('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.checked = saved[key];
    input.addEventListener('change', () => onSetting(key, input.checked));
    label.append(input);
    items.append(label);
  }
  for (const key of ['musicVolume', 'effectsVolume']) {
    const label = element('label', 'room-setting-volume', t(key));
    const controls = element('span');
    const input = element('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.value = String(Math.round(saved[key] * 100));
    const level = element('output', '', `${input.value}%`);
    level.setAttribute('aria-hidden', 'true');
    input.setAttribute('aria-label', t(key));
    input.setAttribute('aria-valuetext', level.textContent);
    input.addEventListener('input', () => {
      level.textContent = `${input.value}%`;
      input.setAttribute('aria-valuetext', level.textContent);
      onSetting(key, input.valueAsNumber / 100);
    });
    controls.append(input, level);
    label.append(controls);
    items.append(label);
  }
  const textLabel = element('label', 'room-setting-textsize', t('textSize'));
  const textSize = element('select');
  for (const [value, key] of [['normal', 'textNormal'], ['large', 'textLarge']]) {
    const option = element('option', '', t(key));
    option.value = value;
    option.selected = saved.textSize === value;
    textSize.append(option);
  }
  textSize.addEventListener('change', () => onSetting('textSize', textSize.value));
  textLabel.append(textSize);
  items.append(textLabel);
  const learning = element('label', 'room-learning-setting', t('learningLanguage'));
  const language = element('select');
  language.id = 'room-learning-language';
  language.setAttribute('aria-describedby', 'room-learning-help');
  for (const { id, label } of [{ id: '', label: t('learningOff') }, ...learningLanguages]) {
    if (id && id === (storyLocale ?? saved.locale)) continue;
    const option = element('option', '', label);
    if (id) option.lang = id;
    option.value = id;
    option.selected = saved.learningLocale === id;
    language.append(option);
  }
  language.addEventListener('change', () => onSetting('learningLocale', language.value));
  learning.append(language);
  const help = element('small', 'room-learning-help', t('learningHelp'));
  help.id = 'room-learning-help';
  items.append(learning, help);
  const actions = element('div', 'room-final-actions');
  actions.append(control(t('classic'), showClassic), control(t('editing'), showEditor));
  items.append(element('h3', 'room-classic-title', classicTitle), actions);
  root.replaceChildren(items);
  root.scrollTop = 0;
}

function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function createQuiz(root, { questions, positive, locale, t, resolveAsset, playAudio, stopAudio, onScore, onAnswer, sound, reduced, onClose, onReview }) {
  // Each answer uses a different part of the story art. Keep the farmer’s
  // empty hands and the neighbours’ full harvest visually distinct.
  const framing = {
    harvest: [1.65, 28, 27], rice: [1.75, 29, 28], nothing: [1.58, 62, 48],
    wait: [1.25, 36, 47], carry: [1, 50, 34], rabbit: [1.2, 45, 42],
    weeds: [1, 50, 52], dig: [1, 50, 44], work: [1, 50, 44], stump: [1.26, 61, 59],
    seedlings: [1.85, 72, 83], green: [1.85, 72, 83],
  };
  let index = 0;
  let responses = [];
  let active = true;
  let locked = false;
  let ticket = 0;
  let previousTap;
  // A double tap on Next can land on an answer after the layout changes.
  // Ignore only a repeated tap at the same point. Keyboard and assistive
  // technology clicks have detail 0 and should remain immediate.
  function repeatedTap(event) {
    if (!event.detail) return false;
    const { timeStamp: time, clientX: x, clientY: y } = event;
    const last = previousTap;
    previousTap = { time, x, y };
    return last && time - last.time < 320 && Math.hypot(x - last.x, y - last.y) < 18;
  }

  function stars() {
    const score = element('div', 'room-quiz-progress');
    score.setAttribute('aria-hidden', 'true');
    questions.forEach((_, i) => {
      const state = responses[i] === true ? 'correct' : responses[i] === false ? 'wrong' : '';
      score.append(element('span', state, state === 'correct' ? '★' : '☆'));
    });
    return score;
  }

  function results() {
    const score = responses.filter(Boolean).length;
    stopAudio?.();
    const panel = element('div', 'room-results');
    const actions = element('div', 'room-final-actions');
    actions.append(
      control(t('retryQuiz'), event => {
        if (!active || !root.contains(panel) || repeatedTap(event)) return;
        index = 0;
        responses = [];
        renderQuestion();
      }, 'room-primary'),
    );
    if (onReview) actions.append(control(t('review'), onReview));
    actions.append(control(t('dismiss'), onClose));
    const title = element('h3', '', t('results'));
    title.setAttribute('aria-label', `${t('results')} · ${score} / ${questions.length}`);
    title.tabIndex = -1;
    panel.append(title, stars(), element('strong', '', `${score} / ${questions.length}`), actions);
    if (score < questions.length) {
      const recap = element('details', 'room-quiz-recap');
      recap.append(element('summary', '', {
        zh: '看看没答对的题', en: 'Review missed questions', fr: 'Revoir mes erreurs',
        es: 'Repasar mis errores', ja: 'まちがえた問題を見よう',
      }[locale]));
      for (const [i, question] of questions.entries()) {
        if (responses[i]) continue;
        const item = element('section');
        item.append(element('h4', '', `${i + 1}. ${question.prompt[locale]}`), element('p', '', question.feedback[locale]));
        recap.append(item);
      }
      panel.append(recap);
    }
    root.replaceChildren(panel);
    root.scrollTop = 0;
    title.focus({ preventScroll: true });
    if (score) burstFrom(panel.querySelector('strong'), reduced());
  }

  function renderQuestion() {
    locked = false;
    const question = questions[index];
    const questionView = ++ticket;
    const panel = element('div', 'room-quiz');
    const head = element('div', 'room-quiz-head');
    const listen = control(undefined, toggleAudio, 'room-quiz-listen');
    const listenLabel = element('span', '', t('hearQuestion'));
    const narration = element('progress', 'room-quiz-audio-progress');
    narration.setAttribute('aria-hidden', 'true');
    listen.append(speaker(), listenLabel, narration);
    const hint = {
      zh: '点一张图，选出你的答案。', en: 'Tap a picture to answer.',
      fr: 'Choisis une image pour répondre.', es: 'Elige una imagen para responder.',
      ja: '絵をひとつえらんでね。',
    }[locale];
    const explanation = {
      zh: '听讲解', en: 'Hear why', fr: 'Écouter la réponse', es: 'Oír la respuesta', ja: '答えを聞く',
    }[locale];
    const stopLabel = {
      zh: '停止', en: 'Stop', fr: 'Arrêter', es: 'Parar', ja: '止める',
    }[locale];
    const audioStatus = element('span', 'room-quiz-sound-status');
    audioStatus.setAttribute('role', 'status');
    let audioAttempt = 0;
    let playing = false;
    function resetAudio() {
      ++audioAttempt;
      playing = false;
      listen.classList.remove('is-playing');
      listenLabel.textContent = locked ? explanation : t('hearQuestion');
      narration.value = 0;
      audioStatus.textContent = '';
    }
    function toggleAudio() {
      if (!active || questionView !== ticket) return;
      if (playing && stopAudio) {
        resetAudio();
        stopAudio();
        return;
      }
      void speak(locked ? question.feedbackAudio?.[locale] : question.audio?.[locale]);
    }
    async function speak(file) {
      resetAudio();
      const attempt = audioAttempt;
      const current = () => active && questionView === ticket && attempt === audioAttempt;
      playing = true;
      listen.classList.add('is-playing');
      listenLabel.textContent = stopAudio ? stopLabel : t('wordSpeaking');
      let played = false;
      try {
        if (file) played = await playAudio(file, {
          onProgress: value => { if (current()) narration.value = value; },
        });
      } catch { /* All three cards stay playable without audio. */ }
      if (!current()) return;
      resetAudio();
      if (!played) {
        audioStatus.textContent = t('audioMissing');
        if (locked) root.scrollTop = root.scrollHeight;
      }
    }
    head.append(
      element('span', 'room-quiz-kicker', t('questions', { number: index + 1, total: questions.length })),
      stars(), listen,
    );
    const heading = element('h3', '', question.prompt[locale]);
    heading.id = 'room-question-title';
    heading.setAttribute('aria-label', head.firstChild.textContent + ' · ' + question.prompt[locale]);
    heading.tabIndex = -1;
    const answers = element('div', 'room-answers');
    answers.setAttribute('role', 'group');
    answers.setAttribute('aria-labelledby', heading.id);
    const feedback = element('p', 'room-quiz-feedback');
    feedback.setAttribute('role', 'status');
    feedback.id = 'room-quiz-response';
    const actionRow = element('div', 'room-quiz-tail');
    const nextLabel = index === questions.length - 1 ? t('lastQuestion') : t('nextQuestion');
    const advance = control(nextLabel, next, 'room-primary');
    advance.setAttribute('aria-describedby', feedback.id);
    advance.addEventListener('keydown', event => {
      if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
    });
    advance.hidden = true;
    const guidance = element('span', 'room-quiz-hint', hint);
    const message = element('div', 'room-quiz-message');
    message.append(guidance, feedback, audioStatus);
    actionRow.append(message, advance);

    function next(event) {
      if (!active || !locked || questionView !== ticket || repeatedTap(event)) return;
      ticket++;
      ++index;
      if (index === questions.length) results();
      else renderQuestion();
    }

    function answer(event, id, button) {
      if (!active || locked || questionView !== ticket || repeatedTap(event)) return;
      locked = true;
      resetAudio();
      panel.classList.add('is-answered');
      const correct = id === question.answer;
      responses[index] = correct;
      onAnswer?.(question.id, correct);
      for (const choice of answers.querySelectorAll('button')) {
        choice.disabled = true;
        choice.classList.toggle('is-correct', choice.dataset.answer === question.answer);
      }
      if (!correct) {
        button.classList.add('is-wrong');
        panel.classList.add('has-mistake');
      }
      // Save on the last answer, even if the child closes before viewing results.
      if (index + 1 === questions.length) onScore(responses.filter(Boolean).length);
      const answerLabel = answers.querySelector('.is-correct');
      if (answerLabel) answerLabel.setAttribute('aria-label', `${t('correct')} ${answerLabel.textContent}`);
      feedback.textContent = correct ? t('correct') : question.feedback[locale];
      head.querySelector('.room-quiz-progress').replaceWith(stars());
      guidance.hidden = true;
      advance.hidden = false;
      advance.focus({ preventScroll: true });
      // Bring the feedback into its normal position so that even in a
      // short landscape viewport the sticky bar never covers an answer.
      root.scrollTop = root.scrollHeight;
      if (correct) burstFrom(button, reduced());
      sound(correct ? 'reward' : 'tap');
      const clip = correct ? positive?.[locale] : question.feedbackAudio?.[locale];
      if (clip) void speak(clip);
      else stopAudio?.();
    }

    for (const option of shuffle(question.options)) {
      const button = control(undefined, event => answer(event, option.id, button), 'room-answer');
      const picture = element('img');
      picture.alt = '';
      picture.decoding = 'async';
      button.dataset.answer = option.id;
      const frame = element('span', 'room-answer-art');
      if (option.image?.startsWith('immersive/materials/')) frame.classList.add('is-landscape');
      const [zoom, x, y] = (option.image?.startsWith('book/media/') ? framing[option.id] : null) ?? [1, 50, 50];
      picture.style.objectPosition = `${x}% ${y}%`;
      picture.style.transformOrigin = picture.style.objectPosition;
      picture.style.transform = `scale(${zoom})`;
      picture.addEventListener('load', () => frame.append(picture), { once: true });
      button.append(frame, element('span', '', option.label[locale]));
      answers.append(button);
      const source = question.id === 'autumn' && option.id === 'rice' && option.image === 'book/media/field.webp'
        ? 'book/media/harvest.webp' : option.image;
      Promise.resolve().then(() => resolveAsset(source)).then(url => {
        if (url && frame.isConnected) picture.src = url;
      }).catch(() => {});
    }

    panel.append(head, heading, answers, actionRow);
    root.replaceChildren(panel);
    root.scrollTop = 0;
    heading.focus({ preventScroll: true });
    void speak(question.audio?.[locale]);
  }

  renderQuestion();
  return () => { active = false; ticket++; };
}
