// Export the existing mission and original sprite atlases at build time.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
require('./menu_export.cjs');
require('./hud_export.cjs');

const source = path.resolve(__dirname, '..');
const output = path.join(__dirname, 'generated');
fs.mkdirSync(output, { recursive: true });

const { deflateSync } = require('node:zlib');
const context = vm.createContext({ combat: require('./combat_export.cjs'), ...require('./cover.cjs'), pack: bytes => deflateSync(bytes).toString('base64') });
for (const name of ['js/data.js', 'js/map.js', 'js/engine.js', 'js/ai.js', 'js/mission.js', 'js/save.js', 'js/render.js', 'assets/trees.js', 'assets/units.js', 'godot/mission_scale.js']) {
  vm.runInContext(fs.readFileSync(path.join(source, name), 'utf8'), context, { filename: name });
}

const { plants, visibility, battles, sprites, scale } = vm.runInContext(String.raw`
  (() => {
    Math.random = () => 0.5;
    // Sample the browser renderer's two distance fields once, in tile units.
    function roadMask(map) {
      R.buildRoadField();
      const resolution = 8, width = map.W * resolution;
      const bytes = new Uint8Array(width * map.H * resolution * 2).fill(255);
      R.roadSegGrid.forEach((segments, i) => {
        const tracks = R.rutSegGrid[i];
        const left = (i % map.W) * resolution, top = Math.floor(i / map.W) * resolution;
        for (let y = top; y < top + resolution; y++) for (let x = left; x < left + resolution; x++) {
          const u = (x + 0.5) / resolution, v = (y + 0.5) / resolution;
          const k = 2 * (y * width + x);
          bytes[k] = Math.min(255, Math.round(R.roadDist(u, v, segments) * 127.5));
          if (tracks) bytes[k + 1] = Math.min(255, Math.round(R.roadDist(u, v, tracks) * 255));
        }
      });
      return { resolution, distances: pack(bytes) };
    }
    // Match the projected height of adult woodland trees to the scale of houses and infantry.
    // The exported scale drives both the sprite and its matching shadow.
    function woodlandScale(map, tree) {
      const frame = tree.woodlandTree;
      if (frame === undefined) return tree.s;
      const base = frame < 2 ? 54 : 67;
      const mature = [80, 74, 96, 104][frame];
      const roll = hash2(Math.round(tree.x * 4), Math.round(tree.y * 4), map.seed + 879);
      const age = hash2(Math.round(tree.x * 4), Math.round(tree.y * 4), map.seed + 880);
      const x = tree.tx, y = tree.ty;
      let height;
      if (map.yardTiles[map.idx(x, y)]) {
        height = 28 + roll * 14;
      } else if (map.get(x, y) === T.FOREST) {
        let neighbors = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if ((dx || dy) && map.get(x + dx, y + dy) === T.FOREST) neighbors++;
        }
        const interior = neighbors >= 7;
        if (age < (interior ? 0.08 : 0.26)) {
          height = 38 + roll * 22;
        } else {
          height = mature * (0.87 + roll * 0.26) * (interior ? 1.05 : 0.93);
        }
      } else {
        height = age < 0.30 ? 34 + roll * 18 : mature * (0.80 + roll * 0.27);
      }
      return height / base;
    }
    function houseAppearance(map, building) {
      const cx = building.x + (building.w - 1) / 2;
      const cy = building.y + (building.h - 1) / 2;
      const yard = map.yards.find(yard => {
        const u = yard.dx ? cy - yard.y : cx - yard.x;
        const v = yard.dx ? (cx - yard.x) * yard.dx : (cy - yard.y) * yard.dy;
        return u >= 0 && u < yard.width && v >= 0 && v < yard.depth;
      });
      const view = yard
        ? (yard.dx ? (yard.dx < 0 ? 1 : 3) : (yard.dy < 0 ? 0 : 2))
        : (building.ridgeH ? 0 : 1) + (hash2(building.x, building.y, map.seed + 865) < 0.5 ? 0 : 2);
      const variant = building.style === 'tall_izba' ? 4
        : Math.floor(hash2(building.x, building.y, map.seed + 866) * 4);
      return { view, variant };
    }
    const plants = { bushes: TREE_ATLAS.filter(e => e.k === 'bush') };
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
      expandDeployment(id);
      const units = G.units.map(unit => {
        const key = unit.faction + (unit.cls === 'inf' ? '_inf_' : '_') + unit.type;
        const sprite = UNIT_SPRITES.m[key] ? key : unit.faction + (unit.cls === 'inf' ? '_inf_rifle' : '_truck');
        return { combat: combat(unit), x: unit.x, y: unit.y, angle: unit.angle, speed: unit.speed, vision: unit.vision,
          friendly: unit.side === 'player', sprite, infantry: unit.cls === 'inf',
          practice: !!unit.practiceTarget, name: unit.name };
      });
      for (const drop of mission.drops || []) {
        const faction = G.sides.player.faction;
        const template = unitTemplate(drop.type, faction);
        units.push({ combat: combat(new Unit(drop.type, 'player', 0, 0)), x: (drop.x + 0.5) * TILE, y: (drop.y + 0.5) * TILE, angle: 0,
          vision: template.vision, speed: template.speed * TILE, friendly: true, infantry: true,
          sprite: faction + '_inf_' + drop.type, spawnAt: drop.land });
      }
      const { map } = G;
      R.collectTrees();
      const vegetation = R.trees.map(t => [t.x, t.y, woodlandScale(map, t),
        t.woodlandTree ?? (t.tuft !== undefined ? 10 + Math.floor(hash2(Math.floor(t.x), Math.floor(t.y), 752) * 3)
          : 4 + t.forestArt), !!t.deadwood]);
      const roads = roadMask(map);
      const roadDistance = (u, v, index) => R.roadDist(u, v, R.roadSegGrid[index] || []);
      battles.push({ id, title: mission.title, campaign: mission.campaign || '',
        briefing: deploymentBriefing(mission, id), objectives: mission.objectives,
        cover: groundCover(map, TILE, hash2, plants.bushes, vegetation, roadDistance, fbm),
        roads,
        river: map.hasRiver ? {
          resolution: 8,
          centers: Array.from({ length: map.H * 8 }, (_, i) => map.riverX((i + 0.5) / 8))
        } : null,
        ground: [...map.terr].map((t, i) => t === T.ROAD ? map.terrPre[i] : t),
        fields: [...map.fieldVar].map((v, i) => v * 2 + map.fieldDir[i]),
        vegetation, width: map.W, height: map.H, tile: TILE, terrain: [...map.terr],
        hills: [...map.highGround], wire: [...map.wireT], camera: mission.camera || [22, 76],
        flags: mission.flags || [], costs: MOVE_COST, units,
        props: map.props.filter(p => p.alive).map(({k, x, y}) => ({k, x, y})),
        buildings: map.buildings.map(building => {
          const {kind, style, facing, ridgeH, x, y, w, h, name, hp, capacity} = building;
          return {kind, style, facing, ridgeH, x, y, w, h, name, hp, capacity,
            appearance: houseAppearance(map, building)};
        }) });
    }
    VIS.init(G.map);
    return { plants, visibility: { rays: VIS.offs, opacity: OPACITY }, battles, sprites: UNIT_SPRITES.m, scale: UNIT_SPRITES.S };
  })()
`, context);

fs.cpSync(path.join(source, 'assets'), path.join(output, 'assets'), { recursive: true,
  filter: file => !file.endsWith('.import') });
require('./audio_export.cjs')(source, output);
const crew = vm.runInNewContext(fs.readFileSync(path.join(source, 'assets/crew/units.js'), 'utf8') + '\nUNIT_SPRITES.m');
for (const [key, sprite] of Object.entries(crew)) {
  sprite.f = sprite.f.replace('assets/units/', 'assets/crew/units/');
  sprites[key] = sprite;
}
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
fs.writeFileSync(path.join(output, 'combat.version'), '5');
