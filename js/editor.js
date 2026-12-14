import { exportBook, importBook } from './archive.js';
import { bookMedia, MAX_PAGE_TEXT, MAX_STORY_PAGES, MEDIA_LIMITS, validateMediaFile } from './store.js';

const ROLE_LABEL = { image: '插图', narration: '旁白', music: '背景音乐' };
const PLACEHOLDER = { image: '尚未添加插图', narration: '尚未添加旁白', music: '尚未添加背景音乐' };
const FILE_EXTENSION = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/mpeg': 'mp3' };
const AUTOSAVE_DELAY = 650;

function randomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function assetField(role) {
  const isImage = role === 'image';
  const label = ROLE_LABEL[role];
  const accept = isImage ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp' : '.mp3,audio/mpeg';
  return `
    <div class="editor-asset" data-asset="${role}">
      <div class="editor-asset-heading">
        <h3>${label}</h3>
        <span>${isImage ? 'JPG / PNG / WebP' : 'MP3'} · ${MEDIA_LIMITS[role] / (1024 * 1024)} MiB</span>
      </div>
      <div class="editor-media">
        <p data-placeholder>${PLACEHOLDER[role]}</p>
        ${isImage ? '<img alt="插图预览" hidden>' : `<audio aria-label="${label}预听" controls preload="metadata" hidden></audio>`}
      </div>
      <div class="editor-asset-actions">
        <button type="button" data-pick="${role}">选取${label}</button>
        <button type="button" data-remove="${role}" hidden>移除${label}</button>
        <input type="file" data-file="${role}" accept="${accept}" aria-label="选择${label}文件" hidden>
      </div>
    </div>`;
}

