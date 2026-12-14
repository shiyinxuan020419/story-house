import { element } from './immersive-panels.js';
import { souvenirCanvas } from './souvenir-badge.js';

const progressCopy = {
  zh: ['未读', '已读 # 页', '已读完', '上次第#页', '上次在结尾'],
  en: ['Unread', '# pages', 'Finished', 'Last p. #', 'The end'],
  fr: ['À lire', '# pages', 'Terminé', 'Page #', 'Fin'],
  es: ['Sin leer', '# págs.', 'Terminado', 'Pág. #', 'Fin'],
  ja: ['未読', '# ページ', '読了', '前回 # 頁', 'おしまい'],
};

function score(icon, className) {
  const group = element('span', className);
  const value = element('span');
  const max = element('small');
  group.append(element('b', '', icon), value, max);
  return { group, value, max };
}

export function createEditionPicker({ root, positions, books, editions, resolveAsset, onBrowse }) {
  const cards = Object.entries(books).map(([id, book]) => {
    const button = element('button', 'room-edition');
    button.type = 'button';
    button.dataset.edition = id;
    const heading = element('span', 'room-edition-heading');
    const portrait = element('span', 'room-portrait');
    const art = element('img', 'room-edition-cover');
    const preview = element('img');
    const miniature = element('span', 'room-portrait');
    portrait.append(art);
    miniature.append(preview);
    for (const img of [art, preview]) {
      img.alt = '';
      img.decoding = 'async';
      img.hidden = true;
      img.onload = () => { img.hidden = false; };
    }
    Promise.resolve(resolveAsset(book.pages[0].image)).then(src => {
      if (src) art.src = preview.src = src;
    }).catch(() => {});
    const title = element('strong');
    const readLabel = element('span', 'room-edition-scores');
    heading.append(portrait, title, readLabel);
    const meter = element('span', 'room-edition-meter');
    const fill = element('i');
    meter.append(fill);
    const record = element('span', 'room-edition-record');
    record.setAttribute('aria-hidden', 'true');
    const last = element('span', 'room-edition-last');
    const dots = score('✓', 'room-edition-quiz');
    const { quiz, pins } = editions[id];
    dots.max.textContent = '/' + quiz.length;
    const questions = quiz.map(() => element('i'));
    dots.group.append(...questions);
    const stamps = score('◆', 'room-edition-pins');
    stamps.max.textContent = '/' + pins.length;
    const tokens = pins.map(pin => {
      const image = element('img');
      image.alt = '';
      image.src = souvenirCanvas(pin.id, 48).toDataURL();
      return image;
    });
    stamps.group.append(...tokens);
    record.append(dots.group, stamps.group, last);
    button.append(heading, meter, record);
    root.append(button);
    const selector = element('button', 'room-edition-position');
    selector.type = 'button';
    selector.dataset.position = id;
    selector.append(miniature);
    selector.addEventListener('click', () => onBrowse(id));
    positions.append(selector);
    return { id, button, title, fill, readLabel, last, questions, tokens, selector, pins, quiz, dots, stamps, pages: book.pages };
  });
  return function update({ selected, progress, titles, t, activeStory }) {
    const locale = document.documentElement.lang.split('-')[0];
    const [newLabel, partial, complete, pageMark, ending] = progressCopy[locale] ?? progressCopy.zh;
    let hasRecords = false;
    for (const { id, button, title, fill, readLabel, last, questions, tokens, selector, pins, quiz, dots, stamps, pages } of cards) {
      const saved = progress[id];
      const total = pages.length;
      const count = saved.read.length;
      const read = count + '/' + total;
      const page = pages.findIndex(item => item.id === saved.page);
      const recent = id === activeStory && page > 0;
      const caption = titles[id];
      title.textContent = caption;
      button.dataset.read = count >= total ? 'finished' : count ? 'partial' : 'unread';
      last.hidden = !recent;
      last.textContent = !recent ? '' : page === total - 1 ? ending : pageMark.replace('#', page);
      button.classList.toggle('is-recent', recent);
      selector.classList.toggle('is-recent', recent);
      hasRecords ||= Boolean(recent || saved.quizSolved.length || saved.pins.length);
      readLabel.textContent = count >= total ? complete : count ? partial.replace('#', read) : newLabel;
      dots.value.textContent = saved.quizSolved.length;
      stamps.value.textContent = saved.pins.length;
      button.setAttribute('aria-label', [caption, readLabel.textContent, last.textContent, t('stars') + ' ' + read,
        t('quizSolved') + ' ' + dots.value.textContent + dots.max.textContent,
        t('souvenirs') + ' ' + stamps.value.textContent + stamps.max.textContent].filter(Boolean).join(' · '));
      button.setAttribute('aria-current', String(id === selected));
      selector.title = caption;
      selector.setAttribute('aria-label', caption);
      selector.setAttribute('aria-current', String(id === selected));
      fill.style.width = (100 * count / total) + '%';
      questions.forEach((dot, i) => dot.classList.toggle('is-solved', saved.quizSolved.includes(quiz[i].id)));
      tokens.forEach((token, i) => token.classList.toggle('is-collected', saved.pins.includes(pins[i].id)));
    }
    root.classList.toggle('has-records', hasRecords);
  };
}

