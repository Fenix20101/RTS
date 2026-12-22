extends Node2D

var world_position: Vector2
var facing: float
var speed: float
var drive_speed := 0.0
var navigation: AStarGrid2D
var tile_size := 24.0
var face_order := INF
var vision: float
var friendly: bool
var infantry := false
var stats: Dictionary
var card: Dictionary
var squad := 0
var reserve := 0
var stance := ""
var reaction_delay := 0.0
var under_fire := 0.0
var hold_fire := false
var attack_move := false
var dig_time := 0.0
var dug := false
var kills := 0
var ground_order := Vector2.INF
var focus_unit: Node2D
var setup_remaining := 0.0
var passengers: Array = []
var boarding: Node2D
var service_target: Node2D
var service_timer := 0.0
var service_repath := 0.0
var supply := 0
var carrier: Node2D:
	set(value):
		if carrier: carrier.queue_redraw()
		carrier = value
		if carrier: carrier.queue_redraw()
var hp: float
var passive := false
var turret_angle: float
var cooldown := 0.0
var target_unit: Node2D
var weapon: Dictionary
var wave_time := -1.0
var wave_cell: Vector2i
var spawn_at := 0.0
var walk_distance := 0.0
var walking := false
var route := PackedVector2Array()
var route_index := 0
var kneel_frames: Array
var kneel_atlas: Texture2D
var crew_sprite: Dictionary
var crew_atlas: Texture2D
var atlas: Texture2D
var sprite: Dictionary
var default_scale: float
var selected := false:
	set(value):
		selected = value and controllable()
		queue_redraw()

func crew_efficiency() -> float:
	if not friendly or stats.kind != "gun":
		return 1.0
	if card.capacity == 2:
		return passengers.size() * 0.5
	return minf(1.0, passengers.size() * 0.35)

func active() -> bool:
	return hp > 0 and not passive and crew_efficiency() > 0 and carrier == null

func controllable() -> bool:
	return friendly and visible and active()

func pause_to_fire() -> bool:
	return target_unit != null and (not hold_fire or focus_unit != null) and not boarding and not service_target and (attack_move or not stats.turret)

func turn_hull(angle: float, delta: float) -> void:
	var previous := direction()
	var rate: float = stats.hullTurn * (1.0 - 0.65 * drive_speed / maxf(speed, 1.0))
	facing = rotate_toward(facing, angle, rate * delta)
	if previous != direction():
		queue_redraw()

func drive(offset: Vector2, delta: float) -> void:
	var last := route_index == route.size() - 1
	var distance := offset.length()
	if distance < (1.0 if last else 4.0):
		route_index += 1
		if last: drive_speed = 0.0
		return
	var angle := offset.angle()
	var error := absf(angle_difference(facing, angle))
	var acceleration: float = stats.accel * tile_size
	var brake := acceleration * 2.4
	# Brake along the old heading before pivoting for a sharp turn.
	if error < 1.05 or drive_speed <= 1.0:
		turn_hull(angle, delta)
	var limit := 0.0
	if error < 1.05:
		limit = speed * pow(cos(error), 3)
		var exit_speed := 0.0
		if not last:
			var onward := route[route_index + 1] - route[route_index]
			exit_speed = speed * maxf(0, onward.normalized().dot(offset.normalized()))
		limit = minf(limit, sqrt(exit_speed * exit_speed + 2.0 * brake * distance))
	drive_speed = move_toward(drive_speed, limit, delta * (brake if limit < drive_speed else acceleration))
	var next := world_position + Vector2.from_angle(facing) * minf(distance, drive_speed * delta)
	var cell := Vector2i((next / tile_size).floor())
	if not navigation.region.has_point(cell) or navigation.is_point_solid(cell):
		drive_speed = 0.0
		return
	world_position = next
	position = project(next)

func is_prone() -> bool:
	return infantry and (stance == "prone" or (stance == "" and under_fire > 0 and reaction_delay <= 0))

func react_to_fire() -> void:
	if not infantry or not active():
		return
	# A second hit extends suppression without restarting the reaction delay.
	if under_fire <= 0:
		reaction_delay = 0.3
	under_fire = 4.0

