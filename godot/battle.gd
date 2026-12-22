extends Node2D

const Vehicle = preload("res://vehicle.gd")
const BATTLE_PATH := "res://generated/"

var landscape := preload("res://landscape.gd").new()
var cover := preload("res://ground_cover.gd").new()
var fog := preload("res://fog.gd").new()
var feedback := preload("res://order_markers.gd").new()
var grid := AStarGrid2D.new()
var fences := preload("res://fences.gd").new()
var combat := preload("res://combat.gd").new()
var audio := preload("res://battle_audio.gd").new()
var last_motor_move: Dictionary
var vehicles: Array[Vehicle] = []
var orders: Array[Dictionary] = []
var camera := Camera2D.new()
var hud := preload("res://battle_hud.gd").new()
var add_selection := false
var same_type := false
var tile: float
var dragging := false
var drag_start: Vector2
var drag_current: Vector2
var benchmark := false
var benchmark_tick := 0
var benchmark_order_ms := 0.0
var benchmark_previous_us := 0
var frame_times := PackedFloat64Array()
var active_id := "tank-battle"
var title: String
var elapsed := 0.0
var game_speed := 1.0
var deferred_units: Array[Vehicle] = []

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	active_id = get_tree().get_meta("mission", "tank-battle")
	for arg in args:
		if arg.begins_with("--mission="):
			active_id = arg.trim_prefix("--mission=")
	var data: Variant = JSON.parse_string(FileAccess.get_file_as_string(BATTLE_PATH + active_id + ".json"))
	if not data is Dictionary:
		push_error("Run export.cjs before starting this project.")
		get_tree().quit(1)
		return
	tile = data.tile
	game_speed = get_tree().get_meta("game_speed", 1.0)
	if active_id == "demo" and get_tree().has_meta("pair"):
		var menu_data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BATTLE_PATH + "menu.json"))
		data.units = menu_data.pairs[get_tree().get_meta("pair")].units
	title = data.title
	var map_size := Vector2i(data.width, data.height)
	configure_grid(grid, data, map_size)
	fences.setup(data)

	var ground_sprite := landscape.surface(data)
	add_child(ground_sprite)

	add_child(cover)

	var units_layer := Node2D.new()
	units_layer.y_sort_enabled = true
	add_child(units_layer)
	cover.setup(data.cover, units_layer, map_size, tile)
	var atlases := {}
	var catalog: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BATTLE_PATH+"hud.json"))
	hud.add_reserves(data,catalog,get_tree().get_meta("pair","ussr_ger"))
	var graphics: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(BATTLE_PATH + "sprites.json"))
	for entry in data.units:
		var vehicle := Vehicle.new()
		vehicle.world_position = Vector2(entry.x, entry.y)
		vehicle.position = Vehicle.project(vehicle.world_position)
		vehicle.sprite = graphics.sprites[entry.sprite]
		if not atlases.has(entry.sprite):
			atlases[entry.sprite] = load(vehicle.sprite.f)
		vehicle.atlas = atlases[entry.sprite]
		vehicle.default_scale = graphics.scale
		vehicle.facing = entry.angle
		vehicle.turret_angle = entry.angle
		vehicle.stats = entry.combat
		vehicle.navigation = grid
		vehicle.tile_size = tile
		vehicle.card = catalog.cards[entry.combat.get("card",entry.sprite)].duplicate()
		vehicle.card.name = entry.get("name",vehicle.card.name)
		vehicle.supply = int(vehicle.card.get("supply",0))
		vehicle.reserve = entry.get("reserve",0)
		for i in vehicle.stats.weapons.size():
			if i < vehicle.card.ammo.size():
				vehicle.stats.weapons[i].left = vehicle.card.ammo[i]
		vehicle.hold_fire = active_id == "training" and entry.friendly
		vehicle.hp = vehicle.stats.hp
		vehicle.passive = entry.get("practice", false)
		vehicle.speed = entry.speed
		vehicle.vision = entry.vision
		vehicle.friendly = entry.friendly
		vehicle.infantry = entry.infantry
		vehicle.spawn_at = entry.get("spawnAt", 0.0)
		if vehicle.stats.kind == "gun" and not vehicle.passive:
			var crew_key: String = vehicle.stats.faction + "_inf_crew"
			var pose: Dictionary = graphics.sprites[crew_key]
			if not atlases.has(crew_key):
				atlases[crew_key] = load(pose.f)
			vehicle.kneel_atlas = atlases[crew_key]
			vehicle.kneel_frames = pose.kneel
		if vehicle.stats.kind == "gun" and not vehicle.friendly and not vehicle.passive:
			var rifle: String = vehicle.stats.faction + "_inf_rifle"
			vehicle.crew_sprite = graphics.sprites[rifle]
			if not atlases.has(rifle):
				atlases[rifle] = load(vehicle.crew_sprite.f)
			vehicle.crew_atlas = atlases[rifle]
		vehicles.append(vehicle)
		units_layer.add_child(vehicle)
		if vehicle.spawn_at > 0.0:
			vehicle.hide()
			deferred_units.append(vehicle)
	add_map_objects(units_layer, data, graphics)
	landscape.plant(units_layer, data.vegetation)
	fog.setup(data, ground_sprite.transform)
	combat.setup_effects(data, fog)
	add_child(combat)
	if active_id == "tank-battle":
		combat.setup_waves(vehicles, data.flags)
	add_child(fog)
	fog.refresh(vehicles, elapsed)
	cover.refresh_clearance(vehicles, 0.0)
	add_child(feedback)

	camera.position = Vehicle.project(Vector2(data.camera[0], data.camera[1]) * tile)
	camera.zoom = Vector2.ONE * catalog.missions[active_id].zoom
	camera.offset = Vector2(0,65)/camera.zoom
	add_child(camera)
	add_child(audio)
	audio.setup(data, camera)

	var overlay := CanvasLayer.new()
	add_child(overlay)
	overlay.add_child(hud)
	hud.setup(self,data,catalog)
	preload("res://menu_saves.gd").restore(self, get_tree().get_meta("resume_game", {}))
	for unit in vehicles:
		if unit.hp <= 0:
			combat.create_wreck(unit, false)

	if "--combat-test" in args:
		var passed: bool = preload("res://combat_test.gd").run(self)
		print("combat-test ", active_id, ": ", passed)
		get_tree().quit(0 if passed else 1)
	elif "--verify-map" in args:
		var valid := ground_sprite.texture != null and not vehicles.is_empty()
		for vehicle in vehicles:
			valid = valid and vehicle.atlas != null
		print(active_id, ": ", vehicles.size(), " units, ", data.flags.size(), " flags, ",
			data.props.size(), " props, ", data.buildings.size(), " structures")
		get_tree().quit(0 if valid else 1)
	elif "--self-test" in args:
		self_test()
	elif "--benchmark" in args:
		benchmark = true

