// Browser speech uses UTF-16 character offsets in its boundary events. The
// timeline uses the same units so that scripts without spaces work as well.
const voicesByLocale = { zh: 'zh-CN', en: 'en-US', ja: 'ja-JP', fr: 'fr-FR', es: 'es-ES' };
const charsPerSecond = { zh: 3.8, en: 12.4, ja: 5.1, fr: 12.6, es: 12.6 };

export function speechCues(locale, text) {
  const speed = charsPerSecond[locale];
  const words = globalThis.Intl?.Segmenter
    ? [...new Intl.Segmenter(locale, { granularity: 'word' }).segment(text)].filter(item => item.isWordLike)
    : Array.from(text.matchAll(/[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]|[\p{L}\d]+/gu), match => ({ index: match.index, segment: match[0] }));
  return words.map(({ index: from, segment }) => {
    const to = from + segment.length;
    return { from, to, start: from / speed, end: to / speed };
  });
}

export class SpeechAudio extends EventTarget {
  paused = true;
  ended = false;
  error = null;
  offset = 0;
  playbackRate = 1;
  rate = 1;
  duration = 0;
  text = '';
  language = '';
  utterance;
  timer;
  startedAt;
  rejectStart;
  src = '';

  get currentTime() {
    if (this.ended) return this.duration;
    if (this.startedAt == null) return this.offset;
    return Math.min(Math.max(0, this.duration - .03), this.offset + (performance.now() - this.startedAt) * this.playbackRate / 1000);
  }

  set currentTime(time) {
    this.offset = Math.max(0, time);
    this.ended = false;
  }

  load(path = '') {
    this.pause();
    this.src = path;
    const [, locale, text] = /^speech:(zh|en|ja|fr|es):([\s\S]+)$/.exec(path) ?? [];
    this.text = text ?? '';
    this.language = voicesByLocale[locale];
    this.rate = charsPerSecond[locale] ?? 1;
    this.duration = this.text.length / this.rate;
    this.currentTime = 0;
    this.error = null;
  }

  pause() {
    if (this.paused) return;
    this.offset = this.currentTime;
    this.paused = true;
    this.startedAt = null;
    this.utterance = null;
    clearInterval(this.timer);
    this.rejectStart?.(new DOMException('Interrupted', 'AbortError'));
    this.rejectStart = null;
    globalThis.speechSynthesis?.cancel();
    this.dispatchEvent(new Event('pause'));
  }

  async play() {
    const speech = globalThis.speechSynthesis;
    if (!speech || !globalThis.SpeechSynthesisUtterance || !this.text) throw new Error('Speech unavailable');
    if (this.ended) this.currentTime = 0;
    if (!this.paused) return;
    const position = Math.min(this.text.length - 1, Math.floor(this.offset * this.rate));
    // Resume at a complete word even when the browser supplies no boundaries.
    const prefix = this.text.slice(0, position);
    const start = position - (prefix.match(/[\p{Script=Latin}’']+$/u)?.[0].length ?? 0);
    const msg = new SpeechSynthesisUtterance(this.text.slice(start));
    this.utterance = msg;
    this.error = null;
    this.paused = false;
    msg.lang = this.language;
    msg.rate = .92 * this.playbackRate;
    const voices = speech.getVoices().filter(voice => voice.lang.toLowerCase().split(/[-_]/)[0] === msg.lang.slice(0, 2));
    const local = voices.filter(voice => voice.localService);
    const preferred = local.find(voice => voice.lang === msg.lang) ?? local[0] ?? voices.find(voice => voice.lang === msg.lang);
    if (preferred) msg.voice = preferred;
    return new Promise((resolve, reject) => {
      this.rejectStart = reject;
      const fail = reason => {
        if (this.utterance !== msg) return;
        this.error = new DOMException(reason, reason === 'not-allowed' ? 'NotAllowedError' : 'NotSupportedError');
        const started = !this.rejectStart;
        this.rejectStart = null;
        this.pause();
        if (started) this.dispatchEvent(new Event('error'));
        else reject(this.error);
      };
      msg.onstart = () => {
        if (this.utterance !== msg) return;
        clearInterval(this.timer);
        this.rejectStart = null;
        this.offset = start / this.rate;
        this.startedAt = performance.now();
        this.timer = setInterval(() => this.dispatchEvent(new Event('timeupdate')), 150);
        resolve();
      };
      msg.onboundary = event => {
        if (this.utterance !== msg || !Number.isFinite(event.charIndex)) return;
        this.offset = (start + event.charIndex) / this.rate;
        this.startedAt = performance.now();
      };
      msg.onend = () => {
        if (this.utterance !== msg) return;
        clearInterval(this.timer);
        this.ended = this.paused = true;
        this.startedAt = this.utterance = this.rejectStart = null;
        resolve();
        queueMicrotask(() => this.dispatchEvent(new Event('ended')));
      };
      msg.onerror = event => fail(event.error);
      this.timer = setTimeout(() => fail('timeout'), 6000);
      try { speech.speak(msg); } catch (error) { fail(error.message); }
    });
  }
}

