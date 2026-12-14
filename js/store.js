const MIB = 1024 * 1024;
const MEDIA_PATH = /^media\/[A-Za-z0-9][A-Za-z0-9._-]{0,95}\.(?:jpg|jpeg|png|webp|mp3)$/i;
const MEDIA_TYPES = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
};

export const MEDIA_LIMITS = { image: 12 * MIB, narration: 10 * MIB, music: 32 * MIB, total: 128 * MIB };
export const MAX_STORY_PAGES = 20;
export const MAX_PAGE_TEXT = 200;

export function mediaType(path) {
  return MEDIA_PATH.test(path) ? MEDIA_TYPES[path.split('.').pop().toLowerCase()] : '';
}

function validMediaPath(path, role) {
  const mime = typeof path === 'string' && mediaType(path);
  return mime && (role === 'image' ? mime.startsWith('image/') : mime === 'audio/mpeg');
}

function readText(value, maxLength) {
  if (typeof value !== 'string' || Array.from(value).length > maxLength) {
    throw new Error('绘本中的文字格式不正确或超出了字数限制。');
  }
  return value;
}

function readMedia(path, role) {
  if (path === null || validMediaPath(path, role)) return path;
  throw new Error('绘本中的素材路径或格式不受支持。');
}

export function validateBook(value) {
  if (value?.version !== 1 || !Array.isArray(value.pages) || value.pages.length < 3 || value.pages.length > MAX_STORY_PAGES + 2) {
    throw new Error('绘本版本有误，或故事页数不在允许范围内。');
  }

  const ids = new Set();
  const pages = value.pages.map((page, index) => {
    const type = index === 0 ? 'cover' : index === value.pages.length - 1 ? 'ending' : 'story';
    const id = readText(page?.id, 80);
    if (!id.trim() || ids.has(id) || page.type !== type) {
      throw new Error('绘本需要一张封面、至少一张故事页和一张结尾页。');
    }
    ids.add(id);
    return {
      id,
      type,
      title: readText(page.title, 80),
      text: readText(page.text, MAX_PAGE_TEXT),
      alt: readText(page.alt, 100),
      image: readMedia(page.image, 'image'),
      narration: readMedia(page.narration, 'narration'),
    };
  });
  const title = readText(value.title, 80).trim();
  if (!title) throw new Error('请输入绘本名称。');
  return { version: 1, title, pages, music: readMedia(value.music, 'music') };
}

export function bookMedia(book) {
  const paths = new Map();
  function add(path, role) {
    if (!path) return;
    const roles = paths.get(path) ?? new Set();
    roles.add(role);
    paths.set(path, roles);
  }

  for (const page of book.pages) {
    add(page.image, 'image');
    add(page.narration, 'narration');
  }
  add(book.music, 'music');
  return paths;
}

export function checkMediaSize(path, roles, size) {
  if (!Number.isSafeInteger(size) || size <= 0) throw new Error('素材文件为空或大小有误。');
  for (const role of roles) {
    if (!validMediaPath(path, role)) throw new Error('请选择 JPG、PNG、WebP 插图或 MP3 音频。');
    if (size > MEDIA_LIMITS[role]) {
      const name = { image: '单张插图', narration: '单页旁白', music: '背景音乐' }[role];
      throw new Error(`${name}最大支持 ${MEDIA_LIMITS[role] / MIB} MiB。`);
    }
  }
}

function checkMediaSignature(mime, bytes) {
  const startsWith = (values, offset = 0) => values.every((byte, index) => bytes[offset + index] === byte);
  switch (mime) {
    case 'image/jpeg': return startsWith([255, 216, 255]);
    case 'image/png': return startsWith([137, 80, 78, 71, 13, 10, 26, 10]);
    case 'image/webp': return startsWith([82, 73, 70, 70]) && startsWith([87, 69, 66, 80], 8);
    case 'audio/mpeg': return startsWith([73, 68, 51]) || (bytes[0] === 255 && (bytes[1] & 224) === 224);
    default: return false;
  }
}

async function checkBrowserMedia(blob, mime) {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(blob);
  const isImage = mime.startsWith('image/');
  const element = document.createElement(isImage ? 'img' : 'audio');

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => fail('浏览器读取素材超时，请重新选取文件。'), 12000);
      function finish(result, value) {
        clearTimeout(timer);
        element.onload = null;
        element.onloadedmetadata = null;
        element.onerror = null;
        result(value);
      }
      function fail(message) {
        finish(reject, new Error(message));
      }
      element.onerror = () => fail('浏览器无法读取这份素材，请重新选取文件。');
      if (isImage) {
        element.onload = () => finish(resolve);
      } else {
        element.preload = 'metadata';
        element.onloadedmetadata = () => {
          if (element.duration > 0) finish(resolve);
          else fail('这段 MP3 没有可读取的时长。');
        };
      }
      element.src = url;
      if (!isImage) element.load();
    });
  } finally {
    element.removeAttribute('src');
    if (!isImage) element.load();
    URL.revokeObjectURL(url);
  }
}