func configure_grid(nav: AStarGrid2D, data: Dictionary, size: Vector2i) -> void:
	nav.region = Rect2i(Vector2i.ZERO, size)
	nav.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	nav.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	nav.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	nav.update()
	var costs: Array = data.costs.veh
	for y in range(size.y):
		for x in range(size.x):
			var cell := Vector2i(x, y)
			var index := y * size.x + x
			var cost: float = costs[data.terrain[index]]
			if cost <= 0.0:
				nav.set_point_solid(cell)
			else:
				nav.set_point_weight_scale(cell, cost)

func add_map_objects(layer: Node2D, data: Dictionary, graphics: Dictionary) -> void:
	var house_shadows := preload("res://house_shadows.gd").new()
	house_shadows.z_index = -1
	layer.add_child(house_shadows)
	var izba_projection := preload("res://izba_projection.gd").new()
	var textures := {}
	for prop in data.props:
		var key: String = "prop_" + prop.k
		if not graphics.sprites.has(key):
			continue
		var def: Dictionary = graphics.sprites[key]
		if not textures.has(key):
			textures[key] = load(def.f)
		var frame: Array = def.h[0]
		var factor: float = frame[6] if frame.size() > 6 else graphics.scale
		var sprite := Sprite2D.new()
		sprite.texture = textures[key]
		sprite.region_enabled = true
		sprite.region_rect = Rect2(frame[0], frame[1], frame[2], frame[3])
		sprite.centered = false
		sprite.offset = -Vector2(frame[4], frame[5])
		sprite.scale = Vector2.ONE / factor
		if prop.k == "well":
			sprite.scale *= 0.68
		sprite.position = Vehicle.project(Vector2(prop.x, prop.y))
		layer.add_child(sprite)
		if prop.k in ["well", "hay", "rock", "stump", "barrels", "woodpile"]:
			house_shadows.add_prop(sprite)
		if prop.k in ["fence_x", "fence_y"]:
			fences.register(prop, sprite, graphics.sprites[key.replace("fence_", "fencebr_")], graphics.scale)
	var houses: Texture2D = load(BATTLE_PATH + "assets/buildings_houses.webp")
	var forts: Texture2D = load(BATTLE_PATH + "assets/buildings_forts.webp")
	var izbas: Texture2D = load(BATTLE_PATH + "assets/izba_variants.webp")
	for building in data.buildings:
		var fort: bool = building.get("kind") in ["pillbox", "log_bunker"]
		var individual: bool = not fort and building.get("style") in ["izba", "tall_izba"] and izbas != null
		var atlas: Texture2D = forts if fort else (izbas if individual else houses)
		var cell: float = atlas.get_width() / 4.0
		var column: int = mini(int(building.get("facing", 0)), 3) if fort else 0
		var row := 0
		if fort:
			row = 1 if building.kind == "log_bunker" else 0
		elif individual:
			var appearance: Dictionary = building.get("appearance", {})
			column = clampi(int(appearance.get("view", 0 if building.get("ridgeH", true) else 1)), 0, 3)
			row = clampi(int(appearance.get("variant", 4 if building.get("style") == "tall_izba" else 0)), 0, 4)
		else:
			row = 2 if building.get("style") == "barrack" else (1 if building.get("style") == "tall_izba" else 0)
		var sprite := Sprite2D.new()
		sprite.texture = atlas
		sprite.region_enabled = true
		sprite.region_rect = Rect2(column * cell, row * cell, cell, cell)
		sprite.centered = false
		sprite.offset = Vector2(-cell / 2.0, -cell)
		var size: float = 34.0 if fort else (building.w + building.h) * tile
		if not fort and building.get("style") == "barrack":
			size = minf(size, tile * 3.45)
		sprite.scale = Vector2.ONE * size / cell
		var center := Vector2(building.x + building.w * 0.5, building.y + building.h * 0.5) * tile
		sprite.position = Vehicle.project(center) + Vector2(0, 8.0 if fort else size / 4.0)
		if individual:
			izba_projection.align(sprite, building, row, column, tile)
			var footprint := izba_projection.footprint(sprite, row, column)
			var height: float = sprite.get_meta("projected_height")
			house_shadows.add_house(footprint, height, column % 2 == 0)
		elif not fort and building.get("style") in ["izba", "tall_izba"]:
			preload("res://izba_base.gd").new().attach(sprite, row == 1)
		layer.add_child(sprite)

