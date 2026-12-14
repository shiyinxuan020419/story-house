// Cues may split a sound into several tokens (咔/嚓, ば/りん). Locate the
// onset in the actual script, then take the corresponding recording's time.
const events = {
  rabbit: [/砰|\bthump\b|\bboum\b|\bpum\b|ドン/iu, 'impact', 'stump'],
  boat2: [/扑通|\bsplash\b|\bplouf\b|\bchof\b|どぼーん/iu, 'splash', 'sword'],
  jar5: [/咔嚓|\bcrack?\b|ばりん/iu, 'clay', 'jar'],
};
export function sceneBeat({id, text, cues}) {
  if (!Object.hasOwn(events, id) || !cues?.length) return null;
  const [soundWord, sound, target] = events[id];
  const pos = text.search(soundWord);
  const onset = cues.find(c => c.from <= pos && pos < c.to);
  if (!(onset?.start > 0)) return null;
  return { impact: onset.start, sound, target };
}

// Short synthesized transients. Generate them only when effects are enabled.
export function playSceneSound(context, output, kind) {
  const splash = kind === 'splash';
  const length = splash ? .68 : .38;
  const hz = context.sampleRate;
  const buffer = context.createBuffer(1, Math.ceil(length * hz), hz);
  const samples = buffer.getChannelData(0);
  const tau = Math.PI * 2;
  let seed = 3519, low = 0, mid = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / hz;
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    const noise = seed / 2147483648;
    low += (noise - low) * (1 - Math.exp(-tau * 620 / hz));
    mid += (noise - mid) * (1 - Math.exp(-tau * 4800 / hz));
    if (splash) {
      const wave = (1 - Math.exp(-t * 110)) * Math.exp(-t * 7.8);
      samples[i] = wave * (.32 * low + .115 * mid + .105 * Math.sin(tau * (97 + 152 * t) * t) * Math.exp(-t * 17));
    } else {
      samples[i] = (.14 * Math.sin(tau * 284 * t) + .11 * Math.sin(tau * 793 * t)) * Math.exp(-t * 30)
        + .31 * (mid - low) * Math.exp(-t * 87);
    }
  }
  const ringing = splash ? [[.068,443],[.134,765],[.208,564],[.31,925],[.4,683]] :
    [[.027,1104],[.062,1567],[.13,989],[.206,1322]];
  for (const [at, pitch] of ringing) {
    const start = Math.round(at * hz);
    for (let j = start; j < samples.length; j++) {
      const t = (j - start) / hz;
      const f = pitch * (splash ? 1 + 4.3 * t : 1);
      samples[j] += .067 * Math.sin(tau * f * t) * Math.exp(-t * 49) * Math.min(t * 700, 1);
    }
  }
  const src = context.createBufferSource();
  src.buffer = buffer;
  src.connect(output);
  src.start();
}

// The second phrase and the recorded plop are anchors in each translation.
// Keep the last part of the fall at natural speed, including on long lines.
export function woodlandClock({id, text, cues}, now, onDrop) {
  if (!/^(race|crow)[1-6]$/.test(id) || !cues?.length) return null;
  const end = cues.at(-1).end;
  if (!(end > 3)) return null;
  const line = text.indexOf('\n');
  const second = (line < 0 ? null : cues.find(c => c.from > line)?.start) ?? end * .5;
  const pos = text.search(/噗通|\bplop\b|ぽちゃん|\bplouf\b|\bploc\b/iu);
  const plop = cues.find(c => c.from <= pos && pos < c.to)?.start ?? second + (end-second)*.48;
  const plans = {
    race1: [[second,1.84],[end,5.7]],
    race2: [[second*.40,.31],[second*.94,2.68],[end,6.4]],
    race3: [[second*.36,.95],[second+(end-second)*.29,2.46],[second+(end-second)*.60,3.63],[end,5.35]],
    race4: [[second,2.88],[second+(end-second)*.63,4.4],[end,5.6]],
    race5: [[second*.24,.23],[second*.46,1.04],[second,2.05],[second+(end-second)*.42,3.62],[end,5.95]],
    race6: [[second,1.19],[second+(end-second)*.54,2.54],[end,4.04]],
    crow2: [[second,.72],[second+.82,1.33],[end,5.95]],
    crow3: [[second*.36,1.46],[second,3.44],[end,6.94]],
    crow4: [[second,1.84],[second+.44,2.20],[plop-.39,3.30],[plop,3.69],[end,4.98]],
    crow5: [[end*.225,1.99],[end*.523,4.74],[end*.811,7.48],[end,8.86]],
    crow6: [[second*.49,1.46],[second-.23,4.38],[second,4.61],[end-.45,6.92],[end,7.37]],
  };
  const points = [[0,0], ...(plans[id] ?? [[end,end]])];
  const drops = id==='crow4' ? [3.69] : id==='crow5' ? [1.99,4.74,7.48] : [];
  let previous;
  return () => {
    const time = now();
    let i = 1;
    while (i < points.length-1 && time > points[i][0]) i++;
    const [a,x] = points[i-1], [b,y] = points[i];
    const t = x+(y-x)*Math.max(0,Math.min(1,(time-a)/Math.max(.001,b-a)));
    // Scrubbing, returning from the background or a restart must not replay old effects.
    if (t-previous < .35 && drops.some(hit => previous < hit && t >= hit)) onDrop?.();
    previous = t;
    return t;
  };
}
