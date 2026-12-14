import { SpeechAudio } from './speech-audio.js';

const MUSIC_LEVEL = 0.28;
const DUCKED_MUSIC_LEVEL = 0.095;
export const NARRATION_RATES = Object.freeze([.75, .9, 1, 1.15, 1.3]);

function createChannel(name, loop = false) {
  const element = new Audio();
  element.loop = loop;
  element.preload = 'metadata';
  return { name, element, path: null, url: null, resolving: false, sourceVersion: 0, playVersion: 0 };
}

function silentWaveUrl() {
  // A short silent PCM track lets a tap activate the same player used by every page.
  const sampleCount = 800;
  const wave = new DataView(new ArrayBuffer(44 + sampleCount * 2));
  wave.setUint32(0, 0x52494646); // RIFF
  wave.setUint32(4, wave.byteLength - 8, true);
  wave.setUint32(8, 0x57415645); // WAVE
  wave.setUint32(12, 0x666d7420); // fmt
  wave.setUint32(16, 16, true);
  wave.setUint16(20, 1, true);
  wave.setUint16(22, 1, true);
  wave.setUint32(24, 8000, true);
  wave.setUint32(28, 16000, true);
  wave.setUint16(32, 2, true);
  wave.setUint16(34, 16, true);
  wave.setUint32(36, 0x64617461); // data
  wave.setUint32(40, sampleCount * 2, true);
  return URL.createObjectURL(new Blob([wave.buffer], { type: 'audio/wav' }));
}

function resetTime(element) {
  try {
    element.currentTime = 0;
  } catch {
    // A track without loaded metadata starts at zero automatically.
  }
}