func screen_to_world(point: Vector2) -> Vector2:
	var projected: Vector2 = get_canvas_transform().affine_inverse() * point
	return Vector2(projected.y + projected.x * 0.5, projected.y - projected.x * 0.5)

func unit_at(point: Vector2) -> Vehicle:
	var closest: Vehicle
	var distance := 26.0
	for unit in vehicles:
		if not unit.visible: continue
		var d := point.distance_to(get_canvas_transform() * (unit.position-Vector2(0,7)))
		if d < distance:
			closest = unit
			distance = d
	return closest

func select_units(point: Vector2) -> void:
	hud.inspect = null
	hud.building = null
	var speaker: Vehicle
	if not add_selection:
		for unit in vehicles: unit.selected = false
	var box := Rect2(drag_start,point-drag_start).abs()
	if box.size.x > 5 or box.size.y > 5:
		var inside := vehicles.filter(func(u): return u.controllable() and box.has_point(get_canvas_transform()*u.position))
		var combatants := inside.filter(func(u): return not u.card.truck)
		for unit in (inside if combatants.is_empty() else combatants):
			if not unit.selected and not speaker: speaker = unit
			unit.selected = true
	else:
		var closest := unit_at(point)
		if closest and closest.controllable():
			if same_type:
				for unit in vehicles:
					if unit.controllable() and unit.card.type == closest.card.type and get_viewport_rect().has_point(get_canvas_transform()*unit.position):
						unit.selected = true
			else:
				closest.selected = not (closest.selected and add_selection)
			if closest.selected: speaker = closest
		else:
			hud.inspect = closest
			if not closest: hud.building = hud.house_at(point)
	hud.refresh()
	audio.reply(speaker)

