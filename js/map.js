'use strict';
// ============================================================
//  Карта: генерация местности демо-миссии
// ============================================================

function RNG(seed) {
  let s = seed >>> 0;
  const next = function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.state = () => s;
  return next;
}

function hash2(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function smooth(t) { return t * t * (3 - 2 * t); }
function hillHeight(hill, x, y) {
  const dx = (x - hill.x) / hill.rx, dy = (y - hill.y) / hill.ry;
  if (Math.abs(dx) >= 1 || Math.abs(dy) >= 1) return 0;
  const distance = Math.sqrt(Math.sqrt(dx ** 4 + dy ** 4));
  return hill.height * smooth(Math.min(1, Math.max(0, (1 - distance) / 0.62)));
}
function vnoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return (a + (b - a) * xf) + ((c + (d - c) * xf) - (a + (b - a) * xf)) * yf;
}
function fbm(x, y, seed) {
  return vnoise(x, y, seed) * 0.55 + vnoise(x * 2.1, y * 2.1, seed + 7) * 0.3 + vnoise(x * 4.3, y * 4.3, seed + 13) * 0.15;
}

function roundRoad(road) {
  const points = [road[0]];
  const towards = ([x, y], [tx, ty]) => {
    const distance = Math.hypot(tx - x, ty - y) || 1;
    const t = Math.min(0.35, 2 / distance);
    return [x + (tx - x) * t, y + (ty - y) * t];
  };
  for (let i = 1; i < road.length - 1; i++) {
    const corner = road[i];
    const a = towards(corner, road[i - 1]), b = towards(corner, road[i + 1]);
    for (let step = 0; step <= 8; step++) {
      const t = step / 8, u = 1 - t;
      points.push([
        u * u * a[0] + 2 * u * t * corner[0] + t * t * b[0],
        u * u * a[1] + 2 * u * t * corner[1] + t * t * b[1],
      ]);
    }
  }
  points.push(road[road.length - 1]);
  return points;
}

