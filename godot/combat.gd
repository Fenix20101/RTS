extends "res://battle_effects.gd"

var scan_in := 0.0
var sound

func setup_waves(units: Array[Vehicle], flags: Array) -> void:
	var slots := [0, 0, 0]
	for unit in units:
		if unit.friendly:
			continue
		var wing := 0
		for i in range(1, flags.size()):
			if absf(unit.world_position.y / unit.tile_size - flags[i].y) < absf(unit.world_position.y / unit.tile_size - flags[wing].y):
				wing = i
		var slot: int = slots[wing]
		slots[wing] += 1
		var flag: Dictionary = flags[wing]
		unit.wave_time = 18 + 5 * wing
		unit.wave_cell = Vector2i(flag.x, flag.y)
		unit.wave_cell += Vector2i(11, 3) if unit.card.get("truck", false) else Vector2i(3 - 2 * floori(slot / 5.0), slot % 5 * 2 - 4)

func scan(unit: Vehicle, battle) -> void:
	unit.target_unit = null
	var best := INF
	for other: Vehicle in battle.vehicles:
		if unit.hold_fire and other != unit.focus_unit: continue
		if other.friendly == unit.friendly or other.hp <= 0 or other.carrier or other.spawn_at > battle.elapsed:
			continue
		var distance := unit.world_position.distance_squared_to(other.world_position)
		if (distance >= best and other != unit.focus_unit) or distance > pow((unit.vision + 3) * battle.tile, 2):
			continue
		if not battle.fog.sees(unit, other):
			continue
		for w in unit.stats.weapons:
			if w.get("left") == 0: continue
			if distance > pow(w.range * battle.tile, 2):
				continue
			if other.stats.kind == "veh":
				if w.type == "frag" or (w.type == "bullet" and w.get("pen", 0) < other.stats.armor):
					continue
			elif w.type == "ap" and not w.has("softDmg"):
				continue
			unit.target_unit = other
			unit.weapon = w
			if other == unit.focus_unit: return
			best = distance
			break

func step(battle, dt: float) -> void:
	sound = battle.audio
	for flight in projectiles:
		if flight.kind == "arty" and not flight.get("whistled", false) and flight.time + dt >= flight.duration - 0.9:
			flight.whistled = true
			sound.effect("whistle", Vehicle.project(flight.b))
	tick_effects(dt)
	scan_in -= dt
	var rescan := scan_in <= 0
	if rescan:
		scan_in = 0.4
	for unit: Vehicle in battle.vehicles:
		if not unit.active() or unit.spawn_at > battle.elapsed or unit.stats.weapons.is_empty():
			continue
		unit.cooldown = maxf(0, unit.cooldown - dt * unit.crew_efficiency())
		if unit.setup_remaining > 0:
			unit.setup_remaining = maxf(0, unit.setup_remaining - dt)
		if is_finite(unit.face_order): continue
		if unit.ground_order.is_finite():
			if unit.setup_remaining <= 0: area_order(unit,battle,dt)
			continue
		if unit.hold_fire and not unit.focus_unit:
			unit.target_unit = null
			continue
		if rescan:
			scan(unit, battle)
		var enemy: Vehicle = unit.target_unit
		var w := unit.weapon
		if not enemy or enemy.hp <= 0 or enemy.carrier or w.get("left")==0 or unit.world_position.distance_to(enemy.world_position) > w.range * battle.tile or not battle.fog.sees(unit, enemy):
			unit.target_unit = null
			if unit.stats.turret and unit.route_index < unit.route.size():
				aim(unit, unit.facing, dt)
			continue
		if unit.setup_remaining > 0: continue
		if not unit.stats.turret and unit.route_index < unit.route.size() and not unit.pause_to_fire():
			continue
		var angle := (enemy.world_position - unit.world_position).angle()
		if not aim(unit, angle, dt) or unit.cooldown > 0:
			continue
		unit.cooldown = w.reload
		if w.get("left") != null: w.left -= 1
		var shot := launch(unit, w, enemy.world_position, enemy)
		shot.audio_weapon = w
		sound.fire(w, Vehicle.project(shot.a), battle.game_speed)
		var damage: float = w.dmg if enemy.stats.kind == "veh" else w.get("softDmg", w.dmg)
		var ricochet: bool = w.type == "ap" and w.get("pen", 0) < enemy.stats.armor
		if ricochet:
			damage *= 0.25
		apply_hit(unit,enemy,damage,shot)

func impact(shot: Dictionary) -> void:
	if sound and shot.has("audio_weapon"):
		sound.impact(shot.audio_weapon, Vehicle.project(shot.b), shot.ricochet)
	if sound:
		for unit: Vehicle in shot.wrecks:
			if not unit.infantry:
				sound.effect("explode" if unit.stats.kind == "veh" else "explode_small", unit.position)
	super.impact(shot)

func apply_hit(unit: Vehicle, enemy: Vehicle, damage: float, shot := {}) -> void:
	if enemy.hp <= 0:
		return
	if enemy.dug: damage *= 0.5
	elif enemy.is_prone() and shot.get("kind") == "bullet" and unit.world_position.distance_to(enemy.world_position) > 2 * enemy.tile_size:
		damage *= 0.75
	enemy.hp = maxf(0, enemy.hp - damage)
	enemy.react_to_fire()
	enemy.queue_redraw()
	if enemy.hp <= 0:
		unit.kills += 1
		enemy.selected = false
		enemy.route.clear()
		if not shot.is_empty():
			prepare_wreck(enemy)
		enemy.hide()
		if not shot.is_empty():
			shot.wrecks.append(enemy)
		if unit.focus_unit == enemy: unit.focus_unit = null

func area_order(unit: Vehicle,battle,dt: float) -> void:
	var w: Dictionary = unit.stats.weapons[int(unit.card.mainIndex)]
	var point := unit.ground_order
	if w.get("left") == 0:
		unit.ground_order = Vector2.INF
		return
	if not aim(unit,(point-unit.world_position).angle(),dt) or unit.cooldown > 0: return
	unit.cooldown = w.reload
	if w.get("left") != null: w.left -= 1
	var shot := launch(unit, w, point)
	shot.audio_weapon = w
	sound.fire(w, Vehicle.project(shot.a), battle.game_speed)
	for other: Vehicle in battle.vehicles:
		if other.friendly != unit.friendly and other.visible and other.world_position.distance_to(point) <= battle.tile:
			apply_hit(unit,other,w.get("softDmg",w.dmg),shot)

func aim(unit: Vehicle, angle: float, dt: float) -> bool:
	var previous := unit.turret_angle if unit.stats.turret else unit.facing
	var next := angle if unit.infantry else rotate_toward(previous, angle, unit.stats.turn * unit.crew_efficiency() * dt)
	if unit.stats.turret:
		unit.turret_angle = next
	else:
		unit.facing = next
	if previous != next:
		unit.queue_redraw()
	return absf(angle_difference(next, angle)) < 0.06