export async function validateMediaFile(path, roles, file) {
  checkMediaSize(path, roles, file.size);
  const mime = mediaType(path);
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (!checkMediaSignature(mime, bytes)) throw new Error('文件内容和后缀不匹配。');
  const blob = file.type === mime ? file : file.slice(0, file.size, mime);
  await checkBrowserMedia(blob, mime);
  return blob;
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('shou-zhu-dai-tu', 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore('project');
      request.result.createObjectStore('media');
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('另一个绘本页面正在使用储存空间，请关闭那个页面后重试。'));
    };
  });
}

function readRecord(db, name, key) {
  return new Promise((resolve, reject) => {
    const request = db.transaction(name).objectStore(name).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function writeProject(db, nextProject, addedBlobs, previousRevision) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['project', 'media'], 'readwrite');
    const projects = transaction.objectStore('project');
    const media = transaction.objectStore('media');
    const existing = projects.get('current');
    let reason;

    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(reason ?? transaction.error ?? new Error('保存未完成。'));
    existing.onsuccess = () => {
      const current = existing.result;
      if ((current?.revision ?? 0) !== previousRevision) {
        reason = new Error('另一个页面刚保存过此绘本。你可以先导出草稿，再刷新载入最新版本。');
        transaction.abort();
        return;
      }

      try {
        const retained = new Set(nextProject.assets.map(([path]) => path));
        for (const [path] of current?.assets ?? []) {
          if (!retained.has(path)) media.delete(path);
        }
        for (const [path, blob] of addedBlobs) {
          if (retained.has(path)) media.put(blob, path);
        }
        projects.put(nextProject, 'current');
      } catch (error) {
        reason = error;
        transaction.abort();
      }
    };
  });
}

async function mediaByteRecords(blobs) {
  const records = new Map();
  const bytes = new WeakMap();
  for (const [path, blob] of blobs) {
    if (!bytes.has(blob)) bytes.set(blob, await blob.arrayBuffer());
    records.set(path, { bytes: bytes.get(blob), type: blob.type });
  }
  return records;
}

