'use strict';
// ============================================================
//  Движок: поиск пути, обзор, юниты, бой, снаряды
// ============================================================

const G = {
  map: null, units: [], projectiles: [], particles: [], wrecks: [], floats: [],
  time: 0, speed: 1, paused: false, nextId: 1,
  sides: { player: { faction: 'ussr' }, enemy: { faction: 'ger' } },
  vis: {}, visGen: { player: 0, enemy: 0 }, explored: null,
  selection: new Set(), stats: { player: { kills: 0, lost: 0 }, enemy: { kills: 0, lost: 0 } },
  over: false,
};

function rand(a, b) { return a + Math.random() * (b - a); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function normAng(a) { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) / 0.75; }
function other(side) { return side === 'player' ? 'enemy' : 'player'; }

// ------------------------------------------------------------
//  Поиск пути A*
// ------------------------------------------------------------
const PF = {
  init(map) {
    const N = map.W * map.H;
    this.map = map; this.N = N;
    this.g = new Float32Array(N); this.parent = new Int32Array(N);
    this.seen = new Uint32Array(N); this.closed = new Uint32Array(N); this.stamp = 0;
    this.heap = new Int32Array(N * 4); this.heapF = new Float32Array(N * 4); this.hn = 0;
    this.nearObs = new Uint8Array(N);
    this.rebuildObs();
  },
  rebuildObs() {
    const m = this.map;
    this.nearObs.fill(0);
    for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
      let n = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const t = m.get(x + ox, y + oy);
        if (t === T.HOUSE || t === T.WATER) n++;
      }
      this.nearObs[m.idx(x, y)] = n > 0 && m.get(x, y) !== T.BRIDGE ? 1 : 0;
    }
  },
  push(n, f) {
    let i = this.hn++;
    const h = this.heap, hf = this.heapF;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hf[p] <= f) break;
      h[i] = h[p]; hf[i] = hf[p]; i = p;
    }
    h[i] = n; hf[i] = f;
  },
  pop() {
    const h = this.heap, hf = this.heapF;
    const top = h[0];
    const n = h[--this.hn], f = hf[this.hn];
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c >= this.hn) break;
      if (c + 1 < this.hn && hf[c + 1] < hf[c]) c++;
      if (hf[c] >= f) break;
      h[i] = h[c]; hf[i] = hf[c]; i = c;
    }
    h[i] = n; hf[i] = f;
    return top;
  },
  find(sx, sy, tx, ty, cls) {
    const m = this.map, W = m.W;
    const veh = cls !== 'inf';
    const tgt = m.nearestPassable(tx, ty, cls, 20);
    if (!tgt) return null;
    [tx, ty] = tgt;
    if (!m.passable(sx, sy, cls)) {
      const s = m.nearestPassable(sx, sy, cls, 4);
      if (!s) return null;
      [sx, sy] = s;
    }
    const st = ++this.stamp;
    this.hn = 0;
    const s = sy * W + sx, t = ty * W + tx;
    const hW = veh ? 0.7 : 0.95;
    const heur = (x, y) => {
      const dx = Math.abs(x - tx), dy = Math.abs(y - ty);
      return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * hW;
    };
    this.g[s] = 0; this.seen[s] = st; this.parent[s] = -1;
    this.push(s, heur(sx, sy));
    let best = s, bestH = heur(sx, sy), iter = 0;
    const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
    while (this.hn > 0) {
      const cur = this.pop();
      if (this.closed[cur] === st) continue;
      this.closed[cur] = st;
      if (cur === t) { best = t; break; }
      if (++iter > 30000) break;
      const cx = cur % W, cy = (cur / W) | 0;
      const hc = heur(cx, cy);
      if (hc < bestH) { bestH = hc; best = cur; }
      for (let k = 0; k < 8; k++) {
        const nx = cx + DX[k], ny = cy + DY[k];
        if (nx < 0 || ny < 0 || nx >= W || ny >= m.H) continue;
        const n = ny * W + nx;
        const c = m.cost(nx, ny, cls);
        if (!c) continue;
        if (!veh && (m.wireT[n] || !m.infStepOK(cx, cy, nx, ny))) continue;
        if (k >= 4) {
          if (!m.cost(nx, cy, cls) || !m.cost(cx, ny, cls)) continue;
        }
        const extra = (veh && this.nearObs[n] ? 1.0 : 0) + (this.penal && this.penal.has(n) ? 6 : 0);
        const ng = this.g[cur] + (k >= 4 ? 1.4142 : 1) * (c + extra);
        if (this.seen[n] !== st || ng < this.g[n]) {
          this.seen[n] = st; this.g[n] = ng; this.parent[n] = cur;
          this.push(n, ng + heur(nx, ny));
        }
      }
    }
    // восстановление
    const tiles = [];
    let c = best;
    while (c !== -1 && tiles.length < 4000) { tiles.push(c); c = this.parent[c]; if (c === s) { tiles.push(s); break; } }
    tiles.reverse();
    return this.smooth(tiles, cls);
  },
  lineOK(a, b, cls) {
    const m = this.map, W = m.W;
    const ax = a % W + 0.5, ay = ((a / W) | 0) + 0.5, bx = b % W + 0.5, by = ((b / W) | 0) + 0.5;
    const costs = m.costCls(cls);
    const maxC = Math.max(costs[m.terr[a]], costs[m.terr[b]]) + 0.05;
    const len = Math.hypot(bx - ax, by - ay);
    const steps = Math.ceil(len * 3);
    const nx = -(by - ay) / (len || 1), ny = (bx - ax) / (len || 1);
    const off = cls === 'inf' ? 0.2 : 0.42;
    const veh = cls !== 'inf';
    const obsEnds = this.nearObs[a] || this.nearObs[b];
    if (!veh) {
      for (const o of [-off, 0, off]) {
        if (!m.infantryLineOK((ax + nx * o) * TILE, (ay + ny * o) * TILE,
          (bx + nx * o) * TILE, (by + ny * o) * TILE)) return false;
      }
    }
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = ax + (bx - ax) * t, py = ay + (by - ay) * t;
      for (const o of [-off, 0, off]) {
        const qx = Math.floor(px + nx * o), qy = Math.floor(py + ny * o);
        if (!m.inb(qx, qy)) return false;
        const qi = qy * W + qx;
        const c = m.cost(qx, qy, cls);
        if (!c || c > maxC) return false;
        if (veh && !obsEnds && this.nearObs[qi] && o === 0) return false;
      }
    }
    return true;
  },
  smooth(tiles, cls) {
    const W = this.map.W;
    if (tiles.length === 0) return [];
    const out = [];
    let i = 0;
    while (i < tiles.length - 1) {
      let j = Math.min(tiles.length - 1, i + 30);
      while (j > i + 1 && !this.lineOK(tiles[i], tiles[j], cls)) j--;
      out.push(tiles[j]);
      i = j;
    }
    return out.map(n => ({ x: (n % W + 0.5) * TILE, y: (((n / W) | 0) + 0.5) * TILE }));
  },
};

// ------------------------------------------------------------
//  Обзор / туман войны
// ------------------------------------------------------------
const VIS = {
  R: 16,
  init(map) {
    const N = map.W * map.H;
    G.vis.player = new Uint32Array(N); G.vis.enemy = new Uint32Array(N);
    G.explored = new Uint8Array(N);
    const offs = [];
    const R = this.R;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const d2 = dx * dx + dy * dy;
      if (d2 > R * R) continue;
      const ray = [];
      const n = Math.max(Math.abs(dx), Math.abs(dy)) * 2;
      let lx = 0, ly = 0;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const rx = Math.round(dx * t), ry = Math.round(dy * t);
        if ((rx === 0 && ry === 0) || (rx === dx && ry === dy)) continue;
        if (rx === lx && ry === ly) continue;
        lx = rx; ly = ry;
        ray.push(rx, ry);
      }
      offs.push({ dx, dy, d2, ray });
    }
    offs.sort((a, b) => a.d2 - b.d2);
    this.offs = offs;
  },
  compute(side) {
    const m = G.map, W = m.W, H = m.H;
    const gen = ++G.visGen[side];
    const vis = G.vis[side];
    const isPlayer = side === 'player';
    for (const u of G.units) {
      if ((!u.deployed && !u.garrisoned) || u.side !== side) continue;
      const ux = Math.floor(u.x / TILE), uy = Math.floor(u.y / TILE);
      const bonus = m.highGround[m.idx(ux, uy)] ? 3 : 0;
      const r = (u.vision + bonus) * (u.cls === 'inf' && u.suppression > 50 ? 0.7 : 1);
      const r2 = r * r;
      for (const o of this.offs) {
        if (o.d2 > r2) break;
        const tx = ux + o.dx, ty = uy + o.dy;
        if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
        const ti = ty * W + tx;
        if (vis[ti] === gen) continue;
        let op = 0, blocked = false;
        const ray = o.ray;
        for (let k = 0; k < ray.length; k += 2) {
          const qx = ux + ray[k], qy = uy + ray[k + 1];
          if (u.garrisoned && m.bld[qy * W + qx] === u.inside.id) continue;
          op += OPACITY[m.terr[qy * W + qx]];
          if (op >= 3) { blocked = true; break; }
        }
        if (!blocked) {
          vis[ti] = gen;
          if (isPlayer) G.explored[ti] = 1;
        }
      }
    }
    // обнаружение юнитов противника
    const obs = G.units.filter(u => (u.deployed || u.garrisoned) && u.side === side);
    for (const e of G.units) {
      if (!e.deployed || e.side === side) continue;
      const ti = Math.floor(e.y / TILE) * W + Math.floor(e.x / TILE);
      let seen = vis[ti] === gen;
      if (seen) {
        const sr = e.stealthRange();
        if (sr) {
          seen = false;
          const lim = sr * TILE;
          for (const o of obs) if (Math.abs(o.x - e.x) < lim && Math.abs(o.y - e.y) < lim && dist(o, e) < lim) { seen = true; break; }
        }
      }
      if (seen) e.lastSeen[side] = G.time;
      e.visibleTo[side] = seen;
    }
  },
  targetVisible(side, target) {
    const b = target.building;
    if (!b) return target.deployed && (target.side === side ||
      (target.visibleTo[side] && this.pxVisible(side, target.x, target.y)));
    for (let y = b.y; y < b.y + b.h; y++) {
      for (let x = b.x; x < b.x + b.w; x++) if (this.tileVisible(side, x, y)) return true;
    }
    return false;
  },
  tileVisible(side, tx, ty) {
    if (!G.map.inb(tx, ty)) return false;
    return G.vis[side][ty * G.map.W + tx] === G.visGen[side];
  },
  pxVisible(side, x, y) { return this.tileVisible(side, Math.floor(x / TILE), Math.floor(y / TILE)); },
};

