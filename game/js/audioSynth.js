// Every sound is synthesised at run time; the game ships no audio files. The parry bell climbs a
// pentatonic scale with each blade bounced, which is the game's whole reward loop in one line of
// state: a wrong note would tell the player the parry landed badly.

const PENTATONIC = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

export function createAudio() {
  let ctx = null;
  let master = null;
  let bed = null;
  let enabled = true;
  let silent = false;
  let parryStep = 0;
  let failed = false;

  function ensure() {
    if (failed) return null;
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) {
        failed = true;
        return null;
      }
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.34;
      master.connect(ctx.destination);
      return ctx;
    } catch {
      failed = true;
      return null;
    }
  }

  function note(frequency, when, duration, type = 'sine', gain = 0.22, detune = 0) {
    if (silent) return;
    const audio = ensure();
    if (!audio || !enabled) return;
    const osc = audio.createOscillator();
    const env = audio.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.detune.value = detune;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(env).connect(master);
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }

  function noiseBurst(when, duration, gain, filterHz, type = 'bandpass') {
    if (silent) return;
    const audio = ensure();
    if (!audio || !enabled) return;
    const frames = Math.max(1, Math.floor(audio.sampleRate * duration));
    const buffer = audio.createBuffer(1, frames, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < frames; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / frames);
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterHz;
    const env = audio.createGain();
    env.gain.value = gain;
    source.connect(filter).connect(env).connect(master);
    source.start(when);
  }

  const base = 196; // G3

  return {
    /** Browsers leave the graph running in a hidden tab; stop it rather than play to nobody. */
    suspend() {
      try {
        if (ctx && ctx.state === 'running') void ctx.suspend();
      } catch {
        /* nothing to suspend yet */
      }
    },
    resume() {
      try {
        if (ctx && ctx.state === 'suspended') void ctx.resume();
      } catch {
        /* a context that refuses to resume stays silent */
      }
    },
    get enabled() {
      return enabled;
    },

    /** Staged runs are silent: a simulated minute would otherwise queue hundreds of voices. */
    silence(on) {
      silent = on;
    },

    toggle() {
      enabled = !enabled;
      if (master) master.gain.value = enabled ? 0.34 : 0;
      return enabled;
    },

    unlock() {
      ensure();
    },

    /** The parry bell: a rising pentatonic ping, one step per blade bounced in a chain. */
    parry(chain = 0) {
      if (silent) return;
      const audio = ensure();
      if (!audio) return;
      const step = PENTATONIC[Math.min(PENTATONIC.length - 1, chain + parryStep % 4)];
      parryStep += 1;
      const freq = 440 * Math.pow(2, step / 12);
      const now = audio.currentTime;
      note(freq, now, 0.5, 'sine', 0.2);
      note(freq * 2.01, now, 0.24, 'triangle', 0.07);
      note(freq * 0.5, now + 0.01, 0.42, 'sine', 0.09);
    },

    resetParryScale() {
      parryStep = 0;
    },

    /** The turkey's war gobble: a wobbling saw through a low-pass, which reads as a bird. */
    gobble() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const filter = audio.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(120, now + 0.18);
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.28, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
      osc.connect(filter).connect(gain).connect(master);
      osc.start(now);
      osc.stop(now + 0.3);
    },

    hit() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      noiseBurst(now, 0.24, 0.4, 900);
      note(70, now, 0.3, 'square', 0.16);
    },

    pickup() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      note(880, now, 0.14, 'triangle', 0.12);
      note(1320, now + 0.05, 0.12, 'triangle', 0.09);
    },

    dash() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      noiseBurst(audio.currentTime, 0.3, 0.24, 2400, 'highpass');
    },

    whoosh() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      noiseBurst(audio.currentTime, 0.18, 0.16, 3200, 'highpass');
    },

    /** The oven dial: a short metal clank, deliberately louder than a footstep. */
    turn() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      noiseBurst(now, 0.12, 0.22, 1400);
      note(82, now, 0.18, 'square', 0.12);
      note(56, now + 0.04, 0.3, 'sine', 0.09);
    },

    /** The vent: a filtered hiss that covers the next footstep and pulls Silas to the oven. */
    steam() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      noiseBurst(now, 0.8, 0.18, 680, 'highpass');
      note(146, now + 0.02, 0.55, 'sine', 0.045);
    },

    /** A low, wordless cue when Silas's attention rises. Level 1 is the full spotted sting. */
    alert(level = 0) {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      const lift = Math.max(0, Math.min(2, level));
      note(118 + lift * 34, now, 0.36, 'triangle', 0.12);
      note(176 + lift * 48, now + 0.09, 0.26, 'sine', 0.07);
    },

    /** A four-note square arpeggio for the scene cut: the cartridge clearing its throat. */
    sting(kind = 'gate') {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      const steps =
        kind === 'win'
          ? [523, 659, 784, 1047]
          : kind === 'lose'
            ? [392, 330, 262, 196]
            : [392, 523, 659, 784];
      steps.forEach((freq, index) => note(freq, now + index * 0.085, 0.1, 'square', 0.07));
      noiseBurst(now, 0.16, 0.05, 2400, 'highpass');
    },

    /** Ducking into the hay: a soft, low thump with a little straw rustle. */
    hide() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      note(92, now, 0.22, 'sine', 0.16);
      noiseBurst(now, 0.16, 0.06, 620);
    },

    /** The chef starts turning over the lane: boots and a low interrogating hum. */
    search() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      noiseBurst(now, 0.4, 0.1, 700);
      note(132, now + 0.05, 0.34, 'triangle', 0.08);
      note(110, now + 0.2, 0.3, 'sine', 0.06);
    },

    /** The oven bed: a filtered noise loop that the kitchen act fades in and out. */
    bed(on) {
      if (silent) return;
      const audio = ensure();
      if (!audio || failed) return;
      // An audio node throwing must never take the run down with it.
      try {
        if (!on) {
          if (bed) bed.gain.linearRampToValueAtTime(0.0001, audio.currentTime + 0.6);
          return;
        }
        if (bed) return;
        const frames = audio.sampleRate * 2;
        const buffer = audio.createBuffer(1, frames, audio.sampleRate);
        const data = buffer.getChannelData(0);
        for (let index = 0; index < frames; index += 1) data[index] = Math.random() * 2 - 1;
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const filter = audio.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        bed = audio.createGain();
        bed.gain.value = 0.0001;
        source.connect(filter).connect(bed).connect(master);
        source.start();
        bed.gain.linearRampToValueAtTime(0.09, audio.currentTime + 1.5);
      } catch {
        failed = true;
      }
    },

    fanfare(win) {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      const sequence = win ? [0, 4, 7, 12] : [0, -3, -5, -12];
      sequence.forEach((step, index) => {
        note(base * Math.pow(2, step / 12), now + index * 0.14, 0.5, 'triangle', 0.18);
      });
    },
  };
}