export function mountEditor(root, store, { onClose } = {}) {
  const temporary = store.isTemporary?.();
  const storageNote = temporary
    ? '这个浏览器只能保留本次打开时的修改。请导出 ZIP 备份绘本。'
    : '修改会自动保存在当前浏览器。导出 ZIP 可备份绘本或导入到另一台设备。';
  const savedMessage = temporary ? '修改已应用到本次阅读。' : '已自动保存到当前浏览器。';
  root.innerHTML = `
    <section class="editor-shell" aria-labelledby="editor-heading">
      <header class="editor-header">
        <div>
          <button type="button" class="editor-back" data-action="close">返回阅读</button>
          <h1 id="editor-heading" tabindex="-1">编辑绘本</h1>
        </div>
        <div class="editor-actions">
          <button type="button" data-action="import">导入绘本 ZIP</button>
          <button type="button" data-action="export">准备导出 ZIP</button>
          <button type="button" class="editor-primary" data-action="save">立即保存</button>
          <input type="file" data-archive accept=".zip,application/zip,application/x-zip-compressed" aria-label="选择绘本 ZIP" hidden>
          <a class="editor-download" data-download hidden>下载绘本 ZIP</a>
        </div>
      </header>
      <p class="editor-storage-note">${storageNote}</p>
      <p class="editor-status" data-status role="status" aria-live="polite"></p>
      <div class="editor-layout">
        <aside class="editor-sidebar" aria-label="绘本页面">
          <label class="editor-field">绘本名称
            <input type="text" data-book-title maxlength="80">
          </label>
          <div class="editor-list-heading">
            <h2>页面</h2>
            <button type="button" data-action="add">新增故事页</button>
          </div>
          <ol class="editor-page-list" data-page-list></ol>
          <div class="editor-order">
            <button type="button" data-action="up">上移</button>
            <button type="button" data-action="down">下移</button>
            <button type="button" data-action="delete">删除本页</button>
          </div>
          ${assetField('music')}
        </aside>
        <section class="editor-page" aria-labelledby="editor-page-heading">
          <h2 id="editor-page-heading" data-page-heading></h2>
          <label class="editor-field">本页标题
            <input type="text" data-field="title" maxlength="80">
          </label>
          <label class="editor-field">本页文字
            <textarea data-field="text" maxlength="${MAX_PAGE_TEXT}" rows="4" aria-describedby="editor-character-count"></textarea>
          </label>
          <p class="editor-count" id="editor-character-count" data-count></p>
          <div class="editor-page-assets">
            ${assetField('image')}
            ${assetField('narration')}
          </div>
          <label class="editor-field">插图描述
            <input type="text" data-field="alt" maxlength="100" placeholder="用一句话描述画面，供屏幕阅读器朗读">
          </label>
        </section>
      </div>
    </section>`;

  const shell = root.querySelector('.editor-shell');
  const find = (selector) => shell.querySelector(selector);
  const action = (name) => find(`[data-action="${name}"]`);
  const status = find('[data-status]');
  const archiveInput = find('[data-archive]');
  const download = find('[data-download]');
  const titleInput = find('[data-book-title]');
  const list = find('[data-page-list]');
  const fields = [...shell.querySelectorAll('[data-field]')];
  const previewUrls = new Map();
  let draft = store.getBook();
  let currentId = draft.pages[0].id;
  let uploaded = new Map();
  let replaced = false;
  let editVersion = 0;
  let savedVersion = 0;
  let saveTimer;
  let saveInFlight;
  let saveError;
  let busy = false;
  let closing = false;
  let disposed = false;
  let downloadUrl;
  let previewVersion = 0;

  const pageIndex = () => draft.pages.findIndex((page) => page.id === currentId);
  const currentPage = () => draft.pages[pageIndex()];
  const hasChanges = () => editVersion > savedVersion;

  function feedback(message, error = false) {
    if (status.textContent !== message) status.textContent = message;
    status.classList.toggle('editor-error', error);
  }

  function invalidateDownload() {
    if (!downloadUrl) return;
    URL.revokeObjectURL(downloadUrl);
    downloadUrl = undefined;
    download.hidden = true;
    download.removeAttribute('href');
  }

  function updateControls() {
    const index = pageIndex();
    const story = currentPage().type === 'story';
    const stories = draft.pages.length - 2;
    const locked = busy || closing;
    for (const element of shell.querySelectorAll('button, input, textarea')) element.disabled = locked;
    action('add').disabled ||= stories >= MAX_STORY_PAGES;
    action('up').disabled ||= !story || index <= 1;
    action('down').disabled ||= !story || index >= draft.pages.length - 2;
    action('delete').disabled ||= !story || stories === 1;
    action('save').disabled ||= !hasChanges() || Boolean(saveInFlight);
    action('save').textContent = saveError?.version === editVersion ? '重试保存' : '立即保存';
    shell.setAttribute('aria-busy', String(locked));
  }

  function cancelAutosave() {
    clearTimeout(saveTimer);
    saveTimer = undefined;
  }

  function scheduleAutosave() {
    cancelAutosave();
    if (disposed || busy || closing || saveInFlight || !hasChanges() || saveError?.version === editVersion) return;
    saveTimer = setTimeout(() => { void startSave(); }, AUTOSAVE_DELAY);
  }

  function startSave() {
    cancelAutosave();
    if (saveInFlight) return saveInFlight;
    if (!hasChanges()) return Promise.resolve(true);
    const version = editVersion;
    const book = structuredClone(draft);
    const assets = new Map(uploaded);
    const replace = replaced;
    if (!busy) feedback('正在保存绘本…');

    saveInFlight = Promise.resolve().then(async () => {
      try {
        await store.saveBook(book, assets, { replace });
        savedVersion = version;
        saveError = undefined;
        if (replace) replaced = false;
        for (const [path, blob] of assets) {
          if (uploaded.get(path) === blob) uploaded.delete(path);
        }
        if (!busy) feedback(hasChanges() ? '等待自动保存…' : savedMessage);
        return true;
      } catch (error) {
        saveError = { version, message: error?.message ?? '保存未完成，请重试或导出草稿。' };
        if (!busy) feedback(saveError.message, true);
        return false;
      }
    }).finally(() => {
      saveInFlight = undefined;
      if (disposed) return;
      updateControls();
      scheduleAutosave();
    });
    updateControls();
    return saveInFlight;
  }

  async function flushSaves() {
    while (hasChanges()) {
      if (!(await startSave()) && saveError?.version === editVersion) return false;
    }
    return true;
  }

  function updateDirty() {
    editVersion += 1;
    invalidateDownload();
    feedback('等待自动保存…');
    updateControls();
    scheduleAutosave();
  }

  function pageLabel(page, index) {
    if (page.type === 'cover') return '封面';
    if (page.type === 'ending') return '结尾页';
    return `故事第 ${index} 页`;
  }

  function renderPageList({ retainFocus = false } = {}) {
    const index = pageIndex();
    const fragment = document.createDocumentFragment();
    for (const [pageNumber, page] of draft.pages.entries()) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      const label = document.createElement('span');
      const title = document.createElement('strong');
      button.type = 'button';
      button.dataset.pageId = page.id;
      if (pageNumber === index) button.setAttribute('aria-current', 'page');
      label.textContent = pageLabel(page, pageNumber);
      title.textContent = page.title || '未命名';
      button.append(label, title);
      item.append(button);
      fragment.append(item);
    }
    list.replaceChildren(fragment);
    if (retainFocus) list.querySelector('[aria-current]')?.focus();
  }

  function readRole(role) {
    return role === 'music' ? draft.music : currentPage()[role];
  }

  function writeRole(role, path) {
    if (role === 'music') draft.music = path;
    else currentPage()[role] = path;
  }

  async function previewSource(path) {
    if (previewUrls.has(path)) return previewUrls.get(path);
    if (!uploaded.has(path)) return store.resolveAsset(path);
    const url = URL.createObjectURL(uploaded.get(path));
    previewUrls.set(path, url);
    return url;
  }

  function discardUnusedUploads() {
    const references = bookMedia(draft);
    for (const path of uploaded.keys()) {
      if (!references.has(path)) uploaded.delete(path);
    }
    for (const [path, url] of previewUrls) {
      if (!references.has(path)) {
        URL.revokeObjectURL(url);
        previewUrls.delete(path);
      }
    }
  }

  function cleanPreviews() {
    for (const url of previewUrls.values()) URL.revokeObjectURL(url);
    previewUrls.clear();
  }

  async function renderAssets() {
    const generation = ++previewVersion;
    await Promise.all(Object.keys(ROLE_LABEL).map(async (role) => {
      const field = find(`[data-asset="${role}"]`);
      const media = field.querySelector('img, audio');
      const placeholder = field.querySelector('[data-placeholder]');
      const path = readRole(role);
      field.querySelector('[data-remove]').hidden = !path;
      field.querySelector('[data-pick]').textContent = `${path ? '替换' : '选取'}${ROLE_LABEL[role]}`;
      if (media.dataset.path !== (path ?? '')) {
        if (media instanceof HTMLMediaElement) media.pause();
        media.removeAttribute('src');
        if (media instanceof HTMLMediaElement) media.load();
        media.hidden = true;
        placeholder.hidden = false;
        placeholder.textContent = path ? `正在读取${ROLE_LABEL[role]}…` : PLACEHOLDER[role];
      }
      media.dataset.path = path ?? '';
      if (!path) return;
      const url = await previewSource(path).catch(() => null);
      if (disposed || generation !== previewVersion) return;
      if (url && media.getAttribute('src') !== url) media.src = url;
      media.hidden = !url;
      placeholder.hidden = Boolean(url);
      if (!url) placeholder.textContent = `${ROLE_LABEL[role]}暂时无法读取。`;
    }));
  }

  function updateCount() {
    find('[data-count]').textContent = `${Array.from(currentPage().text).length} / ${MAX_PAGE_TEXT} 字`;
  }

  function renderPage(options) {
    titleInput.value = draft.title;
    const page = currentPage();
    find('[data-page-heading]').textContent = pageLabel(page, pageIndex());
    for (const field of fields) field.value = page[field.dataset.field];
    updateCount();
    renderPageList(options);
    updateControls();
    void renderAssets();
  }

  function changePageList(operation) {
    const index = pageIndex();
    if (operation === 'add') {
      const id = `story-${randomId()}`;
      const page = { id, type: 'story', title: '', text: '', alt: '', image: null, narration: null };
      draft.pages.splice(Math.min(index + 1, draft.pages.length - 1), 0, page);
      currentId = id;
    } else if (operation === 'delete') {
      if (!window.confirm('删除这一页及其素材？')) return;
      draft.pages.splice(index, 1);
      currentId = draft.pages[Math.min(index, draft.pages.length - 2)].id;
    } else {
      const target = operation === 'up' ? index - 1 : index + 1;
      [draft.pages[index], draft.pages[target]] = [draft.pages[target], draft.pages[index]];
    }
    discardUnusedUploads();
    updateDirty();
    renderPage({ retainFocus: true });
  }

  async function run(message, task) {
    if (busy || closing) return;
    busy = true;
    cancelAutosave();
    updateControls();
    feedback(message);
    try {
      await task();
    } catch (error) {
      feedback(error?.message ?? '操作没有完成，请重试。', true);
    } finally {
      busy = false;
      if (!disposed) {
        updateControls();
        scheduleAutosave();
      }
    }
  }

  function purgeActiveMedia() {
    for (const element of shell.querySelectorAll('audio')) element.pause();
    cleanPreviews();
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    cancelAutosave();
    window.removeEventListener('beforeunload', warnUnsaved);
    purgeActiveMedia();
    invalidateDownload();
    root.replaceChildren();
  }

  async function requestClose() {
    if (disposed || busy || closing) return;
    closing = true;
    updateControls();
    try {
      const saved = await flushSaves();
      if (!saved && !window.confirm('保存失败。离开会丢失本次修改。返回阅读吗？')) return;
      cleanup();
      onClose?.();
    } finally {
      if (!disposed) {
        closing = false;
        updateControls();
        scheduleAutosave();
      }
    }
  }

  function warnUnsaved(event) {
    if (!hasChanges()) return;
    event.preventDefault();
    event.returnValue = true;
  }

  shell.addEventListener('input', (event) => {
    const field = event.target;
    if (field === titleInput) draft.title = field.value;
    else if (field.dataset.field) {
      currentPage()[field.dataset.field] = field.value;
      if (field.dataset.field === 'text') updateCount();
      if (field.dataset.field === 'title') {
        list.querySelector('[aria-current] strong').textContent = field.value || '未命名';
      }
    } else return;
    updateDirty();
  });

  shell.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || busy || closing) return;
    const { pageId, pick, remove, action: command } = button.dataset;
    if (pageId) {
      currentId = pageId;
      renderPage({ retainFocus: true });
    } else if (pick) {
      find(`[data-file="${pick}"]`).click();
    } else if (remove) {
      writeRole(remove, null);
      discardUnusedUploads();
      updateDirty();
      void renderAssets();
    } else if (command === 'close') {
      void requestClose();
    } else if (command === 'import') {
      archiveInput.click();
    } else if (command === 'save') {
      void flushSaves();
    } else if (command === 'export') {
      void run('正在整理绘本 ZIP…', async () => {
        invalidateDownload();
        const assets = new Map(uploaded);
        const blob = await exportBook(draft, (path) => assets.get(path) ?? store.loadAsset(path), (done, total) => {
          feedback(`正在整理绘本素材 ${done} / ${total}…`);
        });
        downloadUrl = URL.createObjectURL(blob);
        const filename = draft.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim() || '绘本';
        download.href = downloadUrl;
        download.download = `${filename}.picturebook.zip`;
        download.hidden = false;
        feedback('绘本 ZIP 已准备好。');
        download.focus();
      });
    } else if (['add', 'up', 'down', 'delete'].includes(command)) {
      changePageList(command);
    }
  });

  shell.addEventListener('change', (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';

    if (input === archiveInput) {
      void run('正在检查绘本 ZIP…', async () => {
        const incoming = await importBook(file, (done, total) => feedback(`正在检查素材 ${done} / ${total}…`));
        if (!window.confirm('导入会替换当前浏览器中的绘本。确认导入吗？')) {
          feedback('已保留当前绘本。');
          return;
        }
        if (saveInFlight) await saveInFlight;
        purgeActiveMedia();
        draft = incoming.book;
        uploaded = incoming.assets;
        currentId = draft.pages[0].id;
        replaced = true;
        updateDirty();
        renderPage();
        feedback('正在保存导入的绘本…');
        if (await flushSaves()) feedback(temporary ? '绘本已导入本次阅读。' : '绘本已导入并保存到当前浏览器。');
        else feedback(saveError.message, true);
      });
    } else if (input.dataset.file) {
      const role = input.dataset.file;
      void run(`正在检查${ROLE_LABEL[role]}…`, async () => {
        const extension = file.name.match(/\.([A-Za-z0-9]+)$/)?.[1].toLowerCase() ?? FILE_EXTENSION[file.type];
        const path = `media/${role}-${randomId()}.${extension ?? 'file'}`;
        const blob = await validateMediaFile(path, [role], file);
        const sizes = store.getMediaSizes();
        const references = bookMedia(draft);
        const previous = readRole(role);
        let total = blob.size;
        for (const key of references.keys()) {
          if (key === previous) {
            const uses = draft.pages.reduce((count, page) => count + Number(page.image === key) + Number(page.narration === key), Number(draft.music === key));
            if (uses === 1) continue;
          }
          total += uploaded.get(key)?.size ?? (replaced ? 0 : sizes.get(key) ?? 0);
        }
        if (total > MEDIA_LIMITS.total) throw new Error('绘本素材超过 128 MiB。请移除部分素材后重试。');
        uploaded.set(path, blob);
        writeRole(role, path);
        discardUnusedUploads();
        updateDirty();
        void renderAssets();
      });
    }
  });

  window.addEventListener('beforeunload', warnUnsaved);
  renderPage();
  find('#editor-heading').focus();
  return Object.assign(cleanup, { requestClose });
}
