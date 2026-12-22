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

function groundCover(map, tile, hash, atlas, vegetation, roadDistance, noise) {
  const tones = [[0.8,0.8,0.8], [0.69,0.66,0.61], [0.70,0.75,0.72]];
  const shadows = [];
  function shadow(x, y, r) {
    shadows.push([r * 3, 0, 0, x - y + r * 1.25, 0, r, 0, (x + y) / 2 + r * 0.275,
      0.047, 0.086, 0.024, 0.30, 0, 0, 1, 1]);
  }
  const treeShadows = [], shrubShadows = [], reedShadows = [];
  function plantShadow([x, y, scale, id, dead]) {
    if (dead) {
      shadow(x, y, 4.0 * scale);
      return;
    }
    const tree = id < 4, reed = id >= 10;
    const frame = tree ? id : reed ? id - 10 : id - 4;
    const columns = tree ? 2 : 3;
    const w = tree || reed ? 192 : 256;
    const h = tree ? 256 : reed ? 160 : 192;
    const width = (tree ? (id < 2 ? 54 : 67) * 0.75 : reed ? 16 : 25) * scale;
    const height = width * h / w;
    const anchor = tree || reed ? 1 : 0.86;
    const length = height * (tree ? 0.72 : 0.52);
    const ox = length * 0.78, oy = length * 0.20;
    const opacity = tree ? 0.37 : reed ? 0.24 : 0.29;
    const item = [
      width * 0.26, -ox, 0, x - y + ox * (anchor - 0.5),
      -width * 0.66, -oy, 0, (x + y) / 2 + oy * (anchor - 0.5),
      0.075, 0.09, 0.045, opacity,
      frame % columns * w, Math.floor(frame / columns) * h, w, h
    ];
    (tree ? treeShadows : reed ? reedShadows : shrubShadows).push(item);
    shadow(x, y, (tree ? 2.2 : 2.8) * scale);
  }
  const bushes = [], grassBands = new Map();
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

      }
    }
  }
  // Each image has a shallow footprint as well as standing blades. Use the same
  // projected scale for the roots and vary blade height with habitat.
  const frames = [[8,210,496,222], [520,210,496,222], [1032,210,496,222],
    [8,620,496,294], [520,612,496,302], [1032,528,496,394]];
  for (let y = 0; y < map.H; y++) for (let x = 0; x < map.W; x++) {
    const index = y * map.W + x;
    if (map.terr[index] !== 0 || map.deco[index]) continue;
    const yard = map.yardTiles[index];
    const scrub = map.scrub[index];
    for (let k = 0; k < 12; k++) {
      const roll = salt => hash(x, y, map.seed + k * 19 + salt);
      const u = x + (k % 4 + 0.12 + roll(901) * 0.76) / 4;
      const v = y + (Math.floor(k / 4) + 0.12 + roll(902) * 0.76) / 3;
      const dist = roadDistance(u, v, index);
      if (dist < 0.92 || (map.hasRiver && Math.abs(u - map.riverX(v)) < 3.65)) continue;
      const growth = noise(u * 0.13, v * 0.13, map.seed + 526);
      const edge = dist < 1.65;
      const height = yard || edge ? 0 : growth + (scrub === 2 ? 0.17 : 0) > 0.68 ? 2 : growth > 0.43 || scrub ? 1 : 0;
      const frame = height === 2 ? 5 : height === 1 ? 3 + Math.floor(roll(903) * 2) : Math.floor(roll(903) * 3);
      const rect = frames[frame];
      const width = (17 + roll(904) * 4) * (yard ? 0.8 : 1);
      const h = width * rect[3] / rect[2] * (height === 0 ? 0.92 : 0.80);
      const px = u * tile, py = v * tile;
      const shade = 0.89 + roll(905) * 0.08;
      const flip = roll(906) < 0.5 ? -1 : 1;
      const groundY = (px + py) / 2;
      // Sort at the forward edge of the shallow root footprint.
      const band = Math.floor(groundY / 4) * 4 + 3;
      if (!grassBands.has(band)) grassBands.set(band, []);
      grassBands.get(band).push([width * flip, 0, 0, px - py, 0, h, 0, groundY - band - h * (height === 2 ? 0.34 : height === 1 ? 0.25 : 0.15),
        shade, shade, shade, edge ? 0.73 : 0.86, ...rect]);
    }
  }
  vegetation.forEach(plantShadow);
  return { bushes: batch(bushes), grassBands: [...grassBands].map(([y, items]) => ({ y, ...batch(items) })), shadows: batch(shadows),
    treeShadows: batch(treeShadows), shrubShadows: batch(shrubShadows), reedShadows: batch(reedShadows) };
}

module.exports = { groundCover };
