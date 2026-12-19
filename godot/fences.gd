extends RefCounted

# Odd coordinates are tile centres. Even coordinates represent shared edges.
var grid := AStarGrid2D.new()
var corners := {}
var sections := {}
var broken: Array = []
var tile: float

func setup(data: Dictionary) -> void:
	tile = data.tile
	grid.region = Rect2i(1, 1, data.width * 2 - 1, data.height * 2 - 1)
	grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	grid.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	grid.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	grid.update()
	for y in range(data.height):
		for x in range(data.width):
			var i: int = y * int(data.width) + x
			var cost: float = data.costs.inf[data.terrain[i]]
			var area := Rect2i(x * 2, y * 2, 3, 3).intersection(grid.region)
			if cost <= 0 or data.wire[i]:
				grid.fill_solid_region(area)
			else:
				grid.fill_weight_scale_region(area, cost)

func register(prop: Dictionary, sprite: Sprite2D, debris: Dictionary, scale_factor: float) -> void:
	var point := Vector2(prop.x, prop.y)
	var edge := Vector2i((point * 2 / tile).round())
	if not grid.region.has_point(edge):
		return
	var axis := Vector2i.RIGHT if prop.k == "fence_x" else Vector2i.DOWN
	for corner: Vector2i in [edge - axis, edge + axis]:
		if not grid.region.has_point(corner):
			continue
		if not corners.has(corner):
			corners[corner] = [0, grid.is_point_solid(corner)]
		corners[corner][0] += 1
		grid.set_point_solid(corner)
	sections[edge] = [sprite, debris.h[0], load(debris.f), scale_factor, grid.is_point_solid(edge), axis]
	grid.set_point_solid(edge)

func destroy(edge: Vector2i) -> void:
	if not sections.has(edge):
		return
	var section: Array = sections[edge]
	var sprite: Sprite2D = section[0]
	var frame: Array = section[1]
	sprite.texture = section[2]
	sprite.region_rect = Rect2(frame[0], frame[1], frame[2], frame[3])
	sprite.offset = -Vector2(frame[4], frame[5])
	sprite.scale = Vector2.ONE / (float(frame[6]) if frame.size() > 6 else float(section[3]))
	grid.set_point_solid(edge, section[4])
	for corner: Vector2i in [edge - section[5], edge + section[5]]:
		if corners.has(corner):
			corners[corner][0] -= 1
			if corners[corner][0] == 0:
				grid.set_point_solid(corner, corners[corner][1])
	sections.erase(edge)
	broken.append(edge)

func crush(point: Vector2, radius: float) -> void:
	if sections.is_empty():
		return
	var center := Vector2i((point / tile).floor()) * 2 + Vector2i.ONE
	for offset in [Vector2i.UP, Vector2i.DOWN, Vector2i.LEFT, Vector2i.RIGHT]:
		var edge: Vector2i = center + offset
		if sections.has(edge) and point.distance_to(Vector2(edge) * tile * 0.5) <= radius + 5:
			destroy(edge)