// ------------------------------------------------------------
//  Юнит
// ------------------------------------------------------------
class Unit {
  constructor(type, side, x, y, angle = 0, faction = G.sides[side].faction) {
    const tpl = unitTemplate(type, faction);
    this.tpl = tpl; this.id = G.nextId++;
    this.type = type; this.faction = faction; this.side = side; this.cls = tpl.cls;
    this.name = tpl.name; this.short = tpl.short;
    this.hp = this.maxHp = tpl.hp;
    this.x = x; this.y = y; this.angle = angle; this.tAngle = angle;
    this.armor = tpl.armor;
    this.size = tpl.size || [8, 8];
    this.radius = this.cls === 'inf' ? 4 : Math.max(this.size[0], this.size[1]) * 0.45;
    this.speed = tpl.speed * TILE;
    this.vision = tpl.vision;
    this.hasTurret = this.cls === 'veh' && !tpl.truck;
    this.weapons = tpl.weaponDefs.map(w => ({ def: w, cd: Math.random() * w.reload, burst: 0, ammo: w.ammo != null ? w.ammo : null, target: null, point: null }));
    this.supply = tpl.supply || 0; this.maxSupply = this.supply;
    this.path = null; this.pathI = 0; this.order = null;
    this.holdFire = false; this.suppression = 0; this.lastFire = -99;
    this.visibleTo = { player: side === 'player', enemy: side === 'enemy' };
    this.lastSeen = { player: -99, enemy: -99 };
    this.alive = true; this.inside = null; this.passengers = []; this.moving = false; this.ai = null;
    this.scanT = Math.random() * 0.4; this.stuckT = 0; this.stuckRef = { x, y }; this.repathN = 0;
    this.trackD = 0; this.kills = 0; this.group = 0; this.lastHitT = -99; this.lastAttacker = null;
    this.anim = Math.random() * 10; this.curSpd = 0;
    this.proneT = 0; this.crawl = false; this.brainT = Math.random() * 0.5; this.coverCD = 0;
    this.avoidSide = Math.random() < 0.5 ? 1 : -1; this.waitT = 0; this.dodge = null;   // обход соседей
    this.walkD = Math.random() * 20; this.throwT = 0; this.lookT = 2 + Math.random() * 6;
    this.stance = null;   // приказ игрока: 'prone' — лежать (и ползти), 'stand' — не залегать самим; null — по обстановке
  }
  // лежит: по приказу, подавлен, ползёт или залёг в бою (стоя на месте)
  isProne() {
    if (this.cls !== 'inf') return false;
    if (this.stance === 'prone') return true;
    if (this.suppression > 50 || this.crawl) return true;   // прижатый огнём лежит при любом приказе
    return this.stance !== 'stand' && this.proneT > 0 && !this.moving;
  }
  orderFace(x, y) {
    this.order = { type: 'face', a: Math.atan2(y - this.y, x - this.x) };
    this.path = null;
  }

  muzzleZ() {
    if (this.cls === 'inf') return this.isProne() ? 1.5 : 6.5;
    const sp = typeof ASSETS !== 'undefined' && ASSETS.units && ASSETS.units[this.faction + '_' + this.type];
    if (sp && sp.mz) return sp.mz;
    if (this.cls === 'gun') return this.type === 'howitzer' ? 8 : 6;
    return { light: 9, medium: 11, heavy: 13 }[this.type] || 8;
  }
  get garrisoned() { return this.alive && this.inside != null && this.inside.cls == null; }
  get deployed() { return this.alive && !this.inside; }
  get crewCapacity() { return this.cls === 'gun' ? this.tpl.crewCapacity ?? 3 : 0; }
  get needsCrew() { return this.crewCapacity > 0 && this.side === 'player' && !this.passengers.length; }
  get crewEfficiency() {
    if (!this.crewCapacity || this.side !== 'player') return 1;
    if (this.crewCapacity === 2) return this.passengers.length / 2;
    return [0, 0.35, 0.7, 1][this.passengers.length];
  }
  get setupRemaining() { return Math.max(0, (this.readyToFireAt || 0) - G.time); }
  get tileX() { return Math.floor(this.x / TILE); }
  get tileY() { return Math.floor(this.y / TILE); }
  get isTank() { return this.hasTurret; }
  get trackedTank() { return this.isTank && !this.tpl.wheeled && !this.tpl.halftrack; }
  mainWeapon() { return this.weapons[0]; }
  maxRange() { let r = 0; for (const w of this.weapons) if (this.canUse(w)) r = Math.max(r, w.def.range); return r * TILE; }
  canUse(w) {
    return (!this.garrisoned || w.def.type === 'bullet' || w.def.fireFromBuilding) && (w.ammo === null || w.ammo > 0);
  }

