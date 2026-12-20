extends Node2D

# Local coordinates in a 256 px house frame. Keep the ground anchor for Y sorting.
const RISE := 13.0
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
	var rng := RandomNumberGenerator.new()
	rng.seed = 318 if tall else 179
	for width in [9.0, 5.0, 2.5]:
		draw_polyline(PackedVector2Array([left, corner, right]), Color(0.10, 0.075, 0.04, 0.22), width, true)
	face(left, corner, Color("898070"), rng)
	face(corner, right, Color("696355"), rng)

func face(a: Vector2, b: Vector2, stone: Color, rng: RandomNumberGenerator) -> void:
	var up := Vector2.UP
	var top := up * (RISE + 7.0)
	draw_colored_polygon(PackedVector2Array([a, b, b + top, a + top]), Color("39342d"))
	# Stagger joints and bevel the top edges of the individual stones.
	for row in range(2):
		var origin := a + up * (row * 7.0 + 0.7)
		var slope := (b - a) / (b.x - a.x)
		var x := 0.0
		while x < b.x - a.x:
			var end := minf(x + rng.randf_range(11, 23), b.x - a.x)
			if b.x - a.x - end < 6.0:
				end = b.x - a.x
			var p := origin + slope * (x + 0.5)
			var q := origin + slope * (end - 0.5)
			var h := up * rng.randf_range(5.6, 6.5)
			var color := stone * rng.randf_range(0.82, 1.12)
			color.a = 1.0
			draw_colored_polygon(PackedVector2Array([p, q, q + h * 0.8, q + h - slope,
				p + h + slope, p + h * 0.75]), color)
			draw_line(p + h + slope, q + h - slope, color.lightened(0.2), 0.8)
			x = end
	draw_line(a + up * RISE, b + up * RISE, Color("342d25"), 2.4)
