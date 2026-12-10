'use strict';

const AMBIENCE_LEVELS = { field: 0.30, forest: 0.24, village: 0.24, river: 0.30 };

function mapAmbience(map, listener) {
  const cx = listener.x / TILE, cy = listener.y / TILE;
  const radius = 11;
  let total = 0, forest = 0, water = 0, waterSide = 0;
  for (let y = Math.max(0, Math.floor(cy - radius)); y < Math.min(map.H, cy + radius); y++) {
    for (let x = Math.max(0, Math.floor(cx - radius)); x < Math.min(map.W, cx + radius); x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const weight = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius)) ** 2;
      total += weight;
      const terrain = map.get(x, y);
      if (terrain === T.FOREST) forest += weight;
      if (terrain === T.WATER || terrain === T.BRIDGE) {
        water += weight;
        waterSide += (dx - dy) * weight; // горизонтальная ось изометрии
      }
    }
  }
  const woods = clamp(2.4 * forest / Math.max(1, total), 0, 1);
  const river = clamp(3.2 * water / Math.max(1, total), 0, 1);

  let village = 0, villageSide = 0;
  for (const house of map.buildings) {
    if (house.kind || house.destroyed) continue; // хозяйства и жилые дома
    const dx = house.x + house.w / 2 - cx, dy = house.y + house.h / 2 - cy;
    const weight = Math.max(0, 1 - (dx * dx + dy * dy) / (12 * 12)) ** 2;
    village += weight;
    villageSide += (dx - dy) * weight;
  }
  const yards = clamp(village, 0, 1);
  const pan = (offset, weight) => clamp(offset / (10 * Math.max(0.001, weight)), -0.75, 0.75);
  return {
    field: [1 - 0.76 * Math.max(woods, yards, river), 0],
    forest: [woods, 0],
    village: [yards, pan(villageSide, village)],
    river: [river, pan(waterSide, water)],
  };
}

const AMBIENCE = {
  buffers: new Map(),
  layers: new Map(),
  nextUpdate: 0,

  init(audio) {
    for (const name of Object.keys(AMBIENCE_LEVELS)) {
      audio.loadRecording(`ambience-${name}`).then(buffer => {
        if (buffer) this.buffers.set(name, buffer);
      });
    }
  },

  update(now, map, audio) {
    const ctx = audio.ctx;
    if (!ctx || ctx.state !== 'running' || this.buffers.size === 0 || now < this.nextUpdate) return;
    this.nextUpdate = now + 180;
    const mix = mapAmbience(map, R.viewCenterWorld());
    for (const [name, buffer] of this.buffers) {
      let layer = this.layers.get(name);
      if (!layer) {
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const panner = ctx.createStereoPanner();
        source.buffer = buffer;
        source.loop = true;
        gain.gain.value = 0;
        source.connect(panner).connect(gain).connect(audio.master);
        source.start(0, buffer.duration * Math.random());
        layer = { source, gain, panner };
        this.layers.set(name, layer);
      }
      const [level, pan] = mix[name];
      layer.gain.gain.setTargetAtTime(level * AMBIENCE_LEVELS[name], ctx.currentTime, 0.38);
      layer.panner.pan.setTargetAtTime(pan, ctx.currentTime, 0.38);
    }
  },
};
