import { BlobReader, BlobWriter, ZipReader, ZipWriter } from '../vendor/zip-2.25.1.min.js';
import { bookMedia, checkMediaSize, MAX_STORY_PAGES, MEDIA_LIMITS, mediaType, validateBook, validateMediaFile } from './store.js';

const MANIFEST_LIMIT = 128 * 1024;
const ARCHIVE_LIMIT = MEDIA_LIMITS.total + 1024 * 1024;
const MAX_ZIP_ENTRIES = (MAX_STORY_PAGES + 2) * 2 + 3;
const ZIP_OPTIONS = { useWebWorkers: false };

export async function exportBook(value, loadAsset, onProgress = () => {}) {
  const book = validateBook(value);
  const media = bookMedia(book);
  const writer = new ZipWriter(new BlobWriter('application/zip'), { ...ZIP_OPTIONS, level: 0 });
  const manifest = new Blob([JSON.stringify(book, null, 2)], { type: 'application/json' });
  let total = 0;
  let completed = 0;

  try {
    await writer.add('book.json', new BlobReader(manifest));
    for (const [path, roles] of media) {
      const blob = await loadAsset(path);
      checkMediaSize(path, roles, blob.size);
      total += blob.size;
      if (total > MEDIA_LIMITS.total) throw new Error('绘本素材超过 128 MiB。请移除部分素材后再导出。');
      await writer.add(path, new BlobReader(blob));
      onProgress(++completed, media.size);
    }
    return await writer.close();
  } catch (error) {
    try {
      await writer.close();
    } catch {
      // Keep the first error if closing an incomplete archive also fails.
    }
    throw error;
  }
}

function readZipEntry(entry, mime) {
  let size = 0;
  const stream = new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength;
      if (size > entry.uncompressedSize) throw new Error('ZIP 内的文件大小和清单不符。');
      controller.enqueue(chunk);
    },
  });
  const response = new Response(stream.readable, { headers: { 'Content-Type': mime } });
  const output = response.blob();
  const read = entry.getData(stream.writable, { checkCrc32: true, checkOverlappingEntry: true }).catch(async (error) => {
    await stream.writable.abort(error).catch(() => {});
    throw error;
  });
  return Promise.all([output, read]).then(([blob]) => {
    if (blob.size !== entry.uncompressedSize) throw new Error('ZIP 内的文件大小和清单不符。');
    return blob;
  });
}

export async function importBook(file, onProgress = () => {}) {
  if (!(file instanceof Blob) || file.size <= 0 || file.size > ARCHIVE_LIMIT) {
    throw new Error('请选择有效的绘本 ZIP。绘本内的素材合计最多 128 MiB。');
  }

  const reader = new ZipReader(new BlobReader(file), { ...ZIP_OPTIONS, strictness: 'strict' });
  try {
    const entries = new Map();
    for await (const entry of reader.getEntriesGenerator()) {
      if (entries.size >= MAX_ZIP_ENTRIES || entries.has(entry.filename)) {
        throw new Error('ZIP 内有重复文件，或文件数量超过了绘本上限。');
      }
      if (entry.directory && entry.filename === 'media/') {
        entries.set(entry.filename, null);
        continue;
      }
      const validName = entry.filename === 'book.json' || mediaType(entry.filename);
      if (!validName || entry.directory || entry.encrypted || entry.symlink || ![0, 8].includes(entry.compressionMethod)) {
        throw new Error('ZIP 内有不支持的文件。请选择从绘本编辑器导出的 ZIP。');
      }
      entries.set(entry.filename, entry);
    }

    const manifest = entries.get('book.json');
    if (!manifest || manifest.uncompressedSize <= 0 || manifest.uncompressedSize > MANIFEST_LIMIT) {
      throw new Error('ZIP 内缺少可读取的 book.json 绘本清单。');
    }

    const source = await readZipEntry(manifest, 'application/json');
    let value;
    try {
      value = JSON.parse(await source.text());
    } catch {
      throw new Error('book.json 绘本清单内容有误。');
    }
    const book = validateBook(value);
    const media = bookMedia(book);
    const expected = media.size + 1 + Number(entries.has('media/'));
    if (entries.size !== expected) throw new Error('ZIP 内的素材与绘本清单不符。');

    let total = 0;
    for (const [path, roles] of media) {
      const entry = entries.get(path);
      if (!entry) throw new Error(`ZIP 内缺少素材 ${path}。`);
      checkMediaSize(path, roles, entry.uncompressedSize);
      total += entry.uncompressedSize;
    }
    if (total > MEDIA_LIMITS.total) throw new Error('ZIP 内的素材合计超过 128 MiB。');

    const assets = new Map();
    for (const [path, roles] of media) {
      const blob = await readZipEntry(entries.get(path), mediaType(path));
      assets.set(path, await validateMediaFile(path, roles, blob));
      onProgress(assets.size, media.size);
    }
    return { book, assets };
  } catch (error) {
    if (/^[\u4e00-\u9fff]|^ZIP 内|^book\.json /.test(error?.message ?? '')) throw error;
    throw new Error('无法读取此 ZIP。请确认它是完整的绘本文件。', { cause: error });
  } finally {
    await reader.close();
  }
}