class GameMap {
  constructor(W, H, seed) {
    this.W = W; this.H = H; this.seed = seed;
    this.terr = new Uint8Array(W * H);
    this.trenches = {};
    this.wreckTiles = new Uint8Array(W * H);
    this.wreckRevision = 0;
    this.bld = new Int16Array(W * H).fill(-1);
    this.deco = new Uint8Array(W * H);   // 1 = мешки с песком
    this.fieldDir = new Uint8Array(W * H);
    this.fieldVar = new Uint8Array(W * H);
    this.yardTiles = new Uint8Array(W * H);
    this.yards = [];
    this.yardPlants = [];
    this.props = [];
    this.propGrid = [];
    this.hills = [];
    this.highGround = new Uint8Array(W * H);
    this.buildings = [];
    this.rng = RNG(seed);
    this.dirtyRects = [];
  }
  idx(x, y) { return y * this.W + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  get(x, y) { return this.inb(x, y) ? this.terr[y * this.W + x] : T.WATER; }
  set(x, y, t) {
    if (!this.inb(x, y)) return;
    const i = this.idx(x, y);
    if ((MOVE_COST.inf[this.terr[i]] > 0) !== (MOVE_COST.inf[t] > 0)) this.infantrySpawnArea = null;
    this.terr[i] = t;
  }
  costCls(cls) { return cls === 'inf' ? MOVE_COST.inf : MOVE_COST.veh; }
  cost(x, y, cls) {
    if (!this.inb(x, y)) return 0;
    const i = this.idx(x, y);
    return this.wreckTiles[i] ? 0 : this.costCls(cls)[this.terr[i]];
  }
  canDig(x, y) {
    return this.passable(x, y, 'inf') && [T.GRASS, T.FIELD, T.FOREST, T.SAND].includes(this.get(x, y));
  }
  blockWreck(wreck) {
    const [length, width] = wreck.size;
    const c = Math.cos(wreck.angle), s = Math.sin(wreck.angle);
    for (const forward of [-length * 0.4, 0, length * 0.4]) {
      for (const across of [-width * 0.4, 0, width * 0.4]) {
        const x = Math.floor((wreck.x + c * forward - s * across) / TILE);
        const y = Math.floor((wreck.y + s * forward + c * across) / TILE);
        if (this.inb(x, y)) this.wreckTiles[this.idx(x, y)] = 1;
      }
    }
    this.wreckRevision++;
    this.infantrySpawnArea = null;
  }
  passable(x, y, cls) {
    if (cls === 'inf' && this.wireT && this.inb(x, y) && this.wireT[y * this.W + x]) return false;   // колючая проволока
    return this.cost(x, y, cls) > 0;
  }
  // забор между соседними клетками a и b (по стороне)
  fenceBetween(ax, ay, bx, by) {
    if (!this.fenceH) return false;
    const W = this.W;
    if (ax === bx) {
      if (by === ay + 1) return this.fenceH[by * W + bx] === 1;
      if (by === ay - 1) return this.fenceH[ay * W + ax] === 1;
    } else if (ay === by) {
      if (bx === ax + 1) return this.fenceV[ay * W + bx] === 1;
      if (bx === ax - 1) return this.fenceV[ay * W + ax] === 1;
    }
    return false;
  }
  // может ли пехотинец перейти из клетки a в соседнюю b (заборы стоят по границам клеток)
  infStepOK(ax, ay, bx, by) {
    if (ax === bx && ay === by) return true;
    if (Math.abs(bx - ax) > 1 || Math.abs(by - ay) > 1) return true;
    if (ax === bx || ay === by) return !this.fenceBetween(ax, ay, bx, by);
    return (!this.fenceBetween(ax, ay, bx, ay) && !this.fenceBetween(bx, ay, bx, by)) &&
           (!this.fenceBetween(ax, ay, ax, by) && !this.fenceBetween(ax, by, bx, by));
  }
  infantryLineOK(x, y, endX, endY) {
    const steps = Math.max(1, Math.ceil(Math.hypot(endX - x, endY - y) / (TILE / 8)));
    let ax = Math.floor(x / TILE), ay = Math.floor(y / TILE);
    for (let i = 1; i <= steps; i++) {
      const bx = Math.floor((x + (endX - x) * i / steps) / TILE);
      const by = Math.floor((y + (endY - y) * i / steps) / TILE);
      if (!this.passable(bx, by, 'inf') || !this.infStepOK(ax, ay, bx, by)) return false;
      ax = bx; ay = by;
    }
    return true;
  }
  // заграждения для пехоты: целые заборы и проволока; сломанные танком — уже не мешают
  rebuildBlocks() {
    this.infantrySpawnArea = null;
    const N = this.W * this.H;
    this.fenceH = new Uint8Array(N); this.fenceV = new Uint8Array(N); this.wireT = new Uint8Array(N);
    for (const p of this.props || []) {
      if (!p.alive || p.broken) continue;
      if ((p.k === 'fence_x' || p.k === 'fence_y') && this.fenceTooClose(p)) {
        p.alive = false;
        continue;
      }
      const i = p.ty * this.W + p.tx;
      if (p.k === 'fence_x') this.fenceH[Math.round(p.y / TILE) * this.W + p.tx] = 1;
      else if (p.k === 'fence_y') this.fenceV[p.ty * this.W + Math.round(p.x / TILE)] = 1;
      else if (p.k === 'wire_x' || p.k === 'wire_y') this.wireT[i] = 1;
    }
  }
  fenceTooClose(p) {
    const horizontal = p.k === 'fence_x';
    const x = p.x / TILE, y = p.y / TILE;
    const halfX = horizontal ? 0.5 : 0;
    const halfY = horizontal ? 0 : 0.5;
    return this.buildings.some(b => !b.destroyed &&
      x + halfX > b.x - 1 && x - halfX < b.x + b.w + 1 &&
      y + halfY > b.y - 1 && y - halfY < b.y + b.h + 1);
  }
  passablePx(px, py, cls) { return this.passable(Math.floor(px / TILE), Math.floor(py / TILE), cls); }

  riverX(y) { return 44 + 5 * Math.sin(y / 13) + 2.5 * Math.sin(y / 5.7 + 1); }

  heightAt(px, py) {
    let height = 0;
    for (const hill of this.hills) height = Math.max(height, hillHeight(hill, px / TILE, py / TILE));
    return height;
  }

  addHill(hill) {
    const { x, y, rx, ry, height } = hill;
    this.hills.push(hill);
    for (let ty = Math.max(0, y - ry); ty < Math.min(this.H, y + ry); ty++) {
      for (let tx = Math.max(0, x - rx); tx < Math.min(this.W, x + rx); tx++) {
        if (hillHeight(hill, tx + 0.5, ty + 0.5) >= height * 0.65) this.highGround[this.idx(tx, ty)] = 1;
      }
    }
  }

  generate() {
    this.hasRiver = true;
    const W = this.W, H = this.H, seed = this.seed;
    // 1. базовая трава
    this.terr.fill(T.GRASS);

    // 2. поля
    this.fields = [
      [58, 34, 12, 9, 0], [85, 56, 12, 11, 1], [87, 39, 12, 8, 0], [20, 80, 13, 11, 1],
      [26, 8, 14, 9, 0], [96, 84, 16, 9, 1], [60, 80, 12, 10, 0],
      // мелкие наделы — «лоскутное одеяло» полей
      [72, 34, 7, 6, 1], [100, 46, 8, 6, 0], [8, 70, 8, 7, 0], [16, 30, 9, 6, 1], [104, 60, 7, 8, 1], [74, 88, 9, 6, 1],
      [132, 26, 15, 11, 0], [126, 67, 17, 13, 1], [87, 100, 17, 11, 0], [19, 102, 14, 11, 1],
    ];
    // Вид посева: 0 — пшеница, 1 — пашня, 2 — всходы, 3 — сено, 4 — картофель.
    this.fields.forEach(([fx, fy, fw, fh, dir], k) => {
      const v = [0, 1, 2, 0, 3, 1, 2, 3, 0, 1, 2, 3, 0][k % 13];
      for (let y = fy; y < fy + fh; y++) for (let x = fx; x < fx + fw; x++) {
        if (this.inb(x, y)) { this.set(x, y, T.FIELD); this.fieldDir[this.idx(x, y)] = dir; this.fieldVar[this.idx(x, y)] = v; }
      }
    });

    // 3. лес
    const blobs = [
      [28, 50, 10, 0.35], [60, 16, 11, 0.35], [112, 70, 12, 0.35], [8, 50, 8, 0.25],
      [96, 22, 6, 0.2], [52, 90, 9, 0.3], [120, 40, 7, 0.25], [70, 70, 6, 0.2], [36, 16, 6, 0.2],
      [148, 51, 10, 0.32], [137, 103, 13, 0.33], [58, 110, 9, 0.25], [9, 110, 8, 0.25],
    ];
    const clear = [
      [78, 50, 14], [112, 22, 10], [16, 80, 10], [this.riverX(70) + 7, 70, 7], [this.riverX(28) + 6, 28, 5],
    ];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let bias = 0;
      for (const [bx, by, br, bs] of blobs) {
        const d2 = ((x - bx) ** 2 + (y - by) ** 2) / (br * br);
        bias += bs * Math.exp(-d2);
      }
      let n = fbm(x / 9, y / 9, seed) + bias;
      for (const [cx, cy, cr] of clear) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < cr) n -= (1 - d / cr) * 0.8;
      }
      if (n > 0.66 && this.get(x, y) === T.GRASS) this.set(x, y, T.FOREST);
    }

    // 4. река
    for (let y = 0; y < H; y++) {
      const rx = this.riverX(y);
      for (let x = Math.floor(rx - 5); x <= Math.ceil(rx + 5); x++) {
        const d = Math.abs(x + 0.5 - rx);
        if (d < 2.3) this.set(x, y, T.WATER);
        else if (d < 3.4) this.set(x, y, T.SAND);
      }
    }

    // 5. дороги
    const rS = this.riverX(70), rN = this.riverX(28);
    this.roads = [
      [[-2, 75], [14, 76], [30, 72], [rS - 9, 70], [rS + 9, 70], [58, 64], [65, 50], [78, 50]],
      [[78, 50], [88, 44], [98, 36], [106, 28], [106, 22], [120, 22], [129, 10], [this.W, 8]],
      [[-2, 20], [16, 22], [rN - 9, 28], [rN + 9, 28], [60, 32], [78, 41], [78, 50]],
      [[78, 50], [93, 50], [129, 54], [this.W, 57]],
      [[78, 50], [78, 59], [84, 62], [92, 75], [103, 75], [129, 85], [this.W, 90]],
      [[14, 76], [12, 56], [14, 36], [16, 22]],
      [[14, 76], [17, 73], [23, 71], [27, 71], [30, 72]],
      [[86, 50], [86, 43], [93, 43]],
      [[103, 75], [105, 93], [116, 105], [119, this.H]],
      [[14, 76], [13, 97], [12, this.H]],
    ];
    this.terrPre = this.terr.slice();   // земля до дорог — видна по краям сглаженной дороги
    for (const r of this.roads) this.drawRoad(r);
    this.finishRiverBridge(28);
    this.finishRiverBridge(70);

    // 6. постройки
    this.placeVillage(78, 50, 15, 13);
    this.placeVillage(rS + 8, 69, 7, 3);
    this.placeVillage(112, 22, 10, 5);
    this.placeVillage(rN + 7, 27, 7, 2);
    this.placeVillage(18, 80, 8, 3);
    this.placeVillage(96, 76, 8, 3);
    this.placeVillageFields();

    // 7. мелкие объекты: заборы, стога, столбы, колодцы, сараи, заграждения
    this.placeProps([[78, 50], [rS + 8, 69], [112, 22], [rN + 7, 27], [18, 84], [96, 76]], rS, rN);
    this.rebuildBlocks();
  }

  // ---------- мелкие объекты (декор). Не мешают проходу; техника давит заборы, стога, телеги, проволоку ----------
  addProp(k, x, y, crush, facing = 0) {
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    if (!this.inb(tx, ty)) return null;
    const p = { k, x, y, tx, ty, facing, crush: !!crush, broken: false, alive: true };
    this.props.push(p);
    (this.propGrid[ty * this.W + tx] = this.propGrid[ty * this.W + tx] || []).push(p);
    return p;
  }
  freeTile(x, y, ok = [T.GRASS, T.FIELD]) {
    return this.inb(x, y) && ok.includes(this.get(x, y)) && !this.deco[this.idx(x, y)];
  }
  placeProps(villages, rS, rN) {
    const rng = RNG(this.seed + 404);
    // колодцы-журавли в центрах сёл
    for (const [vx, vy] of villages) {
      for (let a = 0; a < 30; a++) {
        const x = Math.floor(vx + (rng() - 0.5) * 8), y = Math.floor(vy + (rng() - 0.5) * 8);
        if (this.freeTile(x, y)) { this.addProp('well', (x + 0.5) * TILE, (y + 0.5) * TILE, false); break; }
      }
    }
    // поля: стога, кое-где изгородь по краю
    this.fields.forEach(([fx, fy, fw, fh], k) => {
      const v = this.fieldVar[this.idx(fx, fy)];
      const n = v === 3 ? 5 : v === 0 ? 2 : 0;
      for (let i = 0; i < n; i++) {
        const x = fx + 1 + Math.floor(rng() * (fw - 2)), y = fy + 1 + Math.floor(rng() * (fh - 2));
        if (this.get(x, y) === T.FIELD) this.addProp('hay', (x + rng()) * TILE, (y + rng()) * TILE, true);
      }
      if (k % 2 === 0) for (let x = fx; x < fx + fw; x++) {
        if (this.freeTile(x, fy - 1, [T.GRASS]) && !this.yardTiles[this.idx(x, fy - 1)] &&
            !this.yardTiles[this.idx(x, fy)] && rng() > 0.25) {
          this.addProp('fence_x', (x + 0.5) * TILE, fy * TILE, true);
        }
      }
    });
    // телеграфные столбы вдоль главных дорог, отступив от полотна
    for (const r of [this.roads[0], this.roads[2], this.roads[1]]) {
      let acc = 0;
      for (let i = 0; i < r.length - 1; i++) {
        const [x0, y0] = r[i], [x1, y1] = r[i + 1];
        const len = Math.hypot(x1 - x0, y1 - y0), dx = (x1 - x0) / len, dy = (y1 - y0) / len;
        for (let d = 0; d < len; d += 0.5) {
          acc += 0.5;
          if (acc < 4.5) continue;
          const px = x0 + dx * d - dy * 2.4, py = y0 + dy * d + dx * 2.4;
          if (this.freeTile(Math.floor(px), Math.floor(py))) { acc = 0; this.addProp(Math.abs(dx) >= Math.abs(dy) ? 'pole_x' : 'pole_y', px * TILE, py * TILE, false); }
        }
      }
    }
    // фронтовые заграждения у переправы, деревни и штаба: проволока и «ежи»
    const lines = [[rS + 6, 70, 7], [78, 50, 15], [112, 22, 9]];
    for (const [cx, cy, R] of lines) {
      for (let a = 0; a < Math.PI * 2; a += 0.09) {
        if (rng() < 0.3) continue;
        const x = Math.floor(cx + Math.cos(a) * R), y = Math.floor(cy + Math.sin(a) * R);
        if (!this.inb(x, y)) continue;
        const t = this.get(x, y);
        if (t === T.ROAD) { if (rng() < 0.5) this.addProp('hedgehog', (x + 0.5) * TILE, (y + 0.5) * TILE, false); continue; }
        if (!this.freeTile(x, y) || this.yardTiles[this.idx(x, y)]) continue;
        this.addProp(Math.abs(Math.cos(a)) < 0.7 ? 'wire_x' : 'wire_y', (x + 0.5) * TILE, (y + 0.5) * TILE, true);
      }
    }
    // Два ряда укреплений у переправы и вдоль окраины деревни.
    for (const [kind, cx, cy] of [['pillbox', rS + 6, 70], ['log_bunker', 78, 50]]) {
      for (let facing = 0; facing < 8; facing++) {
        const angle = facing * Math.PI / 4;
        const tx = Math.round(cx + Math.cos(angle) * 12);
        const ty = Math.round(cy + Math.sin(angle) * 12);
        const sites = [];
        for (let dy = -12; dy <= 12; dy++) for (let dx = -12; dx <= 12; dx++) {
          sites.push([tx + dx, ty + dy, dx * dx + dy * dy]);
        }
        sites.sort((a, b) => a[2] - b[2]);
        for (const [x, y] of sites) {
          if (!this.freeTile(x, y) || this.yardTiles[this.idx(x, y)] || this.propGrid[this.idx(x, y)]) continue;
          this.addFortification(kind, x, y, facing);
          break;
        }
      }
    }
    // пни и камни на открытых местах и опушках
    for (let i = 0; i < 140; i++) {
      const x = Math.floor(rng() * this.W), y = Math.floor(rng() * this.H);
      if (this.freeTile(x, y, [T.GRASS, T.FOREST])) {
        const kind = rng() < 0.6 ? 'stump' : 'rock', px = (x + rng()) * TILE, py = (y + rng()) * TILE;
        this.addProp(kind, px, py, false);
      }
    }
  }

  finishRiverBridge(y) {
    // У обеих полос настила общие торцы за песчаной кромкой.
    const bank = 3.65;
    const left = Math.floor(Math.min(this.riverX(y - 1), this.riverX(y)) - bank);
    const right = Math.ceil(Math.max(this.riverX(y - 1), this.riverX(y)) + bank);
    for (const row of [y - 1, y]) {
      for (let x = left; x < right; x++) this.set(x, row, T.BRIDGE);
      this.set(left - 1, row, T.ROAD);
      this.set(right, row, T.ROAD);
    }
  }

  drawRoad(road) {
    const pts = roundRoad(road);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const steps = Math.ceil(len * 3);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
        for (let oy = -2; oy <= 2; oy++) for (let ox = -2; ox <= 2; ox++) {
          const tx = Math.floor(cx + ox), ty = Math.floor(cy + oy);
          if (!this.inb(tx, ty)) continue;
          const d = Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy);
          if (d > 1.15) continue;
          const cur = this.get(tx, ty);
          if (cur === T.WATER || cur === T.BRIDGE) this.set(tx, ty, T.BRIDGE);
          else if (cur !== T.HOUSE) this.set(tx, ty, T.ROAD);
        }
      }
    }
  }

  yardTile(yard, u, v) {
    return yard.dx ? [yard.x + v * yard.dx, yard.y + u] : [yard.x + u, yard.y + v * yard.dy];
  }

  placeVillage(cx, cy, radius, count) {
    const candidates = [];
    for (let y = Math.floor(cy - radius); y <= cy + radius; y++) {
      for (let x = Math.floor(cx - radius); x <= cx + radius; x++) {
        const distance = Math.hypot(x - cx, y - cy);
        if (distance > radius) continue;
        for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          if (this.get(x - dx, y - dy) !== T.ROAD) continue;
          const yard = { x, y, dx, dy, width: hash2(x, y, this.seed + 11) < 0.35 ? 6 : 5,
            depth: hash2(x, y, this.seed) < 0.5 ? 7 : 8 };
          let frontage = 0, longestFrontage = 0;
          for (let u = 0; u < yard.width; u++) {
            if (this.get(...this.yardTile(yard, u, -1)) === T.ROAD) frontage++;
            else frontage = 0;
            longestFrontage = Math.max(longestFrontage, frontage);
          }
          if (longestFrontage >= 3) candidates.push({ yard, rank: distance - longestFrontage * 1.8 });
        }
      }
    }
    candidates.sort((a, b) => a.rank - b.rank);
    for (const { yard } of candidates) {
      if (!this.canPlaceYard(yard)) continue;
      this.buildYard(yard);
      if (--count === 0) break;
    }
  }

  canPlaceYard(yard) {
    const [exitX, exitY] = this.yardTile(yard, 0, yard.depth);
    if (!this.passable(exitX, exitY, 'inf')) return false;
    for (let v = -1; v <= yard.depth; v++) for (let u = -1; u <= yard.width; u++) {
      const [x, y] = this.yardTile(yard, u, v);
      if (!this.inb(x, y) || this.yardTiles[this.idx(x, y)]) return false;
      if (u < 0 || u === yard.width || v < 0 || v === yard.depth) continue;
      const t = this.get(x, y);
      if (t !== T.GRASS && t !== T.FIELD && t !== T.FOREST) return false;
    }
    return true;
  }

  buildYard(yard) {
    const { width, depth, dx } = yard;
    this.yards.push(yard);
    this.yardTiles[this.idx(...this.yardTile(yard, 0, depth))] = 1;
    for (let v = 0; v < depth; v++) for (let u = 0; u < width; u++) {
      const [x, y] = this.yardTile(yard, u, v);
      const garden = v >= depth - 3 && u > 0;
      this.yardTiles[this.idx(x, y)] = 1;
      this.set(x, y, garden ? T.FIELD : T.GRASS);
      this.fieldDir[this.idx(x, y)] = dx ? 1 : 0;
      this.fieldVar[this.idx(x, y)] = garden ? 4 : 0;
      if (this.terrPre) this.terrPre[this.idx(x, y)] = this.get(x, y);
    }
    const form = hash2(yard.x, yard.y, this.seed + 57);
    const style = form < 0.13 ? 'barrack' : form < 0.29 ? 'tall_izba' : 'izba';
    const houseWidth = style === 'barrack' ? 4 : hash2(yard.x, yard.y, this.seed + 4) < 0.3 ? 2 : 3;
    const front = this.yardTile(yard, width - houseWidth, 1), back = this.yardTile(yard, width - 1, 2);
    this.addHouse(Math.min(front[0], back[0]), Math.min(front[1], back[1]), dx ? 2 : houseWidth, dx ? houseWidth : 2, style);
    for (const [u, v, bush] of [[1, 0, true], [width - 2, 0, true], [1, 2, false]]) {
      const [x, y] = this.yardTile(yard, u, v);
      this.yardPlants.push({ x, y, bush });
    }
    if (hash2(yard.x, yard.y, this.seed + 41) < 0.55) {
      const [x, y] = this.yardTile(yard, width - 2, 3);
      this.addProp('woodpile', (x + 0.5) * TILE, (y + 0.5) * TILE, true);
    }
    if (style !== 'barrack' && form > 0.38) {
      const [x, y] = this.yardTile(yard, width - 3, depth - 4);
      this.addProp('shed', (x + 0.5) * TILE, (y + 0.5) * TILE, false);
    }
    const fenceStyles = ['painted', 'whitewashed', 'picket', 'board', 'weathered', 'rail', 'wattle', 'stone', 'brick'];
    const fenceStyle = fenceStyles[Math.floor(hash2(yard.x, yard.y, this.seed + 139) * fenceStyles.length)];
    const fence = (u, v, sideU, sideV) => {
      const [x, y] = this.yardTile(yard, u, v);
      const [nx, ny] = this.yardTile(yard, u + sideU, v + sideV);
      const section = this.addProp(nx === x ? 'fence_x' : 'fence_y', (x + nx + 1) * TILE / 2, (y + ny + 1) * TILE / 2, true);
      section.fenceStyle = fenceStyle;
    };
    for (let v = 0; v < depth; v++) {
      fence(0, v, -1, 0);
      fence(width - 1, v, 1, 0);
    }
    // В передней и задней ограде по калитке, сбоку от дома.
    for (let u = 1; u < width; u++) {
      fence(u, 0, 0, -1);
      fence(u, depth - 1, 0, 1);
    }
  }

  placeVillageFields() {
    const planted = new Set();
    for (const yard of this.yards) {
      const cells = [];
      for (let v = yard.depth + 1; v <= yard.depth + 4; v++) for (let u = 1; u < yard.width; u++) {
        cells.push(this.yardTile(yard, u, v));
      }
      if (cells.some(([x, y]) => !this.inb(x, y) || this.yardTiles[this.idx(x, y)] ||
        planted.has(this.idx(x, y)) || ![T.GRASS, T.FIELD].includes(this.get(x, y)))) continue;
      for (const [x, y] of cells) {
        const i = this.idx(x, y);
        planted.add(i);
        this.set(x, y, T.FIELD);
        this.fieldDir[i] = yard.dx ? 1 : 0;
        this.fieldVar[i] = 4;
        if (this.terrPre) this.terrPre[i] = T.FIELD;
      }
    }
  }

  addFortification(kind, x, y, facing) {
    if (!this.freeTile(x, y)) return false;
    const concrete = kind === 'pillbox';
    const hp = concrete ? 1100 : 700;
    this.addBuilding({ kind, x, y, w: 1, h: 1, facing, hp,
      name: concrete ? 'ДОТ' : 'ДЗОТ', capacity: concrete ? 4 : 3 });
    return true;
  }

  addHouse(x, y, w, h, style = 'izba') {
    const hp = 260 + w * h * 30;
    const palette = ['#766a60', '#7c6751', '#797d76', '#8d7964', '#625a4f', '#805f4b'];
    const name = style === 'barrack' ? 'Барак' : style === 'tall_izba' ? 'Двухэтажная изба' : 'Изба';
    this.addBuilding({ x, y, w, h, hp, name, style, capacity: 6,
      roof: palette[Math.floor(this.rng() * palette.length)], ridgeH: w >= h });
  }

  addBuilding(b) {
    const { x, y, w, h, hp } = b;
    const id = this.buildings.length;
    const building = { ...b, id, maxHp: hp, destroyed: false };
    this.bindCombatTarget(building);
    this.buildings.push(building);
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) {
      this.set(xx, yy, T.HOUSE);
      this.bld[this.idx(xx, yy)] = id;
    }
  }

  bindCombatTarget(building) {
    const { x, y, w, h } = building;
    const target = building.combatTarget ??= {};
    Object.defineProperties(target, Object.getOwnPropertyDescriptors({
      building, cls: 'building', x: (x + w / 2) * TILE, y: (y + h / 2) * TILE,
      get side() { return building.passengers?.[0]?.side; },
      get deployed() { return !building.destroyed && !!this.side; },
      get alive() { return this.deployed; },
    }));
  }

  placeHouses(cx, cy, radius, count, sizes) {
    const rng = this.rng;
    let placed = 0;
    for (let attempt = 0; attempt < count * 40 && placed < count; attempt++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * radius;
      const x = Math.floor(cx + Math.cos(a) * r), y = Math.floor(cy + Math.sin(a) * r);
      const w = sizes[Math.floor(rng() * sizes.length)], h = 2;
      const rot = rng() < 0.5;
      const bw = rot ? h : w, bh = rot ? w : h;
      if (!this.canBuild(x, y, bw, bh)) continue;
      // рядом должна быть дорога
      let nearRoad = false;
      for (let yy = y - 3; yy < y + bh + 3 && !nearRoad; yy++)
        for (let xx = x - 3; xx < x + bw + 3; xx++) if (this.get(xx, yy) === T.ROAD) { nearRoad = true; break; }
      if (!nearRoad && rng() < 0.75) continue;
      this.addHouse(x, y, bw, bh);
      placed++;
    }
  }
  canBuild(x, y, w, h) {
    for (let yy = y - 1; yy < y + h + 1; yy++) for (let xx = x - 1; xx < x + w + 1; xx++) {
      if (!this.inb(xx, yy)) return false;
      const t = this.get(xx, yy);
      const inner = xx >= x && yy >= y && xx < x + w && yy < y + h;
      if (inner && !(t === T.GRASS || t === T.FIELD || t === T.FOREST)) return false;
      if (!inner && (t === T.HOUSE || t === T.WATER || t === T.BRIDGE)) return false;
    }
    return true;
  }

  sandbagArc(cx, cy, r, a0, a1) {
    for (let a = a0; a <= a1; a += 0.12) {
      const x = Math.floor(cx + Math.cos(a) * r), y = Math.floor(cy + Math.sin(a) * r);
      if (this.inb(x, y) && this.passable(x, y, 'inf') && this.get(x, y) !== T.BRIDGE) this.deco[this.idx(x, y)] = 1;
    }
  }

  // ближайшая проходимая клетка
  nearestPassable(tx, ty, cls, maxR = 12, accept = () => true) {
    tx = Math.max(0, Math.min(this.W - 1, tx)); ty = Math.max(0, Math.min(this.H - 1, ty));
    if (this.passable(tx, ty, cls) && accept(tx, ty)) return [tx, ty];
    for (let r = 1; r <= maxR; r++) {
      let best = null, bd = 1e9;
      for (let y = ty - r; y <= ty + r; y++) for (let x = tx - r; x <= tx + r; x++) {
        if (Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r) continue;
        if (this.passable(x, y, cls) && accept(x, y)) {
          const d = (x - tx) ** 2 + (y - ty) ** 2;
          if (d < bd) { bd = d; best = [x, y]; }
        }
      }
      if (best) return best;
    }
    return null;
  }

  infantrySpawnTile(tx, ty, occupied) {
    // Учитываем проходы между клетками, чтобы замкнутые дворы не были точками высадки.
    if (!this.infantrySpawnArea) {
      const areas = new Uint32Array(this.W * this.H);
      let largest = 0, largestSize = 0, area = 0;
      const directions = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
        const start = this.idx(x, y);
        if (areas[start] || !this.passable(x, y, 'inf')) continue;
        areas[start] = ++area;
        const queue = [start];
        for (let i = 0; i < queue.length; i++) {
          const cx = queue[i] % this.W, cy = Math.floor(queue[i] / this.W);
          for (const [dx, dy] of directions) {
            const nx = cx + dx, ny = cy + dy, next = this.idx(nx, ny);
            if (!this.passable(nx, ny, 'inf') || areas[next] || this.fenceBetween(cx, cy, nx, ny)) continue;
            areas[next] = area;
            queue.push(next);
          }
        }
        if (queue.length > largestSize) {
          largest = area;
          largestSize = queue.length;
        }
      }
      this.infantrySpawnArea = areas.map(id => Number(id !== 0 && id === largest));
    }
    const open = (x, y) => this.infantrySpawnArea[this.idx(x, y)];
    return this.nearestPassable(tx, ty, 'inf', 10, (x, y) => open(x, y) && !occupied.has(this.idx(x, y))) ||
           this.nearestPassable(tx, ty, 'inf', Math.max(this.W, this.H), open);
  }

  buildingAt(px, py) {
    const x = Math.floor(px / TILE), y = Math.floor(py / TILE);
    return this.inb(x, y) ? this.buildings[this.bld[this.idx(x, y)]] : undefined;
  }

  damageBuilding(id, dmg) {
    const b = this.buildings[id];
    if (!b || b.destroyed) return false;
    b.hp = Math.max(0, b.hp - dmg);
    if (b.hp <= 0) {
      b.destroyed = true;
      for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) {
        this.set(xx, yy, T.RUBBLE); this.bld[this.idx(xx, yy)] = -1;
      }
      evacuate(b, true);
      this.dirtyRects.push([b.x - 1, b.y - 1, b.w + 2, b.h + 2]);
      return true;
    }
    return false;
  }
}