  terrainHere() { return G.map.get(this.tileX, this.tileY); }
  inCover() {
    const m = G.map, tx = this.tileX, ty = this.tileY;
    const t = m.get(tx, ty);
    const trench = m.trenches?.[m.idx(tx, ty)];
    if (this.deployed && this.cls === 'inf' && !this.moving && trench?.occupant === this.id) return true;
    if (t === T.FOREST || t === T.RUBBLE) return true;
    if (typeof R !== 'undefined' && R.inCrater && R.inCrater(this.x, this.y)) return true;   // воронка — укрытие
    if (m.deco[m.idx(tx, ty)]) return true;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) if (m.get(tx + ox, ty + oy) === T.HOUSE) return true;
    return false;
  }
  stealthRange() {
    if (G.time - this.lastFire < 2.5) return null;
    if (this.tpl.stealth && !this.moving) return this.tpl.stealth;
    if (this.cls === 'inf' && this.terrainHere() === T.FOREST) return this.moving ? 7 : 5;
    const sc = G.map.scrub && G.map.scrub[this.tileY * G.map.W + this.tileX];
    if (this.cls === 'inf' && sc === 1) return this.moving ? 8 : 5;          // в кустах
    if (this.cls === 'inf' && sc && !this.moving) return 7;                   // залёг в высокой траве / камыше
    return null;
  }

  // ---------- приказы ----------
  setPath(x, y) {
    const m = G.map;
    this.pathWreckRevision = m.wreckRevision;
    const p = PF.find(this.tileX, this.tileY, Math.floor(x / TILE), Math.floor(y / TILE), this.cls);
    this.path = p && p.length ? p : null;
    if (this.path) {
      // точная точка назначения, если она проходима
      const last = this.path[this.path.length - 1];
      if (m.passablePx(x, y, this.cls) && Math.floor(last.x / TILE) === Math.floor(x / TILE) &&
          Math.floor(last.y / TILE) === Math.floor(y / TILE)) { last.x = x; last.y = y; }
    }
    this.pathI = 0; this.stuckT = 0; this.stuckRef = { x: this.x, y: this.y }; this.dodge = null;
    return !!this.path;
  }
  orderMove(x, y, amove = false, deferPath = false) {
    if (this.needsCrew) return;
    this.order = { type: amove ? 'amove' : 'move', x, y };
    for (const w of this.weapons) { w.target = null; w.point = null; }
    this.repathN = 0;
    if (deferPath) {
      this.path = null;
      this.dodge = null;
      groupPaths.set(this, this.order);
    } else {
      this.setPath(x, y);
    }
  }
  orderDig(x, y) {
    this.stop();
    this.order = { type: 'dig', x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, tx: x, ty: y, remaining: 12 };
    if ((this.tileX !== x || this.tileY !== y) && !this.setPath(this.order.x, this.order.y)) this.stop();
  }
  digStep(dt) {
    const o = this.order, m = G.map;
    if (!m.canDig(o.tx, o.ty)) { this.stop(); return; }
    if (this.tileX !== o.tx || this.tileY !== o.ty) {
      if (!this.path) this.stop();
      return;
    }
    this.path = null;
    this.moving = false;
    const i = m.idx(o.tx, o.ty);
    const trenches = m.trenches ??= {};
    if (!trenches[i]) {
      o.remaining -= dt;
      if (o.remaining > 0) return;
      trenches[i] = { x: o.tx, y: o.ty, angle: this.angle };
    }
    trenches[i].occupant = this.id;
    this.order = null;
  }
  orderBoard(host) {
    if (this.needsCrew) return false;
    const tow = this.tpl.transport && host.cls === 'gun';
    if (!(tow ? canBoard(host, this) : canBoard(this, host))) return false;
    this.stop();
    this.order = { type: 'board', target: host, tow, retry: 0 };
    return true;
  }
  boardStep(dt) {
    const o = this.order, target = o.target;
    const host = o.tow ? this : target, unit = o.tow ? target : this;
    if (!canBoard(unit, host)) { this.stop(); return; }
    const building = host.cls == null;
    if (building ? buildingEntrance(this.tileX, this.tileY, host) : dist(this, target) <= this.radius + target.radius + 9) {
      this.stop();
      unit.stop();
      if (host.tpl?.setupTime && !host.passengers.length) host.readyToFireAt = G.time + host.tpl.setupTime;
      (host.passengers ??= []).push(unit);
      unit.inside = host;
      if (building) {
        unit.x = (host.x + host.w / 2) * TILE;
        unit.y = (host.y + host.h / 2) * TILE;
      }
      unit.visibleTo.player = unit.visibleTo.enemy = false;
      G.selection.delete(unit);
      return;
    }
    o.retry -= dt;
    if (o.retry > 0) return;
    o.retry = 0.8;
    if (building) {
      if (!this.path) {
        const entries = buildingEntrances(host);
        entries.sort(([ax, ay], [bx, by]) => Math.hypot(ax - this.tileX, ay - this.tileY) - Math.hypot(bx - this.tileX, by - this.tileY));
        for (const [x, y] of entries) {
          const path = PF.find(this.tileX, this.tileY, x, y, 'inf');
          const end = path?.[path.length - 1];
          if (end && Math.floor(end.x / TILE) === x && Math.floor(end.y / TILE) === y) {
            this.path = path;
            this.pathWreckRevision = G.map.wreckRevision;
            this.pathI = 0;
            this.stuckT = 0;
            this.stuckRef = { x: this.x, y: this.y };
            this.dodge = null;
            break;
          }
        }
      }
    } else if (!this.path || Math.hypot(target.x - o.x, target.y - o.y) > TILE / 3) {
      o.x = target.x; o.y = target.y;
      this.setPath(target.x, target.y);
    }
  }
  orderService(target) {
    if (!target.deployed || target.side !== this.side || target === this) return false;
    let provider;
    if ((this.type === 'truck' && !target.tpl.truck) || (this.tpl.medic && target.cls === 'inf' && target.hp < target.maxHp)) provider = this;
    else if (this.cls === 'inf' && (target.type === 'truck' || target.tpl.medic)) provider = target;
    if (!provider) return false;
    this.stop();
    this.repathN = 0;
    this.order = { type: 'service', target, provider, repathT: 0, serviceT: 0 };
    return true;
  }
  orderAttack(target) {
    if (this.needsCrew) return;
    this.order = { type: 'attack', target, repathT: 0, lx: target.x, ly: target.y };
    this.path = null;
  }
  orderFireGround(x, y) {
    if (this.needsCrew) return;
    this.order = { type: 'fireground', x, y };
    this.path = null;
  }
  stop() {
    this.order = null; this.path = null; this.moving = false;
    for (const w of this.weapons) { w.target = null; w.point = null; }
  }

  // ---------- обновление ----------
  update(dt) {
    if (this.garrisoned) {
      this.suppression = Math.max(0, this.suppression - 18 * dt);
      this.combat(dt);
      return;
    }
    if (!this.deployed || this.practiceTarget || this.needsCrew) return;
    this.suppression = Math.max(0, this.suppression - 18 * dt);
    if (this.cls === 'inf') {
      if (this.proneT > 0) this.proneT -= dt; this.coverCD -= dt; this.brain(dt);
      if (this.throwT > 0) this.throwT -= dt;
      // без дела солдат не стоит истуканом: время от времени оглядывается
      if (!this.moving && !this.order && !this.path && !this.weapons.some(w => w.target || w.point)) {
        this.lookT -= dt;
        if (this.lookT <= 0) { this.lookT = 3 + Math.random() * 7; this.angle = normAng(this.angle + (Math.random() - 0.5) * 1.4); }
      }
    }
    this.anim += dt;
    const x = this.x, y = this.y, heading = this.angle;
    this.handleOrder(dt);
    if (!this.deployed) return;
    this.moveStep(dt);
    if (this.trackedTank) {
      const mid = heading + normAng(this.angle - heading) / 2;
      const travel = (this.x - x) * Math.cos(mid) + (this.y - y) * Math.sin(mid);
      const turn = normAng(this.angle - heading) * this.size[1] * 0.4;
      this.leftTrackTravel = (this.leftTrackTravel ?? 0) + travel + turn;
      this.rightTrackTravel = (this.rightTrackTravel ?? 0) + travel - turn;
    }
    this.combat(dt);
    if (this.cls === 'veh' && this.hp < this.maxHp * 0.3 && Math.random() < dt * 6) {
      spawnParticle('smoke', this.x + rand(-4, 4), this.y + rand(-4, 4), { size: rand(4, 7), life: rand(1.5, 3), z: 8, vz: 12, vx: 3 });
    }
  }

  handleOrder(dt) {
    const o = this.order;
    if (!o) return;
    if (o.type === 'dig') {
      this.digStep(dt);
    } else if (o.type === 'board') {
      this.boardStep(dt);
    } else if (o.type === 'service') {
      this.serviceStep(dt);
    } else if (o.type === 'attack') {
      const t = o.target;
      if (!t.deployed || t.side === this.side) { this.order = null; this.path = null; return; }
      const visible = VIS.targetVisible(this.side, t);
      if (visible) { o.lx = t.x; o.ly = t.y; }
      const d = Math.hypot(o.lx - this.x, o.ly - this.y);
      const mw = this.bestWeaponFor(t, this.cls !== 'inf');
      if (this.cls === 'inf' && !mw) { this.path = null; return; }
      const range = mw ? mw.def.range * TILE * 0.92 : 3 * TILE;
      if (visible && d <= range && (!mw || !mw.def.minRange || d >= mw.def.minRange * TILE)) {
        this.path = null; // стоим и стреляем
      } else {
        if (!visible && d < TILE * 1.5) { this.order = null; this.path = null; return; }
        o.repathT -= dt;
        if (o.repathT <= 0 || !this.path) {
          o.repathT = 1.5;
          this.setPath(o.lx, o.ly);
        }
      }
    } else if (o.type === 'face') {
      // разворот на месте в сторону точки
      this.path = null; this.moving = false; this.curSpd = 0;
      if (this.cls === 'inf') { this.angle = o.a; this.order = null; return; }
      const diff = normAng(o.a - this.angle);
      const tt = (this.tpl.turn || 1) * dt * (this.cls === 'gun' ? 0.8 * this.crewEfficiency : 1);
      this.angle = normAng(this.angle + clamp(diff, -tt, tt));
      if (!this.hasTurret) this.tAngle = this.angle;
      if (Math.abs(diff) < 0.02) this.order = null;
    } else if (o.type === 'fireground') {
      const w = this.weapons.find(w => w.def.main && this.canUse(w)) || this.weapons[0];
      if (!w) { this.order = null; return; }
      const d = Math.hypot(o.x - this.x, o.y - this.y);
      if (d > w.def.range * TILE * 0.97) {
        if (!this.path) this.setPath(o.x, o.y);
      } else if (w.def.minRange && d < w.def.minRange * TILE) {
        this.order = null; this.path = null;
        if (this.side === 'player') UI.msg(this.name + ': цель слишком близко', 'warn');
      } else {
        this.path = null;
      }
      if (!this.weapons.some(w => w.def.main && this.canUse(w))) { this.order = null; if (this.side === 'player') UI.msg(this.name + ': нет снарядов', 'warn'); }
    }
  }

  onArrive() {
    if (this.order && (this.order.type === 'move' || this.order.type === 'amove')) this.order = null;
    else if (this.order && this.order.type === 'cover') {
      // добежал до укрытия: залечь; атака с ходу продолжится, когда стрелять станет не в кого
      const r = this.order.resume;
      this.proneT = 4;
      this.order = r || null;
      if (r) this.setPath(r.x, r.y);
    }
  }

  // ---------- поведение пехоты в бою (своё и противника) ----------
  brain(dt) {
    this.brainT -= dt;
    if (this.brainT > 0) return;
    this.brainT = 0.45 + Math.random() * 0.3;
    const o = this.order;
    const underFire = G.time - this.lastHitT < 3 || this.suppression > 20;
    if (underFire) this.proneT = Math.max(this.proneT, 3);
    if (o && (o.type === 'move' || o.type === 'attack' || o.type === 'fireground' || o.type === 'face' || o.type === 'service' || o.type === 'board' || o.type === 'dig')) { this.crawl = false; return; }   // прямой приказ важнее
    // Под огнём на открытом месте — перебежать в ближайшее укрытие
    if (underFire && !this.stance && !this.inCover() && this.coverCD <= 0 && (!o || o.type === 'amove')) {
      const c = this.findCover(3);
      this.coverCD = c ? 9 : 4;
      if (c) { this.order = { type: 'cover', resume: o }; this.setPath(c.x, c.y); }
    }
  }
  findCover(r) {
    const m = G.map, W = m.W;
    let best = null, bs = 1e9;
    const att = this.lastAttacker && VIS.targetVisible(this.side, this.lastAttacker) ? this.lastAttacker : null;
    const dAtt0 = att ? dist(this, att) : 0;
    for (let oy = -r; oy <= r; oy++) for (let ox = -r; ox <= r; ox++) {
      const x = this.tileX + ox, y = this.tileY + oy;
      if (!m.inb(x, y) || !m.passable(x, y, 'inf')) continue;
      const t = m.get(x, y), i = y * W + x;
      const cx = (x + 0.5) * TILE, cy = (y + 0.5) * TILE;
      let q = 0;   // качество укрытия
      if (t === T.FOREST || t === T.RUBBLE || m.deco[i]) q = 3;
      else if (typeof R !== 'undefined' && R.inCrater && R.inCrater(cx, cy)) q = 3;
      else if (m.get(x + 1, y) === T.HOUSE || m.get(x - 1, y) === T.HOUSE || m.get(x, y + 1) === T.HOUSE || m.get(x, y - 1) === T.HOUSE) q = 2.5;
      else if (m.scrub && m.scrub[i] === 1) q = 1.5;
      if (!q) continue;
      let crowd = 0;
      for (const u of G.units) if (u !== this && u.deployed && u.cls === 'inf' && u.tileX === x && u.tileY === y) crowd++;
      if (crowd >= 3) continue;
      let sc = Math.hypot(ox, oy) - q * 1.2 + crowd * 0.8;
      if (att && Math.hypot(cx - att.x, cy - att.y) < dAtt0 - 2 * TILE) sc += 3;   // не бежать навстречу огню
      if (sc < bs) { bs = sc; best = { x: cx + rand(-5, 5), y: cy + rand(-5, 5) }; }
    }
    return best;
  }

  // локальный обход: смотрим вперёд по ходу и выбираем свободное направление, никого не толкая
  avoid(desired, dt) {
    const veh = this.cls !== 'inf';
    const look = veh ? this.radius + 8 + Math.max(6, (this.curSpd || 0) * 0.9) : this.radius * 2 + 8;
    const near = [];
    forNearUnits(this.x, this.y, look + 24, v => {
      if (v === this || !v.alive) return;
      if (veh && v.cls === 'inf' && v.side !== this.side) return;   // вражескую пехоту танк давит
      near.push(v);
    });
    const free = () => { this.waitT = 0; return [desired, 1]; };
    if (!near.length) return free();
    const blockedBy = (a) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      let hit = null, hd = 1e9;
      for (const v of near) {
        const dx = v.x - this.x, dy = v.y - this.y;
        const along = dx * ca + dy * sa;
        if (along <= 0 || along > look + v.radius) continue;
        const rr = this.radius + v.radius + (veh || v.cls !== 'inf' ? 3 : 1.5);
        if (Math.abs(-dx * sa + dy * ca) < rr && along < hd) { hd = along; hit = v; }
      }
      return hit;
    };
    const front = blockedBy(desired);
    if (!front) return free();
    const gap = dist(front, this) - this.radius - front.radius;
    // впереди идёт в ту же сторону — пристроиться следом, а не лезть в обход
    if (front.moving && front.path && Math.cos(normAng(front.angle - desired)) > 0.5)
      return [desired, clamp((gap - 2) / 12, 0, 1)];
    // свой стоящий пехотинец отходит в сторону (перед техникой — сразу, перед пехотой — если ждём)
    if (front.cls === 'inf' && front.side === this.side && !front.path && (veh || this.waitT > 0.5)) front.giveWay(this, desired);
    const offs = veh ? [0.35, 0.7, 1.05] : [0.45, 0.9, 1.35, 1.8];
    for (const o of offs) for (const sd of [this.avoidSide, -this.avoidSide]) {
      const a = desired + o * sd;
      if (blockedBy(a)) continue;
      const pr = this.radius + 6;
      const x = this.x + Math.cos(a) * pr, y = this.y + Math.sin(a) * pr;
      if (veh ? !G.map.passablePx(x, y, this.cls) : !G.map.infantryLineOK(this.x, this.y, x, y)) continue;
      this.avoidSide = sd; this.waitT = 0;
      return [a, veh ? 0.6 : 0.85];
    }
    // обойти негде — подождать; застревание само перестроит путь в обход
    this.waitT += dt;
    return [desired, gap > 4 ? 0.3 : 0];
  }
  // пехотинец отходит с дороги
  giveWay(o, a) {
    if (this.dodge || this.path) return;
    const ca = Math.cos(a), sa = Math.sin(a);
    const side = (-(this.x - o.x) * sa + (this.y - o.y) * ca) >= 0 ? 1 : -1;
    const dd = o.radius + this.radius + 7;
    for (const sd of [side, -side]) {
      const tx = this.x - sa * sd * dd + ca * 2, ty = this.y + ca * sd * dd + sa * 2;
      if (G.map.passablePx(tx, ty, 'inf')) { this.dodge = { x: tx, y: ty, t: 3 }; return; }
    }
  }
  dodgeStep(dt) {
    const o = this.dodge, dx = o.x - this.x, dy = o.y - this.y, d = Math.hypot(dx, dy);
    o.t -= dt;
    if (d < 1.5 || o.t <= 0) { this.dodge = null; this.moving = false; return; }
    const a = Math.atan2(dy, dx), st = Math.min(d, this.speed * (this.isProne() ? 0.45 : 1.15) * dt);
    const nx = this.x + Math.cos(a) * st, ny = this.y + Math.sin(a) * st;
    const m = G.map;
    if (m.passablePx(nx, ny, 'inf') && m.infStepOK(this.tileX, this.tileY, Math.floor(nx / TILE), Math.floor(ny / TILE))) {
      this.x = nx; this.y = ny; this.angle = a; this.moving = true; this.walkD = (this.walkD || 0) + st;
    } else { this.dodge = null; this.moving = false; }
  }

  moveStep(dt) {
    if (this.path && this.pathWreckRevision !== G.map.wreckRevision) {
      if (this.pathMayCrossNewWreck()) {
        const end = this.path[this.path.length - 1];
        this.setPath(this.order?.x ?? end.x, this.order?.y ?? end.y);
      }
      this.pathWreckRevision = G.map.wreckRevision;
    }
    if (this.dodge && !this.path) { this.dodgeStep(dt); return; }
    if (!this.path || this.pathI >= this.path.length) { this.moving = false; this.curSpd = 0; return; }
    // пехота в режиме атаки с ходу останавливается при наличии цели
    if (this.order && this.order.type === 'amove' && this.weapons.some(w => w.target && w.target.alive)) {
      this.moving = false; this.curSpd = Math.max(0, (this.curSpd || 0) - (this.tpl.accel || 0.5) * TILE * 2 * dt); return;
    }
    const m = G.map;
    const startX = this.x, startY = this.y;
    const trackedTank = this.trackedTank;
    const wp = this.path[this.pathI];
    const dx = wp.x - this.x, dy = wp.y - this.y;
    const d = Math.hypot(dx, dy);
    const last = this.pathI === this.path.length - 1;
    let arrive = last ? 3 : (trackedTank ? 6 : this.cls === 'inf' ? 7 : 12);
    if (!last && this.cls === 'inf' && d < arrive) {
      const next = this.path[this.pathI + 1];
      if (!m.infantryLineOK(this.x, this.y, next.x, next.y)) arrive = 1;
    }
    if (d < arrive) {
      this.pathI++;
      if (this.pathI >= this.path.length) { this.path = null; this.moving = false; this.curSpd = 0; this.onArrive(); }
      return;
    }
    const c = m.cost(this.tileX, this.tileY, this.cls) || 1;
    let spd = this.speed * this.crewEfficiency / c;
    if (this.cls === 'inf' && (this.suppression > 50 || this.crawl || this.stance === 'prone')) spd *= 0.45;   // ползком
    if (this.cls === 'veh' && this.hp < this.maxHp * 0.3) spd *= 0.6;
    if (this.cls === 'gun' && this.weapons[0] && this.weapons[0].cd > 0 && G.time - this.lastFire < 1) spd = 0;
    let nx = this.x, ny = this.y;
    const [desired, avK] = this.avoid(Math.atan2(dy, dx), dt);
    if (this.cls === 'inf') {
      const diff = normAng(desired - this.angle);
      const turn = (spd < this.speed * 0.5 ? 7 : 12) * dt;
      this.angle = normAng(this.angle + clamp(diff, -turn, turn));
      const accel = this.speed * 4;
      const remaining = last ? Math.max(1, d - arrive) : Infinity;
      const target = Math.min(spd * avK * Math.max(0, Math.cos(diff)), Math.sqrt(2 * accel * remaining));
      this.curSpd += clamp(target - this.curSpd, -accel * 2 * dt, accel * dt);
      const step = Math.min(d, this.curSpd * dt);
      if (Math.abs(diff) < Math.PI / 2) {
        nx += Math.cos(this.angle) * step;
        ny += Math.sin(this.angle) * step;
      }
    } else if (trackedTank) {
      const diff = normAng(desired - this.angle);
      const accel = (this.tpl.accel || 0.5) * TILE;
      const brake = accel * 2.4;
      const speedFraction = Math.min(1, this.curSpd / Math.max(1, spd));
      const pivot = Math.abs(diff) >= 1.05;
      const turn = this.tpl.turn * (1 - 0.65 * speedFraction) * dt;
      if (!pivot || this.curSpd <= 1) this.angle = normAng(this.angle + clamp(diff, -turn, turn));
      let speedLimit = spd * avK * Math.max(0, Math.cos(diff)) ** 3;
      if (pivot) {
        speedLimit = 0;
        this.stuckT = 0;
      }
      const next = this.path[this.pathI + 1];
      const corner = next ? Math.abs(normAng(Math.atan2(next.y - wp.y, next.x - wp.x) - Math.atan2(dy, dx))) : Math.PI;
      const exitSpeed = spd * Math.max(0, Math.cos(corner));
      speedLimit = Math.min(speedLimit, Math.sqrt(exitSpeed ** 2 + 2 * brake * Math.max(1, d - arrive)));
      this.curSpd += clamp(speedLimit - this.curSpd, -brake * dt, accel * dt);
      const travel = pivot && this.curSpd <= 1 ? 0 : Math.min(d, this.curSpd * dt);
      nx += Math.cos(this.angle) * travel;
      ny += Math.sin(this.angle) * travel;
    } else {
      // техника: разгон, торможение перед поворотом и в конце пути, разворот на месте медленный
      const diff = normAng(desired - this.angle);
      const acc = (this.tpl.accel || 0.5) * TILE;
      const cur = this.curSpd || 0;
      // на скорости поворачивает хуже, чем на малом ходу
      const turn = this.tpl.turn * this.crewEfficiency * dt * (1 - 0.35 * Math.min(1, cur / Math.max(1, this.speed)));
      this.angle = normAng(this.angle + clamp(diff, -turn, turn));
      let target = Math.abs(diff) < 1.0 ? spd * avK * Math.max(0.15, Math.cos(diff) ** 2) : 0;
      // дистанция до конца пути — успеть затормозить
      let rem = d;
      for (let i = this.pathI + 1; i < this.path.length && rem < 400; i++) rem += Math.hypot(this.path[i].x - this.path[i - 1].x, this.path[i].y - this.path[i - 1].y);
      target = Math.min(target, Math.sqrt(2 * acc * 1.5 * Math.max(0, rem - 2)) + 4);
      this.curSpd = cur < target ? Math.min(target, cur + acc * dt) : Math.max(target, cur - acc * 2.2 * dt);
      if (Math.abs(diff) >= 1.0) this.stuckT = 0;   // разворот на месте — это не застревание
      const step = Math.min(d, this.curSpd * dt);
      nx += Math.cos(this.angle) * step; ny += Math.sin(this.angle) * step;
    }
    const inf = this.cls === 'inf', ox = Math.floor(this.x / TILE), oy = Math.floor(this.y / TILE);
    const can = (px, py) => {
      const x = Math.floor(px / TILE), y = Math.floor(py / TILE);
      const leavingWreck = x === ox && y === oy && m.wreckTiles[m.idx(ox, oy)];
      return (leavingWreck || m.passable(x, y, this.cls)) && (!inf || m.infStepOK(ox, oy, x, y));
    };
    if (can(nx, ny)) { this.x = nx; this.y = ny; }
    else if (!trackedTank && can(nx, this.y)) { this.x = nx; this.curSpd *= 0.7; }
    else if (!trackedTank && can(this.x, ny)) { this.y = ny; this.curSpd *= 0.7; }
    else this.curSpd = 0;
    if (inf) {
      const moved = Math.hypot(this.x - startX, this.y - startY);
      this.walkD += moved;
      this.moving = moved > 0.001;
    } else this.moving = true;

    // следы гусениц
    if (this.cls === 'veh') {
      if (this.x !== startX || this.y !== startY) {
        // Ignore brief stops during turns and path recalculation.
        if (G.time - (this.lastDriveMotion ?? -Infinity) > 0.45) AUDIO.vehicleStart(this);
        this.lastDriveMotion = G.time;
      }
      this.trackD += Math.hypot(this.x - startX, this.y - startY);
      if (this.trackD >= 4) {
        this.trackD %= 4;
        if (typeof R !== 'undefined') R.decalTrack(this);
      }
      this.crush();
    }
    if (!this.hasTurret) this.tAngle = this.angle;
    if (this.tpl.setupTime && (this.x !== startX || this.y !== startY)) this.readyToFireAt = G.time + this.tpl.setupTime;
    // застревание
    this.stuckT += dt;
    if (this.stuckT > 1.6) {
      const moved = Math.hypot(this.x - this.stuckRef.x, this.y - this.stuckRef.y);
      this.stuckT = 0; this.stuckRef = { x: this.x, y: this.y };
      if (moved < 5) {
        const fin = this.path[this.path.length - 1];
        if (Math.hypot(fin.x - this.x, fin.y - this.y) < TILE * 2.2 || this.repathN > 3) {
          this.path = null; this.moving = false; this.onArrive(); this.repathN = 0;
        } else {
          this.repathN++;
          const fx = fin.x, fy = fin.y;
          PF.penal = unitPenalty(this, fx, fy);
          this.setPath(fx + rand(-6, 6), fy + rand(-6, 6));
          PF.penal = null;
        }
      }
    }
  }

  pathMayCrossNewWreck() {
    const revision = this.pathWreckRevision;
    // Каждому остову соответствует одна ревизия. Если старый сейв
    // не содержит эту связь, проверяем маршрут полным пересчётом.
    if (!Number.isInteger(revision) || revision < 0 ||
        G.wrecks.length !== G.map.wreckRevision || revision > G.wrecks.length) return true;
    for (let i = revision; i < G.wrecks.length; i++) {
      const wreck = G.wrecks[i];
      // Запас учитывает целые клетки, которые блокирует остов, и ширину прохода.
      const reach = 0.4 * Math.hypot(...wreck.size) + 2 * TILE;
      let ax = this.x, ay = this.y;
      for (let j = this.pathI; j < this.path.length; j++) {
        const { x, y } = this.path[j];
        const dx = x - ax, dy = y - ay;
        const length2 = dx * dx + dy * dy;
        const t = length2 ? clamp(((wreck.x - ax) * dx + (wreck.y - ay) * dy) / length2, 0, 1) : 0;
        if (Math.hypot(wreck.x - (ax + dx * t), wreck.y - (ay + dy * t)) <= reach) return true;
        ax = x;
        ay = y;
      }
    }
    return false;
  }

  crush() {
    if (this.curSpd <= 0) return;
    // заборы, стога, телеги, проволока под гусеницами
    const m = G.map;
    if (m.propGrid) {
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const list = m.propGrid[(this.tileY + oy) * m.W + this.tileX + ox];
        if (!list) continue;
        for (const p of list) {
          if (!p.alive || !p.crush || p.broken) continue;
          if (Math.hypot(p.x - this.x, p.y - this.y) > this.radius + 5) continue;
          if (p.k.startsWith('fence')) { p.broken = true; p.k = p.k.replace('fence_', 'fencebr_'); }
          else p.alive = false;
          m.blocksDirty = true;
          for (let i = 0; i < 5; i++) spawnParticle('debris', p.x, p.y, { z: 2, vz: rand(10, 30), size: 1.5, life: 0.8 });
        }
      }
    }
    if (m.blocksDirty) { m.blocksDirty = false; m.rebuildBlocks(); }
    if (typeof R !== 'undefined' && R.flattenVeg) {
      R.flattenVeg(this.x, this.y, this.radius + 3, this.hasTurret ? this.angle : undefined);
    }
    for (const e of G.units) {
      if (!e.alive || e.cls !== 'inf' || e.side === this.side) continue;
      if (Math.abs(e.x - this.x) > 16 || Math.abs(e.y - this.y) > 16) continue;
      if (dist(e, this) < this.radius * 0.9) {
        e.hp = 0; killUnit(e, this, 'crush');
        addFloat(e.x, e.y, 'Раздавлен', '#ff9a6b');
      }
    }
  }

  // ---------- бой ----------
  effectiveness(w, e) {
    const d = w.def;
    if (e.building) return d.type === 'bullet' ? 0.3 : 1;
    if (d.type === 'bullet') {
      if (e.cls === 'inf') return 1;
      if (e.cls === 'gun') return 0.5;
      return d.pen >= Math.min(e.armor.r, e.armor.s) ? 0.35 : 0;
    }
    if (d.type === 'ap') {
      if (e.cls === 'veh') {
        if (d.pen >= e.armor.s * 0.95) return 1.3;
        if (d.pen >= e.armor.r * 0.9) return 0.7;
        return 0.05;
      }
      if (e.cls === 'gun') return 0.9;
      if (d.rocket || d.thrown) return 0;
      return d.softDmg ? 0.55 : 0;
    }
    if (d.type === 'he') return e.cls === 'veh' ? 0.8 : 1;
    if (d.type === 'frag') {
      if (e.cls === 'inf') return (e.inCover() || e.isProne()) ? 1.4 : 0.5;   // гранатой — тех, кого пуля не достаёт
      if (e.cls === 'gun') return 1.1;
      return e.tpl && e.tpl.truck ? 0.6 : 0;
    }
    return 0;
  }
  bestWeaponFor(t, allowThrown = true) {
    let best = null, be = 0;
    for (const w of this.weapons) {
      if ((!allowThrown && w.def.thrown) || !this.canUse(w)) continue;
      const e = this.effectiveness(w, t);
      if (e > be) { be = e; best = w; }
    }
    return best;
  }

  combat(dt) {
    const o = this.order;
    const moveOnly = o && (o.type === 'move' || o.type === 'dig');
    const canFireNow = !(this.cls === 'inf' && this.moving) && !(this.cls === 'gun' && this.moving);
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 0.35 + Math.random() * 0.1;
      this.scanTargets(moveOnly);
    }
    for (const w of this.weapons) {
      if (w.cd > 0) w.cd -= dt * this.crewEfficiency;
      if (o?.type === 'dig') continue;
      const tgt = w.target;
      let px, py;
      if (tgt) {
        if (!tgt.deployed || tgt.side === this.side || !VIS.targetVisible(this.side, tgt)) { w.target = null; continue; }
        px = tgt.x; py = tgt.y;
        const d = Math.hypot(px - this.x, py - this.y);
        if (d > w.def.range * TILE) { w.target = null; continue; }
      } else if (w.point) {
        px = w.point.x; py = w.point.y;
      } else continue;
      if (!this.canUse(w)) { w.target = null; w.point = null; continue; }
      // наводка
      const want = Math.atan2(py - this.y, px - this.x);
      let aligned = true;
      if (this.hasTurret) {
        if (w.def.main || !this.weapons[0].target) {
          const diff = normAng(want - this.tAngle);
          const tt = this.tpl.turretTurn * dt;
          if (w.def.main || !this.weapons[0].target) this.tAngle = normAng(this.tAngle + clamp(diff, -tt, tt));
          aligned = Math.abs(diff) < (w.def.main ? 0.06 : 0.35);
        } else {
          aligned = Math.abs(normAng(want - this.tAngle)) < 0.5;
        }
      } else if (this.cls === 'gun') {
        if (this.moving) continue;
        const diff = normAng(want - this.angle);
        const tt = this.tpl.turn * this.crewEfficiency * dt;
        this.angle = normAng(this.angle + clamp(diff, -tt, tt));
        this.tAngle = this.angle;
        aligned = Math.abs(diff) < 0.08;
      } else if (this.cls === 'inf') {
        if (!canFireNow) continue;
        this.angle = want;
      } else if (this.tpl.truck) continue;
      if (!aligned || w.cd > 0) continue;
      if (this.holdFire && !(o && (o.type === 'attack' || o.type === 'fireground'))) continue;
      if (this.cls === 'inf') this.proneT = Math.max(this.proneT, 3);   // в перестрелке — лёжа
      this.fire(w, tgt, px, py);
    }
  }

  firingOpening(px, py) {
    let nearest = null, best = Infinity;
    for (const opening of buildingOpenings(this.inside)) {
      const dx = px - opening.x, dy = py - opening.y;
      if (dx * opening.nx + dy * opening.ny <= 1) continue;
      const distance = dx * dx + dy * dy;
      if (distance < best) { nearest = opening; best = distance; }
    }
    return nearest;
  }

  scanTargets(moveOnly) {
    const o = this.order;
    const forced = o && o.type === 'attack' ? o.target : null;
    const groundPt = o && o.type === 'fireground' ? o : null;
    if (moveOnly && this.cls !== 'veh') { for (const w of this.weapons) { w.target = null; w.point = null; } return; }
    const enemySide = other(this.side);
    const maxR = this.maxRange();
    const cands = [];
    for (const e of G.units) {
      if (!e.deployed || e.side !== enemySide || !VIS.targetVisible(this.side, e)) continue;
      if (Math.abs(e.x - this.x) > maxR || Math.abs(e.y - this.y) > maxR) continue;
      const d = dist(e, this);
      if (d <= maxR && (!this.garrisoned || this.firingOpening(e.x, e.y))) cands.push([e, d]);
    }
    for (const b of G.map.buildings) {
      const target = b.combatTarget;
      if (!target.deployed || target.side !== enemySide) continue;
      const d = dist(target, this);
      if (d <= maxR && VIS.targetVisible(this.side, target) &&
          (!this.garrisoned || this.firingOpening(target.x, target.y))) cands.push([target, d]);
    }
    for (const w of this.weapons) {
      w.point = null;
      if (!this.canUse(w)) { w.target = null; continue; }
      if (groundPt && w.def.main) {
        const d = Math.hypot(groundPt.x - this.x, groundPt.y - this.y);
        if (d <= w.def.range * TILE) { w.target = null; w.point = { x: groundPt.x, y: groundPt.y }; continue; }
      }
      if (forced?.deployed && forced.side === enemySide && VIS.targetVisible(this.side, forced) && this.effectiveness(w, forced) > 0) {
        const d = dist(forced, this);
        if (d <= w.def.range * TILE && !(w.def.minRange && d < w.def.minRange * TILE)) { w.target = forced; continue; }
      }
      // текущая цель ещё годна?
      if (w.target && w.target.deployed && w.target.side === enemySide && VIS.targetVisible(this.side, w.target) && dist(w.target, this) <= w.def.range * TILE && Math.random() < 0.7) continue;
      let best = null, bs = 1e9;
      for (const [e, d] of cands) {
        if (d > w.def.range * TILE) continue;
        if (w.def.minRange && d < w.def.minRange * TILE) continue;
        const eff = this.effectiveness(w, e);
        if (eff <= 0) continue;
        if (w.def.indirect && e.cls === 'inf') {
          // артиллерия по одиночной пехоте не стреляет
          let n = 0;
          for (const [e2] of cands) if (e2.cls === 'inf' && Math.abs(e2.x - e.x) < 60 && Math.abs(e2.y - e.y) < 60) n++;
          if (n < 3) continue;
        }
        const score = d / TILE - eff * 8 - (e === this.lastAttacker ? 3 : 0);
        if (score < bs) { bs = score; best = e; }
      }
      w.target = best;
    }
  }

  hitChance(w, tgt) {
    const d = w.def;
    const dd = dist(this, tgt) / TILE;
    const baseAccuracy = d.acc + (1 - d.acc) * 0.4;
    let p = baseAccuracy * (1 - 0.3 * dd / d.range);
    if (tgt.cls === 'inf') p *= tgt.isProne() ? 0.55 : 0.75;
    else if (tgt.cls === 'gun') p *= 0.85;
    else p *= tgt.type === 'heavy' ? 1.1 : 1;
    if (tgt.cls === 'inf' && tgt.inCover()) p *= 0.55;
    if (tgt.moving) p *= 0.8;
    if (this.moving) p *= 0.55;
    if (this.suppression > 50) p *= 0.5;
    return clamp(p, 0.03, 0.95);
  }

  fire(w, tgt, px, py) {
    const d = w.def;
    if ((!this.deployed && !this.garrisoned) || this.needsCrew || this.setupRemaining > 0 || !this.canUse(w)) return;
    const opening = this.garrisoned ? this.firingOpening(px, py) : null;
    if (this.garrisoned && !opening) { w.target = null; return; }
    if (w.ammo !== null) w.ammo--;
    if (d.burst) {
      if (w.burst <= 0) w.burst = d.burst;
      w.burst--;
      w.cd = w.burst > 0 ? d.gap : d.reload * rand(0.9, 1.1);
    } else w.cd = d.reload * rand(0.92, 1.08);
    this.lastFire = G.time;
    // точка вылета
    let ang = this.hasTurret ? this.tAngle : this.angle;
    const muzzleLen = this.cls === 'inf' ? 7 : (this.size[0] * (this.hasTurret ? 0.75 : 0.7));
    let mx = this.x + Math.cos(ang) * muzzleLen, my = this.y + Math.sin(ang) * muzzleLen;
    let mz = this.muzzleZ();
    if (opening) {
      mx = opening.x + opening.nx;
      my = opening.y + opening.ny;
      mz = opening.bottom + opening.height / 2;
      ang = Math.atan2(py - my, px - mx);
    }
    if (this.cls === 'gun' && d.type === 'bullet' && d.muzzle) {
      const [forward, side, height] = d.muzzle;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      mx = this.x + ca * forward - sa * side;
      my = this.y + sa * forward + ca * side;
      mz = height;
    }
    if (this.hasTurret && d.type === 'bullet') {
      const sp = typeof ASSETS !== 'undefined' && ASSETS.units && ASSETS.units[this.faction + '_' + this.type];
      const hullMounted = d.mount === 'hull';
      const [ox, oy] = !hullMounted && sp && sp.to || [0, 0];
      const [forward, side, height] = d.muzzle || (hullMounted ? [this.size[0] * 0.5, 0, mz * 0.6] : [muzzleLen * 0.55, 1, mz]);
      if (hullMounted) ang = this.angle;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      mx = this.x + Math.cos(this.angle) * ox - Math.sin(this.angle) * oy + ca * forward - sa * side;
      my = this.y + Math.sin(this.angle) * ox + Math.cos(this.angle) * oy + sa * forward + ca * side;
      mz = height;
      if (!hullMounted) {
        mx -= ca * (this.recoil || 0) * 1.5;
        my -= sa * (this.recoil || 0) * 1.5;
      }
    }
    let fx = mx, fy = my;
    if (!d.thrown) {
      const bullet = d.type === 'bullet';
      const size = bullet ? (this.cls === 'inf' ? 2.1 : 2.8) : (d.rocket ? 4.5 : 7);
      const sp = typeof ASSETS !== 'undefined' && ASSETS.units && ASSETS.units[this.faction + '_' + this.type];
      if (!bullet && sp?.mr && (this.hasTurret || this.cls === 'gun')) {
        const [ox, oy] = this.hasTurret && sp.to || [0, 0];
        const length = sp.mr - (this.recoil || 0) * (this.hasTurret ? 1.5 : 1.2);
        fx = this.x + Math.cos(this.angle) * ox - Math.sin(this.angle) * oy + Math.cos(ang) * length;
        fy = this.y + Math.sin(this.angle) * ox + Math.cos(this.angle) * oy + Math.sin(ang) * length;
      }
      spawnParticle('muzzle', fx, fy, { size, life: bullet ? 0.05 : 0.09, z: mz, angle: ang });
      if (!bullet) {
        for (let i = 0; i < 5; i++) {
          const a = ang + rand(-0.65, 0.65), speed = rand(14, 52);
          spawnParticle('smoke', fx, fy, { size: rand(2.5, 5), life: rand(0.45, 1.1), vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, z: mz, vz: rand(3, 12) });
        }
      }
    }
    if (d.type !== 'bullet') {
      if (this.cls === 'veh' || this.cls === 'gun') this.recoil = 1;
    }
    AUDIO.fire(d.snd, fx, fy, mz);

    if (d.type === 'he') {
      const dd = Math.hypot(px - this.x, py - this.y) / TILE;
      const spread = (0.6 + dd * 0.035) * TILE;
      const tx = px + gauss() * spread, ty = py + gauss() * spread;
      const time = 1.4 + dd * TILE / 420;
      G.projectiles.push({ kind: 'arty', sx: mx, sy: my, x: mx, y: my, tx, ty, t: 0, T: time, h: dd * TILE * 0.3, z0: mz, w: d, owner: this, whistle: false });
      return;
    }
    if (d.type === 'frag') {
      const dd = Math.hypot(px - this.x, py - this.y);
      const sp = (0.25 + dd / TILE * 0.08) * TILE;
      const gx = px + gauss() * sp, gy = py + gauss() * sp;
      this.throwT = 0.7;
      G.projectiles.push({ kind: 'grenade', x: this.x, y: this.y, sx: this.x, sy: this.y, tx: gx, ty: gy, t: 0, T: Math.max(0.5, Math.hypot(gx - this.x, gy - this.y) / d.speed), w: d, owner: this, z0: 4 });
      if (this.side === 'player' && Math.random() < 0.3) addFloat(this.x, this.y, 'Граната!', '#ffd27a');
      return;
    }
    let hit = false, tx = px, ty = py;
    if (tgt) {
      hit = Math.random() < this.hitChance(w, tgt);
      if (!hit) {
        const off = (tgt.cls === 'inf' ? 10 : 18) + Math.random() * 18;
        const a = Math.random() * Math.PI * 2;
        tx += Math.cos(a) * off; ty += Math.sin(a) * off;
        if (d.type === 'ap' && !d.thrown) { tx += Math.cos(ang) * 20; ty += Math.sin(ang) * 20; }
      }
      // подавление
      if (d.type === 'bullet' && tgt.cls === 'inf') tgt.suppression = Math.min(100, tgt.suppression + (d.suppress || 1) * 7);
    }
    const spd = d.type === 'bullet' ? 1300 : (d.speed || 700);
    const len = Math.hypot(tx - mx, ty - my);
    const soft = tgt && tgt.cls === 'inf' && d.type === 'ap' && !d.rocket && !d.thrown && d.softSplash;
    G.projectiles.push({
      kind: d.type === 'bullet' ? 'bullet' : (d.thrown ? 'grenade' : (d.rocket ? 'rocket' : 'shell')),
      x: mx, y: my, sx: mx, sy: my, tx, ty, t: 0, T: Math.max(0.03, len / spd), w: d, owner: this, target: tgt, hit,
      tracer: !d.burst || (d.burst - w.burst - 1) % 3 === 0,
      soft, ox: this.x, oy: this.y, z0: mz, shotDist: dist(this, tgt || { x: px, y: py }),
    });
  }

  transferAmmo(current, capacity, perPack, packCost, maxPacks) {
    if (current === null) return current;
    const needed = Math.ceil((capacity - current) / perPack);
    const packs = Math.min(needed, maxPacks, Math.floor(this.supply / packCost));
    this.supply -= packs * packCost;
    return Math.min(capacity, current + packs * perPack);
  }

  serviceStep(dt) {
    const o = this.order;
    const target = o.target;
    const provider = o.provider;
    const unit = provider === this ? target : this;
    if (!target.deployed || target.side !== this.side || !provider.canService(unit)) {
      this.stop();
      return;
    }
    if (dist(this, target) > this.radius + target.radius + 8) {
      o.repathT -= dt;
      if (o.repathT <= 0) {
        o.repathT = 0.75;
        if (!this.path || Math.hypot(target.x - o.x, target.y - o.y) > TILE / 3) {
          o.x = target.x;
          o.y = target.y;
          this.setPath(o.x, o.y);
        }
      }
      return;
    }
    this.path = null;
    o.serviceT -= dt;
    if (o.serviceT > 0) return;
    o.serviceT = 1;
    provider.serviceUnit(unit);
    if (!provider.canService(unit)) this.stop();
  }

  canService(unit) {
    if (this.tpl.medic) return unit.cls === 'inf' && unit.hp < unit.maxHp && this.supply > 0;
    return (unit.cls !== 'inf' && unit.hp < unit.maxHp && this.supply >= 2) ||
      unit.weapons.some(w => w.ammo !== null && w.ammo < w.def.ammo &&
        this.supply >= (w.def.main || w.def.type === 'bullet' ? 1 : 3));
  }

  serviceUnit(unit) {
    if (this.tpl.medic) {
      const heal = Math.min(10, unit.maxHp - unit.hp, this.supply);
      unit.hp += heal;
      this.supply -= heal;
      return;
    }
    for (const w of unit.weapons) {
      if (w.def.type === 'bullet') w.ammo = this.transferAmmo(w.ammo, w.def.ammo, 20, 1, 1);
      else if (w.def.main) w.ammo = this.transferAmmo(w.ammo, w.def.ammo, 1, 1, 4);
      else w.ammo = this.transferAmmo(w.ammo, w.def.ammo, 1, 3, 1);
    }
    if (unit.cls !== 'inf' && unit.hp < unit.maxHp && this.supply >= 2) {
      unit.hp = Math.min(unit.maxHp, unit.hp + 10);
      this.supply -= 2;
    }
    spawnParticle('spark', unit.x, unit.y, { life: 0.6, color: '#9fe08a', size: 2, z: 6, vz: 20 });
  }
}

