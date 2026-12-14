'use strict';
// ============================================================
//  Запуск и главный цикл
// ============================================================

const MENU = {
  player: 'ussr', enemy: 'ger', panel: 'root',
  pendingMissionKey: 'steelfront.nextMission',
  init() {
    this.render();
    document.getElementById('btn-load').onclick = () => this.loadGame();
    this.refreshSave();
    const campaigns = document.getElementById('campaigns');
    for (const name of new Set(CAMPAIGNS.map(mission => mission.campaign))) {
      const button = document.createElement('button');
      button.className = 'fac';
      button.textContent = name;
      button.onclick = () => this.toBriefing(CAMPAIGNS.find(mission => mission.campaign === name));
      campaigns.appendChild(button);
    }
    document.getElementById('btn-new').onclick = () => this.showPanel('new');
    document.getElementById('btn-campaigns').onclick = () => this.showPanel('campaigns');
    document.getElementById('btn-singles').onclick = () => this.showPanel('singles');
    document.querySelectorAll('[data-menu-back]').forEach(button => {
      button.onclick = () => this.showPanel(button.dataset.menuBack);
    });
    document.getElementById('btn-start').onclick = () => this.toBriefing();
    document.getElementById('btn-range').onclick = () => this.toBriefing(TRAINING_RANGE);
    document.getElementById('btn-tank-battle').onclick = () => this.toBriefing(TANK_BATTLE);
    document.getElementById('btn-go').onclick = () => startGame();
    document.getElementById('btn-back').onclick = () => {
      document.getElementById('briefing').classList.add('hidden');
      document.getElementById('menu').classList.remove('hidden');
    };
    const pending = sessionStorage.getItem(this.pendingMissionKey);
    if (pending) {
      sessionStorage.removeItem(this.pendingMissionKey);
      const mission = SAVES.missions().get(pending);
      if (CAMPAIGNS.includes(mission)) {
        this.showPanel('campaigns');
        this.toBriefing(mission);
      }
    }
  },
  showPanel(panel) {
    this.panel = panel;
    for (const id of ['root', 'new', 'campaigns', 'singles']) {
      document.getElementById('menu-' + id).classList.toggle('hidden', id !== panel);
    }
  },
  nextCampaignMission(mission) {
    if (!CAMPAIGNS.includes(mission)) return null;
    const sequence = CAMPAIGNS.filter(entry => entry.campaign === mission.campaign);
    return sequence[sequence.indexOf(mission) + 1] || null;
  },
  continueCampaign(mission) {
    const key = [...SAVES.missions()].find(([, entry]) => entry === mission)?.[0];
    if (!key) return;
    sessionStorage.setItem(this.pendingMissionKey, key);
    location.reload();
  },
  async refreshSave() {
    try {
      document.getElementById('btn-load').disabled = !(await SAVES.read());
    } catch (error) {
      console.error(error);
      document.getElementById('load-status').textContent = 'Хранилище сохранений недоступно.';
    }
  },
  async loadGame() {
    const button = document.getElementById('btn-load');
    button.disabled = true;
    try {
      const state = SAVES.parse(await SAVES.read());
      await startGame(state);
    } catch (error) {
      console.error(error);
      button.disabled = false;
      document.getElementById('menu').classList.remove('hidden');
      document.getElementById('load-status').textContent = 'Не удалось загрузить сохранение.';
    }
  },
  render() {
    const mk = (side) => Object.values(FACTIONS).map(f => {
      const sel = this[side] === f.id;
      const dis = side === 'enemy' && f.id === this.player;
      return `<button class="fac ${sel ? 'sel' : ''}" ${dis ? 'disabled' : ''} data-side="${side}" data-f="${f.id}">
        <img class="fflag" src="assets/flag_${f.id}.png" alt="">${f.name}</button>`;
    }).join('');
    document.getElementById('fac-player').innerHTML = mk('player');
    document.getElementById('fac-enemy').innerHTML = mk('enemy');
    document.querySelectorAll('.fac[data-side]').forEach(b => b.onclick = () => {
      this[b.dataset.side] = b.dataset.f;
      if (this.player === this.enemy) this.enemy = Object.keys(FACTIONS).find(k => k !== this.player);
      this.render();
    });
    const roster = Object.keys(BASE).filter(t => !BASE[t].onlyFaction || [this.player, this.enemy].includes(BASE[t].onlyFaction)).map(t => {
      const base = BASE[t];
      const p = FACTION_UNITS[this.player][t]?.name || base.name || '—';
      const e = FACTION_UNITS[this.enemy][t]?.name || base.name || '—';
      return `<tr><td>${base.rosterLabel || { rifle: 'Стрелок', smg: 'Автоматчик', mg: 'Пулемётчик', at: 'Противотанкист', sniper: 'Снайпер', light: 'Лёгкий танк', medium: 'Средний танк', t34_1941: 'Средний танк (ранний)', heavy: 'Тяжёлый танк', atgun: 'ПТ-пушка', howitzer: 'Гаубица', truck: 'Снабжение' }[t] || base.name}</td><td>${p}</td><td>${e}</td></tr>`;
    }).join('');
    document.getElementById('roster').innerHTML = `<tr><th></th><th>${FACTIONS[this.player].name}</th><th>${FACTIONS[this.enemy].name}</th></tr>` + roster;
  },
  toBriefing(mission = MISSION) {
    G.mission = mission;
    G.sides.player.faction = mission.playerFaction || this.player;
    G.sides.enemy.faction = mission.enemyFaction || this.enemy;
    document.getElementById('menu').classList.add('hidden');
    document.getElementById('briefing').classList.remove('hidden');
    const sequence = CAMPAIGNS.filter(entry => entry.campaign === mission.campaign);
    const index = sequence.indexOf(mission);
    document.getElementById('brief-title').textContent = index >= 0
      ? (index + 1) + ' / ' + sequence.length + ' · ' + mission.title : mission.title;
    document.getElementById('brief-text').innerHTML = mission.briefing();
  },
};

