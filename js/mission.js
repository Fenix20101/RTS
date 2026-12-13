'use strict';
// ============================================================
//  Демо-миссия «Переправа»
// ============================================================

const W_ANG = Math.PI;          // смотрит на запад
const SW_ANG = Math.PI * 0.78;  // на юго-запад
const SCOUT_HILL = { x: 23, y: 71, rx: 7, ry: 6, height: 32 };
const RANGE_LANES = [8, 24, 40];

const TRAINING_RANGE = {
  title: 'Полигон',
  camera: [15, RANGE_LANES[1]],
  startMessage: 'Полигон открыт. Выберите юнит и щёлкните ПКМ по мишени.',
  flags: [],
  objectives: [{ text: 'Уничтожьте любую мишень' }],

  briefing() {
    return '<p>На полигоне доступны все юниты СССР, Германии и США. Войска стоят тремя группами вдоль западной дороги.</p>' +
      '<p>Мишени неподвижны и восстанавливаются через несколько секунд. Подведите войска ближе, чтобы обнаружить цели. ПКМ — атака выбранной цели, F — огонь по площади. Выберите пехоту и нажмите ПКМ по грузовику для пополнения боезапаса. Для обслуживания техники выберите грузовик и нажмите ПКМ по цели. Чтобы лечить пехоту, направьте санитара к раненому или раненого к санитару через ПКМ. Пехота занимает пушку, транспорт и здание через ПКМ. Транспорт берёт пушку на буксир через ПКМ по орудию. Выберите занятый объект и нажмите U для выхода.</p>';
  },

  createMap() {
    const map = new GameMap(64, 48, 1945);
    for (let y = 0; y < map.H; y++) map.set(3, y, T.ROAD);
    for (const y of RANGE_LANES) {
      for (let x = 3; x < 60; x++) map.set(x, y, T.ROAD);
      map.placeHouses(23, y + 4, 2, 1, [2]);
      map.addFortification('pillbox', 18, y + 2, 0);
      map.addFortification('log_bunker', 20, y + 2, 0);
    }
    map.rebuildBlocks();
    return map;
  },

  setup() {
    this.objectives[0].done = false;
    this.targets = [];
    Object.keys(FACTIONS).forEach((faction, row) => {
      const y = RANGE_LANES[row];
      const roster = Object.keys(BASE).filter(type => !BASE[type].onlyFaction || BASE[type].onlyFaction === faction);
      roster.forEach((type, i) => {
        const u = spawnUnit(type, 'player', 6 + (i % 4) * 4, y - 5 + Math.floor(i / 4) * 3, 0, faction);
        u.holdFire = true;
      });
      for (const [type, x, dy] of [['atgun', 26, -3], ['truck', 26, 3], ['light', 34, -3], ['medium', 39, 3], ['heavy', 50, 0]]) {
        const slot = { type, x, y: y + dy, faction };
        this.spawnTarget(slot);
        this.targets.push(slot);
      }
    });
  },

  spawnTarget(slot) {
    const u = spawnUnit(slot.type, 'enemy', slot.x, slot.y, W_ANG, slot.faction);
    u.practiceTarget = true;
    u.name = 'Мишень · ' + u.name;
    slot.unit = u;
    slot.respawnAt = null;
  },

  update() {
    for (const slot of this.targets) {
      if (slot.unit.alive) continue;
      slot.respawnAt ??= G.time + 4;
      if (G.time >= slot.respawnAt) this.spawnTarget(slot);
    }
    if (!this.objectives[0].done && G.stats.player.kills > 0) {
      this.objectives[0].done = true;
      UI.renderObjectives();
    }
  },
};