// World-space openings shared by the façade renderer and garrison weapons.
function buildingOpenings(b) {
  if (b.kind) {
    const angle = b.facing * Math.PI / 4;
    const nx = Math.cos(angle), ny = Math.sin(angle);
    return [{ x: (b.x + b.w / 2) * TILE + nx * 9.24,
      y: (b.y + b.h / 2) * TILE + ny * 9.24, nx, ny,
      bottom: 4.8, height: b.kind === 'log_bunker' ? 0.9 : 2.9 }];
  }
  const x0 = b.x * TILE + 2, x1 = (b.x + b.w) * TILE - 2;
  const y0 = b.y * TILE + 2, y1 = (b.y + b.h) * TILE - 2;
  const openings = [{ x: x1 - 7, y: y1, nx: 0, ny: 1, bottom: 0, height: 11, door: true }];
  const spacing = b.style === 'barrack' ? 12 : 15;
  for (const bottom of b.style === 'tall_izba' ? [6, 21] : [6]) {
    for (const [x, y, nx, ny, length, reserve] of [
      [x0, y1, 0, 1, x1 - x0, 13], [x1, y0, 1, 0, y1 - y0, 0],
      [x0, y0, 0, -1, x1 - x0, 0], [x0, y0, -1, 0, y1 - y0, 0],
    ]) {
      const count = Math.max(0, Math.floor((length - reserve - 5) / spacing));
      for (let i = 1; i <= count; i++) {
        const offset = i * (length - reserve) / (count + 1);
        openings.push({ x: x + Math.abs(ny) * offset, y: y + Math.abs(nx) * offset, nx, ny, bottom, height: 7 });
      }
    }
  }
  return openings;
}
