'use strict';

// Acoustic targets for the game mix.
const SHOT_PROFILES = {
  // Edge (Hz), body (Hz), decay (s), weight, level, recorded layer.
  kar98k:      infantryShot(5700, 235, 0.048, 0.42, 0.68, 'rifle', 0.77, 1.02, 0.29),
  garand:      infantryShot(4900, 220, 0.053, 0.48, 0.68, 'garand', 0.90),
  springfield: infantryShot(5200, 200, 0.060, 0.52, 0.70, 'rifle', 0.81, 0.93, 0.32),
  mosin:       infantryShot(6500, 255, 0.049, 0.42, 0.70, 'rifle', 0.73, 1.13, 0.27),
  mp40:        infantryShot(3700, 320, 0.025, 0.46, 0.44, 'smg-attack', 0.77, 1.04),
  thompson:    infantryShot(2900, 245, 0.034, 0.64, 0.48, 'smg-attack', 0.69, 0.80),
  ppsh:        infantryShot(6700, 415, 0.022, 0.33, 0.45, 'smg-attack', 0.61, 1.29),
  mg42:        infantryShot(6800, 300, 0.036, 0.52, 0.54, 'auto-attack', 0.82, 1.08),
  mg34:        shot(4200, 255, 0.044, 0.53, 0.50),
  m1919:       infantryShot(4350, 215, 0.045, 0.68, 0.55, 'auto-attack', 0.69, 0.86),
  m1919_coax:  shot(3750, 265, 0.052, 0.55, 0.49),
  dp27:        infantryShot(5100, 265, 0.040, 0.50, 0.53, 'auto-attack', 0.72, 0.97),
  dt:          shot(4300, 285, 0.051, 0.52, 0.49),
  m9a1:        infantryShot(2800, 190, 0.063, 0.61, 0.60, 'rifle', 0.51, 0.83),
  bazooka_m9:  { ...shot(2650, 285, 0.082, 0.36, 0.60), exhaust: 0.083 },
  panzerschreck: { ...shot(3400, 205, 0.111, 0.52, 0.74), exhaust: 0.156 },
  ptrd:        infantryShot(5800, 140, 0.092, 0.69, 0.87, 'rifle', 0.64, 0.80),
  kwk30:       { ...shot(2900, 146, 0.075, 0.79, 0.83, 'autocannon-a', 0.91, 1.07), autocannon: true },
  kwk38:       { ...shot(3300, 162, 0.071, 0.76, 0.84, 'autocannon-b', 0.91, 1.12), autocannon: true },
  m6:          shot(3900, 138, 0.084, 0.66, 0.79, 'cannon', 0.27, 1.47),
  twenty_k:    shot(4250, 122, 0.099, 0.68, 0.82, 'cannon', 0.32, 1.34),
  m1_57:       shot(4550, 108, 0.115, 0.68, 0.87, 'cannon', 0.35, 1.26),
  m3_75:       shot(3350,  89, 0.135, 0.74, 0.91, 'cannon', 0.40, 1.09),
  kwk40:       shot(4150,  84, 0.135, 0.72, 0.95, 'cannon', 0.43, 1.04),
  pak40:       shot(5200, 101, 0.125, 0.69, 0.96, 'cannon', 0.41, 1.13),
  zis3:        shot(4700,  96, 0.131, 0.70, 0.94, 'cannon', 0.39, 1.17),
  zis_s53:     shot(3850,  78, 0.157, 0.78, 0.99, 'cannon', 0.43, 0.98),
  kwk36:       shot(4000,  73, 0.164, 0.81, 1.04, 'cannon', 0.45, 0.93),
  m3_90:       shot(3550,  69, 0.171, 0.79, 1.03, 'cannon', 0.45, 0.89),
  lefh18:      shot(2250,  62, 0.209, 0.85, 1.04, 'howitzer', 0.47, 1.04),
  m2a1:        shot(2630,  67, 0.201, 0.81, 1.03, 'howitzer', 0.48),
  d25t:        shot(3650,  53, 0.219, 0.91, 1.12, 'cannon', 0.47, 0.77),
  m30:         shot(1900,  49, 0.250, 0.93, 1.10, 'howitzer', 0.51, 0.81),
};