// ------------------------------------------------------------
//  Урон
// ------------------------------------------------------------
function buildingEntrance(x, y, b) {
  const map = G.map;
  if (!map.passable(x, y, 'inf')) return false;
  const insideX = clamp(x, b.x, b.x + b.w - 1);
  const insideY = clamp(y, b.y, b.y + b.h - 1);
  return Math.abs(x - insideX) + Math.abs(y - insideY) === 1 && !map.fenceBetween(x, y, insideX, insideY);
}

function buildingEntrances(b) {
  const entries = [];
  for (let y = b.y - 1; y <= b.y + b.h; y++) {
    for (let x = b.x - 1; x <= b.x + b.w; x++) {
      if (buildingEntrance(x, y, b)) entries.push([x, y]);
    }
  }
  return entries;
}

function buildingExitTiles(b) {
  const m = G.map;
  const tiles = buildingEntrances(b);
  const seen = new Set(tiles.map(([x, y]) => m.idx(x, y)));
  let start = 0;
  for (let distance = 0; distance < 3; distance++) {
    const end = tiles.length;
    for (; start < end; start++) {
      const [x, y] = tiles[start];
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        if (!m.passable(nx, ny, 'inf') || m.fenceBetween(x, y, nx, ny)) continue;
        const i = m.idx(nx, ny);
        if (seen.has(i)) continue;
        seen.add(i);
        tiles.push([nx, ny]);
      }
    }
  }
  return tiles;
}

