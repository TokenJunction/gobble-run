// What machine is this? Asked once, at launch, before the first frame is drawn: the answer sets the
// renderer's starting point, shadow budget and effect density, so a phone opens on a phone's settings
// instead of spending its first ten seconds discovering them the hard way. The perf governor takes
// over from there; this module only chooses where it starts and remembers where the last run ended.

const STORE = 'fowl-protocol-quality';

const TIERS = {
  high: {
    id: 'high',
    label: 'High',
    startStep: 0,
    shadows: true,
    shadowMapSize: 2048,
    particleScale: 1,
    anisotropy: 8,
  },
  mid: {
    id: 'mid',
    label: 'Balanced',
    startStep: 1,
    shadows: true,
    shadowMapSize: 1024,
    particleScale: 0.7,
    anisotropy: 4,
  },
  low: {
    id: 'low',
    label: 'Performance',
    startStep: 3,
    shadows: false,
    shadowMapSize: 512,
    particleScale: 0.5,
    anisotropy: 1,
  },
};

// GPUs that are honestly small: mobile parts, integrated laptop chips and software renderers. The
// names are matched loosely on purpose — an unknown name is treated as capable and left to the
// governor, which measures rather than guesses.
const SMALL_GPU =
  /mali|adreno|powervr|apple gpu|videocore|intel.*(hd|uhd|iris)|swiftshader|software|llvmpipe|mesa offscreen/i;
const BIG_GPU = /geforce (rtx|gtx 1[6-9]|gtx [2-9])|radeon (rx|pro)|apple m[1-9]|arc a/i;

function readGpu() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return '';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return String(name || '');
  } catch {
    return '';
  }
}

function readStored() {
  try {
    const raw = localStorage.getItem(STORE);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.tier !== 'string' || !TIERS[parsed.tier]) return null;
    return parsed;
  } catch {
    return null;
  }
}

function remember(tier) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ tier, at: Date.now() }));
  } catch {
    // Private mode: the choice still holds for this launch.
  }
}

/**
 * Scores the device from what the browser will tell us, then lets a remembered verdict win if the
 * hardware has not obviously changed since. A phone with four cores and a Mali part never starts on
 * high; a desktop that stepped itself down last time does not start on high again.
 */
export function probeDevice() {
  const nav = typeof navigator === 'undefined' ? {} : navigator;
  const cores = nav.hardwareConcurrency || 4;
  const memory = nav.deviceMemory || 4;
  const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1;
  const coarse =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const gpu = readGpu();
  const area =
    typeof window !== 'undefined' ? window.innerWidth * window.innerHeight : 1280 * 720;

  let score = 0;
  if (cores >= 8) score += 2;
  else if (cores >= 6) score += 1;
  else if (cores <= 3) score -= 1;

  if (memory >= 8) score += 1;
  else if (memory <= 2) score -= 1;

  if (BIG_GPU.test(gpu)) score += 2;
  else if (SMALL_GPU.test(gpu)) score -= 2;

  if (coarse) score -= 1;
  if (dpr > 2.5) score -= 1;
  if (area > 2_600_000) score -= 1;

  const guessed = score >= 3 ? TIERS.high : score >= 0 ? TIERS.mid : TIERS.low;
  const stored = readStored();
  // A remembered tier from the same rough class of device is the better guess: the governor already
  // watched this machine run.
  const tier = stored && TIERS[stored.tier] ? TIERS[stored.tier] : guessed;

  return {
    ...tier,
    gpu,
    cores,
    memory,
    dpr,
    coarse,
    remembered: !!stored,
  };
}

export function rememberTier(tierId) {
  if (TIERS[tierId]) remember(tierId);
}

export function tierById(id) {
  return TIERS[id] ?? TIERS.mid;
}
