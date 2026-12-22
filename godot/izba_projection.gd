extends RefCounted

# Main wall foundation corners in each 256 px sprite, excluding porch steps.
# Front corner is the joint of the two visible walls. Rows are atlas variants.
const FOUNDATION := [
	[[21, 195, 151, 239, 235, 207], [20, 211, 103, 248, 236, 211], [22, 207, 139, 248, 238, 213], [20, 208, 104, 238, 236, 194]],
	[[20, 204, 144, 237, 235, 202], [18, 212, 100, 250, 235, 216], [21, 210, 143, 248, 235, 205], [18, 209, 105, 241, 235, 205]],
	[[21, 204, 164, 245, 235, 213], [20, 210, 100, 249, 236, 211], [20, 210, 143, 247, 234, 216], [20, 211, 100, 248, 235, 202]],
	[[19, 212, 144, 242, 236, 208], [20, 216, 99, 250, 235, 216], [18, 211, 143, 249, 235, 216], [20, 215, 104, 249, 236, 208]],
	[[19, 210, 145, 246, 234, 211], [19, 217, 101, 250, 235, 219], [21, 211, 147, 247, 235, 211], [18, 215, 100, 244, 233, 214]]
]

# Height of each aligned sprite at horizontal scale 1, measured from its visible alpha.
# A one-storey izba occupies about 2.7 tiles of projected screen height, including its ground depth.
const PROJECTED_HEIGHT := [
	[307, 299, 301, 314],
	[306, 268, 253, 305],
	[265, 250, 287, 238],
	[331, 302, 272, 278],
	[358, 365, 347, 408]
]

func align(sprite: Sprite2D, building: Dictionary, row: int, column: int, tile: float) -> void:
	var points: Array = FOUNDATION[row][column]
	var left := Vector2(points[0], points[1])
	var front := Vector2(points[2], points[3])
	var right := Vector2(points[4], points[5])
	var descending := (front.y - left.y) / (front.x - left.x)
	var ascending := (right.y - front.y) / (right.x - front.x)
	# The map projects ground axes at +0.5 and -0.5. Keep vertical walls vertical.
	var span: float = (float(building.w) + float(building.h)) * tile
	var max_height := tile * (3.35 if row == 4 else 2.7)
	var scale_x := minf(span * 0.86 / (right.x - left.x), max_height / float(PROJECTED_HEIGHT[row][column]))
	var footprint_fill := scale_x * (right.x - left.x) / span
	var scale_y := scale_x / (descending - ascending)
	var shear := scale_x * 0.5 - scale_y * descending
	var front_factor := (1.0 + footprint_fill) * 0.5
	var corner := Vector2(float(building.x) + float(building.w) * front_factor,
		float(building.y) + float(building.h) * front_factor) * tile
	sprite.offset = -front
	sprite.transform = Transform2D(Vector2(scale_x, shear), Vector2(0, scale_y),
		Vector2(corner.x - corner.y, (corner.x + corner.y) * 0.5))

	# Compress the upright part of each facade around its foundation. Both bases
	# remain on the map axes while windows and roof retain natural proportions.
	var wall_scale := minf(scale_y, scale_x * 1.03)
	sprite.self_modulate.a = 0.0
	add_facade(sprite, front, 0.0, front.x, scale_x, wall_scale,
		scale_x * 0.5 - wall_scale * descending)
	add_facade(sprite, front, front.x, sprite.region_rect.size.x - front.x, scale_x, wall_scale,
		-scale_x * 0.5 - wall_scale * ascending)
	var ground_depth := (right.x - left.x) * scale_x * 0.5
	var old_height := float(PROJECTED_HEIGHT[row][column]) * scale_x
	sprite.set_meta("projected_height", ground_depth + (old_height - ground_depth) * wall_scale / scale_y)

func add_facade(parent: Sprite2D, front: Vector2, start: float, width: float,
		scale_x: float, scale_y: float, shear: float) -> void:
	var facade := Sprite2D.new()
	facade.texture = parent.texture
	facade.region_enabled = true
	facade.region_rect = Rect2(parent.region_rect.position + Vector2(start, 0),
		Vector2(width, parent.region_rect.size.y))
	facade.centered = false
	facade.offset = Vector2(start - front.x, -front.y)
	var projected := Transform2D(Vector2(scale_x, shear), Vector2(0, scale_y), parent.position)
	facade.transform = parent.transform.affine_inverse() * projected
	parent.add_child(facade)

func footprint(sprite: Sprite2D, row: int, column: int) -> PackedVector2Array:
	var points: Array = FOUNDATION[row][column]
	var left := Vector2(points[0], points[1])
	var front := Vector2(points[2], points[3])
	var right := Vector2(points[4], points[5])
	var back := left + right - front
	return PackedVector2Array([
		sprite.transform * (left - front),
		sprite.transform.origin,
		sprite.transform * (right - front),
		sprite.transform * (back - front)
	])