export function createBookAudio({ resolveAsset, onChange, onNarrationEnded }) {
  const narration = createChannel('narration');
  const recorded = narration.element;
  const spoken = new SpeechAudio();
  const music = createChannel('music', true);
  const status = { narration: 'unavailable', music: 'unavailable' };
  let wantsNarration = false;
  let wantsMusic = false;
  let suspended = false;
  let backgrounded = false;
  let primeUrl;
  let activating = false;
  let narrationActivated = false;
  let context;
  let musicGain;
  let speechOverlay = false;
  let musicVolume = 1;
  let narrationRate = 1;

  function applyRecordedRate() {
    // A new src resets playbackRate to defaultPlaybackRate in media elements.
    if (recorded.defaultPlaybackRate !== narrationRate) recorded.defaultPlaybackRate = narrationRate;
    if (recorded.playbackRate !== narrationRate) recorded.playbackRate = narrationRate;
    recorded.preservesPitch = true;
    if ('webkitPreservesPitch' in recorded) recorded.webkitPreservesPitch = true;
  }

  function setNarrationRate(value) {
    const number = typeof value === 'string' ? Number(value) : value;
    const rate = NARRATION_RATES.includes(number) ? number : 1;
    if (rate === narrationRate) return;
    narrationRate = rate;
    applyRecordedRate();
    // SpeechSynthesis snapshots the rate when speak() is called. Keep the
    // same content position and replace only the active fallback utterance.
    const speaking = narration.element === spoken && !spoken.paused && wantsPlayback(narration);
    if (speaking) spoken.pause();
    spoken.playbackRate = rate;
    if (speaking) play(narration);
  }

  function applyMusicLevel() {
    const level = musicVolume * (status.narration === 'playing' || speechOverlay ? DUCKED_MUSIC_LEVEL : MUSIC_LEVEL);

    if (!musicGain) {
      music.element.volume = level;
      return;
    }

    const now = context.currentTime;
    musicGain.gain.cancelScheduledValues(now);
    musicGain.gain.setTargetAtTime(level, now, 0.075);
  }

  function report(channel, state) {
    if (state === 'error' || state === 'blocked') {
      if (channel === narration) wantsNarration = false;
      else wantsMusic = false;
    }
    if (status[channel.name] === state) return;
    status[channel.name] = state;
    if (channel === narration) applyMusicLevel();
    onChange?.({ ...status });
  }

  function releasePrime() {
    if (!primeUrl) return;
    URL.revokeObjectURL(primeUrl);
    primeUrl = undefined;
  }

  function wantsPlayback(channel) {
    return !backgrounded && (channel === narration ? wantsNarration : wantsMusic && !suspended);
  }

  function resumeMixer() {
    if (!backgrounded && context && context.state !== 'running') context.resume().catch(() => {});
  }

  function prepareMixer() {
    const AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (AudioContext && !context) {
      try {
        const mixer = new AudioContext();
        const gain = mixer.createGain();
        const source = mixer.createMediaElementSource(music.element);
        source.connect(gain);
        gain.connect(mixer.destination);
        music.element.volume = 1;
        context = mixer;
        musicGain = gain;
      } catch {
        // Native audio still works if a browser cannot create the mixer.
      }
    }
    applyMusicLevel();
    resumeMixer();
  }

  function unlock() {
    resumeMixer();
    // Priming an already loaded page would discard the listener's position.
    if (backgrounded || narrationActivated || activating || narration.element === spoken ||
        (narration.url && (wantsNarration || narration.element.currentTime > 0))) return;

    activating = true;
    primeUrl ||= silentWaveUrl();
    narration.element.src = primeUrl;
    narration.element.play().then(() => {
      narrationActivated = true;
    }).catch(() => {
      // The visible playback control can retry in a direct click.
    }).finally(() => {
      activating = false;
    });
  }

  function clearChannel(channel) {
    channel.sourceVersion++;
    channel.playVersion++;
    channel.path = null;
    channel.url = null;
    channel.resolving = false;
    if (channel.element === spoken) {
      spoken.load();
      channel.element = recorded;
    }
    if (channel === narration && primeUrl) return;
    channel.element.pause();
    channel.element.removeAttribute('src');
    channel.element.load();
  }

  function play(channel, restart = false) {
    if (!channel.url || !wantsPlayback(channel)) return;
    const { element } = channel;
    if (channel === narration && primeUrl) {
      element.src = channel.url;
      releasePrime();
    }
    if (channel === narration) {
      if (element === recorded) applyRecordedRate();
      // A clip or visibility event can interrupt the browser between the last
      // sample and its queued ended event. Resuming must not loop the page.
      if (!restart && element.ended && status.narration === 'paused') {
        finishNarration();
        return;
      }
    }
    if (restart) {
      if (element === spoken) spoken.pause();
      resetTime(element);
    }
    const version = ++channel.playVersion;

    report(channel, 'loading');
    element.play().then(() => {
      if (version !== channel.playVersion || !wantsPlayback(channel)) return;
      if (channel === narration && element.ended) return finishNarration();
      if (element === recorded) narrationActivated = true;
      report(channel, channel === narration ? 'playing' : 'on');
    }).catch(error => {
      if (version === channel.playVersion && wantsPlayback(channel)) {
        report(channel, error.name === 'NotAllowedError' ? 'blocked' : 'error');
      }
    });
  }

  async function load(channel, path, startAt = 0) {
    clearChannel(channel);
    if (!path) {
      report(channel, 'unavailable');
      return;
    }

    channel.path = path;
    channel.resolving = true;
    const version = channel.sourceVersion;
    report(channel, 'loading');

    try {
      const synthesize = channel === narration && path.startsWith('speech:');
      const url = synthesize ? path : await resolveAsset(path);
      if (version !== channel.sourceVersion) return;
      channel.resolving = false;
      if (!url) throw new Error('Missing audio source');

      channel.url = url;
      if (synthesize) {
        recorded.pause();
        channel.element = spoken;
        spoken.load(path);
      } else channel.element.src = url;
      if (channel === narration) {
        releasePrime();
        if (!synthesize) applyRecordedRate();
      }
      if (startAt > 0 && Number.isFinite(startAt)) {
        channel.element.currentTime = startAt;
      }
      report(channel, channel === narration ? (status.narration === 'paused' ? 'paused' : 'ready') : 'off');
      if (wantsPlayback(channel)) play(channel);
    } catch {
      if (version === channel.sourceVersion) {
        channel.resolving = false;
        report(channel, 'error');
      }
    }
  }

  function setPage(path, { autoplay = false, startAt = 0 } = {}) {
    wantsNarration = autoplay && Boolean(path);
    return load(narration, path, startAt);
  }

  function stopNarration() {
    wantsNarration = false;
    narration.playVersion++;
    if (!primeUrl) {
      narration.element.pause();
      resetTime(narration.element);
    }
    if (narration.url && status.narration !== 'error') report(narration, 'ready');
  }

  function startNarration(restart) {
    if (!narration.path) return;
    if (!restart && wantsNarration && !narration.element.paused) return;
    wantsNarration = true;
    if (restart && backgrounded) resetTime(narration.element);
    resumeMixer();
    if (narration.resolving) report(narration, 'loading');
    else if (narration.url && !narration.element.error) play(narration, restart);
    else load(narration, narration.path);
  }

  function pauseNarration() {
    if (!wantsNarration) return;
    wantsNarration = false;
    narration.playVersion++;
    narration.element.pause();
    report(narration, 'paused');
  }

  function toggleNarration() {
    if (wantsNarration) pauseNarration();
    else startNarration(status.narration === 'ended');
  }

  // Keep the user's playback choices across a tab switch, including a play()
  // still waiting for data. A manual pause or page change can replace them.
  function setBackgrounded(hidden) {
    if (backgrounded === hidden) return;
    backgrounded = hidden;
    if (hidden) {
      for (const channel of [narration, music]) {
        channel.playVersion++;
        channel.element.pause();
      }
      if (wantsNarration) report(narration, 'paused');
      if (wantsMusic) report(music, 'off');
      return;
    }
    if (wantsPlayback(music) || wantsPlayback(narration)) resumeMixer();
    if (wantsPlayback(music)) play(music);
    if (wantsPlayback(narration)) play(narration);
  }

  function getNarrationProgress() {
    if (!narration.url || primeUrl) return 0;
    if (status.narration === 'ended') return 1;
    const { duration, currentTime } = narration.element;
    return Number.isFinite(duration) && duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  }

  function setMusic(path) {
    suspended = false;
    if (path !== music.path) return load(music, path);
    if (wantsMusic && music.url && music.element.paused) play(music);
  }

  function toggleMusic() {
    if (!music.path) return;

    if (wantsMusic && !suspended) {
      wantsMusic = false;
      music.playVersion++;
      music.element.pause();
      report(music, 'off');
      return;
    }

    wantsMusic = true;
    suspended = false;
    prepareMixer();
    if (music.resolving) report(music, 'loading');
    else if (music.url && !music.element.error) play(music);
    else load(music, music.path);
  }

  function pause() {
    suspended = true;
    stopNarration();
    music.playVersion++;
    music.element.pause();
    if (music.url && status.music !== 'error') report(music, 'off');
  }

  function finishNarration() {
    wantsNarration = false;
    report(narration, 'ended');
    onNarrationEnded?.();
  }
  function endNarration(event) {
    if (event.target !== narration.element || primeUrl || !narration.element.ended || status.narration !== 'playing') return;
    finishNarration();
  }
  recorded.addEventListener('ended', endNarration);
  spoken.addEventListener('ended', endNarration);
  spoken.addEventListener('error', () => {
    if (narration.element === spoken) report(narration, 'error');
  });

  narration.element.addEventListener('pause', () => {
    if (narration.element === recorded && !primeUrl && recorded.paused && !recorded.ended && status.narration === 'playing') {
      wantsNarration = false;
      report(narration, 'paused');
    }
  });

  music.element.addEventListener('pause', () => {
    if (music.element.paused && status.music === 'on' && !backgrounded && !suspended) {
      wantsMusic = false;
      report(music, 'off');
    }
  });

  for (const channel of [narration, music]) {
    channel.element.addEventListener('error', () => {
      if (channel.url && channel.element !== spoken && channel.element.error && !(channel === narration && primeUrl)) {
        report(channel, 'error');
      }
    });
  }

  return {
    getStatus: () => ({ ...status }),
    getNarrationTime: () => narration.url && !primeUrl ? narration.element.currentTime : 0,
    getNarrationProgress,
    setNarrationRate,
    isNarrationRequested: () => wantsNarration,
    setBackgrounded,
    unlock,
    setPage,
    stopNarration,
    pauseNarration,
    resumeNarration() {
      if (status.narration !== 'ended') startNarration(false);
    },
    setSpeechOverlay(active) {
      speechOverlay = active;
      applyMusicLevel();
    },
    toggleNarration,
    replayNarration: () => startNarration(true),
    setMusic,
    setMusicVolume(value) {
      const level = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
      if (musicVolume === level) return;
      musicVolume = level;
      applyMusicLevel();
    },
    toggleMusic,
    pause,
    setResolver(next) {
      clearChannel(narration);
      clearChannel(music);
      resolveAsset = next;
      wantsNarration = false;
      report(narration, 'unavailable');
      report(music, 'unavailable');
    },
  };
}