function shot(edge, body, decay, weight, level, recording, blend = 0, rate = 1) {
  return { edge, body, decay, weight, level, recording, blend, rate };
}

function infantryShot(edge, body, decay, weight, level, recording, blend, rate = 1, boltDelay = 0) {
  return { ...shot(edge, body, decay, weight, level, recording, blend, rate),
    infantry: true, mechanism: boltDelay ? 'rifle-bolt' : undefined, boltDelay };
}

// A short pressure pulse, turbulent gas and quieter outdoor reflections.
// Render each variant once into a mono buffer for spatial playback.
function renderShot(ctx, profile, seed, recording, mechanism) {
  const { edge, body, decay, weight, exhaust = 0, blend, rate, infantry, boltDelay } = profile;
  const sampleRate = 24000;
  const random = RNG(seed);
  const boltStart = mechanism ? boltDelay + 0.054 * random() : 0;
  const length = Math.max(0.18 + decay * 3.8, boltStart + (mechanism?.duration || 0));
  const buffer = ctx.createBuffer(1, Math.ceil(length * sampleRate), sampleRate);
  const samples = buffer.getChannelData(0);
  const pole = hz => 1 - Math.exp(-2 * Math.PI * hz / sampleRate);
  const edgePole = pole(edge), bodyPole = pole(body), airPole = pole(760);
  const pulseWidth = 0.00055 + decay * 0.014;
  const recorded = recording?.getChannelData(0);
  const recordedStep = recording ? recording.sampleRate * rate / sampleRate : 0;
  const bolt = mechanism?.getChannelData(0);
  const mix = recorded ? blend : 0;
  let high = 0, low = 0, air = 0, echo = 0, peak = 0;
  const firstEcho = Math.round((0.032 + decay * 0.14 + random() * 0.015) * sampleRate);
  const secondEcho = firstEcho + Math.round((0.044 + decay * 0.22) * sampleRate);

  for (let i = 0; i < samples.length; i++) {
    const time = i / sampleRate;
    const noise = random() * 2 - 1;
    high += edgePole * (noise - high);
    low += bodyPole * (noise - low);
    air += airPole * (noise - air);

    const phase = time / pulseWidth;
    const pulse = phase * (2 - phase) * Math.exp(-phase);
    const crack = (high - air * 0.6) * Math.exp(-time / (0.004 + decay * (infantry ? 0.085 : 0.16)));
    const pressure = (1.45 * low + 0.19 * air) * Math.exp(-time / decay);
    const gas = exhaust && (high - low) * (1 - Math.exp(-time / 0.012)) * Math.exp(-time / exhaust);
    const dry = pulse * (0.66 - weight * 0.23) + crack * (1 - weight * 0.52) + weight * pressure + 0.65 * gas;

    const position = i * recordedStep;
    const sampleIndex = Math.floor(position);
    const field = recorded && sampleIndex + 1 < recorded.length
      ? recorded[sampleIndex] + (recorded[sampleIndex + 1] - recorded[sampleIndex]) * (position - sampleIndex)
      : 0;
    const reflected = (infantry ? 0.26 : 0.21) * (samples[i - firstEcho] || 0) + 0.12 * (samples[i - secondEcho] || 0);
    echo += airPole * (reflected - echo);
    const fade = Math.min(1, i / 6, (samples.length - i - 1) / 480);
    const boltIndex = mechanism && Math.floor((time - boltStart) * mechanism.sampleRate);
    const action = bolt ? (bolt[boltIndex] || 0) * 0.14 : 0;
    const sample = (dry * (1 - mix * 0.75) + field * mix + echo + action) * fade;
    samples[i] = sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  const normalize = 0.86 / peak;
  for (let i = 0; i < samples.length; i++) samples[i] *= normalize;
  return buffer;
}