function canBoard(unit, host) {
  if (!unit.deployed || unit === host) return false;
  const riders = host.passengers || [];
  if (host.cls == null) {
    return !host.destroyed && unit.cls === 'inf' && riders.length < host.capacity && riders.every(u => u.side === unit.side);
  }
  if (!host.deployed || host.side !== unit.side) return false;
  if (host.crewCapacity) return unit.cls === 'inf' && riders.length < host.crewCapacity;
  if (!host.tpl.transport) return false;
  if (unit.cls === 'gun') return !riders.some(u => u.cls === 'gun');
  return unit.cls === 'inf' && riders.filter(u => u.cls === 'inf').length < host.tpl.capacity;
}

function evacuate(host, forced = false) {
  const riders = host.passengers;
  if (!riders?.length) return;
  const b = host.cls == null;
  const tx = b ? host.x + Math.floor(host.w / 2) : host.tileX;
  const ty = b ? host.y + Math.floor(host.h / 2) : host.tileY;
  const exits = b && !forced ? buildingExitTiles(host) : null;
  for (const u of [...riders]) {
    const map = G.map;
    const vacant = (x, y) => !G.units.some(v => v.deployed && v.tileX === x && v.tileY === y);
    const p = exits ? exits.find(([x, y]) => vacant(x, y)) :
      map.nearestPassable(tx, ty, u.cls, forced ? Math.max(map.W, map.H) : 5, (x, y) => (b || x !== tx || y !== ty) && vacant(x, y));
    if (!p && !forced) continue;
    riders.splice(riders.indexOf(u), 1);
    u.inside = null;
    const [x, y] = p || [tx, ty];
    u.x = (x + 0.5) * TILE;
    u.y = (y + 0.5) * TILE;
    if (u.tpl.setupTime) u.readyToFireAt = G.time + u.tpl.setupTime;
    u.stop();
  }
  if (host.cls === 'gun' && host.needsCrew) host.stop();
}

