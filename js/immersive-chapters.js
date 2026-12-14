import { element } from './immersive-panels.js';

export function renderChapters(root, { pages, current, read, locale, t, resolveAsset, onPage }) {
  const list = element('ol', 'room-chapters');
  const finished = new Set(read);
  const numbering = new Intl.NumberFormat(locale);
  for (const [index, page] of pages.entries()) {
    const selected = index === current;
    const complete = finished.has(page.id);
    const row = element('li');
    const button = element('button', 'room-chapter');
    button.type = 'button';
    button.dataset.chapterPage = page.id;
    button.setAttribute('aria-label', numbering.format(index + 1) + ' · ' + t('chapterJump', { title: page.title }));
    if (selected) button.setAttribute('aria-current', 'page');
    const frame = element('span', 'room-chapter-art');
    const label = element('span', 'room-chapter-name');
    const number = element('span', 'room-chapter-number', numbering.format(index + 1));
    number.setAttribute('aria-hidden', 'true');
    const status = element('small', 'room-chapter-status', t(selected ? 'chapterCurrent' : complete ? 'chapterRead' : 'chapterUnread'));
    status.id = `room-chapter-status-${index}`;
    status.classList.toggle('is-complete', complete);
    button.setAttribute('aria-describedby', status.id);
    label.append(element('strong', '', page.title), status);
    frame.append(number);
    if (page.image) {
      const image = element('img');
      image.alt = '';
      image.decoding = 'async';
      image.addEventListener('load', () => frame.prepend(image), { once: true });
      void Promise.resolve().then(() => resolveAsset(page.image)).then(url => {
        if (url) image.src = url;
      }).catch(() => {});
    }
    button.append(frame, label);
    button.addEventListener('click', () => onPage(index));
    row.append(button);
    list.append(row);
  }
  root.replaceChildren(list);
  root.scrollTop = 0;
  // Keep a late spread visible on phones with only two tiles per row.
  const currentButton = list.querySelector('[aria-current]');
  if (currentButton) {
    currentButton.focus({ preventScroll: true });
    currentButton.scrollIntoView({ block: 'nearest' });
  }
}