const MISSION = {
  title: 'Демо-миссия «Переправа у Вербовки»',
  startMessage: 'Отправьте бойца на разведочную высоту у западной дороги. С вершины обзор на 3 клетки дальше.',
  flags: [],
  objectives: [],
  timers: [],
  reinforcementsPending: 0,

  briefing() {
    const pf = FACTIONS[G.sides.player.faction], ef = FACTIONS[G.sides.enemy.faction];
    return `<p><b>Обстановка.</b> ${ef.adj[0].toUpperCase() + ef.adj.slice(1)} части закрепились за рекой. Южный мост прикрыт опорным пунктом, в деревне Вербовка — основные силы противника с противотанковыми пушками и танками. На высоте к северо-востоку стоит гаубичная батарея и штаб.</p>
    <p><b>Задачи:</b></p>
    <ol>
      <li>Захватить южную переправу (точка <b>А</b>). За это прибудет танковое подкрепление.</li>
      <li>Выбить противника из деревни (точка <b>Б</b>). Подойдёт тяжёлая техника и артиллерия.</li>
      <li>Захватить штаб на высоте (точка <b>В</b>).</li>
    </ol>
    <p><b>Советы.</b> Пехота в лесу и за мешками с песком получает укрытие и труднее обнаруживается. Снайпер видит дальше всех — используйте его для разведки. Танки уязвимы с бортов и кормы. Чтобы пополнить боезапас или починить технику, выберите грузовик снабжения и нажмите ПКМ по союзнику. Пехоту можно направить к грузовику через ПКМ. Северный мост — обходной путь, его охраняет небольшой пост.</p>
    <p><b>Разведочная высота.</b> Перед переправой попробуйте подняться на холм по ответвлению западной дороги. На вершине обзор на 3 клетки дальше.</p>
    <p>Ваши силы: ${pf.adj} войска. Противник: ${ef.adj} войска.</p>`;
  },

  createMap() {
    const map = new GameMap(128, 96, 1944);
    map.generate();
    map.addHill(SCOUT_HILL);
    map.addHill({ x: 112, y: 22, rx: 14, ry: 11, height: 48 });
    return map;
  },

  setup() {
    const m = G.map;
    const rS = m.riverX(70), rN = m.riverX(28);
    const ax = Math.round(rS + 7), ay = 70;
    this.flags = [
      { id: 'A', name: 'Переправа', x: ax, y: ay, r: 3, v: -100, owner: 'enemy', captured: false },
      { id: 'B', name: 'Вербовка', x: 78, y: 50, r: 3.5, v: -100, owner: 'enemy', captured: false },
      { id: 'C', name: 'Штаб', x: 112, y: 22, r: 3, v: -100, owner: 'enemy', captured: false },
    ];
    this.objectives = [
      { id: 'scout', text: 'Подняться на разведочную высоту (по желанию)', done: false },
      { id: 'A', text: 'Захватить переправу (А)', done: false },
      { id: 'B', text: 'Захватить деревню (Б)', done: false },
      { id: 'C', text: 'Захватить штаб (В)', done: false },
    ];
    this.timers = [];
    this.reinforcementsPending = 2;

    // --- игрок ---
    const P = (type, x, y, a = 0) => spawnUnit(type, 'player', x, y, a);
    const E0 = -0.15;
    P('medic', 15, 82, E0);
    [[14, 78], [15, 79], [16, 78], [14, 81], [16, 81], [15, 83]].forEach(([x, y]) => P('rifle', x, y, E0));
    P('smg', 17, 80, E0); P('smg', 17, 83, E0);
    P('mg', 18, 78, E0); P('mg', 18, 82, E0);
    P('at', 13, 80, E0); P('at', 13, 83, E0);
    P('sniper', 19, 80, E0);
    P('light', 10, 76, E0); P('light', 10, 79, E0);
    P('medium', 8, 77.5, E0);
    P('atgun', 11, 83, E0);
    P('truck', 6, 81, E0);
    P('transport', 7, 84, E0);

    // --- противник ---
    const E = (type, x, y, a, leash) => { const u = spawnUnit(type, 'enemy', x, y, a); AI.setDefend(u, leash); u.tAngle = a; return u; };
    // опорный пункт у моста
    m.sandbagArc(ax - 1, ay - 3, 1.6, Math.PI * 0.55, Math.PI * 1.45);
    m.sandbagArc(ax - 1, ay + 3, 1.6, Math.PI * 0.55, Math.PI * 1.45);
    m.sandbagArc(ax + 2, ay, 1.7, Math.PI * 0.6, Math.PI * 1.4);
    E('mg', ax - 1, ay - 3, W_ANG, 0);
    E('mg', ax - 1, ay + 3, W_ANG, 0);
    E('atgun', ax + 2, ay, W_ANG, 0);
    E('rifle', ax + 1, ay - 2, W_ANG, 4); E('rifle', ax + 1, ay + 2, W_ANG, 4);
    E('rifle', ax + 3, ay - 4, W_ANG, 4); E('rifle', ax + 3, ay + 4, W_ANG, 4);
    E('at', ax + 1, ay + 1, W_ANG, 3);

    // северный пост
    const nx = Math.round(rN + 6), ny = 28;
    m.sandbagArc(nx - 1, ny, 1.6, Math.PI * 0.55, Math.PI * 1.45);
    E('mg', nx - 1, ny, W_ANG, 0);
    E('rifle', nx, ny - 2, W_ANG, 4); E('rifle', nx, ny + 2, W_ANG, 4); E('rifle', nx + 1, ny, W_ANG, 4);

    // деревня
    m.sandbagArc(72, 53, 1.6, Math.PI * 0.4, Math.PI * 1.2);
    m.sandbagArc(73, 45, 1.6, Math.PI * 0.6, Math.PI * 1.4);
    E('atgun', 70, 56, SW_ANG, 0);
    E('atgun', 71, 44, W_ANG - 0.3, 0);
    E('mg', 72, 53, SW_ANG, 0);
    E('mg', 73, 45, W_ANG, 0);
    E('medium', 81, 47, SW_ANG, 12);
    E('medium', 83, 54, SW_ANG, 12);
    E('light', 77, 59, SW_ANG, 14);
    E('sniper', 69, 49, W_ANG, 2);
    const vill = [[74, 48], [76, 52], [79, 55], [75, 56], [80, 44], [77, 46], [82, 50], [74, 58]];
    vill.forEach(([x, y]) => E('rifle', x, y, SW_ANG, 6));
    E('smg', 78, 52, SW_ANG, 7); E('smg', 79, 48, SW_ANG, 7);
    E('at', 75, 54, SW_ANG, 5); E('at', 77, 45, W_ANG, 5);
    E('truck', 86, 51, SW_ANG, 0);

    // штаб и батарея
    E('howitzer', 115, 18, SW_ANG, 0);
    E('howitzer', 117, 21, SW_ANG, 0);
    E('howitzer', 114, 24, SW_ANG, 0);
    E('truck', 119, 17, SW_ANG, 0);
    E('heavy', 106, 28, SW_ANG, 10);
    E('atgun', 107, 24, SW_ANG, 0);
    m.sandbagArc(108, 27, 1.6, Math.PI * 0.4, Math.PI * 1.2);
    m.sandbagArc(110, 20, 1.6, Math.PI * 0.6, Math.PI * 1.4);
    E('mg', 108, 27, SW_ANG, 0); E('mg', 110, 20, W_ANG, 0);
    [[111, 25], [113, 21], [109, 23], [114, 27], [116, 24], [110, 18]].forEach(([x, y]) => E('rifle', x, y, SW_ANG, 6));
  },

  later(sec, fn) { this.timers.push({ t: G.time + sec, fn }); },

  reinforce(list, msg) {
    const units = [];
    list.forEach(([type, n]) => { for (let i = 0; i < n; i++) units.push(spawnUnit(type, 'player', 1 + (units.length % 3), 74 + Math.floor(units.length / 3) * 1.2, 0)); });
    commandMove(units, 20 * TILE, 74 * TILE, false);
    UI.msg(msg, 'good', 10 * TILE, 75 * TILE);
    AUDIO.play('radio', 0, 0, true);
    this.reinforcementsPending--;
  },

  enemyWave(list, from, to, msg) {
    list.forEach(([type, n]) => {
      for (let i = 0; i < n; i++) {
        const u = spawnUnit(type, 'enemy', from[0] - Math.floor(i / 3), from[1] + (i % 3) - 1, Math.PI);
        AI.setWave(u, to[0], to[1]);
      }
    });
    if (msg) UI.msg(msg, 'warn');
  },

  onCapture(f) {
    const obj = this.objectives.find(o => o.id === f.id);
    if (obj && !obj.done) { obj.done = true; UI.renderObjectives(); }
    if (f.captured) return;
    f.captured = true;
    UI.msg('Захвачена точка ' + f.id + ' — «' + f.name + '»', 'good', f.x * TILE, f.y * TILE);
    if (f.id === 'A') {
      this.later(6, () => this.reinforce([['medium', 2], ['rifle', 4], ['truck', 1]], 'Подкрепление: 2 средних танка, стрелки и грузовик снабжения у западной дороги'));
      this.later(45, () => this.enemyWave([['rifle', 4], ['smg', 1], ['mg', 1], ['light', 1]], [126, 54], [f.x, f.y], 'Разведка докладывает: противник контратакует переправу с востока!'));
    }
    if (f.id === 'B') {
      this.later(8, () => this.reinforce([['heavy', 1], ['medium', 1], ['howitzer', 2], ['truck', 1], ['rifle', 3], ['at', 1]], 'Подкрепление: тяжёлый танк и гаубицы. Гаубицы бьют на 40 клеток — нужна разведка цели (F — огонь по площади)'));
      this.later(35, () => this.enemyWave([['medium', 2], ['rifle', 4], ['smg', 2], ['at', 1]], [126, 54], [78, 50], 'Противник перебрасывает танки к деревне!'));
      this.later(40, () => this.enemyWave([['rifle', 3], ['mg', 1]], [126, 84], [80, 56], null));
    }
    if (f.id === 'C') {
      this.later(2, () => UI.endGame(true));
    }
  },

  update(dt) {
    const scout = this.objectives[0];
    if (!scout.done && G.units.some(u => {
      if (!u.alive || u.side !== 'player' || u.cls !== 'inf') return false;
      const x = Math.floor(u.x / TILE), y = Math.floor(u.y / TILE);
      return Math.abs(x - SCOUT_HILL.x) < SCOUT_HILL.rx && Math.abs(y - SCOUT_HILL.y) < SCOUT_HILL.ry &&
        G.map.highGround[G.map.idx(x, y)];
    })) {
      scout.done = true;
      UI.renderObjectives();
      UI.msg('Высота занята. Боец видит на 3 клетки дальше, пока остаётся на вершине.', 'good',
        SCOUT_HILL.x * TILE, SCOUT_HILL.y * TILE);
    }
    for (let i = this.timers.length - 1; i >= 0; i--) {
      if (G.time >= this.timers[i].t) { const t = this.timers[i]; this.timers.splice(i, 1); t.fn(); }
    }
    updateCapturePoints(this, dt);
    // поражение
    if (!G.over) {
      const alive = G.units.some(u => u.alive && u.side === 'player' && !u.tpl.truck);
      if (!alive && !this.timers.length) UI.endGame(false);
    }
  },
};

