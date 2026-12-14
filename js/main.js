import { mountReader } from "./reader.js";
import { createBookStore } from "./store.js";

const status = document.querySelector("#boot-status");
const bootMessage = document.querySelector("#boot-message");
const readerRoot = document.querySelector("#reader");
const editorRoot = document.querySelector("#editor");
const editButton = document.querySelector("#editor-toggle");
const editLabel = document.querySelector("#editor-toggle-text");

async function openBook() {
  const standalone = globalThis.picturebookStandalone;
  const home = document.getElementById('home-link');
  if (standalone && home) {
    home.removeAttribute('href');
    home.lastElementChild.textContent = '中国寓言绘本';
  }
  let seed = standalone?.book;
  if (!seed) {
    const response = await fetch("./book/book.json", { cache: "no-cache" });
    if (!response.ok) throw new Error("Book manifest could not be loaded");
    seed = await response.json();
  }
  const store = await createBookStore(seed, { embeddedAssets: standalone?.media });
  const resolveAsset = (path) => store.resolveAsset(path);
  const reader = mountReader(readerRoot, { book: store.getBook(), resolveAsset, onEdit: toggleEditor });
  let editing = false;
  let disposeEditor;

  function closeEditor() {
    disposeEditor?.();
    disposeEditor = undefined;
    editorRoot.hidden = true;
    readerRoot.hidden = false;
    reader.setBook(store.getBook(), resolveAsset);
    reader.setActive(true);
    editLabel.textContent = "编辑绘本";
    editing = false;
    editButton.focus();
  }

  async function toggleEditor() {
    if (editing) {
      disposeEditor.requestClose();
      return;
    }
    editButton.disabled = true;
    try {
      const { mountEditor } = await import("./editor.js");
      disposeEditor = mountEditor(editorRoot, store, { onClose: closeEditor });
      reader.setActive(false);
      readerRoot.hidden = true;
      editorRoot.hidden = false;
      editLabel.textContent = "返回阅读";
      editing = true;
      const heading = editorRoot.querySelector("h1, h2");
      if (heading) {
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
      window.scrollTo(0, 0);
    } catch (error) {
      console.error(error);
      bootMessage.textContent = "编辑器暂时打不开，请刷新后重试。";
      status.hidden = false;
    } finally {
      editButton.disabled = false;
    }
  }

  editButton.addEventListener("click", toggleEditor);
  readerRoot.hidden = false;
  status.hidden = true;
  editButton.disabled = false;
  if (new URLSearchParams(location.search).get('edit') === '1') void toggleEditor();
}

openBook().catch((error) => {
  console.error(error);
  bootMessage.textContent = "绘本暂时打不开，请刷新后重试。";
});