func advance(delta: float) -> void:
	if under_fire > 0:
		var was_prone := is_prone()
		reaction_delay = maxf(0, reaction_delay - delta)
		under_fire = maxf(0, under_fire - delta)
		if was_prone != is_prone():
			queue_redraw()
	if dig_time > 0:
		dig_time = maxf(0,dig_time-delta)
		if dig_time == 0:
			dug = true
			queue_redraw()
	if is_finite(face_order) and active():
		turn_hull(face_order, delta)
		turret_angle = rotate_toward(turret_angle, face_order, stats.turn * delta)
		queue_redraw()
		if absf(angle_difference(facing, face_order)) < 0.001 and absf(angle_difference(turret_angle, face_order)) < 0.001:
			face_order = INF
		return
	if not active() or route_index >= route.size() or pause_to_fire():
		drive_speed = 0.0
		if walking:
			walking = false
			queue_redraw()
		return
	var target := route[route_index]
	var offset := target - world_position
	if stats.kind == "veh":
		drive(offset, delta)
		return
	dug = false
	var travel := speed * crew_efficiency() * delta * (0.4 if is_prone() else 1.0)
	if offset.length_squared() > 0.0001:
		var old_direction := direction()
		facing = offset.angle()
		if old_direction != direction():
			queue_redraw()
	var next := world_position.move_toward(target, travel)
	if infantry or crew_count() > 0:
		walking = true
		walk_distance += world_position.distance_to(next)
		queue_redraw()
	if next != world_position and stats.kind == "gun":
		setup_remaining = card.setup
	world_position = next
	if world_position == target:
		route_index += 1
	position = project(world_position)

func direction(frames: int = 32) -> int:
	return wrapi(roundi(facing * frames / TAU), 0, frames)

static func project(point: Vector2) -> Vector2:
	return Vector2(point.x - point.y, (point.x + point.y) * 0.5)

func _draw() -> void:
	if dug:
		draw_arc(Vector2.ZERO,9,0,TAU,20,Color("483722"),4)
	if selected:
		draw_set_transform(Vector2.ZERO, 0.0, Vector2(1.0, 0.5))
		draw_arc(Vector2.ZERO, 6.0 if infantry else 13.0, 0.0, TAU, 22, Color("8cff6a"), 1.6, true)
		draw_set_transform(Vector2.ZERO)
	if infantry:
		var phase := floori(walk_distance / 2.5) % (8 if sprite.has("w7") else 6)
		var frames: Array = sprite.get("w%d" % phase, sprite.stand) if walking else sprite.stand
		if is_prone():
			frames = sprite.get("c%d" % (phase%4) if walking else "prone",frames)
		draw_frame(frames[direction(frames.size())], Vector2.ZERO)
		return
	if crew_count() > 0:
		draw_crew(true)
	var hull: Array = sprite.h
	var index := direction(hull.size())
	draw_frame(hull[index], Vector2.ZERO)
	if sprite.has("t") and not sprite.t.is_empty():
		index = wrapi(roundi(turret_angle * sprite.t.size() / TAU), 0, sprite.t.size())
		var offset: Array = sprite.get("to", [0.0, 0.0])
		draw_frame(sprite.t[index], project(Vector2(offset[0], offset[1]).rotated(facing)))

	if crew_count() > 0:
		draw_crew(false)

# Enemy crews belong to the gun and do not spawn separate infantry units.
func crew_count() -> int:
	if stats.kind != "gun" or passive or hp <= 0:
		return 0
	return passengers.size() if friendly else int(card.capacity)

const CREW_SLOTS := [Vector2(-0.65,-0.95), Vector2(-0.65,0.95), Vector2(-1.85,0)]

func draw_crew(behind: bool) -> void:
	for i in mini(crew_count(), CREW_SLOTS.size()):
		var working := not walking and i < 2
		var slot: Vector2 = CREW_SLOTS[i]
		if working:
			slot.x = -0.52
			slot.y = signf(slot.y) * 0.56
		var offset := project(slot.rotated(facing) * float(stats.radius))
		if (offset.y < 0) != behind: continue
		if working:
			var angle := facing + (1.31 if i == 0 else -1.31)
			var index := wrapi(roundi(angle * kneel_frames.size() / TAU), 0, kneel_frames.size())
			draw_frame(kneel_frames[index], offset, kneel_atlas)
			continue
		var art: Dictionary = passengers[i].sprite if friendly else crew_sprite
		var texture: Texture2D = passengers[i].atlas if friendly else crew_atlas
		var phase := (floori(walk_distance / 2.5) + i * 3) % (8 if art.has("w7") else 6)
		var frames: Array = art.get("w%d" % phase, art.stand) if walking else art.stand
		draw_frame(frames[direction(frames.size())], offset, texture)

func draw_frame(frame: Array, anchor: Vector2, texture: Texture2D = atlas) -> void:
	var scale_factor: float = frame[6] if frame.size() > 6 else default_scale
	var dimensions := Vector2(frame[2], frame[3])
	var origin := anchor - Vector2(frame[4], frame[5]) / scale_factor
	draw_texture_rect_region(texture, Rect2(origin, dimensions / scale_factor),
		Rect2(Vector2(frame[0], frame[1]), dimensions))