function updateCapturePoints(mission, dt) {
  for (const f of mission.flags) {
    let p = 0, e = 0;
    const cx = (f.x + 0.5) * TILE, cy = (f.y + 0.5) * TILE, r = f.r * TILE;
    for (const u of G.units) {
      if (!u.deployed || u.tpl.truck) continue;
      if (Math.abs(u.x - cx) > r || Math.abs(u.y - cy) > r) continue;
      if (Math.hypot(u.x - cx, u.y - cy) > r) continue;
      if (u.side === 'player') p++; else e++;
    }
    f.contested = p > 0 && e > 0;
    f.pc = p; f.ec = e;
    if (p && !e) f.v = Math.min(100, f.v + (10 + Math.min(p, 6) * 3) * dt);
    else if (e && !p) f.v = Math.max(-100, f.v - (10 + Math.min(e, 6) * 3) * dt);
    if (f.v >= 100 && f.owner !== 'player') { f.owner = 'player'; mission.onCapture(f); }
    else if (f.v <= -100 && f.owner !== 'enemy') {
      f.owner = 'enemy';
      UI.msg('Противник отбил точку ' + f.id + '!', 'bad', cx, cy);
      const obj = mission.objectives.find(o => o.id === f.id); if (obj) { obj.done = false; UI.renderObjectives(); }
    } else if (f.owner === 'player' && f.v < 0) f.owner = null;
    else if (f.owner === 'enemy' && f.v > 0) f.owner = null;
  }
}

