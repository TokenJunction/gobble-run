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

  // ---- the fuel track --------------------------------------------------------------------------
  // It starts the moment the run breaks 5 m and is scheduled off the audio clock rather than the frame
  // clock, so it stays in time when the framerate falls over. Nothing about it is a sample: the whole
  // thing is synthesised here, which is why the game still ships no audio files and why the pointer
  // stays off a copyrighted master. A local file at audio/fuel.mp3 is used instead when one is present.
  const FUEL_BPM = 126;
  const FUEL_STEPS = 64;
  const FUEL_ROOTS = [55, 43.65, 65.41, 49]; // A1, F1, C2, G1
  const FUEL_CHORDS = [
    [220, 261.63, 329.63], // Am
    [174.61, 220, 261.63], // F
    [196, 261.63, 329.63], // C
    [196, 246.94, 293.66], // G
  ];
  // The hook, on eighths: 32 notes, played twice per pass with the last phrase turned around.
  const FUEL_HOOK = [
    69, 0, 72, 0, 76, 0, 74, 72,
    69, 0, 0, 69, 65, 0, 67, 0,
    69, 0, 72, 0, 76, 0, 79, 76,
    74, 0, 72, 74, 69, 0, 0, 0,
  ];
  let fuel = null;
  let fuelTried = false;
  let fuelBuffer = null;

  const whistle = (audio, when, freq, length, gain) => {
    const osc = audio.createOscillator();
    const env = audio.createGain();
    const vib = audio.createOscillator();
    const vibGain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    vib.frequency.value = 5.6;
    vibGain.gain.value = freq * 0.006;
    vib.connect(vibGain).connect(osc.frequency);
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(gain, when + 0.03);
    env.gain.setValueAtTime(gain, when + Math.max(0.05, length - 0.06));
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(env).connect(fuel.gain);
    osc.start(when);
    osc.stop(when + length + 0.02);
    vib.start(when);
    vib.stop(when + length + 0.02);
  };

  const thump = (audio, when, gain) => {
    const osc = audio.createOscillator();
    const env = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(148, when);
    osc.frequency.exponentialRampToValueAtTime(44, when + 0.1);
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, when + 0.17);
    osc.connect(env).connect(fuel.gain);
    osc.start(when);
    osc.stop(when + 0.2);
  };

  const tick = (audio, when, gain, hz, length = 0.04) => {
    const frames = Math.max(1, Math.floor(audio.sampleRate * length));
    const buffer = audio.createBuffer(1, frames, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < frames; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / frames);
    }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = hz;
    const env = audio.createGain();
    env.gain.value = gain;
    source.connect(filter).connect(env).connect(fuel.gain);
    source.start(when);
  };

  const pluck = (audio, when, freq, length, gain) => {
    const osc = audio.createOscillator();
    const osc2 = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const env = audio.createGain();
    osc.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc.frequency.value = freq;
    osc2.frequency.value = freq;
    osc2.detune.value = 9;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, when);
    filter.frequency.exponentialRampToValueAtTime(700, when + length);
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(env).connect(fuel.gain);
    osc.start(when);
    osc2.start(when);
    osc.stop(when + length + 0.02);
    osc2.stop(when + length + 0.02);
  };

  const bass = (audio, when, freq, length, gain) => {
    const osc = audio.createOscillator();
    const filter = audio.createBiquadFilter();
    const env = audio.createGain();
    osc.type = 'square';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.value = 520;
    env.gain.setValueAtTime(0.0001, when);
    env.gain.exponentialRampToValueAtTime(gain, when + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, when + length);
    osc.connect(filter).connect(env).connect(fuel.gain);
    osc.start(when);
    osc.stop(when + length + 0.02);
  };

  /** One sixteenth of the track. The layer that plays is the fuel level: the faster he runs, the more of
   *  the arrangement is there, and the tempo creeps up with him. */
  function fuelStep(audio, when, step, level) {
    const bar = Math.floor((step % FUEL_STEPS) / 16);
    const beat = step % 16;
    const chord = FUEL_CHORDS[bar];
    const root = FUEL_ROOTS[bar];

    if (beat === 0 || beat === 8) thump(audio, when, 0.5);
    if (beat === 14 && level > 0.55) thump(audio, when, 0.3);
    if (beat % 4 === 2 && level > 0.2) tick(audio, when, 0.12 + level * 0.1, 7200, 0.035);
    if (beat === 4 || beat === 12) {
      tick(audio, when, 0.24, 1400, 0.12);
      thump(audio, when, 0.16);
    }
    if (level > 0.72 && beat % 2 === 1) tick(audio, when, 0.05, 9000, 0.02);

    // The bass walks the root on eighths, with the octave as the lift on the last of each four.
    if (beat % 2 === 0 && level > 0.15) {
      const octave = beat === 6 || beat === 14 ? 2 : 1;
      bass(audio, when, root * octave, 0.22, 0.09 + level * 0.05);
    }
    // The guitar-ish stabs sit on the offbeats, which is what makes the groove push instead of plod.
    if (beat === 2 || beat === 6 || beat === 10 || beat === 14) {
      for (const freq of chord) pluck(audio, when, freq, 0.16, 0.032);
    }
    if (level > 0.88 && beat === 0) {
      for (const freq of chord) pluck(audio, when, freq * 2, 1.4, 0.016);
    }

    // The hook arrives once he is really running, and it is the thing you remember afterwards.
    if (level > 0.34 && step % 2 === 0) {
      const note = FUEL_HOOK[(step / 2) % FUEL_HOOK.length];
      if (note) whistle(audio, when, 440 * Math.pow(2, (note - 69) / 12), 0.24, 0.1);
    }
  }

  function fuelSchedule() {
    const audio = ctx;
    if (!audio || !fuel) return;
    // A suspended context (a paused tab, a paused game) has a frozen clock: re-anchor instead of dumping
    // a minute of overdue notes into the first frame after it wakes up.
    if (audio.state !== 'running') {
      fuel.nextTime = audio.currentTime + 0.08;
      return;
    }
    const horizon = audio.currentTime + 0.4;
    let guard = 0;
    while (fuel.nextTime < horizon && guard < 64) {
      const tempo = FUEL_BPM + 12 * fuel.level;
      fuelStep(audio, fuel.nextTime, fuel.step, fuel.level);
      fuel.nextTime += 60 / tempo / 4;
      fuel.step = (fuel.step + 1) % FUEL_STEPS;
      guard += 1;
    }
  }

  /** Plays a decoded file track, if there is one, in place of the synth. */
  function startFuelFile(audio) {
    if (!fuel || !fuelBuffer) return;
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    source.buffer = fuelBuffer;
    source.loop = true;
    gain.gain.value = 0.0001;
    source.connect(gain).connect(master);
    source.start();
    gain.gain.linearRampToValueAtTime(0.55, audio.currentTime + 1.2);
    if (fuel.timer) clearInterval(fuel.timer);
    fuel.timer = null;
    fuel.file = { source, gain };
  }

  /** If the player has dropped a licensed track at audio/fuel.mp3, that is the song that plays. */
  async function tryFuelFile(audio) {
    if (fuelTried) return;
    fuelTried = true;
    try {
      const response = await fetch('audio/fuel.mp3', { cache: 'no-store' });
      if (!response.ok) return;
      const buffer = await audio.decodeAudioData(await response.arrayBuffer());
      if (!buffer) return;
      fuelBuffer = buffer;
      if (fuel) startFuelFile(audio);
    } catch {
      // No file, or one this browser will not decode: the synth is the track.
    }
  }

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

    /** Silas talks: three low vowels with the pitch falling out of them, no words in it. */
    mutter() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      [0, 0.13, 0.3].forEach((offset, index) => {
        note(126 - index * 8, now + offset, 0.16, 'sawtooth', 0.05, 4);
        note(252 - index * 16, now + offset, 0.1, 'triangle', 0.02);
      });
      noiseBurst(now + 0.02, 0.22, 0.025, 420);
    },

    /** The gates: two low hits, chest first, before the cleaver is even in shot. */
    don() {
      if (silent) return;
      const audio = ensure();
      if (!audio || !enabled) return;
      const now = audio.currentTime;
      [0, 0.2].forEach((offset, index) => {
        const freq = index === 0 ? 66 : 50;
        note(freq, now + offset, 0.55, 'sine', 0.24);
        note(freq * 2, now + offset, 0.18, 'triangle', 0.07);
        noiseBurst(now + offset, 0.18, 0.08, 260);
      });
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

    /**
     * Starts the fuel track. Idempotent: the run calls it every frame past 5 m and only the first call
     * does anything.
     */
    fuelStart() {
      if (silent) return;
      const audio = ensure();
      if (!audio || failed || fuel) return;
      try {
        const gain = audio.createGain();
        gain.gain.value = 0.0001;
        gain.connect(master);
        fuel = { gain, step: 0, level: 0.4, nextTime: audio.currentTime + 0.06, timer: null, file: null };
        gain.gain.linearRampToValueAtTime(0.2, audio.currentTime + 1.4);
        if (fuelBuffer) {
          startFuelFile(audio);
        } else {
          fuel.timer = setInterval(fuelSchedule, 80);
          fuelSchedule();
          void tryFuelFile(audio);
        }
      } catch {
        failed = true;
      }
    },

    fuelStop(fade = 0.5) {
      if (!fuel) return;
      const audio = ctx;
      const current = fuel;
      fuel = null;
      if (current.timer) clearInterval(current.timer);
      if (!audio) return;
      try {
        const now = audio.currentTime;
        current.gain.gain.cancelScheduledValues(now);
        current.gain.gain.setValueAtTime(Math.max(0.0001, current.gain.gain.value), now);
        current.gain.gain.linearRampToValueAtTime(0.0001, now + fade);
        if (current.file) {
          const { source, gain } = current.file;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
          gain.gain.linearRampToValueAtTime(0.0001, now + fade);
          try {
            source.stop(now + fade + 0.05);
          } catch {
            /* already stopped */
          }
        }
        setTimeout(() => {
          try {
            current.gain.disconnect();
          } catch {
            /* the graph is gone already */
          }
        }, (fade + 0.3) * 1000);
      } catch {
        /* a graph that will not fade is still a graph that has stopped */
      }
    },

    /** 0 to 1: how hard he is running. Layers come in and the tempo lifts with it. */
    fuelLevel(value) {
      if (fuel) fuel.level = Math.max(0, Math.min(1, value));
    },

    get fuelPlaying() {
      return !!fuel;
    },

    get fuelBpm() {
      return Math.round(FUEL_BPM + 12 * (fuel ? fuel.level : 0.4));
    },

    /** Where we are in the bar, 0 to 1, for the beat lights on the HUD. */
    get fuelPhase() {
      return fuel && !fuel.file ? (fuel.step % 16) / 16 : 0;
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
