extends Node2D

const Vehicle = preload("res://vehicle.gd")
const BATTLE_PATH := "res://generated/"

var landscape := preload("res://landscape.gd").new()
var fog := preload("res://fog.gd").new()
var feedback := preload("res://order_markers.gd").new()
var grid := AStarGrid2D.new()
var infantry_grid := AStarGrid2D.new()
var vehicles: Array[Vehicle] = []
var orders: Array[Dictionary] = []
var camera := Camera2D.new()
var hud := Label.new()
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
	configure_grid(grid, data, map_size, false)
	configure_grid(infantry_grid, data, map_size, true)

	var ground_sprite := landscape.surface(data)
	add_child(ground_sprite)

	var units_layer := Node2D.new()
	units_layer.y_sort_enabled = true
	add_child(units_layer)
	var atlases := {}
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
		vehicle.speed = entry.speed
		vehicle.vision = entry.vision
		vehicle.friendly = entry.friendly
		vehicle.infantry = entry.infantry
		vehicle.spawn_at = entry.get("spawnAt", 0.0)
		vehicles.append(vehicle)
		units_layer.add_child(vehicle)
		if vehicle.spawn_at > 0.0:
			vehicle.hide()
			deferred_units.append(vehicle)
	add_map_objects(units_layer, data, graphics)
	landscape.plant(units_layer, data.vegetation)
	fog.setup(data, ground_sprite.transform)
	add_child(fog)
	fog.refresh(vehicles, elapsed)
	add_child(feedback)

	for flag in data.flags:
		var label := Label.new()
		label.text = flag.id
		label.position = Vehicle.project(Vector2(flag.x + 0.5, flag.y + 0.5) * tile)
		label.add_theme_color_override("font_color", Color("ebd68a"))
		add_child(label)

	camera.position = Vehicle.project(Vector2(data.camera[0], data.camera[1]) * tile)
	camera.zoom = Vector2.ONE * 0.72
	add_child(camera)

	var overlay := CanvasLayer.new()
	add_child(overlay)
	hud.position = Vector2(14, 8)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.add_theme_color_override("font_shadow_color", Color.BLACK)
	hud.add_theme_constant_override("shadow_offset_x", 1)
	hud.add_theme_constant_override("shadow_offset_y", 2)
	overlay.add_child(hud)
	preload("res://menu_saves.gd").restore(self, get_tree().get_meta("resume_game", {}))

	if "--verify-map" in args:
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

func configure_grid(nav: AStarGrid2D, data: Dictionary, size: Vector2i, infantry: bool) -> void:
	nav.region = Rect2i(Vector2i.ZERO, size)
	nav.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	nav.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	nav.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	nav.update()
	var costs: Array = data.costs.inf if infantry else data.costs.veh
	for y in range(size.y):
		for x in range(size.x):
			var cell := Vector2i(x, y)
			var index := y * size.x + x
			var cost: float = costs[data.terrain[index]]
			if cost <= 0.0 or (infantry and data.wire[index] != 0):
				nav.set_point_solid(cell)
			else:
				nav.set_point_weight_scale(cell, cost)

func add_map_objects(layer: Node2D, data: Dictionary, graphics: Dictionary) -> void:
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
		sprite.position = Vehicle.project(Vector2(prop.x, prop.y))
		layer.add_child(sprite)
	var houses: Texture2D = load(BATTLE_PATH + "assets/buildings_houses.webp")
	var forts: Texture2D = load(BATTLE_PATH + "assets/buildings_forts.webp")
	for building in data.buildings:
		var fort: bool = building.get("kind") in ["pillbox", "log_bunker"]
		var atlas: Texture2D = forts if fort else houses
		var cell: float = atlas.get_width() / 4.0
		var column: int = mini(int(building.get("facing", 0)), 3) if fort else 0
		var row := 0
		if fort:
			row = 1 if building.kind == "log_bunker" else 0
		else:
			row = 2 if building.get("style") == "barrack" else (1 if building.get("style") == "tall_izba" else 0)
		var sprite := Sprite2D.new()
		sprite.texture = atlas
		sprite.region_enabled = true
		sprite.region_rect = Rect2(column * cell, row * cell, cell, cell)
		sprite.centered = false
		sprite.offset = Vector2(-cell / 2.0, -cell)
		var size: float = 34.0 if fort else (building.w + building.h) * tile
		sprite.scale = Vector2.ONE * size / cell
		var center := Vector2(building.x + building.w * 0.5, building.y + building.h * 0.5) * tile
		sprite.position = Vehicle.project(center) + Vector2(0, 8.0 if fort else size / 4.0)
		layer.add_child(sprite)

func screen_to_world(point: Vector2) -> Vector2:
	var projected: Vector2 = get_canvas_transform().affine_inverse() * point
	return Vector2(projected.y + projected.x * 0.5, projected.y - projected.x * 0.5)

