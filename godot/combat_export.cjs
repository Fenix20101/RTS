// Shared by the mission and faction-pair exporters.
module.exports = function combat(unit) {
  const tpl = unit.tpl;
  return {
    card: unit.faction + (tpl.cls === 'inf' ? '_inf_' : '_') + unit.type,
    kind: tpl.cls, hp: tpl.hp, radius: unit.radius, empty: unit.needsCrew,
    faction: unit.faction, motor: tpl.truck ? 'truck' : (tpl.tankTier || unit.type),
    radio: unit.hasTurret && !tpl.wheeled,
    hullTurn: tpl.turn || 1, accel: tpl.accel || 0.5,
    turn: tpl.turretTurn || tpl.turn || 1, turret: unit.hasTurret,
    armor: tpl.armor ? Math.min(tpl.armor.s, tpl.armor.r) : 0,
    weapons: tpl.weaponDefs.map(({type, range, reload, dmg, softDmg, pen, burst, gap, snd, indirect,
      speed, rocket, thrown, muzzle, splash, softSplash}) =>
      ({type, range, reload, dmg, softDmg, pen, burst, gap, snd, indirect, speed, rocket, thrown,
        muzzle, splash, softSplash, grenadeStyle: thrown && unit.faction === 'ger' ? 'stick' : undefined}))
  };
};