func order_move(target: Vector2, response := "move") -> int:
	var center := Vector2i((target / tile).floor())
	var slots: Array[Vector2i] = []
	for y in range(-10, 11, 2):
		for x in range(-10, 11, 2):
			var cell := center + Vector2i(x, y)
			if grid.region.has_point(cell) and not grid.is_point_solid(cell):
				slots.append(cell)
	slots.sort_custom(func(a: Vector2i, b: Vector2i) -> bool:
		return (a - center).length_squared() < (b - center).length_squared())
	var count := 0
	var speaker: Vehicle
	for vehicle in vehicles:
		if not vehicle.selected or not vehicle.controllable() or count >= slots.size():
			continue
		hud.stop(vehicle)
		orders.append({"vehicle": vehicle, "cell": slots[count]})
		if not speaker: speaker = vehicle
		count += 1
	if count > 0:
		feedback.mark(target)
		audio.reply(speaker, response)
	return count

func plan_routes() -> void:
	var deadline := Time.get_ticks_usec() + 3000
	while not orders.is_empty():
		var order: Dictionary = orders.pop_front()
		var vehicle: Vehicle = order.vehicle
		var start := Vector2i((vehicle.world_position / tile).floor())
		if not vehicle.active():
			continue
		var nav: AStarGrid2D = fences.grid if vehicle.infantry else grid
		var goal: Vector2i = order.cell
		var spacing := tile
		var offset := Vector2(0.5, 0.5)
		if vehicle.infantry:
			start = Vector2i((vehicle.world_position * 2 / tile).round())
			goal = goal * 2 + Vector2i.ONE
			spacing *= 0.5
			offset = Vector2.ZERO
		var points := nav.get_id_path(start, goal, vehicle.infantry)
		var route := PackedVector2Array()
		for i in range(1, points.size()):
			route.append((Vector2(points[i]) + offset) * spacing)
		vehicle.route = route
		vehicle.route_index = 0
		if Time.get_ticks_usec() >= deadline:
			break

func _process(delta: float) -> void:
	if not is_instance_valid(hud) or vehicles.is_empty():
		return
	hud.camera_step(delta)
	elapsed += delta * game_speed
	for i in range(deferred_units.size() - 1, -1, -1):
		if elapsed >= deferred_units[i].spawn_at:
			if deferred_units[i].friendly:
				audio.effect("radio", camera.get_screen_center_position())
			deferred_units[i].show()
			deferred_units.remove_at(i)
	simulate(minf(delta, 0.05) * game_speed)
	hud.update_mission(delta*game_speed)
	if benchmark:
		sample_benchmark()

