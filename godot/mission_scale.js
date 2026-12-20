// Godot mission deployment: reinforce the existing formations before export.
function expandDeployment(id) {
  const map = G.map;
  const original = G.units.slice();
  const occupied = new Set(original.map(u => map.idx(u.tileX, u.tileY)));
  const place = (type, side, faction, x, y, angle, practice = false) => {
    const cls = BASE[type].cls;
    const tile = map.nearestPassable(Math.round(x), Math.round(y), cls, 12,
      (tx, ty) => !occupied.has(map.idx(tx, ty)) && !map.wireT?.[map.idx(tx, ty)]);
    if (!tile) throw Error('Cannot place reinforcement in ' + id);
    occupied.add(map.idx(...tile));
    const u = new Unit(type, side, (tile[0] + 0.5) * TILE, (tile[1] + 0.5) * TILE, angle, faction);
    u.practiceTarget = practice;
    if (practice) u.name = 'Мишень · ' + u.name;
    G.units.push(u);
  };
  const section = ['rifle', 'rifle', 'rifle', 'smg', 'mg', 'at', 'medic'];
  if (id === 'tank-battle') {
    for (const flag of G.mission.flags) for (const side of ['player', 'enemy']) {
      const west = side === 'player', direction = west ? 1 : -1;
      const faction = G.sides[side].faction, angle = west ? 0 : Math.PI;
      const x = west ? 29 : map.W - 30;
      section.forEach((type, i) => place(type, side, faction,
        x + direction * Math.floor(i / 4) * 2, flag.y - 6 + (i % 4) * 4, angle));
      for (const y of [flag.y - 8, flag.y + 8]) {
        place('medium', side, faction, x - direction * 5, y, angle);
      }
    }
    return;
  }
  // Keep the original groups and add a second infantry line with room to move.
  for (const u of original) {
    if (u.cls !== 'inf' || u.practiceTarget) continue;
    const direction = u.side === 'player' && G.sides.player.faction !== 'ger' ? -1 : 1;
    place(u.type, u.side, u.faction, u.tileX + direction * 3, u.tileY + 2, u.angle);
  }
  if (id === 'campaign-ger') {
    const anchor = original.find(u => u.side === 'player');
    section.forEach((type, i) => place(type, 'player', anchor.faction,
      anchor.tileX + 5 + Math.floor(i / 4) * 2, anchor.tileY - 5 + (i % 4) * 3, anchor.angle));
  }
  if (id === 'training') {
    for (const faction in FACTIONS) {
      const target = original.find(u => u.practiceTarget && u.faction === faction);
      for (let i = 0; i < 4; i++) place('rifle', 'enemy', faction, target.tileX + 4, target.tileY - 3 + i * 2, Math.PI, true);
    }
  }
  if (G.mission.drops?.length) {
    const initial = G.mission.drops.slice();
    for (const drop of initial) occupied.add(map.idx(drop.x, drop.y));
    for (const drop of initial) {
      const tile = map.nearestPassable(drop.x - 3, drop.y + 2, 'inf', 12,
        (x, y) => !occupied.has(map.idx(x, y)));
      if (!tile) throw Error('Cannot place parachute reinforcement');
      occupied.add(map.idx(...tile));
      G.mission.drops.push({ ...drop, x: tile[0], y: tile[1], land: drop.land + 1 });
    }
  }
}

function deploymentBriefing(mission, id) {
  let html = mission.briefing();
  if (id === 'tank-battle') html = html.replace('36 танков: 12 лёгких, 18 средних и 6 тяжёлых',
    '42 танка: 12 лёгких, 24 средних и 6 тяжёлых');
  const infantry = side => G.units.filter(u => u.side === side && u.cls === 'inf').length +
    (side === 'player' ? (mission.drops?.length || 0) : 0);
  html += '<p>Начальный состав пехоты: свои — ' + infantry('player') +
    ', противник — ' + infantry('enemy') + '.</p>';
  if (mission.waves) html += '<p>Каждую немецкую волну сопровождают шесть пехотинцев.</p>';
  if (mission.reserve) html += '<p>В контратаке участвует дополнительное отделение из пяти пехотинцев.</p>';
  return html;
}
