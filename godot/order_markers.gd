extends Node2D

const Vehicle := preload("res://vehicle.gd")
var markers: Array[Dictionary] = []

func _ready() -> void:
	z_index = 2
	set_process(false)

func mark(target: Vector2) -> void:
	markers.append({"point": Vehicle.project(target), "age": 0.0})
	set_process(true)
	queue_redraw()

func _process(delta: float) -> void:
	for marker in markers:
		marker.age += delta
	while not markers.is_empty() and markers.front().age >= 1.0:
		markers.pop_front()
	set_process(not markers.is_empty())
	queue_redraw()

func _draw() -> void:
	var zoom := get_canvas_transform().x.length()
	for marker in markers:
		var age: float = marker.age
		var radius := (4.0 + 12.0 * age) * sqrt(2.0)
		var color := Color("8cff6a", 1.0 - age)
		draw_set_transform(marker.point, 0.0, Vector2(1, 0.5))
		draw_arc(Vector2.ZERO, radius, 0, TAU, 40, Color(0, 0, 0, color.a * 0.65), 4.0 / zoom, true)
		draw_arc(Vector2.ZERO, radius, 0, TAU, 40, color, 2.0 / zoom, true)
