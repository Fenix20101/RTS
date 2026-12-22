extends RefCounted

const PATH := "user://battle-%d.sav"

static func snapshot(battle, title: String) -> Dictionary:
	var units := []
	var targets: Array = Array(battle.vehicles) + battle.hud.shelters
	for v in battle.vehicles:
		units.append([v.world_position, v.facing, v.selected, v.route, v.route_index, v.walk_distance,
			v.hp, v.turret_angle, v.cooldown, v.wave_time,
			{"squad":v.squad,"hold_fire":v.hold_fire,"stance":v.stance,
			"reaction_delay":v.reaction_delay,"under_fire":v.under_fire,"dug":v.dug,
			"dig_time":v.dig_time,"attack_move":v.attack_move,"ground_order":v.ground_order,
			"drive":v.drive_speed,"face":v.face_order,"setup":v.setup_remaining,"kills":v.kills,"spawn_at":v.spawn_at,"carrier":targets.find(v.carrier),
			"boarding":targets.find(v.boarding),"focus_unit":targets.find(v.focus_unit),
			"service_target":targets.find(v.service_target),"supply":v.supply,"service_timer":v.service_timer,
			"ammo":v.stats.weapons.map(func(w): return w.get("left"))}])
	var pending := []
	for order in battle.orders:
		pending.append([battle.vehicles.find(order.vehicle), order.cell])
	return {"version":1, "name":title, "mission":battle.active_id,
		"pair":battle.get_tree().get_meta("pair","ussr_ger"),
		"date":Time.get_datetime_string_from_system(false,true),
		"camera":battle.camera.position, "zoom":battle.camera.zoom,
		"elapsed":battle.elapsed, "units":units, "orders":pending,
		"hud":{"flags":battle.hud.flags,"objectives":battle.hud.objectives,"hold":battle.hud.hold,
			"wave":battle.hud.wave,"wave_at":battle.hud.wave_at,"speed":battle.game_speed},
		"broken":battle.fences.broken.duplicate(), "fog":battle.fog.mask.get_data()}

static func write(slot: int, state: Dictionary) -> Error:
	var path := PATH % slot
	var file := FileAccess.open(path + ".tmp", FileAccess.WRITE)
	if not file:
		return FileAccess.get_open_error()
	var bytes := var_to_bytes(state)
	file.store_buffer(bytes)
	file.store_buffer(_digest(bytes))
	file.flush()
	var error := file.get_error()
	file.close()
	if error != OK:
		return error
	return DirAccess.rename_absolute(path + ".tmp", path)

static func _digest(bytes: PackedByteArray) -> PackedByteArray:
	var hash_context := HashingContext.new()
	hash_context.start(HashingContext.HASH_SHA256)
	hash_context.update(bytes)
	return hash_context.finish()

static func read(slot: int) -> Dictionary:
	var path := PATH % slot
	if not FileAccess.file_exists(path):
		return {}
	var raw := FileAccess.get_file_as_bytes(path)
	if raw.size() > 32:
		var bytes := raw.slice(0, -32)
		if _digest(bytes) == raw.slice(-32):
			var state = bytes_to_var(bytes)
			if state is Dictionary and state.get("version") == 1:
				return state
	return {"broken":true}

static func restore(battle, state: Dictionary) -> void:
	if state.is_empty():
		return
	battle.get_tree().remove_meta("resume_game")
	var legacy_crossing: bool = battle.active_id == "demo" and state.units.size() == battle.vehicles.filter(func(u): return u.reserve==0).size()
	var compatible: bool = legacy_crossing or state.units.size() == battle.vehicles.size() or (not state.has("hud") and state.units.size() == battle.vehicles.filter(func(u): return u.reserve==0).size())
	if not compatible or state.fog.size() != battle.fog.mask.get_data_size():
		push_error("Incompatible mission version")
		return
	battle.camera.position = state.camera
	battle.camera.zoom = state.zoom
	battle.camera.offset = Vector2(0,65)/state.zoom
	if state.has("hud"):
		battle.hud.flags.assign(state.hud.flags)
		battle.hud.objectives.assign(state.hud.objectives)
		battle.hud.hold = state.hud.hold
		battle.hud.wave = state.hud.wave
		battle.hud.wave_at = state.hud.wave_at
		battle.game_speed = state.hud.speed
	battle.elapsed = state.elapsed
	battle.fog.mask.set_data(battle.fog.bounds.size.x, battle.fog.bounds.size.y, false, Image.FORMAT_RGBA8, state.fog)
	battle.fog.dirty = true
	for edge in state.get("broken", []):
		battle.fences.destroy(edge)
	var targets: Array = battle.vehicles.slice(0,state.units.size()) + battle.hud.shelters
	for i in state.units.size():
		var unit = battle.vehicles[i]
		var entry = state.units[i]
		unit.world_position = entry[0]
		unit.position = unit.project(entry[0])
		unit.facing = entry[1]
		unit.turret_angle = unit.facing
		unit.route = entry[3]
		unit.route_index = entry[4]
		unit.walk_distance = entry[5]
		if entry.size() >= 10:
			unit.hp = entry[6]
			unit.turret_angle = entry[7]
			unit.cooldown = entry[8]
			unit.wave_time = entry[9]
		elif unit.infantry and unit.route_index < unit.route.size():
			# Old routes may cross fences.
			battle.orders.append({"vehicle":unit, "cell":Vector2i((unit.route[-1] / battle.tile).floor())})
			unit.route.clear()
		if entry.size()>10:
			var extra = entry[10]
			unit.drive_speed = extra.get("drive", 0.0)
			unit.face_order = extra.get("face", INF)
			unit.reaction_delay = extra.get("reaction_delay", 0.0)
			unit.under_fire = extra.get("under_fire", 0.0)
			unit.setup_remaining = extra.get("setup", 0.0)
			for key in ["squad","hold_fire","stance","dug","dig_time","attack_move","ground_order","kills","spawn_at"]:
				unit.set(key,extra[key])
			for key in ["carrier","boarding","focus_unit"]:
				if extra[key]>=0 and extra[key]<targets.size(): unit.set(key,targets[extra[key]])
			unit.supply = extra.get("supply",unit.supply)
			unit.service_timer = extra.get("service_timer",0.0)
			if extra.get("service_target",-1)>=0: unit.service_target = targets[extra.service_target]
			if unit.carrier: unit.carrier.passengers.append(unit)
			for j in mini(extra.ammo.size(),unit.stats.weapons.size()):
				unit.stats.weapons[j].left = extra.ammo[j]
	# Resolve passenger links before checking whether a gun can keep its orders.
	for i in state.units.size():
		var unit = battle.vehicles[i]
		var entry = state.units[i]
		if not unit.active():
			unit.route.clear()
		unit.visible = unit.hp > 0 and unit.spawn_at <= state.elapsed and not unit.carrier
		unit.selected = entry[2] and unit.controllable()
		if unit.spawn_at <= state.elapsed:
			battle.deferred_units.erase(unit)
	for order in state.orders:
		if battle.vehicles[order[0]].active():
			battle.orders.append({"vehicle":battle.vehicles[order[0]], "cell":order[1]})
	battle.fog.refresh(battle.vehicles,battle.elapsed)
	battle.hud.refresh()
