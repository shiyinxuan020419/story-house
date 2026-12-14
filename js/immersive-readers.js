import { localeIds, uiCopy } from './immersive-copy.js?v=20261214.2';
import { NARRATION_RATES } from './audio.js';
import { element } from './immersive-panels.js';

const readersKey = 'picturebook:immersive:readers:v1';
const progressPrefix = 'picturebook:immersive:reader-progress:v1:';
const legacyKey = 'picturebook:immersive:progress:v1';
const firstReaderId = 'reader-1';
const maxReaders = 3;
const maxNameLength = 24;

function localStorageForReaders() {
  try { return globalThis.localStorage; } catch { return null; }
}

function nameText(value) {
  return typeof value === 'string'
    ? value.normalize('NFC').replace(/\s+/gu, ' ').replace(/[\p{Cc}\p{Bidi_Control}]/gu, '').trim()
    : '';
}

function nameKey(name) {
  return name.normalize('NFKC').replace(/\p{Default_Ignorable_Code_Point}/gu, '').trim().toLowerCase();
}

const defaultNames = new Set(localeIds.map(locale => nameKey(uiCopy(locale, 'readerDefault'))));

function strings(value) {
  return Array.isArray(value) ? [...new Set(value.filter(item => typeof item === 'string'))] : [];
}

function volume(value) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
}

function preferenceValues(value, reduced) {
  return {
    locale: localeIds.includes(value?.locale) ? value.locale : 'zh',
    learningLocale: localeIds.includes(value?.learningLocale) ? value.learningLocale : '',
    mode: value?.mode === 'self' ? 'self' : 'listen',
    autoTurn: value?.autoTurn !== false,
    narrationRate: NARRATION_RATES.includes(value?.narrationRate) ? value.narrationRate : 1,
    reduced: typeof value?.reduced === 'boolean' ? value.reduced : reduced,
    soundEffects: value?.soundEffects !== false,
    musicVolume: volume(value?.musicVolume),
    effectsVolume: volume(value?.effectsVolume),
    textSize: value?.textSize === 'large' ? 'large' : 'normal',
  };
}

function storyProgress(value) {
  return {
    page: typeof value?.page === 'string' ? value.page : null,
    read: strings(value?.read),
    pins: strings(value?.pins),
    heard: strings(value?.heard),
    learned: strings(value?.learned),
    discoveries: strings(value?.discoveries),
    quizSolved: strings(value?.quizSolved),
    best: Number.isSafeInteger(value?.best) && value.best >= 0 ? value.best : 0,
  };
}

// The v1 structure stored a single book at the top level. Preserve it as
// the first book while sharing only preferences across this reader’s shelf.
function normalizeProgress(value, reduced) {
  const activeStory = typeof value?.activeStory === 'string' ? value.activeStory : 'stump';
  const records = Object.fromEntries(Object.entries(value?.records ?? {}).map(([id, data]) => [id, storyProgress(data)]));
  return { ...preferenceValues(value, reduced), ...storyProgress(value), ...(value?.records ? { activeStory, records } : {}) };
}

export function saveShelf(profiles, activeStory, saved, records) {
  records[activeStory] = storyProgress(saved);
  profiles.saveProgress({ ...saved, activeStory, records });
}

export function readShelf(progress, ids) {
  const activeStory = ids.includes(progress.activeStory) ? progress.activeStory : ids[0];
  const records = Object.fromEntries(ids.map(id => [id, storyProgress(progress.records?.[id] ?? (id === activeStory ? progress : null))]));
  return { activeStory, records, preferences: preferenceValues(progress, false) };
}

function readReaders(value) {
  if (value?.version !== 1 || !Array.isArray(value.readers)) return null;
  const readers = [];
  for (const entry of value.readers) {
    if (readers.length === maxReaders) break;
    if (!/^reader-[1-3]$/.test(entry?.id) || readers.some(reader => reader.id === entry.id)) continue;
    const name = entry.id === firstReaderId ? null : nameText(entry.name);
    if (name !== null && (!nameKey(name) || Array.from(name).length > maxNameLength || readers.some(reader => reader.name && nameKey(reader.name) === nameKey(name)))) continue;
    readers.push({ id: entry.id, name });
  }
  if (!readers.some(reader => reader.id === firstReaderId)) return null;
  return {
    readers,
    activeId: readers.some(reader => reader.id === value.activeId) ? value.activeId : firstReaderId,
  };
}