func select_units(point: Vector2) -> void:
	var box := Rect2(drag_start, point - drag_start).abs()
	var closest: Vehicle
	var distance := 28.0
	for vehicle in vehicles:
		vehicle.selected = false
		if not vehicle.friendly or not vehicle.visible:
			continue
		var screen_point: Vector2 = get_canvas_transform() * vehicle.position
		if drag_start.distance_to(point) > 5.0:
			vehicle.selected = box.has_point(screen_point)
		elif screen_point.distance_to(point) < distance:
			closest = vehicle
			distance = screen_point.distance_to(point)
	if closest:
		closest.selected = true

func order_move(target: Vector2) -> int:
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
	for vehicle in vehicles:
		if not vehicle.selected or not vehicle.visible or count >= slots.size():
			continue
		vehicle.route = PackedVector2Array()
		for i in range(orders.size() - 1, -1, -1):
			if orders[i].vehicle == vehicle:
				orders.remove_at(i)
		orders.append({"vehicle": vehicle, "cell": slots[count]})
		count += 1
	if count > 0:
		feedback.mark(target)
	return count

func plan_routes() -> void:
	var deadline := Time.get_ticks_usec() + 3000
	while not orders.is_empty():
		var order: Dictionary = orders.pop_front()
		var vehicle: Vehicle = order.vehicle
		var start := Vector2i((vehicle.world_position / tile).floor())
		var nav: AStarGrid2D = infantry_grid if vehicle.infantry else grid
		var points := nav.get_id_path(start, order.cell)
		var route := PackedVector2Array()
		for i in range(1, points.size()):
			route.append((Vector2(points[i]) + Vector2(0.5, 0.5)) * tile)
		vehicle.route = route
		vehicle.route_index = 0
		if Time.get_ticks_usec() >= deadline:
			break

func _process(delta: float) -> void:
	if not is_instance_valid(hud) or vehicles.is_empty():
		return
	var movement := Vector2(
		float(Input.is_physical_key_pressed(KEY_D) or Input.is_physical_key_pressed(KEY_RIGHT)) -
		float(Input.is_physical_key_pressed(KEY_A) or Input.is_physical_key_pressed(KEY_LEFT)),
		float(Input.is_physical_key_pressed(KEY_S) or Input.is_physical_key_pressed(KEY_DOWN)) -
		float(Input.is_physical_key_pressed(KEY_W) or Input.is_physical_key_pressed(KEY_UP)))
	camera.position += movement * (420.0 * delta / camera.zoom.x)
	elapsed += delta * game_speed
	for i in range(deferred_units.size() - 1, -1, -1):
		if elapsed >= deferred_units[i].spawn_at:
			deferred_units[i].show()
			deferred_units.remove_at(i)
	plan_routes()
	for vehicle in vehicles:
		vehicle.advance(minf(delta, 0.05) * game_speed)
	fog.refresh(vehicles, elapsed)
	hud.text = "%s  |  Юнитов %d  |  Кадр %.1f мс  |  Маршрутов %d\nЛКМ или рамка — выбор, Ctrl+A — все, ПКМ — движение, WASD — камера, F5 — сохранить, Esc — меню" % [
		title, vehicles.size(), delta * 1000.0, orders.size()]
	if benchmark:
		sample_benchmark()

func _draw() -> void:
	if dragging:
		var box := Rect2(get_canvas_transform().affine_inverse() * drag_start,
			(get_canvas_transform().affine_inverse() * drag_current) -
			(get_canvas_transform().affine_inverse() * drag_start)).abs()
		draw_rect(box, Color(0.65, 0.9, 0.5, 0.16))
		draw_rect(box, Color("a6e680"), false, 1.5 / camera.zoom.x)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and event.keycode == KEY_F5:
		dragging = false
		get_tree().paused = true
		var dialog := preload("res://menu.gd").new()
		dialog.battle = self
		hud.get_parent().add_child(dialog)
		return
	if event is InputEventKey and event.pressed and event.physical_keycode == KEY_ESCAPE:
		get_tree().change_scene_to_file("res://menu.tscn")
	elif event is InputEventKey and event.pressed and not event.echo and event.ctrl_pressed and event.physical_keycode == KEY_A:
		for vehicle in vehicles:
			vehicle.selected = vehicle.friendly and vehicle.visible
	elif event is InputEventMouseButton:
		match event.button_index:
			MOUSE_BUTTON_LEFT:
				if event.pressed:
					drag_start = event.position
					drag_current = event.position
				elif dragging:
					select_units(event.position)
				dragging = event.pressed
				queue_redraw()
			MOUSE_BUTTON_RIGHT:
				if event.pressed:
					order_move(screen_to_world(event.position))
			MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN:
				if event.pressed:
					var mult := 1.12 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0 / 1.12
					camera.zoom = Vector2.ONE * clampf(camera.zoom.x * mult, 0.25, 1.9)
	elif event is InputEventMouseMotion and dragging:
		drag_current = event.position
		queue_redraw()

func issue_test_order() -> int:
	for vehicle in vehicles:
		vehicle.selected = vehicle.friendly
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

