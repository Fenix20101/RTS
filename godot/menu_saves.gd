extends RefCounted

const PATH := "user://battle-%d.sav"

static func snapshot(battle, title: String) -> Dictionary:
	var units := []
	for v in battle.vehicles:
		units.append([v.world_position, v.facing, v.selected, v.route, v.route_index, v.walk_distance])
	var pending := []
	for order in battle.orders:
		pending.append([battle.vehicles.find(order.vehicle), order.cell])
	return {"version":1, "name":title, "mission":battle.active_id,
		"pair":battle.get_tree().get_meta("pair","ussr_ger"),
		"date":Time.get_datetime_string_from_system(false,true),
		"camera":battle.camera.position, "zoom":battle.camera.zoom,
		"elapsed":battle.elapsed, "units":units, "orders":pending,
		"fog":battle.fog.mask.get_data()}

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
	if state.units.size() != battle.vehicles.size() or state.fog.size() != battle.fog.mask.get_data_size():
		push_error("Incompatible mission version")
		return
	battle.camera.position = state.camera
	battle.camera.zoom = state.zoom
	battle.elapsed = state.elapsed
	battle.fog.mask.set_data(battle.fog.bounds.size.x, battle.fog.bounds.size.y, false, Image.FORMAT_RGBA8, state.fog)
	battle.fog.dirty = true
	for i in state.units.size():
		var unit = battle.vehicles[i]
		var entry = state.units[i]
		unit.world_position = entry[0]
		unit.position = unit.project(entry[0])
		unit.facing = entry[1]
		unit.selected = entry[2]
		unit.route = entry[3]
		unit.route_index = entry[4]
		unit.walk_distance = entry[5]
		if unit.spawn_at <= state.elapsed:
			unit.show()
			battle.deferred_units.erase(unit)
	for order in state.orders:
		battle.orders.append({"vehicle":battle.vehicles[order[0]], "cell":order[1]})
	battle.fog.refresh(battle.vehicles,battle.elapsed)
