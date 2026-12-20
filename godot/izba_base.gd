extends Node2D

# Local coordinates in a 256 px house frame. Keep the ground anchor for Y sorting.
const RISE := 11.0
var tall: bool

func attach(house: Sprite2D, two_storeys: bool) -> void:
	tall = two_storeys
	show_behind_parent = true
	position = house.offset
	scale = Vector2.ONE * house.region_rect.size.x / 256.0
	house.offset.y -= RISE * scale.y
	house.add_child(self)

func _draw() -> void:
	var left := Vector2(21, 210 if tall else 205)
	var corner := Vector2(156, 255 if tall else 252)
	var right := Vector2(234, 207 if tall else 201)
	for width in [9.0, 5.0, 2.5]:
		draw_polyline(PackedVector2Array([left, corner, right]), Color(0.10, 0.075, 0.04, 0.22), width, true)
	var concrete := Color("928f87")
	face(left, corner, concrete)
	face(corner, right, concrete.darkened(0.21))

func face(a: Vector2, b: Vector2, color: Color) -> void:
	var top := Vector2.UP * (RISE + 7.0)
	draw_colored_polygon(PackedVector2Array([a, b, b + top, a + top]), color)
	var sill := Vector2.UP * RISE
	draw_line(a + sill, b + sill, Color(0.12, 0.10, 0.08, 0.48), 3.0, true)
	draw_line(a, b, color.darkened(0.32), 1.2, true)
