import { stories } from './story-text.js';
import { voices } from './voice-data.js';
import { makeVocab } from './story-words.js';
import { makeQuiz } from './story-quiz.js';
import { speechCues } from './speech-audio.js';
import { localeIds } from './immersive-copy.js?v=20261214.2';

export const storyIds = ['stump', 'boat', 'jar', 'race', 'crow'];
const targets = {
  boat: ['boat guest', 'sword fish', 'mark guest', 'boat mark', 'guest fish', 'mark sword'],
  jar: ['guang butterfly','kid jar','kid guang','guang stone','jar water','guang kid'],
  race: ['rabbit turtle','start turtle','rabbit tree','turtle rabbit','finish turtle','rabbit turtle'],
  crow: ['crow sun','bottle water','beak bottle','stone crow','stone water','crow water'],
};
const badges = {
  boat: ['boat','fish','mark','river','guest'],
  jar: ['butterfly','jar','kid','stone','water'],
  race: ['rabbit','start','tree','turtle','finish'],
  crow: ['sun','bottle','beak','pebble','crow'],
};
const extras = {
  river: ['江水','River','Rivière','Río','川'],
  pebble: ['小石子','Pebble','Caillou','Piedrita','小石'],
};
export const storyImage = (id, i) => 'immersive/materials/' + id + (i === 7 ? 6 : i) + '.webp';
export function createCatalog(first, firstEdition) {
  const books = { stump: first };
  const editions = { stump: firstEdition };
  for (const storyId of storyIds.slice(1)) {
    const text = stories[storyId];
    const pages = text.zh.map(([title, body], i) => ({
      storyId, id: storyId + i, type: i === 0 ? 'cover' : i === 7 ? 'ending' : 'story',
      title, text: body, alt: title, image: storyImage(storyId, i),
      targets: targets[storyId][i - 1]?.split(' ') ?? [],
    }));
    books[storyId] = { title: pages[0].title, pages, music: first.music };
    const locales = {};
    for (const locale of localeIds) {
      const script = text[locale];
      const [title, blurb] = script[0];
      const content = {};
      script.forEach(([heading, body], index) => {
        const recorded = voices[storyId + '-' + locale + '-' + index];
        content[storyId + index] = {
          title: heading, text: body, narration: recorded?.narration ?? 'speech:' + locale + ':' + body,
          cues: recorded?.cues ?? speechCues(locale, body),
        };
      });
      locales[locale] = { label: firstEdition.locales[locale].label, title, blurb, pages: content };
    }
    const vocab = makeVocab(storyId);
    const pins = badges[storyId].map(id => {
      const term = vocab.find(v => v.target === id);
      const label = Object.fromEntries(localeIds.map((locale, i) => [locale, term?.labels[locale].word ?? extras[id]?.[i] ?? id]));
      return { id, label };
    });
    editions[storyId] = { locales, vocab, pins, quiz: makeQuiz(storyId), quizCorrectAudio: firstEdition.quizCorrectAudio };
  }
  return { books, editions };
}
