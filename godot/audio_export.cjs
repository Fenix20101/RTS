const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

module.exports = function exportAudio(source, output) {
  const dir = path.join(output, 'assets', 'audio');
  const context = vm.createContext({ performance });
  for (const file of ['map.js', 'shot-audio.js', 'audio.js']) {
    vm.runInContext(fs.readFileSync(path.join(source, 'js', file), 'utf8'), context);
  }
  const { profiles, motors, render, random, mixer } = vm.runInContext(
    '({ profiles: SHOT_PROFILES, motors: VEHICLE_STARTS, render: renderShot, random: RNG, mixer: AUDIO })', context);
  const read = name => {
    const wav = fs.readFileSync(path.join(dir, name + '.wav'));
    let offset = 12;
    while (wav.toString('ascii', offset, offset + 4) !== 'data') offset += 8 + ((wav.readUInt32LE(offset + 4) + 1) & ~1);
    const length = wav.readUInt32LE(offset + 4) / 2;
    const sampleRate = wav.readUInt32LE(24);
    const samples = Float32Array.from({ length }, (_, i) => wav.readInt16LE(offset + 8 + i * 2) / 32768);
    return { sampleRate, duration: length / sampleRate, getChannelData: () => samples };
  };
  const rate = 24000;
  const write = (name, samples) => {
    const wav = Buffer.alloc(44 + samples.length * 2);
    wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 2, 28);
    wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
    wav.write('data', 36); wav.writeUInt32LE(samples.length * 2, 40);
    for (let i = 0; i < samples.length; i++) {
      wav.writeInt16LE(Math.round(32767 * Math.max(-1, Math.min(1, samples[i]))), 44 + 2 * i);
    }
    fs.writeFileSync(path.join(dir, name + '.wav'), wav);
  };
  const clips = new Map();
  const recording = name => {
    if (!name) return undefined;
    if (!clips.has(name)) clips.set(name, read(name));
    return clips.get(name);
  };
  const ctx = { createBuffer: (_, length) => {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  } };
  const shots = {};
  for (const [name, profile] of Object.entries(profiles)) {
    shots[name] = { reach: 33 + 230 * profile.decay, level: profile.level, autocannon: !!profile.autocannon };
    for (let take = 0; take < 3; take++) {
      const buffer = render(ctx, profile, (take + 1) * 11213, recording(profile.recording), recording(profile.mechanism));
      write(`shot-${name}-${take}`, buffer.getChannelData(0));
    }
  }
  const effects = ['explode', 'explode_small', 'autocannon_impact', 'ricochet', 'whistle', 'radio'];
  for (const name of effects) {
    const layers = [];
    mixer.ctx = {};
    mixer.vol = () => 1;
    mixer.noiseShot = (dur, type, hz, _q, gain, end = hz) => layers.push({ dur, type, hz, gain, end });
    mixer.tone = (hz, end, dur, gain, type = 'sine') => layers.push({ dur, type, hz, gain, end });
    mixer.play(name, 0, 0);
    const samples = new Float32Array(Math.ceil(Math.max(...layers.map(layer => layer.dur)) * rate));
    const rng = random(57931);
    for (const { dur, type, hz, gain, end } of layers) {
      let phase = 0, low = 0, lower = 0;
      const frames = Math.floor(dur * rate);
      for (let i = 0; i < frames; i++) {
        const progress = i / frames;
        const frequency = hz * (end / hz) ** progress;
        const noise = rng() * 2 - 1;
        low += (1 - Math.exp(-2 * Math.PI * frequency / rate)) * (noise - low);
        lower += (1 - Math.exp(-Math.PI * frequency / rate)) * (low - lower);
        phase = (phase + frequency / rate) % 1;
        const sample = type === 'lowpass' ? low : type === 'bandpass' ? (low - lower) * 2 :
          type === 'square' ? (phase < 0.5 ? 1 : -1) : type === 'triangle' ? 1 - 4 * Math.abs(phase - 0.5) : Math.sin(2 * Math.PI * phase);
        samples[i] += sample * gain * Math.exp(-6 * progress) * Math.min(1, i / 30, (frames - 1 - i) / 120);
      }
    }
    write('effect-' + name, samples);
  }
  for (const faction of ['usa', 'ger', 'ussr']) {
    const { getChannelData, sampleRate } = recording('voice-' + faction);
    let low = 0, high = 0;
    const lower = 1 - Math.exp(-2 * Math.PI * 430 / sampleRate);
    const upper = 1 - Math.exp(-2 * Math.PI * 2550 / sampleRate);
    const voice = getChannelData();
    write('radio-' + faction, voice.map(sample => {
      low += lower * (sample - low);
      high += upper * (Math.tanh(2.8 * (sample - low)) - high);
      return high;
    }));
  }
  fs.writeFileSync(path.join(output, 'audio.json'), JSON.stringify({ shots, motors, effects }));
};
