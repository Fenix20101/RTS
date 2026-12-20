extends Sprite2D

const Vehicle := preload("res://vehicle.gd")
const UNKNOWN := Color8(22, 20, 15, 138)
const EXPLORED := Color8(22, 20, 15, 100)
const CLEAR := Color8(22, 20, 15, 0)
var bounds: Rect2i
var tile: float
var hills: Array
var opacity := PackedByteArray()
var rays: Array = []
var lines := {}
var observers: Dictionary = {}
var sight := PackedByteArray()
var mask: Image
var revealed := PackedInt32Array()
var dirty := true

func setup(data: Dictionary, projection: Transform2D) -> void:
	var rules: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://generated/visibility.json"))
	tile = data.tile
	hills = data.hills
	bounds = Rect2i(0, 0, data.width, data.height)
	for kind in data.terrain:
		opacity.append(rules.opacity[kind])
	sight.resize(opacity.size())
	for entry in rules.rays:
		var offsets := PackedInt32Array()
		for i in range(0, entry.ray.size(), 2):
			offsets.append(entry.ray[i] + entry.ray[i + 1] * bounds.size.x)
		lines[Vector2i(entry.dx, entry.dy)] = offsets
		rays.append([entry.d2, Vector2i(entry.dx, entry.dy), offsets])
	mask = Image.create_empty(data.width, data.height, false, Image.FORMAT_RGBA8)
	mask.fill(UNKNOWN)
	texture = ImageTexture.create_from_image(mask)
	texture_filter = TEXTURE_FILTER_LINEAR
	centered = false
	transform = projection
	z_index = 1

func refresh(units: Array[Vehicle], elapsed: float) -> void:
	for unit in units:
		if not unit.friendly:
			continue
		var cell := Vector2i((unit.world_position / tile).floor())
		if not unit.active() or unit.spawn_at > elapsed or not bounds.has_point(cell):
			dirty = observers.erase(unit) or dirty
		elif observers.get(unit) != cell:
			observers[unit] = cell
			dirty = true
	if dirty:
		for index in revealed:
			mask.set_pixel(index % bounds.size.x, floori(float(index) / bounds.size.x), EXPLORED)
			sight[index] = 0
		revealed.clear()
		for unit in observers:
			reveal(observers[unit], unit.vision)
		texture.update(mask)
		dirty = false
	for unit in units:
		var available := unit.hp > 0 and unit.carrier == null and unit.spawn_at <= elapsed
		# Empty guns provide no vision and must be rediscovered like enemy units.
		if not unit.friendly or (unit.stats.kind == "gun" and not unit.active()):
			var cell := Vector2i((unit.world_position / tile).floor())
			unit.visible = available and bounds.has_point(cell) and sight[cell.y * bounds.size.x + cell.x] != 0
		else:
			unit.visible = available

func reveal(origin: Vector2i, radius: float) -> void:
	var start := origin.y * bounds.size.x + origin.x
	if hills[start]:
		radius += 3
	for ray in rays:
		if ray[0] > radius * radius:
			break
		var cell: Vector2i = origin + ray[1]
		if not bounds.has_point(cell):
			continue
		var index := cell.y * bounds.size.x + cell.x
		if sight[index]:
			continue
		var obstruction := 0
		for offset in ray[2]:
			obstruction += opacity[start + offset]
			if obstruction >= 3:
				break
		if obstruction < 3:
			sight[index] = 1
			revealed.append(index)
			mask.set_pixelv(cell, CLEAR)

func sees(observer: Vehicle, other: Vehicle) -> bool:
	var a := Vector2i((observer.world_position / tile).floor())
	var b := Vector2i((other.world_position / tile).floor())
	if not bounds.has_point(a) or not bounds.has_point(b):
		return false
	var start := a.y * bounds.size.x + a.x
	var radius := observer.vision + (3 if hills[start] else 0)
	if (b - a).length_squared() > radius * radius or not lines.has(b - a):
		return false
	var obstruction := 0
	for offset in lines[b - a]:
		obstruction += opacity[start + offset]
		if obstruction >= 3:
			return false
	return true
