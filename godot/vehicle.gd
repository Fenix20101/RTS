extends Node2D

var world_position: Vector2
var facing: float
var speed: float
var vision: float
var friendly: bool
var infantry := false
var spawn_at := 0.0
var walk_distance := 0.0
var walking := false
var route := PackedVector2Array()
var route_index := 0
var atlas: Texture2D
var sprite: Dictionary
var default_scale: float
var selected := false:
	set(value):
		selected = value
		queue_redraw()

func advance(delta: float) -> void:
	if route_index >= route.size():
		if walking:
			walking = false
			queue_redraw()
		return
	var target := route[route_index]
	var offset := target - world_position
	var travel := speed * delta
	if offset.length_squared() > 0.0001:
		var old_direction := direction()
		facing = offset.angle()
		if old_direction != direction():
			queue_redraw()
	var next := world_position.move_toward(target, travel)
	if infantry:
		walking = true
		walk_distance += world_position.distance_to(next)
		queue_redraw()
	world_position = next
	if world_position == target:
		route_index += 1
	position = project(world_position)

func direction(frames: int = 32) -> int:
	return wrapi(roundi(facing * frames / TAU), 0, frames)

static func project(point: Vector2) -> Vector2:
	return Vector2(point.x - point.y, (point.x + point.y) * 0.5)

func _draw() -> void:
	var color := Color("78b36e") if friendly else Color("b45743")
	if selected:
		color = Color("d9f5a0")
	draw_set_transform(Vector2.ZERO, 0.0, Vector2(1.0, 0.5))
	draw_arc(Vector2.ZERO, 13.0, 0.0, TAU, 22, color, 2.0 if selected else 1.0, true)
	draw_set_transform(Vector2.ZERO)
	if infantry:
		var phase := floori(walk_distance / 2.5) % (8 if sprite.has("w7") else 6)
		var frames: Array = sprite.get("w%d" % phase, sprite.stand) if walking else sprite.stand
		draw_frame(frames[direction(frames.size())], Vector2.ZERO)
		return
	var hull: Array = sprite.h
	var index := direction(hull.size())
	draw_frame(hull[index], Vector2.ZERO)
	if sprite.has("t") and index < sprite.t.size():
		var offset: Array = sprite.get("to", [0.0, 0.0])
		draw_frame(sprite.t[index], project(Vector2(offset[0], offset[1]).rotated(facing)))

func draw_frame(frame: Array, anchor: Vector2) -> void:
	var scale_factor: float = frame[6] if frame.size() > 6 else default_scale
	var dimensions := Vector2(frame[2], frame[3])
	var origin := anchor - Vector2(frame[4], frame[5]) / scale_factor
	draw_texture_rect_region(atlas, Rect2(origin, dimensions / scale_factor),
		Rect2(Vector2(frame[0], frame[1]), dimensions))