export async function createBookStore(seed, { embeddedAssets } = {}) {
  const original = validateBook(seed);
  const originalMedia = bookMedia(original);
  const originalSizes = new Map();
  const embeddedBlobs = new Map();
  const objectUrls = new Map();
  let databasePromise;
  let sessionAssets;
  let book = original;
  let revision = 0;
  let custom = new Map();
  let storeMediaAsBytes = false;

  function database() {
    databasePromise ??= openDatabase().then((db) => {
      db.onversionchange = () => {
        db.close();
        databasePromise = null;
      };
      return db;
    }).catch((error) => {
      databasePromise = null;
      throw error;
    });
    return databasePromise;
  }

  let bootTimer;
  try {
    const pendingRecord = database().then((db) => readRecord(db, 'project', 'current'));
    const deadline = embeddedAssets && new Promise((_, reject) => {
      bootTimer = setTimeout(() => reject(new Error('本地浏览器储存空间暂未就绪。')), 1800);
    });
    const stored = await (deadline ? Promise.race([pendingRecord, deadline]) : pendingRecord);
    if (stored) {
      if (Number.isSafeInteger(stored.revision)) revision = stored.revision;
      book = validateBook(stored.book);
      custom = new Map(stored.assets);
    }
  } catch {
    book = original;
    custom = new Map();
    if (embeddedAssets) {
      sessionAssets = new Map();
      void databasePromise?.then((db) => db.close()).catch(() => {});
    }
  } finally {
    clearTimeout(bootTimer);
  }

  function embeddedBlob(path) {
    const resource = embeddedAssets[path];
    if (!resource) throw new Error(`找不到素材 ${path}。`);
    if (!embeddedBlobs.has(path)) {
      const bytes = atob(resource.base64);
      const data = Uint8Array.from(bytes, (character) => character.charCodeAt(0));
      embeddedBlobs.set(path, new Blob([data], { type: mediaType(path) }));
    }
    return embeddedBlobs.get(path);
  }

  async function loadAsset(path) {
    if (custom.has(path)) {
      const blob = sessionAssets ? sessionAssets.get(path) : await readRecord(await database(), 'media', path);
      if (blob instanceof Blob) return blob;
      if (blob?.bytes instanceof ArrayBuffer) return new Blob([blob.bytes], { type: blob.type });
    } else if (originalMedia.has(path)) {
      if (embeddedAssets) return embeddedBlob(path);
      const response = await fetch(`./book/${path}`);
      if (response.ok) return response.blob();
    }
    throw new Error(`找不到素材 ${path}。`);
  }

  function originalSize(path) {
    if (embeddedAssets) return embeddedAssets[path]?.size;
    if (!originalSizes.has(path)) {
      const size = (async () => {
        const response = await fetch(`./book/${path}`, { method: 'HEAD' }).catch(() => null);
        const length = Number(response?.headers.get('content-length'));
        if (response?.ok && !response.headers.get('content-encoding') && length > 0) return length;
        const file = await fetch(`./book/${path}`);
        if (!file.ok) throw new Error(`找不到素材 ${path}。`);
        return (await file.blob()).size;
      })().catch((error) => {
        originalSizes.delete(path);
        throw error;
      });
      originalSizes.set(path, size);
    }
    return originalSizes.get(path);
  }

  async function resolveAsset(path) {
    if (custom.has(path) || (embeddedAssets && originalMedia.has(path))) {
      if (!objectUrls.has(path)) {
        const pending = loadAsset(path).then((blob) => URL.createObjectURL(blob)).catch(() => {
          if (objectUrls.get(path) === pending) objectUrls.delete(path);
          return null;
        });
        objectUrls.set(path, pending);
      }
      return objectUrls.get(path);
    }
    return originalMedia.has(path) ? `./book/${path}` : null;
  }

  function clearAssetUrl(path) {
    const cached = objectUrls.get(path);
    objectUrls.delete(path);
    if (cached) void cached.then((url) => { if (url) URL.revokeObjectURL(url); });
  }

  async function saveBook(nextBook, addedBlobs = new Map(), { replace = false } = {}) {
    const validated = validateBook(nextBook);
    const previousRevision = revision;
    const assets = [];
    const bundled = [];
    let total = 0;

    for (const [path, roles] of bookMedia(validated)) {
      const size = addedBlobs.get(path)?.size ?? (replace ? undefined : custom.get(path));
      if (size === undefined) {
        if (!originalMedia.has(path)) throw new Error(`缺少素材 ${path}。`);
        bundled.push([path, roles]);
        continue;
      }
      checkMediaSize(path, roles, size);
      total += size;
      assets.push([path, size]);
    }
    if (total <= MEDIA_LIMITS.total) {
      const sizes = await Promise.all(bundled.map(async ([path, roles]) => {
        const size = await originalSize(path);
        checkMediaSize(path, roles, size);
        return size;
      }));
      total += sizes.reduce((sum, size) => sum + size, 0);
    }
    if (total > MEDIA_LIMITS.total) throw new Error('绘本素材超过 128 MiB。请移除部分素材后再保存。');

    const nextProject = { book: validated, assets, revision: previousRevision + 1 };
    const replacements = new Map();
    for (const [path] of assets) if (addedBlobs.has(path)) replacements.set(path, addedBlobs.get(path));
    if (sessionAssets) {
      if (revision !== previousRevision) throw new Error('绘本刚保存了一次，请重试。');
      const retained = assets.map(([path]) => [path, replacements.get(path) ?? sessionAssets.get(path)]);
      sessionAssets = new Map(retained);
    } else {
      try {
        const db = await database();
        const records = storeMediaAsBytes ? await mediaByteRecords(replacements) : replacements;
        try {
          await writeProject(db, nextProject, records, previousRevision);
        } catch (error) {
          if (storeMediaAsBytes || error?.name !== 'UnknownError' || !replacements.size) throw error;
          // Some WebKit sessions can store byte records but fail to prepare Blob files.
          await writeProject(db, nextProject, await mediaByteRecords(replacements), previousRevision);
          storeMediaAsBytes = true;
        }
      } catch (error) {
        if (error?.name === 'QuotaExceededError') {
          throw new Error('设备的浏览器空间不足。请先导出草稿，清理空间后重试。');
        }
        if (['SecurityError', 'InvalidStateError', 'UnknownError'].includes(error?.name) || error instanceof ReferenceError) {
          throw new Error('此浏览器暂时无法保存绘本。你可以先导出草稿。');
        }
        throw error;
      }
    }

    revision = nextProject.revision;
    book = validated;
    const previousAssets = custom;
    custom = new Map(assets);
    for (const path of objectUrls.keys()) {
      if ((previousAssets.has(path) && !custom.has(path)) || replacements.has(path)) clearAssetUrl(path);
    }
  }

  return {
    getBook: () => structuredClone(book),
    getMediaSizes: () => new Map(custom),
    isTemporary: () => Boolean(sessionAssets),
    loadAsset,
    resolveAsset,
    saveBook,
  };
}