function applyDamage(u, dmg, attacker) {
  if (!u.deployed || dmg <= 0) return;
  u.hp -= dmg;
  u.lastHitT = G.time;
  if (attacker && attacker.alive) u.lastAttacker = attacker;
  if (u.side === 'enemy' && typeof AI !== 'undefined') AI.onHit(u, attacker);
  if (u.hp <= 0) killUnit(u, attacker);
}

function killUnit(u, attacker, how) {
  if (!u.alive) return;
  u.alive = false; u.hp = 0;
  for (const rider of u.passengers) { rider.x = u.x; rider.y = u.y; }
  evacuate(u, true);
  G.selection.delete(u);
  G.stats[u.side].lost++;
  if (attacker) { attacker.kills++; G.stats[attacker.side].kills++; }
  if (u.practiceTarget) {
    explosionFX(u.x, u.y, 0.6, false);
    AUDIO.play('explode_small', u.x, u.y);
    return;
  }
  if (u.cls === 'inf') {
    R.decalCorpse(u);
  } else {
    G.wrecks.push({ x: u.x, y: u.y, angle: u.angle, tAngle: u.tAngle, type: u.type, faction: u.faction, size: u.size, burn: u.cls === 'veh' ? rand(45, 75) : 6, cls: u.cls, smokeT: 0 });
    G.map.blockWreck(G.wrecks[G.wrecks.length - 1]);
    explosionFX(u.x, u.y, u.cls === 'veh' ? 1.4 : 0.9, true);
    AUDIO.play('explode', u.x, u.y);
  }
  if (u.side === 'player' && u.cls !== 'inf') UI.msg('Потерян: ' + u.name, 'bad', u.x, u.y);
  if (u.side === 'enemy' && u.cls !== 'inf' && u.visibleTo.player) UI.msg('Уничтожен: ' + u.name, 'good', u.x, u.y);
}

// пуля по пехоте: стоящий в полный рост почти всегда выбывает, залёгший защищён
function infBulletK(u) {
  let k = u.isProne() ? 1.4 : 3.5;
  if (u.inCover()) k *= 0.7;
  return k;
}

function bulletLine(p) {
  const d = p.w, ax = p.sx, ay = p.sy;
  let dx = p.tx - ax, dy = p.ty - ay;
  const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  const reach = L + 4 * TILE;   // пролёт за точку прицеливания
  for (const u of G.units) {
    if (!u.deployed || u.cls !== 'inf' || u === p.target || !p.owner || u.side === p.owner.side) continue;
    const rx = u.x - ax, ry = u.y - ay;
    const along = rx * dx + ry * dy;
    if (along < 8 || along > reach) continue;
    if (Math.abs(rx * dy - ry * dx) > 3.2) continue;
    let ch = u.isProne() ? 0.07 : 0.4;      // залёгший почти неуязвим, стоящий — открыт
    if (u.inCover()) ch *= 0.5;
    if (Math.random() > ch) continue;
    applyDamage(u, d.dmg * rand(0.8, 1.2) * infBulletK(u), p.owner);
    bloodFX(u.x, u.y, ax, ay);
    u.suppression = Math.min(100, u.suppression + 10);
  }
}

// кровь: брызги в сторону полёта пули и пятно на земле
function bloodFX(x, y, fx, fy) {
  const a = Math.atan2(y - fy, x - fx);
  for (let i = 0; i < 6; i++) {
    const b = a + rand(-0.7, 0.7), v = rand(15, 45);
    spawnParticle('spark', x, y, { color: i % 2 ? '#7a0d08' : '#a0140c', size: rand(1, 1.8), life: rand(0.3, 0.6), z: rand(4, 7), vz: rand(5, 30), vx: Math.cos(b) * v, vy: Math.sin(b) * v });
  }
  if (typeof R !== 'undefined' && R.decalBlood) R.decalBlood(x + Math.cos(a) * rand(2, 6), y + Math.sin(a) * rand(2, 6), rand(1.5, 3));
}

