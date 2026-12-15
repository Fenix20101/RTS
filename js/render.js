'use strict';
// ============================================================
//  Отрисовка — изометрия
//  Мир хранится «сверху» (x, y в пикселях), на экран проецируется:
//    ix = x - y,  iy = (x + y) / 2 - z
// ============================================================

function ISO(x, y, z = 0) { return [x - y, (x + y) * 0.5 - z]; }

const RGB_CACHE = {};
function rgbOf(hex) {
  if (Array.isArray(hex)) return hex;
  let c = RGB_CACHE[hex];
  if (!c) { const n = parseInt(hex.slice(1), 16); c = RGB_CACHE[hex] = [n >> 16, (n >> 8) & 255, n & 255]; }
  return c;
}
function rgbStr(c, k = 1, a = 1) {
  const r = Math.min(255, c[0] * k) | 0, g = Math.min(255, c[1] * k) | 0, b = Math.min(255, c[2] * k) | 0;
  return a < 1 ? `rgba(${r},${g},${b},${a})` : `rgb(${r},${g},${b})`;
}
const WRECK_RGB = [58, 54, 49], TRACK_RGB = [46, 45, 40], STEEL_RGB = [44, 44, 40];

const R = {
  cam: { x: 0, y: 0, z: 1 },
  markers: [], trees: [],
  vegetationVersion: 4,

  init(canvas, savedTrees, savedVegetationVersion) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    const m = G.map;
    this.terrain = document.createElement('canvas');
    this.terrain.width = m.W * TILE; this.terrain.height = m.H * TILE;
    this.tctx = this.terrain.getContext('2d');
    this.fog = document.createElement('canvas');
    this.fog.width = m.W; this.fog.height = m.H;
    this.fctx = this.fog.getContext('2d');
    this.fogImg = this.fctx.createImageData(m.W, m.H);
    this.mini = document.createElement('canvas');
    this.mini.width = m.W; this.mini.height = m.H;
    this.occ = new Uint8Array(m.W * m.H);
    this.texMode = ['grass', 'field', 'forest', 'water', 'road', 'sand'].every(n => ASSETS.has(n));
    if (this.texMode) this.buildMasks();
    this.makeTreeSprites();
    this.makeGrime();
    this.makeClouds();
    this.restoreVegetation(savedTrees, savedVegetationVersion);
    this.buildRoadField();
    this.paintRegion(0, 0, m.W, m.H);
    this.buildRelief();
    this.paintMini();
    this.resize();
  },

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.dpr = dpr;
    this.canvas.width = Math.floor(window.innerWidth * dpr);
    this.canvas.height = Math.floor(window.innerHeight * dpr);
    this.canvas.style.width = window.innerWidth + 'px';
    this.canvas.style.height = window.innerHeight + 'px';
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.clampCam();
  },

  // ---------------- камера ----------------
  clampCam() {
    const m = G.map, c = this.cam;
    const ww = this.vw / c.z, wh = this.vh / c.z;
    const x0 = -m.H * TILE - 60, x1 = m.W * TILE + 60 - ww;
    const y0 = -80, y1 = (m.W + m.H) * TILE * 0.5 + 200 - wh;
    c.x = x1 < x0 ? (x0 + x1) / 2 : clamp(c.x, x0, x1);
    c.y = y1 < y0 ? (y0 + y1) / 2 : clamp(c.y, y0, y1);
  },
  centerOn(x, y) {
    const [ix, iy] = ISO(x, y, G.map.heightAt(x, y));
    this.cam.x = ix - this.vw / this.cam.z / 2; this.cam.y = iy - this.vh / this.cam.z / 2; this.clampCam();
  },
  toWorld(sx, sy) {
    const ix = sx / this.cam.z + this.cam.x, iy = sy / this.cam.z + this.cam.y;
    const x = iy + ix / 2, y = iy - ix / 2;
    const lift = this.groundOffset(x, y, this.maxRelief || 0);
    return { x: x + lift, y: y + lift };
  },
  toScreen(wx, wy, wz = 0) {
    const [ix, iy] = ISO(wx, wy, wz + G.map.heightAt(wx, wy));
    return { x: (ix - this.cam.x) * this.cam.z, y: (iy - this.cam.y) * this.cam.z };
  },
  viewCenterWorld() { return this.toWorld(this.vw / 2, this.vh / 2); },

  // ---------------- спрайты деревьев ----------------
  makeTreeSprites() {
    this.treeSprites = [];
    const mk = (draw) => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 96;
      const g = c.getContext('2d'); g.scale(2, 2); draw(g); return c;
    };
    // лиственные
    const leafy = (seed, tint) => mk(g => {
      const rng = RNG(seed);
      g.fillStyle = '#4a3622'; g.fillRect(14.5, 30, 3, 16);
      g.fillStyle = '#2f2214'; g.fillRect(16.5, 30, 1, 16);
      const blobs = [];
      for (let i = 0; i < 9; i++) blobs.push([16 + (rng() - 0.5) * 16, 22 + (rng() - 0.5) * 14 - i * 0.6, 5 + rng() * 4]);
      blobs.sort((a, b) => a[1] - b[1]);
      for (const [x, y, r] of blobs) {
        const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.15, x, y, r);
        gr.addColorStop(0, `rgb(${120 + tint},${150 + tint},${70})`);
        gr.addColorStop(0.6, `rgb(${62 + tint},${94 + tint},${38})`);
        gr.addColorStop(1, `rgb(${34},${56},${22})`);
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    });
    // хвойные
    const pine = (seed) => mk(g => {
      const rng = RNG(seed);
      g.fillStyle = '#3d2b1b'; g.fillRect(15, 36, 2.5, 10);
      const tiers = 4;
      for (let i = 0; i < tiers; i++) {
        const y0 = 38 - i * 8, w = 13 - i * 2.6 + rng() * 1.5, h = 13;
        g.fillStyle = `rgb(${32 + i * 6},${60 + i * 8},${34 + i * 4})`;
        g.beginPath(); g.moveTo(16 - w, y0); g.lineTo(16, y0 - h); g.lineTo(16 + w, y0); g.closePath(); g.fill();
        g.fillStyle = 'rgba(160,200,120,0.18)';
        g.beginPath(); g.moveTo(16 - w, y0); g.lineTo(16, y0 - h); g.lineTo(16 - w * 0.2, y0); g.closePath(); g.fill();
      }
    });
    const bush = (seed) => mk(g => {
      const rng = RNG(seed);
      for (let i = 0; i < 6; i++) {
        const x = 16 + (rng() - 0.5) * 12, y = 42 + (rng() - 0.5) * 5, r = 3 + rng() * 3;
        const gr = g.createRadialGradient(x - 1, y - 1.5, 0.5, x, y, r);
        gr.addColorStop(0, '#8aa257'); gr.addColorStop(1, '#3a5424');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    });
    // пучки высокой травы, сухостоя и камыша (рисуются стоя, как кусты)
    this.tuftSprites = [];
    const tuft = (seed, pal, tall, heads) => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 56;
      const g = c.getContext('2d'); g.scale(2, 2);
      const rng = RNG(seed);
      const n = tall ? 26 : 34;
      for (let i = 0; i < n; i++) {
        const bx = 16 + (rng() - 0.5) * 20, by = 26 + (rng() - 0.5) * 3;
        const h = (tall ? 14 : 9) + rng() * (tall ? 10 : 8), lean = (rng() - 0.5) * (tall ? 7 : 9);
        const col = pal[Math.floor(rng() * pal.length)];
        g.strokeStyle = col; g.lineWidth = 0.6 + rng() * 0.7; g.lineCap = 'round';
        g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + lean * 0.2, by - h * 0.6, bx + lean, by - h); g.stroke();
        if (heads && rng() < 0.35) {
          g.fillStyle = '#6b4a2a'; g.beginPath(); g.ellipse(bx + lean, by - h, 0.9, 2.2, lean * 0.05, 0, 7); g.fill();
        }
      }
      return c;
    };
    const GREEN = ['#4a6428', '#5a7530', '#3d5422', '#6a8238', '#33481c', '#7a8c44'];
    const DRY = ['#7f7a44', '#8c8448', '#6d7238', '#9a9054', '#5d6230', '#a89c5c'];
    const REED = ['#6b7a3a', '#7d8a44', '#58662e', '#9a9a58', '#4a5a28'];
    for (let i = 0; i < 4; i++) this.tuftSprites.push(tuft(301 + i, GREEN, false, false));
    for (let i = 0; i < 2; i++) this.tuftSprites.push(tuft(311 + i, DRY, false, false));
    for (let i = 0; i < 2; i++) this.tuftSprites.push(tuft(321 + i, REED, true, true));
    for (let i = 0; i < 5; i++) this.treeSprites.push(leafy(11 + i * 7, i * 6 - 10));
    for (let i = 0; i < 3; i++) this.treeSprites.push(pine(91 + i));
    for (let i = 0; i < 2; i++) this.treeSprites.push(bush(131 + i));
  },
  restoreVegetation(savedTrees, version) {
    if (savedTrees && version === this.vegetationVersion) {
      this.trees = savedTrees;
      const m = G.map;
      this.scrubArt = Uint8Array.from(m.scrub || new Uint8Array(m.W * m.H), value => value === 3 ? 3 : 0);
      this.indexVegetation();
      return;
    }
    this.collectTrees();
    if (!savedTrees) return;
    // Keep damage at matching positions when upgrading the vegetation layout.
    const treeKey = t => [t.x, t.y, !!t.bush, t.tuft ?? -1].join('/');
    const damage = new Map(savedTrees.filter(t => t.dead || t.fallen !== undefined).map(t => [treeKey(t), t]));
    for (const tree of this.trees) {
      const old = damage.get(treeKey(tree));
      if (!old) continue;
      if (old.dead) tree.dead = true;
      if (old.fallen !== undefined) {
        tree.fallen = old.fallen;
        tree.fallStarted = old.fallStarted;
      }
    }
  },
  collectTrees() {
    const m = G.map;
    this.trees = [];
    const zones = new Uint8Array(m.W * m.H), gaps = new Uint8Array(zones.length);
    for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
      if (m.get(x, y) !== T.FOREST) continue;
      const i = m.idx(x, y);
      let neighbors = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && m.get(x + dx, y + dy) === T.FOREST) neighbors++;
      }
      const interior = neighbors >= 7;
      const dense = interior && fbm(x * 0.13, y * 0.13, m.seed + 741) > 0.62;
      zones[i] = dense ? 3 : interior ? 2 : 1;
      const deadfall = interior && hash2(x, y, m.seed + 742) > (dense ? 0.94 : 0.986);
      if (deadfall && !m.deco[i] && !m.yardTiles[i]) {
        gaps[i] = 2;
        // A break in the crowns on the camera-facing side reveals the trunk.
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          const j = m.idx(x + dx, y + dy);
          gaps[j] ||= 1;
        }
      }
    }
    for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
      const t = m.get(x, y), i = m.idx(x, y);
      if (t === T.FOREST) {
        const dense = zones[i] === 3, interior = zones[i] >= 2;
        const roll = hash2(x, y, m.seed + 1);
        const n = gaps[i] ? 0 : dense ? 1 + (roll < 0.72) : interior ? 1 + (roll < 0.12) : +(roll < 0.46);
        const conifers = dense ? 0.94 : interior ? 0.57 : 0.09;
        for (let k = 0; k < n; k++) {
          const kind = hash2(x, y, k + 40);
          const woodlandTree = kind >= conifers ? (kind < (1 + conifers) / 2 ? 0 : 1) : dense || kind < conifers * 0.47 ? 3 : 2;
          this.trees.push({
            x: (x + 0.15 + hash2(x, y, k * 3 + 11) * 0.7) * TILE, y: (y + 0.15 + hash2(x, y, k * 3 + 12) * 0.7) * TILE,
            s: (dense ? 1.14 : interior ? 1.04 : 0.87) + hash2(x, y, k * 3 + 13) * 0.42,
            woodlandTree, v: kind < conifers ? 5 + Math.floor(kind / conifers * 3) : Math.floor((kind - conifers) / (1 - conifers) * 5), tx: x, ty: y,
          });
        }
        const undergrowth = hash2(x, y, m.seed + 742);
        if (!m.deco[m.idx(x, y)] && !m.yardTiles[m.idx(x, y)]) {
          if (undergrowth < (dense ? 0.43 : interior ? 0.17 : 0.1)) {
            this.trees.push({ x: (x + 0.26) * TILE, y: (y + 0.67) * TILE, tx: x, ty: y,
              s: 0.75 + roll * 0.48, v: 8, bush: true, forestArt: dense ? 2 : interior ? 1 : 0 });
          }
          if (gaps[i] === 2) {
            this.trees.push({ x: (x + 0.54) * TILE, y: (y + 0.48) * TILE, tx: x, ty: y,
              s: 1.08 + roll * 0.46, deadwood: true, forestArt: dense ? (roll < 0.5 ? 4 : 5) : 3 });
          }
        }
      } else if (t === T.GRASS && !m.yardTiles[m.idx(x, y)] && hash2(x, y, m.seed + 67) < 0.018) {
        this.trees.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, s: 0.65 + hash2(x, y, 81) * 0.4,
          v: Math.floor(hash2(x, y, 82) * 5), woodlandTree: Math.floor(hash2(x, y, 125) * 3), tx: x, ty: y });
      }
    }
    this.makeScrub();
    if (m.hasRiver) this.trees = this.trees.filter(t => {
      const rd = Math.abs(t.x / TILE - m.riverX(t.y / TILE));
      if (t.tuft === 6 || t.tuft === 7) return rd > 2.15;
      return rd > (t.tuft !== undefined ? 3.3 : 3.9);
    });
    for (const { x, y, bush } of m.yardPlants) {
      this.trees.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, tx: x, ty: y,
        v: bush ? 8 : 1, s: bush ? 0.82 : 0.56, forestArt: bush ? 0 : undefined, woodlandTree: bush ? undefined : (x + y) % 2, bush });
    }
    this.indexVegetation();
  },
  indexVegetation() {
    const m = G.map;
    this.vegGrid = new Array(m.W * m.H);
    for (const tree of this.trees) {
      const i = m.idx(tree.tx, tree.ty);
      (this.vegGrid[i] ||= []).push(tree);
    }
  },
  // ---- кустарник и трава: заросли у дорог, живые изгороди у полей, подлесок на опушках,
  //      высокая трава на лугах, камыш у воды. m.scrub: 1 — кусты, 2 — высокая трава, 3 — камыш
  makeScrub() {
    const m = G.map, W = m.W, H = m.H, sd = m.seed;
    const sc = m.scrub = new Uint8Array(W * H);
    const art = this.scrubArt = new Uint8Array(W * H);
    const near = (x, y, tt, r = 1) => {
      for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) if ((ox || oy) && m.get(x + ox, y + oy) === tt) return true;
      return false;
    };
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const t = m.get(x, y), i = y * W + x;
      if (m.deco[i] || m.yardTiles[i]) continue;
      if (t === T.SAND || (t === T.GRASS && near(x, y, T.WATER))) {
        if (near(x, y, T.WATER, 1) && hash2(x, y, sd + 7) < 0.75) sc[i] = 3;
        continue;
      }
      if (t !== T.GRASS || near(x, y, T.HOUSE) || near(x, y, T.BRIDGE, 2)) continue;
      const h = hash2(x, y, sd + 11);
      if (near(x, y, T.ROAD)) {                       // обочины
        if (fbm(x * 0.18, y * 0.18, sd + 501) > 0.53) sc[i] = 1; else if (h < 0.85) sc[i] = 2;
      } else if (near(x, y, T.FOREST)) {              // опушка, подлесок
        if (fbm(x * 0.2, y * 0.2, sd + 502) > 0.44) sc[i] = 1; else if (h < 0.6) sc[i] = 2;
      } else if (near(x, y, T.FIELD)) {               // межи и живые изгороди
        if (fbm(x * 0.13, y * 0.13, sd + 503) > 0.56) sc[i] = 1; else if (h < 0.45) sc[i] = 2;
      } else {                                        // луг
        const f = fbm(x * 0.07, y * 0.07, sd + 504);
        if (f > 0.66 && h < 0.25) sc[i] = 1; else if (f > 0.55) sc[i] = 2;
      }
    }
    // объекты растительности: кусты кучно, разного размера, пучки травы между ними
    const add = (o) => this.trees.push(o);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const v = sc[i];
      if (v !== 3 && (v !== 1 || near(x, y, T.ROAD) || !(near(x, y, T.FOREST) || near(x, y, T.FIELD)))) continue;
      art[i] = v;
      if (v === 1) {
        const edge = near(x, y, T.FOREST);
        if (hash2(x, y, sd + 737) < (edge ? 0.24 : 0.42)) {
          add({ x: (x + 0.24 + hash2(x, y, 31) * 0.52) * TILE,
                y: (y + 0.24 + hash2(x, y, 32) * 0.52) * TILE,
                s: 0.65 + hash2(x, y, 33) * 0.55, v: 8, tx: x, ty: y, bush: true, forestArt: edge ? 0 : 1 });
        }
        art[i] = 0;
        continue;
      }
      const groups = hash2(x, y, sd + 738) < 0.30 ? 2 : 1;
      for (let gI = 0; gI < groups; gI++) {
        const cx = x + 0.15 + hash2(x, y, gI * 9 + 41) * 0.7, cy = y + 0.15 + hash2(x, y, gI * 9 + 42) * 0.7;
        const cnt = 1 + (hash2(x, y, gI * 9 + 43) < 0.3);
        for (let k = 0; k < cnt; k++) {
          const g = 6 + (k & 1);
          add({ x: (cx + (hash2(x, y, gI * 9 + k + 50) - 0.5) * 0.3) * TILE, y: (cy + (hash2(x, y, gI * 9 + k + 51) - 0.5) * 0.3) * TILE,
                s: 0.7 + hash2(x, y, gI * 9 + k + 52) * 0.5, tx: x, ty: y, bush: true, tuft: g });
        }
      }
    }
  },
  paintUndergrowth(ctx, tx0, ty0, tw, th) {
    const m = G.map, W = m.W;
    for (let y = Math.max(0, ty0); y < Math.min(m.H, ty0 + th); y++) for (let x = Math.max(0, tx0); x < Math.min(W, tx0 + tw); x++) {
      const v = this.scrubArt[y * W + x];
      if (!v) continue;
      const rng = RNG(x * 7919 + y * 104729);
      const n = 60;
      ctx.lineWidth = 0.7;
      for (let k = 0; k < n; k++) {
        const px = (x + rng()) * TILE, py = (y + rng()) * TILE, l = 2 + rng() * 3, a = -0.8 + (rng() - 0.5) * 0.9;
        const c = rng() < 0.5 ? 'rgba(81,84,55,0.22)' : 'rgba(47,57,37,0.24)';
        ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); ctx.stroke();
      }
    }
  },
  // Техника подминает кусты и траву, танки также валят одиночные деревья.
  flattenVeg(x, y, r, tankAngle) {
    const m = G.map, g = this.vegGrid;
    if (!g) return;
    for (let ty = Math.max(0, Math.floor((y - r) / TILE)); ty < m.H && ty <= Math.floor((y + r) / TILE); ty++) {
      for (let tx = Math.max(0, Math.floor((x - r) / TILE)); tx < m.W && tx <= Math.floor((x + r) / TILE); tx++) {
        const list = g[m.idx(tx, ty)];
        if (!list) continue;
        for (const o of list) {
          if (o.dead || o.deadwood || o.fallen !== undefined || Math.hypot(o.x - x, o.y - y) >= r) continue;
          if (!o.bush || o.young) {
            if (tankAngle === undefined || m.get(tx, ty) === T.FOREST) continue;
            const [dx, dy] = ISO(Math.cos(tankAngle), Math.sin(tankAngle));
            const angle = Math.atan2(dy, dx) + Math.PI / 2;
            o.fallen = angle > Math.PI ? angle - 2 * Math.PI : angle;
            o.fallStarted = G.time;
            spawnParticle('dust', o.x, o.y, { size: 5, life: 0.55, vz: 12 });
          } else o.dead = true;
        }
      }
    }
  },
  removeTreesIn(tx0, ty0, tw, th) {
    const m = G.map;
    this.trees = this.trees.filter(t => {
      if (t.tx < tx0 || t.ty < ty0 || t.tx >= tx0 + tw || t.ty >= ty0 + th) return true;
      const tt = m.get(t.tx, t.ty);
      const keep = tt === T.FOREST || tt === T.GRASS || (t.bush && tt === T.SAND);
      if (!keep) t.dead = true;
      return keep;
    });
  },

  // ---------------- земля ----------------
  tileColor(t) {
    return [[96, 122, 58], [150, 136, 76], [60, 82, 42], [52, 86, 104], [140, 118, 84], [112, 84, 56], [150, 60, 45], [112, 104, 94], [168, 152, 108]][t];
  },
  paintRegion(tx0, ty0, tw, th) {
    const m = G.map, ctx = this.tctx;
    tx0 = Math.max(0, tx0); ty0 = Math.max(0, ty0);
    tw = Math.min(m.W - tx0, tw); th = Math.min(m.H - ty0, th);
    const px0 = tx0 * TILE, py0 = ty0 * TILE, pw = tw * TILE, ph = th * TILE;
    const img = ctx.createImageData(pw, ph);
    const d = img.data;
    const seed = m.seed;
    const gw = Math.ceil(pw / 4) + 1, gh = Math.ceil(ph / 4) + 1;
    const jx = new Float32Array(gw * gh), jy = new Float32Array(gw * gh), lo = new Float32Array(gw * gh);
    for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
      const wx = px0 + gx * 4, wy = py0 + gy * 4;
      const k = gy * gw + gx;
      jx[k] = (vnoise(wx / 9, wy / 9, seed + 31) - 0.5) * 12;
      jy[k] = (vnoise(wx / 9, wy / 9, seed + 57) - 0.5) * 12;
      lo[k] = fbm(wx / 160, wy / 160, seed + 3) * 0.6 + vnoise(wx / 23, wy / 23, seed + 5) * 0.4;
    }
    if (this.texMode) {
      const fm = new Float32Array(gw * gh), wm = new Float32Array(gw * gh);
      const forest = new Float32Array(gw * gh), rubble = new Float32Array(gw * gh);
      for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
        const k = gy * gw + gx, wx = px0 + gx * 4, wy = py0 + gy * 4;
        fm[k] = this.sampleMask(this.maskF, wx, wy);
        wm[k] = this.sampleMask(this.maskW, wx, wy);
        const x = wx + jx[k] * 1.3, y = wy + jy[k] * 1.3;
        forest[k] = this.sampleGroundEdge(this.forestTiles, x, y);
        rubble[k] = this.sampleGroundEdge(m.terr, x, y, T.RUBBLE);
      }
      this.paintTextured(d, pw, ph, px0, py0, gw, jx, jy, lo, fm, wm, forest, rubble);
    } else {
    let hs = (seed * 9301 + 49297 + tx0 * 7 + ty0 * 13) >>> 0;
    for (let y = 0; y < ph; y++) {
      const wy = py0 + y;
      const gy = y >> 2;
      for (let x = 0; x < pw; x++) {
        const wx = px0 + x;
        const k = gy * gw + (x >> 2);
        const sx = Math.floor((wx + jx[k]) / TILE), sy = Math.floor((wy + jy[k]) / TILE);
        let t = m.get(sx, sy);
        const tTrue = m.terr[Math.floor(wy / TILE) * m.W + Math.floor(wx / TILE)];
        if (tTrue === T.BRIDGE || tTrue === T.HOUSE || t === T.BRIDGE || t === T.HOUSE) t = tTrue;
        if (t === T.HOUSE) t = T.GRASS;
        // дорога — по плавной оси; на срезанных углах проступает прежняя земля
        if (this.roadSegGrid && tTrue !== T.BRIDGE && tTrue !== T.HOUSE && t !== T.BRIDGE) {
          const rl = this.roadSegGrid[Math.floor(wy / TILE) * m.W + Math.floor(wx / TILE)];
          if (rl) {
            const dr = this.roadDist(wx / TILE, wy / TILE, rl) + jx[k] * 0.022 - jy[k] * 0.012;
            if (dr < 1.02) t = T.ROAD;
            else if (t === T.ROAD) { t = m.terrPre ? m.terrPre[sy * m.W + sx] : T.GRASS; if (t === T.ROAD || t === T.HOUSE) t = T.GRASS; }
          }
        }
        // река и берег — по плавной линии русла, а не по клеткам
        if (m.hasRiver && tTrue !== T.BRIDGE && t !== T.BRIDGE) {
          const rd = Math.abs(wx / TILE - m.riverX(wy / TILE)) + jx[k] * 0.03 + jy[k] * 0.015;
          if (rd < 4.4) {
            if (rd < 2.3) { if (tTrue !== T.ROAD) t = T.WATER; }
            else if (rd < 3.35) { if (tTrue !== T.ROAD) t = T.SAND; }
            else if (t === T.WATER || t === T.SAND) t = (tTrue === T.WATER || tTrue === T.SAND) ? T.GRASS : tTrue;
          }
        }
        hs = (hs * 1664525 + 1013904223) >>> 0;
        const wn = (hs >>> 24) / 255 - 0.5;
        const l = lo[k];
        let r, g, b;
        if (t === T.GRASS) {
          r = 84 + l * 40 + wn * 16; g = 110 + l * 38 + wn * 18; b = 50 + l * 18 + wn * 10;
        } else if (t === T.FIELD) {
          const dir = m.fieldDir[sy * m.W + sx] || 0;
          const st = (((dir ? wx : wy) >> 2) & 1);
          r = 150 + l * 30 + wn * 14 - st * 20; g = 134 + l * 26 + wn * 12 - st * 16; b = 72 + wn * 10 - st * 8;
        } else if (t === T.FOREST) {
          r = 58 + l * 22 + wn * 12; g = 76 + l * 22 + wn * 12; b = 38 + wn * 8;
        } else if (t === T.WATER) {
          const dd = Math.abs(wx / TILE - m.riverX(wy / TILE)) / 2.3;
          const deep = 1 - Math.min(1, dd);
          r = 70 - deep * 30 + wn * 5; g = 104 - deep * 32 + wn * 6; b = 116 - deep * 16 + wn * 6;
          const wave = Math.sin(wx * 0.11 + wy * 0.21 + l * 6);
          if (wave > 0.94) { r += 20; g += 22; b += 24; }
        } else if (t === T.ROAD) {
          r = 134 + l * 18 + wn * 18; g = 113 + l * 14 + wn * 15; b = 81 + wn * 10;
        } else if (t === T.BRIDGE) {
          r = 52; g = 86; b = 104;
        } else if (t === T.RUBBLE) {
          r = 104 + wn * 40; g = 98 + wn * 36; b = 88 + wn * 34;
        } else {
          r = 160 + l * 20 + wn * 14; g = 146 + l * 18 + wn * 12; b = 104 + wn * 10;
        }
        const i = (y * pw + x) * 4;
        d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
      }
    }
    }
    ctx.putImageData(img, px0, py0);
    ctx.save();
    ctx.beginPath(); ctx.rect(px0, py0, pw, ph); ctx.clip();
    this.paintOverlays(tx0 - 2, ty0 - 2, tw + 4, th + 4);
    ctx.restore();
  },

  // Инверсия проекции вдоль диагонали x = y: подъём сдвигает обе координаты одинаково.
  groundOffset(x, y, maxHeight) {
    let low = 0, high = maxHeight;
    while (high - low > 0.125) {
      const mid = (low + high) / 2;
      if (G.map.heightAt(x + mid, y + mid) > mid) low = mid;
      else high = mid;
    }
    return low === 0 ? 0 : (low + high) / 2;
  },

  buildRelief() {
    const m = G.map;
    this.maxRelief = Math.max(0, ...m.hills.map(h => h.height));
    this.relief = m.hills.map(hill => {
      const x = (hill.x - hill.rx) * TILE - hill.height;
      const y = (hill.y - hill.ry) * TILE - hill.height;
      const w = 2 * hill.rx * TILE + hill.height, h = 2 * hill.ry * TILE + hill.height;
      const canvas = () => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c.getContext('2d');
      };
      const terrain = canvas(), fog = canvas(), fogImage = fog.createImageData(w, h);
      const pixels = new Uint32Array(w * h), fogTiles = new Uint32Array(w * h);
      const fogX = new Float32Array(w * h), fogY = new Float32Array(w * h);
      const light = new Float32Array(w * h);
      for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
        const dx = x + px + 0.5, dy = y + py + 0.5;
        const lift = this.groundOffset(dx, dy, hill.height);
        const sx = dx + lift, sy = dy + lift, i = py * w + px;
        pixels[i] = (Math.floor(sy - y) * w + Math.floor(sx - x)) * 4;
        const fx = sx / TILE - 0.5, fy = sy / TILE - 0.5;
        fogTiles[i] = m.idx(Math.floor(fx), Math.floor(fy)) * 4 + 3;
        fogX[i] = fx - Math.floor(fx); fogY[i] = fy - Math.floor(fy);
        light[i] = 1 + (m.heightAt(sx + 2, sy + 2) - m.heightAt(sx - 2, sy - 2)) * 0.3;
      }
      return { x, y, w, h, terrain, fog, fogImage, pixels, fogTiles, fogX, fogY, light };
    });
    this.reliefDirty = true;
  },

  refreshRelief() {
    const alpha = this.fogImg.data, stride = G.map.W * 4;
    for (const p of this.relief) {
      if (this.reliefDirty) {
        const source = this.tctx.getImageData(p.x, p.y, p.w, p.h);
        const image = p.terrain.createImageData(p.w, p.h);
        for (let i = 0; i < p.pixels.length; i++) {
          const j = p.pixels[i], k = i * 4, light = p.light[i];
          image.data[k] = source.data[j] * light;
          image.data[k + 1] = source.data[j + 1] * light;
          image.data[k + 2] = source.data[j + 2] * light;
          image.data[k + 3] = 255;
        }
        p.terrain.putImageData(image, 0, 0);
      }
      const fog = p.fogImage.data;
      for (let i = 0; i < p.fogTiles.length; i++) {
        const k = i * 4;
        fog[k] = 22; fog[k + 1] = 20; fog[k + 2] = 15;
        const j = p.fogTiles[i], x = p.fogX[i], y = p.fogY[i];
        const a = alpha[j] + (alpha[j + 4] - alpha[j]) * x;
        const b = alpha[j + stride] + (alpha[j + stride + 4] - alpha[j + stride]) * x;
        fog[k + 3] = a + (b - a) * y;
      }
      p.fog.putImageData(p.fogImage, 0, 0);
    }
    this.reliefDirty = false;
  },

  invalidateRelief(x, y, radius) {
    if (this.relief?.some(p => x + radius >= p.x && x - radius < p.x + p.w &&
                              y + radius >= p.y && y - radius < p.y + p.h)) this.reliefDirty = true;
  },

  // ---- маски на сетке клеток (размытые): близость леса и воды ----
  buildMasks() {
    const m = G.map, W = m.W, H = m.H;
    const blur = (src, r) => {
      let a = src;
      for (let pass = 0; pass < 2; pass++) {
        const b = new Float32Array(W * H), c = new Float32Array(W * H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          let s = 0, n = 0;
          for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < W) { s += a[y * W + xx]; n++; } }
          b[y * W + x] = s / n;
        }
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
          let s = 0, n = 0;
          for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < H) { s += b[yy * W + x]; n++; } }
          c[y * W + x] = s / n;
        }
        a = c;
      }
      return a;
    };
    const f = new Float32Array(W * H), w = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const t = m.terr[i];
      f[i] = t === T.FOREST || (t === T.ROAD && m.terrPre?.[i] === T.FOREST) ? 1 : 0;
      w[i] = t === T.WATER || t === T.BRIDGE ? 1 : 0;
    }
    this.maskF = blur(f, 1);
    this.forestTiles = f;
    this.maskW = blur(w, 1);
  },
  // дороги рисуются по плавной оси (сглаженная ломаная), а не по клеткам
  buildRoadField() {
    const m = G.map, W = m.W, H = m.H;
    this.roadSegGrid = new Array(W * H);
    this.rutSegGrid = new Array(W * H);
    const addLine = (grid, points, padding) => {
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1], [bx, by] = points[i];
        const dx = bx - ax, dy = by - ay, lengthSq = dx * dx + dy * dy;
        if (lengthSq < 1e-8) continue;
        const segment = { ax, ay, dx, dy, inverseLengthSq: 1 / lengthSq };
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - padding));
        const x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx) + padding));
        const y0 = Math.max(0, Math.floor(Math.min(ay, by) - padding));
        const y1 = Math.min(H - 1, Math.floor(Math.max(ay, by) + padding));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          (grid[y * W + x] ||= []).push(segment);
        }
      }
    };
    for (const road of m.roads || []) {
      const points = roundRoad(road);
      addLine(this.roadSegGrid, points, 1.8);
      for (const offset of [-0.46, 0.46]) {
        const ruts = points.map(([x, y], i) => {
          const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
          const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1;
          return [x - dy / length * offset, y + dx / length * offset];
        });
        addLine(this.rutSegGrid, ruts, 0.4);
      }
    }
  },

  roadDist(fx, fy, list) {
    let best = Infinity;
    for (const { ax, ay, dx, dy, inverseLengthSq } of list) {
      const x = fx - ax, y = fy - ay;
      const t = clamp((x * dx + y * dy) * inverseLengthSq, 0, 1);
      const ox = x - dx * t, oy = y - dy * t;
      best = Math.min(best, ox * ox + oy * oy);
    }
    return Math.sqrt(best);
  },
  sampleMask(a, wx, wy, type) {
    const m = G.map;
    const fx = clamp(wx / TILE - 0.5, 0, m.W - 1.001), fy = clamp(wy / TILE - 0.5, 0, m.H - 1.001);
    const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0;
    const i = y0 * m.W + x0;
    const j = i + m.W;
    if (type !== undefined) {
      return ((a[i] === type) * (1 - ax) + (a[i + 1] === type) * ax) * (1 - ay) +
             ((a[j] === type) * (1 - ax) + (a[j + 1] === type) * ax) * ay;
    }
    return (a[i] * (1 - ax) + a[i + 1] * ax) * (1 - ay) + (a[j] * (1 - ax) + a[j + 1] * ax) * ay;
  },
  sampleGroundEdge(tiles, x, y, type) {
    const r = TILE / 3;
    return (this.sampleMask(tiles, x, y, type) * 2 +
      this.sampleMask(tiles, x - r, y, type) + this.sampleMask(tiles, x + r, y, type) +
      this.sampleMask(tiles, x, y - r, type) + this.sampleMask(tiles, x, y + r, type)) / 6;
  },

  // земля из фото-текстур: цвет приводится к палитре клетки, плюс крупные пятна, затенение у леса, мокрый берег
  paintTextured(d, pw, ph, px0, py0, gw, jx, jy, lo, fm, wm, forest, rubble) {
    const m = G.map, A = ASSETS.tex;
    const TGT = {
      [T.GRASS]: ['grass', [96, 103, 55]], [T.FIELD]: ['field', [138, 124, 84]], [T.FOREST]: ['forest', [76, 72, 49]],
      [T.WATER]: ['water', [52, 78, 80]], [T.ROAD]: ['road', [128, 111, 87]], [T.BRIDGE]: ['water', [52, 78, 80]],
      [T.RUBBLE]: ['rubble', [112, 102, 92]], [T.SAND]: ['sand', [164, 148, 110]],
    };
    // насколько сохранять контраст фото-текстуры
    const CON = { [T.GRASS]: 0.74, [T.FIELD]: 0.38, [T.FOREST]: 0.32, [T.WATER]: 0.9, [T.ROAD]: 0.68, [T.BRIDGE]: 0.9, [T.RUBBLE]: 0.9, [T.SAND]: 0.7 };
    const DETAIL = { [T.GRASS]: 2, [T.FIELD]: 5, [T.FOREST]: 7, [T.RUBBLE]: 2, [T.SAND]: 2, [T.ROAD]: 2 };
    const L = {};
    for (const t in TGT) {
      const [n, c] = TGT[t], tx = ASSETS.has(n) ? A[n] : A.road;
      L[t] = { d: tx.d, w: tx.w, h: tx.h, kr: c[0] / tx.mean[0], kg: c[1] / tx.mean[1], kb: c[2] / tx.mean[2], c, con: CON[t],
        scale: DETAIL[t] || 1, lum: t == T.WATER || t == T.BRIDGE, ml: (tx.mean[0] + tx.mean[1] * 2 + tx.mean[2]) * 0.25 };
    }
    const worn = ASSETS.has('grass_worn') ? A.grass_worn : null;
    const wornGrass = worn && {
      d: worn.d, w: worn.w, h: worn.h, c: [105, 105, 67], con: 0.82, scale: 2,
      kr: 105 / worn.mean[0], kg: 105 / worn.mean[1], kb: 67 / worn.mean[2],
    };
    const coverage = (distance, center, width) => smooth(clamp((center + width - distance) / (2 * width), 0, 1));
    const blend = (i, tx, x, y, weight, br, wetR = 1, wetG = 1, wetB = 1) => {
      if (weight <= 0) return;
      const ti = (((y * tx.scale) % tx.h) * tx.w + (x * tx.scale) % tx.w) * 4;
      const r = (tx.c[0] + (tx.d[ti] * tx.kr - tx.c[0]) * tx.con) * br * wetR;
      const g = (tx.c[1] + (tx.d[ti + 1] * tx.kg - tx.c[1]) * tx.con) * br * wetG;
      const b = (tx.c[2] + (tx.d[ti + 2] * tx.kb - tx.c[2]) * tx.con) * br * wetB;
      d[i] += (r - d[i]) * weight;
      d[i + 1] += (g - d[i + 1]) * weight;
      d[i + 2] += (b - d[i + 2]) * weight;
    };
    for (let y = 0; y < ph; y++) {
      const wy = py0 + y, gy = y >> 2;
      const fy = (y & 3) / 4;
      for (let x = 0; x < pw; x++) {
        const wx = px0 + x;
        const k = gy * gw + (x >> 2);
        const sx = Math.floor((wx + jx[k]) / TILE), sy = Math.floor((wy + jy[k]) / TILE);
        let t = m.get(sx, sy);
        const tile = m.idx(Math.floor(wx / TILE), Math.floor(wy / TILE));
        const tTrue = m.terr[tile];
        if (tTrue === T.HOUSE || t === T.HOUSE) t = T.GRASS;
        const road = this.roadSegGrid?.[tile];
        const roadDistance = road ? this.roadDist(wx / TILE, wy / TILE, road) : Infinity;
        const roadAlpha = road
          ? coverage(roadDistance + jx[k] * 0.012 - jy[k] * 0.009, 1.02, 0.32) : 0;
        if (t === T.ROAD && m.roads) t = m.inb(sx, sy) ? (m.terrPre?.[m.idx(sx, sy)] ?? T.GRASS) : T.GRASS;
        if (t === T.FOREST || t === T.RUBBLE ||
            (m.hasRiver && (t === T.WATER || t === T.SAND || t === T.BRIDGE))) t = T.GRASS;
        if (!L[t]) t = T.GRASS;
        const rd = m.hasRiver ? Math.abs(wx / TILE - m.riverX(wy / TILE)) + jx[k] * 0.019 + jy[k] * 0.012 : Infinity;
        // билинейно по сетке 4px
        const fx = (x & 3) / 4, k1 = k + 1, k2 = k + gw, k3 = k2 + 1;
        const lerp4 = (a) => (a[k] * (1 - fx) + a[k1] * fx) * (1 - fy) + (a[k2] * (1 - fx) + a[k3] * fx) * fy;
        const l = lerp4(lo), f = lerp4(fm), w = lerp4(wm);
        const tx = L[t];
        let u = wx, v = wy;
        const fdir = t === T.FIELD ? m.fieldDir[sy * m.W + sx] : 0;
        if (fdir) { u = wy; v = wx; }
        const ti = (((v * tx.scale) % tx.h) * tx.w + (u * tx.scale) % tx.w) * 4;
        let br = 0.8 + l * 0.42;
        const cc = tx.c, cn = tx.con;
        let r, g, b;
        if (tx.lum) {
          const dl = ((tx.d[ti] + tx.d[ti + 1] * 2 + tx.d[ti + 2]) * 0.25 - tx.ml) * cn;
          r = cc[0] + dl; g = cc[1] + dl; b = cc[2] + dl;
        } else {
          r = cc[0] + (tx.d[ti] * tx.kr - cc[0]) * cn; g = cc[1] + (tx.d[ti + 1] * tx.kg - cc[1]) * cn; b = cc[2] + (tx.d[ti + 2] * tx.kb - cc[2]) * cn;
        }
        if (t === T.FIELD) {
          const variant = m.fieldVar?.[sy * m.W + sx] || 0;
          const row = fdir ? wy : wx, along = fdir ? wx : wy;
          const soil = ((r + g * 2 + b) * 0.25 - 119) * 0.48;
          const spacing = variant === 4 ? 8 : 7;
          const rowPosition = (row + (l - 0.5) * 1.6) / spacing;
          const ridge = 0.5 + 0.5 * Math.cos(rowPosition * Math.PI * 2);
          const shade = soil + (ridge - 0.5) * 11;
          if (variant === 2 || variant === 4) {
            const rowIndex = Math.floor(rowPosition + 0.5);
            const stagger = (rowIndex & 1) * 3.5;
            const across = Math.abs(rowPosition - rowIndex) * spacing;
            const alongPlant = Math.abs((along + stagger) % 7 - 3.5);
            const canopy = smooth(clamp(1.33 - (across / 1.65) ** 2 - (alongPlant / 2.95) ** 2, 0, 1));
            const growth = canopy * (0.66 + l * 0.28);
            r = 99 + shade - growth * 27;
            g = 79 + shade + growth * 24;
            b = 58 + shade - growth * 9;
          } else {
            const palette = variant === 1 ? [100, 79, 58] : variant === 3 ? [137, 124, 86] : [124, 111, 75];
            r = palette[0] + shade;
            g = palette[1] + shade;
            b = palette[2] + shade;
          }
        }
        if (t === T.GRASS || t === T.FIELD || t === T.ROAD) {
          br *= 1 - f * 0.28;                       // тень от опушки
          const wet = Math.max(0, w - 0.05) * 0.5;  // сырая земля у воды
          r *= 1 - wet * 0.5; g *= 1 - wet * 0.3; b *= 1 - wet * 0.35;
        } else if (t === T.FOREST) {
          br *= 0.92 - f * 0.12;
        } else if (t === T.SAND) {
          const wet = clamp((w - 0.25) * 1.6, 0, 1);
          r *= 1 - wet * 0.38; g *= 1 - wet * 0.34; b *= 1 - wet * 0.3;
        } else if (t === T.WATER || t === T.BRIDGE) {
          const deep = clamp((w - 0.55) * 2.4, 0, 1);
          r = r * (1 - deep * 0.45) + 10 * deep; g = g * (1 - deep * 0.38) + 12 * deep; b = b * (1 - deep * 0.25) + 16 * deep;
          const edge = clamp(1 - Math.abs(w - 0.5) * 8, 0, 1); // пена у берега
          r += edge * 30; g += edge * 32; b += edge * 30;
          br = 0.95 + l * 0.1;
        }
        const i = (y * pw + x) * 4;
        d[i] = r * br; d[i + 1] = g * br; d[i + 2] = b * br; d[i + 3] = 255;
        const light = 0.8 + l * 0.42;
        if (t === T.FIELD) {
          const fieldCoverage = this.sampleMask(m.terr, wx + jx[k] * 0.45, wy + jy[k] * 0.45, T.FIELD);
          blend(i, L[T.GRASS], wx, wy, (1 - smooth(clamp(fieldCoverage * 1.3, 0, 1))) * 0.58, br);
        }
        if (t === T.GRASS && wornGrass) {
          const yard = this.sampleMask(m.yardTiles, wx + jx[k], wy + jy[k]);
          const shoulder = road
            ? coverage(roadDistance + jx[k] * 0.018, 1.48, 0.31)
            : this.sampleMask(m.terr, wx + jx[k], wy + jy[k], T.ROAD);
          const wear = Math.max(yard * 0.9, shoulder * 0.82) * (0.72 + l * 0.45);
          blend(i, wornGrass, wx, wy, wear, br,
            1 - Math.max(0, w - 0.05) * 0.25, 1 - Math.max(0, w - 0.05) * 0.15,
            1 - Math.max(0, w - 0.05) * 0.175);
        }
        blend(i, L[T.FOREST], wx, wy, smooth(clamp((lerp4(forest) - 0.13) / 0.74, 0, 1)), light * (0.96 - f * 0.1));
        blend(i, L[T.RUBBLE], wx, wy, smooth(clamp((lerp4(rubble) - 0.16) / 0.64, 0, 1)), light);
        if (roadAlpha > 0) {
          // Колеи уплотняют грунт, сухая пыль ложится между ними и на обочине.
          const tracks = this.rutSegGrid[tile];
          const rutDistance = tracks ? this.roadDist(wx / TILE, wy / TILE, tracks) : Infinity;
          const rut = coverage(rutDistance + (l - 0.5) * 0.12, 0.13, 0.10)
            * (0.72 + smooth(clamp((l - 0.24) / 0.5, 0, 1)) * 0.28);
          const dust = (1 - rut) * smooth(clamp((l - 0.28) / 0.43, 0, 1));
          // Размытые влажные пятна заметнее на подходе к берегу и в колеях.
          const bank = smooth(clamp((w - 0.07) / 0.35, 0, 1));
          const dampPatch = smooth(clamp((0.55 - l) * 4, 0, 1));
          const mud = clamp((bank * 0.85 + dampPatch * 0.2) * (0.65 + rut * 0.35), 0, 1);
          const roadLight = light * (1 - f * 0.28) * (1 - rut * 0.10 + dust * (1 - mud) * 0.13);
          blend(i, L[T.ROAD], wx, wy, roadAlpha, roadLight,
            1 - mud * 0.31, 1 - mud * 0.32, 1 - mud * 0.29);
        }
        if (rd < 3.65) {
          const wet = clamp((w - 0.25) * 1.6, 0, 1);
          blend(i, L[T.SAND], wx, wy, coverage(rd, 3.35, 0.27) * (1 - roadAlpha), light, 1 - wet * 0.38, 1 - wet * 0.34, 1 - wet * 0.3);
          const waterAlpha = coverage(rd, 2.3, 0.19);
          const water = L[T.WATER], j = ((wy % water.h) * water.w + wx % water.w) * 4;
          const dl = ((water.d[j] + water.d[j + 1] * 2 + water.d[j + 2]) * 0.25 - water.ml) * water.con;
          const deep = clamp((w - 0.55) * 2.4, 0, 1), edge = clamp(1 - Math.abs(w - 0.5) * 8, 0, 1);
          d[i] += (((water.c[0] + dl) * (1 - deep * 0.45) + 10 * deep + edge * 30) * (0.95 + l * 0.1) - d[i]) * waterAlpha;
          d[i + 1] += (((water.c[1] + dl) * (1 - deep * 0.38) + 12 * deep + edge * 32) * (0.95 + l * 0.1) - d[i + 1]) * waterAlpha;
          d[i + 2] += (((water.c[2] + dl) * (1 - deep * 0.25) + 16 * deep + edge * 30) * (0.95 + l * 0.1) - d[i + 2]) * waterAlpha;
        }
      }
    }
  },

  paintOverlays(tx0, ty0, tw, th) {
    const m = G.map, ctx = this.tctx;
    const x0 = tx0 * TILE, y0 = ty0 * TILE, x1 = (tx0 + tw) * TILE, y1 = (ty0 + th) * TILE;
    if (this.scrubArt) this.paintUndergrowth(ctx, tx0, ty0, tw, th);
    if (G.craters && G.craters.length) {
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      for (const c of G.craters) if (c[0] > x0 - 30 && c[0] < x1 + 30 && c[1] > y0 - 30 && c[1] < y1 + 30) this.paintCrater(ctx, c);
      ctx.restore();
    }
    for (const b of G.blood || []) if (b[0] > x0 && b[0] < x1 && b[1] > y0 && b[1] < y1) this.paintBlood(ctx, b[0], b[1], b[2]);
    for (const c of G.corpses || []) if (c.x > x0 && c.x < x1 && c.y > y0 && c.y < y1) this.paintCorpse(ctx, c);
    const rng = RNG(m.seed + tx0 * 31 + ty0 * 17);
    // мосты
    for (let y = ty0; y < ty0 + th; y++) for (let x = tx0; x < tx0 + tw; x++) {
      if (m.get(x, y) !== T.BRIDGE) continue;
      const px = x * TILE, py = y * TILE;
      if (ASSETS.pat.planks) {
        ctx.save(); ctx.beginPath(); ctx.rect(px, py, TILE, TILE); ctx.clip();
        ctx.translate(px, py); ctx.rotate(Math.PI / 2); ctx.scale(0.3, 0.3);
        ctx.fillStyle = ASSETS.pat.planks; ctx.fillRect(-200, -200, 400, 400);
        ctx.restore();
        ctx.fillStyle = 'rgba(70,45,25,0.2)'; ctx.fillRect(px, py, TILE, TILE);
      } else {
        ctx.fillStyle = '#6e5236'; ctx.fillRect(px, py, TILE, TILE);
        ctx.strokeStyle = 'rgba(40,28,16,0.6)'; ctx.lineWidth = 1;
        for (let k = 0; k < TILE; k += 4) { ctx.beginPath(); ctx.moveTo(px + k + 0.5, py); ctx.lineTo(px + k + 0.5, py + TILE); ctx.stroke(); }
      }
      if (m.get(x, y - 1) !== T.BRIDGE) { ctx.fillStyle = '#4a3420'; ctx.fillRect(px, py, TILE, 2); }
      if (m.get(x, y + 1) !== T.BRIDGE) { ctx.fillStyle = '#4a3420'; ctx.fillRect(px, py + TILE - 2, TILE, 2); }
      if (m.get(x, y - 1) !== T.BRIDGE) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(px, py - 4, TILE, 4); }
    }
    // тени деревьев (на земле)
    ctx.fillStyle = 'rgba(12,22,6,0.30)';
    for (const t of this.trees) {
      if (t.tx < tx0 || t.ty < ty0 || t.tx >= tx0 + tw || t.ty >= ty0 + th) continue;
      if (t.tuft !== undefined || t.dead || t.deadwood) continue;
      const r = (t.bush ? (t.young ? 7 : 4.5 * (t.sq || 1)) : 9) * t.s;
      ctx.beginPath(); ctx.ellipse(t.x + r * 0.9, t.y - r * 0.35, r * 1.1, r * 0.6, -0.45, 0, Math.PI * 2); ctx.fill();
    }
    // тени домов
    for (const b of m.buildings) {
      if (b.destroyed) continue;
      if (b.x + b.w < tx0 || b.y + b.h < ty0 || b.x > tx0 + tw || b.y > ty0 + th) continue;
      const X0 = b.x * TILE + 2, Y0 = b.y * TILE + 2, X1 = (b.x + b.w) * TILE - 2, Y1 = (b.y + b.h) * TILE - 2;
      ctx.fillStyle = 'rgba(10,15,5,0.38)';
      ctx.beginPath(); ctx.moveTo(X1, Y0); ctx.lineTo(X1 + 26, Y0 - 14); ctx.lineTo(X1 + 26, Y1 - 14); ctx.lineTo(X1, Y1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(X0, Y0); ctx.lineTo(X0 + 26, Y0 - 14); ctx.lineTo(X1 + 26, Y0 - 14); ctx.lineTo(X1, Y0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(60,55,45,0.6)'; ctx.fillRect(X0 - 1, Y0 - 1, X1 - X0 + 2, Y1 - Y0 + 2);
    }
    // мешки с песком
    for (let y = ty0; y < ty0 + th; y++) for (let x = tx0; x < tx0 + tw; x++) {
      if (!m.inb(x, y) || !m.deco[m.idx(x, y)]) continue;
      this.drawSandbags(ctx, x, y);
    }
    // руины
    for (let y = ty0; y < ty0 + th; y++) for (let x = tx0; x < tx0 + tw; x++) {
      if (m.get(x, y) !== T.RUBBLE) continue;
      for (let k = 0; k < 7; k++) {
        const px = (x + rng()) * TILE, py = (y + rng()) * TILE, s = 2 + rng() * 5;
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(px + 1.5, py - 1, s, s * 0.7);
        ctx.fillStyle = rng() < 0.4 ? '#8b5a46' : rng() < 0.5 ? '#7a6a5c' : '#5b4e44';
        ctx.fillRect(px, py, s, s * 0.7);
      }
    }
  },

  drawSandbags(ctx, x, y) {
    const px = x * TILE, py = y * TILE;
    const rng = RNG(x * 887 + y * 997 + G.map.seed);
    const angle = (rng() - 0.5) * 0.88;
    ctx.save();
    ctx.translate(px + TILE / 2, py + TILE / 2);
    ctx.rotate(angle);
    for (let k = 0; k < 4; k++) {
      const along = (k % 2 - 0.5) * 7 + (k > 1 ? 2 : 0) + (rng() - 0.5) * 1.6;
      const across = (k < 2 ? 2 : -1) + (rng() - 0.5) * 1.2;
      ctx.save();
      ctx.translate(along, across);
      ctx.rotate((rng() - 0.5) * 0.5);
      const canvas = ctx.createLinearGradient(0, -2.2, 0, 2.8);
      canvas.addColorStop(0, '#988873');
      canvas.addColorStop(0.47, k % 2 ? '#7d735d' : '#887a63');
      canvas.addColorStop(1, '#51493d');
      ctx.fillStyle = 'rgba(36,31,24,0.36)';
      ctx.beginPath(); ctx.ellipse(0.7, 1.2, 4.2, 2.3, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = canvas;
      ctx.beginPath(); ctx.roundRect(-3.9, -2.05, 7.8, 4.1, [1.5, 1.1, 1.5, 1.1]); ctx.fill();
      ctx.strokeStyle = '#50483a'; ctx.lineWidth = 0.4;
      ctx.beginPath(); ctx.moveTo(2.6, -1.6); ctx.quadraticCurveTo(3.2, 0, 2.8, 1.6); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  },

  paintMini() {
    const m = G.map, c = this.mini.getContext('2d');
    const img = c.createImageData(m.W, m.H);
    for (let i = 0; i < m.W * m.H; i++) {
      const col = this.tileColor(m.terr[i]);
      const lift = m.highGround[i] ? 28 : 0;
      img.data[i * 4] = col[0] + lift; img.data[i * 4 + 1] = col[1] + lift; img.data[i * 4 + 2] = col[2] + lift; img.data[i * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  },

  processDirty() {
    const m = G.map;
    while (m.dirtyRects.length) {
      const [x, y, w, h] = m.dirtyRects.pop();
      this.removeTreesIn(x, y, w, h);
      this.paintRegion(x - 1, y - 1, w + 2, h + 2);
      this.reliefDirty = true;
      this.paintMini();
    }
  },

  // ---------------- декали (на землю) ----------------
  // следы гусениц и колёс: остаются только на мягком грунте (земляная дорога, трава, поле, берег);
  // на мосту, в руинах, на мощёном — нет. Хранятся и перерисовываются, не исчезают.
  decalTrack(u) {
    if (u.side !== 'player' && !VIS.targetVisible('player', u)) return;
    const t = G.map.get(u.tileX, u.tileY);
    const soft = TRACK_SOFT[t];
    if (!soft) return;
    const wheeled = !u.tpl.halftrack && (u.tpl.truck || u.tpl.wheeled);
    const tr = { x: u.x, y: u.y, a: u.angle, off: u.size[1] * 0.37, w: wheeled ? 1 : 0, t };
    const arr = (G.tracks = G.tracks || []);
    arr.push(tr);
    if (arr.length > 20000) arr.splice(0, 2000);

  },
  drawVisibleTracks(ctx) {
    const view = this.wview;
    for (const track of G.tracks || []) {
      const { x, y, off } = track;
      if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1) continue;
      const radius = Math.hypot(2.7, off + 2.5);
      let visible = true;
      for (let ty = Math.floor((y - radius) / TILE); ty <= Math.floor((y + radius) / TILE) && visible; ty++) {
        for (let tx = Math.floor((x - radius) / TILE); tx <= Math.floor((x + radius) / TILE); tx++) {
          if (!VIS.tileVisible('player', tx, ty)) { visible = false; break; }
        }
      }
      if (!visible) continue;
      const height = G.map.heightAt(x, y);
      ctx.save();
      ctx.translate(-height, -height);
      this.paintTrack(ctx, track);
      ctx.restore();
    }
  },
  paintTrack(ctx, tr) {
    const k = TRACK_SOFT[tr.t];
    ctx.save(); ctx.translate(tr.x, tr.y); ctx.rotate(tr.a);
    const off = tr.off;
    if (tr.w) {   // колёса: две узкие колеи
      ctx.fillStyle = `rgba(${k[0]},${k[1]},${k[2]},${k[3] * 0.9})`;
      ctx.fillRect(-2.6, -off - 0.7, 5.3, 1.4); ctx.fillRect(-2.6, off - 0.7, 5.3, 1.4);
    } else {
      for (const sy of [-off, off]) {
        ctx.fillStyle = `rgba(${k[0]},${k[1]},${k[2]},${k[3]})`;   // продавленная колея
        ctx.fillRect(-2.6, sy - 1.9, 5.3, 3.8);
        ctx.fillStyle = `rgba(${k[0] * 0.6 | 0},${k[1] * 0.6 | 0},${k[2] * 0.6 | 0},${k[3] * 1.1})`;   // отпечатки траков
        for (let i = 0; i < 3; i++) ctx.fillRect(-2.5 + i * 1.75, sy - 1.8, 0.65, 3.6);
        ctx.fillStyle = `rgba(${Math.min(255, k[0] * 1.5) | 0},${Math.min(255, k[1] * 1.45) | 0},${Math.min(255, k[2] * 1.4) | 0},${k[3] * 0.55})`;   // выдавленный край
        ctx.fillRect(-2.6, sy + 1.9, 5.3, 0.6); ctx.fillRect(-2.6, sy - 2.5, 5.3, 0.6);
      }
    }
    ctx.restore();
  },
  decalBlood(x, y, r) {
    this.invalidateRelief(x, y, r);
    const ctx = this.tctx;
    (G.blood = G.blood || []).push([x, y, r]);
    this.paintBlood(ctx, x, y, r);
  },
  paintBlood(ctx, x, y, r) {
    ctx.fillStyle = 'rgba(92,10,6,0.55)';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.7, (x * 7 + y) % 3, 0, 7); ctx.fill();
  },
  decalCorpse(u) {
    this.invalidateRelief(u.x, u.y, TILE);
    const c = { x: u.x, y: u.y, a: u.angle + rand(-1, 1), faction: u.faction, type: u.type, tx: u.tileX, ty: u.tileY };
    (G.corpses = G.corpses || []).push(c);
    this.paintCorpse(this.tctx, c);
  },
  paintCorpse(ctx, c) {
    const f = FACTIONS[c.faction];
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.a);
    ctx.fillStyle = 'rgba(80,8,5,0.6)'; ctx.beginPath(); ctx.ellipse(1, 1, 7, 5, 0.3, 0, 7); ctx.fill();
    const A = ASSETS.units;
    if (A && A[c.faction + '_inf_' + c.type]) { ctx.restore(); return; }
    ctx.fillStyle = f.inf; ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = f.helmet; ctx.beginPath(); ctx.arc(4.5, 0.5, 1.8, 0, 7); ctx.fill();
    ctx.strokeStyle = '#1b1712'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(-2, 2.5); ctx.lineTo(5, 4); ctx.stroke();
    ctx.restore();
  },
  decalCorpseOld(u) {
    const ctx = this.tctx, f = FACTIONS[u.faction];
    ctx.save(); ctx.translate(u.x, u.y); ctx.rotate(u.angle + rand(-1, 1));
    ctx.fillStyle = 'rgba(70,20,15,0.35)'; ctx.beginPath(); ctx.ellipse(0, 0, 5, 3.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = f.inf; ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = f.helmet; ctx.beginPath(); ctx.arc(4.5, 0.5, 1.8, 0, 7); ctx.fill();
    ctx.restore();
  },
  // воронка: тёмная чаша, бруствер выброшенной земли, комья вокруг; хранится и перерисовывается
  decalCrater(x, y, r) {
    this.invalidateRelief(x, y, r * 2);
    const tt = G.map.get(Math.floor(x / TILE), Math.floor(y / TILE));
    if (tt === T.WATER || tt === T.BRIDGE) return;
    r = Math.max(5, r);
    const c = [x, y, r, (Math.random() * 1e9) | 0];
    (G.craters = G.craters || []).push(c);
    this.paintCrater(this.tctx, c);
  },
  paintCrater(ctx, c) {
    const [x, y, r, seed] = c, rnd = RNG(seed);
    ctx.save();
    // опалённая земля
    let g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.2);
    g.addColorStop(0, 'rgba(28,22,15,0.45)'); g.addColorStop(1, 'rgba(28,22,15,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, 7); ctx.fill();
    // бруствер — неровное кольцо светлой вывороченной земли
    const N = 18, rim = [];
    for (let i = 0; i < N; i++) rim.push(r * (1.05 + rnd() * 0.35));
    ctx.beginPath();
    for (let i = 0; i <= N; i++) { const a = i / N * 6.2832, rr = rim[i % N]; i ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + rr, y); }
    g = ctx.createLinearGradient(x - r * 1.4, y, x + r * 1.4, y);
    g.addColorStop(0, 'rgba(150,128,94,0.9)'); g.addColorStop(0.5, 'rgba(120,100,72,0.88)'); g.addColorStop(1, 'rgba(84,68,48,0.85)');
    ctx.filter = 'blur(1.2px)'; ctx.fillStyle = g; ctx.fill(); ctx.filter = 'none';
    // чаша: свет с северо-запада, дальний (юго-восточный) склон освещён, ближний в тени
    ctx.beginPath(); ctx.ellipse(x, y, r * 0.78, r * 0.74, rnd() * 3, 0, 7);
    g = ctx.createLinearGradient(x - r * 0.85, y, x + r * 0.85, y);
    g.addColorStop(0, 'rgba(26,19,12,0.95)'); g.addColorStop(0.45, 'rgba(52,41,28,0.93)'); g.addColorStop(0.8, 'rgba(98,82,58,0.92)'); g.addColorStop(1, 'rgba(128,108,78,0.92)');
    ctx.fillStyle = g; ctx.fill();
    // дно
    g = ctx.createRadialGradient(x + r * 0.08, y + r * 0.08, 0, x, y, r * 0.45);
    g.addColorStop(0, 'rgba(14,10,6,0.6)'); g.addColorStop(1, 'rgba(14,10,6,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, 7); ctx.fill();
    // комья земли
    for (let i = 0, n = 6 + r * 1.2; i < n; i++) {
      const a = rnd() * 6.2832, d = r * (1.3 + rnd() * 1.1), s = 0.5 + rnd() * (r > 9 ? 1.6 : 1);
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(70,56,38,0.9)' : 'rgba(110,92,66,0.85)';
      ctx.fillRect(x + Math.cos(a) * d - s / 2, y + Math.sin(a) * d - s / 2, s, s);
    }
    ctx.restore();
  },
  inCrater(x, y) {
    for (const c of G.craters || []) { const dx = x - c[0], dy = y - c[1]; if (dx * dx + dy * dy < c[2] * c[2] * 1.3) return true; }
    return false;
  },

  updateFog() {
    const m = G.map, d = this.fogImg.data, vis = G.vis.player, gen = G.visGen.player, ex = G.explored;
    for (let i = 0; i < m.W * m.H; i++) {
      const a = vis[i] === gen ? 0 : (ex[i] ? 100 : 138);
      d[i * 4] = 22; d[i * 4 + 1] = 20; d[i * 4 + 2] = 15; d[i * 4 + 3] = a;
    }
    this.fctx.putImageData(this.fogImg, 0, 0);
    this.refreshRelief();
  },

  // ---------------- примитивы ----------------
  poly(ctx, pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) i ? ctx.lineTo(pts[i][0], pts[i][1]) : ctx.moveTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  },
  // призма над многоугольником pts (мировые [x,y]) от z0 до z1
  prism(ctx, pts, z0, z1, top, side, alpha = 1, outline = true) {
    const n = pts.length;
    let area = 0;
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sgn = area > 0 ? 1 : -1;
    ctx.lineWidth = 0.5; ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    if (z1 > z0) {
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        const ex = b[0] - a[0], ey = b[1] - a[1];
        const nx = sgn * ey, ny = -sgn * ex;
        if (nx + ny <= 0.001) continue;
        const len = Math.hypot(nx, ny) || 1;
        const lit = (-0.45 * nx + 0.9 * ny) / len;
        const k = 0.5 + 0.32 * (lit * 0.5 + 0.5);
        const a0 = ISO(a[0], a[1], z0), b0 = ISO(b[0], b[1], z0), b1 = ISO(b[0], b[1], z1), a1 = ISO(a[0], a[1], z1);
        if (this.fine && z1 - z0 > 2) {
          const g = ctx.createLinearGradient(0, a1[1], 0, a0[1]);
          const dust = [side[0] * 0.6 + 52, side[1] * 0.6 + 42, side[2] * 0.6 + 28];
          g.addColorStop(0, rgbStr(side, k * 1.12, alpha)); g.addColorStop(0.55, rgbStr(side, k * 0.92, alpha)); g.addColorStop(1, rgbStr(dust, k * 0.82, alpha));
          ctx.fillStyle = g;
        } else ctx.fillStyle = rgbStr(side, k, alpha);
        ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(b0[0], b0[1]); ctx.lineTo(b1[0], b1[1]); ctx.lineTo(a1[0], a1[1]); ctx.closePath();
        ctx.fill();
        if (this.grime) this.grimeFill(ctx);
        if (outline) ctx.stroke();
      }
    }
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const p = ISO(pts[i][0], pts[i][1], z1); i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]); }
    ctx.closePath();
    ctx.fillStyle = rgbStr(top, 1, alpha); ctx.fill();
    if (this.grime) this.grimeFill(ctx);
    if (outline) {
      ctx.stroke();
      if (this.fine) { ctx.strokeStyle = 'rgba(255,255,240,0.13)'; ctx.lineWidth = 0.5; ctx.stroke(); }
    }
  },
  // «грязь» на броне: шумовой узор поверх текущего контура
  makeGrime() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), img = g.createImageData(64, 64);
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const n = fbm(x / 10, y / 10, 7) * 0.75 + hash2(x, y, 3) * 0.25;
      const v = 255 - Math.max(0, n - 0.32) * 200;
      const i = (y * 64 + x) * 4;
      img.data[i] = v; img.data[i + 1] = v * 0.98; img.data[i + 2] = v * 0.94; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    this.grimePat = this.ctx.createPattern(c, 'repeat');
  },
  grimeFill(ctx) {
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = this.grimePat; ctx.fill(); ctx.restore();
  },
  // облака: мягкий шум, тени плывут по земле
  makeClouds() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d'), img = g.createImageData(S, S);
    // периодический шум: сумма синусоид с целыми частотами
    const rng = RNG(55), waves = [];
    for (let i = 0; i < 14; i++) waves.push([1 + Math.floor(rng() * 4), Math.floor(rng() * 5) - 2, rng() * 6.28, 0.5 + rng()]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let s = 0, n = 0;
      for (const [fx, fy, ph, a] of waves) { s += Math.sin((x * fx + y * fy) / S * 6.283 + ph) * a; n += a; }
      s = s / n * 2.2;
      const a = clamp((s - 0.15) * 1.3, 0, 1);
      const i = (y * S + x) * 4;
      img.data[i] = 20; img.data[i + 1] = 26; img.data[i + 2] = 34; img.data[i + 3] = a * a * 70;
    }
    g.putImageData(img, 0, 0);
    this.cloudPat = this.ctx.createPattern(c, 'repeat');
    this.cloudImg = c;
  },
  drawClouds(ctx) {
    if (!this.cloudPat || !this.wview) return;
    const v = this.wview, T2 = 128 * 14, t = G.time;
    const ox = ((t * 9) % T2 + T2) % T2, oy = ((t * 4) % T2 + T2) % T2;
    for (let y = Math.floor((v.y0 - oy) / T2) * T2 + oy; y < v.y1; y += T2)
      for (let x = Math.floor((v.x0 - ox) / T2) * T2 + ox; x < v.x1; x += T2)
        ctx.drawImage(this.cloudImg, x, y, T2, T2);
  },
  drawVignette(ctx) {
    const w = this.vw, h = this.vh;
    if (!this.vig || this.vig.w !== w || this.vig.h !== h) {
      const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,8,4,0.42)');
      this.vig = { w, h, g };
    }
    ctx.fillStyle = this.vig.g; ctx.fillRect(0, 0, w, h);
  },
  // локальные точки -> мир
  frame(cx, cy, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    return (lx, ly) => [cx + lx * c - ly * s, cy + lx * s + ly * c];
  },
  rectL(f, x0, y0, x1, y1) { return [f(x0, y0), f(x1, y0), f(x1, y1), f(x0, y1)]; },
  // рисовать «сверху» на высоте z (для эмблем, лежачих фигур)
  onPlane(ctx, z, fn) { ctx.save(); ctx.transform(1, 0.5, -1, 0.5, 0, -z); fn(); ctx.restore(); },
  groundShadow(ctx, pts, h) {
    const sh = pts.map(p => ISO(p[0] + h * 0.9, p[1] - h * 0.45, 0));
    this.poly(ctx, sh);
    ctx.strokeStyle = 'rgba(0,0,0,0.10)'; ctx.lineJoin = 'round'; ctx.lineWidth = 4; ctx.stroke();
    ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.30)'; ctx.fill();
    // контактная тень под корпусом
    const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
    this.poly(ctx, pts.map(p => ISO(c[0] + (p[0] - c[0]) * 1.08, c[1] + (p[1] - c[1]) * 1.08, 0)));
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fill();
  },

  // ---------------- кадр ----------------
  draw() {
    this.processDirty();
    const ctx = this.ctx, c = this.cam, dpr = this.dpr, m = G.map;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0e0b'; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const z = c.z * dpr;
    // --- земля (аффинная проекция плоской карты) ---
    ctx.setTransform(z, 0.5 * z, -z, 0.5 * z, -c.x * z, -c.y * z);
    const cs = [this.toWorld(0, 0), this.toWorld(this.vw, 0), this.toWorld(0, this.vh), this.toWorld(this.vw, this.vh)];
    const wx0 = clamp(Math.min(...cs.map(p => p.x)) - 40, 0, m.W * TILE), wx1 = clamp(Math.max(...cs.map(p => p.x)) + 40, 0, m.W * TILE);
    const wy0 = clamp(Math.min(...cs.map(p => p.y)) - 40, 0, m.H * TILE), wy1 = clamp(Math.max(...cs.map(p => p.y)) + 40, 0, m.H * TILE);
    this.wview = { x0: wx0, y0: wy0, x1: wx1, y1: wy1 };
    ctx.imageSmoothingEnabled = true;
    if (wx1 > wx0 && wy1 > wy0) ctx.drawImage(this.terrain, wx0, wy0, wx1 - wx0, wy1 - wy0, wx0, wy0, wx1 - wx0, wy1 - wy0);
    for (const p of this.relief) ctx.drawImage(p.terrain.canvas, p.x, p.y);
    // при сильном приближении земля мылится — мелкое зерно поверх возвращает фактуру
    if (this.cam.z > 1.9 && wx1 > wx0 && wy1 > wy0) {
      if (!this.grainPat) {
        const S = 96, c = document.createElement('canvas'); c.width = c.height = S;
        const g = c.getContext('2d'), id = g.createImageData(S, S), rng = RNG(777);
        for (let i = 0; i < S * S; i++) {
          const v = 128 + (rng() - 0.5) * 120 + (rng() < 0.04 ? (rng() - 0.6) * 160 : 0);
          id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255;
        }
        g.putImageData(id, 0, 0);
        this.grainPat = ctx.createPattern(c, 'repeat');
        this.grainPat.setTransform && this.grainPat.setTransform(new DOMMatrix().scale(0.42));
      }
      ctx.save();
      ctx.globalCompositeOperation = 'overlay';
      ctx.globalAlpha = Math.min(0.32, (this.cam.z - 1.9) * 0.16);
      ctx.fillStyle = this.grainPat;
      ctx.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
      ctx.restore();
    }
    this.drawVisibleTracks(ctx);
    this.drawTrenches(ctx);
    this.drawGroundMarks(ctx);

    // --- объекты (экранное изо-пространство) ---
    ctx.setTransform(z, 0, 0, z, -c.x * z, -c.y * z);
    this.view = { x0: c.x - 60, y0: c.y - 60, x1: c.x + this.vw / c.z + 60, y1: c.y + this.vh / c.z + 120 };
    const objs = this.collectObjects();
    objs.sort((a, b) => a.d - b.d);
    for (const o of objs) o.draw();
    this.drawProjectiles(ctx);
    this.drawParticles(ctx);
    // --- туман ---
    ctx.setTransform(z, 0.5 * z, -z, 0.5 * z, -c.x * z, -c.y * z);
    this.drawClouds(ctx);
    ctx.imageSmoothingEnabled = true;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, m.W * TILE, m.H * TILE);
    for (const p of this.relief) ctx.rect(p.x, p.y, p.w, p.h);
    ctx.clip('evenodd');
    ctx.drawImage(this.fog, 0, 0, m.W * TILE, m.H * TILE);
    ctx.restore();
    for (const p of this.relief) ctx.drawImage(p.fog.canvas, p.x, p.y);
    // --- поверх ---
    ctx.setTransform(z, 0, 0, z, -c.x * z, -c.y * z);
    this.drawOverlay(ctx);
    this.drawParachutes(ctx);
    this.drawHillLabels(ctx);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawVignette(ctx);
    UI.drawScreen(ctx);
  },
  drawParachutes(ctx) {
    for (const drop of G.mission.drops || []) {
      const progress = clamp((G.time - drop.start) / (drop.land - drop.start), 0, 1);
      if (progress === 0) continue;
      const height = 88 * (1 - progress);
      const [x, y] = this.groundISO((drop.x + 0.5) * TILE, (drop.y + 0.5) * TILE, height);
      const sprite = ASSETS.paratrooper;
      if (sprite) {
        const sway = Math.sin(progress * Math.PI * 3 + drop.start) * (1 - progress);
        const size = 39;
        const width = size * sprite.width / sprite.height;
        ctx.save();
        ctx.translate(x + sway * 3, y);
        ctx.rotate(sway * 0.085);
        ctx.drawImage(sprite, -width / 2, -size, width, size);
        ctx.restore();
        continue;
      }
      ctx.save();
      ctx.fillStyle = '#d7d1af';
      ctx.strokeStyle = '#4d4938';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.ellipse(x, y - 11, 9, 6, 0, Math.PI, 2 * Math.PI);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 11); ctx.lineTo(x, y); ctx.lineTo(x + 8, y - 11);
      ctx.stroke();
      ctx.fillStyle = '#6e7651'; ctx.fillRect(x - 1.6, y - 2, 3.2, 5);
      ctx.restore();
    }
  },
  drawHillLabels(ctx) {
    for (const { x, y, label } of G.map.hills) {
      if (!label || !G.explored[G.map.idx(x, y)]) continue;
      const [sx, sy] = this.groundISO(x * TILE, y * TILE, 12);
      ctx.save();
      ctx.font = 'bold 10px Arial';
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#292318';
      ctx.fillStyle = '#ffe5a9';
      ctx.strokeText(label, sx, sy);
      ctx.fillText(label, sx, sy);
      ctx.restore();
    }
  },
  groundISO(x, y, z = 0) {
    return ISO(x, y, z + G.map.heightAt(x, y));
  },
  inView(x, y, h = 0) {
    const ix = x - y, iy = (x + y) * 0.5;
    const v = this.view;
    return ix > v.x0 && ix < v.x1 && iy - h > v.y0 - 40 && iy < v.y1;
  },
  explored(x, y) {
    const m = G.map, tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    return m.inb(tx, ty) && G.explored[ty * m.W + tx];
  },

  buildingOccludes(b, cx, cy, unit) {
    // Такой же порядок по глубине, как при отрисовке объектов.
    if (unit.x + unit.y + 1 >= cx + cy || b.destroyed) return false;
    const [screenX, feet] = this.groundISO(unit.x, unit.y);
    const x0 = b.x * TILE + 2, x1 = (b.x + b.w) * TILE - 2;
    const y0 = b.y * TILE + 2, y1 = (b.y + b.h) * TILE - 2;
    // Сечение здания вдоль луча с постоянной экранной координатой x.
    const nearY = Math.max(y0, x0 - screenX);
    const farY = Math.min(y1, x1 - screenX);
    if (nearY >= farY) return false;
    const { wallH, roofH } = b.kind ? { wallH: 10, roofH: 0 } : this.houseProfile(b);
    const ridge = b.ridgeH ? cy : cx - screenX;
    const halfSpan = (b.ridgeH ? y1 - y0 : x1 - x0) / 2;
    const roofTop = y => y - wallH - roofH * Math.max(0, 1 - Math.abs(y - ridge) / halfSpan);
    const lift = G.map.heightAt(cx, cy);
    const projection = screenX * 0.5 - lift;
    const top = Math.min(roofTop(nearY), roofTop(farY), roofTop(clamp(ridge, nearY, farY))) + projection;
    const bottom = farY + projection;
    const height = unit.cls === 'inf' && unit.isProne() ? 4 : 11;
    return feet > top && feet - height < bottom;
  },

  collectObjects() {
    const ctx = this.ctx, m = G.map, out = [];
    const add = (x, y, depth, draw) => {
      const lift = m.heightAt(x, y);
      out.push({ d: depth, draw: () => {
        ctx.save();
        ctx.translate(0, -lift);
        draw();
        ctx.restore();
      } });
    };
    // Занятость клеток видимыми юнитами используется для деревьев.
    const occ = this.occ; occ.fill(0);
    const units = [];
    for (const u of G.units) {
      if (!u.deployed || !VIS.targetVisible('player', u)) continue;
      if (!this.inView(u.x, u.y, 30)) continue;
      units.push(u);
      if (u.tpl.transport) {
        const gun = u.passengers.find(v => v.cls === 'gun');
        const sprite = gun && this.sprOf(gun);
        if (sprite) {
          const x = u.x - Math.cos(u.angle) * 22, y = u.y - Math.sin(u.angle) * 22;
          add(x, y, x + y, () => this.blit(ctx, sprite.img, sprite.h[this.dirIdx(u.angle + Math.PI)], x, y));
        }
      }
      const tx = u.tileX, ty = u.tileY;
      for (let oy = 0; oy <= 2; oy++) for (let ox = 0; ox <= 2; ox++) {
        if (m.inb(tx + ox, ty + oy)) occ[(ty + oy) * m.W + tx + ox] = 1;
      }
    }
    const grassOK = this.cam.z > 0.9;
    for (const t of this.trees) {
      if (t.dead || (t.tuft !== undefined && !grassOK)) continue;
      if (!this.inView(t.x, t.y, 50)) continue;
      add(t.x, t.y, t.x + t.y - (t.fallen === undefined && !t.deadwood ? 0 : TILE), () => this.drawTree(ctx, t, occ[t.ty * m.W + t.tx]));
    }
    for (const b of m.buildings) {
      const cx = (b.x + b.w / 2) * TILE, cy = (b.y + b.h / 2) * TILE;
      if (!this.inView(cx, cy, 60)) continue;
      const hide = units.some(unit => this.buildingOccludes(b, cx, cy, unit));
      add(cx, cy, cx + cy, () => {
        if (b.kind) {
          ctx.save();
          if (hide) ctx.globalAlpha *= 0.45;
          this.drawFortification(ctx, b, cx, cy);
          ctx.restore();
        } else this.drawHouse(ctx, b, hide);
        if (b.destroyed || b.hp <= 0) return;
        const occupied = b.passengers?.[0]?.side === 'player';
        const selected = UI.selectedBuilding === b && !G.selection.size;
        if (!occupied && !selected && b.hp >= b.maxHp) return;
        const [x, y] = ISO(cx, cy);
        ctx.fillStyle = '#261f19';
        ctx.fillRect(x - 13, y - 38, 26, 4);
        ctx.fillStyle = '#b7cc8e';
        ctx.fillRect(x - 12, y - 37, 24 * Math.max(0, b.hp / b.maxHp), 2);
        if (!occupied) return;
        const wallH = b.kind ? 10 : this.houseProfile(b).wallH;
        const [left, top] = ISO(b.x * TILE, (b.y + b.h) * TILE, wallH);
        b.passengers.forEach((unit, i) => {
          const bx = left - 17, by = top - 4 + i * 5;
          ctx.fillStyle = '#261f19';
          ctx.fillRect(bx, by, 15, 4);
          ctx.fillStyle = unit.hp > unit.maxHp * 0.35 ? '#8fd354' : '#dc694e';
          ctx.fillRect(bx + 1, by + 1, 13 * clamp(unit.hp / unit.maxHp, 0, 1), 2);
        });
      });
    }
    const A = ASSETS.units;
    if (m.props) {
      for (const p of m.props) {
        if (!p.alive || !this.inView(p.x, p.y, 40)) continue;
        if (p.k === 'shed' && A?.buildingArt?.forts) {
          add(p.x, p.y, p.x + p.y, () => {
            const [sx, sy] = ISO(p.x, p.y);
            this.drawBuildingArt(ctx, A.buildingArt.forts, 2, (p.tx + p.ty) % 2, sx, sy + 8, 24);
          });
          continue;
        }
        if (p.k.startsWith('fence')) {
          add(p.x, p.y, p.x + p.y - (p.broken ? 30 : 0), () => this.drawVillageFence(ctx, p));
          continue;
        }
        const sp = A?.['prop_' + p.k];
        if (!sp) continue;
        // поваленные заборы лежат на земле — рисуем раньше всего остального в этой точке
        add(p.x, p.y, p.x + p.y - (p.broken ? 30 : 0), () => this.blit(ctx, sp.img, sp.h[0], p.x, p.y));
      }
    }
    if (A && G.corpses) {
      for (const c of G.corpses) {
        if (!this.inView(c.x, c.y, 10) || !G.explored[c.ty * m.W + c.tx]) continue;
        const sp = A[c.faction + '_inf_' + c.type];
        if (!sp || !sp.prone) continue;
        add(c.x, c.y, c.x + c.y - 12, () => this.blit(ctx, ASSETS.corpseImg(sp), sp.prone[this.dirIdx(c.a, sp.prone.length)], c.x, c.y));
      }
    }
    for (const w of G.wrecks) {
      if (!this.inView(w.x, w.y, 20) || !this.explored(w.x, w.y)) continue;
      add(w.x, w.y, w.x + w.y, () => this.drawWreck(ctx, w));
    }
    for (const f of G.mission.flags) {
      const x = (f.x + 0.5) * TILE, y = (f.y + 0.5) * TILE;
      if (!this.inView(x, y, 40)) continue;
      add(x, y, x + y, () => this.drawFlag(ctx, f, x, y));
    }
    for (const u of units) add(u.x, u.y, u.x + u.y + 1, () => this.drawUnit(ctx, u));
    return out;
  },

  // ---------------- метки на земле ----------------
  groundPoint(x, y) {
    const h = G.map.heightAt(x, y);
    return [x - h, y - h];
  },
  groundArc(ctx, x, y, radius, start = 0, end = Math.PI * 2) {
    const steps = Math.max(1, Math.ceil((end - start) * Math.max(8, radius / TILE * 2)));
    for (let i = 0; i <= steps; i++) {
      const a = start + (end - start) * i / steps;
      const p = this.groundPoint(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
      if (i === 0) ctx.moveTo(...p);
      else ctx.lineTo(...p);
    }
  },
  drawTrenches(ctx) {
    const m = G.map, trenches = m.trenches || {};
    for (const trench of Object.values(trenches)) {
      const { x, y, angle } = trench;
      const cx = (x + 0.5) * TILE, cy = (y + 0.5) * TILE;
      if (!this.inView(cx, cy, TILE)) continue;
      const height = m.heightAt(cx, cy);
      ctx.save();
      ctx.translate(cx - height, cy - height);
      for (const [dx, dy] of [[1, 0], [0, 1]]) {
        if (!m.inb(x + dx, y + dy) || !trenches[m.idx(x + dx, y + dy)] || m.fenceBetween(x, y, x + dx, y + dy)) continue;
        ctx.strokeStyle = '#58432d';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(dx * TILE, dy * TILE); ctx.stroke();
      }
      ctx.rotate(angle);
      ctx.fillStyle = '#8b6a48';
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#382c20';
      ctx.beginPath(); ctx.ellipse(0, 1, 4, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  },
  drawGroundMarks(ctx) {
    // зоны захвата
    for (const f of G.mission.flags) {
      const x = (f.x + 0.5) * TILE, y = (f.y + 0.5) * TILE, r = f.r * TILE;
      const own = f.owner === 'player' ? '#5fd35f' : f.owner === 'enemy' ? '#e05a4a' : '#d8d8d8';
      ctx.save();
      ctx.setLineDash([6, 6]); ctx.lineDashOffset = -G.time * 8;
      ctx.strokeStyle = own; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.5;
      ctx.beginPath(); this.groundArc(ctx, x, y, r); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 0.9;
      const v = f.v / 100;
      ctx.lineWidth = 4; ctx.strokeStyle = v >= 0 ? '#5fd35f' : '#e05a4a';
      ctx.beginPath(); this.groundArc(ctx, x, y, r + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.abs(v)); ctx.stroke();
      ctx.restore();
    }
    for (const u of G.selection) {
      if (!u.deployed) continue;
      const r = u.cls === 'inf' ? 6 : u.radius + 5;
      ctx.strokeStyle = '#8cff6a'; ctx.lineWidth = 1.6;
      ctx.beginPath(); this.groundArc(ctx, u.x, u.y, r); ctx.stroke();
      if (u.order && u.order.type === 'fireground') {
        ctx.strokeStyle = 'rgba(255,90,60,0.7)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); this.groundArc(ctx, u.order.x, u.order.y, 2 * TILE); ctx.stroke();
        const [x, y] = this.groundPoint(u.order.x, u.order.y);
        ctx.beginPath(); ctx.moveTo(x - 8, y); ctx.lineTo(x + 8, y); ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 8); ctx.stroke();
      }
    }
    const h = UI.hover;
    if (h && h.alive && h.side === 'enemy' && VIS.targetVisible('player', h)) {
      const r = h.cls === 'inf' ? 7 : h.radius + 6;
      ctx.strokeStyle = '#ff5a40'; ctx.lineWidth = 1.6;
      ctx.beginPath(); this.groundArc(ctx, h.x, h.y, r); ctx.stroke();
    }
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const mk = this.markers[i];
      mk.life -= 1 / 60;
      if (mk.life <= 0) { this.markers.splice(i, 1); continue; }
      ctx.strokeStyle = mk.color; ctx.globalAlpha = mk.life; ctx.lineWidth = 1.8;
      ctx.beginPath(); this.groundArc(ctx, mk.x, mk.y, 4 + (1 - mk.life) * 12); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  },

  // ---------------- деревья и дома ----------------
  drawTree(ctx, t, seeThrough) {
    let [ix, iy] = ISO(t.x, t.y);
    if (t.tuft !== undefined) {
      const reeds = ASSETS.reedArt;
      if (reeds && t.tuft >= 6) {
        const form = Math.floor(hash2(Math.floor(t.x), Math.floor(t.y), 752) * 3);
        const w = 16 * t.s, h = w * 0.83;
        ctx.drawImage(reeds, form * 192, 0, 192, 160, ix - w / 2, iy - h + 1, w, h);
        return;
      }
      const spr = this.tuftSprites[t.tuft], w = 12 * t.s, h = 10.5 * t.s;
      ctx.drawImage(spr, ix - w / 2, iy - h * 0.93, w, h);
      return;
    }
    const forest = ASSETS.forestArt;
    if (forest && t.forestArt !== undefined) {
      const w = (t.deadwood ? 43 : 25) * t.s, h = w * 0.75;
      const col = t.forestArt % 3, row = Math.floor(t.forestArt / 3);
      const flip = hash2(t.tx, t.ty, 749) < 0.5 ? -1 : 1;
      ctx.save();
      ctx.translate(ix, iy);
      ctx.scale(flip, 1);
      ctx.drawImage(forest, col * 256, row * 192, 256, 192, -w / 2, -h * (t.deadwood ? 0.54 : 0.86), w, h);
      ctx.restore();
      return;
    }
    if (t.deadwood) return;
    if (t.bush && !t.young && ASSETS.trees) {   // куст в зарослях: шире и ниже одиночного, разный оттенок
      const A = ASSETS.trees;
      if (!this.treeKinds) {
        this.treeKinds = {};
        for (const e of A.list) (this.treeKinds[e.k] = this.treeKinds[e.k] || []).push(e);
      }
      const list = this.treeKinds.bush;
      const e = list[Math.floor(hash2(Math.floor(t.x), Math.floor(t.y), 77) * list.length)];
      const hh = 13 * t.s, ww = e.w * (hh / e.h) * (t.sq || 1);
      const scr = hh * this.cam.z * this.dpr / e.h;
      const lv = scr < 0.25 ? 2 : scr < 0.5 ? 1 : 0, q = 1 << lv;
      if (!this.bushMips) {   // затемнённые копии атласа: кусты в тон траве, три оттенка
        this.bushMips = ['brightness(0.8) saturate(0.85)', 'brightness(0.66) saturate(0.8) hue-rotate(-6deg)', 'brightness(0.74) saturate(0.95) hue-rotate(8deg)'].map(f =>
          A.mips.map(im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.filter = f; g.drawImage(im, 0, 0); return c; }));
      }
      const vI = Math.floor(hash2(Math.floor(t.y), Math.floor(t.x), 78) * 3);
      ctx.drawImage(this.bushMips[vI][lv], e.x / q, e.y / q, e.w / q, e.h / q, ix - ww / 2, iy - hh + 2.5, ww, hh);
      return;
    }
    if (t.fallen !== undefined) {
      const fall = Math.min(1, (G.time - t.fallStarted) / 0.4) ** 2;
      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(t.fallen * fall);
      ctx.scale(1 - 0.35 * fall, 1 - 0.3 * fall);
      ix = iy = 0;
    } else if (seeThrough && !t.bush) ctx.globalAlpha = 0.38;
    const woodland = ASSETS.woodlandTrees;
    const A = ASSETS.trees;
    if (woodland && t.woodlandTree !== undefined) {
      const col = t.woodlandTree % 2, row = Math.floor(t.woodlandTree / 2);
      const h = (t.woodlandTree < 2 ? 54 : 67) * t.s;
      const w = h * 0.75;
      ctx.drawImage(woodland, col * 192, row * 256, 192, 256, ix - w / 2, iy - h + 2, w, h);
    } else if (A) {
      const kind = t.v < 5 ? 'leafy' : t.v < 8 ? 'pine' : 'bush';
      if (!this.treeKinds) {
        this.treeKinds = {};
        for (const e of A.list) (this.treeKinds[e.k] = this.treeKinds[e.k] || []).push(e);
      }
      const list = this.treeKinds[kind] || this.treeKinds.leafy;
      const e = list[Math.floor(hash2(t.tx * 7 + t.x, t.ty * 3 + t.y, 77) * list.length)];
      const hh = (kind === 'bush' ? 15 : kind === 'pine' ? 58 : 52) * t.s;
      const k = hh / e.h;
      const scr = hh * this.cam.z * this.dpr / e.h;
      const lv = scr < 0.25 ? 2 : scr < 0.5 ? 1 : 0, q = 1 << lv;
      ctx.drawImage(A.mips[lv], e.x / q, e.y / q, e.w / q, e.h / q, ix - e.fx * k, iy - hh + 2, e.w * k, hh);
    } else {
      const spr = this.treeSprites[t.v];
      const w = 32 * t.s, h = 48 * t.s;
      ctx.drawImage(spr, ix - w / 2, iy - h * 0.96, w, h);
    }
    if (t.fallen !== undefined) ctx.restore();
    ctx.globalAlpha = 1;
  },

  // текстура на грань: clip — многоугольник (экран), o — начало, du/dv — экранный вектор на единицу мира по осям текстуры
  texPoly(ctx, pat, clip, o, du, dv, density, tint, outline = true) {
    ctx.save();
    this.poly(ctx, clip); ctx.clip();
    ctx.save();
    ctx.transform(du[0] * density, du[1] * density, dv[0] * density, dv[1] * density, o[0], o[1]);
    const det = (du[0] * dv[1] - du[1] * dv[0]) * density;
    if (Math.abs(det) > 1e-8) {
      const local = clip.map(([x, y]) => [
        ((x - o[0]) * dv[1] - (y - o[1]) * dv[0]) / det,
        ((y - o[1]) * du[0] - (x - o[0]) * du[1]) / det,
      ]);
      const xs = local.map(p => p[0]), ys = local.map(p => p[1]);
      const left = Math.min(...xs), top = Math.min(...ys);
      ctx.fillStyle = pat;
      ctx.fillRect(left - 1, top - 1, Math.max(...xs) - left + 2, Math.max(...ys) - top + 2);
    }
    ctx.restore();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = rgbStr(tint); ctx.fillRect(-1e5, -1e5, 2e5, 2e5);
    ctx.restore();
    if (outline) { this.poly(ctx, clip); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.6; ctx.stroke(); }
  },

  houseProfile(b) {
    const barrack = b.style === 'barrack';
    const tall = b.style === 'tall_izba';
    return { barrack, tall, wallH: tall ? 32 : barrack ? 16 : 19, roofH: barrack ? 9 : 13 };
  },

  openingQuad({ x, y, nx, ny, bottom, height }) {
    const point = (side, z) => ISO(x + ny * side, y + nx * side, z);
    return [point(-3, bottom), point(3, bottom), point(3, bottom + height), point(-3, bottom + height)];
  },

  drawHouseTex(ctx, b, hide) {
    const X0 = b.x * TILE + 2, Y0 = b.y * TILE + 2, X1 = (b.x + b.w) * TILE - 2, Y1 = (b.y + b.h) * TILE - 2;
    const { wallH, roofH, barrack } = this.houseProfile(b);
    const top = wallH + roofH;
    const P = ASSETS.pat;
    const hv = hash2(b.x, b.y, 5);
    const logs = !barrack && !!P.logs;
    const wallPat = logs ? (P.izba_logs || P.logs) : (P.izba_siding || P.planks || P.wall);
    const dmg = b.hp / b.maxHp;
    const dk = dmg < 0.5 ? 0.7 : 1;
    const wallC = hv < 0.3 ? [220, 213, 201] : hv < 0.78 ? [250, 231, 205] : [209, 195, 176];
    const wc = (k) => [wallC[0] * k * dk, wallC[1] * k * dk, wallC[2] * k * dk];
    const rc = rgbOf(b.roof);
    const thatch = !barrack && hv < 0.23 && !!P.thatch;
    const roofPat = thatch ? (P.izba_straw || P.thatch) : (P.izba_boards || P.planks || P.roof);
    const roofDensity = (thatch ? P.izba_straw : P.izba_boards) ? 0.095 : 0.3;
    const roofT = thatch ? [235, 220, 190] : rc.map(c => Math.min(255, 90 + c * 1.5));
    const rk = (k) => [roofT[0] * k * dk, roofT[1] * k * dk, roofT[2] * k * dk];
    ctx.globalAlpha = hide ? 0.45 : 1;
    const DX = [1, 0.5], DY = [-1, 0.5], DOWN = [0, 1];
    const dens = (logs ? P.izba_logs : P.izba_siding) ? (logs ? 0.04 : 0.065) : logs ? 0.22 : 0.3;
    // южная стена (Y1) и восточная (X1)
    const sTop = ISO(X0, Y1, wallH);
    this.texPoly(ctx, wallPat, [ISO(X0, Y1, 0), ISO(X1, Y1, 0), ISO(X1, Y1, wallH), sTop], sTop, DX, DOWN, dens, wc(0.88));
    const eTop = ISO(X1, Y1, wallH);
    this.texPoly(ctx, wallPat, [ISO(X1, Y1, 0), ISO(X1, Y0, 0), ISO(X1, Y0, wallH), eTop], eTop, DY, DOWN, dens, wc(0.62));
    // затенение у земли
    const ao = (a, b2) => {
      const p0 = ISO(a[0], a[1], 0), p1 = ISO(b2[0], b2[1], 0);
      const g = ctx.createLinearGradient(0, p0[1], 0, p0[1] - 7);
      g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; this.poly(ctx, [p0, p1, [p1[0], p1[1] - 7], [p0[0], p0[1] - 7]]); ctx.fill();
    };
    ao([X0, Y1], [X1, Y1]); ao([X1, Y1], [X1, Y0]);
    // Угловой выпуск сруба, чередующиеся торцы венцов.
    if (logs) {
      for (let z = 2; z < wallH - 1; z += 2.45) {
        const [x, y] = ISO(X1, Y1, z);
        const lean = Math.round(z / 2.45) % 2 ? 1 : -1;
        ctx.fillStyle = '#372c23';
        ctx.beginPath(); ctx.ellipse(x + lean, y + 0.28, 2.15, 1.24, lean * 0.35, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = dmg < 0.5 ? '#564739' : '#82694e';
        ctx.beginPath(); ctx.ellipse(x + lean * 1.3, y, 1.53, 0.86, lean * 0.35, 0, Math.PI * 2); ctx.fill();
      }
    }
    // окна и дверь
    const win = (pts, glass) => {
      if (glass) {
        const [bl, br, tr, tl] = pts;
        const across = [(br[0] - bl[0]) / 6, (br[1] - bl[1]) / 6];
        const along = ([x, y], u, z) => [x + across[0] * u, y + across[1] * u - z];
        this.poly(ctx, [along(bl, -0.8, -0.7), along(br, 0.8, -0.7),
                        along(tr, 0.8, 0.7), along(tl, -0.8, 0.7)]);
        ctx.fillStyle = barrack ? '#8e7f69' : hv < 0.24 ? '#778d82' : hv < 0.75 ? '#d0c1a8' : '#8f8067';
        ctx.fill();
        ctx.strokeStyle = '#3c3128'; ctx.lineWidth = 0.5; ctx.stroke();
        ctx.strokeStyle = '#d7c8aa'; ctx.lineWidth = 0.9;
        for (const [left, right, z] of [[tl, tr, 0.75], [bl, br, -0.65]]) {
          ctx.beginPath();
          ctx.moveTo(...along(left, -1.05, z));
          ctx.lineTo(...along(right, 1.05, z));
          ctx.stroke();
        }
      }
      this.poly(ctx, pts);
      if (glass) {
        const g = ctx.createLinearGradient(pts[3][0], pts[3][1], pts[1][0], pts[1][1]);
        g.addColorStop(0, '#5d6d78'); g.addColorStop(0.5, '#1f2830'); g.addColorStop(1, '#2c3a44');
        ctx.fillStyle = dmg < 0.5 ? '#151515' : g;
      } else ctx.fillStyle = '#4a3020';
      ctx.fill();
      ctx.strokeStyle = logs ? '#d8d0b8' : '#5a4632'; ctx.lineWidth = 0.9; ctx.stroke();
      if (glass) {
        ctx.lineWidth = 0.45;
        ctx.beginPath();
        ctx.moveTo((pts[0][0] + pts[3][0]) / 2, (pts[0][1] + pts[3][1]) / 2);
        ctx.lineTo((pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2);
        ctx.stroke();
      }
    };
    for (const opening of buildingOpenings(b)) {
      if (opening.nx < 0 || opening.ny < 0) continue;
      if (opening.door) {
        const { x, y, nx, ny, height } = opening;
        const point = (u, depth) => [x + ny * u + nx * depth, y - nx * u + ny * depth];
        const step = (depth, rise) => this.prism(ctx,
          [point(-4.2, 0), point(4.2, 0), point(4.2, depth), point(-4.2, depth)],
          0, rise, [111, 92, 72], [85, 67, 51]);
        step(4.6, 0.65);
        step(2.6, 1.25);
        const quad = this.openingQuad(opening);
        const pat = P.izba_siding || P.planks;
        if (pat) {
          this.texPoly(ctx, pat, quad, quad[3], [ny + nx, (ny - nx) * 0.5], DOWN,
                       P.izba_siding ? 0.032 : 0.15, wc(0.69));
        } else {
          win(quad, false);
        }
        const hardware = ISO(...point(1.7, 0.12), height * 0.46);
        ctx.fillStyle = '#b1a089';
        ctx.fillRect(hardware[0] - 0.42, hardware[1] - 0.25, 0.84, 0.50);
        continue;
      }
      win(this.openingQuad(opening), !opening.door);
    }
    // крыша
    const o = barrack ? 2 : 3.2;
    if (b.ridgeH) {
      const Ym = (Y0 + Y1) / 2;
      const gt = ISO(X1, Ym, top);
      this.texPoly(ctx, wallPat, [ISO(X1, Y1, wallH), ISO(X1, Y0, wallH), gt], gt, DY, DOWN, dens, wc(0.55));
      const sl = Math.hypot(Ym - Y0 + o, roofH + 1);
      const n0 = ISO(X0 - o, Y0 - o, wallH - 1), n1 = ISO(X1 + o, Y0 - o, wallH - 1), r0 = ISO(X0 - o, Ym, top), r1 = ISO(X1 + o, Ym, top);
      this.texPoly(ctx, roofPat, [n0, n1, r1, r0], r0, DX, [(n0[0] - r0[0]) / sl, (n0[1] - r0[1]) / sl], roofDensity, rk(0.62));
      const s0 = ISO(X0 - o, Y1 + o, wallH - 1), s1 = ISO(X1 + o, Y1 + o, wallH - 1);
      this.texPoly(ctx, roofPat, [s0, s1, r1, r0], r0, DX, [(s0[0] - r0[0]) / sl, (s0[1] - r0[1]) / sl], roofDensity, rk(0.98));
      ctx.strokeStyle = 'rgba(30,20,15,0.6)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(...r0); ctx.lineTo(...r1); ctx.stroke();
      // тень карниза на стене
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; this.poly(ctx, [ISO(X0, Y1, wallH), ISO(X1, Y1, wallH), ISO(X1, Y1, wallH - 3), ISO(X0, Y1, wallH - 3)]); ctx.fill();
    } else {
      const Xm = (X0 + X1) / 2;
      const gt = ISO(Xm, Y1, top);
      this.texPoly(ctx, wallPat, [ISO(X0, Y1, wallH), ISO(X1, Y1, wallH), gt], gt, DX, DOWN, dens, wc(0.85));
      const sl = Math.hypot(Xm - X0 + o, roofH + 1);
      const w0 = ISO(X0 - o, Y0 - o, wallH - 1), w1 = ISO(X0 - o, Y1 + o, wallH - 1), r0 = ISO(Xm, Y0 - o, top), r1 = ISO(Xm, Y1 + o, top);
      this.texPoly(ctx, roofPat, [w0, w1, r1, r0], r0, DY, [(w0[0] - r0[0]) / sl, (w0[1] - r0[1]) / sl], roofDensity, rk(0.95));
      const e0 = ISO(X1 + o, Y0 - o, wallH - 1), e1 = ISO(X1 + o, Y1 + o, wallH - 1);
      this.texPoly(ctx, roofPat, [e0, e1, r1, r0], r0, DY, [(e0[0] - r0[0]) / sl, (e0[1] - r0[1]) / sl], roofDensity, rk(0.68));
      ctx.strokeStyle = 'rgba(30,20,15,0.6)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(...r0); ctx.lineTo(...r1); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; this.poly(ctx, [ISO(X1, Y1, wallH), ISO(X1, Y0, wallH), ISO(X1, Y0, wallH - 3), ISO(X1, Y1, wallH - 3)]); ctx.fill();
    }
    // Печные трубы с кирпичными швами и тёмным устьем.
    for (const offset of barrack ? [0.26, 0.71] : [0.68]) {
      const cx = X0 + (X1 - X0) * offset, cy = Y0 + (Y1 - Y0) * 0.38;
      const cap = top + 5;
      const chimney = [[cx, cy], [cx + 3.6, cy], [cx + 3.6, cy + 3.6], [cx, cy + 3.6]];
      const across = b.ridgeH ? Math.abs((cy - Y0) / (Y1 - Y0) - 0.5) : Math.abs(offset - 0.5);
      const base = top - across * 2 * roofH - 0.5;
      this.prism(ctx, chimney, base, cap, [128, 99, 81], [116, 77, 61]);
      ctx.strokeStyle = 'rgba(217,184,158,0.44)'; ctx.lineWidth = 0.28;
      for (let z = cap - 1.2; z > base + 0.4; z -= 1.3) {
        ctx.beginPath(); ctx.moveTo(...ISO(cx, cy + 3.6, z)); ctx.lineTo(...ISO(cx + 3.6, cy + 3.6, z));
        ctx.lineTo(...ISO(cx + 3.6, cy, z)); ctx.stroke();
      }
      this.prism(ctx, [[cx + 0.7, cy + 0.7], [cx + 2.9, cy + 0.7],
                       [cx + 2.9, cy + 2.9], [cx + 0.7, cy + 2.9]], cap, cap + 0.02,
                 [39, 32, 27], [39, 32, 27], 1, false);
    }
    ctx.globalAlpha = 1;
  },


  drawBuildingArt(ctx, atlas, row, column, x, base, size, mirror = false) {
    const cell = atlas.width / 4;
    ctx.save();
    ctx.translate(x, base);
    if (mirror) ctx.scale(-1, 1);
    ctx.drawImage(atlas, column * cell, row * cell, cell, cell, -size / 2, -size, size, size);
    ctx.restore();
  },

  drawVillageFence(ctx, prop) {
    const style = prop.fenceStyle === 'stone' || prop.fenceStyle === 'brick'
      ? 'board' : prop.fenceStyle || 'rail';
    const horizontal = prop.k.endsWith('_x');
    const broken = Boolean(prop.broken);
    const variant = Math.floor(hash2(prop.tx, prop.ty, G.map.seed + 315) * 5);
    const key = [style, horizontal, broken, variant].join(':');
    const cache = this.fenceSprites ||= new Map();
    if (!cache.has(key)) cache.set(key, this.makeFenceSprite(style, horizontal, broken, variant));
    const [x, y] = ISO(prop.x, prop.y);
    ctx.drawImage(cache.get(key), x - 24, y - 28, 48, 46);
  },

  makeFenceSprite(style, horizontal, broken, variant) {
    const canvas = document.createElement('canvas');
    canvas.width = 96; canvas.height = 92;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    ctx.translate(24, 28);
    const random = RNG(531 + variant * 47);
    const point = (along, across, z) => horizontal ? ISO(along, across, z) : ISO(across, along, z);
    const stroke = (from, to, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(...from);
      ctx.lineTo(...to);
      ctx.stroke();
    };
    const palettes = {
      painted: ['#274337', '#577f69', '#91ab91'],
      whitewashed: ['#786d52', '#d2c9ac', '#ece2c5'],
      picket: ['#58402c', '#906840', '#b08b5d'],
      board: ['#3c2a22', '#997750', '#b8956a'],
      weathered: ['#393a30', '#8a8269', '#afa58a'],
      rail: ['#493929', '#795b3e', '#977653'],
      wattle: ['#493c26', '#786442', '#a28a5e'],
    };
    const [dark, mid, light] = palettes[style] || palettes.rail;
    stroke(point(-12, 1, 0), point(12, 1, 0), 'rgba(25,21,14,0.28)', 3);
    if (broken) {
      for (let i = 0; i < 7; i++) {
        const at = random() * 20 - 10, spread = random() * 8 - 4;
        stroke(point(at, spread, 0.5), point(at + 3 + random() * 4, spread + random() * 6 - 3, 0.8),
          i % 2 ? mid : dark, 1.6);
      }
      return canvas;
    }
    const height = style === 'board' || style === 'painted' ? 13 : 10;
    const old = style === 'weathered';
    for (const z of style === 'wattle' ? [2, 3.5, 5, 6.5, 8] : [3, height - 2]) {
      stroke(point(-12, 0, z), point(12, 0, z + (old ? variant - 2 : 0)), z % 2 ? dark : mid, 1.65);
    }
    const pitch = style === 'rail' ? 12 : style === 'wattle' ? 4 : style === 'board' ? 2 : 3;
    for (let along = -12; along < 12; along += pitch) {
      if (old && along !== -12 && random() < 0.16) continue;
      const lean = old ? (random() - 0.25) * 5 : 0;
      const top = height + (old || style === 'picket' ? random() * 3 - 1.5 : 0);
      stroke(point(along, 0.5, 0), point(along + lean, 0.5, top), random() > 0.67 ? light : mid,
        style === 'board' ? 1.95 : along === -12 ? 2.05 : 1.35);
      if (style === 'picket' || style === 'whitewashed') {
        stroke(point(along, 0.55, top - 1), point(along, 0.55, top + 0.85), light, 0.7);
      }
    }
    return canvas;
  },

  drawFortification(ctx, p, x, y) {
    const stage = this.houseDamageStage(p);
    const atlas = ASSETS.buildingArt?.forts;
    if (atlas) {
      const [sx, sy] = ISO(x, y);
      const facing = p.facing ?? 0;
      const row = p.kind === 'log_bunker' ? 1 : 0;
      if (stage === 2 || stage === 3) {
        this.drawBuildingArt(ctx, atlas, 2, 2 + row, sx, sy + 10, 30);
      }
      if (stage < 3) {
        ctx.save();
        if (stage) ctx.filter = stage === 1 ? 'brightness(0.88)' : 'brightness(0.72) saturate(0.76)';
        this.drawBuildingArt(ctx, atlas, row, Math.min(facing, 3), sx, sy + 8, 34, facing >= 6);
        ctx.restore();
      }
      return;
    }
    const key = `${p.kind}:${p.facing}:${stage}`;
    this.fortificationSprites ??= new Map();
    let sprite = this.fortificationSprites.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = 432;
      sprite.height = 252;
      const paint = sprite.getContext('2d');
      paint.setTransform(6, 0, 0, 6, 216, 144);
      this.paintFortification(paint, p, stage);
      this.fortificationSprites.set(key, sprite);
    }
    const [sx, sy] = ISO(x, y);
    ctx.drawImage(sprite, sx - 36, sy - 24, 72, 42);
  },

  paintFortification(ctx, p, stage) {
    const wood = p.kind === 'log_bunker';
    const angle = p.facing * Math.PI / 4, c = Math.cos(angle), s = Math.sin(angle);
    const point = (f, l) => [f * c - l * s, f * s + l * c];
    const project = ([f, l, z]) => ISO(...point(f, l), z);
    const ring = (front, back, w, z) => [
      [front, -w * 0.62, z], [front, w * 0.62, z], [front - 2, w * 0.9, z],
      [front - 5, w, z], [back + 4, w, z], [back, w * 0.7, z],
      [back, -w * 0.7, z], [back + 4, -w, z], [front - 5, -w, z], [front - 2, -w * 0.9, z],
    ];
    const seed = RNG(157 + p.facing * 19 + (wood ? 365 : 0));
    const face = (model, upper, lower, grain = 0) => {
      const pts = model.map(project);
      this.poly(ctx, pts);
      const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]);
      const left = Math.min(...xs), right = Math.max(...xs);
      const top = Math.min(...ys), bottom = Math.max(...ys);
      const shade = ctx.createLinearGradient(0, top, 0, bottom + 0.01);
      shade.addColorStop(0, upper); shade.addColorStop(1, lower);
      ctx.fillStyle = shade; ctx.fill();
      if (!grain) return;
      ctx.save(); ctx.clip();
      for (let n = 0; n < grain * 2; n++) {
        const px = left + seed() * (right - left), py = top + seed() * (bottom - top);
        const radius = 0.6 + seed() * 2.2;
        const patch = ctx.createRadialGradient(px, py, 0, px, py, radius);
        patch.addColorStop(0, seed() > 0.52 ? 'rgba(204,193,153,0.12)' : 'rgba(30,27,17,0.16)');
        patch.addColorStop(1, 'rgba(80,73,55,0)');
        ctx.fillStyle = patch;
        ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
      }
      for (let n = 0; n < grain * 12; n++) {
        const px = left + seed() * (right - left), py = top + seed() * (bottom - top);
        ctx.fillStyle = seed() > 0.48 ? 'rgba(230,220,181,0.13)' : 'rgba(25,23,14,0.21)';
        const size = 0.10 + seed() * 0.31;
        ctx.beginPath(); ctx.ellipse(px, py, size, size * 0.46, 0.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    };
    const shell = (base, roof, wallTop, wallBase, roofTop, roofBase, grain) => {
      for (let i = 0; i < base.length; i++) {
        const j = (i + 1) % base.length;
        const [ax, ay] = point(...base[i]), [bx, by] = point(...base[j]);
        if (by - ay - (bx - ax) < 0.001) continue;
        face([base[i], base[j], roof[j], roof[i]], wallTop, wallBase, grain);
      }
      face(roof, roofTop, roofBase, grain * 3);
    };
    ctx.save();
    const [sx, sy] = ISO(0, 0);
    const shadow = ctx.createRadialGradient(sx, sy + 2, 4, sx, sy + 2, 24);
    shadow.addColorStop(0, 'rgba(27,24,16,0.55)'); shadow.addColorStop(1, 'rgba(27,24,16,0)');
    ctx.fillStyle = shadow;
    ctx.beginPath(); ctx.ellipse(sx, sy + 2, 24, 11, 0, 0, Math.PI * 2); ctx.fill();
    if (stage === 3) {
      shell(ring(11,-12,12,0), ring(9,-9,10,2), '#706552', '#3f392d', '#867963', '#554d3c', 13);
      for (let i = 0; i < 13; i++) {
        const f = -10 + seed() * 19, l = -9 + seed() * 18, h = 2 + seed() * 2;
        face([[f,l,h], [f+2.7,l-0.8,h+0.65], [f+3.1,l+0.9,h], [f+0.5,l+1.4,h-0.25]],
             wood ? '#8a6c45' : '#9d9586', '#514634');
      }
    } else if (wood) {
      shell(ring(11,-16,15,0), ring(9,-12,12,2.1),
            '#686347', '#464431', '#77734d', '#525039', 25);
      shell(ring(9,-12,12,2.1), ring(8,-7,8,7.7),
            '#82754a', '#524b31', '#8d8054', '#5e5d39', 28);
      if (c + s > 0.001) {
        for (let i = 0; i < 5; i++) {
          const z = 0.8 + i * 1.28;
          face([[9,-5.7,z], [9,5.7,z], [9,6.1,z+1.24], [9,-6.2,z+1.24]],
               i % 2 ? '#a28455' : '#8f7047', '#493924', 14);
          for (let j = 0; j < 5; j++) {
            const l = -5.3 + seed() * 8.8;
            const height = z + 0.23 + seed() * 0.73;
            const from = project([9.01, l, height]);
            const to = project([9.01, l + 0.6 + seed() * 1.35, height]);
            ctx.strokeStyle = 'rgba(56,39,23,0.33)'; ctx.lineWidth = 0.12;
            ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...to); ctx.stroke();
          }
        }
        face([[9.06,-3.8,3.8],[9.06,3.8,3.8],[9.06,3.8,5.1],[9.06,-3.8,5.1]], '#151511', '#272216');
      }
    } else {
      shell(ring(12,-13,13,0), ring(10,-10,11,2),
            '#737254', '#3d402c', '#858368', '#565940', 11);
      shell(ring(10,-10,10.6,1.3), ring(9.3,-9.6,10.1,8.5),
            '#9c9887', '#56574d', '#a8a594', '#777a64', 19);
      shell(ring(9.3,-9.6,10.1,8.5), ring(7.7,-8.7,9,10.1),
            '#b9b3a2', '#827e70', '#a5a18e', '#828774', 17);
      if (c + s > 0.001) {
        face([[9.83,-5,3.1],[9.83,5,3.1],[9.85,5.4,6.9],[9.85,-5.4,6.9]], '#5a574c', '#9d9581');
        face([[9.90,-4.1,3.9],[9.90,4.1,3.9],[9.90,4.45,6.1],[9.90,-4.45,6.1]], '#4a483e', '#6d6654');
        face([[9.94,-3.4,4.33],[9.94,3.4,4.33],[9.94,3.6,5.58],[9.94,-3.6,5.58]], '#161716', '#302e27');
      }
    }
    if (stage === 1 || stage === 2) {
      const h = wood ? 7.72 : 10.12, extent = stage === 2 ? 1.6 : 1;
      face([[-5,-2,h], [-2,-3*extent,h], [3*extent,-1,h], [1,2.1*extent,h], [-3,1,h]],
           '#5d5547', '#38342b', 14);
    }
    ctx.restore();
  },

  houseDamageStage(b) {
    if (b.destroyed || b.hp <= 0) return 3;
    if (b.hp <= b.maxHp * 0.4) return 2;
    return b.hp <= b.maxHp * 0.7 ? 1 : 0;
  },

  drawHouseDamage(ctx, b, stage) {
    if (!stage) return;
    const x = b.x * TILE + 2, y = b.y * TILE + 2;
    const w = b.w * TILE - 4, h = b.h * TILE - 4;
    const plank = ASSETS.pat.izba_siding || ASSETS.pat.planks;
    const seed = RNG(Math.floor(hash2(b.x, b.y, 31) * 0xffffffff));
    const quad = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const surface = (points, color) => {
      this.poly(ctx, points);
      ctx.fillStyle = color;
      ctx.fill();
    };
    if (stage === 3) {
      // Обугленный пол и уцелевшие нижние венцы у дальних стен.
      const slab = quad(x + 1, y + 1, x + w - 1, y + h - 1);
      const floor = slab.map(([px, py]) => ISO(px, py, 0.6));
      this.prism(ctx, slab, 0, 0.6, [66, 53, 42], [64, 54, 46], 1, false);
      if (plank) this.texPoly(ctx, plank, floor, floor[0], [1, 0.5], [-1, 0.5], 0.07, [99, 85, 71], false);
      for (const [px, py, dx, dy] of [[x + 2, y + 1, 1, 0], [x + 1, y + 2, 0, 1]]) {
        const run = dx ? w : h;
        for (let z = 0; z < 5; z += 1.65) {
          const length = run * (0.78 - z * 0.09);
          this.prism(ctx, quad(px, py, px + dx * length + dy * 2, py + dy * length + dx * 2),
                     z, z + 1.4, [95 + z * 4, 71 + z * 3, 51 + z * 2], [63, 47, 36], 1, false);
        }
      }
      const bricks = Math.round((w + h) * 0.26);
      const debris = Array.from({ length: bricks }, (_, i) => ({
        px: x + 3 + seed() * (w - 7), py: y + 3 + seed() * (h - 7), masonry: i % 4 === 0,
        angle: seed() * Math.PI, scale: seed(),
      })).sort((a, b) => a.px + a.py - b.px - b.py);
      for (const { px, py, masonry, angle, scale } of debris) {
        const length = masonry ? 1.9 + scale : 3.2 + scale * 8;
        const width = masonry ? 1.35 : 0.75 + scale;
        const dx = Math.cos(angle), dy = Math.sin(angle);
        const point = (u, v) => [px + u * dx - v * dy, py + u * dy + v * dx];
        this.prism(ctx, [point(0, 0), point(length, 0), point(length * 0.86, width), point(0, width)],
                   0.65, masonry ? 1.95 : 1.4 + scale, masonry ? [136, 88, 65] : [113, 91, 67],
                   [66, 49, 39], 1, false);
      }
      const cx = x + w * 0.68, cy = y + h * 0.38;
      this.prism(ctx, quad(cx, cy, cx + 4.7, cy + 4.7), 0.6, 4.1, [138, 106, 83], [107, 71, 54]);
      this.prism(ctx, quad(cx + 0.7, cy + 0.3, cx + 4.5, cy + 4.1),
                 4.1, 5.2, [113, 83, 65], [92, 63, 51], 1, false);
      return;
    }

    // Пролом на освещённом скате или на скате над ближней стеной.
    const { wallH, roofH } = this.houseProfile(b);
    const roof = (u, v) => b.ridgeH
      ? ISO(x + w * u, y + h * (0.5 + v * 0.5), wallH + roofH - (roofH + 1) * v)
      : ISO(x + w * (0.5 + v * 0.5), y + h * u, wallH + roofH - (roofH + 1) * v);
    const left = stage === 1 ? 0.29 : 0.12;
    const right = stage === 1 ? 0.49 : 0.70;
    const near = stage === 1 ? 0.69 : 0.94;
    const far = stage === 1 ? 0.43 : 0.19;
    const hole = [roof(left, far + 0.14), roof(left + 0.04, far + 0.09),
                  roof(left + 0.08, far), roof(right - 0.08, far + 0.055),
                  roof(right, far + 0.025), roof(right - 0.02, near - 0.16),
                  roof(right + 0.018, near - 0.08), roof(right - 0.055, near),
                  roof(left + 0.07, near - 0.053), roof(left + 0.038, near - 0.15)];
    const cavity = ctx.createLinearGradient(0, Math.min(...hole.map(p => p[1])), 0, Math.max(...hole.map(p => p[1])));
    cavity.addColorStop(0, '#15120f');
    cavity.addColorStop(1, '#4b392b');
    surface(hole, cavity);
    ctx.strokeStyle = '#7b6047'; ctx.lineWidth = 0.65; ctx.stroke();
    ctx.save(); ctx.clip();
    for (let u = left + 0.035; u < right; u += 0.075) {
      const snapped = near - (0.12 + seed() * 0.33);
      surface([roof(u, far), roof(u + 0.018, far), roof(u + 0.012, snapped),
               roof(u + 0.004, snapped + 0.065)], '#aa8761');
      surface([roof(u, far), roof(u + 0.005, far), roof(u + 0.004, snapped + 0.065)], '#59422f');
    }
    ctx.restore();
    for (let i = 0; i < (stage === 1 ? 6 : 13); i++) {
      const u = left + seed() * (right - left);
      const v = Math.min(0.98, near - 0.08 + seed() * 0.16);
      surface([roof(u, v), roof(u + 0.024, v - 0.02), roof(u + 0.038, v + 0.023)],
              i % 2 ? '#a28462' : '#564333');
    }
    if (stage === 2) {
      const wall = (u, z) => b.ridgeH ? ISO(x + w * u, y + h, z) : ISO(x + w, y + h * u, z);
      const z = wallH - 2;
      const gap = [wall(0.23,z), wall(0.33,z-2), wall(0.49,z), wall(0.53,z-5),
                   wall(0.49,5), wall(0.39,3), wall(0.25,4), wall(0.27,8), wall(0.21,11)];
      surface(gap, '#221c17');
      ctx.strokeStyle = '#7b6047'; ctx.lineWidth = 0.85; ctx.stroke();
      surface([wall(0.245,4), wall(0.31,7), wall(0.44,6), wall(0.50,4)], '#67513c');
      for (let i = 0; i < 6; i++) {
        const u = 0.27 + seed() * 0.21;
        const height = 4 + seed() * 2.4;
        surface([wall(u,height), wall(u+0.03,height+2), wall(u+0.053,height+0.4)], '#9a7956');
      }
    }
  },

  drawHouse(ctx, b, hide) {
    const key = this.houseDamageStage(b);
    const atlas = ASSETS.buildingArt?.houses;
    if (atlas) {
      const frontX = (b.x + b.w) * TILE - 2, frontY = (b.y + b.h) * TILE - 2;
      const row = b.style === 'barrack' ? 2 : b.style === 'tall_izba' ? 1 : 0;
      const [sx] = ISO((b.x + b.w / 2) * TILE, (b.y + b.h / 2) * TILE);
      const [, base] = ISO(frontX, frontY);
      ctx.save();
      if (hide) ctx.globalAlpha *= 0.45;
      this.drawBuildingArt(ctx, atlas, row, key, sx, base + 2, (b.w + b.h) * TILE, !b.ridgeH);
      ctx.restore();
      return;
    }
    if (key === 3) {
      ctx.save();
      ctx.globalAlpha = hide ? 0.45 : 1;
      this.drawHouseDamage(ctx, b, key);
      ctx.restore();
      return;
    }
    if (ASSETS.pat.wall && ASSETS.pat.roof) {
      // дом рисуется один раз в отдельный холст и дальше выводится картинкой
      if (!b._spr || b._sprKey !== key) {
        const X0 = b.x * TILE, Y0 = b.y * TILE, X1 = (b.x + b.w) * TILE, Y1 = (b.y + b.h) * TILE;
        const { wallH, roofH } = this.houseProfile(b);
        const height = wallH + roofH + 8;
        const pts = [ISO(X0, Y0, height), ISO(X1, Y0, height), ISO(X0, Y1, height), ISO(X1, Y1, 0), ISO(X0, Y1, 0), ISO(X1, Y0, 0)];
        const mx = Math.min(...pts.map(p => p[0])) - 4, my = Math.min(...pts.map(p => p[1])) - 4;
        const Mx = Math.max(...pts.map(p => p[0])) + 4, My = Math.max(...pts.map(p => p[1])) + 4;
        const S = Math.min(4, 2.5 * this.dpr);
        const c = b._spr || document.createElement('canvas');
        c.width = Math.ceil((Mx - mx) * S); c.height = Math.ceil((My - my) * S);
        const g = c.getContext('2d');
        g.setTransform(S, 0, 0, S, -mx * S, -my * S);
        this.drawHouseTex(g, b, false);
        this.drawHouseDamage(g, b, key);
        b._spr = c; b._sprKey = key; b._sprBox = [mx, my, Mx - mx, My - my];
      }
      ctx.globalAlpha = hide ? 0.45 : 1;
      const [x, y, w, h] = b._sprBox;
      ctx.drawImage(b._spr, x, y, w, h);
      ctx.globalAlpha = 1;
      const X0 = b.x * TILE + 2, Y0 = b.y * TILE + 2, X1 = (b.x + b.w) * TILE - 2, Y1 = (b.y + b.h) * TILE - 2;
      if (key && Math.random() < 0.05) spawnParticle('smoke', (X0 + X1) / 2, (Y0 + Y1) / 2, { z: this.houseProfile(b).wallH + 10, vz: 12, size: 4, life: 2 });
      else if (hash2(b.x, b.y, 5) > 0.7 && Math.random() < 0.012) {
        const { wallH, roofH, barrack } = this.houseProfile(b);
        spawnParticle('smoke', X0 + (X1 - X0) * (barrack ? 0.71 : 0.68) + 1.8,
          Y0 + (Y1 - Y0) * 0.38 + 1.8, { z: wallH + roofH + 5, vz: 8, size: 2.5, life: 3 });
      }
      return;
    }
    const X0 = b.x * TILE + 2, Y0 = b.y * TILE + 2, X1 = (b.x + b.w) * TILE - 2, Y1 = (b.y + b.h) * TILE - 2;
    const { wallH, roofH } = this.houseProfile(b);
    const top = wallH + roofH;
    const a = hide ? 0.45 : 1;
    const dmg = b.hp / b.maxHp;
    const wall = dmg < 0.5 ? [150, 140, 120] : [204, 192, 164];
    const roof = rgbOf(b.roof);
    ctx.globalAlpha = a;
    // стены (видимые грани: юг и восток)
    this.prism(ctx, [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], 0, wallH, wall, wall, 1, true);
    // окна
    ctx.fillStyle = 'rgba(40,48,58,0.9)';
    const win = (pA, pB, pC, pD) => { ctx.beginPath(); ctx.moveTo(...pA); ctx.lineTo(...pB); ctx.lineTo(...pC); ctx.lineTo(...pD); ctx.closePath(); ctx.fill(); };
    for (const opening of buildingOpenings(b)) {
      if (opening.nx < 0 || opening.ny < 0) continue;
      ctx.fillStyle = opening.door ? 'rgba(70,45,28,0.95)' : 'rgba(40,48,58,0.9)';
      win(...this.openingQuad(opening));
    }
    // крыша
    const fill = (pts, k) => { ctx.fillStyle = rgbStr(roof, k); this.poly(ctx, pts); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 0.6; ctx.stroke(); };
    const lines = (p0, p1, q0, q1, n) => {
      ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 0.6;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        ctx.beginPath(); ctx.moveTo(p0[0] + (q0[0] - p0[0]) * t, p0[1] + (q0[1] - p0[1]) * t); ctx.lineTo(p1[0] + (q1[0] - p1[0]) * t, p1[1] + (q1[1] - p1[1]) * t); ctx.stroke();
      }
    };
    const o = 2; // свес
    if (b.ridgeH) {
      const Ym = (Y0 + Y1) / 2;
      ctx.fillStyle = rgbStr(wall, 0.72); this.poly(ctx, [ISO(X1, Y0, wallH), ISO(X1, Y1, wallH), ISO(X1, Ym, top)]); ctx.fill();
      const n0 = ISO(X0 - o, Y0 - o, wallH - 1), n1 = ISO(X1 + o, Y0 - o, wallH - 1), r0 = ISO(X0 - o, Ym, top), r1 = ISO(X1 + o, Ym, top);
      fill([n0, n1, r1, r0], 0.75);
      const s0 = ISO(X0 - o, Y1 + o, wallH - 1), s1 = ISO(X1 + o, Y1 + o, wallH - 1);
      fill([s0, s1, r1, r0], 1.05);
      lines(s0, s1, r0, r1, 5);
    } else {
      const Xm = (X0 + X1) / 2;
      ctx.fillStyle = rgbStr(wall, 0.92); this.poly(ctx, [ISO(X0, Y1, wallH), ISO(X1, Y1, wallH), ISO(Xm, Y1, top)]); ctx.fill();
      const w0 = ISO(X0 - o, Y0 - o, wallH - 1), w1 = ISO(X0 - o, Y1 + o, wallH - 1), r0 = ISO(Xm, Y0 - o, top), r1 = ISO(Xm, Y1 + o, top);
      fill([w0, w1, r1, r0], 1.0);
      const e0 = ISO(X1 + o, Y0 - o, wallH - 1), e1 = ISO(X1 + o, Y1 + o, wallH - 1);
      fill([e0, e1, r1, r0], 0.8);
      lines(e0, e1, r0, r1, 5);
    }
    // труба
    const cx = X0 + (X1 - X0) * 0.7, cy = Y0 + (Y1 - Y0) * 0.35;
    this.prism(ctx, [[cx, cy], [cx + 4, cy], [cx + 4, cy + 4], [cx, cy + 4]], wallH + 6, top + 4, [70, 60, 55], [110, 92, 80]);
    this.drawHouseDamage(ctx, b, key);
    if (key && Math.random() < 0.05) spawnParticle('smoke', (X0 + X1) / 2, (Y0 + Y1) / 2, { z: top, vz: 12, size: 4, life: 2 });
    ctx.globalAlpha = 1;
  },

  drawFlag(ctx, f, x, y) {
    const fac = f.owner === 'player' ? FACTIONS[G.sides.player.faction] : f.owner === 'enemy' ? FACTIONS[G.sides.enemy.faction] : null;
    const [bx, by] = this.groundPoint(x, y);
    ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 40); ctx.stroke();
    const wave = Math.sin(G.time * 4);
    ctx.fillStyle = fac ? fac.flag : '#eeeeee';
    ctx.beginPath(); ctx.moveTo(bx, by - 40); ctx.quadraticCurveTo(bx + 9, by - 42 + wave * 2, bx + 18, by - 40 + wave);
    ctx.lineTo(bx + 18, by - 29 + wave); ctx.quadraticCurveTo(bx + 9, by - 31 + wave * 2, bx, by - 29); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.5; ctx.stroke();
    const flag = fac && ASSETS.flags[fac.id];
    if (flag) {
      ctx.save();
      ctx.clip();
      const columns = 18;
      for (let i = 0; i < columns; i++) {
        const u = (i + 0.5) / columns;
        const dy = 4 * (wave - 1) * u * (1 - u) + wave * u;
        ctx.drawImage(flag, i * flag.width / columns, 0, flag.width / columns, flag.height,
                      bx + i, by - 40 + dy, 1, 11);
      }
      ctx.restore();
    }
    ctx.font = 'bold 13px Arial'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
    ctx.strokeText(f.id, bx - 14, by - 30); ctx.fillText(f.id, bx - 14, by - 30);
  },

  // ---------------- юниты ----------------
  drawUnit(ctx, u) {
    const f = FACTIONS[u.faction];
    if (u.cls === 'inf') { this.drawInf(ctx, u, f); return; }
    const [ix, iy] = ISO(u.x, u.y);
    this.grimePat.setTransform(new DOMMatrix().translate(ix, iy).scale(0.6));
    this.fine = true; this.grime = true;
    if (u.cls === 'gun') this.drawGun(ctx, u, f);
    else if (u.tpl.truck) this.drawTruck(ctx, u, f);
    else this.drawTank(ctx, u, f);
    this.fine = false; this.grime = false;
  },

  // фигурка солдата в точке (x, y), смотрит под углом ang
  figure(ctx, x, y, ang, f, type, moving, anim, prone, aiming, u) {
    const A = ASSETS.units;
    const sp = A && ((u?.tpl.medic && A[f.id + '_inf_medic']) || A[f.id + '_inf_' + type]);
    const distance = u?.walkD ?? anim * TILE;
    const phase = distance / (prone ? 10 : 20);
    if (sp) {
      let pose;
      if (prone) pose = moving && sp.c0 ? 'c' + (Math.floor(phase * 4) % 4) : 'prone';
      else if (u && u.throwT > 0 && sp.throw) pose = 'throw';
      else if (moving) {
        const frames = sp.w7 ? 8 : 6;
        pose = 'w' + (Math.floor(phase * frames) % frames);
      }
      else pose = aiming ? 'aim' : 'stand';
      const fr = sp[pose];
      if (fr) { this.blit(ctx, sp.img, fr[this.dirIdx(ang, fr.length)], x, y); return; }
    }
    const [sx, sy] = ISO(x, y);
    const fx = Math.cos(ang) - Math.sin(ang), fy = (Math.cos(ang) + Math.sin(ang)) * 0.5;
    const fl = Math.hypot(fx, fy) || 1;
    const dx = fx / fl, dy = fy / fl;
    const body = rgbOf(type === 'sniper' ? this.darken(f.inf) : f.inf), helmet = rgbOf(f.helmet);
    if (prone) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(sx + 1.5, sy + 0.5, 5, 2.4, 0, 0, 7); ctx.fill();
      this.onPlane(ctx, 1.5, () => {
        ctx.translate(x, y); ctx.rotate(ang);
        ctx.strokeStyle = '#1e1a14'; ctx.lineWidth = type === 'mg' ? 1.8 : 1.1;
        ctx.beginPath(); ctx.moveTo(1, 1.6); ctx.lineTo(9, 1.6); ctx.stroke();
        ctx.fillStyle = rgbStr(body); ctx.beginPath(); ctx.ellipse(-2, 0, 5, 2.2, 0, 0, 7); ctx.fill();
        ctx.fillStyle = rgbStr(helmet); ctx.beginPath(); ctx.arc(2.6, 0, 2.2, 0, 7); ctx.fill();
      });
      return;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(sx + 2, sy + 0.5, 3.6, 1.8, 0, 0, 7); ctx.fill();
    const sw = moving ? Math.sin(phase * Math.PI * 2) * 1.6 : 0;
    // ноги
    ctx.strokeStyle = rgbStr(body, 0.6); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(sx - 1 + dx * sw, sy + dy * sw * 0.5); ctx.lineTo(sx - 0.8, sy - 4.5);
    ctx.moveTo(sx + 1 - dx * sw, sy - dy * sw * 0.5); ctx.lineTo(sx + 0.8, sy - 4.5); ctx.stroke();
    const weapon = () => {
      const len = type === 'sniper' ? 10 : type === 'mg' ? 9 : type === 'at' ? 8 : type === 'smg' ? 5.5 : 8;
      const hz = aiming ? 9 : 8;
      ctx.strokeStyle = '#1b1712'; ctx.lineWidth = type === 'mg' ? 1.7 : type === 'at' ? 2.3 : 1.1;
      ctx.beginPath(); ctx.moveTo(sx + dx * 0.5, sy - hz); ctx.lineTo(sx + dx * len, sy - hz + dy * len * 0.6); ctx.stroke();
    };
    const back = dy < 0;
    if (back) weapon();
    // корпус
    ctx.fillStyle = rgbStr(body);
    ctx.beginPath(); ctx.moveTo(sx - 2.4, sy - 4.5); ctx.lineTo(sx + 2.4, sy - 4.5); ctx.lineTo(sx + 2.2, sy - 10); ctx.lineTo(sx - 2.2, sy - 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rgbStr(body, 1.25); ctx.fillRect(sx - 2.2, sy - 10, 1.6, 5.5);
    // голова
    ctx.fillStyle = '#c9a07a'; ctx.beginPath(); ctx.arc(sx + dx * 0.4, sy - 11.2, 1.5, 0, 7); ctx.fill();
    ctx.fillStyle = rgbStr(helmet); ctx.beginPath(); ctx.ellipse(sx, sy - 12, 2.3, 1.6, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = rgbStr(helmet, 1.3); ctx.fillRect(sx - 1.2, sy - 13.2, 1.1, 0.8);
    if (!back) weapon();
  },
  darken(hex) { const c = rgbOf(hex); return [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75]; },

  drawInf(ctx, u, f) {
    const prone = u.isProne();
    const aiming = u.weapons.some(w => w.target) && !u.moving;
    this.figure(ctx, u.x, u.y, u.angle, f, u.tpl.medic ? 'rifle' : u.type, u.moving, u.anim, prone, aiming, u);
    const h = prone ? 5 : 13;
    this.drawBars(ctx, u, h);
    if (u.tpl.medic && G.selection.has(u)) {
      const [x, y] = ISO(u.x, u.y, h + 12);
      ctx.fillStyle = '#30362a';
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.fillStyle = '#ff4646';
      ctx.fillRect(x - 3, y - 1, 6, 2);
      ctx.fillRect(x - 1, y - 3, 2, 6);
    }
  },

  // ---- спрайты техники из Blender ----
  sprOf(u) { const A = ASSETS.units; return A && A[u.faction + '_' + u.type]; },
  dirIdx(a, n = UNIT_SPRITES.dirs) { return ((Math.round(a / (Math.PI * 2) * n) % n) + n) % n; },
  blit(ctx, img, fr, wx, wy) {
    if (!fr) return;
    const S = fr[6] || UNIT_SPRITES.S, [ix, iy] = ISO(wx, wy, 0);
    ctx.drawImage(img, fr[0], fr[1], fr[2], fr[3], ix - fr[4] / S, iy - fr[5] / S, fr[2] / S, fr[3] / S);
  },
  drawTankSprite(ctx, u, f, wreck, sp) {
    const tier = u.tpl.tankTier || u.type;
    const heavy = tier === 'heavy', light = tier === 'light';
    const img = wreck ? ASSETS.wreckImg(sp) : sp.img;
    const direction = this.dirIdx(u.angle, sp.h.length);
    this.blit(ctx, img, sp.h[direction], u.x, u.y);
    if (!wreck && u.trackedTank) this.drawTrackMotion(ctx, u, direction * Math.PI * 2 / sp.h.length);
    const ta = wreck ? u.tAngle + 0.35 : u.tAngle;
    // ось башни из модели (смещение вперёд и вбок от центра корпуса)
    const [ox, oy] = sp.to || [0, 0];
    const ca = Math.cos(u.angle), sa = Math.sin(u.angle);
    const recoil = u.recoil || 0;
    if (u.recoil) u.recoil = Math.max(0, u.recoil - 0.08);
    const tcx = u.x + ca * ox - sa * oy - Math.cos(ta) * recoil * 1.5, tcy = u.y + sa * ox + ca * oy - Math.sin(ta) * recoil * 1.5;
    this.blit(ctx, img, sp.t[this.dirIdx(ta)], tcx, tcy);
    if (!wreck) this.drawBars(ctx, u, (heavy ? 16 : light ? 12 : 14.5) + 9);
  },

  drawTrackMotion(ctx, u, angle) {
    const [length, width] = u.size;
    const F = this.frame(u.x, u.y, angle);
    const pitch = 2.4;
    for (const side of [-1, 1]) {
      const visibility = (Math.cos(angle) - Math.sin(angle)) * side;
      if (visibility <= 0.08) continue;
      const travel = (side < 0 ? u.leftTrackTravel : u.rightTrackTravel) ?? 0;
      const lateral = side * width * 0.44;
      const point = (forward, height) => ISO(...F(forward, lateral), height);
      const edge = length * 0.4;
      ctx.save();
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = 'rgba(170,155,128,0.65)';
      ctx.beginPath();
      for (let x = -edge + ((travel % pitch + pitch) % pitch); x < edge; x += pitch) {
        ctx.moveTo(...point(x, 0.65));
        ctx.lineTo(...point(x - 0.55, 1.65));
      }
      ctx.stroke();
      const wheelCount = u.tpl.tankTier === 'heavy' || u.type === 'heavy' ? 6 : 5;
      const phase = travel / 1.8;
      ctx.strokeStyle = 'rgba(153,144,122,0.48)';
      ctx.beginPath();
      for (let i = 0; i < wheelCount; i++) {
        const center = length * 0.68 * (i / (wheelCount - 1) - 0.5);
        for (let spoke = 0; spoke < 3; spoke++) {
          const a = phase + spoke * Math.PI * 2 / 3;
          ctx.moveTo(...point(center, 2.7));
          ctx.lineTo(...point(center + Math.cos(a) * 1.25, 2.7 + Math.sin(a) * 1.25));
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  },

  drawTank(ctx, u, f, wreck) {
    const sp = this.sprOf(u);
    if (sp) return this.drawTankSprite(ctx, u, f, wreck, sp);
    const [L, W] = u.size;
    const tier = u.tpl.tankTier || u.type;
    const heavy = tier === 'heavy', light = tier === 'light';
    const body = wreck ? WRECK_RGB : rgbOf(f.body), bodyTop = wreck ? [64, 60, 55] : rgbOf(f.light);
    const hT = heavy ? 6 : light ? 4.5 : 5.5;
    const hH = hT + (heavy ? 4.5 : light ? 3.5 : 4);
    const tH = hH + (heavy ? 5.5 : light ? 4 : 5);
    const F = this.frame(u.x, u.y, u.angle);
    const tw = W * 0.27;
    if (!wreck) this.groundShadow(ctx, this.rectL(F, -L / 2, -W / 2, L / 2, W / 2), tH * 0.8);
    // гусеницы
    const trA = this.rectL(F, -L / 2, -W / 2, L / 2, -W / 2 + tw), trB = this.rectL(F, -L / 2, W / 2 - tw, L / 2, W / 2);
    const dA = trA[0][0] + trA[0][1] + trA[2][0] + trA[2][1], dB = trB[0][0] + trB[0][1] + trB[2][0] + trB[2][1];
    const tr = wreck ? [30, 28, 25] : TRACK_RGB;
    for (const t of dA < dB ? [trA, trB] : [trB, trA]) this.prism(ctx, t, 0, hT, tr, tr);
    // катки на видимом борту
    const ca = Math.cos(u.angle), sa = Math.sin(u.angle);
    for (const side of [-1, 1]) {
      const nx = -sa * side, ny = ca * side;
      if (nx + ny <= 0.05) continue;
      const nWheels = heavy ? 6 : light ? 4 : 5;
      const wr = hT * 0.38;
      for (let i = 0; i < nWheels; i++) {
        const lx = -L / 2 + 3 + (L - 6) * (i / (nWheels - 1));
        const p = F(lx, side * (W / 2 + 0.3));
        const [ex, ey] = ISO(p[0], p[1], hT * 0.45);
        ctx.fillStyle = wreck ? '#24221f' : '#3c3b35'; ctx.beginPath(); ctx.ellipse(ex, ey, wr * 1.05, wr, 0, 0, 7); ctx.fill();
        ctx.fillStyle = wreck ? '#2e2b27' : '#5d5b52'; ctx.beginPath(); ctx.ellipse(ex, ey, wr * 0.45, wr * 0.42, 0, 0, 7); ctx.fill();
      }
    }
    if (!wreck && u.trackedTank) this.drawTrackMotion(ctx, u, u.angle);
    // корпус
    let hull;
    if (u.faction === 'ussr' && !light) hull = [F(-L / 2 + 1, -W / 2), F(L / 2 - 5, -W / 2), F(L / 2, -W / 4), F(L / 2, W / 4), F(L / 2 - 5, W / 2), F(-L / 2 + 1, W / 2)];
    else if (u.faction === 'usa') hull = [F(-L / 2 + 1, -W / 2), F(L / 2 - 3, -W / 2), F(L / 2, -W / 2 + 3), F(L / 2, W / 2 - 3), F(L / 2 - 3, W / 2), F(-L / 2 + 1, W / 2)];
    else hull = this.rectL(F, -L / 2 + 1, -W / 2, L / 2 - 1, W / 2);
    this.prism(ctx, hull, hT - 1.5, hH, bodyTop, body);
    // детали корпуса сверху
    this.onPlane(ctx, hH, () => {
      ctx.translate(u.x, u.y); ctx.rotate(u.angle);
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 0.6;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-L / 2 + 2.5 + k * 1.8, -W * 0.28); ctx.lineTo(-L / 2 + 2.5 + k * 1.8, W * 0.28); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(L * 0.32, -W * 0.22, 1.4, 0, 7); ctx.fill();
      if (u.faction === 'usa' && !wreck) this.drawMark(ctx, 'star_white', -L * 0.12, 0, W * 0.16);
    });
    // башня
    const ta = wreck ? u.tAngle + 0.35 : u.tAngle;
    const toff = u.faction === 'ussr' && !light ? L * 0.08 : (u.faction === 'ger' && tier === 'medium' ? -L * 0.02 : 0);
    const tcx = u.x + Math.cos(u.angle) * toff, tcy = u.y + Math.sin(u.angle) * toff;
    const TF = this.frame(tcx, tcy, ta);
    const tl = L * (heavy ? 0.5 : 0.44), tW = W * (heavy ? 0.66 : 0.6);
    let tur = [];
    if (u.faction === 'ger') {
      tur = [TF(-tl / 2, -tW / 2), TF(tl * 0.32, -tW / 2), TF(tl / 2, -tW * 0.3), TF(tl / 2, tW * 0.3), TF(tl * 0.32, tW / 2), TF(-tl / 2, tW / 2)];
    } else {
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; tur.push(TF(Math.cos(a) * tl / 2 * (Math.cos(a) > 0 ? 1.05 : 0.95), Math.sin(a) * tW / 2)); }
    }
    const recoil = u.recoil || 0;
    if (u.recoil) u.recoil = Math.max(0, u.recoil - 0.08);
    const barrel = L * (u.type === 'pz4_f1' ? 0.35 : heavy ? 0.8 : light ? 0.52 : 0.72);
    const bw = heavy ? 2.8 : light ? 1.8 : 2.3;
    const bz = (hH + tH) / 2;
    const bx0 = tl * 0.35 - recoil * 3;
    const brl = this.rectL(TF, bx0, -bw / 2, bx0 + barrel, bw / 2);
    const steel = wreck ? [30, 28, 26] : STEEL_RGB;
    const toward = Math.cos(ta) + Math.sin(ta) > 0;
    const drawBarrel = () => {
      this.prism(ctx, brl, bz - bw / 2, bz + bw / 2, [70, 70, 64], steel);
      if ((heavy || (tier === 'medium' && u.type !== 'pz4_f1' && u.type !== 'pz3_l')) && !wreck) {
        const mb = this.rectL(TF, bx0 + barrel - 3, -bw * 0.8, bx0 + barrel, bw * 0.8);
        this.prism(ctx, mb, bz - bw * 0.8, bz + bw * 0.8, [70, 70, 64], steel);
      }
    };
    if (!toward) drawBarrel();
    this.prism(ctx, tur, hH, tH, bodyTop, body);
    this.onPlane(ctx, tH, () => {
      ctx.translate(tcx, tcy); ctx.rotate(ta);
      ctx.fillStyle = wreck ? 'rgba(0,0,0,0.4)' : rgbStr(body, 0.8); ctx.beginPath(); ctx.arc(-tl * 0.18, -tW * 0.15, tW * 0.16, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.5; ctx.stroke();
      if (!wreck && u.faction === 'ger') this.drawMark(ctx, 'cross', -tl * 0.05, tW * 0.24, 2.4);
      if (!wreck && u.faction === 'ussr') this.drawMark(ctx, 'star_red', -tl * 0.05, tW * 0.22, 2.4);
    });
    if (toward) drawBarrel();
    if (!wreck) this.drawBars(ctx, u, tH + 9);
  },

  drawTruck(ctx, u, f, wreck) {
    const sp = this.sprOf(u) || this.sprOf({ faction: u.faction, type: 'truck' });
    if (sp) {
      this.blit(ctx, wreck ? ASSETS.wreckImg(sp) : sp.img, sp.h[this.dirIdx(u.angle)], u.x, u.y);
      if (!wreck) this.drawBars(ctx, u, 18);
      return;
    }
    const [L, W] = u.size;
    const F = this.frame(u.x, u.y, u.angle);
    const body = wreck ? WRECK_RGB : rgbOf(f.body), light = wreck ? [64, 60, 55] : rgbOf(f.light);
    if (!wreck) this.groundShadow(ctx, this.rectL(F, -L / 2, -W / 2, L / 2, W / 2), 10);
    const wheel = [26, 26, 24];
    const wheels = [];
    for (const wx of [-L * 0.33, -L * 0.12, L * 0.32]) { wheels.push(this.rectL(F, wx - 2.5, -W / 2, wx + 2.5, -W / 2 + 2.5)); wheels.push(this.rectL(F, wx - 2.5, W / 2 - 2.5, wx + 2.5, W / 2)); }
    wheels.sort((a, b) => (a[0][0] + a[0][1]) - (b[0][0] + b[0][1]));
    for (const w of wheels) this.prism(ctx, w, 0, 4.5, wheel, wheel);
    this.prism(ctx, this.rectL(F, -L / 2, -W / 2 + 1.5, L / 2, W / 2 - 1.5), 2.5, 4.5, [40, 38, 34], [40, 38, 34]);
    // кузов и тент
    this.prism(ctx, this.rectL(F, -L / 2, -W / 2, L * 0.16, W / 2), 4.5, 7, [92, 74, 52], [92, 74, 52]);
    const canvasC = wreck ? [50, 46, 42] : [light[0] * 1.05, light[1] * 1.05, light[2] * 0.95];
    this.prism(ctx, this.rectL(F, -L / 2 + 0.5, -W / 2 + 0.5, L * 0.15, W / 2 - 0.5), 7, 13, canvasC, canvasC);
    // капот и кабина
    const toward = Math.cos(u.angle) + Math.sin(u.angle) > 0;
    const hood = () => this.prism(ctx, this.rectL(F, L * 0.36, -W * 0.36, L / 2, W * 0.36), 4.5, 8.5, light, body);
    const cab = () => this.prism(ctx, this.rectL(F, L * 0.18, -W / 2 + 0.5, L * 0.37, W / 2 - 0.5), 4.5, 12, light, body);
    if (toward) { cab(); hood(); } else { hood(); cab(); }
    if (!wreck) this.drawBars(ctx, u, 18);
  },

  drawGun(ctx, u, f, wreck) {
    const [L, W] = u.size;
    const how = u.type === 'howitzer';
    const F = this.frame(u.x, u.y, u.angle);
    const body = wreck ? WRECK_RGB : rgbOf(f.body), light = wreck ? [64, 60, 55] : rgbOf(f.light);
    const steel = wreck ? [30, 28, 26] : STEEL_RGB;
    const crew = wreck || u.needsCrew ? 0 : u.side === 'player' ? u.passengers.length : Math.max(1, Math.ceil(3 * u.hp / u.maxHp));
    const cpos = [[-8, -5], [-9, 5], [-13, 0]].slice(0, crew).map(([lx, ly]) => ({ p: F(lx, ly) }));
    const gd = u.x + u.y;
    const drawCrew = (front) => {
      for (const c of cpos) {
        if ((c.p[0] + c.p[1] > gd) !== front) continue;
        this.figure(ctx, c.p[0], c.p[1], u.angle, f, 'rifle', false, u.anim, false, true);
      }
    };
    drawCrew(false);
    const sp = this.sprOf(u);
    if (sp) {
      if (u.recoil) u.recoil = Math.max(0, u.recoil - 0.05);
      const rc = u.recoil || 0;
      this.blit(ctx, wreck ? ASSETS.wreckImg(sp) : sp.img, sp.h[this.dirIdx(u.angle)], u.x - Math.cos(u.angle) * rc * 1.2, u.y - Math.sin(u.angle) * rc * 1.2);
      drawCrew(true);
      if (!wreck) this.drawBars(ctx, u, 18);
      return;
    }
    // станины
    this.onPlane(ctx, 1, () => {
      ctx.translate(u.x, u.y); ctx.rotate(u.angle);
      ctx.strokeStyle = wreck ? '#1d1b18' : '#3a3a32'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(-L * 0.7, -W * 0.38); ctx.moveTo(0, 2); ctx.lineTo(-L * 0.7, W * 0.38); ctx.stroke();
    });
    const wh = [24, 24, 22];
    const wA = this.rectL(F, -3, -W / 2, 3, -W / 2 + 2), wB = this.rectL(F, -3, W / 2 - 2, 3, W / 2);
    for (const w of (wA[0][0] + wA[0][1] < wB[0][0] + wB[0][1] ? [wA, wB] : [wB, wA])) this.prism(ctx, w, 0, 6, wh, wh);
    this.prism(ctx, this.rectL(F, -4, -3, 4, 3), 3, 6.5, light, body);
    const recoil = u.recoil || 0; if (u.recoil) u.recoil = Math.max(0, u.recoil - 0.05);
    const bl = how ? L * 0.72 : L * 0.95, bw = how ? 3.4 : 2.2, bz = how ? 8 : 6;
    const brl = this.rectL(F, -3 - recoil * 4, -bw / 2, bl - recoil * 4, bw / 2);
    const shield = this.rectL(F, 2.5, -W * 0.44, 3.8, W * 0.44);
    const toward = Math.cos(u.angle) + Math.sin(u.angle) > 0;
    const drawShield = () => this.prism(ctx, shield, 2.5, how ? 10 : 9, light, body);
    const drawBarrel = () => this.prism(ctx, brl, bz - bw / 2, bz + bw / 2, [70, 70, 64], steel);
    if (toward) { drawShield(); drawBarrel(); } else { drawBarrel(); drawShield(); }
    drawCrew(true);
    if (!wreck) this.drawBars(ctx, u, 18);
  },

  drawWreck(ctx, w) {
    const fake = { ...w, tpl: BASE[w.type], hp: 0, maxHp: 1, anim: 0 };
    const f = FACTIONS[w.faction];
    this.fine = true;
    if (w.cls === 'gun') this.drawGun(ctx, fake, f, true);
    else if (BASE[w.type]?.truck) this.drawTruck(ctx, fake, f, true);
    else this.drawTank(ctx, fake, f, true);
    this.fine = false;
  },

  drawMark(ctx, mark, x, y, s) {
    ctx.save(); ctx.translate(x, y);
    if (mark === 'cross') {
      ctx.fillStyle = '#f0f0f0'; ctx.fillRect(-s, -s * 0.35, s * 2, s * 0.7); ctx.fillRect(-s * 0.35, -s, s * 0.7, s * 2);
      ctx.fillStyle = '#111'; ctx.fillRect(-s * 0.8, -s * 0.18, s * 1.6, s * 0.36); ctx.fillRect(-s * 0.18, -s * 0.8, s * 0.36, s * 1.6);
    } else {
      ctx.fillStyle = mark === 'star_red' ? '#c4231c' : '#f2f2f2';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.42 : s; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      if (mark === 'star_white') { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.arc(0, 0, s * 1.15, 0, 7); ctx.stroke(); }
    }
    ctx.restore();
  },

  drawBars(ctx, u, h) {
    const show = G.selection.has(u) || u.hp < u.maxHp || UI.hover === u || UI.altDown;
    if (!show) return;
    const w = u.cls === 'inf' ? 12 : 24;
    const [ix, iy] = ISO(u.x, u.y, h);
    const x = ix - w / 2, y = iy - 4;
    const k = u.hp / u.maxHp;
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x - 1, y - 1, w + 2, 4);
    ctx.fillStyle = k > 0.6 ? '#62d14a' : k > 0.3 ? '#e5c43a' : '#e0442e';
    if (u.side === 'enemy') ctx.fillStyle = k > 0.3 ? '#e0603e' : '#a82c1c';
    ctx.fillRect(x, y, w * k, 2);
    const main = u.mainWeapon();
    const ammo = main?.ammo;
    const capacity = main?.def.ammo;
    if (u.side === 'player' && capacity > 0 && G.selection.has(u)) {
      ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x - 1, y + 3, w + 2, 3);
      ctx.fillStyle = '#e8b04a'; ctx.fillRect(x, y + 3.5, w * (ammo / capacity), 1.6);
    }
    if (u.side === 'player' && u.group && G.selection.has(u)) {
      ctx.font = 'bold 8px Arial'; ctx.fillStyle = '#fff'; ctx.fillText(u.group, x + w + 2, y + 3);
    }
    if (u.suppression > 50 && u.cls === 'inf') { ctx.fillStyle = '#ffcf4a'; ctx.font = 'bold 9px Arial'; ctx.fillText('!', x - 5, y + 3); }
  },

  // ---------------- снаряды и частицы ----------------
  drawRocketTrail(ctx, p) {
    const start = Math.max(0, p.t - ROCKET_TRAIL_TIME);
    const end = Math.min(p.t, p.T);
    if (end <= start) return;
    const dx = p.tx - p.sx, dy = p.ty - p.sy;
    const z0 = projectileAltitude(p, 0), dz = projectileAltitude(p, 1) - z0;
    const ix = dx - dy, iy = (dx + dy) * 0.5 - dz;
    const length = Math.hypot(ix, iy);
    if (length * (end - start) / p.T < 0.7) return;
    const nx = -iy / length, ny = ix / length;
    const sx = p.sx - p.sy, sy = (p.sx + p.sy) * 0.5 - z0;
    const a = start / p.T, b = end / p.T;
    const { x0, x1, y0, y1 } = this.view;
    if (Math.max(sx + ix * a, sx + ix * b) + 32 < x0 || Math.min(sx + ix * a, sx + ix * b) - 32 > x1 ||
        Math.max(sy + iy * a, sy + iy * b) + 32 < y0 || Math.min(sy + iy * a, sy + iy * b) - 32 > y1) return;

    const steps = clamp(Math.ceil(length * (b - a) / 4), 3, 64);
    const points = [];
    let visible = false;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, time = start + (end - start) * u, f = time / p.T;
      const age = p.t - time;
      const swell = Math.min(1, age * 6);
      const wave = time * 38 + p.sx * 0.08 + p.sy * 0.06;
      const curl = (Math.sin(wave) + 0.45 * Math.sin(wave * 2.1 + age * 4)) * age * 3.2;
      const x = sx + ix * f + age * 10 + nx * curl;
      const y = sy + iy * f - age * 8 + ny * curl;
      const radius = (0.65 + age * 4.5 + swell * (1.1 + Math.sin(wave * 1.65) * 0.68)) * Math.min(1, 0.16 + u * 10);
      points.push([x, y, radius]);
      if (!visible) visible = VIS.pxVisible('player', p.sx + dx * f, p.sy + dy * f);
    }
    if (!visible) return;

    const [ax, ay] = points[0], [bx, by] = points[steps];
    if (Math.hypot(bx - ax, by - ay) < 0.2) return;
    const opacity = pos => Math.pow(clamp(1 - (p.t - (start + (end - start) * pos)) / ROCKET_TRAIL_TIME, 0, 1), 1.6);
    ctx.globalAlpha = 1;
    for (const [width, strength, rgb] of [[1.65, 0.11, '165,157,144'], [1.12, 0.20, '166,162,150'], [0.63, 0.38, '207,201,187']]) {
      const glow = ctx.createLinearGradient(ax, ay, bx, by);
      glow.addColorStop(0, `rgba(${rgb},0)`);
      glow.addColorStop(0.20, `rgba(${rgb},${strength * opacity(0.20)})`);
      glow.addColorStop(0.77, `rgba(${rgb},${strength * opacity(0.77)})`);
      glow.addColorStop(1, `rgba(${rgb},${strength * opacity(1) * 0.82})`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      for (let i = 0; i < steps; i++) {
        const [x, y, r] = points[i], [xx, yy, rr] = points[i + 1];
        ctx.quadraticCurveTo(x + nx * r * width, y + ny * r * width, (x + xx + nx * (r + rr) * width) / 2, (y + yy + ny * (r + rr) * width) / 2);
      }
      ctx.lineTo(bx, by);
      for (let i = steps; i > 0; i--) {
        const [x, y, r] = points[i], [xx, yy, rr] = points[i - 1];
        ctx.quadraticCurveTo(x - nx * r * width, y - ny * r * width, (x + xx - nx * (r + rr) * width) / 2, (y + yy - ny * (r + rr) * width) / 2);
      }
      ctx.closePath();
      ctx.fill();
    }
  },
  drawAirborneGrenade(ctx, p, x, y, progress) {
    const faction = p.owner?.faction;
    const antiTank = !!p.w?.antitank;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(progress * Math.PI * 4);
    ctx.fillStyle = '#b28a5d';
    if (faction === 'ger' || (faction === 'ussr' && antiTank)) {
      ctx.fillRect(-3.1, -0.5, 3.8, 1);
      ctx.fillStyle = '#465242';
      ctx.fillRect(0.35, -1.35, 2.8, 2.7);
      if (faction === 'ger' && antiTank) {
        ctx.fillRect(0.65, -2.05, 2.05, 4.1);
      }
      ctx.fillStyle = '#829078';
      ctx.fillRect(0.6, -1.28, 2.3, 0.45);
    } else {
      const long = antiTank ? 2.8 : 1.65;
      ctx.fillStyle = faction === 'usa' ? '#5f6343' : '#495646';
      ctx.beginPath();
      ctx.ellipse(0, 0, long, 1.29, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#242923';
      if (!antiTank) {
        ctx.fillRect(-0.88, -0.94, 0.34, 1.88);
        ctx.fillRect(0.43, -1.03, 0.35, 2.06);
        ctx.fillRect(-1.28, 0.12, 2.55, 0.33);
      }
      ctx.fillStyle = '#a1a48e';
      ctx.fillRect(long - 0.1, -0.53, 0.8, 0.85);
    }
    ctx.restore();
  },

  drawShellHead(ctx, x, y, angle, artillery) {
    const length = artillery ? 8 : 6.5;
    const rear = -length * 0.62, tip = length * 0.38;
    const halfWidth = artillery ? 1.25 : 1.05;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const light = ctx.createLinearGradient(rear, 0, tip, 0);
    light.addColorStop(0, '#bd713e');
    light.addColorStop(0.42, '#ffe0a6');
    light.addColorStop(1, '#fff8e4');
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.moveTo(rear, -halfWidth * 0.8);
    ctx.lineTo(-length * 0.15, -halfWidth);
    ctx.quadraticCurveTo(length * 0.13, -halfWidth, tip, 0);
    ctx.quadraticCurveTo(length * 0.13, halfWidth, -length * 0.15, halfWidth);
    ctx.lineTo(rear, halfWidth * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  },

  drawProjectiles(ctx) {
    ctx.save();
    ctx.lineCap = 'round';
    for (const p of G.projectiles) {
      if (p.kind === 'rocket') this.drawRocketTrail(ctx, p);
    }
    for (const p of G.projectiles) {
      if (p.traceLife <= 0) continue;
      const k = Math.min(1, p.t / p.T);
      if (p.kind === 'grenade') {
        if (!this.inView(p.x, p.y, 24) || !VIS.pxVisible('player', p.x, p.y)) continue;
        const [gx, gy] = this.groundISO(p.x, p.y);
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(gx, gy, 2.5, 1.3, 0, 0, 7); ctx.fill();
        const [ax, ay] = this.groundISO(p.x, p.y, (p.z || 0) + 6 * (1 - k));
        this.drawAirborneGrenade(ctx, p, ax, ay, k);
        continue;
      }
      const dx = p.tx - p.sx, dy = p.ty - p.sy, l = Math.hypot(dx, dy) || 1;
      const bullet = p.kind === 'bullet';
      const rocket = p.kind === 'rocket';
      const artillery = p.kind === 'arty';
      const shell = !bullet && !rocket;
      const faint = bullet && p.tracer === false;
      const mg = bullet && p.w?.snd === 'mg';
      const tail = bullet ? (faint ? 10 : mg ? 21 : 26) : rocket ? 8 : artillery ? 23 : 38;
      const fade = p.traceLife === undefined ? 1 : Math.max(0, p.traceLife / TRACE_FADE_TIME);
      const tailK = Math.max(0, k - tail * fade / l);
      const wx = p.sx + dx * tailK, wy = p.sy + dy * tailK;
      const [hx, hy] = ISO(p.x, p.y, projectileAltitude(p, k));
      const [tx, ty] = ISO(wx, wy, projectileAltitude(p, tailK));
      const v = this.view;
      if (Math.max(hx, tx) < v.x0 || Math.min(hx, tx) > v.x1 || Math.max(hy, ty) < v.y0 || Math.min(hy, ty) > v.y1) continue;
      if (!VIS.pxVisible('player', p.x, p.y) && !VIS.pxVisible('player', wx, wy)) continue;
      if (Math.hypot(hx - tx, hy - ty) < 0.1) continue;
      const glow = ctx.createLinearGradient(tx, ty, hx, hy);
      glow.addColorStop(0, 'rgba(255,132,48,0)');
      glow.addColorStop(0.6, bullet ? '#e79b49' : '#ff8e46');
      glow.addColorStop(1, bullet ? '#fff1be' : '#fff3d4');
      ctx.globalAlpha = fade * (bullet ? 0.15 : rocket ? 0.18 : 0.25);
      ctx.lineCap = shell ? 'butt' : 'round';
      ctx.lineWidth = bullet ? (mg ? 1.1 : 1.5) : rocket ? 2.8 : 3.8;
      ctx.strokeStyle = glow;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy);
      if (!faint) ctx.stroke();
      ctx.globalAlpha = fade * (faint ? 0.36 : 0.96);
      ctx.lineWidth = bullet ? (faint ? 0.33 : mg ? 0.46 : 0.65) : rocket ? 1.15 : 1.65;
      ctx.stroke();
      if (!bullet && p.traceLife === undefined) {
        if (rocket) {
          ctx.fillStyle = '#fff6db';
          ctx.beginPath(); ctx.arc(hx, hy, 1.25, 0, Math.PI * 2); ctx.fill();
        } else {
          // На дуге нос снаряда направлен по касательной, а след виден позади неё.
          const angle = artillery
            ? Math.atan2((dx + dy) * 0.5 - (projectileAltitude(p, 1) - projectileAltitude(p, 0)) - 4 * p.h * (1 - 2 * k), dx - dy)
            : Math.atan2(hy - ty, hx - tx);
          this.drawShellHead(ctx, hx, hy, angle, artillery);
        }
      }
    }
    ctx.restore();
  },

  // мягкие спрайты дыма/огня с шумными краями (генерируются один раз)
  makeFx() {
    const blob = (rgb, seed, core) => {
      const S = 64, c = document.createElement('canvas'); c.width = c.height = S;
      const g = c.getContext('2d'), img = g.createImageData(S, S);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const dx = (x - S / 2) / (S / 2), dy = (y - S / 2) / (S / 2), r = Math.hypot(dx, dy);
        const n = fbm(x / 9 + seed, y / 9 - seed, seed) * 0.7 + 0.3;
        let a = Math.max(0, 1 - r * (1.15 - n * 0.35));
        a = a * a * (3 - 2 * a);
        const i = (y * S + x) * 4;
        const cc = core ? core(1 - r, n, dy) : rgb;
        img.data[i] = cc[0]; img.data[i + 1] = cc[1]; img.data[i + 2] = cc[2]; img.data[i + 3] = a * 255 * (core ? 1 : (0.65 + n * 0.35));
      }
      g.putImageData(img, 0, 0); return c;
    };
    this.fx = {
      black: [0, 1, 2].map(i => blob(null, 3 + i * 7, (t, n, y) => {
        const shade = 23 + n * 24 + Math.max(0, -y) * 18 + t * 9;
        return [shade, shade - 3, shade - 6];
      })),
      grey: [0, 1, 2].map(i => blob([118, 114, 106], 11 + i * 5)),
      blast: [0, 1, 2].map(i => blob(null, 43 + i * 7, (t, n) => [51 + 42 * n + 21 * t, 46 + 36 * n + 16 * t, 39 + 30 * n + 11 * t])),
      dust: [0, 1].map(i => blob([128, 112, 82], 21 + i * 3)),
      masonry: [0, 1].map(i => blob([152, 140, 123], 47 + i * 9)),
      sand: [0, 1].map(i => blob([177, 152, 106], 62 + i * 9)),
      mist: [0, 1].map(i => blob([187, 211, 210], 69 + i * 11)),
      fire: [0, 1].map(i => blob(null, 31 + i * 9, (t, n) => [255, 140 + t * 115 * n, 40 + t * t * 160])),
    };
  },
  drawParticles(ctx) {
    if (!this.fx) this.makeFx();
    const FX = this.fx;
    ctx.save();
    ctx.lineCap = 'round';
    for (const p of G.particles) {
      if (p.life <= 0) continue;
      const k = p.life / p.max;
      const [x, y] = this.groundISO(p.x, p.y, p.z);
      const { x0, x1, y0, y1 } = this.view;
      const pad = p.size * 3 + 10;
      if (x + pad < x0 || x - pad > x1 || y + pad < y0 || y - pad > y1) continue;
      const v = (p.rot * 10) | 0;
      if (p.type === 'smoke') {
        const set = p.color === '#1e1e1e' ? FX.black : FX[p.color] || FX.grey;
        const fadeIn = Math.min(1, (1 - k) * 5);
        const opacity = set === FX.black || set === FX.blast ? 0.83 : 0.53;
        ctx.globalAlpha = opacity * Math.pow(k, 0.8) * fadeIn;
        const sz = p.size * (1.75 + (1 - k) * 1.45);
        ctx.drawImage(set[v % set.length], x - sz / 2, y - sz * 0.56, sz, sz * 1.12);
      } else if (p.type === 'fire') {
        ctx.globalCompositeOperation = 'lighter';
        const blast = p.color === 'blast';
        ctx.globalAlpha = blast ? 0.62 * k : Math.min(1, k * 1.6);
        const sz = p.size * (blast ? 1.3 + (1 - k) * 1.65 : 1.4 + k * 1.2);
        ctx.drawImage(FX.fire[v % 2], x - sz / 2, y - sz * 0.62, sz, sz * 1.2);
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.type === 'flash' || p.type === 'muzzle') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = k * k;
        const radius = p.size * (1.2 + (1 - k) * 1.05);
        const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
        g.addColorStop(0, 'rgba(255,247,215,1)'); g.addColorStop(0.25, 'rgba(255,180,79,0.8)'); g.addColorStop(1, 'rgba(255,110,24,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, radius, 0, 7); ctx.fill();
        if (p.type === 'muzzle') {
          const dx = Math.cos(p.angle) - Math.sin(p.angle), dy = (Math.cos(p.angle) + Math.sin(p.angle)) * 0.5;
          ctx.fillStyle = '#fff0bd';
          ctx.beginPath();
          ctx.moveTo(x + dy * p.size * 0.3, y - dx * p.size * 0.3);
          ctx.lineTo(x + dx * p.size * 2.45, y + dy * p.size * 2.45);
          ctx.lineTo(x - dy * p.size * 0.3, y + dx * p.size * 0.3);
          ctx.lineTo(x - dx * p.size * 0.35, y - dy * p.size * 0.35);
          ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.type === 'spark' && !p.color) {
        const dx = p.vx - p.vy, dy = (p.vx + p.vy) * 0.5 - p.vz;
        const speed = Math.hypot(dx, dy) || 1;
        const length = Math.min(9, speed * 0.066) * Math.min(1, (1 - k) * 9 + 0.2);
        const nx = -dy / speed * p.size, ny = dx / speed * p.size;
        ctx.globalAlpha = Math.min(1, k * 1.55);
        ctx.fillStyle = k > 0.56 ? '#ffc06b' : '#db762d';
        ctx.beginPath();
        ctx.moveTo(x + nx, y + ny);
        ctx.lineTo(x - dx / speed * length, y - dy / speed * length);
        ctx.lineTo(x - nx, y - ny);
        ctx.fill();
        ctx.fillStyle = '#fff1be';
        ctx.fillRect(x - p.size * 0.5, y - p.size * 0.5, p.size, p.size);
      } else if (p.type === 'ember') {
        ctx.globalAlpha = Math.min(1, k * 1.5);
        ctx.fillStyle = k > 0.6 ? '#ec9a48' : '#a15a32';
        ctx.fillRect(x - p.size / 2, y - p.size / 2, p.size, p.size);
      } else if (p.type === 'drop') {
        const dx = (p.vx - p.vy) * 0.028;
        const dy = ((p.vx + p.vy) * 0.5 - p.vz) * 0.028;
        const stretch = Math.max(1, Math.hypot(dx, dy) / 6);
        ctx.globalAlpha = k;
        ctx.strokeStyle = '#deeeea';
        ctx.lineWidth = p.size;
        ctx.beginPath(); ctx.moveTo(x - dx / stretch, y - dy / stretch); ctx.lineTo(x, y); ctx.stroke();
      } else if (p.type === 'dust') {
        const set = FX[p.color] || FX.dust;
        ctx.globalAlpha = 0.73 * k * Math.min(1, 0.33 + (1 - k) * 7);
        const sz = p.size * (1.9 + (1 - k) * 2.4);
        ctx.drawImage(set[v % set.length], x - sz / 2, y - sz * 0.44, sz, sz * 0.88);
      } else if (p.type === 'ripple') {
        const radius = p.size * (0.15 + 1.2 * (1 - k));
        ctx.globalAlpha = 0.56 * k * k;
        ctx.strokeStyle = '#c9e6e2';
        ctx.lineWidth = 0.85;
        ctx.beginPath(); ctx.ellipse(x, y, radius, radius * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (p.type === 'debris' || p.type === 'spark') {
        ctx.globalAlpha = Math.min(1, k * 1.75);
        ctx.fillStyle = p.color || '#32291f';
        ctx.fillRect(x - p.size * 0.5, y, p.size, p.size * 0.8);
      }
    }
    ctx.restore();
  },

  drawOverlay(ctx) {
    ctx.font = 'bold 10px Arial'; ctx.textAlign = 'center';
    for (const f of G.floats) {
      if (!VIS.pxVisible('player', f.x, f.y)) continue;
      const [x, y] = this.groundISO(f.x, f.y, f.z || 20);
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 2.5; ctx.strokeText(f.text, x, y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, x, y);
    }
    ctx.globalAlpha = 1; ctx.textAlign = 'left';
  },
};