const TANK_BATTLE = {
  title: 'Танковое сражение «Широкое поле»',
  playerFaction: 'ussr', enemyFaction: 'ger',
  camera: [20, 52], zoom: 1.05,
  startMessage: 'Разверните танки. Захватите любые две точки и удержите их 15 секунд.',
  victoryText: 'Советская танковая группа победила в сражении.',
  defeatText: 'Немецкая танковая группа победила в сражении.',

  briefing() {
    return '<p>Вы командуете советской танковой группой. У каждой стороны 36 танков: 12 лёгких, 18 средних и 6 тяжёлых, а также 3 грузовика снабжения.</p>' +
      '<p>Захватите любые две из трёх точек и удерживайте их 15 секунд либо уничтожьте все танки противника. Противник может победить на тех же условиях.</p>';
  },

  createMap() {
    const map = new GameMap(144, 104, 1943);
    const fields = [[37, 37, 20, 10], [50, 64, 15, 11], [88, 30, 18, 12], [91, 61, 17, 9]];
    for (const [left, top, width, height] of fields) {
      for (let y = top; y < top + height; y++) for (let x = left; x < left + width; x++) {
        map.set(x, y, T.FIELD);
        map.fieldVar[map.idx(x, y)] = 1;
      }
    }
    for (const [cx, cy] of [[43, 15], [95, 14], [39, 88], [101, 88], [63, 63], [86, 38]]) {
      for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 8; x <= cx + 8; x++) {
        const edge = (x - cx) ** 2 / 64 + (y - cy) ** 2 / 25;
        if (edge < 0.75 + hash2(x, y, map.seed) * 0.25) map.set(x, y, T.FOREST);
      }
    }
    map.roads = [[[0, 52], [144, 52]]];
    for (const y of [27, 77]) map.roads.push([[22, 52], [43, y], [101, y], [122, 52]]);
    // У каждой стороны есть поперечная дорога между стартовыми секторами.
    for (const x of [22, 122]) map.roads.push([[x, 21], [x, 83]]);
    map.terrPre = map.terr.slice();
    for (const road of map.roads) map.drawRoad(road);
    map.addHill({ x: 72, y: 27, rx: 12, ry: 9, height: 34 });
    map.addHill({ x: 73, y: 77, rx: 15, ry: 8, height: 27 });
    map.rebuildBlocks();
    return map;
  },

  setup() {
    this.flags = [
      { id: 'A', name: 'Северная высота', x: 72, y: 27, r: 5, v: 0, owner: null },
      { id: 'B', name: 'Центральная дорога', x: 72, y: 52, r: 5, v: 0, owner: null },
      { id: 'C', name: 'Южная высота', x: 72, y: 77, r: 5, v: 0, owner: null },
    ];
    this.objectives = [{ text: 'Удержать две точки 15 секунд' }];
    this.hold = { player: 0, enemy: 0 };
    this.playerCountdown = null;
    this.wings = this.flags.map(flag => ({ flag, tanks: [], truck: null }));
    const types = ['light', 'light', 'light', 'light', 'medium', 'medium',
      'medium', 'medium', 'medium', 'medium', 'heavy', 'heavy'];
    for (const wing of this.wings) {
      for (const side of ['player', 'enemy']) {
        const west = side === 'player';
        const angle = west ? 0 : W_ANG;
        const tanks = types.map((type, i) => {
          const x = 25 - Math.floor(i / 4) * 4;
          const y = wing.flag.y + (i % 4) * 4 - 6;
          return spawnUnit(type, side, west ? x : G.map.W - 1 - x, y, angle);
        });
        const truck = spawnUnit('truck', side, west ? 12 : G.map.W - 13, wing.flag.y, angle);
        if (!west) { wing.tanks = tanks; wing.truck = truck; }
      }
    }
  },

  onCapture(flag) {
    UI.msg('Захвачена точка «' + flag.name + '».', 'good', flag.x * TILE, flag.y * TILE);
  },

  update(dt) {
    if (G.over) return;
    for (let i = 0; i < this.wings.length; i++) {
      const wing = this.wings[i];
      if (wing.moving || G.time < 18 + i * 5) continue;
      wing.moving = true;
      const { x, y } = wing.flag;
      wing.tanks.forEach((unit, j) => {
        if (unit.alive) AI.setWave(unit, x - Math.floor(j / 4) * 2 + 3, y + j % 4 * 2 - 3);
      });
      if (wing.truck.alive) wing.truck.orderMove((x + 11) * TILE, (y + 3) * TILE, false);
    }
    updateCapturePoints(this, dt);
    const hasTanks = side => G.units.some(u => u.alive && u.side === side && !u.tpl.truck);
    if (!hasTanks('player')) { UI.endGame(false); return; }
    if (!hasTanks('enemy')) { UI.endGame(true); return; }

    for (const side of ['player', 'enemy']) {
      const count = this.flags.filter(f => f.owner === side && !f.contested).length;
      this.hold[side] = count >= 2 ? Math.min(15, this.hold[side] + dt) : 0;
    }
    const remaining = this.hold.player > 0 ? Math.ceil(15 - this.hold.player) : null;
    if (remaining !== this.playerCountdown) {
      this.playerCountdown = remaining;
      this.objectives[0].done = remaining === 0;
      this.objectives[0].text = remaining === null ? 'Удержать две точки 15 секунд' :
        remaining === 0 ? 'Две точки удержаны' : 'Удерживайте две точки. Осталось ' + remaining + ' с';
      UI.renderObjectives();
    }
    if (this.hold.player >= 15) UI.endGame(true);
    else if (this.hold.enemy >= 15) UI.endGame(false);
  },
};

