const { deflateSync } = require('node:zlib');

// Restore the dense scrub pattern from 4113c08 on today's map.scrub cells.
// Keep the browser RNG and atlas selection so reloading a map never reshuffles it.
// Godot MultiMesh 2D buffer: two transform rows, tint, atlas rect in pixels.
function batch(items) {
  items.sort((a, b) => a[7] - b[7]);
  const floats = new Float32Array(items.length * 16);
  items.forEach((item, i) => floats.set(item, i * 16));
  return { count: items.length, buffer: deflateSync(Buffer.from(floats.buffer)).toString('base64') };
}

function groundCover(map, tile, hash, atlas, vegetation) {
  const tones = [[0.8,0.8,0.8], [0.69,0.66,0.61], [0.70,0.75,0.72]];
  const shadows = [];
  function shadow(x, y, r) {
    shadows.push([r * 3, 0, 0, x - y + r * 1.25, 0, r, 0, (x + y) / 2 + r * 0.275,
      0.047, 0.086, 0.024, 0.30, 0, 0, 1, 1]);
  }
  for (const [x, y, scale, frame, dead] of vegetation) {
    if (!dead && frame < 10) shadow(x, y, (frame < 4 ? 9 : 4.5) * scale);
  }
  const bushes = [], tufts = [];
  for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
    const kind = map.scrub[y * map.W + x];
    if (kind !== 1 && kind !== 2) continue;
    const roll = salt => hash(x, y, salt);
    const point = (u, v) => [Math.round((x + u) * tile * 4) / 4, Math.round((y + v) * tile * 4) / 4];
    if (kind === 1) {
      const count = 6 + Math.floor(roll(21) * 4);
      for (let k = 0; k < count; k++) {
        const salt = k * 5 + 31;
        const [px, py] = point(roll(salt), roll(salt + 1));
        const frame = Math.floor(hash(Math.floor(px), Math.floor(py), 77) * atlas.length);
        const tone = Math.floor(hash(Math.floor(py), Math.floor(px), 78) * 3);
        const scale = 0.45 + roll(salt + 2) * 0.75, stretch = 1 + roll(salt + 3) * 0.6;
        const rect = atlas[frame], height = 13 * scale, width = height * rect.w / rect.h * stretch;
        bushes.push([width, 0, 0, px - py, 0, height, 0, (px + py - height) / 2 + 2.5,
          ...tones[tone], 1, rect.x, rect.y, rect.w, rect.h]);
        shadow(px, py, 4.5 * scale * stretch);
      }
      if (roll(23) < 0.12) {
        const [px, py] = point(0.5, 0.5);
        const scale = 0.55 + roll(24) * 0.3;
        vegetation.push([px, py, scale, Math.floor(roll(25) * 2), false]);
        shadow(px, py, 7 * scale);
      }
    }
    for (let group = 0; group < (kind === 1 ? 1 : 2); group++) {
      const salt = group * 9;
      const u = 0.15 + roll(salt + 41) * 0.7, v = 0.15 + roll(salt + 42) * 0.7;
      const count = 2 + Math.floor(roll(salt + 43) * 2);
      for (let k = 0; k < count; k++) {
        const s = salt + k;
        const frame = roll(s + 44) < 0.25 ? 4 + (k & 1) : (group + k) % 4;
        const [px, py] = point(u + (roll(s + 50) - 0.5) * 0.3, v + (roll(s + 51) - 0.5) * 0.3);
        const scale = 0.7 + roll(s + 52) * 0.5;
        tufts.push([12 * scale, 0, 0, px - py, 0, 10.5 * scale, 0, (px + py) / 2 - 4.515 * scale,
          1, 1, 1, 1, frame * 64, 0, 64, 56]);
      }
    }
  }
  return { bushes: batch(bushes), tufts: batch(tufts), shadows: batch(shadows) };
}

// Vector equivalent of the six upright canvas sprites in R.makeTreeSprites.
function grassAtlas(RNG) {
  const green = ['#4a6428', '#5a7530', '#3d5422', '#6a8238', '#33481c', '#7a8c44'];
  const dry = ['#7f7a44', '#8c8448', '#6d7238', '#9a9054', '#5d6230', '#a89c5c'];
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" width="384" height="56">';
  const f = n => (n * 2).toFixed(2);
  for (let frame = 0; frame < 6; frame++) {
    const rng = RNG(frame < 4 ? 301 + frame : 311 + frame - 4);
    const palette = frame < 4 ? green : dry;
    for (let i = 0; i < 34; i++) {
      const x = frame * 32 + 16 + (rng() - 0.5) * 20, y = 26 + (rng() - 0.5) * 3;
      const h = 9 + rng() * 8, lean = (rng() - 0.5) * 9;
      const color = palette[Math.floor(rng() * palette.length)];
      svg += '<path fill="none" stroke="' + color + '" stroke-linecap="round" stroke-width="' + f(0.6 + rng() * 0.7)
        + '" d="M' + f(x) + ' ' + f(y) + 'q' + f(lean * 0.2) + ' ' + f(-h * 0.6) + ' ' + f(lean) + ' ' + f(-h) + '"/>';
    }
  }
  return svg + '</svg>';
}

module.exports = { groundCover, grassAtlas };
