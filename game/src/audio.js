// WebAudio-synthesised sound: no files, no network. Everything is guarded, so a browser
// without audio (or a headless screenshot run) simply stays silent.

export function createAudio() {
  let context = null;
  let master = null;
  let drone = null;
  let enabled = true;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.35;
      master.connect(context.destination);
    } catch {
      context = null;
    }
    return context;
  }

  /** Must be called from a user gesture at least once; resumes a suspended context. */
  function unlock() {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    startDrone();
  }

  function startDrone() {
    const ctx = ensure();
    if (!ctx || drone !== null) return;
    try {
      drone = ctx.createGain();
      drone.gain.value = 0.045;
      const low = ctx.createOscillator();
      low.type = 'sawtooth';
      low.frequency.value = 55;
      const lowFilter = ctx.createBiquadFilter();
      lowFilter.type = 'lowpass';
      lowFilter.frequency.value = 220;
      low.connect(lowFilter);
      lowFilter.connect(drone);
      const fifth = ctx.createOscillator();
      fifth.type = 'triangle';
      fifth.frequency.value = 82.5;
      fifth.connect(drone);
      drone.connect(master);
      low.start();
      fifth.start();
    } catch {
      drone = null;
    }
  }

  function tone(freq, dur, type, vol, slideTo) {
    const ctx = ensure();
    if (!ctx || !enabled) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Silence is always acceptable.
    }
  }

  function noise(dur, vol, filterFreq) {
    const ctx = ensure();
    if (!ctx || !enabled) return;
    try {
      const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = filterFreq;
      const gain = ctx.createGain();
      gain.gain.value = vol;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      src.start();
    } catch {
      // Silence is always acceptable.
    }
  }

  const sfx = {
    /** A sword hit: a thwack plus a falling tone. */
    hit() {
      noise(0.12, 0.5, 900);
      tone(220, 0.14, 'square', 0.25, 90);
    },
    /** A critical hit: brighter, with a chime. */
    crit() {
      noise(0.16, 0.6, 1400);
      tone(330, 0.12, 'square', 0.3, 110);
      tone(880, 0.3, 'sine', 0.3, 1320);
    },
    /** A blocked blow: a metallic clink. */
    guard() {
      tone(1200, 0.08, 'square', 0.18, 900);
      tone(1800, 0.12, 'sine', 0.12);
    },
    /** A special move: a rising sweep and a boom. */
    special() {
      tone(180, 0.5, 'sawtooth', 0.3, 720);
      noise(0.4, 0.4, 500);
      tone(90, 0.35, 'sine', 0.4, 45);
    },
    /** A provoke: a short taunting whistle. */
    provoke() {
      tone(660, 0.09, 'sine', 0.25, 990);
      tone(990, 0.12, 'sine', 0.2, 660);
    },
    /** A click / menu move. */
    click() {
      tone(520, 0.05, 'sine', 0.2);
    },
    /** A duel won: a little fanfare. */
    fanfare() {
      [523, 659, 784, 1047].forEach((f, i) => {
        setTimeout(() => tone(f, 0.22, 'triangle', 0.3), i * 110);
      });
    },
    /** A duel lost: a low descending phrase. */
    defeat() {
      [392, 330, 262, 196].forEach((f, i) => {
        setTimeout(() => tone(f, 0.3, 'triangle', 0.25), i * 140);
      });
    },
  };

  return {
    unlock,
    sfx,
    setEnabled(value) {
      enabled = value;
      if (master) master.gain.value = value ? 0.35 : 0;
    },
  };
}