function villageCampaign(config) {
  const { village, seed } = config;
  const [vx, vy] = village;
  const defense = Boolean(config.waves);
  return {
    ...config,
    briefing() { return `<p>${this.orders}</p>`; },

    createMap() {
      const map = new GameMap(56, 38, seed);
      map.roads = [[[0, vy], [vx, vy], [56, vy]], [[vx, 0], [vx, 38]]];
      if (config.sideStreet) map.roads.push([[vx + 8, vy], [vx + 8, vy - 9], [vx + 13, vy - 9]]);
      map.terrPre = map.terr.slice();
      for (const road of map.roads) map.drawRoad(road);
      map.placeVillage(vx, vy, 12, 8);
      map.placeVillageFields();
      if (defense) {
        map.addFortification('pillbox', vx - 5, vy - 4, 0);
        map.addFortification('log_bunker', vx - 5, vy + 4, 0);
      }
      map.rebuildBlocks();
      return map;
    },

    setup() {
      this.flags = [{ id: 'A', name: 'Деревня', x: vx, y: vy, r: 4,
        v: defense ? 100 : -100, owner: defense ? 'player' : 'enemy' }];
      this.objectives = defense
        ? [{ text: 'Отбить первую волну' }, { text: 'Отбить вторую волну' }]
        : [{ id: 'A', text: 'Захватить деревню (А)' }];
      this.waveIndex = 0;
      this.attackers = [];
      this.nextWave = 18;
      this.drops = (config.airborne || []).map(([type, x, y], i) => {
        const [tx, ty] = G.map.nearestPassable(x, y, 'inf');
        const start = 1 + i * 0.16;
        return { type, x: tx, y: ty, start, land: start + 4 };
      });
      for (const [type, x, y] of config.allies || []) spawnUnit(type, 'player', x, y, defense ? 0 : Math.PI);
      for (const [type, x, y] of config.defenders || []) {
        AI.setDefend(spawnUnit(type, 'enemy', x, y, config.playerFaction === 'ger' ? 0 : Math.PI), 4);
      }
      for (const y of [vy - 2, vy + 2]) {
        G.map.sandbagArc(vx + (defense ? 3 : -2), y, 1.4, -Math.PI * 0.45, Math.PI * 0.45);
      }
    },

    onCapture() {
      if (defense) return;
      this.objectives[0].done = true;
      UI.renderObjectives();
      UI.endGame(true);
    },

    update(dt) {
      if (G.over) return;
      for (let i = this.drops.length - 1; i >= 0; i--) {
        const drop = this.drops[i];
        if (G.time < drop.land) continue;
        spawnUnit(drop.type, 'player', drop.x, drop.y, 0);
        this.drops.splice(i, 1);
        if (!this.drops.length) UI.msg('Десант высадился. Продвигайтесь к точке А.', 'good');
      }
      updateCapturePoints(this, dt);
      if (G.over) return;
      if ((defense && this.flags[0].owner === 'enemy') ||
          (!this.drops.length && !G.units.some(u => u.alive && u.side === 'player'))) {
        UI.endGame(false);
        return;
      }
      if (defense) this.updateWaves();
    },

    updateWaves() {
      if (this.attackers.length) {
        if (this.attackers.some(u => u.alive)) return;
        this.attackers = [];
        this.objectives[this.waveIndex - 1].done = true;
        UI.renderObjectives();
        if (this.waveIndex === this.waves.length) UI.endGame(true);
        else {
          this.nextWave = G.time + 15;
          UI.msg('Первая волна отбита. Вторая начнётся через 15 секунд.', 'good');
        }
        return;
      }
      if (G.time < this.nextWave) return;
      const count = this.waves[this.waveIndex++];
      this.attackers = Array.from({ length: count }, (_, i) => {
        const u = spawnUnit('light', 'enemy', 48, vy + (i - 1) * 3, Math.PI);
        AI.setWave(u, vx + 0.5, vy + 0.5);
        return u;
      });
      UI.msg(`Волна ${this.waveIndex} из ${this.waves.length}. Лёгкие танки идут с востока.`, 'warn');
    },
  };
}

