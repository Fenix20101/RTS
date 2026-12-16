// Export the existing mission and original sprite atlases at build time.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('./menu_export.cjs');

const source = path.resolve(__dirname, '..');
const output = path.join(__dirname, 'generated');
fs.mkdirSync(output, { recursive: true });

const context = vm.createContext({});
for (const name of ['js/data.js', 'js/map.js', 'js/engine.js', 'js/ai.js', 'js/mission.js', 'js/save.js', 'js/render.js', 'assets/units.js']) {
  vm.runInContext(fs.readFileSync(path.join(source, name), 'utf8'), context, { filename: name });
}

const { visibility, battles, sprites, scale } = vm.runInContext(String.raw`
  (() => {
    Math.random = () => 0.5;
    const battles = [];
    for (const [id, mission] of SAVES.missions()) {
      G.mission = mission;
      G.units = [];
      G.nextId = 1;
      G.sides.player.faction = mission.playerFaction || 'ussr';
      G.sides.enemy.faction = mission.enemyFaction || 'ger';
      G.map = mission.createMap();
      PF.init(G.map);
      mission.setup();
      const units = G.units.map(unit => {
        const key = unit.faction + (unit.cls === 'inf' ? '_inf_' : '_') + unit.type;
        const sprite = UNIT_SPRITES.m[key] ? key : unit.faction + (unit.cls === 'inf' ? '_inf_rifle' : '_truck');
        return { x: unit.x, y: unit.y, angle: unit.angle, speed: unit.speed, vision: unit.vision,
          friendly: unit.side === 'player', sprite, infantry: unit.cls === 'inf',
          practice: !!unit.practiceTarget, name: unit.name };
      });
      for (const drop of mission.drops || []) {
        const faction = G.sides.player.faction;
        const template = unitTemplate(drop.type, faction);
        units.push({ x: (drop.x + 0.5) * TILE, y: (drop.y + 0.5) * TILE, angle: 0,
          vision: template.vision, speed: template.speed * TILE, friendly: true, infantry: true,
          sprite: faction + '_inf_' + drop.type, spawnAt: drop.land });
      }
      const { map } = G;
      R.collectTrees();
      const vegetation = R.trees.map(t => [t.x, t.y, t.s,
        t.woodlandTree ?? (t.tuft !== undefined ? 10 + Math.floor(hash2(Math.floor(t.x), Math.floor(t.y), 752) * 3)
          : 4 + t.forestArt), !!t.deadwood]);
      battles.push({ id, title: mission.title, campaign: mission.campaign || '',
        briefing: mission.briefing(), objectives: mission.objectives,
        vegetation, width: map.W, height: map.H, tile: TILE, terrain: [...map.terr],
        hills: [...map.highGround], wire: [...map.wireT], camera: mission.camera || [22, 76],
        flags: mission.flags || [], costs: MOVE_COST, units,
        props: map.props.filter(p => p.alive).map(({k, x, y}) => ({k, x, y})),
        buildings: map.buildings.map(({kind, style, facing, ridgeH, x, y, w, h}) =>
          ({kind, style, facing, ridgeH, x, y, w, h})) });
    }
    VIS.init(G.map);
    return { visibility: { rays: VIS.offs, opacity: OPACITY }, battles, sprites: UNIT_SPRITES.m, scale: UNIT_SPRITES.S };
  })()
`, context);

fs.cpSync(path.join(source, 'assets'), path.join(output, 'assets'), { recursive: true,
  filter: file => !file.endsWith('.import') });
for (const sprite of Object.values(sprites)) {
  sprite.f = 'res://generated/' + sprite.f;
}
fs.writeFileSync(path.join(output, 'sprites.json'), JSON.stringify({ sprites, scale }));
fs.writeFileSync(path.join(output, 'missions.json'), JSON.stringify(battles.map(({id, title, campaign, briefing}) =>
  ({id, title, campaign, briefing}))));
for (const battle of battles) {
  fs.writeFileSync(path.join(output, battle.id + '.json'), JSON.stringify(battle));
  bakeTerrain(battle);
}

// Keep the legacy SVG for the launcher import check. Gameplay uses terrain.gdshader.
function bakeTerrain(battle) {
const colors = [[99,114,68], [133,113,74], [53,78,48], [55,85,100], [138,125,95],
  [108,88,63], [100,91,73], [105,97,82], [160,142,106]];
const paths = new Map();
for (let y = 0; y < battle.height; y++) {
  for (let x = 0; x < battle.width; x++) {
    const index = y * battle.width + x;
    const shade = (x * 29 + y * 17 + x * y * 7) % 8 + (battle.hills[index] ? 13 : 0);
    const color = colors[battle.terrain[index]].map(channel => channel + shade).join(',');
    const pointX = (x - y + battle.height) * 12;
    const pointY = (x + y) * 6;
    const cell = `M${pointX} ${pointY}l12 6-12 6-12-6z`;
    paths.set(color, (paths.get(color) || '') + cell);
  }
}
const span = battle.width + battle.height;
const svg = [...paths].map(([color, cells]) => `<path fill="rgb(${color})" d="${cells}"/>`).join('');
fs.writeFileSync(path.join(output, battle.id + '.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${span * 12}" height="${span * 6}">${svg}</svg>`);
}

fs.writeFileSync(path.join(output, 'visibility.json'), JSON.stringify(visibility));