function resolveAP(p) {
  const t = p.target, d = p.w;
  if (!t || !t.deployed) return;
  if (t.cls === 'inf') {
    applyDamage(t, d.softDmg || d.dmg * 0.4, p.owner);
    return;
  }
  const a = Math.atan2(p.oy - t.y, p.ox - t.x);
  const rel = Math.abs(normAng(a - t.angle));
  const facet = rel < Math.PI / 4 ? 'f' : rel > Math.PI * 3 / 4 ? 'r' : 's';
  const armor = t.armor[facet] || 0;
  const penEff = d.pen * (1 - 0.2 * (p.shotDist / TILE) / d.range) * rand(0.88, 1.12);
  const vis = t.visibleTo.player || t.side === 'player';
  if (penEff >= armor) {
    const dmg = d.dmg * rand(0.85, 1.15) * (facet === 'r' ? 1.25 : 1);
    applyDamage(t, dmg, p.owner);
    metalImpactFX(p, 1);
    if (vis && armor > 0) addFloat(t.x, t.y, 'Пробитие', '#ff6a4d');
  } else {
    if (penEff > armor * 0.8) applyDamage(t, d.dmg * 0.08, p.owner);
    metalImpactFX(p, 1, true);
    if (vis) addFloat(t.x, t.y, 'Рикошет', '#d8d8d8');
    AUDIO.shellImpact(d.snd, t.x, t.y, true);
  }
}

function explode(x, y, radius, dmg, pen, attacker, big) {
  const m = G.map;
  for (const u of G.units) {
    if (!u.deployed) continue;
    const rr = radius + u.radius;
    if (Math.abs(u.x - x) > rr * 2 || Math.abs(u.y - y) > rr * 2) continue;
    const d = Math.hypot(u.x - x, u.y - y);
    if (u.cls === 'inf' && d < rr * 2) u.suppression = Math.min(100, u.suppression + 70 * (1 - d / (rr * 2)));
    if (d > rr) continue;
    const f = 1 - (d / rr) * 0.75;
    let dmgU = 0;
    if (u.cls === 'inf') dmgU = dmg * f * (u.inCover() ? 0.6 : 1) * (u.isProne() ? 0.75 : 1);
    else if (u.cls === 'gun') dmgU = dmg * f * 0.85;
    else {
      const top = (u.armor.r || 0) * 0.6;
      dmgU = (pen * f > top) ? dmg * f * 0.65 : dmg * f * 0.08;
    }
    applyDamage(u, dmgU, attacker);
  }
  // здания
  const tr = Math.ceil(radius / TILE);
  const tx0 = Math.floor(x / TILE), ty0 = Math.floor(y / TILE);
  const hitB = new Set();
  for (let oy = -tr; oy <= tr; oy++) for (let ox = -tr; ox <= tr; ox++) {
    const tx = tx0 + ox, ty = ty0 + oy;
    if (!m.inb(tx, ty)) continue;
    const b = m.bld[m.idx(tx, ty)];
    if (b >= 0 && !hitB.has(b)) {
      hitB.add(b);
      damageStructure(m.buildings[b], dmg * 0.8);
    }
  }
  explosionFX(x, y, big ? 1.45 : clamp(0.6 + radius / TILE * 0.28, 0.75, 1.25), false);
  R.decalCrater(x, y, radius * (big ? 0.55 : 0.4));
  if (R.flattenVeg) R.flattenVeg(x, y, radius * 0.6);
}

// ------------------------------------------------------------
//  Снаряды
// ------------------------------------------------------------
const TRACE_FADE_TIME = 0.055;
const ROCKET_TRAIL_TIME = 1.05;

function projectileAltitude(p, k) {
  const start = (p.z0 ?? 8) + G.map.heightAt(p.sx, p.sy);
  const end = (p.kind === 'arty' ? 0 : 5) + G.map.heightAt(p.tx, p.ty);
  return start + (end - start) * k + (p.h || 0) * 4 * k * (1 - k);
}

function updateProjectiles(dt) {
  const arr = G.projectiles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    p.t += dt;
    if (p.traceLife !== undefined) {
      p.traceLife -= dt;
      if (p.traceLife <= 0 && (p.kind !== 'rocket' || p.t >= p.T + ROCKET_TRAIL_TIME)) arr.splice(i, 1);
      continue;
    }
    const k = Math.min(1, p.t / p.T);
    p.x = p.sx + (p.tx - p.sx) * k;
    p.y = p.sy + (p.ty - p.sy) * k;
    if (p.kind === 'arty') {
      if (!p.whistle && p.T - p.t < 0.9) { p.whistle = true; AUDIO.play('whistle', p.tx, p.ty); }
    } else if (p.kind === 'grenade') {
      p.z = 4 * 18 * k * (1 - k);
    }
    if (k >= 1) {
      if (p.kind === 'grenade') arr.splice(i, 1);
      else p.traceLife = TRACE_FADE_TIME;
      impact(p);
    }
  }
}

function damageStructure(building, damage) {
  if (G.map.damageBuilding(building.id, damage)) {
    explosionFX(building.combatTarget.x, building.combatTarget.y, 1.2, false);
    PF.rebuildObs();
  }
}

function impact(p) {
  const d = p.w;
  const building = G.map.buildingAt(p.tx, p.ty);
  if (building && p.kind === 'bullet') {
    damageStructure(building, d.dmg * (building.kind === 'pillbox' ? 0.03 : 0.12));
    spawnParticle('dust', p.tx, p.ty, { size: 3, life: 0.28, vz: 12 });
    return;
  }
  if (building && d.type === 'ap' && !p.soft) {
    damageStructure(building, d.dmg * 0.8);
    explosionFX(p.tx, p.ty, 0.65, false);
    AUDIO.shellImpact(d.snd, p.tx, p.ty);
    return;
  }
  if (p.kind === 'arty') {
    explode(p.tx, p.ty, d.splash * TILE, d.dmg, d.pen, p.owner, true);
    AUDIO.play('explode', p.tx, p.ty);
    return;
  }
  if (p.kind === 'bullet') {
    if (p.hit && p.target && p.target.deployed) {
      const t = p.target;
      let dmg = d.dmg * rand(0.8, 1.2);
      if (t.cls === 'inf') dmg *= infBulletK(t);
      if (t.cls === 'gun') dmg *= 0.45;
      if (t.cls === 'veh') { if (d.pen < (t.armor.s || 0)) dmg = 0; else dmg *= 0.5; }
      applyDamage(t, dmg, p.owner);
      if (t.cls === 'inf') bloodFX(t.x, t.y, p.sx, p.sy);
      else metalImpactFX(p, 0.46);
    } else {
      surfaceImpactFX(p.tx, p.ty, 0.42, Math.atan2(p.ty - p.sy, p.tx - p.sx));
    }
    // пуля летит дальше и задевает всех на линии огня: стоящую пехоту очередь косит рядами
    bulletLine(p);
    return;
  }
  if (d.type === 'frag') {   // осколочная граната: взрыв с запалом, осколки по площади
    explode(p.tx, p.ty, d.splash * TILE, d.dmg, d.pen, p.owner, false);
    AUDIO.play('explode_small', p.tx, p.ty);
    return;
  }
  // снаряд / ракета / граната
  if (p.soft) {
    explode(p.tx, p.ty, d.softSplash * TILE, d.softDmg, 10, p.owner, false);
    AUDIO.shellImpact(d.snd, p.tx, p.ty);
    return;
  }
  if (p.hit && p.target && p.target.alive) {
    resolveAP(p);
    if (d.splash) explode(p.tx, p.ty, d.splash * TILE, d.softDmg || 20, 5, p.owner, false);
  } else {
    // промах — разрыв на земле
    if (d.softSplash || d.splash) explode(p.tx, p.ty, (d.softSplash || d.splash) * TILE * 0.8, (d.softDmg || 20) * 0.7, 5, p.owner, false);
    else surfaceImpactFX(p.tx, p.ty, 0.85, Math.atan2(p.ty - p.sy, p.tx - p.sx));
  }
  AUDIO.shellImpact(d.snd, p.tx, p.ty);
}

// ------------------------------------------------------------
//  Частицы и эффекты
// ------------------------------------------------------------
function spawnParticle(type, x, y, o = {}) {
  if (G.particles.length >= 1800) return;
  G.particles.push({ type, x, y, z: o.z || 0, vz: o.vz || 0, vx: o.vx || 0, vy: o.vy || 0, life: o.life || 1, max: o.life || 1, size: o.size || 3, color: o.color, angle: o.angle, rot: Math.random() * 6 });
}

function metalImpactFX(p, scale, ricochet = false) {
  const { tx: x, ty: y } = p;
  const angle = Math.atan2(y - p.sy, x - p.sx) + (ricochet ? Math.PI : 0);
  spawnParticle('flash', x, y, { size: 5 * scale, life: 0.055, z: 5 });
  for (let i = 0; i < 15 * scale; i++) {
    const hot = i < 7 * scale;
    const a = angle + rand(-1.05, 1.05), speed = (hot ? rand(70, 145) : rand(22, 65)) * (0.65 + scale * 0.35);
    spawnParticle(hot ? 'spark' : 'ember', x, y, { size: hot ? rand(0.45, 0.85) : rand(0.9, 1.6), life: hot ? rand(0.11, 0.27) : rand(0.3, 0.58), z: 5, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, vz: rand(15, 70) });
  }
  if (scale >= 1) {
    for (let i = 0; i < 3; i++) {
      const speed = rand(5, 15);
      spawnParticle('smoke', x, y, { size: rand(2.4, 4.1), life: rand(0.45, 0.95), z: rand(5, 9), vx: Math.cos(angle) * speed + rand(-4, 4), vy: Math.sin(angle) * speed + rand(-4, 4), vz: rand(10, 23), color: 'grey' });
    }
  }
}

function surfaceImpactFX(x, y, scale, direction, terrain = G.map.get(Math.floor(x / TILE), Math.floor(y / TILE))) {
  const water = terrain === T.WATER;
  const color = water ? 'mist' : terrain === T.HOUSE || terrain === T.RUBBLE ? 'masonry' : terrain === T.SAND ? 'sand' : 'dust';
  const base = direction ?? rand(0, Math.PI * 2);
  if (water) spawnParticle('ripple', x, y, { size: scale * 15, life: 0.45 + scale * 0.45 });
  for (let jet = 0; jet < 3 * scale; jet++) {
    const a = direction === undefined ? base + jet * 2.4 : base + rand(-0.65, 0.65);
    const speed = rand(17, 40) * scale, vx = Math.cos(a) * speed, vy = Math.sin(a) * speed;
    const colorKey = scale < 0.5 && color === 'dust' ? 'sand' : color;
    spawnParticle('dust', x, y, { size: rand(2.8, 4.6) * Math.max(0.72, scale), life: rand(0.4, 0.8) * (0.75 + scale * 0.35), z: 1, vx, vy, vz: rand(25, 55) * scale, color: colorKey });
    for (let i = 0; i < (water ? 6 : 5); i++) {
      spawnParticle(water ? 'drop' : 'debris', x, y, {
        size: rand(0.7, 1.6) * Math.max(0.65, scale), life: rand(0.35, 0.75), z: 1,
        vx: vx + rand(-25, 25) * scale, vy: vy + rand(-25, 25) * scale,
        vz: rand(33, 100) * (0.55 + scale * 0.45), color: color === 'masonry' ? '#9a8873' : undefined,
      });
    }
  }
}

