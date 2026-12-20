// Run the browser menu renderer against a minimal, in-memory DOM at export time.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const elements = {};
const context = vm.createContext({ combat: require('./combat_export.cjs'),
  window: { addEventListener() {} },
  document: {
    getElementById(id) { return elements[id] ??= {}; },
    querySelectorAll() { return []; }
  }
});
for (const name of ['js/data.js', 'js/map.js', 'js/engine.js', 'js/ai.js', 'js/mission.js', 'assets/units.js', 'js/main.js', 'godot/mission_scale.js']) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', name), 'utf8'), context, { filename: name });
}

const menu = vm.runInContext(`(() => {
  Math.random = () => 0.5;
  const pairs = {};
  for (const player in FACTIONS) for (const enemy in FACTIONS) {
    if (player === enemy) continue;
    Object.assign(MENU, {player, enemy});
    MENU.render();
    const roster = document.getElementById('roster').innerHTML;
    G.sides.player.faction = player;
    G.sides.enemy.faction = enemy;
    G.mission = MISSION;
    G.units = [];
    G.nextId = 1;
    G.map = MISSION.createMap();
    PF.init(G.map);
    MISSION.setup();
    expandDeployment('demo');
    const units = G.units.map(u => {
      const infantry = u.cls === 'inf';
      const key = u.faction + (infantry ? '_inf_' : '_') + u.type;
      const sprite = UNIT_SPRITES.m[key] ? key : u.faction + (infantry ? '_inf_rifle' : '_truck');
      return {combat:combat(u), x:u.x, y:u.y, angle:u.angle, speed:u.speed, vision:u.vision, friendly:u.side === 'player',
        sprite, infantry, practice:!!u.practiceTarget, name:u.name};
    });
    pairs[player + '_' + enemy] = {roster, briefing: deploymentBriefing(MISSION, 'demo'), units};
  }
  return {factions: Object.values(FACTIONS).map(({id,name}) => ({id,name})), pairs};
})()`, context);

for (const pair of Object.values(menu.pairs)) {
  pair.roster = Array.from(pair.roster.matchAll(/<tr>(.*?)<\/tr>/g), row =>
    Array.from(row[1].matchAll(/<t[hd]>(.*?)<\/t[hd]>/g), cell => cell[1]));
  if (!pair.roster.length || !pair.units.length) throw Error('Empty browser menu data');
}
const output = path.join(__dirname, 'generated');
fs.mkdirSync(output, {recursive:true});
fs.writeFileSync(path.join(output, 'menu.json'), JSON.stringify(menu));
