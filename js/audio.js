'use strict';
// ============================================================
//  Звуковой микшер (Web Audio)
// ============================================================

// Recording and playback rate for each vehicle in the roster.
const VEHICLE_STARTS = {
  ger: { light: ['tiger', 1.24], medium: ['tiger', 1.12], heavy: ['tiger', 1], truck: ['cckw', 1.07] },
  usa: { light: ['sherman', 1.16], medium: ['sherman', 1], heavy: ['sherman', 0.90], truck: ['cckw', 1] },
  ussr: { light: ['cckw', 1.19], medium: ['t34', 1], heavy: ['t34', 0.87], truck: ['cckw', 0.94], t34_1941: ['t34', 1] },
};
const RADIO_CURVE = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.8));

const AUDIO = {
  ctx: null, master: null, muted: false, volume: 0.45, last: {}, noise: null,
  shotBus: null, shotVoices: 0, shotBanks: new Map(), shotRecordings: new Map(),
  vehicleVoices: 0, vehicleRecordings: new Map(),
  replyBanks: new Map(), activeReply: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = this.muted ? 0 : this.volume;
      this.master.connect(this.ctx.destination);
      this.shotBus = this.ctx.createDynamicsCompressor();
      this.shotBus.threshold.value = -12;
      this.shotBus.knee.value = 9;
      this.shotBus.ratio.value = 5;
      this.shotBus.attack.value = 0.003;
      this.shotBus.release.value = 0.12;
      this.shotBus.connect(this.master);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      for (const name of new Set(Object.values(SHOT_PROFILES).flatMap(profile => [profile.recording, profile.mechanism]))) {
        if (name) this.loadShotRecording(name);
      }
      const vehicleClips = new Set(Object.values(VEHICLE_STARTS)
        .flatMap(profiles => Object.values(profiles).map(([name]) => name)));
      for (const name of vehicleClips) {
        this.loadRecording(`engine-${name}`).then(buffer => {
          if (buffer) this.vehicleRecordings.set(name, buffer);
        });
      }
      this.loadReplies();
      AMBIENCE.init(this);
    } catch (e) { this.ctx = null; }
  },
  setVolume(volume) {
    this.volume = volume;
    if (this.master) this.master.gain.value = this.muted ? 0 : volume;
  },
  toggle() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : this.volume; return this.muted; },

  async loadRecording(name) {
    try {
      const response = await fetch(`assets/audio/${name}.wav`);
      if (response.ok) return await this.ctx.decodeAudioData(await response.arrayBuffer());
    } catch (e) {
      // The game can keep running if a recording is unavailable.
    }
    return null;
  },

  async loadShotRecording(name) {
    const buffer = await this.loadRecording(name);
    if (!buffer) return;
    this.shotRecordings.set(name, buffer);
    for (const [id, profile] of Object.entries(SHOT_PROFILES)) {
      if (profile.recording === name || profile.mechanism === name) this.shotBanks.delete(id);
    }
  },

  async loadReplies() {
    try {
      const response = await fetch('assets/audio/voice-replies.json');
      if (!response.ok) return;
      const groups = await response.json();
      await Promise.all(Object.entries(groups).map(async ([faction, orders]) => {
        const buffer = await this.loadRecording('voice-' + faction);
        if (!buffer) return;
        for (const [order, clips] of Object.entries(orders)) {
          this.replyBanks.set(faction + '-' + order, { buffer, clips, remaining: [], last: -1 });
        }
      }));
    } catch (e) {
      // Missing optional voices do not prevent play.
    }
  },

  reply(unit, order = 'select') {
    const ctx = this.ctx;
    if (!unit || unit.side !== 'player' || unit.needsCrew || this.muted || !this.volume || ctx?.state !== 'running') return;
    const active = this.activeReply;
    if (active && (order === 'select' || (active.order !== 'select' && ctx.currentTime - active.started < 0.65))) return;
    const bank = this.replyBanks.get(unit.faction + '-' + order);
    if (!bank?.clips.length) return;
    // At the start of a new cycle, keep the previous clip out of the first draw.
    const firstDraw = bank.remaining.length === 0;
    if (firstDraw) bank.remaining = bank.clips.map((clip, index) => index);
    const choices = firstDraw && bank.clips.length > 1
      ? bank.remaining.filter(index => index !== bank.last)
      : bank.remaining;
    const index = choices[Math.floor(Math.random() * choices.length)];
    bank.remaining.splice(bank.remaining.indexOf(index), 1);
    bank.last = index;
    const [offset, duration] = bank.clips[index];
    if (active) active.source.stop();

    const source = ctx.createBufferSource();
    source.buffer = bank.buffer;
    const gain = ctx.createGain();
    gain.gain.value = 0.68;
    const nodes = [source];
    if (unit.isTank && !unit.tpl.wheeled) {
      const high = ctx.createBiquadFilter(), low = ctx.createBiquadFilter();
      high.type = 'highpass'; high.frequency.value = 430;
      low.type = 'lowpass'; low.frequency.value = 2550;
      const distortion = ctx.createWaveShaper();
      distortion.curve = RADIO_CURVE;
      distortion.oversample = '2x';
      gain.gain.value = 0.43;
      nodes.push(high, distortion, low);
    }
    nodes.push(gain, this.master);
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    this.activeReply = { source, order, started: ctx.currentTime };
    source.onended = () => {
      if (this.activeReply?.source === source) this.activeReply = null;
      for (const node of nodes.slice(0, -1)) node.disconnect();
    };
    source.start(0, offset, duration);
  },

  vehicleStart(unit) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const profile = VEHICLE_STARTS[unit.faction]?.[unit.tpl.truck ? 'truck' : (unit.tpl.tankTier || unit.type)];
    if (!profile) return;
    const [name, rate] = profile;
    const buffer = this.vehicleRecordings.get(name);
    const volume = this.vol(unit.x, unit.y);
    if (!buffer || volume < 0.08 || this.vehicleVoices >= 8) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate * (0.97 + Math.random() * 0.06);
    const gain = this.ctx.createGain();
    gain.gain.value = (unit.tpl.truck ? 0.25 : 0.34) * volume ** 1.4;
    const pan = this.ctx.createStereoPanner();
    const position = R.toScreen(unit.x, unit.y);
    pan.pan.value = clamp((position.x / R.vw - 0.5) * 1.35, -0.75, 0.75);
    source.connect(pan).connect(gain).connect(this.master);
    this.vehicleVoices++;
    source.onended = () => {
      this.vehicleVoices--;
      source.disconnect();
      pan.disconnect();
      gain.disconnect();
    };
    source.start();
  },

  fire(name, x, y, z) {
    if (!name || !this.ctx || this.muted || this.ctx.state !== 'running') return;
    const profile = SHOT_PROFILES[name];
    if (!profile) return;
    const center = R.viewCenterWorld();
    const distance = Math.hypot(x - center.x, y - center.y) / TILE;
    const heavy = profile.decay >= 0.08;
    const reach = 33 + 230 * profile.decay;
    if (distance >= reach || this.shotVoices >= 48 || (!heavy && this.shotVoices >= 36)) return;

    let bank = this.shotBanks.get(name);
    if (!bank) {
      bank = { buffers: [], index: 0 };
      this.shotBanks.set(name, bank);
    }
    const index = bank.index;
    const buffer = bank.buffers[index] ??= renderShot(
      this.ctx, profile, (index + 1) * 11213,
      this.shotRecordings.get(profile.recording), this.shotRecordings.get(profile.mechanism)
    );
    bank.index = (index + 1) % 3;

    const c = this.ctx;
    const source = c.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 14000 / (1 + (distance / (profile.infantry ? 9 : 12)) ** 2);
    filter.Q.value = 0.55;
    const position = R.toScreen(x, y, z);
    const pan = c.createStereoPanner();
    pan.pan.value = clamp((position.x / R.vw - 0.5) * 1.35, -0.75, 0.75);
    const gain = c.createGain();
    const attenuation = (1 - (distance / reach) ** 2) / (1 + (distance / 13) ** 1.5);
    gain.gain.value = profile.level * attenuation * (0.90 + Math.random() * 0.14);
    source.connect(filter).connect(pan).connect(gain).connect(this.shotBus);
    this.shotVoices++;
    source.onended = () => {
      this.shotVoices--;
      source.disconnect();
      filter.disconnect();
      pan.disconnect();
      gain.disconnect();
    };
    source.start(c.currentTime + Math.min(0.13, distance * 0.0024));
  },

  vol(x, y, global) {
    if (global) return 0.6;
    const c = R.viewCenterWorld();
    const d = Math.hypot(x - c.x, y - c.y);
    const lim = Math.max(R.vw, R.vh) / R.cam.z * 0.8;
    return clamp(1 - d / lim, 0, 1);
  },

  noiseShot(dur, type, freq, q, gain, sweepTo) {
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 1.5); src.stop(t + dur + 0.05);
  },
  tone(f0, f1, dur, gain, type = 'sine') {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },

  shellImpact(shot, x, y, ricochet = false) {
    const sound = SHOT_PROFILES[shot]?.autocannon
      ? 'autocannon_impact'
      : (ricochet ? 'ricochet' : 'explode_small');
    this.play(sound, x, y);
  },

  play(name, x, y, global) {
    if (!this.ctx || this.muted || name === 'none' || !name) return;
    const now = performance.now();
    const gap = { explode: 70, explode_small: 50, autocannon_impact: 60, ricochet: 120, whistle: 150, radio: 500 }[name] || 50;
    if (this.last[name] && now - this.last[name] < gap) return;
    const v = this.vol(x, y, global);
    if (v <= 0.02) return;
    this.last[name] = now;
    switch (name) {
      case 'explode': this.noiseShot(1.3, 'lowpass', 700, 0.6, 1.1 * v, 90); this.tone(55, 25, 0.6, 0.8 * v); break;
      case 'explode_small': this.noiseShot(0.5, 'lowpass', 1100, 0.6, 0.6 * v, 200); this.tone(90, 40, 0.2, 0.3 * v); break;
      case 'autocannon_impact':
        this.noiseShot(0.105, 'lowpass', 760, 0.64, 0.45 * v, 350);
        this.noiseShot(0.048, 'bandpass', 2250, 0.76, 0.18 * v);
        break;
      case 'ricochet': this.tone(1800 + Math.random() * 800, 3400, 0.18, 0.08 * v, 'triangle'); break;
      case 'whistle': this.tone(1700, 500, 0.9, 0.05 * v); break;
      case 'radio': this.noiseShot(0.25, 'bandpass', 2500, 2, 0.15); this.tone(900, 900, 0.12, 0.06, 'square'); break;
    }
  },
};
