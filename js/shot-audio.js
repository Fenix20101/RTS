'use strict';

// Acoustic targets for the game mix. Frequencies, envelopes and levels are
// tuned by ear and are not measurements of the original weapons.
const SHOT_PROFILES = {
  // Edge (Hz), body (Hz), decay (s), weight, level, recorded layer.
  kar98k:      shot(5600, 245, 0.045, 0.42, 0.68, 'rifle', 0.24, 1.06),
  garand:      shot(4600, 220, 0.055, 0.47, 0.68, 'garand', 0.85),
  springfield: shot(5100, 200, 0.060, 0.50, 0.70, 'rifle', 0.30, 0.94),
  mosin:       shot(6200, 260, 0.048, 0.41, 0.70, 'rifle', 0.24, 1.12),
  mp40:        shot(3900, 380, 0.025, 0.48, 0.43),
  thompson:    shot(3000, 275, 0.037, 0.62, 0.46),
  ppsh:        shot(6300, 420, 0.022, 0.36, 0.43),
  mg42:        shot(6700, 310, 0.038, 0.48, 0.51),
  mg34:        shot(4200, 255, 0.044, 0.53, 0.50),
  m1919:       shot(4450, 240, 0.057, 0.60, 0.51),
  m1919_coax:  shot(3750, 265, 0.052, 0.55, 0.49),
  dp27:        shot(5150, 300, 0.048, 0.48, 0.50),
  dt:          shot(4300, 285, 0.051, 0.52, 0.49),
  m9a1:        shot(2850, 195, 0.063, 0.61, 0.60),
  bazooka_m9:  { ...shot(2650, 285, 0.082, 0.36, 0.60), exhaust: 0.083 },
  panzerschreck: { ...shot(3400, 205, 0.111, 0.52, 0.74), exhaust: 0.156 },
  ptrd:        shot(5750, 150, 0.092, 0.68, 0.87, 'rifle', 0.26, 0.82),
  kwk38:       shot(4800, 185, 0.064, 0.63, 0.64, 'rifle', 0.24, 0.79),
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

// A short pressure pulse, turbulent gas and quieter outdoor reflections.
// Render each variant once into a mono buffer for spatial playback.
function renderShot(ctx, profile, seed, recording) {
  const { edge, body, decay, weight, exhaust = 0, blend, rate } = profile;
  const sampleRate = 24000;
  const buffer = ctx.createBuffer(1, Math.ceil((0.18 + decay * 3.8) * sampleRate), sampleRate);
  const samples = buffer.getChannelData(0);
  const random = RNG(seed);
  const pole = hz => 1 - Math.exp(-2 * Math.PI * hz / sampleRate);
  const edgePole = pole(edge), bodyPole = pole(body), airPole = pole(760);
  const pulseWidth = 0.00055 + decay * 0.014;
  const recorded = recording?.getChannelData(0);
  const recordedStep = recording ? recording.sampleRate * rate / sampleRate : 0;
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
    const crack = (high - air * 0.6) * Math.exp(-time / (0.004 + decay * 0.16));
    const pressure = (1.45 * low + 0.19 * air) * Math.exp(-time / decay);
    const gas = exhaust && (high - low) * (1 - Math.exp(-time / 0.012)) * Math.exp(-time / exhaust);
    const dry = pulse * (0.66 - weight * 0.23) + crack * (1 - weight * 0.52) + weight * pressure + 0.65 * gas;

    const position = i * recordedStep;
    const sampleIndex = Math.floor(position);
    const field = recorded && sampleIndex + 1 < recorded.length
      ? recorded[sampleIndex] + (recorded[sampleIndex + 1] - recorded[sampleIndex]) * (position - sampleIndex)
      : 0;
    const reflected = 0.21 * (samples[i - firstEcho] || 0) + 0.12 * (samples[i - secondEcho] || 0);
    echo += airPole * (reflected - echo);
    const fade = Math.min(1, i / 6, (samples.length - i - 1) / 480);
    const sample = (dry * (1 - mix * 0.75) + field * mix + echo) * fade;
    samples[i] = sample;
    peak = Math.max(peak, Math.abs(sample));
  }
  const normalize = 0.86 / peak;
  for (let i = 0; i < samples.length; i++) samples[i] *= normalize;
  return buffer;
}