export function createReaderProfiles({ storage = localStorageForReaders(), reduced = false } = {}) {
  const memory = new Map();
  const unsaved = new Set();
  let directoryUnsaved = false;

  function read(key) {
    try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; }
  }

  function write(key, value) {
    try {
      if (!storage) return false;
      storage.setItem(key, JSON.stringify(value));
      return true;
    } catch { return false; }
  }

  const stored = readReaders(read(readersKey));
  let readers = stored?.readers ?? [{ id: firstReaderId, name: null }];
  let activeId = stored?.activeId ?? firstReaderId;

  function syncReaders() {
    if (directoryUnsaved) return;
    const latest = readReaders(read(readersKey));
    if (latest) readers = latest.readers;
  }

  function saveReaders() {
    directoryUnsaved = !write(readersKey, { version: 1, activeId, readers });
  }

  function getActive() {
    const reader = readers.find(item => item.id === activeId);
    return { ...reader };
  }

  function getProgress(id = activeId) {
    if (!readers.some(reader => reader.id === id)) return null;
    if (!unsaved.has(id)) {
      const storedProgress = read(`${progressPrefix}${id}`);
      if (storedProgress) memory.set(id, storedProgress);
    }
    const value = memory.get(id) ?? (id === firstReaderId ? read(legacyKey) : null);
    return normalizeProgress(value, reduced);
  }

  function saveProgress(value, id = activeId) {
    if (!readers.some(reader => reader.id === id)) return false;
    const progress = normalizeProgress(value, reduced);
    memory.set(id, progress);
    if (write(`${progressPrefix}${id}`, progress)) unsaved.delete(id);
    else unsaved.add(id);
    return true;
  }

  function list() {
    syncReaders();
    return readers.map(reader => ({ ...reader, active: reader.id === activeId, progress: getProgress(reader.id) }));
  }

  function create(value, overrides = {}) {
    syncReaders();
    if (readers.length >= maxReaders) return { ok: false, error: 'readerLimit' };
    const name = nameText(value);
    const key = nameKey(name);
    if (!key) return { ok: false, error: 'readerNameEmpty' };
    if (Array.from(name).length > maxNameLength) return { ok: false, error: 'readerNameLong' };
    if (defaultNames.has(key) || readers.some(reader => reader.name && nameKey(reader.name) === key)) {
      return { ok: false, error: 'readerNameDuplicate' };
    }
    const id = ['reader-2', 'reader-3'].find(candidate => !readers.some(reader => reader.id === candidate));
    const reader = { id, name };
    readers.push(reader);
    saveProgress(preferenceValues({ ...getProgress(), ...overrides }, reduced), id);
    saveReaders();
    return { ok: true, reader: { ...reader } };
  }

  function switchReader(id) {
    syncReaders();
    if (!readers.some(reader => reader.id === id)) return null;
    activeId = id;
    saveReaders();
    return getProgress(id);
  }

  if (!stored) {
    saveProgress(read(legacyKey), firstReaderId);
    saveReaders();
  }

  return { getActive, getProgress, saveProgress, list, create, switch: switchReader };
}

export function renderReaders(root, { profiles, t, onSelect }) {
  const readers = profiles.list();
  const description = element('p', 'room-readers-description', t('readerDescription'));
  const list = element('ul', 'room-reader-list');
  for (const reader of readers) {
    const row = element('li');
    const button = element('button', 'room-reader');
    button.type = 'button';
    button.dataset.readerId = reader.id;
    button.setAttribute('aria-pressed', String(reader.active));
    const header = element('span', 'room-reader-heading');
    const name = element('strong', '', reader.name ?? t('readerDefault'));
    name.dir = 'auto';
    header.append(name);
    if (reader.active) header.append(element('span', 'room-reader-current', t('readerActive')));
    const stats = element('span', 'room-reader-counts');
    const all = Object.values(reader.progress.records ?? {});
    if (!all.length) all.push(reader.progress);
    for (const [label, value] of [
      ['stars', all.reduce((sum, r) => sum + r.read.length, 0)],
      ['souvenirs', all.reduce((sum, r) => sum + r.pins.length, 0)],
      ['quizSolved', all.reduce((sum, r) => sum + r.quizSolved.length, 0)],
    ]) {
      const count = element('span', '', t(label));
      count.append(' ', element('b', '', String(value)));
      stats.append(count);
    }
    button.append(header, stats);
    button.addEventListener('click', () => {
      if (!reader.active) onSelect(reader.id);
    });
    row.append(button);
    list.append(row);
  }

  const panel = element('section', 'room-readers');
  panel.append(description, list);
  if (readers.length === maxReaders) {
    panel.append(element('p', 'room-readers-description', t('readerLimit')));
  } else {
    const form = element('form', 'room-reader-form');
    form.noValidate = true;
    const label = element('label', '', t('readerName'));
    label.htmlFor = 'room-reader-name';
    const input = element('input');
    input.id = 'room-reader-name';
    input.name = 'readerName';
    input.type = 'text';
    input.autocomplete = 'off';
    input.setAttribute('aria-describedby', 'room-reader-error');
    const submit = element('button', 'room-primary', t('readerAdd'));
    submit.type = 'submit';
    const error = element('p', 'room-reader-error');
    error.id = 'room-reader-error';
    error.setAttribute('role', 'alert');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const result = profiles.create(input.value);
      if (result.ok) {
        onSelect(result.reader.id);
      } else {
        error.textContent = t(result.error);
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
    });
    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
      error.textContent = '';
    });
    form.append(label, input, submit, error);
    panel.append(form);
  }
  root.replaceChildren(panel);
}