func simulate(dt: float) -> void:
	for unit in vehicles:
		if unit.service_target: hud.service_step(unit,dt)
		if unit.boarding or unit.carrier: hud.update_passenger(unit)
		if unit.wave_time >= 0 and elapsed >= unit.wave_time:
			unit.wave_time = -1
			if unit.active():
				orders.append({"vehicle":unit, "cell":unit.wave_cell})
	plan_routes()
	for unit in vehicles:
		if unit.spawn_at > elapsed or not unit.active():
			continue
		var before := unit.world_position
		unit.advance(dt)
		if unit.stats.kind == "veh":
			combat.vehicle_effects(unit, before, dt)
		if unit.stats.kind == "veh" and before != unit.world_position:
			if elapsed - float(last_motor_move.get(unit, -INF)) > 0.45:
				audio.motor(unit)
			last_motor_move[unit] = elapsed
			var intact := fences.broken.size()
			fences.crush(unit.world_position, unit.stats.radius)
			for i in range(intact, fences.broken.size()):
				var breach := Vector2(fences.broken[i]) * tile * 0.5
				if combat.seen(breach):
					combat.surface_hit(breach, 0.55, before.direction_to(unit.world_position))
	fog.refresh(vehicles, elapsed)
	cover.refresh_clearance(vehicles, dt)
	combat.step(self, dt)

func _draw() -> void:
	if dragging:
		var box := Rect2(get_canvas_transform().affine_inverse() * drag_start,
			(get_canvas_transform().affine_inverse() * drag_current) -
			(get_canvas_transform().affine_inverse() * drag_start)).abs()
		draw_rect(box, Color(0.65, 0.9, 0.5, 0.16))
		draw_rect(box, Color("a6e680"), false, 1.5 / camera.zoom.x)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		match event.button_index:
			MOUSE_BUTTON_LEFT:
				if event.pressed:
					if hud.mode:
						hud.point_order(screen_to_world(event.position),event.shift_pressed)
						return
					add_selection = event.shift_pressed
					same_type = event.double_click
					drag_start = event.position
					drag_current = event.position
				elif dragging:
					select_units(event.position)
				dragging = event.pressed
				queue_redraw()
			MOUSE_BUTTON_RIGHT:
				if event.pressed:
					var target = unit_at(event.position)
					hud.right_click(screen_to_world(event.position),target if target else hud.house_at(event.position),event.ctrl_pressed)
			MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN:
				if event.pressed:
					var mult := 1.12 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0 / 1.12
					camera.zoom = Vector2.ONE * clampf(camera.zoom.x * mult, 0.25, 1.9)
					camera.offset = Vector2(0,65)/camera.zoom
	elif event is InputEventMouseMotion and dragging:
		drag_current = event.position
		queue_redraw()

func issue_test_order() -> int:
	for vehicle in vehicles:
		vehicle.selected = vehicle.controllable()
	return order_move(Vector2(84.0, 64.0) * tile)

func self_test() -> void:
	var first := vehicles[0]
	var before := first.world_position
	var count := issue_test_order()
	while not orders.is_empty():
		plan_routes()
	var routes := 0
	for vehicle in vehicles:
		if vehicle.friendly and not vehicle.route.is_empty():
			routes += 1
		for i in range(120):
			vehicle.advance(1.0 / 60.0)
	var passed := vehicles.size() == 78 and count == 39 and routes == 39 and first.world_position.distance_to(before) > 1.0
	print("self-test: %d vehicles, %d routes, moved %.1f world pixels" % [
		vehicles.size(), routes, first.world_position.distance_to(before)])
	get_tree().quit(0 if passed else 1)

func sample_benchmark() -> void:
	var now := Time.get_ticks_usec()
	benchmark_tick += 1
	if benchmark_tick == 15:
		var started := Time.get_ticks_usec()
		var count := issue_test_order()
		benchmark_order_ms = (Time.get_ticks_usec() - started) / 1000.0
		if count != 39:
			get_tree().quit(1)
	elif benchmark_tick > 15:
		frame_times.append((now - benchmark_previous_us) / 1000.0)
		if frame_times.size() == 60:
			frame_times.sort()
			print("Godot frame_ms median=%.3f p95=%.3f max=%.3f order_ms=%.3f pending=%d" % [
				frame_times[29], frame_times[56], frame_times[-1], benchmark_order_ms, orders.size()])
			get_tree().quit(0 if orders.is_empty() else 1)
	benchmark_previous_us = now