async function startGame(saved = null) {
  AUDIO.init();
  const br = document.getElementById('briefing');
  const go = br.querySelector('#btn-go');
  go.textContent = 'Загрузка карты…';
  go.disabled = true;
  br.querySelector('#btn-back').disabled = true;
  await new Promise(resolve => setTimeout(resolve, 30));
  try {
    await ASSETS.load();
    if (saved) SAVES.restore(saved);
    const mission = G.mission;
    if (!saved) G.map = mission.createMap();
    PF.init(G.map);
    const explored = saved ? G.explored : null;
    VIS.init(G.map);
    if (saved) G.explored = explored;
    else mission.setup();
    PF.rebuildObs();
    R.init(document.getElementById('game'), saved?.trees);
    UI.initGame();
    const [cx, cy] = mission.camera || [22, 76];
    if (saved) { Object.assign(R.cam, saved.camera); R.clampCam(); }
    else { R.cam.z = mission.zoom ?? 1.6; R.centerOn(cx * TILE, cy * TILE); }
    VIS.compute('player'); VIS.compute('enemy'); R.updateFog();
    br.classList.add('hidden');
    document.getElementById('menu').classList.add('hidden');
    UI.$('btn-speed').textContent = '×' + G.speed;
    if (saved) UI.msg('Игра загружена.', 'info');
    else UI.msg(mission.startMessage || 'Командование: захватите переправу у Вербовки. Удачи!', 'info', cx * TILE, cy * TILE);
    lastT = performance.now();
    requestAnimationFrame(frame);
  } catch (error) {
    go.textContent = 'Начать';
    go.disabled = false;
    br.querySelector('#btn-back').disabled = false;
    if (saved) throw error;
    console.error(error);
    go.textContent = 'Ошибка загрузки. Повторить';
  }
}

let lastT = 0, visT = 0, cleanT = 0;
function step(dt) {
  G.time += dt;
  buildUnitGrid();
  for (const u of G.units) u.update(dt);
  separate(dt);
  updateProjectiles(dt);
  updateParticles(dt);
  visT -= dt;
  if (visT <= 0) {
    visT = 0.25;
    VIS.compute('player'); VIS.compute('enemy');
    R.updateFog();
  }
  AI.update(dt);
  G.mission.update(dt);
  cleanT -= dt;
  if (cleanT <= 0) { cleanT = 1; G.units = G.units.filter(u => u.alive); }
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (!G.paused) {
    processGroupPaths();
    const total = dt * G.speed;
    const n = Math.ceil(total / 0.034);
    for (let i = 0; i < n; i++) step(total / n);
  }
  UI.update(dt);
  AMBIENCE.update(now, G.map, AUDIO);
  R.draw();
  requestAnimationFrame(frame);
}

// полный экран: в приложении — через pywebview, в браузере — Fullscreen API
function toggleFullscreen() {
  if (window.pywebview && window.pywebview.api) { window.pywebview.api.toggle_fullscreen(); return; }
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(() => {});
}
window.addEventListener('keydown', e => {
  if (e.code === 'F11' && !G.map) { e.preventDefault(); toggleFullscreen(); }
});
window.addEventListener('pywebviewready', () => {
  MENU.refreshSave();
  const b = document.getElementById('btn-quit');
  if (b) { b.classList.remove('hidden'); b.onclick = () => window.pywebview.api.quit(); }
});

window.addEventListener('load', () => MENU.init());