const CAMPAIGNS = [
  villageCampaign({
    campaign: 'СССР',
    title: 'СССР · Оборона деревни',
    playerFaction: 'ussr', enemyFaction: 'ger',
    seed: 1941, village: [24, 19], camera: [25, 19],
    orders: 'Удержите деревню силами пехоты. Германия отправит пять лёгких танков двумя волнами: сначала два, затем три. Первая волна начнётся через 18 секунд.',
    startMessage: 'Подготовьте пехоту к обороне точки А. Танки появятся с востока.',
    victoryText: 'Обе волны отбиты. Деревня удержана.',
    defeatText: 'Деревня потеряна.',
    waves: [2, 3],
    allies: [
      ['at', 27, 16], ['at', 27, 22], ['at', 25, 17], ['at', 25, 21],
      ['at', 23, 16], ['at', 23, 22],
      ['rifle', 22, 18], ['rifle', 22, 20], ['rifle', 25, 19], ['rifle', 26, 19],
      ['mg', 24, 16], ['mg', 24, 22], ['medic', 23, 19],
    ],
  }),
  villageCampaign({
    campaign: 'Союзники',
    title: 'Союзники · Десант у деревни',
    playerFaction: 'usa', enemyFaction: 'ger',
    seed: 1944, village: [33, 18], camera: [19, 18], sideStreet: true,
    orders: 'Американские парашютисты высадятся к западу от деревни. Соберите десант и захватите точку А, которую обороняет немецкий гарнизон.',
    startMessage: 'Парашютисты на подходе. После высадки возьмите деревню.',
    victoryText: 'Десант захватил деревню.',
    defeatText: 'Десант потерян. Деревня осталась под контролем гарнизона.',
    airborne: [
      ['rifle', 14, 14], ['rifle', 15, 17], ['rifle', 15, 20], ['rifle', 14, 23],
      ['smg', 17, 15], ['smg', 18, 19], ['smg', 17, 22],
      ['mg', 16, 13], ['mg', 16, 24], ['sniper', 19, 17], ['medic', 16, 19],
    ],
    defenders: [
      ['rifle', 31, 16], ['rifle', 34, 17], ['rifle', 34, 20], ['rifle', 32, 21],
      ['smg', 34, 18], ['mg', 31, 19],
    ],
  }),
  villageCampaign({
    campaign: 'Германия',
    title: 'Германия · Атака на деревню',
    playerFaction: 'ger', enemyFaction: 'ussr',
    seed: 1942, village: [22, 20], camera: [34, 20],
    orders: 'Захватите точку А тремя лёгкими танками. Советская деревня защищена только пехотой.',
    startMessage: 'У вас три лёгких танка. Захватите точку А.',
    victoryText: 'Танки захватили деревню.',
    defeatText: 'Танки потеряны. Деревня осталась под контролем гарнизона.',
    allies: [['light', 37, 17], ['light', 37, 20], ['light', 37, 23]],
    defenders: [
      ['rifle', 24, 18], ['rifle', 24, 22], ['rifle', 21, 20],
      ['mg', 23, 20], ['at', 22, 17], ['at', 22, 23],
    ],
  }),
];