function explosionFX(x, y, scale, fire) {
  const terrain = G.map.get(Math.floor(x / TILE), Math.floor(y / TILE));
  const water = terrain === T.WATER;
  spawnParticle('flash', x, y, { size: (water ? 9 : 15) * scale, life: 0.12, z: 4 });
  surfaceImpactFX(x, y, scale, undefined, terrain);
  if (water) return;
  for (let i = 0; i < 9 * scale; i++) {
    const angle = rand(0, Math.PI * 2), speed = rand(45, 115) * scale;
    spawnParticle('spark', x, y, { size: rand(0.5, 1.15), life: rand(0.17, 0.43), z: 4, vz: rand(28, 110), vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
  }
  for (let i = 0; i < 6 * scale; i++) {
    const angle = rand(0, Math.PI * 2), speed = rand(25, 75) * scale;
    spawnParticle('ember', x, y, { size: rand(0.9, 1.75), life: rand(0.35, 0.78), z: 4, vz: rand(48, 108) * scale, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed });
  }
  for (let i = 0; i < 10 * scale; i++) {
    const a = (i + Math.random()) / Math.ceil(10 * scale) * Math.PI * 2, v = rand(45, 105) * scale;
    spawnParticle('dust', x, y, { size: rand(4, 7) * scale, life: rand(0.7, 1.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, z: 1, vz: rand(1, 6), color: terrain === T.SAND ? 'sand' : undefined });
  }
  for (let i = 0; i < 6 * scale; i++) {
    spawnParticle('fire', x + rand(-4, 4) * scale, y + rand(-4, 4) * scale, { size: rand(5, 9) * scale, life: rand(0.23, fire ? 0.75 : 0.46), vx: rand(-29, 29) * scale, vy: rand(-29, 29) * scale, z: 3, vz: rand(18, 55) * scale, color: 'blast' });
  }
  for (let i = 0; i < 11 * scale; i++) {
    const soot = fire || i % 3 === 0;
    spawnParticle('smoke', x + rand(-7, 7) * scale, y + rand(-7, 7) * scale, {
      size: (soot ? rand(5, 8) : rand(6, 10)) * scale, life: soot ? rand(1.8, fire ? 4.5 : 3.4) : rand(1.05, 2.45),
      vx: soot ? rand(0, 19) : rand(-20, 23), vy: rand(-15, 11), z: rand(3, 9) * scale,
      vz: (soot ? rand(28, 55) : rand(8, 24)) * scale, color: soot ? 'black' : 'blast',
    });
  }
}
function updateParticles(dt) {
  const arr = G.particles;
  for (let i = arr.length - 1; i >= 0; i--) {
    const p = arr[i];
    p.life -= dt;
    if (p.life <= 0) { arr[i] = arr[arr.length - 1]; arr.pop(); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    const damp = p.type === 'dust' ? 0.98 : 0.96;
    p.vx *= Math.pow(damp, dt * 60); p.vy *= Math.pow(damp, dt * 60);
    p.z += p.vz * dt;
    if (p.type === 'debris' || p.type === 'spark' || p.type === 'ember' || p.type === 'drop') {
      p.vz -= 260 * dt;
      if (p.z < 0) {
        p.z = 0; p.vz = 0; p.vx *= 0.3; p.vy *= 0.3;
        if (p.type === 'drop') p.life = 0;
      }
    }
    else p.vz *= Math.pow(0.97, dt * 60);
    if (p.type === 'smoke') { p.size += dt * 4; p.vz += dt * 2; }
  }
  for (const w of G.wrecks) {
    if (w.burn > 0) {
      w.burn -= dt; w.smokeT -= dt;
      if (w.smokeT <= 0) {
        const hot = w.burn > 20;
        w.smokeT = hot ? 0.09 : 0.25;
        // ветер сносит столб на восток
        spawnParticle('smoke', w.x + rand(-4, 4), w.y + rand(-4, 4), { size: hot ? rand(6, 10) : rand(4, 6), life: hot ? rand(4, 6.5) : rand(2.5, 4), vx: rand(-2, 2) + 7, vy: rand(-2, 2) - 2, z: 9, vz: rand(14, 22), color: hot ? 'black' : 'grey' });
        if (hot) spawnParticle('fire', w.x + rand(-6, 6), w.y + rand(-6, 6), { size: rand(4, 7), life: rand(0.3, 0.6), z: rand(4, 9), vz: rand(10, 20) });
        if (hot && Math.random() < 0.08) spawnParticle('spark', w.x, w.y, { size: 1.2, life: 0.8, z: 10, vz: rand(30, 60), vx: rand(-15, 15), vy: rand(-15, 15) });
      }
    }
  }
  for (let i = G.floats.length - 1; i >= 0; i--) {
    const f = G.floats[i];
    f.life -= dt; f.z += dt * 14;
    if (f.life <= 0) G.floats.splice(i, 1);
  }
}
function addFloat(x, y, text, color) {
  if (G.floats.length > 40) return;
  G.floats.push({ x, y, z: 22, text, color, life: 1.3 });
}

// ------------------------------------------------------------
//  Разделение юнитов (простая физика столкновений)
// ------------------------------------------------------------
// сетка юнитов на шаг: быстрый поиск соседей
const UG = new Map();
function buildUnitGrid() {
  UG.clear();
  for (const u of G.units) {
    if (!u.deployed) continue;
    const k = ((u.x / 48) | 0) * 1000 + ((u.y / 48) | 0);
    let a = UG.get(k); if (!a) UG.set(k, a = []);
    a.push(u);
  }
}
function forNearUnits(x, y, r, cb) {
  const x0 = ((x - r) / 48) | 0, x1 = ((x + r) / 48) | 0, y0 = ((y - r) / 48) | 0, y1 = ((y + r) / 48) | 0;
  for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
    const a = UG.get(gx * 1000 + gy);
    if (a) for (const v of a) cb(v);
  }
}
// клетки под стоящими юнитами — путь в обход них
function unitPenalty(u, fx, fy) {
  const W = G.map.W, set = new Set(), goal = Math.floor(fy / TILE) * W + Math.floor(fx / TILE);
  forNearUnits(u.x, u.y, TILE * 7, v => {
    if (v === u || !v.alive || v.moving) return;
    if (u.cls === 'inf' && v.cls === 'inf') return;
    const r = v.cls === 'inf' ? 0 : 1;
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      const i = (v.tileY + b) * W + v.tileX + a;
      if (i !== goal) set.add(i);
    }
  });
  return set;
}

function separate(dt) {
  const m = G.map;
  for (const u of G.units) {
    if (!u.deployed) continue;
    forNearUnits(u.x, u.y, 40, v => {
      if (v.id <= u.id || !v.deployed) return;
      const uV = u.cls !== 'inf', vV = v.cls !== 'inf';
      if ((uV && !vV && v.side !== u.side) || (vV && !uV && u.side !== v.side)) return;   // танк и вражеская пехота: давит
      const dx = v.x - u.x, dy = v.y - u.y;
      const rr = u.radius + v.radius + (!uV && !vV ? 1.5 : 1);
      const d2 = dx * dx + dy * dy;
      if (d2 >= rr * rr) return;
      const d = Math.sqrt(d2) || 0.01, ov = rr - d;
      let wu, wv, k;
      if (u.practiceTarget || v.practiceTarget) { wu = u.practiceTarget ? 0 : 1; wv = v.practiceTarget ? 0 : 1; k = 0.5; }
      else if (u.moving !== v.moving) { wu = u.moving ? 1 : 0; wv = 1 - wu; k = 0.5; }   // уступает идущий, стоящего не толкаем
      else if (u.moving) { wu = uV === vV ? 0.5 : (uV ? 0 : 1); wv = 1 - wu; k = 0.4; }  // оба идут: пехота сторонится техники
      else { wu = wv = 0.5; k = 0.08; }                                                  // оба стоят: медленно расходятся
      const push = Math.min(ov, 30 * dt * k + ov * k);
      const nx = dx / d, ny = dy / d;
      const ux = u.x - nx * push * wu, uy = u.y - ny * push * wu;
      const vx = v.x + nx * push * wv, vy = v.y + ny * push * wv;
      if (wu && (uV ? m.passablePx(ux, uy, u.cls) : m.infantryLineOK(u.x, u.y, ux, uy))) { u.x = ux; u.y = uy; }
      if (wv && (vV ? m.passablePx(vx, vy, v.cls) : m.infantryLineOK(v.x, v.y, vx, vy))) { v.x = vx; v.y = vy; }
    });
  }
}

// ------------------------------------------------------------
//  Групповые приказы
// ------------------------------------------------------------
function formationTargets(units, x, y) {
  const m = G.map;
  const taken = new Set();
  const res = new Map();
  const tx0 = Math.floor(x / TILE), ty0 = Math.floor(y / TILE);
  const sorted = [...units].sort((a, b) => (b.cls !== 'inf') - (a.cls !== 'inf'));
  // кольца клеток
  const ring = [];
  for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) ring.push([dx, dy, dx * dx + dy * dy]);
  ring.sort((a, b) => a[2] - b[2]);
  const single = units.length === 1;
  for (const u of sorted) {
    const big = u.cls !== 'inf';
    let found = null;
    for (const [dx, dy] of ring) {
      const tx = tx0 + dx, ty = ty0 + dy;
      if (!m.passable(tx, ty, u.cls)) continue;
      let ok = true;
      if (big) { for (let a = -1; a <= 1 && ok; a++) for (let b = -1; b <= 1; b++) if (taken.has((tx + a) * 1000 + ty + b)) { ok = false; break; } }
      else if (taken.has(tx * 1000 + ty)) ok = false;
      if (!ok) continue;
      found = [tx, ty]; break;
    }
    if (!found) found = [tx0, ty0];
    const [fx, fy] = found;
    if (big) { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) taken.add((fx + a) * 1000 + fy + b); }
    else taken.add(fx * 1000 + fy);
    const px = single ? x : (fx + 0.5) * TILE + rand(-3, 3);
    const py = single ? y : (fy + 0.5) * TILE + rand(-3, 3);
    res.set(u, { x: px, y: py });
  }
  return res;
}
const groupPaths = new Map();
function processGroupPaths() {
  const deadline = performance.now() + 4;
  for (const [unit, order] of groupPaths) {
    groupPaths.delete(unit);
    if (!unit.deployed || unit.needsCrew || unit.order !== order) continue;
    unit.setPath(order.x, order.y);
    if (performance.now() >= deadline) break;
  }
}

function commandMove(units, x, y, amove) {
  if (!units.length) return;
  const t = formationTargets(units, x, y);
  const deferPath = units.length > 1;
  for (const u of units) {
    const p = t.get(u);
    u.orderMove(p.x, p.y, amove, deferPath);
  }
}

function spawnUnit(type, side, tx, ty, angle, faction) {
  const cls = BASE[type].cls;
  const m = G.map;
  const x = Math.floor(tx), y = Math.floor(ty);
  const occupied = cls === 'inf' ? new Set(G.units.filter(u => u.deployed).map(u => m.idx(u.tileX, u.tileY))) : null;
  const safe = occupied ? m.infantrySpawnTile(x, y, occupied) : null;
  const p = safe || m.nearestPassable(x, y, cls, 10) || [tx, ty];
  const u = new Unit(type, side, (p[0] + 0.5) * TILE + rand(-3, 3), (p[1] + 0.5) * TILE + rand(-3, 3), angle, faction);
  G.units.push(u);
  return u;
}
